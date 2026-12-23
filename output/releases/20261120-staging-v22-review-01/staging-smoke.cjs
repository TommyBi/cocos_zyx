const assert = require('node:assert/strict');
const { setTimeout: wait } = require('node:timers/promises');
const { default: BoardEngine, DEFAULT_V22_DIFFICULTY_PROFILE } = require(process.argv[2]);

const base = 'https://staging-api.tcjstory.cn/v1/cocos-zyx';
const probe = 'staging_v22_review_' + Date.now().toString(36);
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

async function main() {
  const health = await request('/health');
  assert.equal(health.apiVersion, 27);
  assert.equal(health.schemaVersion, 13);
  assert.ok(health.capabilities.includes('remote-difficulty-v22'));
  await request('/games/active', null, 401, false);
  const login = await request('/players/bootstrap', { deviceId: probe, includeActiveRound: true, includeRoundStart: true });
  token = login.token;
  assert.ok(token);
  assert.equal(login.activeRound, null);
  assert.equal(login.roundStart.rulesVersion, 22);
  const versions = [5, 15, 20, 21, 22];
  for (const [i, version] of versions.entries()) {
    const body = { roundId: `${probe}_${version}`, collectionRule: 'progress_v2', rulesVersion: version,
      ...(version >= 10 ? { resumeProtocol: 1 } : {}), ...(version >= 13 ? { securityProtocol: 1 } : {}) };
    const started = await request('/games/start', body);
    assert.equal(started.rulesVersion, version);
    assert.equal(started.stamina.current, 9 - i);
    assert.deepEqual(started.difficultyProfile, version === 22 ? DEFAULT_V22_DIFFICULTY_PROFILE : undefined);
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
      const resumeBody = { roundId: started.roundId, requestId: `resume_${probe}_${version}`, expectedGeneration: started.generation, maxRulesVersion: 22 };
      if (version === 22) {
        const old = await request('/games/resume', { ...resumeBody, maxRulesVersion: 21 }, 409);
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
  for (const boardType of ['power', 'beans']) {
    const ranking = await request('/leaderboards?type=' + boardType);
    assert.ok(Array.isArray(ranking.entries));
    assert.equal(ranking.self.rank, null);
    assert.ok(!ranking.entries.some(player => player.playerId === login.profile.playerId));
  }
  console.log(JSON.stringify({ passed: true, apiVersion: 27, schemaVersion: 13, versions,
    configuration: DEFAULT_V22_DIFFICULTY_PROFILE, checkpointResumeAndSettlement: true, oldClientRejectedForV22: true,
    oldSessionRejected: true, startAndSettlementIdempotency: true, rankingsVerified: true, isolatedZeroScoreProbe: probe }));
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
