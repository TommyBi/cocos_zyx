'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { out, policies, modes, tiers, targets, loadSamples } = require('./night-samples.cjs');
const { groups, seeds, records } = loadSamples(process.argv[2]);
const write = (file, data) => fs.writeFileSync(path.join(out, file), data + '\n');
const columns = ['关卡','难度','首段需暂存六块','布局种子','策略'];
for (const mode of Object.values(modes)) {
  for (const label of ['广告数','转动90度次数','找出目标次数','使用广告时取块数']) columns.push(mode + label);
}
const data = groups.map(group => {
  const r = group.frequent;
  return [r.level, tiers[r.tier], r.gate ? '是' : '否', r.seed, policies[r.policy],
    ...Object.keys(modes).flatMap(key => {
      const x = group[key];
      return [x.ads, x.spins, x.found, x.adPicks.join(' ')];
    })];
});
write('rotation.csv', '\uFEFF' + [columns, ...data].map(row => row.join(',')).join('\r\n'));

const report = [
  '# 心情收纳铺 · 转盘与广告需求', '',
  '每关 ' + seeds.length + ' 套布局。四种取块策略各用三种转盘方式跑完同一布局，共 ' + groups.length + ' 组、' + records.length + ' 局。统计完整通关时实际使用的视频权益，每次使用计一次。', '',
  '| 取块策略 | 难度 | 组数 | 目标 | 静止等待 | 遇阻转盘 | 频繁转盘 | 频繁转盘比静止少 / 相同 / 多 |',
  '|---|---|---:|---:|---:|---:|---:|---:|',
];
const summary = [];
for (const [policy, name] of Object.entries(policies)) {
  for (const tier of ['easy','medium','hard']) {
    const subset = groups.filter(({ frequent: r }) => r.policy === policy && r.tier === tier);
    const avg = mode => subset.reduce((n, group) => n + group[mode].ads, 0) / subset.length;
    const fewer = subset.filter(g => g.frequent.ads < g.fixed.ads).length;
    const more = subset.filter(g => g.frequent.ads > g.fixed.ads).length;
    const same = subset.length - fewer - more;
    const fixed = avg('fixed'), active = avg('active'), frequent = avg('frequent');
    summary.push({ policy, tier, groups: subset.length, fixed, active, frequent, fewer, same, more });
    report.push('| ' + [name, tiers[tier], subset.length, targets[tier], fixed.toFixed(2), active.toFixed(2),
      frequent.toFixed(2), [fewer, same, more].join(' / ')].join(' | ') + ' |');
  }
}
const total = mode => records.filter(r => r.rotation === mode && r.spins > 0).length;
const turns = records.filter(r => r.rotation === 'frequent').reduce((n, r) => n + r.spins, 0);
report.push('', '前两关共 ' + records.filter(r => r.tier === 'intro').length + ' 局均零广告。第一关共三单。第二关起所有样本的前四单均未使用视频权益。', '',
  '## 转盘测试', '',
  '- 静止组和遇阻组的观察时间相同。没有露出的匹配块且目标被活动板挡住时，遇阻组每次用 0.48 秒转 90°，等 0.16 秒再检查，最多四次。遇阻组有 ' + total('active') + ' 局实际触发转盘。',
  '- 频繁组在每张板只剩一个支点时额外转 90°，仍可遇阻找块。实际转盘 ' + total('frequent') + ' 局，共转过 ' + turns.toLocaleString('en-US') + ' 个 90°。这组额外留出了摆动时间。',
  '- 全程用 Creator 2.4.13 Box2D 查询动态遮挡。玩家只能选择已下发且完整露出的块。转盘可甩开单支点板，无法取到尚未下发的关键色。',
  '- 优先开盒与只清孔优先消浅层。邻层混点随机跨相邻层，开两盒后优先加孔。优先拆遮挡板会先松开挡住较多目标色的板，再找机会取块。缓存填满即失败。四种策略均在只剩一格且无法直接匹配时使用视频。',
  '- 模拟未计主动提前使用道具、融化纸片、中途退出或视频库存，无法直接推算线上实际播放量。', '',
  '[逐局配对](rotation.csv) · [交互报告](index.html) · [关卡参数](report.md)');
write('rotation.md', report.join('\n'));
write('rotation.json', JSON.stringify({ seeds, groups: groups.length, total: records.length, activeGames: total('active'),
  frequentGames: total('frequent'), turns, summary }, null, 2));
console.log(report.slice(4,19).join('\n'));
