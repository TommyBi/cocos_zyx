// Work backwards from the approved still. Underpaint each occlusion before extracting the next object.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { PNG } = require('pngjs');
const regions = require('./regions.json');
const plan = require('../group-plan.json');
const design = require('../../elements.json');
const { width, height } = design.canvas;
const output = path.join(__dirname, 'layers');
fs.mkdirSync(output, { recursive: true });

const masterFile = fs.readFileSync(path.resolve(__dirname, '../..', design.image));
assert.equal(createHash('sha256').update(masterFile).digest('hex'), plan.imageSha256);
const master = PNG.sync.read(masterFile).data;
const rest = Buffer.from(master);
const plates = {};
for (const name of ['figure', 'deck', 'harbour', 'shore', 'reader', 'crew', 'cabin']) {
    const filename = path.join(__dirname, 'plates', name + '.png');
    const frame = PNG.sync.read(fs.readFileSync(filename));
    plates[name] = frame.width === width && frame.height === height ? frame.data :
        execFileSync('ffmpeg', ['-v', 'error', '-i', filename, '-vf', 'scale=' + width + ':' + height,
            '-pix_fmt', 'rgba', '-f', 'rawvideo', 'pipe:1'], { maxBuffer: width * height * 5 });
}
const index = (x, y) => 4 * (y * width + x);
function save(file, w, h, data) {
    fs.writeFileSync(path.join(output, file), PNG.sync.write({ width: w, height: h, data }));
}
function opacity(path, x, y, edge) {
    let inside = false;
    let nearest = Infinity;
    for (let j = path.length - 1, k = 0; k < path.length; j = k++) {
        const [ax, ay] = path[j], [bx, by] = path[k];
        if ((ay > y) !== (by > y) && x < ax + (bx - ax) * (y - ay) / (by - ay)) inside = !inside;
        const dx = bx - ax, dy = by - ay;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
        nearest = Math.min(nearest, (x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2);
    }
    if (inside) return 1;
    const u = Math.max(0, 1 - Math.sqrt(nearest) / edge);
    return u * u * (3 - 2 * u);
}
const frontToBack = [...plan.groups].sort((a, b) => b.paintOrder - a.paintOrder);
const pieces = new Map();
for (const { id } of frontToBack) {
    const key = id.replace('star-ferry-', '');
    const { plate, edge, paths } = regions[key];
    const polygons = paths.map(shape => shape.split(' ').map(pair => pair.split(',').map(Number)));
    const xs = polygons.flat().map(([x]) => x), ys = polygons.flat().map(([,y]) => y);
    const left = Math.max(0, Math.min(...xs) - edge), right = Math.min(width, Math.max(...xs) + edge + 1);
    const top = Math.max(0, Math.min(...ys) - edge), bottom = Math.min(height, Math.max(...ys) + edge + 1);
    const layer = { x: left, y: top, width: right - left, height: bottom - top, file: id + '.png' };
    const data = Buffer.alloc(layer.width * layer.height * 4);
    for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) {
        const amount = Math.max(...polygons.map(p => opacity(p, x, y, edge)));
        if (!amount) continue;
        const i = index(x, y), j = 4 * ((y - top) * layer.width + x - left);
        const original = [rest[i], rest[i+1], rest[i+2]];
        let behind = plates[plate];
        // The foreground ship crosses both the landing and open water.
        if (key === 'crossing-ferry' || key === 'tug' || key === 'launch' || key === 'liner') behind = plates.shore;
        // The right-hand tip of the liner is behind the deckhand in the boatless plate.
        const sample = key === 'liner' && x > 714 ? index(709 - (x - 714), y) : i;
        let alpha = Math.ceil(255 * amount);
        for (let c = 0; c < 3; c++) {
            const bg = Math.round(original[c] + amount * (behind[sample+c] - original[c]));
            rest[i+c] = bg;
            const diff = original[c] - bg;
            if (diff) alpha = Math.max(alpha, Math.ceil((255 * Math.abs(diff) - 127) / (diff > 0 ? 255 - bg : bg)));
        }
        if (original.every((v,c) => v === rest[i+c])) continue;
        for (let c = 0; c < 3; c++) {
            data[j+c] = Math.max(0, Math.min(255, Math.round((255 * original[c] - (255 - alpha) * rest[i+c]) / alpha)));
        }
        data[j+3] = alpha;
    }
    pieces.set(id, { layer, data });
    save(layer.file, layer.width, layer.height, data);
}
const bases = [0, height/2].map((y,k) => ({ file: 'base-' + (k+1) + '.png', x: 0, y, width, height: height/2 }));
for (const b of bases) save(b.file, width, b.height, rest.subarray(index(0,b.y), index(0,b.y+b.height)));
const unlocks = plan.groups.map(({ id, label, marker, order, paintOrder }) => ({id, label, marker, order, paintOrder, layer: pieces.get(id).layer}));
const manifest = { title: design.title, canvas: { width, height }, windowCrop: { x: 12, y: 280, width: 912, height: 584,
    pixelWidth: 440, pixelHeight: 282 }, bases, unlocks };
fs.writeFileSync(path.join(output, 'manifest.json'), JSON.stringify(manifest, null, 2)+'\n');
function compose(ids) {
    const result = Buffer.from(rest);
    for (const {id} of [...frontToBack].reverse()) {
        if (!ids.has(id)) continue;
        const { layer, data } = pieces.get(id);
        for (let y = 0; y < layer.height; y++) for (let x = 0; x < layer.width; x++) {
            const j = 4 * (y * layer.width + x), dst = index(x+layer.x, y+layer.y);
            const alpha = data[j+3];
            if (alpha) for (let c = 0; c < 3; c++) result[dst+c] = Math.round((alpha*data[j+c]+(255-alpha)*result[dst+c])/255);
        }
    }
    return result;
}
let previous = rest;
const selected = new Set(), checks = [];
for (const g of plan.groups) {
    selected.add(g.id);
    const frame = compose(selected);
    let visiblePixels = 0;
    for (let i = 0; i < frame.length; i += 4) {
        if (Math.max(...[0,1,2].map(c => Math.abs(frame[i+c]-previous[i+c]))) >= 16) visiblePixels++;
    }
    assert.ok(visiblePixels > 0, g.id);
    checks.push({ id:g.id, visiblePixels });
    previous = frame;
}
assert.ok(previous.equals(master), 'Full scene must reproduce the master byte for byte');
fs.writeFileSync(path.join(__dirname, 'pixel-check.json'), JSON.stringify({ masterSha256:plan.imageSha256,
    differingPixels:0, checks }, null, 2)+'\n');
