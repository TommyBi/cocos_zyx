const test = require('node:test');
const assert = require('node:assert/strict');
const { lockAnchor, lockWidth, lockHeight, visibleLocks } = require('../../assets/bundles/home/FootprintsMarkerLayout');
const { prepareCities } = require('../../server/src/footprints-cities');

function offer(id, x, y) {
    return { id, spot: { x, y } };
}

test('重叠锁等待先行装饰及其开锁动画，独立触区随时可点', () => {
    const first = offer('first', 10, 30), next = offer('next', 10, 30), separate = offer('separate', 220, 30);
    assert.deepEqual(visibleLocks([first, next, separate], []), [first, separate]);
    assert.deepEqual(visibleLocks([next, separate], [first.spot]), [separate]);
    assert.deepEqual(visibleLocks([next, separate], []), [next, separate]);
    const third = offer('third', 10, 30);
    assert.deepEqual(visibleLocks([first, next, third], []), [first]);
    assert.deepEqual(visibleLocks([next, third], []), [next]);
    assert.deepEqual(visibleLocks([third], []), [third]);
    const a = offer('a', 0, 0), b = offer('b', 80, 0), c = offer('c', 160, 0);
    assert.deepEqual(visibleLocks([a, b, c], []), [a]);
    assert.deepEqual(visibleLocks([b, c], []), [b]);
    c.spot.y = lockHeight;
    assert.deepEqual(visibleLocks([a, b, c], []), [a, c]);
});

test('保持原锚点，仅在安全边界或浮动控件处约束坐标', () => {
    const bounds = { left: -180, right: 180, bottom: -250, top: 250 };
    assert.deepEqual(lockAnchor({ x: 20, y: 30 }, bounds, []), { x: 20, y: 30 });
    assert.deepEqual(lockAnchor({ x: 999, y: -999 }, bounds, []), { x: 180, y: -250 });
    const control = { x: -180, y: 250, halfWidth: 97, halfHeight: 86 };
    assert.deepEqual(lockAnchor({ x: -180, y: 250 }, bounds, [control]), { x: -180, y: 164 });
});

test('三城任意三件候选在不同视口均有可点首锁，可见按钮完整且互不重叠', () => {
    const cities = prepareCities().published;
    // CSS window and largest available pane. Insets also exercise a notched handset.
    const views = [
        [320, 568, 320, 568], [390, 844, 390, 844, 57, 34], [280, 653, 280, 653],
        [720, 720, 720, 720], [800, 600, 800, 600], [840, 720, 421, 720], [720, 840, 720, 410],
    ];
    for (const city of cities.values()) {
        for (const [w, h, paneW, paneH, top = 0, bottom = 0] of views) {
            const scale = Math.max(750 / w, 1334 / h);
            const width = paneW * scale, height = paneH * scale;
            const bounds = { left: -width / 2 + 70, right: width / 2 - 70,
                bottom: -height / 2 + Math.max(12, bottom * scale) + 93,
                top: height / 2 - Math.max(16, top * scale + 7) - 155 };
            const art = city.art.canvas, fit = 1.012 * Math.min(width / art.width, height / art.height);
            const offers = city.unlocks.map(({ id, marker }) => ({ id, spot: lockAnchor({
                x: (marker.x - art.width / 2) * fit, y: (art.height / 2 - marker.y) * fit,
            }, bounds, []) }));
            for (const { spot } of offers) {
                assert.ok(Math.abs(spot.x) + lockWidth / 2 <= width / 2);
                assert.ok(Math.abs(spot.y) + lockHeight / 2 <= height / 2);
            }
            for (let i = 0; i < offers.length; i++) {
                for (let j = i + 1; j < offers.length; j++) {
                    for (let k = j + 1; k < offers.length; k++) {
                        const shown = visibleLocks([offers[i], offers[j], offers[k]], []);
                        assert.equal(shown[0], offers[i]);
                        for (let n = 1; n < shown.length; n++) {
                            for (const { spot } of shown.slice(0, n)) {
                                assert.ok(Math.abs(spot.x - shown[n].spot.x) >= lockWidth
                                    || Math.abs(spot.y - shown[n].spot.y) >= lockHeight);
                            }
                        }
                    }
                }
            }
        }
    }
});
