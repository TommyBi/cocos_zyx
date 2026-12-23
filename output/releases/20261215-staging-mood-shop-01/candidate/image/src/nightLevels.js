'use strict';
const { NightPuzzle, EMPTY } = require('./nightPuzzle');
const { layerPlates, contains, margin, slotPins, PETAL, TAG, LARGE, MEDIUM } = require('./nightShapes');

// 前一百关保留原节奏与布局。新关按当前关号直接生成，关号只受 JS 安全整数范围限制。
const FIRST_LEVELS = 100;
const MAX_LEVEL = Number.MAX_SAFE_INTEGER;

// 关号确定节奏，样本种子决定配色与摆法。规则和未来层只在服务端存放。
function randomSource(seed) {
  let x = seed >>> 0;
  return () => {
    x = (x + 0x6D2B79F5) | 0;
    let y = Math.imul(x ^ (x >>> 15), 1 | x);
    y = (y + Math.imul(y ^ (y >>> 7), 61 | y)) ^ y;
    return ((y ^ (y >>> 14)) >>> 0) / 4294967296;
  };
}

// 首关教学沿用原图，后续关卡在重开时采用多片布局。
function planVersion(level) {
  return level === 1 ? 4 : level === 2 ? 5 : 6;
}
const SEGMENTS = { intro: 0, easy: 2, medium: 3, hard: 4 };

// 每轮从简单关开始，三次挑战间留出缓冲，最后一关较难。首个困难关允许多拿一块目标色。
const RHYTHMS = [
  ['easy', 'medium', 'hard', 'easy', 'medium', 'medium', 'hard', 'easy', 'medium', 'hard'],
  ['easy', 'medium', 'medium', 'hard', 'easy', 'medium', 'hard', 'medium', 'easy', 'hard'],
  ['easy', 'medium', 'hard', 'easy', 'medium', 'easy', 'hard', 'medium', 'medium', 'hard'],
];
function difficulty(level) {
  if (level <= FIRST_LEVELS) {
    const tier = level <= 2 ? 'intro' : ['hard', 'hard', 'easy', 'medium'][(level - 3) % 4];
    const hardIndex = Math.floor((level - 3) / 4) * 2 + (level - 3) % 4;
    return { tier, gate: tier === 'hard' && hardIndex % 3 !== 2 };
  }
  const index = level - FIRST_LEVELS - 1;
  const wave = Math.floor(index / RHYTHMS[0].length);
  const rhythm = RHYTHMS[wave % RHYTHMS.length];
  const position = index % rhythm.length;
  const tier = rhythm[position];
  return { tier, gate: tier === 'hard' && position !== rhythm.indexOf('hard') };
}

function generate(level, seed = 0) {
  if (!Number.isSafeInteger(level) || level < 1 || level > MAX_LEVEL) throw new RangeError('Invalid activity level');
  // Math.imul 仅保留低 32 位。单独混入高位，避免每隔 2^32 关复用同一组随机数。
  const high = Math.floor(level / 0x100000000);
  const random = randomSource(Math.imul(level, 2654435761) ^ Math.imul(high, 0x85ebca6b) ^ seed);
  const revision = planVersion(level);
  if (level === 1) {
    // 许愿星在最上面，软枕和四叶草在两侧。即使先拿齐第三色也只占三个临时孔。
    const palette = [0, 1, 2];
    const layers = [
      { depth: 0, style: 0, size: 1, slots: [0], colors: [[0, 0, 0]] },
      { depth: 1, style: 0, size: 1, slots: [1, 3], colors: [[1, 1, 1], [2, 2, 2]] },
    ];
    return { revision, level, tier: 'intro', gate: false, segments: 0, palette,
      order: palette.slice(), layers, beans: 5 + Math.floor(random() * 3) };
  }
  const pick = a => a[Math.floor(random() * a.length)];
  const shuffle = a => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const { tier, gate } = difficulty(level);
  const segments = SEGMENTS[tier];
  // 起手两层各两片。后面每层 6～9 个支点，转盘仍只保留四个可操作深度。
  const count = tier === 'intro' ? 16 : pick([26, 27, 28]);
  const k = { intro: 5, easy: 8, medium: 9, hard: 11 }[tier] + pick([0, 1]);
  const palette = shuffle(Array.from({ length: 12 }, (_, i) => i)).slice(0, k);
  const layers = [], sections = [];
  let turn = pick([-32, -17, 4, 21, 39]);
  if (level > FIRST_LEVELS) turn += pick([0, 60, 120, 180, 240, 300]);
  const add = (slots, angle = turn) => {
    layers.push({ depth: layers.length, slots, turn: angle, style: pick([0, 1, 2, 3, 4]), size: 1, colors: [] });
  };
  // 用整盘相对方位排版，同一层的纸片不重叠。大纸片和外圈的卡片共用一个深度。
  const pair = (a, b) => [PETAL + a, PETAL + b];
  const ribbon = a => [TAG + a, TAG + a + 2, TAG + a + 4];
  add(pair(1, 4), turn - 3);
  add(pair(2, 5), turn + 4);
  if (tier === 'intro') {
    for (let d = 2; d < count; d++) {
      if (d % 3 === 2) turn += pick([-23, 26, 43]);
      add([pair(1, 4), pair(2, 5), [MEDIUM, TAG], ribbon(1), pair(0, 3), [MEDIUM, TAG + 4]][d % 6]);
    }
  } else {
    for (let i = 0; i < segments; i++) {
      const start = layers.length;
      // 同一颜色每轮一单。边界落在换轮处时，前后挪动少量普通层，让本段的目标不跨轮重复。
      const ideal = start + Math.floor((count - start) / (segments - i));
      let end = ideal;
      if (i + 1 < segments) {
        const next = Math.min(i + 3, 4);
        const choices = [];
        for (let d = start + 5; d <= count - 5 * (segments - i - 1); d++) {
          const offset = (d * 2 + (i + 1) * 2) % k;
          if (k >= next + 8 || (offset + 2 * next + 8 <= 2 * k)) choices.push(d);
        }
        if (choices.length) end = choices.sort((a, b) => Math.abs(a - ideal) - Math.abs(b - ideal))[0];
      }
      sections.push({ start, targets: Math.min(i + 2, 4), extra: (gate && i === 0) || i === 3 });
      // 中央六孔大纸片，外围交错排布两孔标签和三孔异形片。换层后仍露出中央区。
      add([LARGE, PETAL]);
      add(pair(1, 3), turn + 10);
      add(pair(2, 5), turn - 6);
      add(ribbon(1), turn + 4);
      add([LARGE, PETAL], turn + 4);
      // 只开两盒时也要能拿到收尾色。前层取尽后，中间三层的固定纸片不能挡住收尾层。
      const tail = layerPlates(layers[start + 4]);
      for (const layer of layers.slice(start + 1, start + 4)) {
        for (let attempt = 0; attempt < 5; attempt++) {
          if (layerPlates(layer).every(s => tail.every(q => q.pins.every(v => !covers(s, q, v, true))))) break;
          if (attempt === 4) throw new Error('收尾层被固定纸片遮挡');
          layer.style = (layer.style + 1) % 5;
        }
      }
      turn += pick([-95, -37, 42, 87, 149]);
      while (layers.length < end) {
        const phase = (layers.length - start - 5) % 4;
        add([pair(1, 4), pair(2, 5), [MEDIUM, TAG + 3], ribbon(0)][phase], turn + phase * 6);
      }
    }
  }
  const capacity = l => l.slots.reduce((n, slot) => n + slotPins(slot), 0);
  const total = layers.reduce((n, l) => n + capacity(l), 0) / 3;
  // 在每轮配色中为交叉订单留出间隔。优先把下一轮同色单排到当前批之后，
  // 避免后续订单的同色块在当前四层里一并凑成整盒。
  const spacing = new Map();
  for (const { start, targets, extra } of sections) {
    const offset = layers.slice(0, start).reduce((n, l) => n + capacity(l), 0) / 3;
    // 首段暂存六块时，收尾层也要再带一个新颜色，避免六孔大纸片上只有两色。
    const gap = extra && targets === 2 ? 11 : targets + 8;
    for (let j = 0; j < targets; j++) spacing.set(offset + j, gap - j);
  }
  const order = palette.slice();
  while (order.length < total) {
    const batch = shuffle(palette.slice());
    while (batch.length) {
      const wait = c => {
        const last = order.lastIndexOf(c);
        return last + (spacing.get(last) || Math.min(6, k - 1)) - order.length;
      };
      const free = batch.filter(c => wait(c) <= 0);
      const available = batch.filter(c => !spacing.has(order.lastIndexOf(c)));
      const color = free.length ? pick(free) : (available.length ? available : batch)
        .reduce((a, b) => wait(a) <= wait(b) ? a : b);
      batch.splice(batch.indexOf(color), 1);
      order.push(color);
    }
  }
  order.length = total;
  // 一单仍是同色三块，按每片实际孔数切分。把同一单拆到不同纸片上。
  const triples = orders => orders.flatMap(c => [c, c, c]);
  function deal(depth, colors) {
    const layer = layers[depth];
    if (colors.length !== capacity(layer)) throw new Error('心情块和纸片孔数不符');
    const row = shuffle(colors);
    if (layer.slots[0] === LARGE) {
      // 先向大纸片分配不同颜色，再随机分配剩余支点。
      const selected = shuffle([...new Set(row)]).slice(0, 5);
      selected.forEach(c => row.splice(row.indexOf(c), 1));
      row.unshift(...shuffle([...selected, ...row.splice(0, 6 - selected.length)]));
    } else if (layer.slots.length === 2 && layer.slots.every(s => slotPins(s) === 3)) {
      for (const i of [0, 3]) {
        if (row[i] === row[i + 1] && row[i] === row[i + 2]) {
          const j = 4 - i;
          [row[i + 1], row[j]] = [row[j], row[i + 1]];
        }
      }
    }
    layer.colors = layer.slots.map(slot => row.splice(0, slotPins(slot)));
  }
  // 两层交错分配四单，点掉任意一片都能释放别的颜色，避免一张纸片正好完成一整单。
  function weave(depth, offset) {
    const [a, b, c, d] = order.slice(offset, offset + 4);
    deal(depth, [a, a, b, b, c, d]);
    deal(depth + 1, [a, b, c, c, d, d]);
  }
  weave(0, 0);
  if (level === 2) {
    // 两张纸片各露出一个能装满首批篮子的块，按任一片先后清理都不会满格。
    const [a, b] = order;
    const [left, right] = layers[1].colors;
    for (const [row, other] of [[left, right], [right, left]]) {
      if (row.includes(a) || row.includes(b)) continue;
      const j = other.indexOf(a);
      [row[0], other[j]] = [other[j], row[0]];
    }
  }
  let at = 4;
  for (let depth = 2; depth < layers.length; depth++) {
    const section = sections.find(s => s.start === depth);
    if (!section) {
      deal(depth, triples(order.slice(at, at + 2)));
      at += 2;
      continue;
    }
    // 同一批订单的前两色都有一部分在外面。保留每种目标色的尾块，腾出空间后在下一张大纸片上收齐。
    const { targets, extra } = section;
    const active = order.slice(at, at + targets);
    const [x, y] = order.slice(at + targets);
    const front = active.slice();
    while (front.length < 4) front.push(active[front.length - targets]);
    if (extra) front.pop();
    const rest = triples(active);
    front.forEach(c => rest.splice(rest.indexOf(c), 1));
    deal(depth, [...front, x, x, x, y, y, ...(extra ? [y] : [])]);
    if (!extra) rest.push(y);
    weave(depth + 1, at + targets + 2);
    deal(depth + 3, triples(order.slice(at + targets + 6, at + targets + 8)));
    deal(depth + 4, [...rest, ...triples(order.slice(at + targets + 8, at + 12))]);
    at += 12;
    depth += 4;
  }
  return { revision, level, tier, gate, segments, palette, order, layers, beans: 5 + Math.floor(random() * 3) };
}


function initial(plan) {
  const puzzle = new NightPuzzle(plan.level, plan.order.slice(), [], plan.order.length * 3);
  const state = { puzzle, depths: [], shown: 0 };
  while (state.shown < Math.min(4, plan.layers.length)) append(plan, state);
  return state;
}
function append(plan, state) {
  const l = plan.layers[state.shown++];
  for (const row of l.colors) {
    state.puzzle.pins.push(row.slice());
    state.depths.push(l.depth);
  }
}
function restore(state) {
  Object.setPrototypeOf(state.puzzle, NightPuzzle.prototype);
  return state;
}
function activeDepths(state) {
  const active = new Set();
  state.puzzle.pins.forEach((row, i) => { if (row.some(c => c !== EMPTY)) active.add(state.depths[i]); });
  return active;
}
function view(plan, state, previous) {
  const p = state.puzzle;
  const data = { level: plan.level, total: p.total, layerCount: plan.layers.length,
    layers: plan.layers.slice(previous, state.shown), orders: p.order.slice(0, p.nextIndex() + 1) };
  // 只有初次下发和补层时才更新灰板。白名单只包含几何信息，不增加可操作的板或订单。
  if (state.shown > previous && state.shown < plan.layers.length && !p.full) {
    const { depth, style, size, slots, turn } = plan.layers[state.shown];
    data.preview = { depth, style, size, slots, turn };
  }
  return data;
}

function covers(s, q, v, layout = false) {
  const a = q.angle * Math.PI / 180;
  const x = q.x + v.x * Math.cos(a) - v.y * Math.sin(a);
  const y = q.y + v.x * Math.sin(a) + v.y * Math.cos(a);
  const b = -s.angle * Math.PI / 180;
  const point = { x: (x - s.x) * Math.cos(b) - (y - s.y) * Math.sin(b),
    y: (x - s.x) * Math.sin(b) + (y - s.y) * Math.cos(b) };
  // 排版为两个圆角方钉（各约 39）和纸边描线留出余量。操作校验保持原有容差。
  if (layout && s.pins.some(p => Math.hypot(point.x - p.x, point.y - p.y) < 78)) return true;
  return contains(s.edge, point) || margin(s.edge, point) < (layout ? 46 : 35);
}

// 对固定纸片做独立遮挡校验。单支点的瞬时角度无法由离散点击唯一还原，由客户端 Box2D 判断。
function blockedByFixed(plan, state, i, j) {
  const plates = plan.layers.slice(0, state.shown).flatMap(layerPlates);
  const q = plates[i];
  for (let k = 0; k < i; k++) {
    const s = plates[k];
    if (s.depth === q.depth || state.puzzle.left(k).length < 2) continue;
    if (covers(s, q, q.pins[j])) return true;
  }
  return false;
}
// 剩最后一个孔时，新开的盒子优先接走暂存块。只前移尚未开出的订单，
// 保留原有盒子和其他订单的相对顺序。如果同色订单已被道具提前集齐，继续向后找。
function prioritizeStoredColor(p) {
  let next = p.nextIndex();
  while (next < p.order.length && !p.holes.includes(p.order[next])) {
    const match = p.order.findIndex((color, i) => i > next && p.holes.includes(color));
    if (match < 0) break;
    const [color] = p.order.splice(match, 1);
    p.order.splice(next, 0, color);
    next = p.nextIndex();
  }
}

function execute(plan, state, action) {
  const p = state.puzzle;
  if (p.won || !action) return false;
  if (action.type === 'reward') {
    const r = action.reward;
    if (!p.canUse(r)) return false;
    if (p.lastHole && typeof r === 'number') prioritizeStoredColor(p);
    p.reward(r);
  } else {
    if (p.full) return false;
    const i = action.plate, j = action.pin;
    if (!Number.isInteger(i) || !p.pins[i]) return false;
    if (action.type === 'pick') {
      if (!Number.isInteger(j) || !p.left(i).includes(j) || blockedByFixed(plan, state, i, j) || !p.pick(i, j).length) return false;
    } else if (action.type !== 'melt' || !p.melt(i).length) return false;
  }
  while (p.readyBoxes().length) p.advance();
  if (!p.full && state.shown < plan.layers.length && activeDepths(state).size < 4) append(plan, state);
  return true;
}
module.exports = { planVersion, FIRST_LEVELS, MAX_LEVEL, generate, initial, restore, activeDepths, execute, view, randomSource };
