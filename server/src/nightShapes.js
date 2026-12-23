// Generated from assets/bundles/home/NightShapes.ts; run npm run sync:engine.
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.layerPlates = exports.slotPins = exports.MEDIUM = exports.LARGE = exports.TAG = exports.PETAL = exports.makePlates = exports.margin = exports.contains = exports.SHEETS = exports.PLATE_STROKE = exports.PIN_SIZE = void 0;
exports.PIN_SIZE = 62;
exports.PLATE_STROKE = 11;
function paper(name, ...xy) {
    const edge = [];
    for (let i = 0; i < xy.length; i += 2)
        edge.push({ x: xy[i], y: xy[i + 1] });
    return { name, edge };
}
function radial(name, count, inner = 1, phase = 0) {
    const n = inner === 1 ? count : count * 2;
    const edge = Array.from({ length: n }, (_, i) => {
        const a = i * Math.PI * 2 / n + phase;
        const r = i % 2 === 0 ? 100 : inner * 100;
        return { x: r * Math.sin(a), y: r * Math.cos(a) };
    });
    return { name, edge };
}
function blossom(name, petals, depth) {
    const edge = Array.from({ length: petals * 8 }, (_, i) => {
        const a = i * Math.PI * 2 / (petals * 8);
        const r = 100 - depth * (1 - Math.cos(a * petals));
        return { x: r * Math.sin(a), y: r * Math.cos(a) };
    });
    return { name, edge };
}
// 五组美术模板。实际使用的形状、大小、深度和颜色由服务端逐层指定。
exports.SHEETS = [
    [
        radial('许愿星', 5, .64),
        paper('软枕', -100, 100, 0, 82, 100, 100, 82, 0, 100, -100, 0, -82, -100, -100, -82, 0),
        paper('小屋', 0, 100, 100, 30, 84, 23, 84, -90, -84, -90, -84, 23, -100, 30),
        blossom('四叶草', 4, 13),
        paper('信封', -100, 72, -36, 72, 0, 98, 36, 72, 100, 72, 100, -88, -100, -88),
        radial('晴月', 40),
        radial('六角窗', 6, 1, Math.PI / 6),
        paper('纸船', -100, 15, -45, 15, 0, 100, 45, 15, 100, 15, 55, -85, -55, -85),
        blossom('云朵', 3, 10),
        radial('八芒星', 8, .78),
    ],
    [
        paper('桃心', 0, 58, 35, 96, 79, 91, 100, 48, 93, 0, 0, -100, -93, 0, -100, 48, -79, 91, -35, 96),
        radial('钻石', 4),
        paper('蝴蝶结', -100, 95, 0, 55, 100, 95, 100, -95, 0, -55, -100, -95),
        paper('花盆', -100, 94, 100, 94, 100, 54, 82, 54, 60, -94, -60, -94, -82, 54, -100, 54),
        paper('梯形', -62, 90, 62, 90, 100, -90, -100, -90),
        radial('五边形', 5),
        paper('鱼尾旗', -100, 80, 100, 80, 60, 0, 100, -80, -100, -80),
        paper('猫耳', -100, 100, -42, 54, 42, 54, 100, 100, 90, -45, 48, -92, -48, -92, -90, -45),
        paper('闪电', -20, 99, 94, 99, 60, 26, 100, 26, 0, -100, -84, -100, -58, -25, -100, -25),
        blossom('梅花', 5, 11),
    ],
    [
        blossom('向日葵', 12, 8),
        paper('衬衣', -96, 62, -36, 100, 0, 72, 36, 100, 96, 62, 96, 2, 68, 2, 68, -94, -68, -94, -68, 2, -96, 2),
        paper('礼物', -100, 64, -46, 64, -56, 99, 0, 72, 56, 99, 46, 64, 100, 64, 100, 18, 88, 18, 88, -94, -88, -94, -88, 18, -100, 18),
        paper('水滴', 0, 100, 78, 12, 89, -37, 58, -86, 0, -100, -58, -86, -89, -37, -78, 12),
        paper('纸杯', -100, 95, 100, 95, 60, -95, -60, -95),
        paper('邮票', -100, 92, 100, 92, 100, 24, 79, 0, 100, -24, 100, -92, -100, -92, -100, -24, -79, 0, -100, 24),
        radial('七角星', 7, .69),
        paper('树叶', -100, -20, -60, 54, 0, 87, 100, 97, 94, 0, 40, -74, -32, -94, -100, -94),
        paper('皇冠', -100, 82, -50, 40, 0, 100, 50, 40, 100, 82, 75, -90, -75, -90),
        paper('方巾', -90, 90, 90, 90, 90, -90, -90, -90),
    ],
    [
        radial('六芒星', 6, .6),
        paper('山峰', -100, -86, 0, 100, 100, -86),
        paper('铃铛', -100, -64, -75, -15, -70, 48, -46, 77, 0, 100, 46, 77, 70, 48, 75, -15, 100, -64, 28, -64, 0, -100, -28, -64),
        paper('书签', -80, 100, 80, 100, 80, -100, 0, -62, -80, -100),
        paper('盾牌', -98, 64, 0, 100, 98, 64, 80, -36, 0, -100, -80, -36),
        radial('八角窗', 8, 1, Math.PI / 8),
        paper('拼图', -90, 78, -25, 78, -30, 100, 30, 100, 25, 78, 90, 78, 90, 24, 65, 24, 65, -24, 90, -24, 90, -90, -90, -90),
        blossom('绣球', 8, 9),
        paper('平行四边形', -60, 88, 100, 88, 60, -88, -100, -88),
        paper('十字', -50, 100, 50, 100, 50, 50, 100, 50, 100, -50, 50, -50, 50, -100, -50, -100, -50, -50, -100, -50, -100, 50, -50, 50),
    ],
    [
        paper('小熊', -95, 90, -52, 100, -30, 74, 30, 74, 52, 100, 95, 90, 100, 46, 82, 25, 94, -24, 60, -82, 0, -98, -60, -82, -94, -24, -82, 25, -100, 46),
        paper('小鱼', -100, 0, -48, 75, 20, 80, 64, 35, 100, 66, 100, -66, 64, -35, 20, -80, -48, -75),
        paper('蘑菇', -100, 0, -76, 63, 0, 100, 76, 63, 100, 0, 57, 0, 69, -94, -69, -94, -57, 0),
        paper('对话泡', -95, 92, 95, 92, 95, -64, 32, -64, -24, -100, -24, -64, -95, -64),
        paper('小树', 0, 100, 80, 28, 58, 28, 100, -50, 38, -50, 38, -100, -38, -100, -38, -50, -100, -50, -58, 28, -80, 28),
        radial('四芒星', 4, .53),
        paper('风筝', 0, 100, 100, 26, 0, -100, -100, 26),
        paper('宝石', -100, 35, -60, 90, 60, 90, 100, 35, 0, -100),
        paper('茶壶', -100, 64, -52, 40, -46, 85, 46, 85, 54, 53, 92, 40, 100, -12, 68, -58, 40, -88, -50, -88, -80, -28),
        blossom('水仙', 6, 13),
    ],
];
function contains(edge, p) {
    let inside = false;
    for (let i = 0, j = edge.length - 1; i < edge.length; j = i++) {
        const a = edge[i], b = edge[j];
        if ((a.y > p.y) !== (b.y > p.y) && p.x < a.x + (b.x - a.x) * (p.y - a.y) / (b.y - a.y))
            inside = !inside;
    }
    return inside;
}
exports.contains = contains;
function distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
}
// 短边相邻圆角共用端点。剔除重合点，避免 Graphics 在零长度边挤出尖刺。
function roundCorners(edge) {
    const result = [];
    edge.forEach((p, i) => {
        const cut = (q) => {
            const t = Math.min(.5, 18 / distance(q, p));
            return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
        };
        const a = cut(edge[(i + edge.length - 1) % edge.length]);
        const b = cut(edge[(i + 1) % edge.length]);
        const steps = edge.length > 20 ? 2 : 6;
        for (let j = 0; j <= steps; j++) {
            const t = j / steps, s = 1 - t;
            const pt = { x: s * s * a.x + 2 * s * t * p.x + t * t * b.x,
                y: s * s * a.y + 2 * s * t * p.y + t * t * b.y };
            if (!result.length || distance(result[result.length - 1], pt) > .1)
                result.push(pt);
        }
    });
    if (distance(result[0], result[result.length - 1]) < .1)
        result.pop();
    return result;
}
function margin(edge, p) {
    let min = Infinity;
    edge.forEach((a, i) => {
        const b = edge[(i + 1) % edge.length], dx = b.x - a.x, dy = b.y - a.y;
        const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
        min = Math.min(min, Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy));
    });
    return min;
}
exports.margin = margin;
// 在轮廓内选三个分散的支点，优先使用三角形布局。异形纸片也为方钉留出边距。
function placePins(edge, size) {
    const candidates = [];
    for (let y = -110; y <= 110; y += 10) {
        for (let x = -110; x <= 110; x += 10) {
            const p = { x, y };
            if (contains(edge, p) && margin(edge, p) >= 35)
                candidates.push(p);
        }
    }
    const pins = [];
    for (const target of [{ x: 0, y: size * .53 }, { x: -size * .51, y: -size * .39 }, { x: size * .51, y: -size * .39 }]) {
        const score = (p) => distance(p, target) + pins.reduce((s, q) => s + 5 * Math.max(0, 86 - distance(p, q)), 0);
        pins.push(candidates.reduce((best, point) => score(best) <= score(point) ? best : point));
    }
    return pins;
}
// 层号越小越靠前。每一行依次是层号、中心、半宽、半高和旋转角。
const layout = [
    [0, 0, 0, 184, 177, 0],
    [1, -148, 145, 123, 119, 9], [1, 148, 145, 132, 127, -8],
    [1, 148, -145, 134, 130, -9], [1, -148, -145, 123, 122, 7],
    [2, 0, 201, 157, 122, 0], [2, 205, 0, 150, 118, -90],
    [2, 0, -201, 160, 126, 0], [2, -205, 0, 150, 118, 90],
    [3, 0, 0, 165, 165, 0],
];
function makePlates(level) {
    const group = (level - 1) % exports.SHEETS.length;
    return exports.SHEETS[group].map(({ name, edge }, i) => {
        let [depth, x, y, w, h, angle] = layout[i];
        // 第二至第四组的旗子、拼图等较宽，给四边同层板的相邻尖角留出碰撞间距。
        if (depth === 2 && group >= 1 && group <= 3) {
            x = Math.sign(x) * 221;
            y = Math.sign(y) * 221;
            w = 126;
            h = 108;
        }
        const points = roundCorners(edge.map(p => ({ x: p.x * w / 100, y: p.y * h / 100 })));
        return { depth, x, y, angle, name, edge: points, pins: placePins(points, Math.min(w, h)) };
    });
}
exports.makePlates = makePlates;
// 多片层保留旧槽位 0～9。新槽位只描述几何，灰色预览和实际纸片共用同一套模板。
exports.PETAL = 10, exports.TAG = 16, exports.LARGE = 22, exports.MEDIUM = 23;
function slotPins(slot) {
    if (slot === exports.LARGE)
        return 6;
    if (slot === exports.MEDIUM)
        return 4;
    return slot >= exports.TAG ? 2 : 3;
}
exports.slotPins = slotPins;
const petals = [
    paper('糖纸', -112, 86, -48, 78, 0, 107, 54, 79, 112, 88, 99, 4, 110, -93, 0, -84, -110, -93, -101, 1),
    paper('小屋卡', -112, 28, 0, 111, 112, 28, 103, 15, 99, -93, -99, -93, -103, 15),
    paper('手提袋', -98, 77, -57, 77, -45, 100, 45, 100, 57, 77, 98, 77, 107, -92, -107, -92),
    paper('小猫卡', -105, 92, -54, 74, 0, 98, 54, 74, 105, 92, 98, -64, 73, -94, 0, -80, -73, -94, -98, -64),
    paper('布丁', -111, -87, -92, 47, -55, 89, 55, 89, 92, 47, 111, -87, 0, -98),
];
const tags = [
    paper('便签', -106, 57, -20, 53, 103, 66, 98, -63, -106, -53),
    paper('丝带', -121, 62, 0, 50, 121, 62, 98, 0, 121, -62, 0, -50, -121, -62, -98, 0),
    paper('行李牌', -113, 0, -82, 62, 98, 57, 98, -57, -82, -62),
    paper('蝴蝶结卡', -108, 80, 0, 45, 108, 80, 96, 0, 108, -80, 0, -45, -108, -80, -96, 0),
    paper('小船', -120, 50, 0, 67, 120, 50, 79, -64, -79, -64),
];
const centers = [
    blossom('风车花', 6, 7),
    paper('大蝴蝶结', -110, 91, 0, 70, 110, 91, 96, 0, 110, -91, 0, -70, -110, -91, -96, 0),
    blossom('绣球花', 10, 6),
    paper('旅行箱', -107, 74, -42, 74, -35, 94, 35, 94, 42, 74, 107, 74, 107, -78, -107, -78),
    radial('星芒窗', 8, .86),
];
const cells = new Map();
function cutout(slot, style) {
    const type = slotPins(slot), key = type * 10 + style;
    if (cells.has(key))
        return cells.get(key);
    const shape = (type === 2 ? tags : type === 3 ? petals : centers)[style];
    const radius = type === 6 ? 155 : type === 4 ? 136 : 100;
    const edge = roundCorners(shape.edge.map(p => ({ x: p.x * radius / 100, y: p.y * radius / 100 })));
    const pins = type === 2 ? [{ x: -48, y: 0 }, { x: 48, y: 0 }]
        : type === 3 ? [{ x: 0, y: 43 }, { x: -51, y: -37 }, { x: 51, y: -37 }]
            : type === 6 && style % 2 ? Array.from({ length: 6 }, (_, j) => ({ x: (j % 3 - 1) * 94, y: j < 3 ? 52 : -52 }))
                : Array.from({ length: type }, (_, j) => {
                    const theta = j * 2 * Math.PI / type + (type === 4 ? Math.PI / 4 : 0);
                    const r = type === 6 ? 89 : 71;
                    return { x: r * Math.sin(theta), y: r * Math.cos(theta) };
                });
    const result = { name: shape.name, edge, pins };
    cells.set(key, result);
    return result;
}
function spreadPlate(slot, layer) {
    const index = (slot - exports.PETAL) % 6;
    const style = (layer.style + index) % petals.length;
    const piece = cutout(slot, style);
    const center = slot === exports.LARGE || slot === exports.MEDIUM;
    const sector = center ? (layer.slots[1] - exports.PETAL) % 6 : index;
    const angle = (layer.turn || 0) + sector * 60;
    const a = angle * Math.PI / 180;
    // 同层中央纸片向伴片反方向错开；跨层交替收进外圈，避免每张卡都落在同一条圆周上。
    const companion = layer.slots.some(s => s === exports.LARGE || s === exports.MEDIUM);
    const r = center ? -18 : companion ? 266 : slot >= exports.TAG ? 250 : [234, 262, 246, 266, 224][style];
    const offset = center ? (style - 2) * 12 : 0;
    const tilt = center || companion ? 0 : [7, -5, 3, -8, 5][style];
    return Object.assign(Object.assign({}, piece), { depth: layer.depth, x: r * Math.sin(a) + offset * Math.cos(a), y: r * Math.cos(a) - offset * Math.sin(a), angle: -angle + tilt });
}
const templates = [];
function layerPlates(layer) {
    if (layer.slots[0] >= exports.PETAL)
        return layer.slots.map(slot => spreadPlate(slot, layer));
    const group = templates[layer.style] || (templates[layer.style] = makePlates(layer.style + 1));
    const resize = (p) => ({ x: p.x * layer.size, y: p.y * layer.size });
    return layer.slots.map(slot => {
        const p = group[slot];
        return Object.assign(Object.assign({}, p), { edge: p.edge.map(resize), pins: p.pins.map(resize), depth: layer.depth });
    });
}
exports.layerPlates = layerPlates;
