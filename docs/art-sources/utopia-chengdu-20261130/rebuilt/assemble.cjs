'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { PNG } = require('pngjs');
const layout = require('./layout.cjs');

const canvas = { width: 942, height: 1670 };
const source = path.join(__dirname, 'atlases');
const parts = path.join(__dirname, 'pieces');
const output = path.join(__dirname, 'layers');
const derived = path.join(__dirname, 'review');
for (const dir of [parts, output, derived]) fs.mkdirSync(dir, { recursive: true });

const read = file => PNG.sync.read(fs.readFileSync(file));
const save = (file, png) => fs.writeFileSync(file, PNG.sync.write(png));
const newImage = (width, height) => new PNG({ width, height });
const resize = (image, width, height, flip = false, hasAlpha = true) => PNG.sync.read(execFileSync('ffmpeg', [
    '-v', 'error', '-nostdin', '-threads', '1', '-f', 'image2pipe', '-i', 'pipe:0', '-frames:v', '1',
    '-vf', (hasAlpha ? 'format=gbrap16le,premultiply=inplace=1:planes=7,' : '')
        + 'scale=' + width + ':' + height + ':flags=lanczos'
        + (hasAlpha ? ',unpremultiply=inplace=1:planes=7,format=rgba' : ',format=rgba')
        + (flip ? ',hflip' : ''),
    '-threads', '1', '-f', 'image2pipe', '-c:v', 'png', 'pipe:1',
], { input: PNG.sync.write(image), maxBuffer: 24 * 1024 * 1024 }));

function crop(image, x, y, width, height) {
    const result = newImage(width, height);
    PNG.bitblt(image, result, x, y, width, height, 0, 0);
    return result;
}

function alphaBounds(image) {
    let x0 = image.width, y0 = image.height, x1 = -1, y1 = -1;
    for (let y = 0; y < image.height; y++) for (let x = 0; x < image.width; x++) {
        if (!image.data[(y * image.width + x) * 4 + 3]) continue;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x);
        y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    assert.ok(x1 >= x0 && y1 >= y0, 'An authored PNG cannot be empty');
    return { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

// This only cleans the alpha edges on the individually authored transparent sheets.
// None of the pixels in a sprite are taken from the flattened city artwork.
function cleanSource(image, foliage) {
    const { width: w, height: h, data } = image;
    const mask = new Uint8Array(w * h);
    const minimum = foliage ? 115 : 100;
    const full = foliage ? 207 : 234;
    for (let i = 0; i < mask.length; i++) mask[i] = data[i * 4 + 3] >= minimum ? 1 : 0;
    const queue = new Int32Array(mask.length);
    let largest = [];
    for (let i = 0; i < mask.length; i++) {
        if (mask[i] !== 1) continue;
        let size = 1;
        queue[0] = i;
        mask[i] = 2;
        for (let front = 0; front < size; front++) {
            const point = queue[front], x = point % w, y = Math.floor(point / w);
            for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
                const nx = x + dx, ny = y + dy;
                if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
                const next = ny * w + nx;
                if (mask[next] === 1) {
                    mask[next] = 2;
                    queue[size++] = next;
                }
            }
        }
        if (size > largest.length) largest = queue.slice(0, size);
    }
    assert.ok(largest.length > 100, 'An authored PNG is missing its primary silhouette');
    for (const pixel of largest) mask[pixel] = 3;
    for (let i = 0; i < mask.length; i++) {
        const index = i * 4;
        if (mask[i] !== 3) {
            data.fill(0, index, index + 4);
            continue;
        }
        const value = (data[index + 3] - minimum) / (full - minimum);
        data[index + 3] = Math.round(Math.max(0, Math.min(1, value)) * 255);
    }
    const rect = alphaBounds(image);
    return crop(image, rect.x, rect.y, rect.width, rect.height);
}

const sheets = {
    masonry: { cols: 2, rows: 2, names: ['wuhou-gate', 'red-wall', 'jinli-gate', 'stage'] },
    buildings: { cols: 2, rows: 2, names: ['shops-left', 'shops-right', 'cottage', 'tea-house'] },
    landscape: { cols: 2, rows: 2, xs: [0, .567, 1], ys: [0, .523, 1],
        names: ['large-tree', 'bamboo', 'bridge', 'pink-tree'] },
    street: { cols: 3, rows: 3, ys: [0, .337, .667, 1],
        names: ['indigo-man', 'rose-woman', 'backpacker', 'mint-woman', 'navy-walker', 'lavender-woman',
            'coral-walker', 'olive-man', 'denim-woman'] },
    seated: { cols: 3, rows: 3, ys: [0, .339, .667, 1],
        names: ['tea-man', 'tea-woman', 'tea-child', 'tea-elder', 'coral-patron', 'glasses-patron',
            'navy-patron', 'camel-patron', 'cap-patron'] },
    'seated-extra': { cols: 2, rows: 2, names: ['amber-patron', 'linen-patron', 'sugar-seller', 'plum-patron'] },
    furniture: { cols: 3, rows: 3, names: ['chair-right', 'chair-left', 'chair-front', 'tea-square', 'mahjong',
        'tea-round', 'tea-cafe', 'stool', 'steamer'] },
    props: { cols: 3, rows: 3, names: ['panda', 'chunxi-sign', 'garden-sign', 'actor', 'lantern', 'lion',
        'sugar-cart', 'planter', 'lantern-stand'] },
    tea: { cols: 2, rows: 2, ys: [0, .533, 1], names: ['tea-server', 'tea-guest', 'tea-main-table', 'lounge-chair'] },
};

const items = new Map();
for (const [name, sheet] of Object.entries(sheets)) {
    const atlas = read(path.join(source, name + '.png'));
    const xs = sheet.xs || Array.from({ length: sheet.cols + 1 }, (_, i) => i / sheet.cols);
    const ys = sheet.ys || Array.from({ length: sheet.rows + 1 }, (_, i) => i / sheet.rows);
    for (const [index, id] of sheet.names.entries()) {
        const col = index % sheet.cols, row = Math.floor(index / sheet.cols);
        const x = Math.round(atlas.width * xs[col]), y = Math.round(atlas.height * ys[row]);
        const width = Math.round(atlas.width * xs[col + 1]) - x;
        const height = Math.round(atlas.height * ys[row + 1]) - y;
        const png = cleanSource(crop(atlas, x, y, width, height), name === 'landscape' && id !== 'bridge');
        save(path.join(parts, id + '.png'), png);
        items.set(id, png);
    }
}

function composite(target, tile, x, y) {
    const startX = Math.max(0, -x), startY = Math.max(0, -y);
    const endX = Math.min(tile.width, target.width - x);
    const endY = Math.min(tile.height, target.height - y);
    for (let dy = startY; dy < endY; dy++) for (let dx = startX; dx < endX; dx++) {
        const p = (dy * tile.width + dx) * 4;
        const q = ((y + dy) * target.width + x + dx) * 4;
        const a = tile.data[p + 3] / 255;
        if (!a) continue;
        const b = target.data[q + 3] / 255 * (1 - a);
        for (let c = 0; c < 3; c++) target.data[q + c] = Math.round((tile.data[p + c] * a + target.data[q + c] * b) / (a + b));
        target.data[q + 3] = Math.round((a + b) * 255);
    }
}

const resized = new Map();
function place(part) {
    const input = items.get(part.art);
    assert.ok(input, 'Missing art for ' + part.art);
    const w = part.width || Math.round(input.width * part.height / input.height);
    const h = part.height || Math.round(input.height * w / input.width);
    const key = [part.art, w, h, Boolean(part.flip)].join(':');
    if (!resized.has(key)) resized.set(key, resize(input, w, h, part.flip));
    const x = part.center ? Math.round(part.x - w / 2) : part.x;
    const y = part.bottom ? part.y - h : part.y;
    return { x, y, tile: resized.get(key) };
}

function shadow(sprite, x, y, width, depth) {
    const shape = newImage(width, depth);
    for (let dy = 0; dy < depth; dy++) for (let dx = 0; dx < width; dx++) {
        const radius = ((dx + .5 - width / 2) / (width / 2)) ** 2 + ((dy + .5 - depth / 2) / (depth / 2)) ** 2;
        if (radius >= 1) continue;
        const offset = (dy * width + dx) * 4;
        shape.data.set([71, 55, 63, Math.round(52 * (1 - radius) ** 2)], offset);
    }
    composite(sprite, shape, Math.round(x - width / 2), Math.round(y - depth / 2));
}

const base = resize(read(path.join(source, 'base.png')), canvas.width, canvas.height, false, false);
const bases = [0, canvas.height / 2].map((y, i) => {
    const file = 'base-' + (i + 1) + '.png';
    save(path.join(output, file), crop(base, 0, y, canvas.width, canvas.height / 2));
    return { file, x: 0, y, width: canvas.width, height: canvas.height / 2 };
});

const unlocks = layout.groups.map(({ id, label, marker, sprites, shadows = [] }, paintOrder) => {
    const group = newImage(canvas.width, canvas.height);
    for (const contact of shadows) shadow(group, ...contact);
    for (const part of sprites) {
        const { tile, x, y } = place(part);
        composite(group, tile, x, y);
    }
    const bounds = alphaBounds(group);
    const x = Math.max(0, bounds.x - 4), y = Math.max(0, bounds.y - 4);
    const width = Math.min(canvas.width, bounds.x + bounds.width + 4) - x;
    const height = Math.min(canvas.height, bounds.y + bounds.height + 4) - y;
    const file = id + '.png';
    save(path.join(output, file), crop(group, x, y, width, height));
    return { id, label, marker: { x: marker[0], y: marker[1] }, paintOrder, layer: { file, x, y, width, height } };
});
assert.equal(new Set(unlocks.map(item => item.id)).size, unlocks.length);

const manifest = { title: '锦江边的一碗茶', canvas, windowCrop: layout.windowCrop, bases, unlocks };
fs.writeFileSync(path.join(output, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');

function render(ids) {
    const preview = newImage(canvas.width, canvas.height);
    for (const layer of bases) composite(preview, read(path.join(output, layer.file)), layer.x, layer.y);
    for (const { id, layer } of unlocks) if (ids.has(id)) composite(preview, read(path.join(output, layer.file)), layer.x, layer.y);
    return preview;
}
const full = render(new Set(unlocks.map(item => item.id)));
save(path.join(__dirname, 'chengdu-rebuilt-master.png'), full);
assert.deepEqual(read(path.join(__dirname, 'chengdu-rebuilt-master.png')).data, full.data);
save(path.join(derived, 'empty.png'), render(new Set()));
save(path.join(derived, 'partial.png'), render(new Set(layout.partial)));

const proofDir = path.join(derived, 'individual');
fs.mkdirSync(proofDir, { recursive: true });
for (const { id, layer } of unlocks) {
    const scene = render(new Set([id]));
    save(path.join(proofDir, id + '.png'), crop(scene, layer.x, layer.y, layer.width, layer.height));
}
console.log(JSON.stringify({ sourcePieces: items.size, unlocks: unlocks.length, canvas }));
