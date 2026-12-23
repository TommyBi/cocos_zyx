'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { PNG } = require('pngjs');
const layout = require('./layout.cjs');

const input = name => PNG.sync.read(fs.readFileSync(path.join(__dirname, name)));
const approvedFile = path.join(__dirname, 'approved.png');
const approvedHash = 'c65720c65f47046d3243166799af3fbe573b907c066c762505198f490ab493e8';
assert.equal(createHash('sha256').update(fs.readFileSync(approvedFile)).digest('hex'), approvedHash);
const original = input('approved.png');
const { width, height } = original;
const canvas = { width, height };
const output = path.join(__dirname, 'layers');
const review = path.join(__dirname, 'review');
for (const dir of [output, review]) fs.mkdirSync(dir, { recursive: true });
const emptyPNG = (w = width, h = height) => new PNG({ width: w, height: h });
const save = (file, image) => fs.writeFileSync(file, PNG.sync.write(image));

function readPlate(name, rect = [0, 0, width, height]) {
    const image = input('underpaint/' + name + '.png');
    const [x, y, w, h] = rect;
    const positionsX = Array.from({ length: w }, (_, i) => Math.min(image.width - 1, Math.floor((i + .5) * image.width / w)));
    const positionsY = Array.from({ length: h }, (_, i) => Math.min(image.height - 1, Math.floor((i + .5) * image.height / h)));
    return {
        image, x, y, w, h,
        lookup(px, py) {
            if (px < x || px >= x + w || py < y || py >= y + h) return -1;
            return (positionsY[py - y] * image.width + positionsX[px - x]) * 4;
        },
    };
}

const clean = readPlate('clean');
const ground = readPlate('naked');
const plates = {
    park: readPlate('park', [310,1170,631,501]),
    maj: readPlate('maj', [310,1170,631,501]),
    teastage: readPlate('teastage', [310,1170,631,501]),
    market: readPlate('market', [455,535,486,525]),
    plaza: readPlate('plaza', [380,295,561,270]),
    walk: readPlate('walk-raise', [435,677,205,305]),
};

function bounds(polygons, padding = 0) {
    const points = polygons.flat();
    const xs = points.map(([x]) => x);
    const ys = points.map(([, y]) => y);
    return {
        x: Math.max(0, Math.min(...xs) - padding),
        y: Math.max(0, Math.min(...ys) - padding),
        right: Math.min(width, Math.max(...xs) + padding),
        bottom: Math.min(height, Math.max(...ys) + padding),
    };
}

function coverage(x, y, points, radius, padding) {
    let inside = false;
    let distance = Infinity;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [ax, ay] = points[j], [bx, by] = points[i];
        if ((ay > y) !== (by > y) && x < ax + (bx - ax) * (y - ay) / (by - ay)) inside = !inside;
        const dx = bx - ax, dy = by - ay;
        const ratio = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
        distance = Math.min(distance, (x - ax - ratio * dx) ** 2 + (y - ay - ratio * dy) ** 2);
    }
    const t = inside ? (padding ? 1 : Math.min(1, Math.sqrt(distance) / radius))
        : (padding ? Math.max(0, 1 - Math.sqrt(distance) / padding) : 0);
    return Math.round(255 * t * t * (3 - 2 * t));
}

const delta = (a, indexA, b, indexB) =>
    Math.max(Math.abs(a[indexA] - b[indexB]), Math.abs(a[indexA+1] - b[indexB+1]), Math.abs(a[indexA+2] - b[indexB+2]));

// Register each hidden-paint crop on the retained outfit, face or furniture.
// Offset estimation is confined to features that are present in both images.
function register(plate, [x, y, w, h]) {
    const read = plate.lookup.bind(plate);
    let best = { dx: 0, dy: 0, cost: Infinity };
    for (let dy = -14; dy <= 14; dy++) for (let dx = -14; dx <= 14; dx++) {
        let cost = 0;
        for (let row = y; row < y + h; row += 4) for (let col = x; col < x + w; col += 4) {
            const sample = read(col + dx, row + dy);
            cost += sample < 0 ? 95 : Math.min(95, delta(original.data, (row * width + col) * 4, plate.image.data, sample));
        }
        if (cost < best.cost) best = { dx, dy, cost };
    }
    plate.lookup = (px, py) => read(px + best.dx, py + best.dy);
    return { dx: best.dx, dy: best.dy };
}
const registered = {
    maj: register(plates.maj, [666,1249,145,77]),
    teastage: register(plates.teastage, [516,1274,122,101]),
    market: register(plates.market, [604,779,45,55]),
    plaza: register(plates.plaza, [600,401,57,64]),
    walk: register(plates.walk, [451,757,128,49]),
};

// Visible original pixels and hidden paint use the same footprint. Specific nearest
// props take precedence even when their silhouette crosses a broader architecture plane.
const owner = new Uint8Array(width * height);
const weight = new Uint8Array(width * height);
const depth = new Uint8Array(width * height);
const erase = new Uint8Array(width * height);
const shapes = layout.layers.map((item, i) => {
    const padding = item.depth === 'structure' ? 19 : item.depth === 'plant' ? 8
        : ['chunxi-sign', 'jinli-distant-walkers', 'west-plaza-walkers'].includes(item.id) ? 3 : 0;
    const rect = bounds(item.polygons, padding);
    const w = rect.right - rect.x, h = rect.bottom - rect.y;
    const support = new Uint8Array(w * h);
    const structural = item.depth === 'structure' || item.depth === 'plant';
    for (const polygon of item.polygons) {
        const p = bounds([polygon], padding);
        for (let y = p.y; y < p.bottom; y++) for (let x = p.x; x < p.right; x++) {
            const pixel = y * width + x, src = pixel * 4;
            let amount = coverage(x + .5, y + .5, polygon, item.depth === 'small' ? 1 : 3, padding);
            if (!amount) continue;
            let priority = structural ? 1 : item.depth === 'small' ? 3 : 2;
            if (item.id === 'sugar-art-stall' && x >= 727 && x <= 780 && y >= 875 && y < 920) priority = 3;
            // The crown and bamboo include many transparent openings. Restrict their
            // matte to pigments distinguishable from the corresponding backplate.
            if (item.depth === 'plant') {
                const back = ground.lookup(x, y);
                const change = delta(original.data, src, ground.image.data, back);
                const [r,g,b] = original.data.subarray(src, src + 3);
                const plantInk = item.id === 'left-tree' && y < 270
                    ? b < r + 18 && r > g - 23
                    : item.id === 'pink-city-tree'
                    ? (r >= b - 22 && r > g - 10) || (g >= b + 7 && g > r - 28)
                    : (g >= b + 9 && g > r - 65) || (r >= g && g >= b + 6 && r < 153);
                const crownAgainstSky = item.id === 'left-tree' && (y < 90 || x > 145 && y < 225);
                if (!(plantInk || crownAgainstSky && b < g + 27 && change > 14) || change <= 7) continue;
                if (!crownAgainstSky) amount = Math.round(amount * Math.min(1, (change - 7) / 10));
            }
            if (!amount) continue;
            const position = (y - rect.y) * w + x - rect.x;
            support[position] = Math.max(support[position], amount);
            erase[pixel] = Math.max(erase[pixel], amount);
            // At two street masks' edges, select the stronger interior support. A
            // look-through opening or weak edge cannot split somebody in the next group.
            if (priority > depth[pixel] || (priority === depth[pixel] && amount >= weight[pixel])) {
                owner[pixel] = i + 1;
                weight[pixel] = amount;
                depth[pixel] = priority;
            }
        }
    }
    return { ...item, rect, w, h, support, structural };
});

const base = emptyPNG();
original.data.copy(base.data);
const byId = new Map(shapes.map((shape, index) => [shape.id, index + 1]));
for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const pixel = y * width + x;
    if (!owner[pixel]) continue;
    const s = shapes[owner[pixel] - 1], src = pixel * 4;
    // Where a figure stands in front of a removable building, the scenery beneath
    // both is sourced from the environment plate, with the building restored below it.
    const structureBehind = s.structural || shapes.some(plane => plane.structural &&
        x >= plane.rect.x && x < plane.rect.right && y >= plane.rect.y && y < plane.rect.bottom &&
        plane.support[(y - plane.rect.y) * plane.w + x - plane.rect.x] > 32);
    const plate = structureBehind || y >= 485 ? ground : clean;
    const back = plate.lookup(x,y);
    const opacity = erase[pixel] / 255;
    for (let c = 0; c < 3; c++) base.data[src + c] = Math.round(original.data[src + c] * (1 - opacity) + plate.image.data[back + c] * opacity);
}

function sampleHidden(item, x, y, occupiedBy) {
    if (!occupiedBy || occupiedBy.structural && !item.structural) return null;
    if (item.structural) {
        if (occupiedBy.depth === 'plant' || occupiedBy.structural) return null;
        return clean;
    }
    if (item.id === 'mahjong-table' && ['foreground-tea', 'opera-tea-right'].includes(occupiedBy.id)) return plates.maj;
    if (item.id === 'opera-tea-right' && occupiedBy.id === 'foreground-tea') return plates.teastage;
    if (['jinli-middle-walkers', 'jinli-west-walkers'].includes(item.id)
        && ['jinli-near-pair', 'shrine-backpacker', 'shop-browsers'].includes(occupiedBy.id)) return plates.walk;
    const canRestore = {
        park: new Set(['foreground-tea', 'park-wayfinding']),
        market: new Set(['sugar-art-stall']),
        plaza: new Set(['chunxi-sign']),
    };
    return canRestore[item.underneath]?.has(occupiedBy.id) ? plates[item.underneath] : null;
}

const mid = 836;
const bases = [0, mid].map((y, i) => {
    const h = (i === 0 ? mid : height) - y;
    const png = emptyPNG(width, h);
    PNG.bitblt(base, png, 0, y, width, h, 0, 0);
    const file = 'base-' + (i + 1) + '.png';
    save(path.join(output, file), png);
    return { file, x: 0, y, width, height: h };
});

function atSharedEdge(x, y, itemOwner) {
    const margin = 4;
    for (let dy = -margin; dy <= margin; dy++) for (let dx = -margin; dx <= margin; dx++) {
        if (x + dx < 0 || x + dx >= width || y + dy < 0 || y + dy >= height
            || dx * dx + dy * dy > margin * margin) continue;
        if (owner[(y + dy) * width + x + dx] === itemOwner) return true;
    }
    return false;
}

// At the painted building edge, restore clean architecture under the whole
// visitor. Copying a neighboring original strip would make a locked person show.
const visitorsInFront = new Map([
    ['jinli-houses-left', new Set(['jinli-middle-walkers', 'jinli-west-walkers'])],
    ['jinli-houses-right', new Set(['shop-browsers'])],
    ['wuhou-red-wall', new Set(['jinli-west-walkers'])],
    ['wuhou-plaque', new Set(['shrine-gate-visitors'])],
]);
const unlocks = shapes.map((item, paintOrder) => {
    const { rect, w, h, support, id, label, marker } = item;
    const png = emptyPNG(w, h);
    const self = byId.get(id);
    let visible = 0, completed = 0;
    for (let row = 0; row < h; row++) for (let col = 0; col < w; col++) {
        const i = row * w + col;
        if (!support[i]) continue;
        const x = rect.x + col, y = rect.y + row, pixel = y * width + x;
        const src = pixel * 4, dest = i * 4;
        // Copy a short strip of identical RGB where two supports already meet.
        // This keeps independent GPU filtering from opening a thin seam when
        // both objects are on, without restoring an entire neighboring object.
        const neighboring = shapes[owner[pixel] - 1];
        const independentFurniture = id === 'mahjong-table' || id.startsWith('opera-tea-') || id === 'foreground-tea';
        const ownBuildingEdge = visitorsInFront.get(id)?.has(neighboring?.id);
        const displayEdge = owner[pixel] && !ownBuildingEdge && (!independentFurniture || neighboring?.structural)
            && atSharedEdge(x, y, self);
        if (owner[pixel] === self || displayEdge) {
            original.data.copy(png.data, dest, src, src + 4);
            visible++;
            continue;
        }
        // A lower layer can contain real reconstructed parts behind a later layer,
        // but it cannot claim the visible surface of its neighbor.
        if (owner[pixel] <= self || support[i] < 50) continue;
        const plate = sampleHidden(item, x, y, neighboring);
        const at = plate?.lookup(x, y) ?? -1;
        if (at < 0) continue;
        if (!item.structural) {
            const bare = clean.lookup(x,y);
            if (delta(plate.image.data, at, clean.image.data, bare) < 15) continue;
        }
        plate.image.data.copy(png.data, dest, at, at + 4);
        completed++;
    }
    assert(visible > 0, id + ' lost its visible coordinates');
    const file = id + '.png';
    save(path.join(output, file), png);
    return { id, label, marker: { x: marker[0], y: marker[1] }, paintOrder,
        layer: { file, x: rect.x, y: rect.y, width: w, height: h }, visible, completed };
});

const windowCrop = { x: 48, y: 420, width: 844, height: 540, pixelWidth: 440, pixelHeight: 282 };
const manifest = { title: '锦江边的一碗茶', canvas, windowCrop, bases,
    unlocks: unlocks.map(({visible, completed, ...item}) => item) };
fs.writeFileSync(path.join(output, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');

function compose(ids) {
    const out = emptyPNG();
    for (const tile of bases) PNG.bitblt(readSlice(tile), out, 0, 0, tile.width, tile.height, tile.x, tile.y);
    for (const { id, layer } of unlocks) {
        if (!ids.has(id)) continue;
        const png = readSlice(layer);
        for (let y = 0; y < layer.height; y++) for (let x = 0; x < layer.width; x++) {
            const from = (y * layer.width + x) * 4;
            if (!png.data[from + 3]) continue;
            const to = ((y + layer.y) * width + x + layer.x) * 4;
            png.data.copy(out.data, to, from, from + 4);
        }
    }
    return out;
}
function readSlice(tile) {
    return PNG.sync.read(fs.readFileSync(path.join(output, tile.file)));
}

const full = compose(new Set(unlocks.map(x => x.id)));
assert(full.data.equals(original.data), 'All layer PNGs must reconstruct the locked approval image exactly');
save(path.join(review, 'full.png'), full);
save(path.join(review, 'empty.png'), compose(new Set()));
for (const [name, ids] of layout.pairs) save(path.join(review, name + '.png'), compose(new Set(ids)));
const singles = path.join(review, 'individual');
fs.mkdirSync(singles, { recursive: true });
for (const { id, layer } of unlocks) {
    const png = emptyPNG(layer.width, layer.height);
    PNG.bitblt(compose(new Set([id])), png, layer.x, layer.y, layer.width, layer.height, 0, 0);
    save(path.join(singles, id + '.png'), png);
}
const report = { approvedHash, pixels: width * height, differentFullPixels: 0, registered,
    layers: unlocks.map(({ id, visible, completed }) => ({ id, visible, completed })) };
fs.writeFileSync(path.join(review, 'check.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ count: unlocks.length, pixels: report.pixels, differentFullPixels: 0 }));
