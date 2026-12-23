'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { FIRST_LEVELS, MAX_LEVEL, generate, initial, view, execute } = require('../src/nightLevels');
const { LARGE, slotPins } = require('../src/nightShapes');

test('首百关后十关一轮，难度有回落，换种子不改变关卡节奏', () => {
  assert.equal(FIRST_LEVELS, 100);
  const patterns = new Set();
  for (const start of [101, 111, 121, 131, 100001, 2 ** 40 + 5, MAX_LEVEL - 10]) {
    const rounds = Array.from({ length: 10 }, (_, i) => generate(start + i, 17));
    const tiers = rounds.map(p => p.tier);
    assert.equal(tiers[0], 'easy');
    assert.equal(tiers[9], 'hard');
    assert.equal(tiers.filter(t => t === 'easy').length, 3);
    assert.equal(tiers.filter(t => t === 'medium').length, 4);
    assert.deepEqual(rounds.filter(p => p.tier === 'hard').map(p => p.gate), [false, true, true]);
    assert.ok(!tiers.some((t, i) => t === 'hard' && tiers[i + 1] === 'hard'));
    assert.deepEqual(tiers, rounds.map(p => generate(p.level, 20261215).tier));
    patterns.add(tiers.join(','));
  }
  assert.equal(patterns.size, 3);
});

test('远期关号按需生成，高位参与布局，按相同关号和种子可复现', () => {
  assert.equal(MAX_LEVEL, Number.MAX_SAFE_INTEGER);
  for (const invalid of [0, -1, 101.1, '101', Infinity, NaN, MAX_LEVEL + 1]) {
    assert.throws(() => generate(invalid), RangeError);
  }
  const p = generate(101, 2468);
  const far = generate(101 + 30 * 2 ** 32, 2468);
  assert.equal(p.tier, far.tier);
  assert.notDeepEqual(p.layers, far.layers);
  assert.deepEqual(far, generate(far.level, 2468));
  assert.notDeepEqual(far.layers, generate(far.level, 2469).layers);
});

test('无限关保持多片、颜色守恒、四层窗口和有界的每局工作量', () => {
  for (const level of [101, 102, 103, 110, 201, 1000001, 2 ** 31, 2 ** 32 + 1, MAX_LEVEL]) {
    for (const seed of [0, 20261215, 0xffffffff]) {
      const plan = generate(level, seed);
      const { layers, order, beans } = plan;
      assert.equal(plan.level, level);
      assert.ok(layers.length >= 26 && layers.length <= 28);
      assert.ok(order.length >= 56 && order.length <= 64);
      assert.ok(beans >= 5 && beans <= 7);
      for (const { slots, colors } of layers) {
        assert.ok(slots.length === 2 || slots.length === 3);
        assert.deepEqual(colors.map(row => row.length), slots.map(slotPins));
        if (slots[0] === LARGE) assert.ok(new Set(colors[0]).size >= 3);
      }
      const blocks = layers.flatMap(l => l.colors.flat());
      assert.deepEqual(blocks.sort(), order.flatMap(c => [c, c, c]).sort());
      const state = initial(plan);
      const start = view(plan, state, 0);
      assert.equal(start.level, level);
      assert.equal(start.layers.length, 4);
      assert.equal(start.layers.flatMap(l => l.colors.flat()).length, 27);
      assert.equal(start.preview.depth, 4);
      assert.equal(start.preview.colors, undefined);
      // 正常板序取块，复活后继续，保证高位关号不会影响补层和结算。
      const p = state.puzzle;
      for (let plate = 0; plate < p.pins.length; plate++) {
        for (let pin = 0; pin < p.pins[plate].length; pin++) {
          assert.ok(execute(plan, state, { type: 'pick', plate, pin }));
          if (p.full) assert.ok(execute(plan, state, { type: 'reward', reward: 'revive' }));
        }
      }
      assert.equal(p.won, true);
      assert.equal(p.count, blocks.length);
    }
  }
});
