'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PNG } = require('pngjs');
const { zones: layout, fixedForeground } = require('./cutout-layout.cjs');

const input = file => PNG.sync.read(fs.readFileSync(path.join(__dirname, file)));
const outputDir = path.join(__dirname, 'layers-v6');
fs.mkdirSync(outputDir, { recursive: true });
const save = (name, image) => fs.writeFileSync(path.join(outputDir, name), PNG.sync.write(image));

const master = input('chengdu-footprints-v6.png');
const clean = input('clean-plate-v4.png');
const { width, height } = master;
assert.ok(Math.abs(clean.width - width) <= 1);
assert.ok(Math.abs(clean.height - height) <= 1);
const canvas = { width, height };

function edgeWeight(x, y, vertices, feather) {
  let inside = false;
  let nearest = Infinity;
  for (let i = 0, j = vertices.length - 1; i < vertices.length; j = i++) {
    const [ax, ay] = vertices[j];
    const [bx, by] = vertices[i];
    if ((ay > y) !== (by > y) && x < ax + (bx - ax) * (y - ay) / (by - ay)) inside = !inside;
    const dx = bx - ax;
    const dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    nearest = Math.min(nearest, (x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2);
  }
  const t = inside ? Math.min(1, Math.sqrt(nearest) / feather) : 0;
  return Math.round(255 * t * t * (3 - 2 * t));
}

function bounds(points) {
  const minX = Math.min(...points.map(([x]) => x));
  const minY = Math.min(...points.map(([, y]) => y));
  const maxX = Math.max(...points.map(([x]) => x));
  const maxY = Math.max(...points.map(([, y]) => y));
  assert.ok(minX >= 0 && minY >= 0 && maxX <= width && maxY <= height);
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

const groups = layout.flatMap(([zone, entries]) => entries.map(([id, label, [x, y], feather, polygons]) => {
  const layer = { file: id + '.png', ...bounds(polygons.flat()) };
  return {
    id, label, zone, marker: { x, y }, feather, polygons, layer,
    support: new Uint8Array(layer.width * layer.height),
  };
}));
assert.equal(new Set(groups.map(group => group.id)).size, groups.length);

const base = new PNG({ ...canvas });
master.data.copy(base.data);
const owner = new Uint8Array(width * height);
const coverage = new Uint8Array(width * height);
const fixed = new Uint8Array(width * height);
for (const [index, group] of groups.entries()) {
  for (const polygon of group.polygons) {
    const rect = bounds(polygon);
    for (let y = rect.y; y < rect.y + rect.height; y++) {
      for (let x = rect.x; x < rect.x + rect.width; x++) {
        const weight = edgeWeight(x + .5, y + .5, polygon, group.feather);
        if (!weight) continue;
        const pixel = y * width + x;
        coverage[pixel] = Math.max(coverage[pixel], weight);
        group.support[(y - group.layer.y) * group.layer.width + x - group.layer.x] = 1;
        // The foremost visible group owns source pixels in overlaps.
        owner[pixel] = index + 1;
      }
    }
  }
}
const foregroundBounds = bounds(fixedForeground);
for (let y = foregroundBounds.y; y < foregroundBounds.y + foregroundBounds.height; y++) {
  for (let x = foregroundBounds.x; x < foregroundBounds.x + foregroundBounds.width; x++) {
    if (!edgeWeight(x + .5, y + .5, fixedForeground, 1)) continue;
    const pixel = y * width + x;
    coverage[pixel] = 0;
    owner[pixel] = 0;
    fixed[pixel] = 1;
  }
}
for (let y = 0; y < height; y++) {
  const cleanY = Math.round(y * (clean.height - 1) / (height - 1));
  for (let x = 0; x < width; x++) {
    const pixel = y * width + x;
    const weight = coverage[pixel] / 255;
    if (!weight) continue;
    const cleanX = Math.round(x * (clean.width - 1) / (width - 1));
    const source = (cleanY * clean.width + cleanX) * 4;
    const target = pixel * 4;
    for (let channel = 0; channel < 3; channel++) {
      base.data[target + channel] = Math.round(master.data[target + channel] * (1 - weight) + clean.data[source + channel] * weight);
    }
  }
}

const bases = [0, Math.floor(height / 2)].map((y, index, cuts) => {
  const file = 'base-' + (index + 1) + '.png';
  const tile = new PNG({ width, height: (cuts[index + 1] ?? height) - y });
  PNG.bitblt(base, tile, 0, y, width, tile.height, 0, 0);
  save(file, tile);
  return { file, x: 0, y, width, height: tile.height };
});

function touchesGroup(x, y, groupOwner) {
  const padding = 4;
  for (let dy = -padding; dy <= padding; dy++) {
    if (y + dy < 0 || y + dy >= height) continue;
    for (let dx = -padding; dx <= padding; dx++) {
      if (x + dx < 0 || x + dx >= width || dx * dx + dy * dy > padding * padding) continue;
      if (owner[(y + dy) * width + x + dx] === groupOwner) return true;
    }
  }
  return false;
}
const unlocks = groups.map((group, index) => {
  const { layer, id, label, zone, marker } = group;
  const slice = new PNG({ width: layer.width, height: layer.height });
  let changed = 0;
  for (let dy = 0; dy < layer.height; dy++) for (let dx = 0; dx < layer.width; dx++) {
    const x = layer.x + dx;
    const y = layer.y + dy;
    const pixel = y * width + x;
    const src = pixel * 4;
    const dst = (dy * layer.width + dx) * 4;
    // Adjacent visible layers share a short strip of unchanged source pixels. At a
    // shared cut edge, bilinear filtering then samples the source on both sides.
    const isOwner = owner[pixel] === index + 1;
    const sharesEdge = (owner[pixel] !== 0 || fixed[pixel]) && !isOwner && group.support[dy * layer.width + dx]
      && touchesGroup(x, y, index + 1);
    if (sharesEdge || (isOwner && !base.data.subarray(src, src + 3).equals(master.data.subarray(src, src + 3)))) {
      master.data.copy(slice.data, dst, src, src + 4);
      changed++;
    }
  }
  assert(changed > 0, id + ' has no layer pixels');
  save(layer.file, slice);
  return { id, label, zone, marker, paintOrder: index + 1, layer };
});

function readSlice(slice) {
  const file = PNG.sync.read(fs.readFileSync(path.join(outputDir, slice.file)));
  assert.equal(file.width, slice.width);
  assert.equal(file.height, slice.height);
  return file;
}

function compose(selected) {
  const composite = new PNG({ ...canvas });
  for (const tile of bases) {
    PNG.bitblt(readSlice(tile), composite, 0, 0, tile.width, tile.height, tile.x, tile.y);
  }
  for (const { id, layer } of unlocks) {
    if (!selected.has(id)) continue;
    const slice = readSlice(layer);
    for (let dy = 0; dy < slice.height; dy++) for (let dx = 0; dx < slice.width; dx++) {
      const from = (dy * slice.width + dx) * 4;
      if (slice.data[from + 3] === 0) continue;
      assert.equal(slice.data[from + 3], 255);
      const to = ((layer.y + dy) * width + layer.x + dx) * 4;
      slice.data.copy(composite.data, to, from, from + 4);
    }
  }
  return composite;
}

const partialIds = new Set(['ifs-panda', 'chunxi-sign', 'jinli-plaque', 'sugar-art-stall', 'shrine-lions',
  'wuhou-plaque', 'cottage-walkers', 'opera-performer', 'opera-tea-back', 'opera-tea-left', 'mahjong-table', 'foreground-tea']);
const full = compose(new Set(unlocks.map(group => group.id)));
assert(full.data.equals(master.data), 'Readback with all layers must match the source master exactly');
save('base-review.png', compose(new Set()));
save('partial-review.png', compose(partialIds));

const windowCrop = { x: 48, y: 420, width: 846, height: 542, pixelWidth: 440, pixelHeight: 282 };
const manifest = { title: '锦江边的一碗茶', canvas, windowCrop, bases, unlocks };
fs.writeFileSync(path.join(outputDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
const report = {
  canvas, unlockCount: unlocks.length, byZone: Object.fromEntries(layout.map(([zone, entries]) => [zone, entries.length])),
  recomposedPixels: width * height, differentPixels: 0, partial: [...partialIds],
};
fs.writeFileSync(path.join(outputDir, 'check.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report));
