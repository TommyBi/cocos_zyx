const assert = require('node:assert/strict');
const { setTimeout: wait } = require('node:timers/promises');
const { default: BoardEngine, DEFAULT_V22_DIFFICULTY_PROFILE, MAX_ACTION_APPENDS } = require(process.argv[2]);

const reviewProfile = require(process.argv[3]);
const reviewProfileV32 = require(process.argv[4]);
const base = process.env.REHEARSAL_API;
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+\/v1\/cocos-zyx$/);
const probe = 'prod_copy_footprints_' + Date.now().toString(36);
const returningProfile = { ...reviewProfile, openingActions: 10 };
let token;

async function request(route, body, expected = 200, authenticated = true, retry = true, video = false) {
  const response = await fetch(base + route, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', 'X-Client-Version': '2026.12.14.01', ...(video ? {'X-Footprints-Video':'1'} : {}), ...(token && authenticated ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  const value = await response.json();
  if (retry && response.status === 429 && expected !== 429) {
    const seconds = Number(response.headers.get('Retry-After'));
    assert.ok(Number.isInteger(seconds) && seconds > 0 && seconds <= 60);
    await wait(seconds * 1000 + 100);
    return request(route, body, expected, authenticated, false, video);
  }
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

async function checkV34Gameplay() {
  const round = { collectionRule: 'progress_v2', rulesVersion: 34, resumeProtocol: 1, securityProtocol: 1 };
  const started = await request('/games/start', { ...round, roundId: probe + '_real' });
  assert.deepEqual(started.difficultyProfile, returningProfile);
  assert.equal(started.isTutorial, false);
  const board = new BoardEngine();
  board.resetBoard(started.seed, false, 34, started.heartRescueEligible, started.difficultyProfile);
  let playableProgress;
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
    if (board.score > 0 && board.difficultyActionCount >= 11 && board.canCheckpoint()) {
      playableProgress = { score: board.score, rows: board.roundClearedRows, actions: board.difficultyActionCount };
      break;
    }
  }
  assert.ok(playableProgress, 'V34 playable progress did not reach a stable checkpoint after scoring');
  const saved = await request('/games/checkpoint', { roundId: started.roundId, sessionToken: started.sessionToken,
    actions: board.roundActions, elapsedMs: 0 });
  assert.deepEqual(saved.difficultyProfile, returningProfile);
  assert.equal(saved.score, board.score);
  const recovered = await request('/games/resume', { roundId: started.roundId, requestId: 'resume_' + probe + '_real',
    expectedGeneration: started.generation, maxRulesVersion: 34 });
  assert.equal(recovered.score, board.score);
  assert.deepEqual(recovered.difficultyProfile, returningProfile);
  assert.deepEqual(recovered.actions, board.roundActions);
  const replacement = await request('/games/start', { ...round, roundId: probe + '_cleanup',
    replaceRoundId: started.roundId, replacementGeneration: recovered.generation, replaceSessionToken: recovered.sessionToken });
  const replacementStartedAt = Date.now();
  await wait(5500);
  const result = await request('/games/settlements', { roundId: replacement.roundId, sessionToken: replacement.sessionToken,
    startedAt: replacementStartedAt, endedAt: Date.now(), score: 0, collectedMoodBeanCount: 0,
    actions: [{ type: 'rules', version: 34 }] });
  assert.equal(result.settlement.score, 0);
  return { ...playableProgress, checkpointAndResume: true, abandonedWithoutRanking: true };
}


async function checkFootprints() {
  await request('/footprints', null, 401, false);
  const directory = await request('/footprints');
  assert.equal(directory.activeCityId, 'chongqing');
  const cities = directory.cities.filter(city => city.available);
  assert.deepEqual(cities.map(city => city.id), ['chongqing', 'chengdu', 'kunming', 'guiyang', 'shanghai', 'guangzhou', 'beijing', 'wuhan', 'xian', 'hongkong']);
  assert.deepEqual(cities.map(city => city.total), [48, 43, 32, 18, 30, 18, 30, 30, 26, 22]);
  assert.ok(directory.routes.find(route => route.region === '西南').unlocked);
  assert.ok(directory.cities.find(city => city.name === '贵阳').available);
  assert.ok(!directory.cities.find(city => city.name === '澳门').available);
  assert.ok(!directory.cities.find(city => city.name === '哈尔滨').available);
  const frozen = require('./cities.json');
  const routes = [...new Set(cities.map(item => item.region))];
  assert.deepEqual(directory.routes.filter(item => item.ready && item.unlocked).map(item => item.region), routes);
  for (const city of cities) {
    const item = frozen.cities.find(x => x.id === city.id);
    assert.equal(city.caption,item.caption);
    assert.equal(city.region,item.region);
    const data = await request('/footprints/cities/'+city.id);
    assert.equal(data.scene.unlocks.length,city.total);
  }
  const chengdu = directory.cities.find(city => city.id === 'chengdu');
  assert.equal(chengdu.available, true);
  assert.equal(chengdu.entryCost, 50);
  assert.equal(chengdu.total, 43);
  assert.equal(directory.cities.find(c=>c.id==='kunming').completionQuote,require('/scripts/cities.json').cities.find(c=>c.id==='kunming').completionQuote);
  assert.equal(chengdu.owned, false);
  const town = directory.cities.find(city => city.id === 'chongqing');
  assert.equal(town.total, 48);
  assert.equal(town.owned, true);
  assert.equal(town.entryCost, undefined);

  const detail = await request('/footprints/cities/chongqing');
  assert.equal(detail.owned, true);
  assert.equal(detail.scene.unlocks.length, 48);
  assert.deepEqual(detail.unlocked, []);
  assert.equal(detail.available.length, 3);
  assert.deepEqual(Object.keys(detail.prices), detail.available);
  assert.ok(detail.scene.unlocks.every(offer => offer.beanCost === undefined));
  assert.equal(detail.scene.artRoot, 'https://cdn.tcjstory.cn/cocos-zyx/footprints/v4/chongqing');
  const { glimpse } = await request('/footprints/home');
  assert.equal(glimpse.artRoot, detail.scene.artRoot);


  const visit = await request('/footprints/cities/chongqing/visits', {});
  assert.equal(visit.activeCityId, 'chongqing');
  const first = detail.available[0];
  const notEnough = await request('/footprints/cities/chongqing/unlocks',
    { elementId: first, expectedBeanCost: detail.prices[first] }, 409);
  assert.equal(notEnough.errorCode, 'BEANS_INSUFFICIENT');
  const reloaded = await request('/footprints/cities/chongqing');
  assert.deepEqual(reloaded.available, detail.available);
  assert.equal(reloaded.profile.moodBeanBalance, 0);
  const cachedRoute = await fetch(base + '/footprints', { headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(15000) });
  assert.equal(cachedRoute.headers.get('Cache-Control'), 'no-store');
  await cachedRoute.arrayBuffer();
  const cqRoute='/footprints/cities/chongqing', cdRoute='/footprints/cities/chengdu';
  assert.equal(detail.prices['bench-cat'],1);
  const upgraded = (path, body, status) => request(path, body, status, true, true, true);
  const newCq = await upgraded(cqRoute), newCd = await upgraded(cdRoute);
  const config = require('/app/src/footprints-cities').prepareCities().published;
  const videoIds = {};
  for (const [id, state] of [['chongqing', newCq], ['chengdu', newCd], ['kunming', await upgraded('/footprints/cities/kunming')]]) {
    videoIds[id] = state.scene.unlocks.filter(o => o.unlockMethod === 'video').map(o => o.id);
    assert.equal(videoIds[id].length, {chongqing:10,chengdu:9,kunming:7}[id]);
    assert.deepEqual(videoIds[id], config.get(id).unlocks.filter(o => o.unlockMethod === 'video').map(o => o.id));
  }
  const elementId = 'bench-cat';
  assert.equal(newCq.prices[elementId], 0);
  assert.equal((await upgraded(cdRoute + '/video-intents', {elementId:videoIds.chengdu[0]}, 409)).errorCode, 'FOOTPRINT_CITY_LOCKED');
  assert.equal((await upgraded(cqRoute + '/unlocks', {elementId, expectedBeanCost:0}, 409)).errorCode, 'FOOTPRINT_VIDEO_REQUIRED');
  const intent = await upgraded(cqRoute + '/video-intents', {elementId});
  assert.ok(intent.intentId);
  assert.equal((await upgraded(cqRoute + '/unlocks', {elementId, expectedBeanCost:0, intentId:intent.intentId}, 409)).errorCode, 'FOOTPRINT_VIDEO_REQUIRED');
  await wait(Math.max(0,intent.minClaimAt - Date.now()) + 160);
  assert.equal((await upgraded('/games/reward-intents/complete', {intentId:intent.intentId})).completed, true);
  const claim = {elementId, expectedBeanCost:0, intentId:intent.intentId};
  const lit = await upgraded(cqRoute + '/unlocks', claim);
  assert.equal(lit.duplicate, false);
  assert.equal(lit.starsAdded,1);
  assert.deepEqual(lit.unlocked, [elementId]);
  assert.equal(lit.profile.moodBeanBalance, 0);
  assert.equal((await upgraded(cqRoute + '/unlocks', claim)).duplicate, true);
  assert.deepEqual((await request(cqRoute)).unlocked, [elementId]);
  return { videoIds, videoReceipts: { requiresCompletion:true, zeroBalanceUnlock:true, idempotent:true, oldClientSeesOwnership:true, originalQuoteForOldClient:1, protocolSimulation:true }, playableCities: cities.length, routes, decorations: { chongqing: 48, chengdu: 43, kunming: 32 }, pricedWindow: 3, cdnServing: true, anonymousDenied: true,
    insufficientVerified: true, visitVerified: true, gmDisabled: true };
}

async function main() {
  const health = await request('/health');
  assert.equal(health.apiVersion, 43);
  assert.equal(health.schemaVersion, 18);
  assert.ok(health.capabilities.includes('top-space-rise-v34'));
  await request('/games/active', null, 401, false);
  const guest = await request('/players/bootstrap', { deviceId: probe }, 401, false);
  assert.equal(guest.errorCode, 'WECHAT_LOGIN_REQUIRED');
  token = process.env.REHEARSAL_TOKEN;
  assert.ok(token);
  assert.equal((await request('/games/active')).round, null);
  await request('/debug/profile', {}, 404);
  await request('/debug/reset', {}, 404);
  const footprints = await checkFootprints();
  const versions = [5, 15, 22, 31, 34, 34, 32, 33];
  const openingSteps = [];
  for (const [i, version] of versions.entries()) {
    const body = { roundId: `${probe}_${i}_${version}`, collectionRule: 'progress_v2', rulesVersion: version,
      ...(version >= 10 ? { resumeProtocol: 1 } : {}), ...(version >= 13 ? { securityProtocol: 1 } : {}) };
    const started = await request('/games/start', body);
    const clientStartedAt = Date.now();
    assert.equal(started.rulesVersion, version);
    assert.equal(started.stamina.current, 9 - i);
    assert.deepEqual(started.difficultyProfile, version === 34 && i >= 5 ? returningProfile : version >= 33 ? reviewProfile
      : version === 32 ? reviewProfileV32 : version >= 22 ? DEFAULT_V22_DIFFICULTY_PROFILE : undefined);
    if (version === 34) openingSteps.push({ round: i + 1, steps: started.difficultyProfile.openingActions });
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
      const resumeBody = { roundId: started.roundId, requestId: `resume_${probe}_${i}_${version}`, expectedGeneration: started.generation, maxRulesVersion: 34 };
      if (version === 34) {
        const old = await request('/games/resume', { ...resumeBody, maxRulesVersion: version - 1 }, 409);
        assert.equal(old.errorCode, 'BOARD_RULES_UNSUPPORTED');
      }
      const recovered = await request('/games/resume', resumeBody);
      assert.deepEqual(recovered.actions, actions);
      assert.deepEqual(recovered.difficultyProfile, started.difficultyProfile);
      assert.notEqual(recovered.sessionToken, sessionToken);
      if (version === 34) {
        const stale = await request('/games/checkpoint', saveBody, 409);
        assert.equal(stale.errorCode, 'ROUND_SESSION_CONFLICT');
      }
      sessionToken = recovered.sessionToken;
    }
    await wait(5500);
    const end = Date.now();
    const settlement = { roundId: started.roundId, startedAt: clientStartedAt,
      endedAt: end, score: 0, collectedMoodBeanCount: 0, actions, ...(sessionToken ? { sessionToken } : {}) };
    const settled = await request('/games/settlements', settlement);
    assert.equal(settled.accepted, true);
    assert.equal(settled.settlement.score, 0);
    assert.equal(settled.settlement.awardedMoodBeans, 0);
    if (version === 5 || version === 34) {
      assert.equal((await request('/games/settlements', settlement)).duplicate, true);
    }
  }
  assert.equal((await request('/games/active')).round, null);
  const extra = await checkV34Gameplay();
  assert.equal((await request('/games/active')).round, null);
  for (const boardType of ['power', 'beans']) {
    const ranking = await request('/leaderboards?type=' + boardType);
    assert.ok(Array.isArray(ranking.entries));
    assert.equal(ranking.self.rank, null);
    assert.ok(!ranking.entries.some(player => player.playerId === process.env.REHEARSAL_PLAYER));
  }
  console.log(JSON.stringify({ passed: true, apiVersion: 43, schemaVersion: 18, versions: [...new Set(versions)].sort((a,b) => a-b), openingSteps,
    configuration: reviewProfile, configurationV32: reviewProfileV32, legacyV22Baseline: DEFAULT_V22_DIFFICULTY_PROFILE,
    checkpointResumeAndSettlement: true, oldClientRejectedForV34: true,
    oldSessionRejected: true, startAndSettlementIdempotency: true, rankingsVerified: true, isolatedZeroScoreProbe: probe, realV34Gameplay: extra, footprints }));
}

main().catch(error => { console.error(error.stack); process.exitCode = 1; });
