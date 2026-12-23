const assert = require('node:assert/strict');
const { setTimeout: wait } = require('node:timers/promises');
const { default: BoardEngine, DEFAULT_V22_DIFFICULTY_PROFILE, MAX_ACTION_APPENDS } = require(process.argv[2]);

const reviewProfile = require(process.argv[3]);
const reviewProfileV32 = require(process.argv[4]);
const base = process.env.REVIEW_SMOKE_API_BASE || 'https://staging-api.tcjstory.cn/v1/cocos-zyx';
const probe = 'staging_v33_review_' + Date.now().toString(36);
let token;

async function request(route, body, expected = 200, authenticated = true) {
  const response = await fetch(base + route, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(token && authenticated ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  const value = await response.json();
  assert.equal(response.status, expected, `${route}: ${value.errorCode || value.message}`);
  return expected === 200 ? value.data : value;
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

async function checkV33Gameplay() {
  const round = { collectionRule: 'progress_v2', rulesVersion: 33, resumeProtocol: 1, securityProtocol: 1 };
  const started = await request('/games/start', { ...round, roundId: probe + '_real' });
  assert.deepEqual(started.difficultyProfile, reviewProfile);
  assert.equal(started.isTutorial, false);
  const board = new BoardEngine();
  board.resetBoard(started.seed, false, 33, started.heartRescueEligible, started.difficultyProfile);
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
  assert.ok(firstWide && board.canCheckpoint(), 'V33 playable progress did not reach a stable four-wide row');
  const saved = await request('/games/checkpoint', { roundId: started.roundId, sessionToken: started.sessionToken,
    actions: board.roundActions, elapsedMs: 0 });
  assert.deepEqual(saved.difficultyProfile, reviewProfile);
  assert.equal(saved.score, board.score);
  const recovered = await request('/games/resume', { roundId: started.roundId, requestId: 'resume_' + probe + '_real',
    expectedGeneration: started.generation, maxRulesVersion: 33 });
  assert.equal(recovered.score, board.score);
  assert.deepEqual(recovered.difficultyProfile, reviewProfile);
  assert.deepEqual(recovered.actions, board.roundActions);
  const replacement = await request('/games/start', { ...round, roundId: probe + '_cleanup',
    replaceRoundId: started.roundId, replacementGeneration: recovered.generation, replaceSessionToken: recovered.sessionToken });
  await wait(5200);
  const result = await request('/games/settlements', { roundId: replacement.roundId, sessionToken: replacement.sessionToken,
    startedAt: replacement.startedAt, endedAt: Date.now(), score: 0, collectedMoodBeanCount: 0,
    actions: [{ type: 'rules', version: 33 }] });
  assert.equal(result.settlement.score, 0);
  return { ...firstWide, checkpointAndResume: true, abandonedWithoutRanking: true };
}

async function main() {
  const health = await request('/health');
  assert.equal(health.apiVersion, 38);
  assert.equal(health.schemaVersion, 13);
  assert.ok(health.capabilities.includes('score-tier-rise-v33'));
  await request('/games/active', null, 401, false);
  const login = await request('/players/bootstrap', { deviceId: probe, includeActiveRound: true, includeRoundStart: true });
  token = login.token;
  assert.ok(token);
  assert.equal(login.activeRound, null);
  assert.equal(login.roundStart.rulesVersion, 33);
  const versions = [5, 15, 20, 21, 22, 31, 32, 33];
  for (const [i, version] of versions.entries()) {
    const body = { roundId: `${probe}_${version}`, collectionRule: 'progress_v2', rulesVersion: version,
      ...(version >= 10 ? { resumeProtocol: 1 } : {}), ...(version >= 13 ? { securityProtocol: 1 } : {}) };
    const started = await request('/games/start', body);
    assert.equal(started.rulesVersion, version);
    assert.equal(started.stamina.current, 9 - i);
    assert.deepEqual(started.difficultyProfile, version === 33 ? reviewProfile
      : version === 32 ? reviewProfileV32 : version >= 22 ? DEFAULT_V22_DIFFICULTY_PROFILE : undefined);
    const retry = await request('/games/start', body);
    assert.equal(retry.duplicate, true);
    assert.equal(retry.seed, started.seed);
    assert.equal(retry.stamina.current, started.stamina.current);
    assert.deepEqual(retry.difficultyProfile, started.difficultyProfile);
    const board = new BoardEngine();
    board.resetBoard(started.seed, started.isTutorial, version, started.heartRescueEligible, started.difficultyProfile);
    const actions = board.roundActions;
    let sessionToken = started.sessionToken;
    if (version >= 10) {
      const saveBody = { roundId: started.roundId, sessionToken, actions, elapsedMs: 0 };
      const saved = await request('/games/checkpoint', saveBody);
      assert.equal(saved.actionCount, actions.length);
      assert.deepEqual(saved.difficultyProfile, started.difficultyProfile);
      const resumeBody = { roundId: started.roundId, requestId: `resume_${probe}_${version}`, expectedGeneration: started.generation, maxRulesVersion: 33 };
      if (version >= 32) {
        const old = await request('/games/resume', { ...resumeBody, maxRulesVersion: version - 1 }, 409);
        assert.equal(old.errorCode, 'BOARD_RULES_UNSUPPORTED');
      }
      const recovered = await request('/games/resume', resumeBody);
      assert.deepEqual(recovered.actions, actions);
      assert.deepEqual(recovered.difficultyProfile, started.difficultyProfile);
      assert.notEqual(recovered.sessionToken, sessionToken);
      const stale = await request('/games/checkpoint', saveBody, 409);
      assert.equal(stale.errorCode, 'ROUND_SESSION_CONFLICT');
      sessionToken = recovered.sessionToken;
    }
    await wait(5200);
    const end = Date.now();
    const settlement = { roundId: started.roundId, startedAt: started.startedAt || end - 5200,
      endedAt: end, score: 0, collectedMoodBeanCount: 0, actions, ...(sessionToken ? { sessionToken } : {}) };
    const settled = await request('/games/settlements', settlement);
    assert.equal(settled.accepted, true);
    assert.equal(settled.settlement.score, 0);
    assert.equal(settled.settlement.awardedMoodBeans, 0);
    assert.equal((await request('/games/settlements', settlement)).duplicate, true);
  }
  assert.equal((await request('/games/active')).round, null);
  const extra = await checkV33Gameplay();
  assert.equal((await request('/games/active')).round, null);
  for (const boardType of ['power', 'beans']) {
    const ranking = await request('/leaderboards?type=' + boardType);
    assert.ok(Array.isArray(ranking.entries));
    assert.equal(ranking.self.rank, null);
    assert.ok(!ranking.entries.some(player => player.playerId === login.profile.playerId));
  }
  console.log(JSON.stringify({ passed: true, apiVersion: 38, schemaVersion: 13, versions,
    configuration: reviewProfile, configurationV32: reviewProfileV32, legacyV22Baseline: DEFAULT_V22_DIFFICULTY_PROFILE,
    checkpointResumeAndSettlement: true, oldClientRejectedForV33: true,
    oldSessionRejected: true, startAndSettlementIdempotency: true, rankingsVerified: true, isolatedZeroScoreProbe: probe, realV33Gameplay: extra }));
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
