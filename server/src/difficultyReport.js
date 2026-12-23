const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { default: BoardEngine, BOARD_RULES_VERSION, resolveDifficultyProfile } = require('./boardEngine');
const { difficultyProfilePath, readActiveDifficultyProfile, readDifficultyProfile } = require('./difficultyConfig');

function sample(profile, end, reliefEnd, rulesVersion) {
  const board = new BoardEngine();
  board.resetBoard(1, false, rulesVersion, false, profile);
  board.pieces = [];
  const rise = [];
  const help = Array.from({ length: end + 1 }, (_, action) => {
    board.difficultyActionCount = action;
    if (profile.openingClearRows !== undefined) board.roundClearedRows = action;
    if (action > 0) rise.push(board.getRiseRowCount());
    return board.getAssistanceChance(0, 0) * 100;
  });
  const averageRise = [1, ...rise.map((_, index) => {
    const recent = rise.slice(Math.max(0, index - 3), index + 1);
    return recent.reduce((total, rows) => total + rows, 0) / recent.length;
  })];
  board.beginPlayerAction('video');
  board.finishPlayerAction();
  board.recentMisses = 0;
  const afterVideo = [board.getAssistanceChance(0, 0) * 100];
  for (let rows = 1; rows <= reliefEnd; rows++) {
    board.beginPlayerAction();
    board.pieces = [{ id: 1, row: 9, col: 0, size: 8, color: 1, stampMood: 0 }];
    board.eliminateFullRows();
    board.finishPlayerAction();
    afterVideo.push(board.getAssistanceChance(0, 0) * 100);
  }
  return { help, averageRise, afterVideo };
}

function chart(title, unit, before, after, [min, max], ticks, xAxis) {
  const end = (before || after).length - 1;
  const x = value => `${(value / end * 100).toFixed(3)}%`;
  const y = value => `${(92 - (value - min) / (max - min) * 84).toFixed(3)}%`;
  const yTicks = [max, (min + max) / 2, min];
  const lines = (values, className) => {
    if (!values) return '';
    const segments = [];
    let start = 0;
    for (let i = 1; i <= end; i++) {
      if (i < end && Math.abs(values[i - 1] - 2 * values[i] + values[i + 1]) < 1e-8) continue;
      segments.push(`<line class="${className}" x1="${x(start)}" y1="${y(values[start])}" x2="${x(i)}" y2="${y(values[i])}" />`);
      start = i;
    }
    return segments.join('\n');
  };
  const range = (values, label) => values ? `，${label}从 ${values[0].toFixed(1)}${unit}到 ${values[end].toFixed(1)}${unit}` : '';
  return `<section class="difficulty-section">
  <h2>${title}</h2>
  <div class="difficulty-plot">
    ${yTicks.map(value => `<span class="level text-small" style="top:${y(value)}">${value}${unit}</span>`).join('\n')}
    <svg role="img" aria-label="${title}${range(before, '调整前')}${range(after, '候选')}">
      ${yTicks.map(value => `<line class="grid" x1="0%" y1="${y(value)}" x2="100%" y2="${y(value)}" />`).join('\n')}
      ${lines(after, 'candidate')}
      ${lines(before, 'baseline')}
    </svg>
  </div>
  <div class="difficulty-ticks text-small">${ticks.map((value, i) =>
    `<span class="${i === 0 ? 'first' : i === ticks.length - 1 ? 'last' : ''}" style="left:${x(value)}">${value}</span>`).join('')}</div>
  <p class="text-small">${xAxis}</p>
</section>`;
}

function openingCharts(current, candidate, reliefEnd) {
  const profiles = [current, candidate].filter(Boolean);
  const byRows = profiles[0].openingClearRows !== undefined;
  const hard = Math.max(...profiles.map(profile => profile.openingClearRows ?? profile.hardAction));
  const end = hard + Math.max(8, Math.ceil(hard / 6));
  const milestones = profiles.flatMap(profile => byRows ? [profile.openingClearRows]
    : [profile.openingActions, profile.advancedAction, profile.hardAction]).sort((a, b) => a - b);
  const ticks = [0];
  for (const milestone of milestones) {
    if (milestone - ticks[ticks.length - 1] >= end / 10 && end - milestone >= end / 10) ticks.push(milestone);
  }
  ticks.push(end);
  const before = current && sample(current, end, reliefEnd, BOARD_RULES_VERSION);
  const after = candidate && sample(candidate, end, reliefEnd, BOARD_RULES_VERSION);
  const label = current && candidate ? '' : current ? '调整前 · ' : '候选 · ';
  return {
    before, after,
    html: chart(label + '基础辅助排生成概率', '%', before?.help, after?.help, [0, 100], ticks,
      byRows ? '累计消除满行数' : '有效操作次数')
      + chart(label + '低盘面常规升排 · 最近 4 次平均', ' 排', before?.averageRise, after?.averageRise, [1, 2], ticks,
        byRows ? '累计消除满行数（按一次操作消一行示意）' : '有效操作次数'),
  };
}

function renderComparison(current, candidate) {
  current = resolveDifficultyProfile(BOARD_RULES_VERSION, current);
  candidate = resolveDifficultyProfile(BOARD_RULES_VERSION, candidate);
  const beforeRows = Math.max(2, current.adRelief.rows);
  const afterRows = Math.max(2, candidate.adRelief.rows);
  const reliefEnd = Math.max(beforeRows, afterRows);
  const reliefTicks = [...new Set([
    0, beforeRows - current.adRelief.rampRows, beforeRows,
    afterRows - candidate.adRelief.rampRows, afterRows,
  ])].sort((a, b) => a - b);
  const sameOpeningUnit = (current.openingClearRows === undefined) === (candidate.openingClearRows === undefined);
  const openingBefore = openingCharts(current, sameOpeningUnit ? candidate : null, reliefEnd);
  const openingAfter = sameOpeningUnit ? openingBefore : openingCharts(null, candidate, reliefEnd);
  return `<div id="v22-difficulty-comparison" lang="zh-CN">
  <style>
    #v22-difficulty-comparison { color: var(--foreground); }
    #v22-difficulty-comparison h1, #v22-difficulty-comparison h2, #v22-difficulty-comparison p { margin: 0; }
    #v22-difficulty-comparison .difficulty-section { margin-top: var(--font-size-base); }
    #v22-difficulty-comparison .difficulty-plot { position: relative; margin: 3px 12px 0 46px; height: 108px; }
    #v22-difficulty-comparison svg { width: 100%; height: 100%; display: block; overflow: visible; }
    #v22-difficulty-comparison .grid { stroke: var(--border); stroke-width: 1; }
    #v22-difficulty-comparison .baseline { stroke: var(--viz-series-2); stroke-width: 2; stroke-dasharray: 2 5; }
    #v22-difficulty-comparison .candidate { stroke: var(--viz-series-1); stroke-width: 3.5; stroke-linecap: round; }
    #v22-difficulty-comparison .level { position: absolute; right: calc(100% + 7px); transform: translateY(-50%); white-space: nowrap; }
    #v22-difficulty-comparison .difficulty-ticks { position: relative; margin: 0 12px 0 46px; height: calc(var(--font-size-base) * 1.4); }
    #v22-difficulty-comparison .difficulty-ticks span { position: absolute; transform: translateX(-50%); }
    #v22-difficulty-comparison .difficulty-ticks .first { transform: none; }
    #v22-difficulty-comparison .difficulty-ticks .last { transform: translateX(-100%); }
    #v22-difficulty-comparison .difficulty-legend { display: flex; flex-wrap: wrap; gap: 16px; margin-top: 6px; }
    #v22-difficulty-comparison .difficulty-legend svg { display: inline; width: 24px; height: 10px; margin-right: 5px; }
  </style>
  <h1>棋盘出排规则对照</h1>
  <div class="difficulty-legend">
    <span><svg aria-hidden="true"><line class="baseline" x2="24" y1="6" y2="6" /></svg>调整前</span>
    <span><svg aria-hidden="true"><line class="candidate" x2="24" y1="6" y2="6" /></svg>候选配置</span>
  </div>
  ${openingBefore.html}
  ${sameOpeningUnit ? '' : openingAfter.html}
  ${chart('首次高难期广告救场后的基础辅助排概率', '%', openingBefore.before.afterVideo, openingAfter.after.afterVideo, [0, 100], reliefTicks, '救场后累计消除行数')}
</div>
`;
}

function main([candidatePath, reportPath, flag]) {
  if (!candidatePath || !reportPath || (flag && !['--apply', '--fragment'].includes(flag))) {
    throw new Error('用法：node src/difficultyReport.js 候选配置.json 对照.html [--apply | --fragment]');
  }
  const dbPath = path.resolve(process.env.DB_PATH || path.join(__dirname, '..', 'data', 'game.sqlite'));
  const activePath = difficultyProfilePath(dbPath);
  const candidate = readDifficultyProfile(candidatePath);
  if (!candidate) throw new Error('找不到候选配置');
  if (path.resolve(reportPath) === activePath) throw new Error('报告路径须与生效配置路径不同');
  const fragment = renderComparison(readActiveDifficultyProfile(activePath), candidate);
  const page = `<!doctype html>
<html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>棋盘出排规则对照</title><style>
:root { color-scheme: light dark; --foreground: light-dark(#242322, #f1eeed); --border: light-dark(#ddd7d2, #474341);
  --viz-series-1: light-dark(#285ca7, #87b4ff); --viz-series-2: light-dark(#9a620c, #ffc16e); --font-size-base: 16px; }
body { max-width: 800px; margin: 24px auto; padding: 0 16px; font: 16px system-ui, sans-serif; }
.text-small { font-size: .85em; }
</style>
${fragment}</html>`;
  fs.writeFileSync(reportPath, flag === '--fragment' ? fragment : page, { flag: 'wx' });
  if (flag === '--apply') {
    const temporary = `${activePath}.${randomUUID()}.tmp`;
    try {
      fs.writeFileSync(temporary, JSON.stringify(candidate) + '\n', { flag: 'wx' });
      fs.renameSync(temporary, activePath);
    } finally {
      fs.rmSync(temporary, { force: true });
    }
  }
}

if (require.main === module) {
  try { main(process.argv.slice(2)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
