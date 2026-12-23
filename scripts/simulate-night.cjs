'use strict';
// 运行真实 Creator 2.4.13 Box2D。模拟器只读已发层和当前订单，不看后续颜色。
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { FIRST_LEVELS, generate, initial, execute, activeDepths, randomSource } = require('../server/src/nightLevels');
const { layerPlates } = require('../server/src/nightShapes');
const engine = process.env.COCOS_ENGINE_PATH || '/Applications/Cocos/Creator/2.4.13/CocosCreator.app/Contents/Resources/engine';
const lib = require(path.join(engine, 'external/box2d/box2d'));
global.b2 = Object.fromEntries(Object.entries(lib).map(([k, v]) => [k.replace(/^b2/, ''), v]));
global.cc = { Graphics: {} };
require(path.join(engine, 'cocos2d/core/renderer/webgl/assemblers/graphics/earcut'));
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'night-sim-'));
let NightPhysics;
try {
  execFileSync('npx', ['--yes', '-p', 'typescript@4.9.5', 'tsc', 'assets/bundles/home/NightPhysics.ts', 'creator.d.ts',
    '--target', 'es2018', '--module', 'commonjs', '--outDir', out, '--skipLibCheck']);
  ({ NightPhysics } = require(path.join(out, 'NightPhysics')));
} finally { fs.rmSync(out, { recursive: true, force: true }); }

function simulate(plan, policy, seed, rotation) {
  const rng = randomSource(seed), state = initial(plan), p = state.puzzle;
  const plates = [], physics = new NightPhysics(plates);
  const tick = n => { for (let i = 0; i < n; i++) physics.step(.08, () => {}); };
  const adPicks = [];
  let seen = 0, first = 0, picks = 0, boxes = 0, clears = 0, holes = 0, melts = 0, spins = 0;
  const load = () => {
    assert.ok(activeDepths(state).size <= 4);
    while (seen < state.shown) plates.push(...layerPlates(plan.layers[seen++]));
    physics.append();
  };
  load();
  let pivot = 0, searches = 0, found = 0;
  // 观察时长一致。频繁组在每张纸片松到只剩一个支点时额外主动转盘。
  function quarterTurn() {
    const turn = rotation === 'active' || rotation === 'frequent';
    if (turn) spins++;
    for (let frame = 1; frame <= 8; frame++) {
      if (turn && frame <= 6) physics.setDiscAngle(pivot + 45 * (1 - Math.cos(Math.PI * frame / 6)));
      tick(1);
    }
    if (turn) pivot = (pivot + 90) % 360;
  }
  function search(candidates) {
    searches++;
    for (let quarter = 0; quarter < 4; quarter++) {
      quarterTurn();
      const match = candidates.find(c => c.match && physics.coveringPin(c.plate, c.pin) === -1);
      if (match) { found++; return match; }
    }
    return candidates.find(c => physics.coveringPin(c.plate, c.pin) === -1);
  }
  while (!p.won) {
    assert.ok(picks + boxes + clears + holes + melts + spins < 400, '无法结束 ' + plan.level);
    assert.ok(!p.full, '缓存满格已失败，不能继续本局');
    let choice, movableCover = false;
    const candidates = [];
    // 额外的熟练策略只观察当前四层，先松开遮住最多目标色的板，再尝试转动。
    const blocking = new Map();
    if (policy === 'focus') {
      p.pins.forEach((row, i) => row.forEach((color, j) => {
        if (color < 0 || !p.boxes.includes(color)) return;
        const above = physics.coveringPin(i, j);
        if (above >= 0) blocking.set(above, (blocking.get(above) || 0) + 1);
      }));
    }
    for (let i = 0; i < plates.length; i++) {
      const left = p.left(i);
      for (const j of left) {
        const color = p.pins[i][j];
        const match = p.boxes.includes(color);
        const bonus = blocking.has(i) ? 35 + Math.min(25, blocking.get(i) * 5) : 0;
        const priority = (match ? 100 : 0) + bonus - plates[i].depth * 10 - left.length +
          (policy === 'casual' ? rng() * 20 : rng() * .5);
        const candidate = { type: 'pick', plate: i, pin: j, priority, match };
        candidates.push(candidate);
        if (choice && priority < choice.priority) continue;
        const above = physics.coveringPin(i, j);
        if (above !== -1) {
          if (match && p.left(above).length <= 1) movableCover = true;
          continue;
        }
        choice = candidate;
      }
    }
    if (rotation !== 'fallback' && !choice?.match && (movableCover || !choice)) {
      choice = search(candidates.sort((a, b) => b.priority - a.priority));
    }
    if (!choice) {
      assert.equal(rotation, 'fallback', '盘面无可取块 ' + plan.level);
      physics.setDiscAngle(pivot += 67);
      tick(16);
      spins++;
      continue;
    }
    // 复活对照组一直玩到失败，其余策略会在最后一格前腾出空间。
    if (policy !== 'revive' && p.lastHole && !choice.match) {
      adPicks.push(picks);
      if (!first) first = 1 + p.collected.reduce((n, c) => n + Math.floor(c / 3), 0);
      let reward;
      if (policy === 'clear') reward = 'clear';
      else if (p.canUse(2)) reward = 2;
      else if (p.canUse(3)) reward = 3;
      else if (policy === 'casual' && p.canUse('hole')) reward = 'hole';
      else reward = 'clear';
      if (reward === 'clear') clears++;
      else if (reward === 'hole') holes++;
      else boxes++;
      assert.ok(execute(plan, state, { type: 'reward', reward }));
      assert.ok(!p.full && !p.lastHole, '开盒或使用道具后至少应有两格可用');
      tick(10);
      continue;
    }
    assert.ok(execute(plan, state, choice), JSON.stringify({ level: plan.level, choice, policy, seed }));
    picks++;
    const left = p.left(choice.plate);
    physics.release(choice.plate, left);
    if (p.full) {
      assert.equal(policy, 'revive');
      adPicks.push(picks);
      if (!first) first = 1 + p.collected.reduce((n, c) => n + Math.floor(c / 3), 0);
      const before = p.count;
      assert.ok(execute(plan, state, { type: 'reward', reward: 'revive' }));
      assert.ok(p.holes.every(c => c < 0) && p.count === before + p.holes.length);
      tick(10);
    }
    load();
    if (rotation === 'frequent' && left.length === 1) quarterTurn();
    else tick(left.length ? 3 : 11);
  }
  if (rotation === 'frequent') assert.ok(spins >= plates.length);
  assert.equal(p.count, plan.order.length * 3);
  assert.equal(picks, p.total);
  assert.ok(first === 0 || first >= 5);
  if (plan.gate) assert.equal(first, 5);
  if (plan.tier === 'intro') assert.equal(first, 0);
  const revives = policy === 'revive' ? adPicks.length : 0;
  return { ads: boxes + clears + holes + melts + revives, boxes, clears, holes, melts, revives, first, picks, spins, searches, found, adPicks };
}

const dest = path.resolve(process.env.QA_OUTPUT || 'output/night-settlement-20261214');
fs.mkdirSync(dest, { recursive: true });
const policy = process.argv[2] || 'match';
assert.ok(['match', 'clear', 'casual', 'focus', 'revive'].includes(policy));
// 默认跑前一百关。可指定起始关号，直接抽测远期区间，无需从首关跑起。
const first = Number(process.argv[7] || 1);
const last = Number(process.argv[3] || FIRST_LEVELS);
const trials = Number(process.argv[4] || 3);
assert.ok(Number.isSafeInteger(first) && first > 0 && Number.isSafeInteger(last) && last >= first);
assert.ok(Number.isSafeInteger(trials) && trials > 0);
const firstSample = Number(process.argv[5] || 0);
assert.ok(Number.isInteger(firstSample) && firstSample >= 0);
const rotation = process.argv[6] || 'fallback';
assert.ok(['active', 'fixed', 'frequent', 'fallback'].includes(rotation));
const file = path.join(dest, policy + (rotation === 'fallback' ? '' : '-' + rotation) + '.jsonl');
fs.writeFileSync(file, '');
for (let sample = firstSample; sample < firstSample + trials; sample++) {
  for (let level = first; level <= last; level++) {
    const seed = sample * 271828 + 20261214;
    const plan = generate(level, seed);
    const stats = simulate(plan, policy, seed + Math.imul(17, level), rotation);
    const record = { level, sample, seed, policy, rotation, revision: plan.revision, tier: plan.tier, gate: plan.gate, layers: plan.layers.length,
      colors: plan.palette.length, orders: plan.order.length, segments: plan.segments, beans: plan.beans,
      pieces: plan.layers.reduce((n, layer) => n + layer.slots.length, 0), counts: Array.from({length:12}, (_, i) => 3 * plan.order.filter(c => c === i).length), ...stats };
    fs.appendFileSync(file, JSON.stringify(record) + '\n');
    if (level % 25 === 0 || level === last) console.log(policy, sample, level, new Date().toISOString());
  }
}
