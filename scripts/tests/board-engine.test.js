const test = require('node:test');
const assert = require('node:assert/strict');
const { default: BoardEngine, MAX_ACTION_APPENDS, BOARD_RULES_VERSION,
    DEFAULT_DIFFICULTY_PROFILE, DEFAULT_V22_DIFFICULTY_PROFILE } = require('../../server/src/boardEngine');
const { replayRound } = require('../../server/src/gameEngine');
const { finishTurn } = require('../fixtures/rescue-security-helper.cjs');
const piece = (id, row, col, size, bomb = false) => ({
    id, row, col, size, bomb, color: 1, stampMood: 1, stampCell: 0, collectibleType: 0, collectibleCell: 0,
});

test('满行炸弹及被波及的旧炸弹连锁引爆，交叠范围收集与计分不重复', () => {
    const board = new BoardEngine(); board.resetBoard(42, false, 17);
    board.beginPlayerAction();
    board.pieces = [piece(10, 9, 0, 1), piece(11, 9, 1, 1, true), piece(12, 9, 2, 6),
        piece(20, 8, 2, 1, true), piece(21, 7, 3, 1), piece(22, 7, 4, 1)];
    const result = board.eliminateFullRows();
    assert.deepEqual(result.detonatedBombs.map(value => value.id), [11, 20]);
    assert.deepEqual(result.detonatedBombs[0].affectedPieceIds, [10, 11, 12, 20]);
    assert.deepEqual(result.detonatedBombs[1].affectedPieceIds, [11, 12, 20, 21]);
    assert.ok(result.detonatedBombs.every(bomb => !bomb.affectedPieceIds.includes(22)), '恰好相切的格子不显示受击');
    assert.deepEqual(result.removedPieceIds, [10, 11, 12, 20, 21]);
    assert.equal(board.roundCollectedMoodBeans, 5);
    assert.equal(result.gainedScore, 10 + 5 * 5);
    assert.deepEqual(board.pieces.map(value => value.id), [22]);
    board.eliminateFullRows();
    assert.equal(board.roundCollectedMoodBeans, 5);
    assert.equal(board.roundDetonatedBombs, 2);
});

test('主动炸弹续 combo，不因爆破自动升档；普通无消除移动仍断连', () => {
    const board = new BoardEngine();
    board.combo = 3;
    board.pieces = [piece(1, 9, 1, 1, true), piece(2, 9, 6, 1)];
    board.detonateBomb(1); board.resolveBoard(); board.finishPlayerAction();
    assert.equal(board.roundDetonatedBombs, 1);
    assert.equal(board.combo, 3);
    assert.equal(board.moveCount, 0);
    assert.ok(board.movePiece(2, -1)); board.resolveBoard(); board.finishPlayerAction();
    assert.equal(board.combo, 0);
    assert.equal(board.moveCount, 1);
});

test('闪电触发的炸弹和后续连爆各计一次，重开后归零', () => {
    const board = new BoardEngine(); board.resetBoard(42, false);
    board.pieces = [{ ...piece(1, 9, 0, 1), lightning: true }, piece(2, 9, 6, 1, true), piece(3, 9, 7, 1, true)];
    const result = board.activateLightning(1);
    assert.equal(result.detonatedBombs.length, 0, '炸弹由嵌套的闪电效果触发');
    assert.equal(board.roundDetonatedBombs, 2);
    board.resetBoard(42, false);
    assert.equal(board.roundDetonatedBombs, 0);
});

test('爱心和气球的临时爆点不算炸弹，直接命中及波及的真实炸弹都计入', () => {
    for (const heart of [false, true]) for (const target of ['none', 'direct', 'chain']) {
        const board = new BoardEngine(); board.resetBoard(42, false, 34, true);
        board.pieces = [piece(1, 2, 0, 1), piece(2, 2, 1, 1)];
        if (heart) assert.ok(board.offerHeartRescue(2000));
        else {
            assert.equal(board.offerRoundRescue(20000), 'clear');
            assert.ok(board.dismissRoundRescue(20000));
            assert.equal(board.offerRoundRescue(40000), 'balloon');
        }
        const [hit] = board.getBalloonTargets();
        if (target === 'direct') hit.bomb = true;
        if (target === 'chain') board.pieces.find(p => p.id !== hit.id).bomb = true;
        const result = heart ? board.applyHeartRescue() : board.applyBalloonRescue(40000);
        assert.equal(result.detonatedBombs.length, target === 'chain' ? 2 : 1);
        assert.equal(board.roundDetonatedBombs, target === 'none' ? 0 : 1);
    }
});

test('V34严格重放返回真实引爆总数，不能只数点击或伪报炸弹动作', () => {
    const { replayBoardEngine } = require('../../server/src/replayBoardEngine');
    const board = new BoardEngine(); board.resetBoard(42, false, 34);
    for (let step = 0; step < 5; step++) {
        const move = board.findEliminationHint();
        assert.ok(board.movePiece(move.id, move.offset));
        finishTurn(board);
    }
    assert.equal(board.roundDetonatedBombs, 1, '自然消行已引爆一枚');
    const bomb = board.pieces.find(p => p.bomb);
    assert.ok(board.detonateBomb(bomb.id));
    finishTurn(board);
    const replay = actions => replayBoardEngine(42, false, actions, 34, false, true, false, true);
    const result = replay(board.roundActions);
    assert.ok(result.valid && result.ready);
    assert.equal(result.detonatedBombs, 3);
    assert.equal(board.roundDetonatedBombs, result.detonatedBombs);
    assert.equal(result.score, board.score);
    assert.equal(board.roundActions.filter(action => action.type === 'bomb').length, 1);
    assert.equal(replay([...board.roundActions, { type: 'bomb', id: bomb.id }]).valid, false);
});

test('V12双排与三连奖励延迟到操作结束，场上最多三枚，重复结算不能复制', () => {
    const board = new BoardEngine(); board.rulesVersion = 12;
    board.combo = 2;
    board.beginPlayerAction();
    board.pieces = [piece(100, 9, 0, 8), piece(101, 8, 0, 8)];
    board.resolveBoard();
    assert.equal(board.pieces.length, 0);
    const rewards = board.finishPlayerAction();
    assert.equal(rewards.length, 2);
    assert.equal(board.roundCollectedMoodBeans, 2);
    assert.deepEqual(board.finishPlayerAction(), []);
    assert.equal(board.awardBomb(2).bomb, true);
    assert.equal(board.awardBomb(2), null);
    assert.equal(board.pieces.filter(value => value.bomb).length, 3);
});

test('补排预算有界，自动补排不推进操作计数；后期阶段封顶', () => {
    const board = new BoardEngine();
    board.resetBoard(42, false);
    board.beginPlayerAction();
    const actions = board.difficultyActionCount;
    for (let index = 0; index < MAX_ACTION_APPENDS; index++) {
        assert.equal(board.appendNextRow(), true); board.resolveBoard();
    }
    assert.equal(board.appendNextRow(), false);
    assert.equal(board.moveCount, 0);
    assert.equal(board.difficultyActionCount, actions);
    board.difficultyActionCount = 55;
    const plateau = board.getDifficulty();
    board.difficultyActionCount = 500;
    assert.deepEqual(board.getDifficulty(), plateau);
});

test('升难速度翻倍：18步结束强辅助、30步高手、42步封顶，旧V2曲线不变', () => {
    const current = new BoardEngine(); current.resetBoard(42, false, 3);
    const previous = new BoardEngine(); previous.resetBoard(42, false, 2);
    for (const [moves, stage, progress] of [[0,0,0],[18,0,0],[19,1,1/24],[29,1,11/24],
        [30,2,0.5],[41,2,23/24],[42,3,1],[500,3,1]]) {
        current.moveCount = moves;
        assert.equal(current.getDifficulty().stage, stage);
        assert.equal(current.getDifficulty().progress, progress);
        previous.moveCount = moves * 2;
        assert.deepEqual(current.getDifficulty(), previous.getDifficulty());
    }
    previous.moveCount = 36; assert.equal(previous.getDifficulty().progress, 0);
    previous.moveCount = 60; assert.equal(previous.getDifficulty().progress, 0.5);
    previous.moveCount = 84; assert.equal(previous.getDifficulty().progress, 1);
});

test('调整前冻结的V2长局仍能原样重放结算，不能更改版本冒充新曲线', () => {
    const trace = require('../fixtures/board-v2-replay.json');
    assert.equal(trace.moveCount, 48, '覆盖新旧曲线产生差异的完整区间');
    assert.deepEqual(replayRound(trace.seed, trace.tutorial, trace.actions, 2), {
        valid: true, score: trace.score, collectedMoodBeans: trace.raw,
    });
    assert.equal(replayRound(trace.seed, trace.tutorial, trace.actions, BOARD_RULES_VERSION).valid, false);
    const altered = [{ type: 'rules', version: BOARD_RULES_VERSION }, ...trace.actions.slice(1)];
    assert.equal(replayRound(trace.seed, trace.tutorial, altered, 2).valid, false);
});

test('V4在9/15/21次有效操作切换阶段，炸弹也升难，后期辅助与提示退坡', () => {
    const board = new BoardEngine(); board.resetBoard(42, false, 4);
    for (const [actions, stage, progress] of [[0,0,0],[9,0,0],[10,1,1/12],[14,1,5/12],
        [15,2,0.5],[20,2,11/12],[21,3,1],[500,3,1]]) {
        board.difficultyActionCount = actions;
        assert.equal(board.getDifficulty().stage, stage);
        assert.equal(board.getDifficulty().progress, progress);
    }
    assert.equal(board.getHintDelay(), 8);
    assert.ok(Math.abs(board.getAssistanceChance(3, 0) - 0.15) < 1e-9);
    board.recentMisses = 10;
    assert.ok(Math.abs(board.getAssistanceChance(8, 0) - 0.29) < 1e-9);
    board.difficultyActionCount = 9;
    board.pieces = [piece(1, 9, 1, 1, true)];
    board.detonateBomb(1); board.resolveBoard(); board.finishPlayerAction();
    assert.equal(board.moveCount, 0);
    assert.equal(board.getDifficulty().stage, 1);
    const legacy = new BoardEngine(); legacy.resetBoard(42, false, 3);
    legacy.moveCount = 42; legacy.recentMisses = 10;
    assert.ok(Math.abs(legacy.getAssistanceChance(8, 0) - 0.62) < 1e-9);
    assert.equal(legacy.getHintDelay(), 2);
});

test('V3冻结长局保持原结果，V2/V3/V4不能互换动作版本', () => {
    const trace = require('../fixtures/board-v3-replay.json');
    assert.deepEqual(replayRound(trace.seed, true, trace.actions, 3), {
        valid: true, score: trace.score, collectedMoodBeans: trace.raw,
    });
    for (const version of [2, BOARD_RULES_VERSION]) assert.equal(replayRound(trace.seed, true, trace.actions, version).valid, false);
});

test('教学三排批量补入的真实事件边界双端一致，且不能用旧规则重放新局', () => {
    const seed = 387276917;
    const board = new BoardEngine(); board.resetBoard(seed, true);
    for (let step = 0; step < 3; step++) {
        const move = board.getTutorialMove(step);
        board.movePiece(move.id, move.offset); board.resolveBoard(); board.finishPlayerAction();
    }
    for (let row = 0; row < 3; row++) board.appendNextRow();
    board.resolveBoard(); board.finishPlayerAction();
    assert.deepEqual(replayRound(seed, true, board.roundActions, BOARD_RULES_VERSION), {
        valid: true, score: board.score, collectedMoodBeans: board.roundCollectedMoodBeans,
    });
    assert.equal(replayRound(seed, true, board.roundActions, 1).valid, false);
    assert.equal(replayRound(seed, true, [{ type: 'rules', version: 999 }], BOARD_RULES_VERSION).valid, false);
});

test('提示是只读的，不影响随机序列和已展示的下一排', () => {
    const first = new BoardEngine(); first.resetBoard(20261111, false);
    const second = new BoardEngine(); second.resetBoard(20261111, false);
    for (let index = 0; index < 10; index++) first.findEliminationHint();
    assert.deepEqual(first.nextPieces, second.nextPieces);
    first.appendNextRow(); second.appendNextRow();
    assert.deepEqual(first.nextPieces, second.nextPieces);
    const preview = JSON.stringify(first.nextPieces);
    first.resolveBoard(); first.finishPlayerAction();
    assert.equal(JSON.stringify(first.nextPieces), preview);
});

test('V24分支选择回归：新手可选不同容易解，早期持续消除并有双排/连锁', () => {
    const { execFileSync } = require('node:child_process');
    const path = require('node:path');
    const output = execFileSync(process.execPath, [path.join(__dirname, '../simulate-game-feel.js'), '32', 'random-easy', '18', '24'],
        { encoding: 'utf8', timeout: 60000 });
    for (const stats of JSON.parse(output)) {
        assert.equal(stats.replayMismatch, 0);
        assert.equal(stats.perfectRounds, stats.samples);
        assert.ok(stats.firstProtected.cleared / stats.firstProtected.played >= 0.95);
        assert.ok(stats.firstProtected.multiRows / stats.firstProtected.played >= 0.18);
        assert.ok(stats.aliveAtLimit / stats.samples >= 0.95);
    }
});

test('当前规则不接受跳过重力/消除结算就结束或进行下一次移动', () => {
    const board = new BoardEngine(); board.resetBoard(42, true);
    const move = board.getTutorialMove(0);
    board.movePiece(move.id, move.offset);
    const skipped = [...board.roundActions, { type: 'finish' }];
    assert.equal(replayRound(42, true, skipped, BOARD_RULES_VERSION).valid, false);
    board.resolveBoard(); board.finishPlayerAction();
    assert.equal(replayRound(42, true, board.roundActions, BOARD_RULES_VERSION).valid, true);
});


test('V5保护25步，26/40/55切阶段，双排频率与大块明显增加并封顶', () => {
    const b = new BoardEngine(); b.resetBoard(20261111, false, 5);
    for (const [actions, stage, rows] of [[0,0,1],[25,0,1],[26,1,2],[27,1,1],[30,1,2],
        [39,1,1],[40,2,2],[41,2,1],[54,2,2],[55,3,2],[500,3,2]]) {
        b.difficultyActionCount = actions;
        assert.equal(b.getDifficulty().stage, stage);
        assert.equal(b.getRiseRowCount(), rows);
    }
    const late = b.getDifficulty(); b.difficultyActionCount = 55;
    assert.deepEqual(b.getDifficulty(), late);
    b.difficultyActionCount = 25;
    assert.equal(b.getAssistanceChance(3, 0), 1);
    let early = 0, hard = 0;
    for (let i = 0; i < 2000; i++) { b.difficultyActionCount = 0; early += b.pickBlockSize(3) === 3; }
    for (let i = 0; i < 2000; i++) { b.difficultyActionCount = 55; hard += b.pickBlockSize(3) === 3; }
    assert.ok(hard > early * 1.6, `${early} -> ${hard}`);
});

test('V17同种子前25次操作保持V16的棋盘、预告和分数，第48次封顶并限制双排', () => {
    for (const seed of [3, 42, 73]) {
        const current = new BoardEngine(), legacy = new BoardEngine();
        current.resetBoard(seed, false, 17); legacy.resetBoard(seed, false, 16);
        for (let index = 0; index <= 25; index++) {
            for (const field of ['pieces', 'nextPieces', 'secondNextPieces', 'score', 'randomState']) {
                assert.deepEqual(current[field], legacy[field], `${seed} / ${index} / ${field}`);
            }
            if (index === 25) break;
            for (const board of [current, legacy]) {
                const hint = board.findEliminationHint();
                assert.ok(hint && board.movePiece(hint.id, hint.offset));
                finishTurn(board);
            }
        }
        current.difficultyActionCount = legacy.difficultyActionCount = 48;
        assert.equal(current.getAssistanceChance(3, 0).toFixed(2), '0.35');
        const peak = current.getDifficulty().progress;
        current.pieces = legacy.pieces = [piece(1, 9, 0, 1)];
        current.difficultyActionCount = legacy.difficultyActionCount = 55;
        assert.equal(current.getDifficulty().progress, peak);
        assert.equal(legacy.getDifficulty().progress, 1);
        assert.equal(current.getRiseRowCount(), 1);
        assert.equal(current.getRiseRowCount(56), 2);
        assert.equal(legacy.getRiseRowCount(), 2);
        current.pieces = [piece(1, 5, 0, 1)];
        assert.equal(current.getRiseRowCount(56), 1);
    }
});

test('V21前两阶段各缩短10次，原难度封顶和广告减压规则保留', () => {
    const legacy = new BoardEngine(), current = new BoardEngine();
    legacy.resetBoard(42, false, 20);
    current.resetBoard(42, false, 21);
    legacy.pieces = current.pieces = [];
    for (const [action, oldAction, stage, rows] of [
        [15, 25, 0, 1], [16, 28, 1, 2], [19, 37, 1, 1],
        [20, 40, 2, 2], [27, 47, 2, 1], [28, 48, 2, 2], [35, 55, 3, 1],
    ]) {
        current.difficultyActionCount = action;
        legacy.difficultyActionCount = oldAction;
        assert.equal(current.getDifficulty().stage, stage);
        assert.equal(current.getDifficulty().progress, legacy.getDifficulty().progress);
        assert.equal(current.getRiseRowCount(), rows);
    }
    for (const [board, startAt] of [[current, 28], [legacy, 48]]) {
        board.difficultyActionCount = startAt - 2;
        board.beginPlayerAction('video');
        board.finishPlayerAction();
        assert.equal(board.reliefRowsRemaining, 0);
        board.beginPlayerAction('video');
        board.finishPlayerAction();
        assert.equal(board.reliefRowsRemaining, 12);
        assert.equal(board.getDifficulty().progress, 0.3);
    }
});

test('V22出排参数独立于提示与救场，减压只降低出排压力', () => {
    const tuning = { ...DEFAULT_DIFFICULTY_PROFILE, openingActions: 9, advancedAction: 16,
        hardAction: 24, peakPressure: 0.95, doubleEvery: 1 };
    const legacy = new BoardEngine(), current = new BoardEngine();
    legacy.resetBoard(42, false, 21);
    current.resetBoard(42, false, 22, false, tuning);
    for (let action = 0; action <= 40; action++) {
        legacy.difficultyActionCount = current.difficultyActionCount = action;
        assert.equal(current.getHintDelay(), legacy.getHintDelay());
    }
    legacy.pieces = current.pieces = [];
    assert.equal(legacy.getRiseRowCount(31), 1);
    assert.equal(current.getRiseRowCount(31), 2);
    assert.ok(current.getAssistanceChance(0, 0) < legacy.getAssistanceChance(0, 0));
    for (const board of [legacy, current]) {
        board.pieces = [piece(1, 3, 0, 1)];
        assert.equal(board.offerRoundRescue(19999), null);
        assert.equal(board.offerRoundRescue(20000), 'clear');
        assert.ok(board.applyClearRescue(25000));
        assert.equal(board.getRiseRowCount(), 2);
        board.finishPlayerAction();
        assert.equal(board.reliefRowsRemaining, 12);
        assert.equal(board.getRoundRescueReadyAt(), 45000);
        assert.equal(board.getGenerationPressure(), 0.3);
        board.pieces = [piece(1, 3, 0, 1)];
        assert.equal(board.offerRoundRescue(44999), null);
        assert.equal(board.offerRoundRescue(45000), 'balloon');
    }
    assert.equal(legacy.getHintDelay(), current.getHintDelay());
    current.resetBoard(42, false, 22, false, { ...tuning, openingActions: 40, advancedAction: 50, hardAction: 60 });
    current.difficultyActionCount = 28;
    current.beginPlayerAction('video');
    current.finishPlayerAction();
    assert.equal(current.getGenerationPressure(), 0, '救场减压不能把仍处于低难的对局调高');
});

test('V22高难广告出排减压以封顶为基准，消满6行回封顶，提示按原节奏', () => {
    const legacy = new BoardEngine(), current = new BoardEngine();
    legacy.resetBoard(42, false, 21);
    current.resetBoard(42, false, 22, false,
        { ...DEFAULT_V22_DIFFICULTY_PROFILE, hardAction: 32, peakPressure: 0.95 });
    const finish = (source, count) => {
        for (const board of [legacy, current]) {
            board.beginPlayerAction(source);
            board.pieces = Array.from({ length: count }, (_, index) => piece(100 + index, 9 - index, 0, 8));
            assert.equal(board.eliminateFullRows().clearedRows, count);
            board.finishPlayerAction();
        }
        assert.equal(current.getHintDelay(), legacy.getHintDelay());
    };
    const chance = expected => {
        current.recentMisses = 0;
        assert.ok(Math.abs(current.getAssistanceChance(0, 0) - expected) < 1e-10);
    };

    current.difficultyActionCount = legacy.difficultyActionCount = 27;
    finish('video', 0);
    assert.equal(current.generationReliefRowsRemaining, 0, '以本局封顶节点判断高难');

    current.difficultyActionCount = legacy.difficultyActionCount = 31;
    finish('video', 1);
    assert.equal(current.generationReliefRowsRemaining, 6);
    chance(0.3925);
    finish('player', 2);
    finish('video', 2);
    finish('system', 1);
    assert.equal(current.generationReliefRowsRemaining, 4);
    assert.equal(current.getRiseRowCount(40), 1);
    finish('player', 1);
    chance(0.3925);
    finish('player', 1);
    chance(0.1925 + 0.2 * 2 / 3);
    finish('player', 1);
    chance(0.1925 + 0.2 / 3);
    finish('player', 1);
    chance(0.1925);
    assert.equal(current.getRiseRowCount(40), 2);
    finish('video', 0);
    chance(0.3925);
});

test('V24爬坡期广告不触发出排减压，封顶后窗口逐轮缩短，第20次锁封顶', () => {
    const board = new BoardEngine();
    board.resetBoard(42, false, 24);
    const peak = DEFAULT_V22_DIFFICULTY_PROFILE.peakPressure;
    const finish = (source, count = 0) => {
        board.beginPlayerAction(source);
        board.pieces = Array.from({ length: count }, (_, index) => piece(100 + index, 9 - index, 0, 8));
        assert.equal(board.eliminateFullRows().clearedRows, count);
        board.finishPlayerAction();
    };

    board.difficultyActionCount = 27;
    finish('video', 1);
    assert.equal(board.difficultyActionCount, 28);
    assert.equal(board.getGenerationPressure(), peak);
    assert.equal(board.generationReliefRowsRemaining, 0);
    assert.equal(board.progressiveReliefAds, 1);

    for (const [index, length] of [6, 5, 4, 3, 2, 2].entries()) {
        finish('video', 1);
        assert.equal(board.generationReliefRowsRemaining, length);
        assert.equal(board.progressiveReliefCycles, index + 1);
        const lower = board.getGenerationPressure();
        assert.ok(lower < peak);
        if (index === 0) {
            finish('player', 2);
            finish('video', 2);
            finish('system', 1);
            assert.equal(board.generationReliefRowsRemaining, 4);
            assert.equal(board.progressiveReliefAds, 3);
            assert.equal(board.progressiveReliefCycles, 1);
            assert.equal(board.getGenerationPressure(), lower);
            finish('player', 4);
        } else {
            finish('player', length - 1);
            assert.ok(board.getGenerationPressure() > lower && board.getGenerationPressure() < peak);
            finish('player', 1);
        }
        assert.equal(board.getGenerationPressure(), peak);
    }

    while (board.progressiveReliefAds < 18) {
        finish('video');
        assert.equal(board.generationReliefRowsRemaining, 2);
        finish('player', 2);
    }
    finish('video');
    assert.equal(board.progressiveReliefAds, 19);
    assert.equal(board.generationReliefRowsRemaining, 2);
    finish('video');
    assert.equal(board.progressiveReliefAds, 20);
    assert.equal(board.generationReliefRowsRemaining, 0);
    assert.equal(board.getGenerationPressure(), peak);
    const base = board.getAssistanceChance(0, 0);
    for (let step = 0; step < 4; step++) finish('player');
    assert.equal(board.getAssistanceChance(8, 0), base);
    finish('video');
    assert.equal(board.generationReliefRowsRemaining, 0);
    assert.equal(board.getGenerationPressure(), peak);
    assert.ok(board.getHintDelay() < 6.6, '提示继续独立采用原减压时序');
});

test('V25按配置的满行数封顶，提示等待单独计算，封顶前救场不会开启减压', () => {
    const board = new BoardEngine();
    board.resetBoard(42, false, 25);
    const peak = DEFAULT_V22_DIFFICULTY_PROFILE.peakPressure;
    board.difficultyActionCount = 5;
    const hintDelay = board.getHintDelay();
    const clear = source => {
        board.beginPlayerAction(source);
        board.pieces = [piece(100, 9, 0, 8)];
        board.eliminateFullRows();
        board.finishPlayerAction();
    };
    assert.equal(board.getGenerationPressure(), 0);
    for (let rows = 1; rows <= 4; rows++) {
        clear('player');
        assert.equal(board.getGenerationPressure(), rows / 5 * peak);
    }
    clear('video');
    assert.equal(board.getGenerationPressure(), peak);
    assert.equal(board.generationReliefRowsRemaining, 0);
    assert.equal(board.getHintDelay(), hintDelay);
    clear('video');
    assert.equal(board.generationReliefRowsRemaining, 6);
    for (let rows = 0; rows < 6; rows++) clear('player');
    assert.equal(board.getGenerationPressure(), peak);
    board.resetBoard(42, false, 25, false, { ...DEFAULT_V22_DIFFICULTY_PROFILE, openingClearRows: 3 });
    for (let rows = 0; rows < 3; rows++) clear('player');
    assert.equal(board.getGenerationPressure(), peak);
});

test('V27四格长块只从封顶普通排出现，开局、辅助排、减压和V26重放仍限三格', () => {
    const profile = { ...DEFAULT_V22_DIFFICULTY_PROFILE, peakPressure: 1, peakWideBlockChance: 1 };
    const board = new BoardEngine();
    board.resetBoard(42, false, 27, false, profile);
    board.getAssistanceChance = () => 0;
    const hasWide = () => board.generateNextRow().some(piece => piece.size === 4);
    board.roundClearedRows = 4;
    assert.equal(hasWide(), false);
    board.roundClearedRows = 5;
    for (let i = 0; i < 12; i++) assert.equal(hasWide(), true);
    board.getAssistanceChance = () => 1;
    assert.equal(hasWide(), false);
    board.getAssistanceChance = () => 0;
    board.beginPlayerAction('video');
    board.finishPlayerAction();
    assert.equal(board.generationReliefRowsRemaining, 6);
    assert.equal(hasWide(), false);
    board.resetBoard(42, false, 26, false, profile);
    board.roundClearedRows = 5;
    assert.equal(hasWide(), false);
});

test('V29按有效操作数保护开局，封顶前的救场继续爬坡', () => {
    const profile = { ...DEFAULT_V22_DIFFICULTY_PROFILE, peakPressure: 1, peakWideBlockChance: 1 };
    const board = new BoardEngine();
    board.resetBoard(42, false, 29, false, profile);
    board.roundClearedRows = 20;
    for (let action = 0; action <= 15; action++) {
        board.difficultyActionCount = action;
        assert.equal(board.getAssistanceChance(0, 0), 1);
        assert.equal(board.getRiseRowCount(), 1);
    }
    board.difficultyActionCount = 16;
    assert.equal(board.getGenerationPressure(), 0.1);
    assert.equal(board.getRiseRowCount(), 2);
    board.difficultyActionCount = 20;
    assert.equal(board.getGenerationPressure(), 0.5);
    board.difficultyActionCount = 27;
    board.beginPlayerAction('video');
    board.finishPlayerAction();
    assert.equal(board.getGenerationPressure(), 1);
    assert.equal(board.generationReliefRowsRemaining, 0);
    board.beginPlayerAction('video');
    board.finishPlayerAction();
    assert.equal(board.generationReliefRowsRemaining, 6);
    board.resetBoard(42, false, 28, false, profile);
    board.roundClearedRows = 5;
    assert.equal(board.getGenerationPressure(), 1, 'V28 缺省仍按五行封顶');
});

test('V28第二个封顶后救场波段结束才解锁四格块', () => {
    const profile = { ...DEFAULT_V22_DIFFICULTY_PROFILE, peakPressure: 1, peakWideBlockChance: 1 };
    const board = new BoardEngine();
    const reset = () => {
        board.resetBoard(42, false, 28, false, profile);
        board.getAssistanceChance = () => 0;
    };
    const hasWide = () => board.generateNextRow().some(piece => piece.size === 4);
    const rescue = () => {
        board.beginPlayerAction('video');
        board.finishPlayerAction();
    };
    const clear = () => {
        board.beginPlayerAction();
        board.pieces = [piece(100, 9, 0, 8)];
        assert.equal(board.eliminateFullRows().clearedRows, 1);
        board.finishPlayerAction();
    };
    reset();
    rescue();
    assert.equal(hasWide(), false, '封顶前救场不计入波段');
    for (let row = 0; row < 5; row++) clear();
    assert.equal(hasWide(), false, '首次封顶仍限三格');
    rescue();
    clear();
    rescue();
    assert.equal(board.generationReliefRowsRemaining, 5, '减压中再次救场沿用同一波');
    for (let row = 0; row < 5; row++) clear();
    assert.equal(hasWide(), false, '第一波恢复封顶仍限三格');
    rescue();
    for (let row = 0; row < 4; row++) clear();
    assert.equal(hasWide(), false);
    clear();
    assert.equal(hasWide(), true, '第二波消满五行后恢复封顶，普通排解锁');
    board.getAssistanceChance = () => 1;
    assert.equal(hasWide(), false, '辅助排仍限三格');
    board.getAssistanceChance = () => 0;
    rescue();
    assert.equal(hasWide(), false, '后续减压新生成的排仍限三格');
    reset();
    board.roundClearedRows = 5;
    assert.equal(hasWide(), false, '重开时恢复三格保护');
});

test('V30超过配置分数或两波回顶解锁四格，辅助排、爬坡和减压限三格', () => {
    const profile = { ...DEFAULT_V22_DIFFICULTY_PROFILE, peakPressure: 1, peakWideBlockChance: 1, wideBlockUnlockScore: 5000 };
    const board = new BoardEngine();
    const reset = (version, actions, score) => {
        board.resetBoard(42, false, version, false, profile);
        board.getAssistanceChance = () => 0;
        board.difficultyActionCount = actions;
        board.score = score;
    };
    const hasWide = () => board.generateNextRow().some(piece => piece.size === 4);
    reset(30, 27, 5001);
    assert.equal(hasWide(), false, '高分爬坡仍限三格');
    reset(30, 28, 5000);
    assert.equal(hasWide(), false, '恰好5000分尚未解锁');
    board.score++;
    assert.equal(hasWide(), true, '超过5000分，无广告也解锁');
    board.getAssistanceChance = () => 1;
    assert.equal(hasWide(), false, '辅助排仍限三格');
    board.getAssistanceChance = () => 0;
    board.beginPlayerAction('video');
    board.finishPlayerAction();
    assert.equal(hasWide(), false, '高分减压期间新生成的排仍限三格');
    reset(30, 28, 0);
    for (let cycle = 0; cycle < 2; cycle++) {
        board.beginPlayerAction('video');
        board.finishPlayerAction();
        while (board.generationReliefRowsRemaining) {
            board.beginPlayerAction();
            board.pieces = [piece(100, 9, 0, 8)];
            board.eliminateFullRows();
            board.finishPlayerAction();
        }
        assert.equal(hasWide(), cycle === 1, '低分局第二轮回顶才解锁');
    }
    assert.ok(board.score < 5000);
    reset(29, 28, 5001);
    assert.equal(hasWide(), false, '旧局忽略新字段');
});

test('V31封顶辅助率跟随得分，广告刷新当前轮的完整减压额度', () => {
    const profile = { ...DEFAULT_V22_DIFFICULTY_PROFILE, peakPressure: 1,
        scoreAssistance: { startScore: 5000, stepScore: 1000, stepPoints: 5, minPoints: 5 } };
    const board = new BoardEngine();
    board.resetBoard(42, false, 31, false, profile);
    const chance = () => Math.round(board.getBaseAssistanceChance() * 100);
    const video = () => { board.beginPlayerAction('video'); board.finishPlayerAction(); };
    const clear = () => {
        board.beginPlayerAction();
        board.pieces = [piece(100, 9, 0, 8)];
        board.eliminateFullRows();
        board.finishPlayerAction();
    };
    board.difficultyActionCount = 15;
    board.score = 8000;
    assert.equal(chance(), 100);
    board.difficultyActionCount = 27;
    video();
    assert.equal(board.generationReliefRowsRemaining, 0);
    for (const [score, expected] of [[4999, 15], [5000, 15], [5999, 15], [6000, 10], [6999, 10], [7000, 5], [10000, 5]]) {
        board.score = score;
        assert.equal(chance(), expected);
    }
    board.score = 6000;
    video();
    assert.equal(chance(), 30);
    for (let row = 0; row < 4; row++) clear();
    assert.equal(board.generationReliefRowsRemaining, 2);
    board.score = 7000;
    assert.equal(chance(), 18, '进行中的波段同样基于实时分数');
    video();
    assert.equal(chance(), 25);
    assert.equal(board.generationReliefRowsRemaining, 6);
    assert.equal(board.progressiveReliefCycles, 1);
    clear();
    board.pieces = [piece(101, 9, 0, 1)];
    board.grantRewardedColorPurifier();
    assert.equal(board.useColorPurifier(board.pieces[0].color).length, 1);
    assert.equal(board.generationReliefRowsRemaining, 6);
    board.finishPlayerAction();
    clear();
    board.pieces = [piece(102, 9, 0, 1)];
    assert.equal(board.grantLightningTool(), 102);
    assert.equal(board.generationReliefRowsRemaining, 6);
    for (let row = 0; row < 6; row++) clear();
    assert.equal(chance(), 5);
    video();
    assert.equal(board.generationReliefRowsRemaining, 5);
    assert.equal(board.progressiveReliefCycles, 2);
    board.resetBoard(42, false, 30, false, profile);
    board.difficultyActionCount = 28;
    board.score = 8000;
    assert.equal(chance(), 15, '旧局忽略分数阶梯');
});

test('V33一万分常规涨行从单排开始交替，一万五千分固定双排；V32保持原曲线', () => {
    const board = new BoardEngine(); board.resetBoard(42, false, 33);
    board.difficultyActionCount = 16;
    board.pieces = [];
    board.score = 9999;
    assert.equal(board.getRiseRowCount(), 2, '1万分以下沿用原难度曲线');
    board.score = 10000;
    const rises = [];
    for (let index = 0; index < 4; index++) {
        board.pieces = [];
        board.beginPlayerAction();
        rises.push(board.getRiseRowCount());
        assert.equal(board.appendTurnRows(), true);
        board.finishPlayerAction();
    }
    assert.deepEqual(rises, [1, 2, 1, 2]);
    assert.deepEqual(board.roundActions.filter(action => action.type === 'rise').map(action => action.rows), rises);
    board.score = 14999;
    board.pieces = [];
    board.beginPlayerAction();
    assert.equal(board.getRiseRowCount(), 1, '15000分以下仍按交替顺序补单排');
    assert.equal(board.appendTurnRows(), true);
    board.finishPlayerAction();
    board.score = 15000;
    for (const expected of [2, 2]) {
        board.pieces = [];
        board.beginPlayerAction();
        assert.equal(board.getRiseRowCount(), expected);
        assert.equal(board.appendTurnRows(), true);
        board.finishPlayerAction();
    }
    const legacy = new BoardEngine(); legacy.resetBoard(42, false, 32);
    legacy.score = 20000; legacy.difficultyActionCount = 40; legacy.pieces = [piece(1, 5, 0, 1)];
    assert.equal(legacy.getRiseRowCount(), 1, '旧局即使高分也保留高度安全阀');
});

test('V33最低排数补充与救场固定补排不消耗高分交替次数', () => {
    const board = new BoardEngine(); board.resetBoard(42, false, 33);
    board.score = 10000; board.moveCount = 6;
    const normalTurn = expected => {
        board.pieces = []; board.beginPlayerAction();
        assert.equal(board.getRiseRowCount(), expected);
        assert.equal(board.appendTurnRows(), true);
        while (board.getOccupiedRowCount() < board.getRefillRowTarget()) assert.equal(board.appendNextRow(), true);
        assert.equal(board.getOccupiedRowCount(), 4);
        board.finishPlayerAction();
    };
    normalTurn(1); assert.equal(board.scoreTierRiseCount, 1);
    normalTurn(2); assert.equal(board.scoreTierRiseCount, 2);
    board.pieces = []; board.beginPlayerAction('video'); board.rescueRiseRows = 2;
    assert.equal(board.appendTurnRows(), true);
    assert.equal(board.roundActions.at(-1).rows, 2);
    board.finishPlayerAction();
    assert.equal(board.scoreTierRiseCount, 2, '救场固定两排不改变下一次普通交替');
    board.pieces = []; board.beginPlayerAction();
    assert.equal(board.getRiseRowCount(), 1);
});

test('V33真实操作跨越一万分后按1/2排交替，自动补排与完整重放一致', () => {
    const profile = require('../../docs/difficulty-v33-score-rise.json');
    let verified = 0;
    const verifiedSeeds = [];
    let refillAppends = 0;
    for (let sample = 1; sample <= 256 && verified < 2; sample++) {
        const seed = Math.imul(sample, 0x9e3779b1) >>> 0;
        const board = new BoardEngine(); board.resetBoard(seed, false, 33, false, profile);
        let alternatingRises = 0;
        let randomState = seed || 1;
        const highScoreRises = [];
        for (let step = 0; step < 250 && !board.isGameOver(); step++) {
            const hint = board.findEliminationHint();
            const bomb = board.pieces.find(value => value.bomb);
            if (hint) board.movePiece(hint.id, hint.offset);
            else if (bomb) board.detonateBomb(bomb.id);
            else {
                const moves = [];
                for (const value of board.pieces) {
                    const range = board.getMoveRange(value.id);
                    for (let offset = range.min; offset <= range.max; offset++) if (offset) moves.push({ id: value.id, offset });
                }
                randomState ^= randomState << 13; randomState ^= randomState >>> 17; randomState ^= randomState << 5;
                const move = moves[Math.floor((randomState >>> 0) / 4294967296 * moves.length)];
                if (!move) break;
                board.movePiece(move.id, move.offset);
            }
            board.resolveBoard();
            const expected = board.score >= 15000 ? 2
                : board.score >= 10000 ? (alternatingRises % 2 === 0 ? 1 : 2) : 0;
            if (!board.appendTurnRows()) break;
            if (expected) {
                const rise = board.roundActions.at(-1);
                assert.equal(rise.rows, expected, `seed=${seed}, action=${step}`);
                highScoreRises.push(rise.rows); alternatingRises++;
            }
            board.resolveBoard();
            while (board.getOccupiedRowCount() < board.getRefillRowTarget() && board.actionAppends < MAX_ACTION_APPENDS) {
                if (!board.appendNextRow()) break;
                refillAppends++; board.resolveBoard();
            }
            board.finishPlayerAction();
        }
        if (board.score < 10000) continue;
        assert.ok(highScoreRises.length >= 2);
        assert.deepEqual(highScoreRises.slice(0, 2), [1, 2]);
        const replay = replayRound(seed, false, board.roundActions, 33, false, profile);
        assert.deepEqual(replay, { valid: true, score: board.score, collectedMoodBeans: board.roundCollectedMoodBeans });
        verified++; verifiedSeeds.push(seed);
    }
    assert.ok(verified >= 2, `至少两局真实长局覆盖一万分交替档位，实际=${verified}，种子=${verifiedSeeds}`);
    assert.ok(refillAppends > 0, '同一批轨迹实际覆盖最低排数补充');
});

test('V32封顶普通排的四格、三格和短块三档互斥', () => {
    const profile = { ...DEFAULT_V22_DIFFICULTY_PROFILE, peakPressure: 1, peakWideBlockChance: 0.35,
        peakThreeBlockChance: 0.4, wideBlockUnlockScore: 5000 };
    const board = new BoardEngine();
    const generate = (roll, { version = 32, actions = 28, score = 5001, help = false, rescue = false } = {}) => {
        board.resetBoard(42, false, version, false, profile);
        board.difficultyActionCount = actions;
        board.score = score;
        if (rescue) {
            board.beginPlayerAction('video');
            board.finishPlayerAction();
        }
        board.getAssistanceChance = () => Number(help);
        board.pickTargetCells = () => 6;
        let draws = 0;
        const random = BoardEngine.prototype.random.bind(board);
        board.random = () => draws++ === 1 ? roll : random();
        return board.generateNextRow().map(piece => piece.size);
    };
    for (const [roll, width] of [[0.349, 4], [0.35, 3], [0.749, 3], [0.75, 2]]) {
        const sizes = generate(roll);
        assert.equal(sizes.reduce((sum, size) => sum + size), 6);
        assert.equal(sizes.filter(size => size > 2).length, Number(width > 2));
        if (width > 2) assert.ok(sizes.includes(width));
    }
    for (const opts of [{ actions: 27 }, { score: 5000 }, { help: true }, { rescue: true }]) {
        assert.ok(generate(0.1, opts).every(size => size <= 3));
    }
    generate(0.74, { version: 31 });
    assert.equal(board.difficultyProfile.peakThreeBlockChance, undefined);
});

test('V17减压期只数后续操作的满行，救援不续期，第10至12行逐步回升', () => {
    const board = new BoardEngine(); board.resetBoard(42, false, 17);
    board.difficultyActionCount = 49;
    const peak = board.getDifficulty().progress;
    const highBoard = [piece(1, 3, 0, 1)];
    const clearRows = count => {
        board.pieces = Array.from({ length: count }, (_, index) => piece(100 + index, 9 - index, 0, 8));
        assert.equal(board.eliminateFullRows().clearedRows, count);
        board.finishPlayerAction();
    };
    board.pieces = highBoard;
    assert.equal(board.offerRoundRescue(20000), 'clear');
    assert.ok(board.applyClearRescue(20001));
    assert.equal(board.reliefRowsRemaining, 0);
    assert.equal(board.getRiseRowCount(), 2);
    const preview = board.nextPieces;
    clearRows(2);
    assert.equal(board.nextPieces, preview);
    assert.equal(board.reliefRowsRemaining, 12);
    const quiet = board.getDifficulty().progress;
    assert.ok(Math.abs(quiet - 0.3) < 1e-8);
    assert.ok(Math.abs(board.getAssistanceChance(3, 0) - 0.745) < 1e-8);
    assert.equal(board.getRiseRowCount(56), 1);
    for (const rows of [2, 3, 4]) { board.beginPlayerAction(); clearRows(rows); }
    assert.equal(board.reliefRowsRemaining, 3);
    assert.equal(board.getDifficulty().progress, quiet);
    board.pieces = highBoard;
    assert.equal(board.offerRoundRescue(40001), 'balloon');
    assert.ok(board.applyBalloonRescue(40002));
    clearRows(2);
    assert.equal(board.reliefRowsRemaining, 3);
    let lastProgress = quiet;
    for (const remaining of [2, 1, 0]) {
        board.beginPlayerAction(); clearRows(1);
        assert.equal(board.reliefRowsRemaining, remaining);
        assert.ok(board.getDifficulty().progress > lastProgress);
        lastProgress = board.getDifficulty().progress;
    }
    assert.equal(lastProgress, peak);
    board.pieces = [piece(1, 0, 0, 1)];
    assert.deepEqual(board.removeTopRowsForRevive(), [1]);
    board.finishPlayerAction();
    assert.equal(board.reliefRowsRemaining, 12);
});

test('V17非视频救援不开减压，干局和首次进危险高度只给有限辅助新排', () => {
    const board = new BoardEngine(); board.resetBoard(42, false, 17, true);
    const finishWithoutClear = height => {
        board.pieces = [piece(1, 10 - height, 0, 1)];
        board.beginPlayerAction(); board.finishPlayerAction();
    };
    const before = board.nextPieces;
    board.difficultyActionCount = 47;
    for (const expected of [0, 0, 1]) {
        finishWithoutClear(5);
        assert.equal(board.assistedRowsRemaining, expected);
    }
    assert.equal(board.nextPieces, before);
    assert.equal(board.getAssistanceChance(5, 0), 1);
    assert.ok(board.appendNextRow());
    assert.equal(board.assistedRowsRemaining, 0);
    finishWithoutClear(8);
    assert.equal(board.assistedRowsRemaining, 2);
    assert.ok(board.appendNextRow());
    assert.equal(board.assistedRowsRemaining, 1);
    finishWithoutClear(8);
    assert.equal(board.assistedRowsRemaining, 1);
    assert.ok(board.offerHeartRescue(22000));
    assert.ok(board.applyHeartRescue());
    board.finishPlayerAction();
    assert.equal(board.reliefRowsRemaining, 0);
    board.pieces = [piece(1, 0, 0, 1)];
    board.roundActions.push({ type: 'revive', rowCount: 8 });
    assert.deepEqual(board.removeTopRowsForRevive(8, true), [1]);
    board.finishPlayerAction();
    assert.equal(board.reliefRowsRemaining, 0);
});

test('V33四类动态辅助独立开关，缺省与旧版本保持原规则', () => {
    const enabled = { heightBonus: true, missBonus: true, missRow: true, dangerRows: true };
    const profile = { ...DEFAULT_V22_DIFFICULTY_PROFILE, peakPressure: 1, assistSwitches: enabled };
    const create = (switches = enabled, version = 33) => {
        const board = new BoardEngine();
        board.resetBoard(42, false, version, false, { ...profile, assistSwitches: switches });
        board.difficultyActionCount = 28;
        return board;
    };
    const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);
    let board = create();
    board.recentMisses = 3;
    close(board.getAssistanceChance(7, 0), 0.29);
    close(board.getAssistanceChance(7, 1), 0.21);
    board = create({ ...enabled, heightBonus: false });
    board.recentMisses = 3;
    close(board.getAssistanceChance(7, 0), 0.21);
    board = create({ ...enabled, missBonus: false });
    board.recentMisses = 3;
    close(board.getAssistanceChance(7, 0), 0.23);
    close(board.getAssistanceChance(0, 0), 0.15);

    const finishWithoutClear = (target, height) => {
        target.pieces = [piece(1, 10 - height, 0, 1)];
        target.beginPlayerAction(); target.finishPlayerAction();
    };
    board = create({ ...enabled, missRow: false, dangerRows: false });
    board.difficultyActionCount = 27;
    for (let count = 0; count < 3; count++) finishWithoutClear(board, 5);
    assert.equal(board.assistedRowsRemaining, 0);
    finishWithoutClear(board, 8);
    assert.equal(board.assistedRowsRemaining, 0);
    board = create({ ...enabled, missRow: false });
    board.difficultyActionCount = 27;
    for (let count = 0; count < 3; count++) finishWithoutClear(board, 5);
    assert.equal(board.assistedRowsRemaining, 0);
    finishWithoutClear(board, 8);
    assert.equal(board.assistedRowsRemaining, 2);
    board = create({ ...enabled, dangerRows: false });
    board.difficultyActionCount = 27;
    for (let count = 0; count < 3; count++) finishWithoutClear(board, 5);
    assert.equal(board.assistedRowsRemaining, 1);
    assert.ok(board.appendNextRow());
    assert.equal(board.assistedRowsRemaining, 0);
    finishWithoutClear(board, 8);
    assert.equal(board.assistedRowsRemaining, 0);

    board = create({ heightBonus: false, missBonus: false, missRow: false, dangerRows: false }, 32);
    board.recentMisses = 3;
    assert.equal(board.difficultyProfile.assistSwitches, undefined);
    close(board.getAssistanceChance(7, 0), 0.29);
    board = new BoardEngine();
    board.resetBoard(42, false, 33, false, { ...DEFAULT_V22_DIFFICULTY_PROFILE, peakPressure: 1 });
    board.difficultyActionCount = 28; board.recentMisses = 3;
    close(board.getAssistanceChance(7, 0), 0.29);
    for (const invalid of [{ ...enabled, heightBonus: 1 }, { heightBonus: true, missBonus: true, missRow: true },
        { ...enabled, extra: true }]) {
        assert.throws(() => new BoardEngine().resetBoard(42, false, 33, false,
            { ...profile, assistSwitches: invalid }), /出排配置异常/);
    }
});

test('V5整次双排原子升起，预告不改牌；顶行或预算不足不进行半次上升', () => {
    const b = new BoardEngine(); b.resetBoard(42, false, 5);
    b.difficultyActionCount = 55; b.beginPlayerAction();
    b.pieces = [piece(99, 5, 0, 1)];
    const first = JSON.parse(JSON.stringify(b.nextPieces));
    const second = JSON.parse(JSON.stringify(b.secondNextPieces));
    assert.ok(b.appendTurnRows());
    assert.equal(b.getPiece(99).row, 3);
    for (const [row, expected] of [[8, first],[9, second]]) {
        assert.deepEqual(b.pieces.filter(p => p.row === row).map(p => [p.col,p.size,p.color]), expected.map(p => [p.col,p.size,p.color]));
    }
    assert.equal(b.actionAppends, 2);
    assert.deepEqual(b.roundActions[b.roundActions.length - 1], { type: 'rise', rows: 2 });
    b.pieces = [piece(99, 1, 0, 1)];
    const before = JSON.stringify([b.pieces,b.nextPieces,b.secondNextPieces,b.roundActions,b.actionAppends]);
    assert.equal(b.appendTurnRows(), false);
    assert.equal(JSON.stringify([b.pieces,b.nextPieces,b.secondNextPieces,b.roundActions,b.actionAppends]), before);
    b.pieces = []; b.actionAppends = 4;
    assert.equal(b.appendTurnRows(), false); assert.equal(b.actionAppends, 4);
});

test('V34顶部只剩一两排时降为单排，空间充足时继续高分双排', () => {
    for (const score of [10000, 15000, 18000]) {
        for (const [emptyRows, expected] of [[3, 2], [2, 1], [1, 1]]) {
            const board = new BoardEngine();
            board.resetBoard(42, false, 34);
            board.score = score;
            board.scoreTierRiseCount = 1;
            board.pieces = [piece(100, emptyRows, 0, 1)];
            board.beginPlayerAction();
            assert.equal(board.getRiseRowCount(), expected);
            assert.equal(board.appendTurnRows(), true);
            assert.deepEqual(board.roundActions.at(-1), { type: 'rise', rows: expected });
            assert.equal(board.getPiece(100).row, emptyRows - expected);
        }
    }
    const legacy = new BoardEngine();
    legacy.resetBoard(42, false, 33);
    legacy.score = 18000;
    legacy.pieces = [piece(100, 1, 0, 1)];
    assert.equal(legacy.getRiseRowCount(), 2);
    assert.equal(legacy.appendTurnRows(), false);
});

test('V5三/四/五连和五连后每次消除都奖励，炸弹空爆不刷，旧V4只奖励到三连', () => {
    for (const version of [4, 5]) {
        const b = new BoardEngine(); b.resetBoard(42, false, version); b.combo = 2;
        for (let index = 0; index < 4; index++) {
            b.pieces = [piece(100 + index,9,0,8)]; b.beginPlayerAction(); b.resolveBoard();
            assert.equal(b.finishPlayerAction().length, version === 5 || index === 0 ? 1 : 0);
            assert.deepEqual(b.finishPlayerAction(), []);
        }
        b.pieces = [piece(200,9,0,1,true),piece(201,9,7,1)];
        b.detonateBomb(200); b.resolveBoard();
        assert.deepEqual(b.finishPlayerAction(), []);
    }
});

test('冻结的V4长局保留原始结果；V5双排篡改无法重放', () => {
    const trace = require('../fixtures/board-v4-replay.json');
    assert.deepEqual(replayRound(trace.seed, trace.tutorial, trace.actions, 4), {
        valid: true, score: trace.score, collectedMoodBeans: trace.raw,
    });
    assert.equal(replayRound(trace.seed, trace.tutorial, trace.actions, 5).valid, false);
    const b = new BoardEngine(); b.resetBoard(42, false, 5);
    b.appendTurnRows(); b.resolveBoard(); b.finishPlayerAction();
    assert.equal(replayRound(42,false,b.roundActions,5).valid,true);
    const altered = b.roundActions.map(a => a.type === 'rise' ? { ...a,rows:2 } : a);
    assert.equal(replayRound(42,false,altered,5).valid,false);
});


test('V5不能省略上一回合上升，或把双排篡改为单排后继续刷消除', () => {
    const seed=3,b=new BoardEngine(); b.resetBoard(seed,false,5);
    for(let i=0;i<30;i++) {
        const hint=b.findEliminationHint(),bomb=b.pieces.find(p=>p.bomb);
        if(hint)b.movePiece(hint.id,hint.offset);else if(bomb)b.detonateBomb(bomb.id);else break;
        b.resolveBoard();if(!b.appendTurnRows())break;b.resolveBoard();
        while(b.getOccupiedRowCount()<b.getRefillRowTarget()&&b.actionAppends<MAX_ACTION_APPENDS){if(!b.appendNextRow())break;b.resolveBoard();}
        b.finishPlayerAction();
    }
    assert.equal(replayRound(seed,false,b.roundActions,5).valid,true);
    const first=b.roundActions.findIndex(a=>a.type==='rise');
    assert.ok(first>0);
    assert.equal(replayRound(seed,false,b.roundActions.filter((_,i)=>i!==first),5).valid,false);
    const dual=b.roundActions.findIndex(a=>a.type==='rise'&&a.rows===2);
    assert.ok(dual>0);
    assert.equal(replayRound(seed,false,b.roundActions.map((a,i)=>i===dual?{type:'append'}:a),5).valid,false);
});
