const assert = require('node:assert/strict');
const { setTimeout: wait } = require('node:timers/promises');
const { createHash, randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../../..');
const { default: BoardEngine, DEFAULT_V22_DIFFICULTY_PROFILE, MAX_ACTION_APPENDS } = require(path.join(root, 'server/src/boardEngine'));
const reviewProfile = require(path.join(root, 'docs/difficulty-v33-score-rise.json'));
const reviewProfileV32 = require(path.join(root, 'docs/difficulty-v32-harder-peak.json'));
const base = 'https://staging-api.tcjstory.cn/v1/cocos-zyx';
const clientVersion = '2026.12.15.01';
const runKey = process.env.STAGING_SMOKE_RUN || randomUUID();
assert.match(runKey, /^[a-f0-9-]{32,36}$/);
const probe = 'staging_footprints_video_' + runKey.replace(/-/g, '');
const referer = 'https://servicewechat.com/wxdc39c78bfd045896/0/page-frame.html';
const plan = {manifestSha256: '2d16b3df4678c1873c204953752f694d55795a03b175fc68a2421a9004315f81'};
const chongqing = require(path.join(root, 'server/src/footprints-art/v4/chongqing/manifest.json'));
const chengduManifestPath = path.join(root, 'server/src/footprints-art/v4/chengdu/manifest.json');
const chengduBytes = fs.readFileSync(chengduManifestPath);
const chengdu = JSON.parse(chengduBytes);
assert.equal(createHash('sha256').update(chengduBytes).digest('hex'), plan.manifestSha256);
const returningProfile = { ...reviewProfile, openingActions: 10 };
let token;

async function request(route, body, expected = 200, authenticated = true, video = false) {
  const init = {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', 'X-Client-Version': clientVersion,
      ...(video ? { 'X-Footprints-Video': '1' } : {}),
      ...(token && authenticated ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  };
  let response;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      response = await fetch(base + route, { ...init, redirect: 'error', signal: AbortSignal.timeout(15000) });
      if (![502, 503, 504].includes(response.status) || attempt === 2) break;
      await response.arrayBuffer();
    } catch (error) {
      if (attempt === 2) throw new Error('Staging 网络请求失败 ' + route + ' (' + error.name + ')');
    }
    await wait(500 * (attempt + 1));
  }
  const value = await response.json();
  const diagnostics = /^[A-Z_0-9]{1,60}$/.test(value.errorCode || '') ? value.errorCode : '';
  assert.equal(response.status, expected, route + ' HTTP ' + response.status + ' ' + diagnostics);
  return expected === 200 ? value.data : value;
}

function playableMove(board, variation, step) {
  const hint = board.findEliminationHint();
  if (hint && (variation === 0 || (step + variation) % 7 !== 0)) return board.movePiece(hint.id, hint.offset);
  const lightning = board.pieces.find(piece => piece.lightning);
  if (lightning) return !!board.activateLightning(lightning.id);
  const bomb = board.pieces.find(piece => piece.bomb);
  if (bomb) return !!board.detonateBomb(bomb.id);
  const first = variation ? (step + variation) % board.pieces.length : 0;
  for (let index = 0; index < board.pieces.length; index++) {
    const piece = board.pieces[(first + index) % board.pieces.length];
    const range = board.getMoveRange(piece.id);
    const offset = variation % 2 && range.max > 0 ? 1 : range.min < 0 ? -1 : range.max > 0 ? 1 : 0;
    if (offset) return board.movePiece(piece.id, offset);
  }
  return false;
}

function highScoreCheckpoint(started, variation) {
  const board = new BoardEngine();
  board.resetBoard(started.seed, false, 34, started.heartRescueEligible, started.difficultyProfile);
  let firstWide;
  for (let step = 0; step < 120 && !board.isGameOver(); step++) {
    if (!playableMove(board, variation, step)) break;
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
  if (firstWide && board.canCheckpoint()) return { board, firstWide };
}

async function checkV34Gameplay() {
  const round = { collectionRule: 'progress_v2', rulesVersion: 34, resumeProtocol: 1, securityProtocol: 1 };
  const started = await request('/games/start', { ...round, roundId: probe + '_real' });
  assert.deepEqual(started.difficultyProfile, returningProfile);
  assert.equal(started.isTutorial, false);


  let checkpoint;
  for (let variation = 0; variation < 24 && !checkpoint; variation++) {
    checkpoint = highScoreCheckpoint(started, variation);
  }
  assert.ok(checkpoint, '真实 V34 对局须达到可存档的四格阶段');
  const { board, firstWide } = checkpoint;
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
  return { ...firstWide, checkpointAndResume: true, abandonedWithoutRanking: true };
}


async function verifyCityCdn(id, remote, manifest, files) {
  assert.equal(remote.artRoot, 'https://cdn.tcjstory.cn/cocos-zyx/footprints/v4/' + id);
  assert.deepEqual(remote.canvas, manifest.canvas);
  assert.deepEqual(remote.bases, manifest.bases);
  assert.equal(remote.blur, manifest.blur);
  assert.equal(remote.title, manifest.title);
  const actualLayers = new Map(remote.unlocks.map(item => [item.id, item.layer]));
  assert.equal(actualLayers.size, manifest.elements.length);
  for (const item of manifest.elements) assert.deepEqual(actualLayers.get(item.id), item.layer);
  assert.ok(remote.unlocks.every(item => item.beanCost === undefined));
  const samples = [];
  for (const file of new Set(files)) {
    const expected = manifest.files[file];
    assert.ok(expected, 'CDN 取样文件必须属于冻结清单');
    const response = await fetch(remote.artRoot + '/' + file, { headers: { Referer: referer },
      redirect: 'error', signal: AbortSignal.timeout(15000) });
    assert.equal(response.status, 200, file);
    assert.equal(response.headers.get('content-type'), file.endsWith('.png') ? 'image/png' : 'image/jpeg');
    assert.match(response.headers.get('cache-control'), /immutable/);
    const body = Buffer.from(await response.arrayBuffer());
    assert.equal(body.length, expected.bytes);
    const digest = createHash('sha256').update(body).digest('hex');
    assert.equal(digest, expected.sha256);
    samples.push({ file, bytes: body.length, sha256: digest });
  }
  return samples;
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
  const extraCdn = {};
  for (const city of cities.slice(3)) {
    const fixture = frozen.cities.find(item => item.id === city.id);
    const state = await request('/footprints/cities/' + city.id, null, 200, true, true);
    assert.equal(city.entryCost, 50);
    assert.equal(city.caption, fixture.caption);
    assert.equal(city.region, fixture.region);
    assert.equal(state.scene.id, city.id);
    assert.equal(state.owned, false);
    assert.equal(state.scene.unlocks.length, city.total);
    extraCdn[city.id] = await verifyCityCdn(city.id, state.scene, fixture.art, [fixture.art.blur,fixture.art.window.file]);
  }
  const [homeTown, teaTown] = cities;
  assert.equal(homeTown.owned, true);
  assert.equal(homeTown.entryCost, undefined);
  assert.equal(homeTown.count, 0);
  assert.equal(teaTown.owned, false);
  assert.equal(teaTown.count, 0);
  assert.equal(teaTown.entryCost, 50);
  const cqRoute = '/footprints/cities/chongqing', cdRoute = '/footprints/cities/chengdu';
  const cq = await request(cqRoute), cd = await request(cdRoute);
  assert.equal(cq.owned, true);
  assert.deepEqual(cq.unlocked, []);
  assert.deepEqual(cq.available, ['restaurant-sign', 'teal-car', 'bench-cat']);
  assert.deepEqual(Object.keys(cq.prices), cq.available);
  assert.equal(cd.owned, false);
  assert.equal(cd.entryCost, 50);
  assert.deepEqual(cd.unlocked, []);
  assert.deepEqual(cd.available, []);
  assert.deepEqual(cd.prices, {});
  assert.deepEqual(cd.scene.unlocks.slice(0, 3).map(item => item.id), ['jinli-plaque', 'left-tree', 'dufu-cottage']);
  const { glimpse } = await request('/footprints/home');
  assert.equal(glimpse.cityId, 'chongqing');
  assert.equal(glimpse.artRoot, cq.scene.artRoot);
  assert.equal(glimpse.file, chongqing.window.file);
  assert.deepEqual(glimpse.overlays, []);
  const legacy = await request('/footprints/chongqing');
  assert.deepEqual(legacy.unlocked, cq.unlocked);
  assert.deepEqual(legacy.available, cq.available);
  const cqSamples = await verifyCityCdn('chongqing', cq.scene, chongqing,
    [glimpse.file, cq.scene.blur, ...cq.scene.bases.map(layer => layer.file)]);
  const stage = chengdu.elements.find(item => item.id === 'opera-stage');
  const cdSamples = await verifyCityCdn('chengdu', cd.scene, chengdu,
    [chengdu.window.file, cd.scene.blur, ...cd.scene.bases.map(layer => layer.file),
      cd.scene.unlocks[0].layer.file, stage.layer.file, stage.glimpse.file]);
  const visit = await request(cqRoute + '/visits', {});
  assert.equal(visit.activeCityId, 'chongqing');
  const first = cq.available[0];
  assert.equal((await request(cqRoute + '/unlocks', { elementId: first, expectedBeanCost: cq.prices[first] }, 409)).errorCode, 'BEANS_INSUFFICIENT');
  assert.equal((await request(cdRoute + '/visits', {}, 409)).errorCode, 'FOOTPRINT_CITY_LOCKED');
  assert.equal((await request(cdRoute + '/unlocks', { elementId: 'jinli-plaque', expectedBeanCost: 3 }, 409)).errorCode, 'FOOTPRINT_CITY_LOCKED');
  assert.equal((await request(cdRoute + '/pass', { expectedBeanCost: 99 }, 409)).errorCode, 'FOOTPRINT_PRICE_CHANGED');
  assert.equal((await request(cdRoute + '/pass', { expectedBeanCost: 50 }, 409)).errorCode, 'BEANS_INSUFFICIENT');
  const [cqAgain, cdAgain] = await Promise.all([request(cqRoute), request(cdRoute)]);
  assert.deepEqual(cqAgain.available, cq.available);
  assert.deepEqual(cqAgain.unlocked, []);
  assert.equal(cdAgain.profile.moodBeanBalance, 0);
  assert.equal(cdAgain.owned, false);
  assert.deepEqual(cdAgain.unlocked, []);
  assert.deepEqual(cdAgain.available, []);
  const cachedRoute = await fetch(base + '/footprints', { headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(15000) });
  assert.equal(cachedRoute.status, 200);
  assert.equal(cachedRoute.headers.get('Cache-Control'), 'no-store');
  assert.equal(cachedRoute.headers.get('X-Footprints-Revision'), createHash('sha256').update(fs.readFileSync(path.join(__dirname,'cities.json'))).digest('hex'));
  assert.ok((await request(cqRoute+'/pass', {expectedBeanCost:50})).duplicate);
  await cachedRoute.arrayBuffer();
  assert.deepEqual(cq.prices, { 'restaurant-sign': 1, 'teal-car': 1, 'bench-cat': 1 });
  const upgraded = (path, body, status) => request(path, body, status, true, true);
  const newCq = await upgraded(cqRoute), newCd = await upgraded(cdRoute);
  const config = require(root + '/server/src/footprints-cities').prepareCities().published;
  const kmPath='/footprints/cities/kunming';
  const newKm=await upgraded(kmPath);
  const kmManifest=require(root+'/server/src/footprints-art/v4/kunming/manifest.json');
  assert.equal(newKm.owned, false);
  assert.equal(newKm.entryCost, 50);
  assert.deepEqual(newKm.available, []);
  assert.equal((await upgraded(kmPath+'/pass', {expectedBeanCost:50},409)).errorCode,'BEANS_INSUFFICIENT');
  const kmSamples=await verifyCityCdn('kunming',newKm.scene,kmManifest,Object.keys(kmManifest.files));
  const videoIds = {};
  for (const [id, state] of [['chongqing', newCq], ['chengdu', newCd], ['kunming', newKm]]) {
    videoIds[id] = state.scene.unlocks.filter(o => o.unlockMethod === 'video').map(o => o.id);
    assert.equal(videoIds[id].length, {chongqing:10, chengdu:9, kunming:7}[id]);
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
  assert.deepEqual(lit.unlocked, [elementId]);
  assert.equal(lit.profile.footprintStars,1);
  const starBoard=await request('/leaderboards?type=stars');assert.equal(starBoard.self.value,1);assert.equal(starBoard.self.footprintStars,1);
  assert.equal(lit.profile.moodBeanBalance, 0);
  assert.equal((await upgraded(cqRoute + '/unlocks', claim)).duplicate, true);
  assert.deepEqual((await request(cqRoute)).unlocked, [elementId]);
  return { routes, extraCdn, videoIds, videoReceipts: { requiresCompletion:true, zeroBalanceUnlock:true, idempotent:true, oldClientSeesOwnership:true, originalQuoteForOldClient:1, protocolSimulation:true }, playableCities: cities.map(city => ({ id: city.id, decorations: city.total })),
    chongqingPricedWindow: cq.available, chengduOpenFromIncompleteChongqing: true, chengduEntryCost: 50,
    chengduFirstIdsInScene: cd.scene.unlocks.slice(0,3).map(item => item.id),
    chengduNewAccountBalanceBeforeAndAfter: [0, 0], chengduUnownedVisitAndPurchaseDenied: true,
    staleEntryQuoteRejected: true, insufficientEntryFundsRejected: true, chengduPassAcquiredInHttpsSmoke: false,
    deniedTransactionsPreserveProgress: true, currentGlimpse: glimpse.cityId, coldGlimpseOverlays: 0,
    referencedLayersCompared: { chongqing: 48, chengdu: 43, kunming: 32 }, cdn: { chongqing: cqSamples, chengdu: cdSamples, kunming: kmSamples },
    chengduManifestSha256: plan.manifestSha256, directoryCache: 'no-store', anonymousDenied: true, gmDisabled: true };
}

async function main() {
  const health = await request('/health');
  assert.equal(health.apiVersion, 43);
  assert.equal(health.schemaVersion, 18);
  assert.ok(health.capabilities.includes('top-space-rise-v34'));
  await request('/games/active', null, 401, false);
  const login = await request('/players/bootstrap', { deviceId: probe, clientVersion, includeActiveRound: true, includeRoundStart: true });
  token = login.token;
  assert.ok(token);
  assert.equal(login.activeRound, null);
  await request('/debug/profile', {}, 404);
  await request('/debug/reset', {}, 404);
  await request('/debug/footprints/cities/chengdu/reset', {}, 404);
  const footprints = await checkFootprints();
  assert.equal(login.roundStart.rulesVersion, 34);
  const versions = [5, 15, 22, 31, 34, 34, 32, 33];
  const perVersion = [];
  for (const [i, version] of versions.entries()) {
    const body = { roundId: `${probe}_${i}_${version}`, collectionRule: 'progress_v2', rulesVersion: version,
      ...(version >= 10 ? { resumeProtocol: 1 } : {}), ...(version >= 13 ? { securityProtocol: 1 } : {}) };
    const started = await request('/games/start', body);
    const clientStartedAt = Date.now();
    assert.equal(started.rulesVersion, version);
    assert.equal(started.stamina.current, 9 - i);
    assert.deepEqual(started.difficultyProfile, version === 34 && i >= 5 ? returningProfile : version >= 33 ? reviewProfile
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
      const resumeBody = { roundId: started.roundId, requestId: `resume_${probe}_${i}_${version}`, expectedGeneration: started.generation, maxRulesVersion: 34 };
      if (version >= 32) {
        const old = await request('/games/resume', { ...resumeBody, maxRulesVersion: version - 1 }, 409);
        assert.equal(old.errorCode, 'BOARD_RULES_UNSUPPORTED');
      }
      const recovered = await request('/games/resume', resumeBody);
      assert.deepEqual(recovered.actions, actions);
      assert.deepEqual(recovered.difficultyProfile, started.difficultyProfile);
      assert.ok(recovered.sessionToken && recovered.sessionToken !== sessionToken, '续玩须轮换会话凭据');
      const stale = await request('/games/checkpoint', saveBody, 409);
      assert.equal(stale.errorCode, 'ROUND_SESSION_CONFLICT');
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
    assert.equal((await request('/games/settlements', settlement)).duplicate, true);
    perVersion.push({ version, roundNumber: i + 1, openingActions: started.difficultyProfile?.openingActions, started: true, duplicateStartSameSeedAndStamina: true,
      checkpointAndResume: version >= 10, staleSessionRejected: version >= 10,
      unsupportedReaderRejected: version >= 32, acceptedSettlement: true, idempotentSettlement: true });
  }
  assert.equal((await request('/games/active')).round, null);
  const extra = await checkV34Gameplay();
  assert.equal((await request('/games/active')).round, null);
  for (const boardType of ['power', 'beans']) {
    const ranking = await request('/leaderboards?type=' + boardType);
    assert.ok(Array.isArray(ranking.entries));
    assert.equal(ranking.self.rank, null);
    assert.ok(!ranking.entries.some(player => player.playerId === login.profile.playerId));
  }
  console.log(JSON.stringify({ passed: true, apiVersion: 43, schemaVersion: 18, versions,
    configuration: reviewProfile, returningProfile, configurationV32: reviewProfileV32, legacyV22Baseline: DEFAULT_V22_DIFFICULTY_PROFILE,
    checkpointResumeAndSettlement: true, oldClientRejectedForV34: true,
    oldSessionRejected: true, startAndSettlementIdempotency: true, rankingsVerified: true, isolatedTestAccounts: 1, rankingEntered: false, clientVersion, perVersion, realV34Gameplay: extra, footprints }));
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
