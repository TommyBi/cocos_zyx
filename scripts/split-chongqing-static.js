'use strict';

const { spawnSync } = require('node:child_process');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const sourceDir = path.resolve(__dirname, '../docs/art-sources/utopia-chongqing-20261125');
const artDir = path.resolve(__dirname, '../server/src/footprints-art/chongqing-static-v2');
const source = path.join(sourceDir, 'chaotianmen-dusk-matte-local-v6.png');
const config = require(path.join(sourceDir, 'static-cutouts.json'));
const { width, height } = config.canvas;
const cleanDir = process.argv[2];
assert(cleanDir, 'Usage: node scripts/split-chongqing-static.js <directory of resized *-clean.png backgrounds>');
fs.mkdirSync(artDir, { recursive: true });

function ffmpeg(args, input) {
  const result = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { input, maxBuffer: 32e6 });
  assert.equal(result.status, 0, result.stderr?.toString());
  return result.stdout;
}

function read(file, format = 'rgb24') {
  return ffmpeg(['-i', file, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', format, 'pipe:1']);
}

function write(data, name, w, h, format = 'rgb24') {
  ffmpeg(['-f', 'rawvideo', '-pix_fmt', format, '-s', w + 'x' + h, '-i', 'pipe:0',
    '-frames:v', '1', '-compression_level', '9', '-pred', 'mixed', path.join(artDir, name)], data);
}

function coverage(x, y, points, feather) {
  let inside = false;
  let nearest = Infinity;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, ay] = points[j];
    const [bx, by] = points[i];
    if ((ay > y) !== (by > y) && x < ax + (bx - ax) * (y - ay) / (by - ay)) inside = !inside;
    const dx = bx - ax;
    const dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    nearest = Math.min(nearest, (x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2);
  }
  const t = inside ? Math.min(1, Math.sqrt(nearest) / feather) : 0;
  return Math.round(255 * t * t * (3 - 2 * t));
}

const master = read(source);
assert.equal(master.length, width * height * 3);
const clean = Object.fromEntries(Object.entries(config.crops).map(([id, [w, h]]) => {
  const pixels = read(path.join(cleanDir, id + '-clean.png'));
  assert.equal(pixels.length, w * h * 3, 'Crop dimensions changed: ' + id);
  return [id, pixels];
}));

const base = Buffer.from(master);
const owner = new Uint16Array(width * height);
const weights = new Uint8Array(width * height);
const cutouts = config.items.map((item, index) => {
  const [w, h, left, top] = config.crops[item.crop];
  const marker = { x: left + item.marker[0] * 2, y: top + item.marker[1] * 2 };
  const points = item.points.map(([x, y]) => [x * 2, y * 2]);
  const x0 = Math.max(0, Math.floor(Math.min(...points.map(p => p[0]))));
  const x1 = Math.min(w, Math.ceil(Math.max(...points.map(p => p[0]))));
  const y0 = Math.max(0, Math.floor(Math.min(...points.map(p => p[1]))));
  const y1 = Math.min(h, Math.ceil(Math.max(...points.map(p => p[1]))));
  const feather = item.feather || (item.id === 'upper-branches' ? 30 : 18);
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (top + y) * width + left + x;
      const weight = coverage(x + .5, y + .5, points, feather);
      if (weight <= weights[i]) continue;
      owner[i] = index + 1;
      weights[i] = weight;
      const p = 3 * i;
      const q = 3 * (y * w + x);
      for (let channel = 0; channel < 3; channel++) {
        base[p + channel] = Math.round((master[p + channel] * (255 - weight) + clean[item.crop][q + channel] * weight) / 255);
      }
    }
  }
  return {
    id: item.id, label: item.label, marker,
    layer: { file: item.id + '.png', x: left + x0, y: top + y0, width: x1 - x0, height: y1 - y0 },
  };
});

const bases = [0, height / 2].map((y, i) => {
  const tile = { file: 'base-' + (i + 1) + '.png', x: 0, y, width, height: height / 2 };
  write(base.subarray(y * width * 3, (y + tile.height) * width * 3), tile.file, width, tile.height);
  return tile;
});
const restored = Buffer.concat(bases.map(tile => read(path.join(artDir, tile.file))));
assert(restored.equals(base), 'PNG base round-trip differed');
for (const [index, item] of cutouts.entries()) {
  const { x, y, width: w, height: h, file } = item.layer;
  const pixels = Buffer.alloc(w * h * 4);
  let changed = 0;
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      const i = (y + dy) * width + x + dx;
      if (owner[i] !== index + 1) continue;
      const s = i * 3;
      if (base[s] === master[s] && base[s + 1] === master[s + 1] && base[s + 2] === master[s + 2]) continue;
      const d = (dy * w + dx) * 4;
      master.copy(pixels, d, s, s + 3);
      pixels[d + 3] = 255;
      changed++;
    }
  }
  assert(changed > 0, 'No visible restoration for ' + file);
  write(pixels, file, w, h, 'rgba');
  const decoded = read(path.join(artDir, file), 'rgba');
  assert(decoded.equals(pixels), 'PNG layer round-trip differed: ' + file);
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      const s = (dy * w + dx) * 4;
      if (decoded[s + 3]) decoded.copy(restored, ((y + dy) * width + x + dx) * 3, s, s + 3);
    }
  }
}
assert(restored.equals(master), 'Restoring all cutouts must reconstruct the approved image exactly');

ffmpeg(['-i', source, '-vf', 'scale=680:-1:flags=lanczos', '-q:v', '2', '-frames:v', '1', path.join(artDir, 'poster.jpg')]);
const scene = { title: '朝天门的傍晚', canvas: config.canvas, poster: 'poster.jpg', bases, unlocks: cutouts };
fs.writeFileSync(path.join(artDir, 'manifest.json'), JSON.stringify(scene, null, 2) + '\n');
const qa = path.join(cleanDir, 'base-review.png');
ffmpeg(['-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', width + 'x' + height, '-i', 'pipe:0',
  '-vf', 'scale=550:-1:flags=lanczos', '-frames:v', '1', qa], base);
console.log(cutouts.length + ' static layers. Full-scale PNG restoration is pixel-identical to the approved artwork.');
