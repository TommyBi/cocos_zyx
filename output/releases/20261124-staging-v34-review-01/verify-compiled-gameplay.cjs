const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const compiled = fs.readFileSync(path.join(process.argv[2], 'assets/main/index.js'), 'utf8').trimEnd();
const autoExecute = compiled.lastIndexOf('},{},[');
assert.ok(autoExecute > 0 && compiled.endsWith(']);'));
const context = vm.createContext({ window: {}, cc: { _RF: { push() {}, pop() {} } } });
vm.runInContext(compiled.slice(0, autoExecute) + '},{},[]);', context, { timeout: 2000 });
const { default: BoardEngine, BOARD_RULES_VERSION } = context.window.__require('BoardEngine');
assert.equal(BOARD_RULES_VERSION, 34);
const checks = [];
const piece = (col, size) => ({ col, size, color: 1, stampMood: 0, stampCell: 0, collectibleType: 0, collectibleCell: 0 });
for (const [freeRows, nextRow, expectedRise, expectedLoss] of [
    [3, [piece(0, 3)], 2, false],
    [2, [piece(0, 3)], 1, false],
    [1, [piece(1, 3), piece(4, 4)], 1, false],
    [1, [piece(0, 3)], 1, true],
]) {
    const board = new BoardEngine();
    board.resetBoard(42, false, 34);
    board.score = 18000;
    board.pieces = Array.from({ length: 10 - freeRows }, (_, index) => ({
        ...piece(0, 1), row: index + freeRows, id: index + 100,
    }));
    board.nextPieces = nextRow;
    board.beginPlayerAction();
    assert.equal(board.getRiseRowCount(), expectedRise);
    assert.ok(board.appendTurnRows());
    const touchedTop = board.isGameOver();
    assert.equal(touchedTop, freeRows === 1);
    const result = board.resolveBoard();
    board.finishPlayerAction();
    assert.equal(board.isGameOver(), expectedLoss);
    checks.push({ freeRows, rose: expectedRise, touchedTop, cleared: result.clearedRows, lost: expectedLoss });
}
console.log(JSON.stringify({ rulesVersion: BOARD_RULES_VERSION, scoreAtRise: 18000, checks }));
