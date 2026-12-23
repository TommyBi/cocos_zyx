const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const PIN_ORDER = [
    [0, 1, 0], [1, 2, 1], [0, 2, 3], [3, 4, 2], [3, 5, 4],
    [4, 5, 6], [6, 5, 7], [6, 7, 8], [7, 9, 8], [8, 9, 9],
];
let Puzzle, NightPhysics, LAYOUT_RADIUS, EMPTY, LOCKED, makePlates, layerPlates, contains, margin, SHEETS, PLATE_STROKE;
test.before(() => {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'zyx-night-'));
    try {
        execFileSync('npx', ['--yes', '-p', 'typescript@4.9.5', 'tsc',
            'assets/bundles/home/NightPuzzle.ts', 'assets/bundles/home/NightShapes.ts',
            'assets/bundles/home/NightPhysics.ts', 'creator.d.ts',
            '--module', 'commonjs', '--target', 'es2018', '--skipLibCheck', '--outDir', out]);
        ({ NightPuzzle: Puzzle, EMPTY, LOCKED } = require(path.join(out, 'NightPuzzle')));
        ({ NightPhysics, LAYOUT_RADIUS } = require(path.join(out, 'NightPhysics')));
        ({ makePlates, layerPlates, PLATE_STROKE, contains, margin, SHEETS } = require(path.join(out, 'NightShapes')));
    } finally {
        fs.rmSync(out, { recursive: true, force: true });
    }
});

const engine = process.env.COCOS_ENGINE_PATH ||
    '/Applications/Cocos/Creator/2.4.13/CocosCreator.app/Contents/Resources/engine';

test('多片层的心情块完整落在片内，纸片之间留缝，初始布局不超出画布', () => {
    const groups = [[22, 10], [23, 16], [23, 20], [23, 19], [11, 14], [12, 15], [11, 13],
        [10, 13], [16, 18, 20], [17, 19, 21]];
    for (let style = 0; style < 5; style++) for (const slots of groups) {
        const plates = layerPlates({ style, depth: 2, size: 1, slots, turn: 23 });
        const edges = plates.map(({ edge, pins, angle, x, y }) => {
            for (const p of pins) {
                assert.ok(contains(edge, p) && margin(edge, p) >= 44);
                for (const q of pins) if (p !== q) assert.ok(Math.hypot(p.x - q.x, p.y - q.y) >= 88);
            }
            const a = angle * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
            return edge.map(p => ({ x: x + c * p.x - s * p.y, y: y + s * p.x + c * p.y }));
        });
        for (const edge of edges) for (const p of edge) {
            assert.ok(Math.hypot(p.x, p.y) + PLATE_STROKE / 2 <= LAYOUT_RADIUS);
            for (const other of edges) if (other !== edge) {
                assert.ok(!contains(other, p) && margin(other, p) > PLATE_STROKE);
            }
        }
    }
});

test('Creator Box2D 遮挡、碰撞和拆板', {
    skip: !fs.existsSync(engine) && '设置 COCOS_ENGINE_PATH 指向 Creator 2.4.13 的 engine 目录',
}, async t => {
    const lib = require(path.join(engine, 'external/box2d/box2d'));
    global.b2 = Object.fromEntries(Object.entries(lib).map(([key, value]) => [key.replace(/^b2/, ''), value]));
    global.cc = { Graphics: {} };
    require(path.join(engine, 'cocos2d/core/renderer/webgl/assemblers/graphics/earcut'));
    t.after(() => { delete global.b2; delete global.cc; });
    const step = (physics, frames) => {
        for (let i = 0; i < frames; i++) physics.step(1 / 60, () => {});
    };
    const touching = (a, b) => {
        for (let e = a.body.GetContactList(); e; e = e.next) {
            if (e.other === b.body && e.contact.IsTouching()) return true;
        }
        return false;
    };
    await t.test('钉心外露但边角被盖住时禁取，前景移走后才可取', () => {
        const p = new NightPhysics(makePlates(1));
        const [star, pillow] = p.bodies;
        assert.equal(p.world.GetBodyCount(), 40);
        const center = pillow.pins[2].GetPosition();
        for (let f = star.body.GetFixtureList(); f; f = f.GetNext()) assert.ok(!f.TestPoint(center));
        assert.equal(p.coveringPin(1, 2), 0);
        p.release(0, [1]);
        step(p, 45);
        assert.equal(p.coveringPin(5, 1), 1);
        p.release(0, []);
        step(p, 65);
        assert.equal(p.coveringPin(1, 2), -1);
    });
    await t.test('单钉固定转轴，同层摆动相撞，脱落后被下方同层板托住', () => {
        const p = new NightPhysics(makePlates(1));
        const [, pillow, right, , support] = p.bodies;
        p.release(1, [0, 1]);
        assert.equal(p.world.GetBodyCount(), 39);
        assert.equal(pillow.pins[2], null);
        p.release(1, [1]);
        const anchor = pillow.pins[1].GetPosition().Clone();
        step(p, 45);
        assert.deepEqual(pillow.pins[1].GetPosition(), anchor);
        assert.ok(touching(pillow, right));
        p.release(1, []);
        step(p, 75);
        assert.ok(touching(pillow, support));
        assert.equal(p.coveringPin(8, 1), 1);
        p.release(4, []);
        step(p, 110);
        assert.equal(p.bodies[1], null);
        assert.equal(p.bodies[4], null);
        assert.equal(p.coveringPin(8, 1), -1);
    });
    await t.test('转盘任意朝向都保留遮挡，空板向屏幕下方落并回收', () => {
        for (const angle of [45, 90, 180, -90, -126]) {
            const p = new NightPhysics(makePlates(1));
            p.setDiscAngle(angle);
            assert.equal(p.coveringPin(1, 2), 0);
            p.release(0, []);
            step(p, 18);
            const pos = p.bodies[0].body.GetPosition();
            const a = angle * Math.PI / 180;
            assert.ok(Math.abs(pos.x * Math.cos(a) - pos.y * Math.sin(a)) < .01);
            assert.ok(pos.x * Math.sin(a) + pos.y * Math.cos(a) < -1);
            step(p, 50);
            assert.equal(p.bodies[0], null);
            assert.equal(p.coveringPin(1, 2), -1);
        }
    });
    await t.test('最大尺寸的 50 种板形分别绕三个支点转盘，支点不漂移且允许越过装饰圆周', () => {
        const scale = 350 / (LAYOUT_RADIUS + PLATE_STROKE / 2);
        let furthest = 0;
        const slots = Array.from({ length: 10 }, (_, i) => i);
        for (let style = 0; style < SHEETS.length; style++) {
            for (const plate of layerPlates({ style, depth: 0, size: 1.07, slots })) {
                for (let pivot = 0; pivot < 3; pivot++) {
                    const world = new NightPhysics([plate]);
                    world.release(0, [pivot]);
                    assert.equal(world.bodies[0].joint.IsLimitEnabled(), false);
                    const anchor = world.bodies[0].pins[pivot].GetPosition().Clone();
                    let radius = 0;
                    for (let frame = 0; frame < 240; frame++) {
                        world.setDiscAngle(frame < 120 ? frame * 3 : (240 - frame) * 3);
                        world.step(1 / 60, (_, x, y, angle) => {
                            const a = angle * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
                            for (const v of plate.edge) {
                                const dx = x + c * v.x - s * v.y, dy = y + s * v.x + c * v.y;
                                radius = Math.max(radius, dx * dx + dy * dy);
                            }
                        });
                    }
                    assert.deepEqual(world.bodies[0].pins[pivot].GetPosition(), anchor);
                    const outer = (Math.sqrt(radius) + PLATE_STROKE / 2) * scale;
                    furthest = Math.max(furthest, outer);
                }
            }
        }
        assert.ok(furthest > 360, '应能摆出装饰圆周');
    });
    await t.test('融化带转轴的大纸片和完整的小纸片，立即释放原有碰撞体和支点', () => {
        for (let style = 0; style < SHEETS.length; style++) {
            const plates = layerPlates({ style, depth: 2, size: 1, slots: [22, 10], turn: 18 });
            const p = new NightPhysics(plates);
            assert.equal(p.world.GetBodyCount(), 11);
            p.release(0, [0]);
            p.dissolve(0);
            assert.equal(p.bodies[0], null);
            assert.equal(p.world.GetBodyCount(), 4);
            p.dissolve(1);
            assert.equal(p.world.GetBodyCount(), 0);
        }
    });
    await t.test('五组共 150 颗方钉可按序取完，不遗留刚体', () => {
        SHEETS.forEach((_, group) => {
            const plates = makePlates(group + 1);
            const p = new NightPhysics(plates);
            plates.forEach(({ name, pins }, i) => {
                pins.forEach((_, j) => {
                    assert.equal(p.coveringPin(i, j), -1, name + ' ' + j);
                    p.release(i, [0, 1, 2].slice(j + 1));
                    step(p, j === 2 ? 65 : 10);
                });
            });
            assert.equal(p.world.GetBodyCount(), 0);
        });
    });
});

// 原型配色仅作为固定的回归样本，客户端不再内置关卡。
function NightPuzzle(level) {
    const order = PIN_ORDER.map((_, i) => (i + (level - 1) * 3) % PIN_ORDER.length);
    return new Puzzle(level, order, PIN_ORDER.map(row => row.map(i => order[i])), 30);
}

function settle(puzzle) {
    while (puzzle.readyBoxes().length) puzzle.advance();
    const counts = puzzle.collected.slice();
    for (const color of [...puzzle.holes, ...puzzle.pins.flat()]) {
        if (color !== EMPTY) counts[color]++;
    }
    assert.deepEqual(counts, Array(10).fill(3).concat(0, 0));
    assert.ok(puzzle.holes.every(c => c === EMPTY || !puzzle.boxes.includes(c)));
    const open = puzzle.boxes.filter(c => c >= 0);
    assert.equal(new Set(open).size, open.length);
}

test('50 种纸片的三个钉心在轮廓内，方钉与边缘、相邻钉心保留间距', () => {
    assert.equal(new Set(SHEETS.flat().map(s => s.name)).size, 50);
    assert.equal(new Set(SHEETS.flat().map(s => JSON.stringify(s.edge))).size, 50);
    SHEETS.forEach((_, i) => {
        const plates = makePlates(i + 1);
        assert.equal(plates.length, 10);
        for (const { name, pins, edge } of plates) {
            assert.equal(pins.length, 3);
            pins.forEach((p, j) => {
                assert.ok(contains(edge, p) && margin(edge, p) >= 35, name);
                const q = pins[(j + 1) % 3];
                assert.ok(Math.hypot(p.x - q.x, p.y - q.y) >= 80, name);
            });
        }
    });
});

test('原型配色回归夹具可用两个盒子依次拆完', () => {
    for (let level = 1; level <= 10; level++) {
        const puzzle = new NightPuzzle(level);
        assert.equal(new Set(puzzle.pins.flat()).size, 10);
        puzzle.pins.forEach((pins, i) => {
            pins.forEach((_, j) => {
                assert.equal(puzzle.pick(i, j).length, 1);
                assert.deepEqual(puzzle.pick(i, j), []);
                settle(puzzle);
                assert.ok(!puzzle.full);
            });
        });
        assert.deepEqual(puzzle.boxes, [EMPTY, EMPTY, LOCKED, LOCKED]);
        assert.ok(puzzle.won && puzzle.count === 30);
    }
});

test('第三第四盒可分别开启，临时孔的同色钉按孔序转移，三格满后自动换色', () => {
    const p = new NightPuzzle(1);
    p.pick(1, 1);
    p.pick(2, 2);
    p.pick(2, 1);
    p.pick(3, 2);
    assert.deepEqual(p.holes, [2, 3, 2, 2, EMPTY]);
    assert.deepEqual(p.reward(3).map(m => [m.from.hole, m.to.box, m.to.cell]), [[0, 3, 0], [2, 3, 1], [3, 3, 2]]);
    assert.equal(p.canUse(3), false);
    assert.deepEqual(p.readyBoxes(), [3]);
    assert.deepEqual(p.advance(), [{ color: 3, from: { hole: 1 }, to: { box: 3, cell: 0 } }]);
    p.reward(2);
    assert.deepEqual(p.boxes, [0, 1, 4, 3]);
    settle(p);
});

test('填满五、六或七格后仅复活能清空缓存，保留原盘、订单和格数', () => {
    for (const capacity of [5, 6, 7]) {
        const p = new NightPuzzle(1);
        while (p.holes.length < capacity) p.reward('hole');
        const picks = [[1, 1], [2, 2], [3, 0], [4, 1], [5, 0], [8, 0], [8, 1]];
        for (const [i, j] of picks.slice(0, capacity - 1)) p.pick(i, j);
        assert.equal(p.lastHole, true);
        assert.equal(p.canUse('revive'), false);
        assert.deepEqual(p.reward('revive'), []);
        assert.equal(p.canUse('clear'), true);
        assert.equal(p.canUse('hole'), capacity < 7);
        p.pick(...picks[capacity - 1]);
        assert.equal(p.full, true);
        assert.equal(p.lastHole, false);
        assert.equal(p.won, false);
        for (const reward of [2, 3, 'hole', 'clear', 'melt']) {
            assert.equal(p.canUse(reward), false);
            assert.deepEqual(p.reward(reward), []);
        }
        assert.deepEqual(p.pick(0, 0), []);
        assert.deepEqual(p.melt(1), []);
        assert.equal(p.count, 0);
        assert.equal(p.holes.length, capacity);
        assert.equal(p.full, true);
        const { pins, boxes, holes } = structuredClone(p);
        assert.equal(p.canUse('revive'), true);
        const moves = p.reward('revive');
        assert.deepEqual(moves.map(m => m.color), holes);
        assert.ok(moves.every((m, index) => m.from.hole === index && m.to.basket));
        assert.deepEqual(p.holes, Array(capacity).fill(EMPTY));
        assert.equal(p.count, capacity);
        assert.deepEqual(p.pins, pins);
        assert.deepEqual(p.boxes, boxes);
        assert.equal(p.canUse('revive'), false);
        assert.deepEqual(p.reward('revive'), []);
        assert.equal(p.pick(0, 0).length, 1);
    }
});

test('填满前最多加两孔，清孔可重复且记入各颜色', () => {
    const p = new NightPuzzle(1);
    assert.equal(p.canUse('clear'), false);
    for (const [i, j] of [[1, 1], [2, 2], [3, 0], [4, 1]]) p.pick(i, j);
    p.reward('hole');
    assert.equal(p.lastHole, false);
    p.pick(5, 0);
    p.reward('hole');
    p.pick(8, 0);
    assert.equal(p.lastHole, true);
    assert.equal(p.canUse('hole'), false);
    p.reward('hole');
    assert.equal(p.holes.length, 7);
    assert.equal(p.reward('clear').length, 6);
    assert.equal(p.count, 6);
    assert.ok(p.holes.every(c => c === EMPTY));
    p.pick(8, 1);
    p.pick(9, 2);
    assert.equal(p.reward('clear').length, 2);
    assert.equal(p.count, 8);
    assert.equal(new NightPuzzle(1).holes.length, 5);
    settle(p);
});

test('融面板只移走选中纸片剩余的钉，选空不消耗，后续盒子跳过已集齐的颜色', () => {
    const p = new NightPuzzle(1);
    p.pick(9, 0);
    p.reward('melt');
    assert.equal(p.selecting, true);
    assert.deepEqual(p.pick(0, 0), []);
    assert.equal(p.canUse('hole'), false);
    assert.deepEqual(p.melt(99), []);
    assert.equal(p.selecting, true);
    assert.equal(p.melt(9).length, 2);
    assert.equal(p.selecting, false);
    assert.equal(p.holes[0], 8);
    assert.equal(p.collected[9], 2);
    p.pins.slice(0, 9).forEach((_, i) => {
        p.reward('melt');
        assert.equal(p.melt(i).length, 3);
        settle(p);
    });
    assert.ok(p.won);
    assert.ok(!p.canUse('melt'));
    assert.ok(!p.canUse(2));
});
