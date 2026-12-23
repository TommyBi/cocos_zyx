const fs = require('fs');
const assert = require('node:assert/strict');
const { default: BoardEngine } = require('/app/src/boardEngine');

const probe = JSON.parse(fs.readFileSync('/release/probe-auth.json'));
const base = 'https://api.tcjstory.cn/v1/cocos-zyx';
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function call(path, body, token = probe.token) {
  const response = await fetch(base + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20000),
  });
  return { status: response.status, result: await response.json() };
}

async function req(path, body, status = 200, token = probe.token) {
  const { status: actual, result } = await call(path, body, token);
  assert.equal(actual, status, path.split('?')[0] + ' ' + (result.errorCode || result.message));
  return result;
}

function freshBoard(started) {
  const board = new BoardEngine();
  board.resetBoard(started.seed, started.isTutorial, started.rulesVersion, !!started.heartRescueEligible);
  assert.equal(board.score, 0);
  assert.equal(board.roundCollectedMoodBeans, 0);
  return board.roundActions;
}

(async () => {
  const health = (await req('/health')).data;
  assert.equal(health.apiVersion, 26);
  assert.equal(health.schemaVersion, 12);
  for (const capability of ['lightning-ten-rows-v15', 'round-tool-share-v20', 'short-opening-v21']) {
    assert.ok(health.capabilities.includes(capability), capability);
  }
  assert.equal((await req('/players/bootstrap', { deviceId: 'unauth_release_probe' }, 401, '')).errorCode, 'WECHAT_LOGIN_REQUIRED');
  await req('/games/active', null, 401, '');
  await req('/games/active?token=query', null, 401, '');
  for (const route of ['/debug/profile', '/debug/reset']) await req(route, {}, 404);
  for (const route of ['/admin/risks/export', '/realm/state', '/rewards']) await req(route, null, 404);

  const quotes = [];
  for (const [item, price] of [['stamina', 3], ['reviveCard', 25]]) {
    const quoted = await req('/shop/exchanges', { item, actionId: 'quote_' + item + '_api26', price: 0, quantity: 999 }, 409);
    assert.equal(quoted.errorCode, 'BEANS_INSUFFICIENT');
    assert.ok(quoted.message.includes(String(price)), item);
    quotes.push({ item, price });
  }

  const versions = [12, 15, 20, 21, 5];

  let active = (await req('/games/active')).data.round;
  let replacement = null;
  if (active) {
    const resumed = (await req('/games/resume', {
      roundId: active.roundId, requestId: 'replaceprobe' + Date.now().toString(36),
      expectedGeneration: active.generation, maxRulesVersion: 21,
    })).data;
    replacement = { replaceRoundId: active.roundId, replacementGeneration: resumed.generation, replaceSessionToken: resumed.sessionToken };
  }

  const opened = [];
  for (const version of versions) {
    const body = {
      roundId: 'prod26v' + version + Date.now().toString(36),
      collectionRule: 'progress_v2', rulesVersion: version,
      ...(version >= 10 ? { resumeProtocol: 1 } : {}),
      ...(version >= 13 ? { securityProtocol: 1 } : {}),
      ...(replacement || {}),
    };
    if (replacement) assert.ok(version >= 10);
    replacement = null;
    const started = (await req('/games/start', body)).data;
    assert.equal(started.duplicate, undefined);
    assert.equal(started.rulesVersion, version);
    assert.equal(started.isTutorial, false);
    assert.equal(started.profile.highestSingleGameScore, 0);
    assert.equal(started.profile.moodBeanBalance, 0);
    assert.deepEqual(started.profile.inventory, { hammer: 0, magicWand: 0, reviveCard: 0 });
    const actions = freshBoard(started);
    const duplicate = (await req('/games/start', body)).data;
    assert.equal(duplicate.duplicate, true);
    assert.equal(duplicate.seed, started.seed);
    if (version >= 16) {
      assert.equal((await req('/games/resume', {
        roundId: started.roundId, requestId: 'oldrule' + version + Date.now().toString(36),
        expectedGeneration: started.generation, maxRulesVersion: version - 1,
      }, 409)).errorCode, 'BOARD_RULES_UNSUPPORTED');
    }
    if (version >= 10) {
      assert.equal((await req('/games/checkpoint', {
        roundId: started.roundId, sessionToken: started.sessionToken, actions, elapsedMs: 0,
      })).data.actionCount, actions.length);
      const resumed = (await req('/games/resume', {
        roundId: started.roundId, requestId: 'resume' + version + Date.now().toString(36),
        expectedGeneration: started.generation, maxRulesVersion: 21,
      })).data;
      assert.equal(resumed.rulesVersion, version);
      assert.notEqual(resumed.sessionToken, started.sessionToken);
      assert.equal((await req('/games/checkpoint', {
        roundId: started.roundId, sessionToken: started.sessionToken, actions, elapsedMs: 0,
      }, 409)).errorCode, 'ROUND_SESSION_CONFLICT');
      started.sessionToken = resumed.sessionToken;
    }
    await sleep(6000);
    const startedAt = started.startedAt || Date.now() - 6000;
    const settle = {
      roundId: started.roundId, startedAt, endedAt: Date.now(), score: 0, collectedMoodBeanCount: 0,
      actions, ...(started.sessionToken ? { sessionToken: started.sessionToken } : {}),
    };
    const settled = (await req('/games/settlements', settle)).data;
    assert.equal(settled.accepted, true);
    assert.equal(settled.settlement.awardedMoodBeans, 0);
    assert.equal(settled.settlement.score, 0);
    assert.equal((await req('/games/settlements', settle)).data.duplicate, true);
  }
  assert.equal((await req('/games/active')).data.round, null);

  const boards = {};
  for (const type of ['power', 'beans']) {
    const board = (await req('/leaderboards?type=' + type)).data;
    assert.equal(board.self.bestScore, 0);
    assert.equal(board.self.rank, null);
    assert.ok(!board.entries.some(entry => entry.playerId === probe.playerId));
    boards[type] = board.entries.map(entry => [entry.playerId, entry.value]);
  }
  assert.equal(boards.power[0][1], 28660);
  const dawn = await fetch('https://api.tcjstory.cn/health', { signal: AbortSignal.timeout(10000) });
  assert.equal(dawn.status, 200);
  const result = {
    passed: true, liveHttps: true, healthVersion: 26, schemaVersion: 12,
    legacyVersions: [5, 12, 15, 20], currentVersion: 21,
    startAndSettlementIdempotency: true, checkpointAndResume: true, oldSessionRejected: true,
    olderRulesCannotResumeNewerRound: true, shopQuotes: quotes,
    dualLeaderboardsCaptured: true, probeZeroScoreAndBeans: true, productionScore28660Preserved: true,
    productionGuestLoginRejected: true, queryTokenRejected: true, gmAndRiskExportDisabled: true,
    dawnHealthy: true, realWeChatLoginNotReplayed: true,
  };
  fs.writeFileSync('/release/production-smoke-result.json', JSON.stringify(result, null, 2));
  fs.writeFileSync('/release/leaderboards.json', JSON.stringify(boards));
  console.log(JSON.stringify(result));
})().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
