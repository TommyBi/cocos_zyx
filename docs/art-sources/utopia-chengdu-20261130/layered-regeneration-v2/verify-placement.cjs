'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PNG } = require('pngjs');
const { unlocks } = require('./layers/manifest.json');
const { people } = require('./placements.json');

function layer(id) {
    const { file, x, y } = unlocks.find(item => item.id === id).layer;
    const image = PNG.sync.read(fs.readFileSync(path.join(__dirname, 'layers', file)));
    return { x, y, image };
}

function span({ x, y, image }, row) {
    if (row < y || row >= y + image.height) return null;
    let first = image.width, last = -1;
    for (let col = 0; col < image.width; col++) {
        if (image.data[((row - y) * image.width + col) * 4 + 3] < 64) continue;
        first = Math.min(first, col);
        last = col;
    }
    return last < 0 ? null : [x + first, x + last];
}

const house = layer('heming-teahouse');
const players = layer('mahjong-table');
let gap = Infinity;
for (let row = players.y; row < players.y + players.image.height; row++) {
    const hall = span(house, row), seating = span(players, row);
    if (hall && seating) gap = Math.min(gap, hall[0] - seating[1] - 1);
}
assert.ok(Number.isFinite(gap) && gap > 0, 'Mahjong furniture must have visible paving between it and the tea house');
const roster = require('./source/midground-roster.json');
console.log(JSON.stringify({ alphaThreshold: 64, mahjongHorizontalClearancePixels: gap, verifiedIndependentPeopleLayers: people.length,
    placedMidgroundPeople: roster.uniquePeople }, null, 2));
