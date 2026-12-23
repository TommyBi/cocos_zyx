/** 服务端奖励意图、观察时间及动作凭据；不是广告平台服务端验签。 */
const crypto = require('node:crypto');
const { getRoundToolLimit, TOOL_SHARE_RULES_VERSION, LIGHTNING_TOOL_LIMIT } = require('./boardEngine');
const error = (message, code, status = 409) => Object.assign(new Error(message), { businessCode: code, status });
const hash = value => crypto.createHash('sha256').update(String(value || '')).digest('hex');
function delay(placement, round) {
  const video = (['tool', 'lightning', 'revive', 'rescue', 'footprints'].includes(placement)
    || (placement === 'hammer' && round && round.rules_version >= 14 && round.rules_version < TOOL_SHARE_RULES_VERSION));
  const floor = video ? 5000 : 3000;
  const configured = Number(process.env[video ? 'REWARD_MIN_VIDEO_MS' : 'REWARD_MIN_SHARE_MS']);
  return Number.isFinite(configured) && configured >= 0 ? (process.env.NODE_ENV === 'production' ? Math.max(floor, configured) : configured) : floor;
}

function issueRewardIntent({ get, run, now }, { player, roundId, placement, index, effectType, sessionToken, requestedAt, minDelay }) {
  const key = [player, roundId, placement, index];
  const lookup = 'SELECT * FROM reward_intents WHERE player_id=? AND round_id=? AND placement=? AND action_index=?';
  let intent = get(lookup, key);
  const sessionHash = hash(sessionToken);
  const issued = now();
  const expiresAt = issued + 900000;
  if (!intent) {
    run(`INSERT INTO reward_intents(intent_id,player_id,round_id,placement,action_index,effect_type,session_hash,issued_at,min_claim_at,expires_at)
      VALUES(?,?,?,?,?,?,?,?,?,?)`, [crypto.randomBytes(24).toString('hex'), ...key, effectType, sessionHash, requestedAt, requestedAt + minDelay, expiresAt]);
  } else if (effectType === 'night' && intent.effect_type === 'night' && intent.consumed_at == null && intent.expires_at < issued) {
    // 同一局同一步只保留一张有效凭证，过期后的旧回包不能确认新视频。
    run(`UPDATE reward_intents SET intent_id=?,issued_at=?,min_claim_at=?,expires_at=?,session_hash=?,completed_at=NULL
      WHERE intent_id=? AND consumed_at IS NULL`,
    [crypto.randomBytes(24).toString('hex'), requestedAt, requestedAt + minDelay, expiresAt, sessionHash, intent.intent_id]);
  } else if (!intent.completed_at && (intent.expires_at < issued || intent.session_hash !== sessionHash)) {
    run('UPDATE reward_intents SET issued_at=?,min_claim_at=?,expires_at=?,session_hash=? WHERE intent_id=?',
      [requestedAt, requestedAt + minDelay, expiresAt, sessionHash, intent.intent_id]);
  }
  intent = get(lookup, key);
  return { intentId: intent.intent_id, completed: !!intent.completed_at, minClaimAt: intent.min_claim_at, expiresAt: intent.expires_at };
}

function createRewardSecurity({ app, get, all, run, withTransaction, ensurePersisted, authenticate, ok, fail, now, progress, roundToolState }) {
  const secure = round => round && round.security_version === 1;
  function checkActions(round, actions) {
    actions.forEach((action, index) => {
      if (action.type !== 'lightningTool' && (!secure(round) || !['revive', 'balloon', 'rescueClear'].includes(action.type))) return;
      const receipt = get(`SELECT claim_key, consumed_at FROM reward_intents WHERE player_id=? AND round_id=? AND action_index=?
        AND effect_type=? AND completed_at IS NOT NULL`, [round.player_id, round.round_id, index, action.type]);
      if (!receipt || (action.type === 'lightningTool' && (receipt.consumed_at == null || receipt.claim_key !== String(action.id))))
        throw error('这次奖励尚未获得服务端确认', 'REWARD_PROOF_REQUIRED', 400);
    });
  }
  function consume(req, user, placement, round, claimKey) {
    if (!(secure(round) || (placement === 'stamina' && (user.security_version === 1 || process.env.REQUIRE_SECURITY_PROTOCOL === '1')))) return;
    const id = req.body.intentId;
    const intent = typeof id === 'string' && get('SELECT * FROM reward_intents WHERE intent_id=? AND player_id=?', [id, user.player_id]);
    if (!intent || intent.placement !== placement || intent.round_id !== (round ? round.round_id : '') || !intent.completed_at)
      throw error('奖励凭据无效或尚未确认', 'REWARD_PROOF_INVALID', 400);
    if (placement === 'stamina' && intent.action_index !== Math.floor((now() + 8 * 3600000) / 86400000))
      throw error('请重新领取今天的奖励', 'REWARD_PROOF_INVALID', 400);
    if (intent.consumed_at && intent.claim_key !== claimKey) throw error('这份奖励已领取', 'REWARD_PROOF_INVALID', 400);
    if (!intent.consumed_at) run('UPDATE reward_intents SET consumed_at=?,claim_key=? WHERE intent_id=? AND consumed_at IS NULL', [now(), claimKey, id]);
  }
  const sendError = (res, err) => fail(res, err.message || '奖励未确认，请重试', err.status || 500, err.businessCode);
  app.post('/v1/cocos-zyx/games/reward-intents', async (req, res) => {
    try {
      const user = authenticate(req, res); if (!user) return;
      const requestedAt = now();
      const placement = req.body.placement;
      if (!['tool', 'hammer', 'lightning', 'revive', 'rescue', 'stamina'].includes(placement)) throw error('奖励类型无效', 'REWARD_CONTEXT_INVALID', 400);
      let round = null, result = null, index, effectType = placement;
      if (placement === 'stamina') {
        index = Math.floor((now() + 8 * 3600000) / 86400000);
        if (get('SELECT 1 FROM stamina_share_claims WHERE player_id=? AND day_key=?', [user.player_id, new Date(now() + 8 * 3600000).toISOString().slice(0, 10)]))
          throw error('今天的补充已经领取', 'STAMINA_SHARE_DAILY_LIMIT', 429);
      } else {
        round = get('SELECT * FROM game_rounds WHERE player_id=? AND round_id=?', [user.player_id, req.body.roundId]); progress.assertLive(round);
        const saved = progress.checkpoint(user.player_id, round.round_id); progress.assertSession(saved, req.body.sessionToken);
        const validationStarted = performance.now();
        result = await progress.validate(round, saved, req.body.actions, req.body.elapsedMs, false, true);
        res.locals.timing = { validationMs: Math.round(performance.now() - validationStarted) };
        if (result.stale) throw error('请先确认当前进度', 'PROGRESS_CONFLICT');
        const board = result.replay.board; index = result.actions.length;
        if (placement === 'revive') {
          if (!board.isGameOver() || result.actions.some(action => action.type === 'revive')) throw error('现在不能广告复活', 'REWARD_CONTEXT_INVALID', 400);
        } else if (placement === 'rescue') {
          if (!['balloon', 'clear'].includes(board.rescueKind)) throw error('救场机会已失效', 'REWARD_CONTEXT_INVALID', 400);
          effectType = board.rescueKind === 'balloon' ? 'balloon' : 'rescueClear';
        } else if (placement === 'lightning') {
          if (board.lightningToolUses >= LIGHTNING_TOOL_LIMIT) throw error('闪电本局领取机会已用完', 'TOOL_REWARD_LIMIT', 400);
          if (!secure(round) || !result.replay.ready || !board.canGrantLightningTool())
            throw error('当前没有可转化的普通色块', 'REWARD_CONTEXT_INVALID', 400);
          effectType = 'lightningTool';
        } else {
          const item = placement === 'tool' ? 'magicWand' : 'hammer', tool = roundToolState(user.player_id, round.round_id)[item];
          if (tool.owned) throw error('请先使用已领取的道具', 'TOOL_ALREADY_OWNED');
          if (tool.acquired >= getRoundToolLimit(item, round.rules_version)) throw error('本局领取机会已用完', 'TOOL_REWARD_LIMIT');
          if (board.isGameOver() || !board.canCheckpoint()) throw error('请在正常对局中领取', 'REWARD_CONTEXT_INVALID', 400);
        }
      }
      const roundId = round ? round.round_id : '';
      const intent = withTransaction(() => {
        if (result) progress.write(round, result);
        return issueRewardIntent({ get, run, now }, { player: user.player_id, roundId, placement, index, effectType,
          sessionToken: req.body.sessionToken, requestedAt, minDelay: delay(placement, round) });
      });
      ensurePersisted();
      ok(res, intent);
    } catch (err) { sendError(res, err); }
  });
  // 闪电领取直接改变棋盘，和凭据一起保存，重试只返回原色块。
  async function completeLightning(round, saved, intent) {
    const resultFor = current => {
      const action = JSON.parse(current.actions_json)[intent.action_index];
      if (action?.type !== 'lightningTool') throw error('闪电补给记录不一致', 'PROGRESS_CONFLICT');
      return { pieceId: action.id };
    };
    if (intent.completed_at) return resultFor(saved);
    const actions = JSON.parse(saved.actions_json);
    if (actions.length !== intent.action_index) throw error('棋盘已更新，请重新确认补给', 'PROGRESS_CONFLICT');
    const result = await progress.validate(round, saved, actions, saved.elapsed_ms, true, true);
    const current = progress.checkpoint(round.player_id, round.round_id);
    const latest = get('SELECT completed_at FROM reward_intents WHERE intent_id=?', [intent.intent_id]);
    if (latest.completed_at) return resultFor(current);
    if (result.stale) throw error('棋盘已更新，请重新确认补给', 'PROGRESS_CONFLICT');
    const board = result.replay.board;
    const pieceId = board.grantLightningTool();
    if (pieceId === null) throw error('当前没有可转化的普通色块', 'REWARD_CONTEXT_INVALID', 400);
    withTransaction(() => {
      progress.write(round, { ...result, actions: board.roundActions, elapsedMs: current.elapsed_ms });
      run('UPDATE reward_intents SET completed_at=?,consumed_at=?,claim_key=? WHERE intent_id=?',
        [now(), now(), String(pieceId), intent.intent_id]);
    });
    return { pieceId };
  }
  app.post('/v1/cocos-zyx/games/reward-intents/complete', async (req, res) => {
    try {
      const user = authenticate(req, res); if (!user) return;
      const intent = typeof req.body.intentId === 'string' && get('SELECT * FROM reward_intents WHERE intent_id=? AND player_id=?', [req.body.intentId, user.player_id]);
      if (!intent) throw error('奖励凭据不存在', 'REWARD_PROOF_INVALID', 400);
      const round = intent.round_id ? get('SELECT * FROM game_rounds WHERE player_id=? AND round_id=?', [user.player_id, intent.round_id]) : null;
      const saved = round && progress.checkpoint(user.player_id, intent.round_id);
      if (intent.round_id) { progress.assertLive(round); progress.assertSession(saved, req.body.sessionToken); }
      if (!intent.completed_at) {
        if (intent.session_hash !== hash(req.body.sessionToken) || intent.expires_at < now()) throw error('奖励机会已更新，请重新领取', 'REWARD_PROOF_INVALID', 400);
        if (intent.effect_type === 'night') {
          const id = req.body.sessionToken;
          const owner = typeof id === 'string' && id.startsWith('p-') ? 'practice:' + user.player_id : user.player_id;
          if (typeof id !== 'string' || !get('SELECT 1 FROM night_rounds WHERE player_id=? AND round_id=? AND version=?',
            [owner, id, intent.action_index])) throw error('收纳铺进度已更新，请重新领取', 'NIGHT_STALE');
        }
        if (now() < intent.min_claim_at) throw error('奖励尚未完成，请稍后重新确认', 'REWARD_TOO_EARLY');
      }
      if (intent.placement === 'lightning') {
        const reward = await completeLightning(round, saved, intent);
        ensurePersisted();
        return ok(res, { intentId: intent.intent_id, completed: true, ...reward });
      }
      if (intent.completed_at) { ensurePersisted(); return ok(res, { intentId: intent.intent_id, completed: true, duplicate: true }); }
      run('UPDATE reward_intents SET completed_at=? WHERE intent_id=? AND completed_at IS NULL', [now(), intent.intent_id]); ensurePersisted();
      ok(res, { intentId: intent.intent_id, completed: true });
    } catch (err) { sendError(res, err); }
  });
  return { checkActions, consume, secure };
}
module.exports = { createRewardSecurity, issueRewardIntent, rewardDelay: delay };
