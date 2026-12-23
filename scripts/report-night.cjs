'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { generate, FIRST_LEVELS } = require('../server/src/nightLevels');

const { policies, tiers, modes, targets, loadSamples, out } = require('./night-samples.cjs');
const { records, seeds } = loadSamples(process.argv[2]);
const frequent = records.filter(r => r.rotation === 'frequent');
const colorNames = ['珊瑚红','天蓝','金黄','薄荷绿','淡紫','橘橙','湖蓝','桃粉','青绿','栗棕','奶白','蓝紫'];
const write = (name, text) => fs.writeFileSync(path.join(out, name), text + '\n');
const json = (name, data) => write(name, JSON.stringify(data, null, 2));
const csv = (name, rows) => write(name, '\uFEFF' + rows.map(row => row.join(',')).join('\r\n'));
const sample = frequent.filter(r => r.policy === 'match' && r.seed === seeds[0]);
assert.equal(sample.length, FIRST_LEVELS);
const avg = (rows, key) => Number((rows.reduce((n, r) => n + r[key], 0) / rows.length).toFixed(2));
const summarise = rows => {
  const ads = rows.map(r => r.ads).sort((a, b) => a - b);
  const quantile = q => ads[Math.ceil(q * ads.length) - 1];
  const gaps = rows.flatMap(r => r.adPicks.slice(1).map((n, i) => n - r.adPicks[i]));
  return { rounds: rows.length, shortestGap: gaps.length ? Math.min(...gaps) : null,
    immediate: gaps.filter(n => n === 0).length, afterOnePick: gaps.filter(n => n === 1).length, mean: avg(rows, 'ads'), zero: ads.filter(n => n === 0).length,
    p50: quantile(.5), p90: quantile(.9), max: quantile(1), firstFour: rows.filter(r => r.first && r.first <= 4).length,
    fifth: rows.filter(r => r.first === 5).length, boxes: avg(rows, 'boxes'), clears: avg(rows, 'clears'),
    holes: avg(rows, 'holes'), melts: avg(rows, 'melts'), moves: avg(rows, 'picks') };
};
function byPolicy(rows) {
  return Object.fromEntries(Object.keys(policies).map(policy => {
    const batch = rows.filter(r => r.policy === policy);
    const summary = { all: summarise(batch) };
    for (const tier of Object.keys(tiers)) summary[tier] = summarise(batch.filter(r => r.tier === tier));
    return [policy, summary];
  }));
}
const byMode = Object.fromEntries(Object.keys(modes).map(mode => [mode, byPolicy(records.filter(r => r.rotation === mode))]));
const results = byMode.frequent;
const gates = sample.filter(r => r.gate).map(r => r.level);
const combined = Object.fromEntries(Object.keys(tiers).map(tier =>
  [tier, summarise(frequent.filter(row => row.tier === tier))]));
json('summary.json', { seeds, policies, modes, tiers, targets, gates, byMode, frequentCombined: combined });
const examples = sample.map(r => generate(r.level, r.seed));
json('plans.json', { seed: seeds[0], colorNames, examples });
csv('levels.csv', [['关卡','难度','首段需暂存六块','层数','色数','订单数','心情块数','开心豆','难点段数','第5单起同板有同色比例','订单颜色编号',...colorNames,
  ...Object.values(policies).map(p => p + '频繁转盘平均广告'),'首组开盒策略广告','首组首次广告时已完成订单'],
  ...sample.map((r, i) => {
    const plan = examples[i];
    const sheets = plan.layers.flatMap(l => l.colors).slice(4);
    const density = sheets.length
      ? Math.round(sheets.filter(row => new Set(row).size < row.length).length / sheets.length * 100) + '%' : '—';
    const byLevel = frequent.filter(row => row.level === r.level);
    return [r.level, tiers[r.tier], r.gate ? '是' : '否', r.layers, r.colors, r.orders, r.picks, r.beans, r.segments,
      density, plan.order.join(' '), ...r.counts,
      ...Object.keys(policies).map(p => avg(byLevel.filter(row => row.policy === p), 'ads')),
      r.ads, r.first ? r.first - 1 : '无'];
  })]);
csv('rounds.csv', [['关卡','难度','种子','策略','转盘方式','首段需暂存六块','层数','色数','订单数','开心豆','取块数','转盘次数','广告总数','开盒','清孔','加孔','融化纸片','各次广告触发时累计取块数','首次广告时已完成订单'],
  ...records.map(r => [r.level,tiers[r.tier],r.seed,policies[r.policy],modes[r.rotation],r.gate ? '是' : '否',r.layers,r.colors,r.orders,
    r.beans,r.picks,r.spins,r.ads,r.boxes,r.clears,r.holes,r.melts,r.adPicks.join(' '),r.first ? r.first-1 : '无'])]);
const report = [
  '# 心情收纳铺 · 100 关模拟', '',
  '每关 ' + seeds.length + ' 套布局，四种取块策略，三种转盘方式，共 ' + records.length + ' 局。下表聚焦频繁转盘的 ' + frequent.length + ' 局，每张板只剩一块时主动转 90°。一次视频权益计一次广告。', '',
  '| 难度 | 关数 | 每策略局数 | 目标 | 优先开盒 | 邻层混点 | 只清孔 | 优先拆遮挡板 | 四策略等权 | 范围 |',
  '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
];
for (const [tier, name] of Object.entries(tiers)) {
  const ads = frequent.filter(r => r.tier === tier).map(r => r.ads);
  const count = results.match[tier].rounds;
  report.push('| ' + [name, count / seeds.length, count, targets[tier],
    ...Object.values(results).map(s => s[tier].mean.toFixed(2)), combined[tier].mean.toFixed(2),
    [Math.min(...ads), Math.max(...ads)].join('～')].join(' | ') + ' |');
}
const gaps = summarise(frequent);
const close = records.filter(r => r.adPicks.some((v, i) => i && v - r.adPicks[i - 1] === 1));
const exact = records.filter(r => r.ads === targets[r.tier]).length;
report.push('', '按优先开盒策略，困难关平均开盒 ' + results.match.hard.boxes + ' 次、清孔 ' + results.match.hard.clears + ' 次。频繁转盘组有 ' +
  gaps.immediate + ' 次连续使用视频且中间没有取块，另有 ' + gaps.afterOnePick + ' 次仅间隔一块。', '',
  '## 三种转盘方式合计', '',
  '共 ' + exact + ' 局恰好等于本档目标。共有 ' + close.length + ' 局只取一块就再次使用视频，其中 ' +
    close.filter(r => r.policy === 'casual' && r.holes).length + ' 局来自开盒后优先加孔的邻层混点策略。', '',
  '| 难度 | 局数 | 平均次数 | 达到目标次数的局数 | 少于目标 | 超出目标 |',
  '|---|---:|---:|---:|---:|---:|');
for (const [tier, goal] of Object.entries(targets)) {
  const batch = records.filter(r => r.tier === tier);
  const mean = batch.reduce((n, r) => n + r.ads, 0) / batch.length;
  report.push('| ' + [tiers[tier], batch.length, mean.toFixed(3), batch.filter(r => r.ads === goal).length,
    batch.filter(r => r.ads < goal).length, batch.filter(r => r.ads > goal).length].join(' | ') + ' |');
}
report.push('', '## 服务端怎样排关', '',
  '- 第一关两层三张板，每张板三个同色块。第三色最多暂存三块。第二关 3 层 18 块，使用 5～6 色。前两关均可零广告通关，各奖 2 颗开心豆。第 3 关起按难、难、易、中循环，26～28 层。简单用 8～9 色，中等用 9～10 色，困难用 11～12 色。每轮各色只发一单，同色总数为三的倍数。',
  '- 先用前两层的 12 块完成四单。此后简单安排两段难点、中等三段、困难四段。每段先给部分目标块，把补齐订单的块留到该段第五层。前四层可操作，第五层仅预览灰板，每清空一层补一层，清掉本段任一层就能露出下一层。多数段至少需要暂存五块，困难末段至少六块。转盘能松开遮挡，但无法取走后续层的块。',
  '- 缓存填满即失败。仅剩一格时开新盒会优先接走暂存色，清孔会直接收走暂存块。前两段考虑了玩家陆续解锁第三、第四盒，后两段按四盒排布。每段之间留出连续交单的机会。服务器开局生成布局，胜利只看能否收齐全部心情块。',
  '- 其中 ' + gates.length + ' 个困难关在首段要暂存至少六块。从第 3 关起均能在第三层先拿部分第 5、6 单的颜色，补齐前需要腾出空间。',
  '- 首段需暂存六块的关号为 ' + gates.join('、') + '。', '',
  '## 数据与复现', '',
  '模拟坚持通关，转动时单支点板可自由摆出圆周。仅剩一格且找不到匹配块时使用视频，未模拟融化纸片。真实玩家的道具偏好、退出率和广告库存会改变播放量。详细动作规则与三组比较见[转盘对照](rotation.md)。', '',
  '[100 关配置表](levels.csv) 展示首组布局和频繁转盘组的逐关均值。订单采用开局顺序，颜色编号从 0 开始。布局种子为 ' + seeds.join('、') + '。线上生成使用私有随机数，下列样例仅供离线复核。', '',
  '[交互报告](index.html) · [全部逐局记录](rounds.csv) · [统计 JSON](summary.json) · [首组配置](plans.json)');
write('report.md', report.join('\n'));
console.log(report.slice(4,10).join('\n'));
const html = fs.readFileSync(path.join(__dirname, 'night-report.html'), 'utf8');
write('index.html', html.replace('REPORT_DATA', JSON.stringify({ sample, byMode, modes, tiers, targets, policies, colorNames,
  records: records.map(({ level, policy, rotation, ads }) => ({ level, policy, rotation, ads })),
  orders: examples.map(p => p.order) })));
