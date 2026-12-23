const assert = require('node:assert/strict');
const paths = require('node:path');
const serverSource = process.argv[2];
const { default: BoardEngine, MAX_ACTION_APPENDS } = require(paths.join(serverSource, 'boardEngine'));
const { replayBoardEngine } = require(paths.join(serverSource, 'replayBoardEngine'));
const profile = require(process.argv[3]);

function play(seed) {
  const board = new BoardEngine();
  board.resetBoard(seed, false, 34, false, profile);
  let rng = seed;
  for (let step = 0; step < 250 && !board.isGameOver(); step++) {
    const hint = board.findEliminationHint();
    const bomb = board.pieces.find(piece => piece.bomb);
    if (hint) board.movePiece(hint.id, hint.offset);
    else if (bomb) board.detonateBomb(bomb.id);
    else {
      const moves = [];
      for (const piece of board.pieces) {
        const range = board.getMoveRange(piece.id);
        for (let offset = range.min; offset <= range.max; offset++) if (offset) moves.push({ id: piece.id, offset });
      }
      rng ^= rng << 13; rng ^= rng >>> 17; rng ^= rng << 5;
      const move = moves[Math.floor((rng >>> 0) / 4294967296 * moves.length)];
      assert.ok(move);
      board.movePiece(move.id, move.offset);
    }
    board.resolveBoard();
    const before = { height: board.getBoardHeight(), score: board.score };
    assert.ok(board.appendTurnRows());
    const rise = board.roundActions.at(-1);
    const touchedTop = board.isGameOver();
    board.resolveBoard();
    while (board.getOccupiedRowCount() < board.getRefillRowTarget() && board.actionAppends < MAX_ACTION_APPENDS) {
      assert.ok(board.appendNextRow());
      board.resolveBoard();
    }
    board.finishPlayerAction();
    if (before.score >= 15000 && before.height === 9 && touchedTop && !board.isGameOver()) {
      assert.deepEqual(rise, { type: 'rise', rows: 1 });
      const replay = replayBoardEngine(seed, false, board.roundActions, 34, false, true, true, true, profile);
      assert.ok(replay.valid && replay.ready);
      assert.equal(replay.score, board.score);
      assert.deepEqual(replay.board.pieces, board.pieces);
      return { seed, turn: step + 1, before, after: { height: board.getBoardHeight(), score: board.score }, rise: rise.rows };
    }
  }
  assert.fail('V34 seeded run did not recover after touching the top');
}
console.log(JSON.stringify({ verified: true, runs: [1936384585, 3724842645].map(play) }));
