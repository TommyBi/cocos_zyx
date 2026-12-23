// Fit the preview's four overlap states to two ordinary game sprites.
const { PNG } = require('pngjs');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const preview = path.join(__dirname, '../progression');
const src = path.join(preview, 'layers');
const out = path.join(__dirname, 'original');
const scene = JSON.parse(fs.readFileSync(path.join(src, 'manifest.json')));
const masterFile = path.join(__dirname, '../../E3-hanyang-family-crayfish.png');
const master = PNG.sync.read(fs.readFileSync(masterFile));
const { width, height } = scene.canvas;
const bytes = width * height * 4;
const read = name => PNG.sync.read(fs.readFileSync(path.join(src, name)));
function copyTile(dest, tile, box) {
    for (let row = 0; row < tile.height; row++) {
        const start = ((box.y + row) * width + box.x) * 4;
        const line = row * tile.width * 4;
        tile.data.copy(dest, start, line, line + tile.width * 4);
    }
}
const floor = Buffer.alloc(bytes);
for (const box of scene.bases) copyTile(floor, read(box.file), box);
const rear = scene.unlocks.find(g => g.id === 'hillside-tea-table');
const front = scene.unlocks.find(g => g.id === 'mother-daughter-puddle');
function expand(group) {
    const data = Buffer.alloc(bytes);
    copyTile(data, read(group.layer.file), group.layer);
    return data;
}
const table = expand(rear), family = expand(front);
const manifest = fs.readFileSync(path.join(preview, 'manifest.js'), 'utf8');
const patch = JSON.parse(manifest.slice(manifest.indexOf('=') + 1).trim().replace(/;$/, '')).overlap;
const alternate = read(patch.file);
const mix = (top, bottom, alpha) => Math.floor((alpha * top + (255 - alpha) * bottom + 127) / 255);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

// The front pigment must reproduce the master exactly when drawn over the rear.
// Among the feasible pairs choose the least RGB error against both isolated views.
function solve(full, empty, familyOnly, tableOnly) {
    let best = Infinity, result;
    for (let alpha = 0; alpha <= 255; alpha++) {
        const remaining = 255 - alpha, ink = [], under = [];
        let score = 0;
        for (let c = 0; c < 3; c++) {
            if (!alpha) {
                ink[c] = 0; under[c] = full[c];
            } else if (!remaining) {
                ink[c] = full[c]; under[c] = tableOnly[c];
            } else {
                const lo = Math.max(0, Math.ceil((255 * full[c] - 127 - 255 * remaining) / alpha));
                const hi = Math.min(255, Math.floor((255 * full[c] + 127) / alpha));
                const a = 255 * full[c] - remaining * tableOnly[c];
                const b = 255 * familyOnly[c] - remaining * empty[c];
                const value = (a * 255 ** 2 + b * remaining ** 2) / (alpha * (255 ** 2 + remaining ** 2));
                ink[c] = clamp(Math.round(value), lo, hi);
                under[c] = clamp(Math.round((255 * full[c] - alpha * ink[c]) / remaining), 0, 255);
            }
            if (mix(ink[c], under[c], alpha) !== full[c]) { score = Infinity; break; }
            score += (mix(ink[c], empty[c], alpha) - familyOnly[c]) ** 2 + (under[c] - tableOnly[c]) ** 2;
        }
        if (score < best) { best = score; result = {alpha, ink, under}; }
        if (!best) break;
    }
    return result;
}
for (let y = 0; y < alternate.height; y++) for (let x = 0; x < alternate.width; x++) {
    const a = (y * alternate.width + x) * 4;
    if (!alternate.data[a + 3]) continue;
    const i = ((patch.y + y) * width + patch.x + x) * 4;
    const empty = floor.subarray(i, i + 3);
    const familyOnly = Array.from(empty, (v, c) => mix(family[i+c], v, family[i+3]));
    const result = solve(master.data.subarray(i,i+3), empty, familyOnly, alternate.data.subarray(a,a+3));
    family.set([...result.ink, result.alpha], i);
    table.set([...result.under, 255], i);
}

fs.mkdirSync(out, {recursive:true});
function store(group, pixels) {
    let left = width, right = -1, top = height, bottom = -1;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        if (!pixels[(y * width + x) * 4 + 3]) continue;
        left = Math.min(left,x); right = Math.max(right,x);
        top = Math.min(top,y); bottom = Math.max(bottom,y);
    }
    const box = group.layer;
    Object.assign(box,{x:left,y:top,width:right-left+1,height:bottom-top+1});
    const tile = new PNG({width:box.width,height:box.height});
    for (let row = 0; row < box.height; row++) {
        const i = ((row+top)*width+left)*4;
        pixels.copy(tile.data,row*box.width*4,i,i+box.width*4);
    }
    fs.writeFileSync(path.join(out,box.file),PNG.sync.write(tile));
}
store(front,family); store(rear,table);
for (const box of [...scene.bases,...scene.unlocks.filter(g => g !== front && g !== rear).map(g => g.layer)]) {
    fs.copyFileSync(path.join(src,box.file),path.join(out,box.file));
}
const compact = data => JSON.stringify(data,null,2)+'\n';
const verified = Buffer.from(floor);
for (const {layer} of [...scene.unlocks].sort((a,b)=>a.paintOrder-b.paintOrder)) {
    const tile = PNG.sync.read(fs.readFileSync(path.join(out,layer.file)));
    for(let y=0;y<tile.height;y++)for(let x=0;x<tile.width;x++) {
        const i=((layer.y+y)*width+layer.x+x)*4, j=(y*tile.width+x)*4;
        for(let c=0;c<3;c++)verified[i+c]=mix(tile.data[j+c],verified[i+c],tile.data[j+3]);
    }
}
assert(verified.equals(master.data),'Exported layers must reproduce E3');
fs.writeFileSync(path.join(out,'manifest.json'), compact(scene));
fs.writeFileSync(path.join(__dirname,'original-check.json'), compact({
    masterSha256:crypto.createHash('sha256').update(fs.readFileSync(masterFile)).digest('hex'),
    width,height,groups:scene.unlocks.length,differentPixelsAtFull:0,
}));
