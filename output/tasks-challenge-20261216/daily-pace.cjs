// 仓库根目录执行 node output/tasks-challenge-20261216/daily-pace.cjs > output/tasks-challenge-20261216/daily-pace.md
// 只依赖仓库内的棋盘、难度、重放、体力配置。只写标准输出，不读写数据库或网络。
'use strict';
const assert = require('node:assert/strict');
const {
  default: Board,
  BOARD_RULES_VERSION: V,
  MAX_ACTION_APPENDS,
  resolveDifficultyProfile,
} = require('../../server/src/boardEngine');
const { replayBoardEngine } = require('../../server/src/replayBoardEngine');
const { STAMINA_MAX, STAMINA_REGEN_MS, STAMINA_COST_PER_ROUND } = require('../../server/src/economyConfig');
const profile = {
  ...resolveDifficultyProfile(V, require('../../docs/difficulty-v33-score-rise.json')),
  openingActions: 10,
};
const policies = ['mixed', 'bomb-first', 'hint', 'no-taps', 'novice'];
const draws = 64;

// 只计入完整结算局。保留事件级引爆统计，与服务端实际记账的严格重放结果交叉核对。
function game(sample, policy) {
  const seed = Math.imul(sample, 0x9e3779b1) >>> 0;
  let randomState = seed;
  const random = () => {
    randomState ^= randomState << 13;
    randomState ^= randomState >>> 17;
    randomState ^= randomState << 5;
    return (randomState >>> 0) / 4294967296;
  };
  const b = new Board();
  b.resetBoard(seed, false, V, false, profile);
  let elapsed = 0,
    tapped = 0,
    bombs = 0,
    turns = 0,
    lock = 0;
  // 估算客户端动画耗时。普通引爆锁随演出推进，和掉落、抬升重叠。
  const blast = (r) => {
    let n = r.detonatedBombs.length;
    bombs += n;
    if (n) lock = Math.max(lock, elapsed + 1.18 + 0.12 * (n - 1));
    elapsed += n ? 0.34 + 0.12 * (n - 1) : 0.2;
  };
  const settle = () => {
    while (true) {
      const effects = b.takeLightningEffects();
      if (effects.length) {
        // 闪电击碎按最长命中序列估时，忽略其引爆演出的尾部残余时间。
        let tail = 0;
        effects.forEach((e, i) => {
          const shattered = e.targets.filter((t) => t.shattered);
          const n = shattered.reduce((s, t) => s + t.shattered.detonatedBombs.length, 0);
          bombs += n;
          tail = Math.max(
            tail,
            (i * 0.16 * 2) / 3 + (n ? 0.34 + 0.12 * (n - 1) : shattered.length ? 0.2 : 0),
          );
        });
        elapsed += 2 / 3 + 0.02 + tail;
      }
      const grav = b.applyGravity();
      if (grav.length)
        elapsed += Math.max(...grav.map((m) => Math.min(0.18, 0.055 + 0.02 * (m.toRow - m.fromRow))));
      const res = b.eliminateFullRows();
      if (!res.clearedRows) break;
      blast(res);
    }
  };
  for (let turn = 0; turn < 700 && !b.isGameOver(); turn++) {
    const bomb = b.pieces.find((p) => p.bomb);
    const light = b.pieces.find((p) => p.lightning);
    const easy = b.easyMoves(b.pieces);
    let hint =
      policy === 'hint'
        ? b.findEliminationHint()
        : easy.length
          ? easy[Math.floor(random() * easy.length)]
          : b.findEliminationHint();
    if ((policy === 'novice' && random() < 0.25) || (policy === 'mixed' && random() < 0.1)) hint = null;
    if (
      bomb &&
      policy !== 'no-taps' &&
      (policy === 'bomb-first' ||
        !hint ||
        (policy === 'mixed' && random() < 0.35) ||
        (policy === 'novice' && random() < 0.35))
    ) {
      tapped++;
      blast(b.detonateBomb(bomb.id));
    } else if (!hint && light && policy !== 'no-taps') {
      b.activateLightning(light.id);
    } else {
      if (!hint) {
        const moves = [];
        for (const p of b.pieces) {
          let { min, max } = b.getMoveRange(p.id);
          for (let offset = min; offset <= max; offset++) if (offset) moves.push({ id: p.id, offset });
        }
        if (!moves.length) break;
        hint = moves[Math.floor(random() * moves.length)];
      }
      assert.ok(b.movePiece(hint.id, hint.offset));
    }
    turns++;
    settle();
    if (!b.appendTurnRows()) break;
    elapsed += 0.46;
    settle();
    while (b.getOccupiedRowCount() < b.getRefillRowTarget() && b.actionAppends < MAX_ACTION_APPENDS) {
      if (!b.appendNextRow()) break;
      elapsed += 0.46;
      settle();
    }
    b.finishPlayerAction();
    elapsed = Math.max(elapsed, lock);
  }
  const rep = replayBoardEngine(seed, false, b.roundActions, V, false, true, false, true, profile);
  assert.ok(b.isGameOver() && rep.ready && rep.valid, 'strict replay must accept the completed game');
  assert.equal(rep.clearedRows, b.roundClearedRows);
  assert.equal(rep.detonatedBombs, bombs);
  assert.ok(rep.valid && rep.score === b.score && rep.collectedMoodBeans === b.roundCollectedMoodBeans);
  assert.equal(tapped, b.roundActions.filter((a) => a.type === 'bomb').length);
  return { turns, tapped, bombs, auto: bombs - tapped, rows: b.roundClearedRows, animation: elapsed };
}
const sessions = 1200;
const actionSec = 2.5;
const labels = {
  mixed: '混合',
  'bomb-first': '优先点炸',
  hint: '优先按提示消行',
  'no-taps': '只拖动',
  novice: '漏看 25% 消行机会',
};
const median = (data) => data.slice().sort((a, b) => a - b)[Math.floor(data.length / 2)];
const minute = (seconds) => (seconds / 60).toFixed(1);
const avg = (data) => (data.reduce((a, b) => a + b, 0) / data.length).toFixed(1);
const interval = (values) =>
  [0.1, 0.5, 0.9]
    .map((p) => minute(values.slice().sort((a, b) => a - b)[Math.floor(values.length * p)]))
    .join(' / ');

// 从同一策略的整局样本中有放回抽取。每局先扣体力，结束才累计进度。
function playSession(games, seed, manual) {
  const recovery = STAMINA_REGEN_MS / 1000;
  let t = 0,
    rows = 0,
    bombs = 0,
    active = 0,
    rounds = 0;
  let stamina = STAMINA_MAX,
    next = Infinity;
  let bomb100,
    row500,
    both,
    idle = 0;
  let at30 = { rounds, rows, bombs, active };
  do {
    while (stamina < STAMINA_MAX && t >= next) {
      stamina++;
      next = stamina === STAMINA_MAX ? Infinity : next + recovery;
    }
    while (stamina < STAMINA_COST_PER_ROUND) {
      idle += next - t;
      t = next;
      stamina++;
      next += recovery;
    }
    if (stamina === STAMINA_MAX) next = t + recovery;
    stamina -= STAMINA_COST_PER_ROUND;
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    const g = games[(seed >>> 0) % games.length];
    t += manual * g.turns + g.animation + 12;
    rows += g.rows;
    bombs += g.bombs;
    active += g.tapped;
    rounds++;
    if (t <= 1800) at30 = { rounds, rows, bombs, active };
    if (bombs >= 100) bomb100 ??= t;
    if (rows >= 500) row500 ??= t;
    if (row500 && bomb100) both ??= t;
    assert.ok(rounds < 200);
  } while (!both || t <= 1800 || rows < 750);
  return { bomb100, row500, both, row750: t, at30, idle };
}
function simulate(games, manual) {
  return Array.from({ length: sessions }, (_, i) =>
    playSession(games, Math.imul(i + 1, 0x45d9f3b) >>> 0, manual),
  );
}
function table(headers, entries) {
  console.log('| ' + headers.join(' | ') + ' |');
  console.log('|' + headers.map(() => '---').join('|') + '|');
  for (const line of entries) console.log('| ' + line.join(' | ') + ' |');
  console.log('');
}
console.log('# 每日任务耗时估算\n');
console.log(
  '本地棋盘 V' +
    V +
    '，每种策略 ' +
    draws +
    ' 个固定种子，共 ' +
    draws * policies.length +
    ' 局。每局在服务端严格重放，逐局核对分数、收集数、消行数及真实引爆数。每种策略有放回抽取 ' +
    sessions +
    ' 组连续游玩序列。以下为模拟，未采集玩家数据。\n',
);
console.log('## 同时完成两项主玩法任务\n');
console.log(
  '时间单位为分钟，按整局结算。炸弹包括手点、消行、连锁和闪电触发。两项并行累计，取较晚达标时刻。三项并列数值为 P10 / 中位 / P90。\n',
);
const finish = [],
  means = [],
  sensitivity = [];
for (const policy of policies) {
  const games = Array.from({ length: draws }, (_, i) => game(i + 1, policy));
  const runs = simulate(games, actionSec);
  const after = (k) => median(runs.map((s) => s.at30[k]));
  finish.push([
    labels[policy],
    minute(median(runs.map((s) => s.bomb100))),
    minute(median(runs.map((s) => s.row500))),
    interval(runs.map((s) => s.both)),
    minute(median(runs.map((s) => s.row750))),
    after('rows') + ' / ' + after('bombs'),
  ]);
  means.push([
    labels[policy],
    ...['turns', 'rows', 'tapped', 'auto', 'bombs'].map((k) => avg(games.map((g) => g[k]))),
    avg(games.map((g) => (actionSec * g.turns + g.animation + 12) / 60)),
    after('rounds'),
  ]);
  if (policy === 'mixed') {
    for (const manual of [1.5, 2, 2.5, 3]) {
      const times = simulate(games, manual);
      sensitivity.push([
        manual,
        minute(median(times.map((s) => s.bomb100))),
        interval(times.map((s) => s.both)),
        ((100 * times.filter((s) => s.both <= 1800).length) / sessions).toFixed(1) + '%',
      ]);
    }
  }
}
table(['策略', '引爆 100 枚', '消除 500 行', '两项均完成', '备用 750 行', '30 分钟消行 / 引爆中位'], finish);
console.log('## 每局均值\n');
table(['策略', '步数', '消行', '手点炸弹', '自动引爆', '引爆合计', '每局分钟', '半小时结算局数中位'], means);
console.log('## 混合策略的操作速度影响\n');
table(['每步思考及操作（秒）', '引爆 100 枚', '两项均完成', '半小时内均完成'], sensitivity);
console.log('## 关键假设\n');
console.log('- 使用第六局起的普通难度，前 10 步保护。无广告、复活和外部道具。不开收纳铺、足迹及其他页面。');
console.log(
  '- 每步思考与操作合计 2.5 秒，再叠加估算动画占用。每次消行 0.2 秒、抬升 0.46 秒、引爆锁定至少 1.18 秒，含连锁、闪电、掉落。每局另计 12 秒切换。动画与思考可能重叠，故附速度敏感性。',
);
console.log(
  '- 初始满体力 ' +
    STAMINA_MAX +
    '，每局消耗 ' +
    STAMINA_COST_PER_ROUND +
    '，每 ' +
    STAMINA_REGEN_MS / 60000 +
    ' 分钟恢复 1，耗尽则等待。',
);
console.log(
  '- 混合策略随机选择直接消行走法，10% 概率漏看。可消行且有炸弹时 35% 概率优先点炸，无直接消行时优先点炸。漏看 25% 的策略仅改漏看概率。其他策略用于比较。',
);
console.log('- 复现命令为 `node output/tasks-challenge-20261216/daily-pace.cjs`。');
