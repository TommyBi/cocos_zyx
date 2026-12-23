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
function opaqueAt(tile, x, y) {
    const col = x - tile.x, row = y - tile.y;
    return col >= 0 && col < tile.image.width && row >= 0 && row < tile.image.height
        && tile.image.data[(row * tile.image.width + col) * 4 + 3] >= 64;
}

function overlap(a, b) {
    let count = 0;
    for (let y = Math.max(a.y,b.y); y < Math.min(a.y + a.image.height, b.y + b.image.height); y++) {
        for (let x = Math.max(a.x,b.x); x < Math.min(a.x + a.image.width, b.x + b.image.width); x++) {
            if (opaqueAt(a,x,y) && opaqueAt(b,x,y)) count++;
        }
    }
    return count;
}

const gate = layer('jinli-plaque');
const shopIntersections = ['jinli-houses-left','jinli-houses-right'].map(id => overlap(gate,layer(id)));
assert.deepEqual(shopIntersections,[0,0], 'Jinli columns and eaves must remain separate from both shop rows');
const wall = layer('wuhou-red-wall');
const entrance = layer('wuhou-plaque');
let encroachment = 0;
const joinRows = [710,720,730,750,780,805,815];
const connectedRightRows = joinRows.filter(y => {
    for (let x = 318; x <= 326; x++) if (opaqueAt(wall,x,y) && opaqueAt(entrance,x,y)) return true;
    return false;
}).length;
for (let y = 710; y <= 828; y++) for (let x = 166; x <= 249; x++) {
    if (opaqueAt(wall,x,y)) encroachment++;
}
assert.equal(encroachment,0,'Wuhou wall must leave the portal open');
assert.equal(connectedRightRows,joinRows.length,'Wuhou east wall must attach to the post');
const roster = require('./source/midground-roster.json');
const sign = layer('chunxi-sign');
let signFoot;
for (let y = sign.y + sign.image.height - 1; y >= sign.y; y--) {
    const row = span(sign,y);
    if (!row) continue;
    signFoot = [Math.floor((row[0] + row[1]) / 2),y];
    break;
}
assert.ok(signFoot[0] >= 640 && signFoot[0] <= 660 && signFoot[1] >= 431 && signFoot[1] <= 442,
    'Chunxi pole foot must be on the apron before the vegetation');
console.log(JSON.stringify({ alphaThreshold: 64, mahjongHorizontalClearancePixels: gap,
    verifiedIndependentPeopleLayers: people.length, placedMidgroundPeople: roster.uniquePeople,
    jinliOpaqueShopOverlapPixels: shopIntersections, wuhouOpaqueWallPixelsInOpening: encroachment,
    wuhouRightJoinSampleRows: connectedRightRows, chunxiSignFoot: signFoot,
    farPlazaLayerHeight: layer('central-plaza-left').image.height, steamerLayerHeight: layer('steamer-stall').image.height }, null, 2));
