'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { FIRST_LEVELS, generate } = require('../server/src/nightLevels');

const out = path.resolve(process.env.QA_OUTPUT || 'output/night-settlement-20261214');
const policies = { match: '优先开盒', casual: '邻层混点', clear: '只清孔', focus: '优先拆遮挡板' };
const modes = { frequent: '频繁转盘', active: '遇阻转盘', fixed: '静止等待' };
const tiers = { intro: '引导', easy: '简单', medium: '中等', hard: '困难' };
const targets = { intro: 0, easy: 2, medium: 3, hard: 4 };

// 每个关号和种子必须有完整的策略、旋转方式组合。用当前生成器回算配置，拒绝混入旧版样本。
function loadSamples(input = out) {
  const groups = new Map();
  const seeds = new Set();
  const records = [];
  for (const policy of Object.keys(policies)) {
    for (const rotation of Object.keys(modes)) {
      const file = path.join(input, policy + '-' + rotation + '.jsonl');
      const rounds = fs.readFileSync(file, 'utf8').trim().split('\n').map(line => JSON.parse(line));
      for (const r of rounds) {
        assert.ok(r.level <= FIRST_LEVELS, '首批关卡报告只读取前一百关样本');
        const id = [r.level, r.seed, policy].join('/');
        if (!groups.has(id)) groups.set(id, {});
        const group = groups.get(id);
        assert.ok(!group[rotation] && r.policy === policy && r.rotation === rotation);
        const p = generate(r.level, r.seed);
        for (const field of ['revision', 'tier', 'gate', 'segments', 'beans']) assert.equal(r[field], p[field]);
        assert.equal(r.orders, p.order.length);
        assert.equal(r.pieces, p.layers.reduce((n, layer) => n + layer.slots.length, 0));
        assert.equal(r.layers, p.layers.length);
        assert.equal(r.colors, p.palette.length);
        assert.deepEqual(r.counts, Array.from({ length: 12 }, (_, i) => 3 * p.order.filter(c => c === i).length));
        assert.equal(r.picks, r.orders * 3);
        assert.equal(r.ads, r.boxes + r.clears + r.holes + r.melts);
        assert.equal(r.adPicks.length, r.ads);
        assert.ok(r.adPicks.every((at, i) => i === 0 || at > r.adPicks[i - 1]));
        if (r.tier === 'intro') assert.equal(r.ads, 0);
        else assert.ok(r.first >= 5 && r.ads >= 1);
        if (rotation === 'fixed') assert.equal(r.spins, 0);
        if (rotation === 'frequent') assert.ok(r.spins >= r.pieces);
        group[rotation] = r;
        records.push(r);
        seeds.add(r.seed);
      }
      for (const [tier, goal] of Object.entries(targets)) {
        const batch = rounds.filter(r => r.tier === tier);
        const mean = batch.reduce((n, r) => n + r.ads, 0) / batch.length;
        assert.ok(Math.abs(mean - goal) <= .1, [policy, rotation, tier, mean].join(' '));
      }
    }
  }
  assert.equal(groups.size, seeds.size * FIRST_LEVELS * Object.keys(policies).length);
  assert.equal(records.length, groups.size * Object.keys(modes).length);
  fs.mkdirSync(out, { recursive: true });
  return { groups: [...groups.values()], records, seeds: [...seeds] };
}
module.exports = { loadSamples, targets, policies, modes, tiers, out };
