const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = process.argv[2];
const version = '2026.11.20.01';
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

  const { default: BoardEngine, BOARD_RULES_VERSION, DEFAULT_V22_DIFFICULTY_PROFILE } = context.window.__require('BoardEngine');
  assert.equal(BOARD_RULES_VERSION, 22);
  const profile = DEFAULT_V22_DIFFICULTY_PROFILE;
  assert.equal(profile.adRelief.rows, 6);
  assert.equal(profile.adRelief.rampRows, 3);
  assert.equal(profile.adRelief.assistanceBoostPoints, 20);
  const board = new BoardEngine();
  board.resetBoard(42, false, 22, false, profile);
  board.difficultyActionCount = 27;
  board.beginPlayerAction('video');
  board.finishPlayerAction();
  assert.equal(board.generationReliefRowsRemaining, 6);
  for (let row = 1; row <= 6; row++) {
    board.beginPlayerAction();
    board.pieces = [{ id: 1, row: 9, col: 0, size: 8, color: 1, stampMood: 0 }];
    assert.equal(board.eliminateFullRows().clearedRows, 1);
    board.finishPlayerAction();
  }
  assert.equal(board.getGenerationPressure(), profile.peakPressure);
}

console.log(JSON.stringify({ version, rulesVersion: 22, markerBeforeModuleLoader: true, routing,
  compiledRelief: { rows: 6, rampRows: 3, assistanceBoostPoints: 20, restoresPeak: true } }));
