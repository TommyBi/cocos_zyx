'use strict';
const crypto = require('node:crypto');
const { planVersion, MAX_LEVEL, INTRO_BEANS, generate, initial, restore, view, execute } = require('./nightLevels');
const { issueRewardIntent, rewardDelay } = require('./rewardSecurity');

const rewards = new Set([2, 3, 'hole', 'clear', 'melt', 'revive']);
function validAction(action) {
  if (!action || typeof action !== 'object' || Array.isArray(action)) return false;
  const count = Object.keys(action).length;
  if (action.type === 'reward') return count === 3 && rewards.has(action.reward)
    && typeof action.intentId === 'string' && /^[a-f0-9]{48}$/.test(action.intentId);
  if (!Number.isSafeInteger(action.plate) || action.plate < 0) return false;
  return action.type === 'pick' ? count === 3 && Number.isSafeInteger(action.pin) && action.pin >= 0
    : count === 2 && action.type === 'melt';
}

// 只用服务端接收时间。允许一小串连点，等待、暂停和视频时间不能折算成整局的点击额度。
function pace(state, at, action) {
  const stats = state.timing || (state.timing = {});
  const next = Math.max(at, stats.next || 0);
  if (next - at > 4 * 160) return false;
  stats.next = next + 160;
  // 连续高度等间隔只记录复核线索，不以手速或一次节奏相似直接判定作弊。
  const delta = at - stats.last;
  stats.last = action.type === 'pick' ? at : 0;
  if (!stats.last || !(delta >= 100 && delta <= 3000)) {
    stats.run = 0;
  } else if (stats.run && Math.abs(delta - stats.interval) <= 8) {
    stats.run++;
  } else {
    stats.run = 1;
    stats.interval = delta;
  }
  return true;
}

function registerNight({ app, get, run, withTransaction, ensurePersisted, authenticate, ok, fail, safeProfile, now, gmRoutesEnabled, audit, beginnerCompletion }) {
  const route = (path, fn) => app.post('/v1/cocos-zyx/' + path, (req, res) => {
    try {
      const user = authenticate(req, res);
      if (!user) return;
      const reply = withTransaction(() => fn(user.player_id, req.body, res.locals));
      if (res.locals.timingSignal) audit(req, user, 'NIGHT_REGULAR_TIMING', res.locals.timingSignal);
      if (reply.failed || reply.beans || reply.intentId || path.endsWith('/start')) ensurePersisted();
      ok(res, reply);
    } catch (err) {
      if (!err.businessCode) console.error('[night]', err.message);
      fail(res, err.businessCode ? err.message : '活动进度暂未确认，请重试', err.businessCode ? 409 : 500, err.businessCode);
    }
  });
  const reject = (message, businessCode = 'NIGHT_STALE') => {
    throw Object.assign(new Error(message), { businessCode });
  };
  const current = player => get('SELECT * FROM night_rounds WHERE player_id=?', [player]);
  const placement = (id, reward) => 'night:' + id + ':' + reward;
  const profile = player => safeProfile(get('SELECT * FROM players WHERE player_id=?', [player]));
  const nextLevel = player => get(`SELECT COALESCE(MAX(level), 0) AS highest
    FROM night_wins WHERE player_id=? AND round_id NOT GLOB 'p-*'`, [player]).highest + 1;

  route('night/start', player => {
    const level = nextLevel(player);
    if (level > MAX_LEVEL) return { finished: true, profile: profile(player) };
    return start(player, level, false);
  });

  // 测试局单独占一个槽位。校验、补层和视频仍走相同的接口，不写通关记录和钱包。
  if (gmRoutesEnabled) route('debug/night/start', (player, { level }) => {
    if (!Number.isSafeInteger(level) || level < 1 || level > MAX_LEVEL) reject('关号超出范围', 'LEVEL_INVALID');
    return start(player, level, true);
  });

  function start(player, level, practice) {
    const key = practice ? 'practice:' + player : player;
    const row = current(key);
    const last = row && JSON.parse(row.plan_json);
    // 同一关重开保持布局与奖励，但旧请求和未用广告不能带入新局。
    const retry = last && last.level === level;
    const plan = retry && last.revision === planVersion(level) ? last : generate(level, crypto.randomBytes(4).readUInt32LE());
    if (retry && level > 2) plan.beans = last.beans;
    const roundId = (practice ? 'p-' : '') + crypto.randomBytes(16).toString('hex');
    const state = initial(plan);
    state.ads = 0;
    run(`INSERT OR REPLACE INTO night_rounds(player_id,round_id,version,started_at,plan_json,state_json)
         VALUES(?,?,0,?,?,?)`, [key, roundId, now(), JSON.stringify(plan), JSON.stringify(state)]);
    return { roundId, version: 0, ...view(plan, state, 0), profile: profile(player) };
  }

  function check(player, body) {
    const practice = gmRoutesEnabled && typeof body.roundId === 'string' && body.roundId.startsWith('p-');
    const row = current(practice ? 'practice:' + player : player);
    if (!row || row.round_id !== body.roundId || !Number.isSafeInteger(body.version) || body.version < 0) reject('活动已重新开始，请重新进入');
    return row;
  }
  route('night/video', (player, body) => {
    const row = check(player, body);
    const { reward, roundId, version } = body;
    if (version !== row.version) reject('活动进度已改变，请重新进入');
    if (!rewards.has(reward)) reject('道具无效', 'NIGHT_BAD_ACTION');
    const { puzzle } = restore(JSON.parse(row.state_json));
    if (puzzle.full && reward !== 'revive') reject('缓存已满，请复活或重新开始', 'NIGHT_FAILED');
    if (!puzzle.canUse(reward)) reject('当前不能使用此道具');
    return issueRewardIntent({ get, run, now }, {
      player, roundId: '', placement: placement(roundId, reward), index: version, effectType: 'night',
      sessionToken: roundId, requestedAt: now(), minDelay: rewardDelay(reward === 'revive' ? 'revive' : 'tool'),
    });
  });

  route('night/step', (player, body, locals) => {
    const row = check(player, body);
    const { version, action, roundId } = body;
    const payload = JSON.stringify(action);
    if (version === row.version - 1 && payload === row.last_action) {
      const last = JSON.parse(row.last_result);
      if (last.beans) last.profile = profile(player);
      return last;
    }
    if (version !== row.version) reject('活动进度已改变，请重新进入');
    // 与客户端 1 秒入场同步，预留少量帧计时误差。
    if (now() - row.started_at < 950 + version * 65) reject('操作太快，请稍后重试', 'NIGHT_EARLY');
    const plan = JSON.parse(row.plan_json);
    const state = restore(JSON.parse(row.state_json));
    if (state.puzzle.won) reject('本局已结算，请继续下一关');
    if (state.puzzle.full && !(action?.type === 'reward' && action.reward === 'revive')) {
      reject('缓存已满，请复活或重新开始', 'NIGHT_FAILED');
    }
    if (!validAction(action)) reject('无效活动操作', 'NIGHT_BAD_ACTION');
    if (row.player_id === player && !pace(state, now(), action)) reject('点得太快了，稍后再试', 'NIGHT_TOO_FAST');
    const shown = state.shown;
    if (action?.type === 'reward') {
      const proof = typeof action.intentId === 'string' && get(`SELECT intent_id FROM reward_intents
        WHERE player_id=? AND intent_id=? AND placement=? AND action_index=? AND effect_type='night'
        AND completed_at IS NOT NULL AND consumed_at IS NULL AND expires_at>=?`,
      [player, action.intentId, placement(roundId, action.reward), version, now()]);
      if (!proof) reject('请完整观看一次视频', 'REWARD_PROOF_INVALID');
      run('UPDATE reward_intents SET consumed_at=?,claim_key=? WHERE intent_id=?', [now(), roundId, proof.intent_id]);
      state.ads++;
    }
    if (!execute(plan, state, action)) reject('当前操作不可用', 'PROGRESS_INVALID');
    if (state.timing?.run >= 24 && !state.timing.flagged) {
      state.timing.flagged = true;
      locals.timingSignal = { level: plan.level, count: state.timing.run, interval: state.timing.interval };
    }
    const reply = { roundId, version: version + 1, ...view(plan, state, shown) };
    if (state.puzzle.full) {
      reply.failed = true;
    } else if (state.puzzle.won) {
      if (state.shown !== plan.layers.length || state.puzzle.holes.some(c => c >= 0)
          || state.puzzle.pins.some(row => row.some(c => c >= 0))) reject('心情块尚未全部收集');
      // 老版本已开局的玩家可以按原盘面走完。未结算的上手关统一发两颗，已入账的回执保持原值。
      if (plan.level <= 2 && plan.revision !== planVersion(plan.level)) plan.beans = INTRO_BEANS;
      if (row.player_id === player) {
        const validReward = plan.level <= 2 ? plan.beans === INTRO_BEANS
          : Number.isSafeInteger(plan.beans) && plan.beans >= 5 && plan.beans <= 7;
        if (plan.level !== nextLevel(player) || !validReward) {
          reject('通关记录已更新，请重新进入', 'NIGHT_PROGRESS_CONFLICT');
        }
        run('INSERT INTO night_wins(player_id,level,round_id,beans,ads,won_at) VALUES(?,?,?,?,?,?)',
          [player, plan.level, roundId, plan.beans, state.ads, now()]);
        run(`UPDATE players SET mood_bean_balance=mood_bean_balance+?,total_mood_beans=total_mood_beans+?,
          asset_revision=asset_revision+1,updated_at=? WHERE player_id=?`, [plan.beans, plan.beans, now(), player]);
      } else reply.credited = false;
      reply.beans = plan.beans;
      reply.finished = plan.level === MAX_LEVEL;
    }
    run('UPDATE night_rounds SET version=?,state_json=?,last_action=?,last_result=? WHERE player_id=?',
      [reply.version, JSON.stringify(state), payload, JSON.stringify(reply), row.player_id]);
    // 只给本次正式通关回执附加，重试路径读到的 last_result 不含提示。
    if (reply.beans && row.player_id === player) Object.assign(reply, beginnerCompletion(player, 'night'));
    if (reply.beans) reply.profile = profile(player);
    return reply;
  });
}
module.exports = { registerNight };
