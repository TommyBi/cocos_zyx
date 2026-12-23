'use strict';

// Positions share the locked 942 × 1670 city coordinate space. Layers are listed back to front.
const groups = [];
function add(id, label, marker, sprites, shadows = []) {
    groups.push({ id, label, marker, sprites, shadows });
}
const sprite = (art, x, y, width, height, flip = false) => ({ art, x, y, width, height, flip });
const foot = (art, x, y, height, flip = false, width) => ({ art, x, y, width, height, flip, center: true, bottom: true });

function walkingGroup(id, label, marker, positions) {
    const ordered = [...positions].sort((a, b) => a[2] - b[2]);
    add(id, label, marker, ordered.map(([art, x, y, height, flip]) => foot(art, x, y, height, flip)),
        ordered.map(([, x, y, height]) => [x, y, Math.max(12, Math.round(height * .33)), Math.max(4, Math.round(height * .075))]));
}

add('ifs-panda', 'IFS 爬楼熊猫', [727, 157], [sprite('panda', 670, 99, 119, 135)]);
add('anshun-bridge', '锦江安顺廊桥', [823, 562], [sprite('bridge', 724, 474, 239, 117)]);
add('left-tree', '春熙路左侧大树', [127, 176], [sprite('large-tree', -90, -42, 476, 453)]);
add('pink-city-tree', '沿江花树', [882, 790], [sprite('pink-tree', 827, 707, 202, 246)]);

walkingGroup('east-plaza-far', '商场东侧橱窗前的人群', [877, 382], [
    ['mint-woman', 764, 353, 18], ['denim-woman', 781, 358, 20], ['navy-walker', 799, 360, 25],
    ['rose-woman', 816, 366, 23], ['backpacker', 836, 369, 24], ['coral-walker', 854, 366, 22],
    ['olive-man', 872, 374, 24], ['lavender-woman', 887, 377, 24], ['navy-walker', 904, 376, 23],
    ['denim-woman', 829, 395, 23], ['olive-man', 844, 397, 26], ['lavender-woman', 857, 396, 25],
    ['indigo-man', 877, 405, 28], ['coral-walker', 904, 407, 26], ['backpacker', 924, 411, 30],
]);
walkingGroup('west-plaza-walkers', '树荫下逛街的人群', [189, 408], [
    ['rose-woman', 80, 372, 22], ['navy-walker', 105, 377, 25], ['mint-woman', 124, 377, 23],
    ['backpacker', 145, 377, 25], ['indigo-man', 175, 379, 24], ['lavender-woman', 198, 385, 24],
    ['olive-man', 270, 384, 24], ['coral-walker', 296, 386, 23], ['denim-woman', 324, 387, 25],
    ['olive-man', 142, 399, 24], ['mint-woman', 161, 401, 31], ['coral-walker', 178, 416, 31],
    ['denim-woman', 219, 421, 35], ['navy-walker', 244, 420, 36],
    ['rose-woman', 267, 415, 31], ['backpacker', 284, 406, 28],
]);
walkingGroup('east-plaza-walkers', '春熙路东侧过街客', [770, 428], [
    ['backpacker', 723, 412, 35], ['denim-woman', 741, 427, 38], ['navy-walker', 762, 431, 43],
    ['coral-walker', 790, 432, 40], ['olive-man', 815, 439, 44],
]);
walkingGroup('central-plaza-left', '广场左侧结伴逛街', [556, 445], [
    ['rose-woman', 505, 433, 35], ['indigo-man', 532, 449, 42], ['mint-woman', 557, 461, 47],
    ['lavender-woman', 584, 457, 42],
]);
walkingGroup('central-plaza-right', '广场近侧提袋行人', [627, 433], [
    ['olive-man', 600, 438, 39], ['navy-walker', 622, 458, 52], ['denim-woman', 653, 468, 53],
    ['coral-walker', 680, 455, 43],
]);
add('chunxi-sign', '春熙路街牌', [670, 353], [sprite('chunxi-sign', 627, 342, 91, 126)]);
walkingGroup('street-link-walkers', '锦里与春熙路之间的行人', [441, 495], [
    ['olive-man', 355, 368, 21], ['denim-woman', 369, 379, 23], ['navy-walker', 387, 392, 28],
    ['rose-woman', 405, 400, 28], ['mint-woman', 427, 414, 33], ['indigo-man', 443, 397, 26],
    ['backpacker', 464, 419, 32], ['coral-walker', 488, 402, 26],
    ['coral-walker', 376, 434, 33], ['indigo-man', 389, 453, 41], ['lavender-woman', 416, 480, 49],
    ['backpacker', 440, 503, 51], ['mint-woman', 463, 515, 49], ['denim-woman', 484, 529, 50],
]);

add('jinli-houses-left', '锦里左侧木铺屋列', [389, 585], [
    sprite('shops-left', 270, 466, 184, 135),
    sprite('shops-left', 337, 550, 177, 137),
], [[380, 595, 140, 18], [429, 673, 136, 22]]);
add('wuhou-red-wall', '武侯祠红墙', [331, 756], [
    sprite('red-wall', -36, 655, 238, 156, true),
    sprite('red-wall', 200, 635, 289, 172),
], [[109, 802, 186, 22], [355, 791, 191, 16]]);
add('wuhou-plaque', '武侯祠门楼和匾额', [234, 653], [
    sprite('wuhou-gate', 2, 489, 362, 346),
], [[186, 823, 313, 26]]);

walkingGroup('jinli-distant-walkers', '锦里内巷远处人流', [582, 610], [
    ['mint-woman', 560, 591, 27], ['indigo-man', 574, 601, 30], ['coral-walker', 589, 625, 28],
    ['navy-walker', 611, 614, 29], ['rose-woman', 596, 607, 24], ['olive-man', 615, 645, 33],
    ['denim-woman', 554, 632, 34], ['lavender-woman', 572, 649, 36],
]);
add('jinli-plaque', '锦里牌楼和匾额', [593, 559], [
    sprite('jinli-gate', 469, 493, 243, 182),
], [[517, 670, 44, 12], [653, 670, 44, 12]]);
add('jinli-houses-right', '锦里右侧小吃街屋列', [795, 720], [
    sprite('shops-right', 638, 554, 242, 209),
    sprite('shops-right', 708, 624, 260, 228),
], [[782, 756, 172, 20], [834, 842, 218, 25]]);
add('gateway-lanterns', '牌楼前石座灯笼', [666, 649], [
    foot('lantern-stand', 488, 679, 75),
    foot('lantern-stand', 677, 681, 75, true),
], [[488, 677, 24, 7], [677, 679, 24, 7]]);
walkingGroup('jinli-middle-walkers', '锦里中段结伴游客', [578, 722], [
    ['backpacker', 556, 715, 54], ['coral-walker', 577, 720, 47], ['olive-man', 628, 734, 61],
    ['lavender-woman', 608, 741, 55], ['mint-woman', 583, 779, 63], ['navy-walker', 549, 781, 71],
]);
walkingGroup('jinli-west-walkers', '红墙转角的游客', [480, 778], [
    ['denim-woman', 461, 782, 63], ['olive-man', 491, 792, 69], ['rose-woman', 522, 809, 62],
]);
add('shrine-lions', '祠门两侧石狮', [304, 801], [
    foot('lion', 151, 832, 68),
    foot('lion', 319, 819, 71, true),
], [[151, 828, 52, 14], [319, 816, 47, 12]]);
walkingGroup('shrine-gate-visitors', '进祠门的两位游客', [247, 773], [
    ['navy-walker', 221, 788, 58], ['lavender-woman', 252, 793, 54],
]);
walkingGroup('shrine-wall-visitors', '武侯祠红墙边的游客', [411, 829], [
    ['olive-man', 385, 858, 74], ['denim-woman', 414, 865, 68],
]);
walkingGroup('shop-browsers', '巷口看店的游客', [641, 802], [
    ['rose-woman', 623, 821, 68], ['backpacker', 657, 842, 84],
]);
add('shop-lanterns', '小吃铺外的竹竿灯笼', [809, 785], [
    foot('lantern-stand', 695, 794, 94),
    foot('lantern-stand', 884, 837, 113, true),
], [[695, 791, 30, 10], [884, 833, 38, 12]]);
add('steamer-stall', '蒸点心的店员、客人与热气', [793, 838], [
    foot('coral-walker', 830, 842, 102, true),
    foot('steamer', 806, 856, 95),
    foot('navy-walker', 757, 884, 105),
    foot('mint-woman', 734, 895, 91),
], [[806, 851, 91, 16], [762, 882, 39, 11], [735, 892, 37, 12]]);
walkingGroup('jinli-near-pair', '锦里口并肩散步的一对', [521, 881], [
    ['navy-walker', 492, 956, 142], ['lavender-woman', 549, 963, 128],
]);
walkingGroup('shrine-backpacker', '迎院而行的背包游客', [429, 913], [
    ['backpacker', 435, 985, 147],
]);
walkingGroup('shrine-near-couple', '武侯祠前聊天的两人', [339, 912], [
    ['indigo-man', 289, 998, 157], ['rose-woman', 353, 1003, 151],
]);
add('sugar-art-stall', '糖画摊、蝴蝶糖画及摊前客人', [691, 924], [
    foot('chair-left', 758, 975, 65),
    foot('sugar-seller', 755, 973, 79),
    foot('sugar-cart', 699, 972, 144),
    foot('chair-right', 626, 993, 69),
    foot('tea-man', 630, 988, 89),
    foot('denim-woman', 592, 957, 105),
], [[695, 969, 112, 24], [633, 986, 49, 14], [758, 971, 48, 13], [590, 955, 34, 9]]);

add('dufu-cottage', '杜甫草堂茅屋', [168, 1146], [
    sprite('cottage', -30, 1026, 368, 243),
], [[142, 1255, 310, 34]]);
add('dufu-bamboo', '草堂前的一丛青竹', [81, 1316], [
    sprite('bamboo', -27, 1030, 164, 382),
], [[48, 1400, 96, 22]]);
add('heming-teahouse', '人民公园鹤鸣茶社', [856, 1175], [
    sprite('tea-house', 754, 991, 286, 303),
], [[856, 1290, 165, 24]]);
add('opera-stage', '人民公园木戏台', [610, 1059], [
    sprite('stage', 460, 988, 310, 252),
], [[612, 1230, 287, 26]]);
add('opera-performer', '川剧变脸演员与披风', [621, 1146], [
    foot('actor', 612, 1188, 105),
], [[610, 1185, 54, 8]]);
add('opera-lanterns', '戏台旁的两盏灯笼', [743, 1192], [
    foot('lantern-stand', 461, 1226, 86, true),
    foot('lantern-stand', 769, 1227, 83),
], [[461, 1223, 25, 8], [769, 1224, 24, 8]]);
walkingGroup('cottage-walkers', '草堂小径上的两位游客', [287, 1310], [
    ['navy-walker', 245, 1413, 163], ['mint-woman', 308, 1423, 150],
]);

function teaSet(id, label, marker, x, y, scale, left, right, table) {
    const s = value => Math.round(value * scale);
    add(id, label, marker, [
        foot('chair-left', x + s(41), y - s(4), s(65)),
        foot(right, x + s(41), y - s(8), s(81)),
        foot(table, x, y + s(5), s(64)),
        foot('chair-right', x - s(40), y, s(70)),
        foot(left, x - s(37), y - s(4), s(85)),
    ], [[x, y + s(3), s(111), s(21)], [x - s(39), y, s(49), s(13)], [x + s(40), y - s(4), s(47), s(12)]]);
}

teaSet('opera-tea-back', '戏台左后桌茶客', [437, 1272], 431, 1305, .76, 'tea-elder', 'tea-woman', 'tea-square');
add('mahjong-table', '四位牌友、麻将桌和四把竹椅', [727, 1314], [
    foot('chair-right', 681, 1336, 63),
    foot('navy-patron', 687, 1332, 81),
    foot('chair-left', 756, 1338, 60),
    foot('cap-patron', 751, 1334, 81),
    foot('mahjong', 728, 1389, 87),
    foot('chair-right', 661, 1395, 75),
    foot('coral-patron', 672, 1391, 98),
    foot('chair-left', 801, 1400, 77),
    foot('plum-patron', 795, 1396, 95),
], [[724, 1385, 132, 21], [673, 1390, 56, 16], [800, 1397, 48, 15],
    [692, 1333, 43, 12], [756, 1335, 41, 12]]);
teaSet('opera-tea-right', '戏台前排右桌茶客', [566, 1338], 559, 1407, .95, 'amber-patron', 'linen-patron', 'tea-cafe');
teaSet('opera-tea-left', '戏台前排左桌大人与孩子', [397, 1359], 398, 1446, .90, 'tea-man', 'tea-child', 'tea-square');
add('park-wayfinding', '草堂和人民公园的双向路标', [425, 1431], [
    foot('garden-sign', 421, 1495, 122, false, 197),
], [[422, 1493, 42, 11]]);

add('foreground-tea', '添茶、盖碗、点心与竹椅', [740, 1568], [
    foot('lounge-chair', 846, 1674, 162),
    foot('tea-guest', 832, 1665, 218),
    foot('tea-server', 672, 1613, 229),
    foot('tea-main-table', 753, 1680, 163, false, 225),
    foot('lounge-chair', 578, 1668, 161, true),
], [[580, 1662, 121, 30], [845, 1659, 109, 22], [668, 1606, 74, 20], [748, 1667, 179, 33]]);

module.exports = {
    groups,
    windowCrop: { x: 44, y: 414, width: 850, height: 544, pixelWidth: 440, pixelHeight: 282 },
    partial: ['wuhou-red-wall', 'wuhou-plaque', 'jinli-plaque', 'jinli-houses-right', 'dufu-bamboo',
        'opera-stage', 'opera-performer', 'opera-tea-left', 'mahjong-table', 'park-wayfinding', 'sugar-art-stall',
        'chunxi-sign', 'jinli-middle-walkers'],
};
