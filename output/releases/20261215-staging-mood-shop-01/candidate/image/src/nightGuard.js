'use strict';

// 按请求成本分别限流。允许少量连续点击，空闲时间只能补满当前桶，不能无限攒次数。
const limits = {
  start: [8, 4000], step: [16, 140], video: [8, 2200], leaderboard: [6, 3000], complete: [10, 1000],
};
const violations = new Set(['REWARD_PROOF_INVALID', 'NIGHT_BAD_ACTION', 'NIGHT_TOO_FAST', 'PROGRESS_INVALID', 'NIGHT_EARLY']);

function createNightGuard({ now, get, fail, audit }) {
  const buckets = new Map();
  // 仅保存有限的短期计数；已确认的处理结果从持久化复核表读取。
  function take(key, max, interval) {
    const at = now();
    let bucket = buckets.get(key);
    if (!bucket) {
      if (buckets.size >= 30000) buckets.delete(buckets.keys().next().value);
      bucket = { tokens: max, at };
    } else {
      buckets.delete(key);
      bucket.tokens = Math.min(max, bucket.tokens + Math.max(0, at - bucket.at) / interval);
      bucket.at = at;
    }
    buckets.set(key, bucket);
    if (bucket.tokens < 1) return Math.ceil((1 - bucket.tokens) * interval);
    bucket.tokens--;
    return 0;
  }
  function throttle(req, res, ms, user) {
    const seconds = Math.max(1, Math.ceil(ms / 1000));
    res.setHeader('Retry-After', String(seconds));
    // 同一账号被限流时至多每分钟写一次审计，避免拒绝路径反而放大写盘开销。
    if (user && !take('log:' + user.player_id, 1, 60000)) {
      audit(req, user, 'NIGHT_RATE_LIMITED', { seconds });
    }
    return fail(res, '操作频繁，请在 ' + seconds + ' 秒后重试', 429, 'NIGHT_LIMITED');
  }
  function beforeBody(req, res, next) {
    const path = req.path.toLowerCase().replace(/\/$/, '');
    const route = path.match(/^\/v1\/cocos-zyx\/(?:debug\/)?night\/(start|step|video|leaderboard)$/);
    const op = route ? route[1] : path === '/v1/cocos-zyx/games/reward-intents/complete' ? 'complete' : null;
    if (!op) return next();
    res.locals.nightOp = op;
    // 不把客户端提供的转发头当作来源。共享出口只做宽限流，细分限制按已认证账号执行。
    const source = req.socket.remoteAddress;
    const delay = take('ip:' + source, 240, 5);
    if (delay) return throttle(req, res, delay);
    if (req.headers.authorization?.length > 512) return fail(res, '登录凭证无效', 401, 'UNAUTHORIZED');
    next();
  }
  function guard(req, res, user) {
    const op = res.locals.nightOp;
    if (!op) return true;
    const id = user.player_id;
    const wait = take(op + ':' + id, ...limits[op]);
    if (wait) { throttle(req, res, wait, user); return false; }
    if (op === 'leaderboard' || op === 'complete') return true;
    const until = buckets.get('hold:' + id)?.until;
    if (until > now()) { throttle(req, res, until - now(), user); return false; }
    if (get("SELECT 1 FROM risk_reviews WHERE player_id=? AND status='confirmed'", [id])) {
      fail(res, '当前账号暂时无法参与收纳铺活动', 403, 'NIGHT_RESTRICTED');
      return false;
    }
    return true;
  }
  function note(res, code) {
    const op = res.locals.nightOp, user = res.locals.auditUser;
    if (!op || !user || !violations.has(code) || op === 'complete') return;
    const id = user.player_id;
    if (!take('strikes:' + id, 8, 4000)) return;
    // 连续异常只暂缓此活动。登录、主玩法、已发奖励不受影响，长期限制须经人工复核。
    const key = 'hold:' + id;
    take(key, 1, 60000);
    buckets.get(key).until = now() + 60000;
    audit(res.locals.auditRequest, user, 'NIGHT_COOLDOWN');
  }
  return { beforeBody, guard, note };
}

module.exports = { createNightGuard };
