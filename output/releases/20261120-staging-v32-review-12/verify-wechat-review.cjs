const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = process.argv[2];
const version = '2026.11.20.12';
const profile = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
const expected = 'https://staging-api.tcjstory.cn/v1/cocos-zyx';
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const compiled = read('assets/main/index.js').trimEnd();
const boot = read('game.js');
assert.ok(compiled.includes(version));
const autoExecute = compiled.lastIndexOf('},{},[');
assert.ok(autoExecute > 0 && compiled.endsWith(']);'), 'unexpected bundle structure');
const moduleDefinitions = compiled.slice(0, autoExecute) + '},{},[]);';
const environments = ['develop', 'trial', 'release', 'throws'];
const routing = {};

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
  const { getApiBase } = context.window.__require('CloudService');
  routing[environment] = getApiBase();
  assert.equal(routing[environment], expected);

  const { default: BoardEngine, BOARD_RULES_VERSION, isDifficultyProfile } = context.window.__require('BoardEngine');
  assert.equal(BOARD_RULES_VERSION, 32);
  assert.ok(isDifficultyProfile(profile));
  const widthAt = roll => {
    const board = new BoardEngine();
    board.resetBoard(42, false, 32, false, profile);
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

console.log(JSON.stringify({ version, rulesVersion: 32, markerBeforeModuleLoader: true, routing,
  verifiedWidthBoundaries: [0.6, 0.95], peakAssistanceAt7000: 0.05 }));
