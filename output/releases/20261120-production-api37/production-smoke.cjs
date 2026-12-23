const fs = require('node:fs');
const assert = require('node:assert/strict');
const { setTimeout: wait } = require('node:timers/promises');
const { default: BoardEngine, DEFAULT_V22_DIFFICULTY_PROFILE, MAX_ACTION_APPENDS } = require('/app/src/boardEngine');

const reviewProfile = require('/app/review-config/difficulty-v32.json');
const probe = JSON.parse(fs.readFileSync('/probe-auth.json', 'utf8'));
const base = 'https://api.tcjstory.cn/v1/cocos-zyx';
const token = probe.token;

async function request(route, body, expected = 200, authenticated = true) {
  const response = await fetch(base + route, {
    method: body ? 'POST' : 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(token && authenticated ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20000),
  });
  const value = await response.json();
  assert.equal(response.status, expected, `${route}: ${value.errorCode || value.message}`);
  return expected === 200 ? value.data : value;
}

function freshActions(started) {
  const board = new BoardEngine();
  board.resetBoard(started.seed, started.isTutorial, started.rulesVersion, !!started.heartRescueEligible, started.difficultyProfile);
  assert.equal(board.score, 0);
  assert.equal(board.roundCollectedMoodBeans, 0);
  return board.roundActions;
}

function playableMove(board) {
  const hint = board.findEliminationHint();
  if (hint) return board.movePiece(hint.id, hint.offset);
  const lightning = board.pieces.find(piece => piece.lightning);
  if (lightning) return !!board.activateLightning(lightning.id);
  const bomb = board.pieces.find(piece => piece.bomb);
  if (bomb) return !!board.detonateBomb(bomb.id);
  for (const piece of board.pieces) {
    const range = board.getMoveRange(piece.id);
    const offset = range.min < 0 ? -1 : range.max > 0 ? 1 : 0;
    if (offset) return board.movePiece(piece.id, offset);
  }
  return false;
}

async function checkV32Gameplay() {
  const round = { collectionRule: 'progress_v2', rulesVersion: 32, resumeProtocol: 1, securityProtocol: 1 };
  const started = await request('/games/start', { ...round, roundId: probe.playerId + '_v32_real_' + Date.now().toString(36) });
  assert.deepEqual(started.difficultyProfile, reviewProfile);
  assert.equal(started.isTutorial, false);
  const board = new BoardEngine();
  board.resetBoard(started.seed, false, 32, started.heartRescueEligible, started.difficultyProfile);
  let firstWide;
  for (let step = 0; step < 120 && !board.isGameOver(); step++) {
    if (!playableMove(board)) break;
    board.resolveBoard();
    if (!board.appendTurnRows()) break;
    board.resolveBoard();
    while (board.getOccupiedRowCount() < board.getRefillRowTarget() && board.actionAppends < MAX_ACTION_APPENDS) {
      if (!board.appendNextRow()) break;
      board.resolveBoard();
    }
    board.finishPlayerAction();
    if (board.pieces.concat(board.nextPieces).some(piece => piece.size === 4)) {
      assert.ok(board.score > 5000);
      firstWide = { score: board.score, rows: board.roundClearedRows };
      break;
    }
  }
  assert.ok(firstWide && board.canCheckpoint(), 'V32 playable progress did not reach a stable four-wide row');
  const saved = await request('/games/checkpoint', {
    roundId: started.roundId, sessionToken: started.sessionToken, actions: board.roundActions, elapsedMs: 0,
  });
  assert.deepEqual(saved.difficultyProfile, reviewProfile);
  assert.equal(saved.score, board.score);
  const recovered = await request('/games/resume', {
    roundId: started.roundId, requestId: 'resume_real_' + Date.now().toString(36),
    expectedGeneration: started.generation, maxRulesVersion: 32,
  });
  assert.equal(recovered.score, board.score);
  assert.deepEqual(recovered.difficultyProfile, reviewProfile);
  assert.deepEqual(recovered.actions, board.roundActions);
  const replacement = await request('/games/start', {
    ...round, roundId: probe.playerId + '_v32_cleanup_' + Date.now().toString(36),
    replaceRoundId: started.roundId, replacementGeneration: recovered.generation, replaceSessionToken: recovered.sessionToken,
  });
  await wait(6000);
  const cleanup = new BoardEngine();
  cleanup.resetBoard(replacement.seed, replacement.isTutorial, 32, replacement.heartRescueEligible, replacement.difficultyProfile);
  const result = await request('/games/settlements', {
    roundId: replacement.roundId, sessionToken: replacement.sessionToken,
    startedAt: replacement.startedAt, endedAt: Date.now(), score: 0, collectedMoodBeanCount: 0,
    actions: cleanup.roundActions,
  });
  assert.equal(result.settlement.score, 0);
  assert.equal(result.settlement.awardedMoodBeans, 0);
  return { ...firstWide, checkpointAndResume: true, abandonedWithoutRanking: true };
}

async function main() {
  const health = await request('/health', null, 200, false);
  assert.equal(health.apiVersion, 37);
  assert.equal(health.schemaVersion, 13);
  for (const capability of ['short-opening-v21', 'remote-difficulty-v22', 'peak-row-width-v32']) {
    assert.ok(health.capabilities.includes(capability), capability);
  }
  assert.equal((await request('/players/bootstrap', { deviceId: 'unauth_release_probe' }, 401, false)).errorCode, 'WECHAT_LOGIN_REQUIRED');
  await request('/games/active', null, 401, false);
  await request('/games/active?token=query', null, 401, false);
  for (const route of ['/debug/profile', '/debug/reset']) await request(route, {}, 404);
  for (const route of ['/admin/risks/export', '/realm/state', '/rewards']) await request(route, null, 404);

  const quotes = [];
  for (const [item, price] of [['stamina', 3], ['reviveCard', 25]]) {
    const quoted = await request('/shop/exchanges', {
      item, actionId: 'quote_' + item + '_api37_' + Date.now().toString(36), price: 0, quantity: 999,
    }, 409);
    assert.equal(quoted.errorCode, 'BEANS_INSUFFICIENT');
    assert.ok(quoted.message.includes(String(price)), item);
    quotes.push({ item, price });
  }

  const active = await request('/games/active');
  let replacement = null;
  if (active.round) {
    const resumed = await request('/games/resume', {
      roundId: active.round.roundId,
      requestId: 'replaceprobe' + Date.now().toString(36),
      expectedGeneration: active.round.generation,
      maxRulesVersion: 32,
    });
    replacement = {
      replaceRoundId: active.round.roundId,
      replacementGeneration: resumed.generation,
      replaceSessionToken: resumed.sessionToken,
    };
  }

  const versions = [15, 20, 21, 22, 31, 32, 5];
  const stamp = Date.now().toString(36);
  for (const version of versions) {
    // Resume, checkpoint and settlement share a 30-request window. Pause before the later versions.
    if (version === 31) await wait(61000);
    const body = {
      roundId: `prod37v${version}${stamp}`,
      collectionRule: 'progress_v2',
      rulesVersion: version,
      ...(version >= 10 ? { resumeProtocol: 1 } : {}),
      ...(version >= 13 ? { securityProtocol: 1 } : {}),
      ...(replacement || {}),
    };
    replacement = null;
    const started = await request('/games/start', body);
    assert.equal(started.duplicate, undefined);
    assert.equal(started.rulesVersion, version);
    assert.equal(started.isTutorial, false);
    assert.equal(started.profile.highestSingleGameScore, 0);
    assert.equal(started.profile.moodBeanBalance, 0);
    assert.deepEqual(started.difficultyProfile, version === 32 ? reviewProfile : version >= 22 ? DEFAULT_V22_DIFFICULTY_PROFILE : undefined);
    const actions = freshActions(started);
    const duplicate = await request('/games/start', body);
    assert.equal(duplicate.duplicate, true);
    assert.equal(duplicate.seed, started.seed);
    assert.deepEqual(duplicate.difficultyProfile, started.difficultyProfile);
    let sessionToken = started.sessionToken;
    if (version >= 10) {
      const saveBody = { roundId: started.roundId, sessionToken, actions, elapsedMs: 0 };
      const saved = await request('/games/checkpoint', saveBody);
      assert.equal(saved.actionCount, actions.length);
      assert.deepEqual(saved.difficultyProfile, started.difficultyProfile);
      const resumeBody = {
        roundId: started.roundId,
        requestId: `resume${version}${stamp}`,
        expectedGeneration: started.generation,
        maxRulesVersion: 32,
      };
      if (version >= 16) {
        assert.equal((await request('/games/resume', { ...resumeBody, maxRulesVersion: version - 1 }, 409)).errorCode, 'BOARD_RULES_UNSUPPORTED');
      }
      const recovered = await request('/games/resume', resumeBody);
      assert.equal(recovered.rulesVersion, version);
      assert.deepEqual(recovered.actions, actions);
      assert.deepEqual(recovered.difficultyProfile, started.difficultyProfile);
      assert.notEqual(recovered.sessionToken, sessionToken);
      assert.equal((await request('/games/checkpoint', saveBody, 409)).errorCode, 'ROUND_SESSION_CONFLICT');
      sessionToken = recovered.sessionToken;
    }
    await wait(6000);
    const settlement = {
      roundId: started.roundId,
      startedAt: started.startedAt || Date.now() - 6000,
      endedAt: Date.now(),
      score: 0,
      collectedMoodBeanCount: 0,
      actions,
      ...(sessionToken ? { sessionToken } : {}),
    };
    const settled = await request('/games/settlements', settlement);
    assert.equal(settled.accepted, true);
    assert.equal(settled.settlement.awardedMoodBeans, 0);
    assert.equal(settled.settlement.score, 0);
    assert.equal((await request('/games/settlements', settlement)).duplicate, true);
  }
  assert.equal((await request('/games/active')).round, null);
  const realV32Gameplay = await checkV32Gameplay();
  assert.equal((await request('/games/active')).round, null);

  const boards = {};
  for (const type of ['power', 'beans']) {
    const board = await request('/leaderboards?type=' + type);
    assert.equal(board.self.bestScore, 0);
    assert.equal(board.self.rank, null);
    assert.ok(!board.entries.some(entry => entry.playerId === probe.playerId));
    boards[type] = board.entries.map(entry => entry.value);
  }
  assert.equal(boards.power[0], 28660);
  const dawn = await fetch('https://api.tcjstory.cn/health', { signal: AbortSignal.timeout(10000) });
  assert.equal(dawn.status, 200);
  const dawnBody = await dawn.json();
  assert.equal(dawnBody.ok, true);

  const result = {
    passed: true,
    liveHttps: true,
    apiVersion: 37,
    schemaVersion: 13,
    versions,
    configuration: reviewProfile,
    legacyV22Baseline: DEFAULT_V22_DIFFICULTY_PROFILE,
    checkpointResumeAndSettlement: true,
    oldClientRejectedForNewerRound: true,
    oldSessionRejected: true,
    startAndSettlementIdempotency: true,
    shopQuotes: quotes,
    probeZeroScoreAndBeans: true,
    productionScore28660Preserved: true,
    productionGuestLoginRejected: true,
    queryTokenRejected: true,
    gmAndRiskExportDisabled: true,
    dawnHealthy: true,
    realV32Gameplay,
  };
  fs.writeFileSync('/output/production-smoke-result.json', JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ passed: true, apiVersion: 37, versions, topScore: boards.power[0], realV32Gameplay }));
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
