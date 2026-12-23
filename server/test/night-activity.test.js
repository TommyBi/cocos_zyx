'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const { generate, initial, view, execute, activeDepths, FIRST_LEVELS } = require('../src/nightLevels');
const { NightPuzzle } = require('../src/nightPuzzle');
const { layerPlates, slotPins, LARGE } = require('../src/nightShapes');

test('首关三形三色，九块的任意取色顺序都不会满孔或需要道具', () => {
  const plan = generate(1);
  const start = initial(plan);
  const data = view(plan, start, 0);
  assert.deepEqual(data.layers.flatMap(layerPlates).map(p => p.name), ['许愿星', '软枕', '四叶草']);
  assert.equal(data.total, 9);
  assert.ok(!('preview' in data));
  assert.equal(new Set(data.orders).size, 3);
  assert.deepEqual(start.puzzle.pins, data.orders.map(c => [c, c, c]));
  assert.equal(start.shown, data.layerCount);
  // 放宽遮挡，穷举 9! / (3!³) 种取色顺序，也覆盖先取齐没有盒子的颜色。
  let paths = 0;
  function visit(puzzle) {
    assert.ok(puzzle.holes.filter(c => c >= 0).length <= 3);
    if (puzzle.won) {
      assert.ok(puzzle.pins.flat().every(c => c < 0));
      paths++;
      return;
    }
    for (let plate = 0; plate < 3; plate++) {
      const [pin] = puzzle.left(plate);
      if (pin === undefined) continue;
      const next = Object.setPrototypeOf(structuredClone(puzzle), NightPuzzle.prototype);
      assert.equal(next.pick(plate, pin).length, 1);
      while (next.readyBoxes().length) next.advance();
      visit(next);
    }
  }
  visit(start.puzzle);
  assert.equal(paths, 1680);
});

test('100 关的层数、同层多片、大小纸片配色守恒及前四单', () => {
  assert.equal(FIRST_LEVELS, 100);
  assert.equal(generate(101).level, 101);
  const totals = { intro: 0, hard: 0, easy: 0, medium: 0, gate: 0 };
  for (let level = 1; level <= FIRST_LEVELS; level++) {
    for (const seed of [20261214, 20533042, 20804870, 0, 123]) {
      const plan = generate(level, seed);
      const { tier, layers, order, beans, gate } = plan;
      assert.equal(tier, level <= 2 ? 'intro' : ['hard', 'hard', 'easy', 'medium'][(level - 3) % 4]);
      assert.equal(plan.segments, { intro: 0, easy: 2, medium: 3, hard: 4 }[tier]);
      if (seed === 0) { totals[tier]++; if (gate) totals.gate++; }
      if (level <= 2) {
        assert.equal(beans, 2);
        assert.equal(plan.revision, 7);
      } else {
        assert.ok(beans >= 5 && beans <= 7);
        assert.equal(plan.revision, 6);
      }
      if (level === 1) assert.equal(layers.length, 2);
      else if (level === 2) assert.equal(layers.length, 3);
      else assert.ok(layers.length >= 26 && layers.length <= 28);
      const blocks = layers.flatMap(l => l.colors.flat());
      assert.equal(new Set(blocks).size, plan.palette.length);
      assert.ok(layers.every(l => l.slots.length === l.colors.length &&
        l.colors.every((row, i) => row.length === slotPins(l.slots[i]))));
      if (level > 1) {
        assert.ok(layers.every(l => l.slots.length >= 2 && l.colors.flat().length >= 6));
        assert.ok(layers.some(l => l.slots.length === 3));
        if (level === 2) assert.equal(blocks.length, 18);
        else assert.ok(layers.slice(0, 4).flatMap(l => l.colors.flat()).length >= 24);
      }
      if (level >= 3) {
        const big = layers.filter(l => l.slots[0] === LARGE);
        assert.equal(big.length, plan.segments * 2);
        assert.ok(big.every(l => l.colors[0].length === 6 && new Set(l.colors[0]).size >= 3));
        assert.ok(new Set(layers.slice(0, 4).flatMap(l => l.colors.flat())).size >= 8);
      }
      for (let i = 0; i < order.length; i += plan.palette.length) {
        const batch = order.slice(i, i + plan.palette.length);
        assert.equal(batch.length, new Set(batch).size);
      }
      assert.ok(blocks.every(c => c >= 0 && c < 12));
      assert.deepEqual(blocks.slice().sort(), order.flatMap(c => [c, c, c]).sort());
      assert.deepEqual(blocks.slice(0, 12).sort(), order.slice(0, 4).flatMap(c => [c, c, c]).sort());
      const data = view(plan, initial(plan), 0);
      assert.equal(data.layers.length, Math.min(4, layers.length));
      assert.equal(data.orders.length, 3);
      if (layers.length > 4) {
        const { depth, style, size, slots, turn } = layers[4];
        assert.deepEqual(data.preview, { depth, style, size, slots, turn });
      }
      assert.ok(!('seed' in data || 'beans' in data || 'gate' in data));
      if (level <= 2) {
        // 按板序清理，首两关始终有无广告解。
        const p = initial(plan).puzzle;
        p.pins = layers.flatMap(l => l.colors.map(a => a.slice()));
        for (let i = 0; i < p.pins.length; i++) for (let j = 0; j < p.pins[i].length; j++) {
          assert.equal(p.pick(i, j).length, 1);
          while (p.readyBoxes().length) p.advance();
          assert.equal(p.full, false);
        }
        assert.equal(p.won, true);
      }
      if (!gate) continue;
      assert.equal(tier, 'hard');
      // 难关也会露出第 5、6 单的颜色，不再让两色一起缺席。
      assert.ok(order.slice(4, 6).every(c => layers[2].colors.flat().includes(c)));
    }
  }
  assert.deepEqual(totals, { intro: 2, hard: 50, easy: 24, medium: 24, gate: 34 });
});

test('先清中间层也只将原灰板转正，并只预览下一层的轮廓', () => {
  const plan = generate(3, 1), state = initial(plan);
  const start = view(plan, state, 0);
  assert.equal(start.preview.depth, 4);
  // 两张纸片同层，先清其中一张不能补层。
  const plates = plan.layers.slice(0, 2).flatMap(l => l.colors);
  const actions = plates.flatMap((row, plate) => plate < 2 ? [] : row.map((_, pin) => ({ type: 'pick', plate, pin })));
  for (const action of actions) {
    const previous = state.shown;
    if (state.puzzle.full) assert.ok(execute(plan, state, { type: 'reward', reward: 'revive' }));
    assert.ok(execute(plan, state, action));
    if (state.puzzle.full) assert.ok(execute(plan, state, { type: 'reward', reward: 'revive' }));
    const delta = view(plan, state, previous);
    if (action !== actions.at(-1)) {
      assert.deepEqual(delta.layers, []);
      assert.equal(delta.preview, undefined);
      continue;
    }
    assert.deepEqual([...activeDepths(state)], [0, 2, 3, 4]);
    assert.deepEqual(delta.layers, [{ ...start.preview, colors: plan.layers[4].colors }]);
    const { colors, ...outline } = plan.layers[5];
    assert.deepEqual(delta.preview, outline);
    assert.equal(state.shown, 5);
  }
});

test('取空一层的最后一块恰好满格时，先判负，复活后再补层', () => {
  const plan = generate(3, 20261215), state = initial(plan);
  let deferred = 0, picked = 0;
  // 故意按板序取块，覆盖同局多次复活、满格的同时需要补层、最后不足四层。
  for (let plate = 0; plate < state.puzzle.pins.length; plate++) for (let pin = 0; pin < state.puzzle.pins[plate].length; pin++) {
    picked++;
    const shown = state.shown;
    assert.ok(execute(plan, state, { type: 'pick', plate, pin }));
    if (!state.puzzle.full) continue;
    assert.deepEqual(view(plan, state, shown).layers, []);
    const refill = activeDepths(state).size < 4 && shown < plan.layers.length;
    if (refill) deferred++;
    assert.ok(!execute(plan, state, { type: 'reward', reward: 'clear' }));
    assert.ok(execute(plan, state, { type: 'reward', reward: 'revive' }));
    assert.ok(!execute(plan, state, { type: 'reward', reward: 'revive' }));
    assert.equal(state.shown, shown + Number(refill));
    assert.equal(state.puzzle.count, picked);
  }
  assert.ok(deferred > 0 && state.puzzle.won);
});

test('四层中能先取部分目标色，不同摆法都保持五格或六格的暂存压力', () => {
  for (let level = 3; level <= FIRST_LEVELS; level++) {
    for (const seed of [0, 1, 93173, 20261214, 0xffffffff]) {
      const { order, layers, segments, gate } = generate(level, seed);
      const starts = layers.filter(l => l.slots[0] === LARGE).map(l => l.depth);
      assert.equal(starts.length, 2 * segments);
      for (let i = 0; i < segments; i++) {
        const start = starts[i * 2];
        assert.equal(starts[i * 2 + 1], start + 4);
        const offset = layers.slice(0, start).flatMap(l => l.colors.flat()).length / 3;
        const targets = order.slice(offset, offset + Math.min(2 + i, 4));
        const early = layers.slice(start, start + 4).map(l => l.colors.flat());
        const visible = early.flat();
        for (const color of targets) {
          assert.ok(visible.filter(c => c === color).length < 3);
          // 收尾层也可同时含下一轮的同色订单。
          const due = order.slice(offset, offset + 12).filter(c => c === color).length;
          assert.equal([...visible, ...layers[start + 4].colors.flat()].filter(c => c === color).length, 3 * due);
        }
        assert.ok(targets.slice(0, 2).every(c => early[0].includes(c)));
        const costs = early.map(row => row.filter(c => !targets.includes(c)).length);
        assert.equal(Math.min(...costs), (i === 0 && gate) || i === 3 ? 6 : 5);
      }
    }
  }
});

test('四盒全开且只剩一孔时加格带走最左两块，仍按原色计数，提前扩容无额外直收', () => {
  const puzzle = new NightPuzzle(3, [0, 1, 2, 3, 4, 5], [], 18);
  puzzle.reward(2);
  puzzle.reward(3);
  puzzle.holes = [4, -1, 5, 4, 5];
  const moves = puzzle.reward('hole');
  assert.deepEqual(moves.map(m => m.from.hole), [0, 2]);
  assert.ok(moves.every(m => m.to.basket));
  assert.deepEqual(puzzle.holes, [-1, -1, -1, 4, 5, -1]);
  assert.deepEqual(puzzle.collected.slice(4, 6), [1, 1]);
  assert.deepEqual(puzzle.reward('hole'), []);
  assert.equal(puzzle.holes.length, 7);
  assert.equal(puzzle.count, 2);
});

test('剩最后一孔时开盒先接走暂存块，跳过已直收的同色订单，客户端靠回执同步盒序', () => {
  const order = [0, 1, 2, 3, 4, 3, 5];
  const plan = { order, layers: [], level: 3 };
  const puzzle = new NightPuzzle(3, order.slice(), [], 21);
  puzzle.holes = [3, 3, 5, 5, -1];
  puzzle.collected[3] = 3;
  const state = { puzzle, shown: 0 };
  assert.equal(execute(plan, state, { type: 'reward', reward: 2 }), true);
  assert.equal(puzzle.full, false);
  assert.deepEqual(puzzle.boxes, [0, 1, 3, -2]);
  assert.deepEqual(puzzle.holes, [-1, -1, 5, 5, -1]);
  assert.deepEqual(plan.order, [0, 1, 2, 3, 4, 3, 5]);
  const client = new NightPuzzle(3, order.slice(0, 3), [], 21);
  client.holes = [3, 3, 5, 5, -1];
  client.collected[3] = 3;
  client.order = view(plan, state, 0).orders;
  client.reward(2);
  assert.deepEqual(client.boxes, puzzle.boxes);
  assert.deepEqual(client.holes, puzzle.holes);
  assert.equal(client.filled(2), 2);
  // 空位充足时开盒仍按原来顺序。
  assert.equal(execute(plan, state, { type: 'reward', reward: 3 }), true);
  assert.equal(puzzle.boxes[3], 2);
});

test('同色订单先填早开的盒子，直收不能重复计数', () => {
  const p = new NightPuzzle(1, [0, 1, 1], [[0, 0, 0], [1, 1, 1], [1, 1, 1]], 9);
  for (let j = 0; j < 3; j++) p.pick(0, j);
  p.advance();
  assert.deepEqual(p.boxes.slice(0, 2), [1, 1]);
  assert.deepEqual(p.pick(1, 0)[0].to, { box: 1, cell: 0 });
  p.reward('melt');
  p.melt(1);
  assert.deepEqual(p.readyBoxes(), [1]);
  p.advance();
  for (let j = 0; j < 3; j++) p.pick(2, j);
  assert.equal(p.won, true);
  assert.equal(p.count, 9);
});

test('活动 API 逐层发放、广告凭证、断线重试与整关结算', async t => {
  const { start } = require('../src/index');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'night-api-'));
  const dbPath = path.join(dir, 'test.sqlite');
  const SQL = await require('sql.js')();
  const db = new SQL.Database();
  require('../src/schema').migrateSchema(db);
  // 独立玩家的前 99 关记录，只用于验证跨过首百关后顺序续关。
  db.run("INSERT INTO players(player_id,device_id,token,created_at,updated_at) VALUES ('final','test100','night_final_token',1,1)");
  for (let i = 1; i < FIRST_LEVELS; i++) {
    db.run("INSERT INTO night_wins VALUES ('final',?,?,5,0,1)", [i, 'old-' + i]);
  }
  // 旧版首关只剩最后一块，另一个玩家已领首关 7 颗，正准备重开旧版第二关。
  for (const level of [1, 2]) {
    const player = 'legacy-' + level;
    const plan = { ...generate(level), revision: level === 1 ? 4 : 5, beans: 7 };
    const state = initial(plan);
    state.ads = 0;
    if (level === 1) {
      for (let i = 0; i < 8; i++) assert.ok(execute(plan, state, { type: 'pick', plate: Math.floor(i / 3), pin: i % 3 }));
    } else {
      db.run("INSERT INTO night_wins VALUES (?,1,'previous-win',7,0,1)", [player]);
    }
    db.run(`INSERT INTO players(player_id, device_id, token, mood_bean_balance, total_mood_beans, created_at, updated_at)
      VALUES (?,?,?,?,?,1,1)`, [player, player, player, level === 1 ? 0 : 7, level === 1 ? 0 : 7]);
    db.run('INSERT INTO night_rounds VALUES (?,?,?,1,?,?,NULL,NULL)',
      [player, player, level === 1 ? 8 : 0, JSON.stringify(plan), JSON.stringify(state)]);
  }
  fs.writeFileSync(dbPath, db.export());
  db.close();
  const app = await start(dbPath);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const real = Date.now;
  let clock = real();
  Date.now = () => clock;
  t.after(async () => {
    Date.now = real;
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(dir, { recursive: true, force: true });
  });
  let token;
  const post = async (url, data = {}, expected = 200) => {
    const r = await fetch('http://127.0.0.1:' + server.address().port + '/v1/cocos-zyx/' + url, {
      method: 'POST', headers: { 'content-type': 'application/json', ...(token && { authorization: 'Bearer ' + token }) },
      body: JSON.stringify(data),
    });
    const body = await r.json();
    assert.equal(r.status, expected, url + ' ' + JSON.stringify(body).slice(0, 180));
    return body.data || body.errorCode;
  };
  token = 'legacy-1';
  const finish = { roundId: token, version: 8, action: { type: 'pick', plate: 2, pin: 2 } };
  const paid = await post('night/step', finish);
  assert.equal(paid.beans, 2);
  assert.equal(paid.profile.moodBeanBalance, 2);
  assert.deepEqual(await post('night/step', finish), paid);
  token = 'legacy-2';
  const restarted = await post('night/start');
  assert.equal(restarted.profile.moodBeanBalance, 7);
  assert.equal(restarted.total, 18);
  const saved = new SQL.Database(fs.readFileSync(dbPath));
  const updated = JSON.parse(saved.exec("SELECT plan_json FROM night_rounds WHERE player_id='legacy-2'")[0].values[0][0]);
  saved.close();
  assert.equal(updated.revision, 7);
  assert.equal(updated.beans, 2);
  token = null;
  const login = await post('players/bootstrap', { deviceId: 'night_api_user_2026' });
  token = login.token;
  const a = await post('night/start', { level: 100, beans: 999 });
  assert.equal(a.level, 1);
  assert.equal(a.layers.length, 2);
  assert.equal(a.total, 9);
  const id = { version: 0, roundId: a.roundId };
  const step = (action, expected = 200) => post('night/step', { ...id, action }, expected);
  assert.equal(await step({ type: 'pick', plate: 0, pin: 0 }, 409), 'NIGHT_EARLY');
  clock += 2000;
  for (const action of [{ type: 'melt', plate: 0 }, { type: 'pick', plate: 6, pin: 0 }, { type: 'pick', plate: 1, pin: 2 }]) {
    assert.equal(await step(action, 409), 'PROGRESS_INVALID');
  }
  const { intentId } = await post('night/video', { ...id, reward: 2 });
  const unlock = { type: 'reward', reward: 2, intentId };
  assert.equal(await step(unlock, 409), 'REWARD_PROOF_INVALID');
  clock += 6000;
  await post('games/reward-intents/complete', { intentId, sessionToken: id.roundId });
  assert.equal(await step({ ...unlock, reward: 3 }, 409), 'REWARD_PROOF_INVALID');
  const granted = await step(unlock);
  assert.deepEqual(await step(unlock), granted);
  id.version++;
  assert.equal(await step(unlock, 409), 'REWARD_PROOF_INVALID');
  const b = await post('night/start');
  assert.deepEqual(b.layers, a.layers);
  assert.notEqual(b.roundId, a.roundId);
  assert.equal(await step(unlock, 409), 'NIGHT_STALE');
  id.roundId = b.roundId;
  id.version = 0;
  clock += 1000;
  const p = new NightPuzzle(1, b.orders, [], b.total);
  const depths = [];
  const append = layer => {
    assert.equal(layer.depth, new Set(depths).size);
    for (const colors of layer.colors) { p.pins.push(colors); depths.push(layer.depth); }
  };
  b.layers.forEach(append);
  let reply;
  for (let plate = 0; plate < b.total / 3; plate++) for (let pin = 0; pin < 3; pin++) {
    const action = { type: 'pick', plate, pin };
    if (id.version) clock += 350;
    reply = await step(action);
    assert.equal(reply.version, id.version + 1);
    p.order = reply.orders;
    assert.equal(p.pick(plate, pin).length, 1);
    while (p.readyBoxes().length) p.advance();
    const active = new Set(depths.filter((_, i) => p.left(i).length));
    assert.equal(reply.layers.length, Number(active.size < 4 && new Set(depths).size < b.layerCount));
    reply.layers.forEach(append);
    if (p.won) {
      const duplicate = await step(action);
      assert.equal(duplicate.profile.moodBeanBalance, reply.profile.moodBeanBalance);
    } else {
      assert.ok(!reply.beans && !reply.profile);
    }
    id.version++;
  }
  assert.equal(p.won, true);
  assert.equal(reply.beans, 2);
  const second = await post('night/start');
  assert.equal(second.profile.moodBeanBalance, login.profile.moodBeanBalance + 2);
  assert.equal(second.level, 2);
  assert.equal(second.layerCount, 3);
  assert.equal(second.layers.length, 3);
  assert.equal(second.total, 18);
  assert.equal(second.preview, undefined);
  id.roundId = second.roundId;
  id.version = 0;
  clock += 1000;
  for (const [plate, colors] of second.layers.flatMap(l => l.colors).entries()) {
    for (const pin of colors.keys()) {
      clock += 350;
      const action = { type: 'pick', plate, pin };
      reply = await step(action);
      assert.deepEqual(reply.layers, []);
      assert.ok(!reply.failed && !reply.preview);
      if (reply.version < 18) assert.ok(!reply.beans);
      else assert.deepEqual(await step(action), reply);
      id.version++;
    }
  }
  assert.equal(id.version, 18);
  assert.equal(reply.beans, 2);
  const next = await post('night/start');
  assert.equal(next.profile.moodBeanBalance, login.profile.moodBeanBalance + 4);
  assert.equal(next.level, 3);
  assert.equal(next.layers.length, 4);
  assert.ok(next.layerCount >= 26 && next.layerCount <= 28);
  assert.equal(next.preview.depth, 4);
  assert.deepEqual(Object.keys(next.preview).sort(), ['depth', 'size', 'slots', 'style', 'turn']);
  id.roundId = next.roundId;
  id.version = 0;
  clock += 1100;
  const grayPlate = next.layers.flatMap(l => l.colors).length;
  assert.equal(await step({ type: 'pick', plate: grayPlate, pin: 0 }, 409), 'PROGRESS_INVALID');
  assert.equal(await step({ type: 'melt', plate: grayPlate }, 409), 'PROGRESS_INVALID');
  const front = next.layers[0].colors.flatMap((row, plate) => row.map((_, pin) => ({ type: 'pick', plate, pin })));
  for (const action of front) {
    clock += 1100;
    const delta = await step(action);
    id.version++;
    assert.deepEqual(delta.layers.map(l => l.depth), action === front.at(-1) ? [4] : []);
    if (action === front.at(-1)) {
      const { colors, ...outline } = delta.layers[0];
      assert.deepEqual(outline, next.preview);
      assert.equal(colors.length, outline.slots.length);
      assert.equal(delta.preview.depth, 5);
      assert.ok(!('colors' in delta.preview));
    } else assert.ok(!('preview' in delta));
  }

  token = 'night_final_token';
  // 第 100 关先按板序取满五格，失败回执幂等，只有看完复活广告才能继续。
  const failed = await post('night/start');
  id.roundId = failed.roundId;
  const sequence = failed.layers.flatMap(l => l.colors).flatMap((row, plate) => row.map((color, pin) =>
    ({ type: 'pick', plate, pin, color })));
  // 从已露出的大纸片中优先取暂存色，验证第 17 步恰好失败。
  // 按层先收前两单的目标色，避免随机配色在第二层先触发满格。
  const firstColors = failed.orders.slice(0, 2);
  const picks = sequence.slice(0, 6).concat(sequence.slice(6, 12).sort((a, b) =>
    Number(firstColors.includes(b.color)) - Number(firstColors.includes(a.color))));
  for (let index = 0; index < 17; index++) {
    id.version = index;
    clock += 1200;
    if (index === 12) {
      const colors = failed.layers[2].colors;
      const other = colors.flatMap((row, i) => row.map((color, pin) => ({ color, plate: 4 + i, pin })));
      other.sort((a, b) => +reply.orders.slice(4, 6).includes(a.color) - +reply.orders.slice(4, 6).includes(b.color));
      picks.push(...other);
    }
    const { plate, pin } = picks[index];
    const pick = { type: 'pick', plate, pin };
    const delta = await step(pick);
    reply = delta;
    assert.equal(Boolean(delta.failed), index === 16);
    assert.ok(!delta.beans && !delta.profile && !delta.finished);
    if (delta.failed) {
      assert.deepEqual(delta.layers, []);
      assert.ok(!('preview' in delta));
      assert.deepEqual(await step(pick), delta);
    }
  }
  id.version++;
  assert.equal(await step({ type: 'pick', plate: picks[17].plate, pin: picks[17].pin }, 409), 'NIGHT_FAILED');
  for (const reward of [2, 3, 'clear', 'melt', 'hole']) {
    assert.equal(await post('night/video', { ...id, reward }, 409), 'NIGHT_FAILED');
    assert.equal(await step({ type: 'reward', reward }, 409), 'NIGHT_FAILED');
  }
  const video = { ...id, reward: 'revive' };
  const proof = await post('night/video', video);
  const revive = { type: 'reward', reward: 'revive', intentId: proof.intentId };
  assert.equal(await step(revive, 409), 'REWARD_PROOF_INVALID');
  clock += 6000;
  await post('games/reward-intents/complete', { intentId: proof.intentId, sessionToken: id.roundId });
  assert.equal(await step({ ...revive, reward: 'clear' }, 409), 'NIGHT_FAILED');
  const resumed = await step(revive);
  assert.equal(resumed.roundId, id.roundId);
  assert.equal(resumed.version, id.version + 1);
  assert.ok(!resumed.failed && !resumed.beans && !resumed.finished);
  assert.deepEqual(await step(revive), resumed);
  id.version++;
  assert.equal(await step(revive, 409), 'REWARD_PROOF_INVALID');
  assert.equal(await post('night/video', { ...id, reward: 'revive' }, 409), 'NIGHT_STALE');
  clock += 1200;
  const progress = await step({ type: 'pick', plate: picks[17].plate, pin: picks[17].pin });
  assert.ok(!progress.failed);
  const last = await post('night/start');
  assert.notEqual(last.roundId, failed.roundId);
  assert.deepEqual(last.layers, failed.layers);
  assert.equal(last.profile.moodBeanBalance, failed.profile.moodBeanBalance);
  assert.equal(last.level, FIRST_LEVELS);
  id.roundId = last.roundId;
  id.version = 0;
  const mirror = new NightPuzzle(last.level, last.orders, last.layers.flatMap(l => l.colors), last.total);
  let ads = 0, preview = last.preview;
  clock += 2000;
  // 使用与客户端相同的增量数据重放，不能使用完整订单表。
  for (let i = 0; i < mirror.pins.length; i++) for (let j = 0; j < mirror.pins[i].length; j++) {
    assert.equal(mirror.full, false);
    if (mirror.lastHole && !mirror.boxes.includes(mirror.pins[i][j])) {
      const reward = ads === 0 ? 2 : 'clear';
      const intent = await post('night/video', { ...id, reward });
      clock += 6000;
      await post('games/reward-intents/complete', { intentId: intent.intentId, sessionToken: id.roundId });
      reply = await step({ type: 'reward', reward, intentId: intent.intentId });
      id.version++;
      mirror.order = reply.orders;
      mirror.reward(reward);
      while (mirror.readyBoxes().length) mirror.advance();
      ads++;
    }
    clock += 600;
    reply = await step({ type: 'pick', plate: i, pin: j });
    id.version++;
    mirror.order = reply.orders;
    assert.equal(mirror.pick(i, j).length, 1);
    while (mirror.readyBoxes().length) mirror.advance();
    if (reply.layers.length) {
      const { colors, ...outline } = reply.layers[0];
      assert.deepEqual(outline, preview);
      preview = reply.preview;
      if (outline.depth === last.layerCount - 1) assert.ok(!preview);
      else assert.equal(preview.depth, outline.depth + 1);
    } else assert.ok(!reply.preview);
    mirror.pins.push(...reply.layers.flatMap(l => l.colors));
  }
  assert.ok(ads >= 1 && mirror.won && !reply.finished);
  assert.ok([5, 6, 7].includes(reply.beans));
  const end = await post('night/start');
  assert.equal(end.level, 101);
  assert.equal(end.profile.moodBeanBalance, reply.beans);
  assert.ok(end.layers.length === 4 && end.roundId && !end.finished);
});
