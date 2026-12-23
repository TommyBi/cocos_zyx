'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PNG } = require('pngjs');
const { createHash } = require('node:crypto');
const { canvas, windowCrop, elements, people } = require('./placements.json');
const { width, height } = canvas;
const directory = path.join(__dirname, 'layers');
const review = path.join(__dirname, 'review');
for (const folder of [directory, review]) fs.mkdirSync(folder, { recursive: true });
const rgba = (width, height) => new PNG({ width, height });
const read = file => PNG.sync.read(fs.readFileSync(file));
const write = (folder, name, png) => fs.writeFileSync(path.join(folder, name), PNG.sync.write(png));
const source = name => read(path.join(__dirname, 'source', name));

function inkBounds(image, left = 0, right = image.width) {
    let x = right, y = image.height, r = left, b = 0, transparent = 0;
    for (let row = 0; row < image.height; row++) for (let col = left; col < right; col++) {
        const alpha = image.data[(row * image.width + col) * 4 + 3];
        if (!alpha) transparent++;
        if (alpha <= 12) continue;
        x = Math.min(x, col);
        y = Math.min(y, row);
        r = Math.max(r, col + 1);
        b = Math.max(b, row + 1);
    }
    assert.ok(x < r && y < b && transparent > 0, 'Every object must contain drawn pixels and real alpha');
    return [x, y, r - x, b - y];
}

function separated(image, count) {
    const active = Array(image.width).fill(0);
    for (let y = 0; y < image.height; y++) for (let x = 0; x < image.width; x++) {
        if (image.data[(y * image.width + x) * 4 + 3] > 30) active[x]++;
    }
    const gaps = [];
    let start = -1;
    for (let x = 0; x <= image.width; x++) {
        if (x < image.width && !active[x]) {
            if (start < 0) start = x;
        } else if (start >= 0) {
            if (start && x < image.width) gaps.push({ cut: Math.floor((start + x) / 2), width: x - start });
            start = -1;
        }
    }
    gaps.sort((a, b) => b.width - a.width);
    assert.ok(gaps.length >= count - 1, 'Objects must be separated by a clean transparent gutter');
    const cuts = [0, ...gaps.slice(0, count - 1).map(gap => gap.cut).sort((a, b) => a - b), image.width];
    return cuts.slice(0, -1).map((left, i) => inkBounds(image, left, cuts[i + 1]));
}

// Average in premultiplied alpha so transparent margins cannot tint a hand or chair edge.
function resize(image, [x, y, w, h], outWidth, outHeight, flip = false) {
    const out = rgba(outWidth, outHeight);
    for (let row = 0; row < outHeight; row++) for (let col = 0; col < outWidth; col++) {
        const left = x + col * w / outWidth, right = x + (col + 1) * w / outWidth;
        const top = y + row * h / outHeight, bottom = y + (row + 1) * h / outHeight;
        let r = 0, g = 0, b = 0, alpha = 0, coverage = 0;
        for (let sy = Math.floor(top); sy < Math.ceil(bottom); sy++) {
            for (let sx = Math.floor(left); sx < Math.ceil(right); sx++) {
                const weight = (Math.min(sy + 1, bottom) - Math.max(sy, top)) *
                    (Math.min(sx + 1, right) - Math.max(sx, left));
                const at = (sy * image.width + sx) * 4;
                const a = weight * image.data[at + 3];
                r += a * image.data[at];
                g += a * image.data[at + 1];
                b += a * image.data[at + 2];
                alpha += a;
                coverage += weight;
            }
        }
        if (!alpha) continue;
        const at = (row * outWidth + (flip ? outWidth - col - 1 : col)) * 4;
        out.data[at] = Math.round(r / alpha);
        out.data[at + 1] = Math.round(g / alpha);
        out.data[at + 2] = Math.round(b / alpha);
        out.data[at + 3] = Math.round(alpha / coverage);
    }
    return out;
}

function layerAt(dest, tile, x, y) {
    const minX = Math.max(0, -x), minY = Math.max(0, -y);
    const maxX = Math.min(tile.width, dest.width - x), maxY = Math.min(tile.height, dest.height - y);
    for (let row = minY; row < maxY; row++) for (let col = minX; col < maxX; col++) {
        const at = (row * tile.width + col) * 4;
        const a = tile.data[at + 3];
        if (!a) continue;
        const to = ((row + y) * dest.width + col + x) * 4, b = dest.data[to + 3] * (1 - a / 255);
        for (let c = 0; c < 3; c++) dest.data[to + c] = Math.round((tile.data[at + c] * a + dest.data[to + c] * b) / (a + b));
        dest.data[to + 3] = Math.round(a + b);
    }
}

const bare = source('background.png');
const base = resize(bare, [0, 0, bare.width, bare.height], width, height);
for (let i = 3; i < base.data.length; i += 4) assert.equal(base.data[i], 255, 'Background is opaque');
const mid = Math.floor(height / 2);
const bases = [0, mid].map((y, index) => {
    const h = (index ? height : mid) - y;
    const img = rgba(width, h);
    PNG.bitblt(base, img, 0, y, width, h, 0, 0);
    const file = 'base-' + (index + 1) + '.png';
    write(directory, file, img);
    return { file, x: 0, y, width, height: h };
});

const unlocks = [];
const personSourceHashes = new Set();
const overlaps = ([x, y, w, h], [a, b, c, d]) => x < a + c && x + w > a && y < b + d && y + h > b;

for (const [paintOrder, { id, label, marker, positioned, parts, split }] of elements.entries()) {
    const artwork = source(id + '.png');
    if (people.includes(id)) {
        const hash = createHash('sha256').update(artwork.data).digest('hex');
        assert.ok(!personSourceHashes.has(hash), id + ' reuses an existing people layer');
        personSourceHashes.add(hash);
        assert.ok(parts.every(part => !part.flip), id + ' includes mirrored people');
        if (parts.length > 1) {
            const sections = parts.map(part => part.section);
            assert.ok(sections.every(Boolean), id + ' places a complete people group more than once');
            for (const [i, section] of sections.entries()) {
                assert.ok(sections.slice(i + 1).every(peer => !overlaps(section, peer)), id + ' repeats source people');
            }
        }
    }
    if (positioned) inkBounds(artwork);
    const areas = split ? separated(artwork, parts.length) : null;
    const box = positioned ? null : inkBounds(artwork);
    const staged = parts.map(({ at, section, flip }, i) => {
        const [x, y, w, h] = at;
        const tile = positioned ? artwork : resize(artwork, section || areas?.[i] || box, w, h, flip);
        return { x, y, tile };
    });
    // Two transparent pixels keep GPU sampling inside the sprite except at the actual picture boundary.
    const x = Math.max(0, Math.min(...staged.map(part => part.x)) - 2);
    const y = Math.max(0, Math.min(...staged.map(part => part.y)) - 2);
    const right = Math.min(width, Math.max(...staged.map(part => part.x + part.tile.width)) + 2);
    const bottom = Math.min(height, Math.max(...staged.map(part => part.y + part.tile.height)) + 2);
    const sheet = rgba(right - x, bottom - y);
    staged.forEach(({ tile, x: px, y: py }) => layerAt(sheet, tile, px - x, py - y));
    inkBounds(sheet);
    const file = id + '.png';
    write(directory, file, sheet);
    unlocks.push({ id, label, marker, paintOrder, layer: { file, x, y, width: sheet.width, height: sheet.height } });
}

const manifest = { title: '锦江边的一碗茶', canvas, windowCrop, bases, unlocks };
fs.writeFileSync(path.join(directory, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');

function compose(ids = null) {
    const image = rgba(width, height);
    base.data.copy(image.data);
    for (const { id, layer: { file, x, y } } of unlocks) {
        if (!ids || ids.has(id)) layerAt(image, read(path.join(directory, file)), x, y);
    }
    return image;
}
write(review, 'empty.png', base);
write(review, 'full.png', compose());
const scenes = [
    ['shrine-landing', ['wuhou-plaque', 'wuhou-red-wall', 'shrine-lions', 'shrine-gate-visitors']],
    ['mahjong-clearance', ['heming-teahouse', 'mahjong-table', 'opera-tea-back', 'opera-tea-left', 'opera-tea-right', 'foreground-tea']],
    ['stage-only', ['opera-stage']],
    ['performer-only', ['opera-performer']],
    ['lanterns-only', ['opera-lanterns']],
    ['actor-and-lanterns', ['opera-performer', 'opera-lanterns']],
    ['stage-and-cast', ['opera-stage', 'opera-lanterns', 'opera-performer', 'opera-tea-back']],
];
for (const [file, ids] of scenes) write(review, file + '.png', compose(new Set(ids)));

console.log(JSON.stringify({ independentLayers: unlocks.length, basis: 'new generated RGBA art and independently generated environment', size: canvas }));
