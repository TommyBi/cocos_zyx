const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = process.argv[2];
const version = '2026.11.21.04';
const profile = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
const expected = 'https://staging-api.tcjstory.cn/v1/cocos-zyx';
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const compiled = read('assets/main/index.js').trimEnd();
const boot = read('game.js');
assert.ok(compiled.includes(version));
assert.ok(boot.includes('window.__ZYX_WECHAT_REVIEW_BUILD__ = true;'));
const autoExecute = compiled.lastIndexOf('},{},[');
assert.ok(autoExecute > 0 && compiled.endsWith(']);'), 'unexpected bundle structure');
const moduleDefinitions = compiled.slice(0, autoExecute) + '},{},[]);';
const environments = ['develop', 'trial', 'release', 'throws'];
const routing = {};
const friendScoreKeys = {};
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);

for (const environment of environments) {
  let ranLoader = false;
  const context = vm.createContext({
    window: { boot() {} },
    wx: {
      request() {},
      getAccountInfoSync() {
        if (environment === 'throws') throw new Error('environment unavailable');
        return { miniProgram: { envVersion: environment } };
      },
    },
    cc: { _RF: { push() {}, pop() {} }, view: {}, sys: {}, macro: {} },
    __globalAdapter: { init() {}, adaptEngine() {} },
    require(name) {
      if (name === './ccRequire') {
        assert.equal(context.window.__ZYX_WECHAT_REVIEW_BUILD__, true);
        ranLoader = true;
        vm.runInContext(moduleDefinitions, context, { timeout: 2000 });
      }
    },
  });
  vm.runInContext(boot, context, { timeout: 3000 });
  assert.ok(ranLoader);
  routing[environment] = context.window.__require('CloudService').getApiBase();
  assert.equal(routing[environment], expected);
  friendScoreKeys[environment] = context.window.__require('WeChatFriends').friendScoreKey();
  assert.equal(friendScoreKeys[environment], 'zyx_best_score_staging_v1');

  const { default: BoardEngine, BOARD_RULES_VERSION, isDifficultyProfile } = context.window.__require('BoardEngine');
  assert.equal(BOARD_RULES_VERSION, 33);
  assert.ok(isDifficultyProfile(profile));
  const create = switches => {
    const board = new BoardEngine();
    board.resetBoard(42, false, 33, false, { ...profile, assistSwitches: switches });
    board.difficultyActionCount = 28;
    board.recentMisses = 3;
    return board;
  };
  close(create(profile.assistSwitches).getAssistanceChance(7, 0), 0.29);
  close(create({ heightBonus: false, missBonus: false, missRow: false, dangerRows: false }).getAssistanceChance(7, 0), 0.15);
  const legacy = new BoardEngine();
  legacy.resetBoard(42, false, 32, false, { ...profile, assistSwitches: { heightBonus: false, missBonus: false, missRow: false, dangerRows: false } });
  assert.equal(legacy.difficultyProfile.assistSwitches, undefined);
  legacy.difficultyActionCount = 28;
  legacy.recentMisses = 3;
  close(legacy.getAssistanceChance(7, 0), 0.29);
  const rising = create(profile.assistSwitches);
  rising.score = 10000;
  rising.scoreTierRiseCount = 0;
  assert.equal(rising.getRiseRowCount(), 1);
  rising.scoreTierRiseCount = 1;
  assert.equal(rising.getRiseRowCount(), 2);
  rising.score = 15000;
  rising.scoreTierRiseCount = 0;
  assert.equal(rising.getRiseRowCount(), 2);

  const widthAt = roll => {
    const board = new BoardEngine();
    board.resetBoard(42, false, 33, false, profile);
    board.difficultyActionCount = 28;
    board.score = 7000;
    assert.equal(Math.round(board.getBaseAssistanceChance() * 100), 5);
    board.getAssistanceChance = () => 0;
    board.pickTargetCells = () => 6;
    const random = board.random.bind(board);
    let draws = 0;
    board.random = () => draws++ === 1 ? roll : random();
    return Math.max(...board.generateNextRow().map(piece => piece.size));
  };
  assert.deepEqual([0.59, 0.60, 0.94, 0.95].map(widthAt), [4, 3, 3, 2]);
}

console.log(JSON.stringify({ version, rulesVersion: 33, markerBeforeModuleLoader: true, routing, friendScoreKeys,
  assistSwitchesVerified: true, legacyV32Verified: true, scoreTierRiseVerified: true,
  verifiedWidthBoundaries: [0.6, 0.95], peakAssistanceAt7000: 0.05 }));
