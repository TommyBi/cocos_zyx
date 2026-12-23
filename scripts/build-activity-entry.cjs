// 用 Node 和 sharp 编译原创矢量拆件、Spine 3.8 骨架和图集。只在改动入口美术时运行。
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

const folder = path.join(__dirname, '../assets/bundles/home/spine');
const resolution = 3;
const ink = '#4c4648';
const pieces = {};
function piece(name, w, h, svg) {
    pieces[name] = { w, h, svg: '<svg xmlns="http://www.w3.org/2000/svg" width="' + w * resolution +
        '" height="' + h * resolution + '" viewBox="' + [-w / 2, -h / 2, w, h].join(' ') +
        '"><g stroke-linecap="round" stroke-linejoin="round">' + svg + '</g></svg>' };
}

function shape(d, color, edge = ink, weight = 2.7) {
    return '<path d="' + d + '" fill="' + color + '" stroke="' + edge + '" stroke-width="' + weight + '"/>';
}

// 正视的小掌机。屏幕和十字键固定，画面只在屏幕内移动。外壳用两块哑光的薄荷色分面。
const shell = 'M-48 -27 Q-48 -46 -29 -46 H29 Q48 -46 48 -27 V23 Q48 46 25 46 H-26 Q-48 46 -48 25Z';
piece('console', 104, 100,
    shape(shell, '#6ab5a5', ink, 3.2) +
    '<path fill="#ace3c6" d="M-46 -26 Q-46 -44 -28 -44 H29 Q46 -44 46 -25 V21 Q46 39 25 39 H-28 Q-46 39 -46 22Z"/>' +
    '<path fill="#8bceb3" d="M-46 22 Q-45 37 -28 37 H26 Q43 37 46 19 Q46 42 25 42 H-27 Q-46 42 -46 22Z"/>' +
    '<rect x="-41" y="-39" width="82" height="53" rx="10" fill="#fff1cf" stroke="' + ink + '" stroke-width="2.6"/>' +
    '<rect x="-37" y="-35" width="74" height="45" rx="7" fill="#475575"/>' +
    '<path d="M-37 -7 Q-31 -18 -19 -14 Q-9 -22 2 -15 T19 -16 Q29 -20 37 -11 V3 Q37 10 30 10 H-30 Q-37 10 -37 3Z" fill="#627ba0"/>' +
    '<path d="M-32 -24 Q-31 -28 -27 -28 Q-23 -33 -18 -28 Q-14 -28 -13 -24Z M16 -22 Q17 -26 21 -26 Q25 -30 29 -25 Q32 -25 33 -22Z" fill="#a4c3d5"/>' +
    '<path d="M-34 7 H-3 M3 3 H34" fill="none" stroke="#32425b" stroke-width="5.6"/>' +
    '<path d="M-34 5 H-3 M3 1 H34" fill="none" stroke="#c1dc8e" stroke-width="4.6"/>' +
    shape('M-28 17 H-21 V24 H-14 V31 H-21 V38 H-28 V31 H-35 V24 H-28Z', '#565772', '#373648', 2.4) +
    '<path d="M-5 32 l2 -4 M1 32 l2 -4" stroke="#458576" stroke-width="3"/>' +
    '<circle cx="16" cy="31" r="7" fill="#58494a"/><circle cx="31" cy="24" r="8.4" fill="#58494a"/>');
piece('actionKey', 18, 18, '<circle r="6" fill="#ff8980" stroke="#864646" stroke-width="1.5"/>');
piece('smallKey', 16, 16, '<circle r="5" fill="#ffcf62" stroke="#926139" stroke-width="1.5"/>');
piece('leaves', 42, 26,
    shape('M-2 10 Q-1 6 -3 3 Q-17 4 -18 -7 Q-7 -10 0 -1 Q4 -11 17 -10 Q18 2 3 3 L2 10Z', '#a1cf67', '#52633c', 2.5) +
    '<path d="M1 2 Q5 -3 10 -4 M-1 2 L-10 -3" fill="none" stroke="#6f9c4c" stroke-width="2"/>');
piece('mood', 34, 32,
    shape('M-14 -4 Q-14 -13 -5 -13 H6 Q14 -13 14 -5 V5 Q14 13 6 13 H-6 Q-14 13 -14 5Z', '#ffdc68', '#523d45', 2.1) +
    '<path d="M-12 5 Q-11 9 -6 9 H6 Q11 9 12 5 Q12 12 6 12 H-6 Q-12 12 -12 5Z" fill="#ffb953"/>' +
    '<path d="M-10 2 h3 M7 2 h3" stroke="#fa8b6c" stroke-width="3.7"/>' +
    shape('M-3 1 Q0 2 3 1 Q3 6 0 6 Q-3 6 -3 1Z', '#a74d42', '#633837', 1.5));
piece('eyes', 22, 10, '<path d="M-6 -.7 V.7 M6 -.7 V.7" stroke="#513240" stroke-width="4.3"/>');

const bones = [{name: 'root'}], slots = [], attachments = {}, animation = {bones:{}};
function part(name, image, x, y, rotation = 0, parent = 'root') {
    const {w, h} = pieces[image];
    bones.push({name, parent, x, y, rotation});
    slots.push({name, bone:name, attachment:image});
    attachments[name] = { [image]: {width:w, height:h} };
    return animation.bones[name] = {};
}
// Spine 中 Y 向上。按键按下，心情块蓄力、跳到对侧小台阶，落地时轻轻压扁。
const leaf = part('sprout', 'leaves', 0, 53);
part('handheld', 'console', 0, 0);
const key = part('jumpButton', 'actionKey', 31, -22.8);
const small = part('secondButton', 'smallKey', 16, -30);
const hero = part('hero', 'mood', -18, 11);
const eyes = part('eyes', 'eyes', 0, 3.4, 0, 'hero');
const period = 6.4;
function keys(...rows) {
    return rows.map(([time,x,y]) => ({
        time, ...(y == null ? {angle:x} : {x,y}), curve:.36, c2:0, c3:.64, c4:1,
    }));
}
// X 近似匀速，Y 按抛物线采样。脚下的两级台阶相差四个单位。
function hop(t, from, to) {
    const start = from ? 4 : 0, end = to ? 4 : 0;
    const frames = keys([t,from,start], [t+.14,from,start-2.5]);
    for (let i = 1; i <= 8; i++) {
        const f = i / 8;
        frames.push({time:t+.14+.44*f, x:from+(to-from)*f, y:start+(end-start)*f+28*f*(1-f)});
    }
    frames.push(...keys([t+.65,to,end-2.5],[t+.78,to,end+.7],[t+.94,to,end]));
    return frames;
}
hero.translate = [...keys([0,0,0]), ...hop(.8,0,36), ...hop(4,36,0), ...keys([period,0,0])];
const squash = t => keys([t,1,1],[t+.14,1.09,.82],[t+.23,.94,1.07],[t+.48,1,1],
    [t+.58,1,1],[t+.65,1.1,.82],[t+.78,.98,1.04],[t+.94,1,1]);
hero.scale = [...keys([0,1,1]), ...squash(.8), ...squash(4), ...keys([period,1,1])];
hero.rotate = keys([0,0],[.94,0],[1.1,-8],[1.29,5],[1.38,0],[4.14,0],[4.3,8],[4.49,-5],[4.58,0],[period,0]);
eyes.scale = keys([0,1,1],[.42,1,1],[.5,1,.12],[.6,1,1],[3.36,1,1],[3.44,1,.12],[3.54,1,1],[period,1,1]);
leaf.rotate = keys([0,0],[1.32,0],[1.5,9],[1.78,-5],[2.1,0],[4.52,0],[4.7,-9],[4.98,5],[5.3,0],[period,0]);
key.translate = keys([0,0,0],[.76,0,0],[.9,0,-1.6],[1.08,0,0],[period,0,0]);
small.translate = keys([0,0,0],[3.96,0,0],[4.1,0,-1.3],[4.28,0,0],[period,0,0]);

async function build() {
    const width = 512, layers = [], regions = [];
    let x = 3, y = 3, row = 0;
    for (const [name, p] of Object.entries(pieces)) {
        const w = p.w * resolution, h = p.h * resolution;
        if (x + w + 3 > width) { x = 3; y += row + 6; row = 0; }
        layers.push({input:Buffer.from(p.svg), left:x, top:y});
        const size = w + ',' + h;
        regions.push([name, '  rotate: false', '  xy: ' + x + ',' + y, '  size: ' + size,
            '  orig: ' + size, '  offset: 0,0', '  index: -1'].join('\n'));
        x += w + 6;
        row = Math.max(row, h);
    }
    const height = y + row + 3;
    const file = path.join(folder, 'activity_entry');
    fs.mkdirSync(folder, {recursive:true});
    await sharp({create:{width, height, channels:4, background:'#00000000'}}).composite(layers)
        .png({compressionLevel:9}).toFile(file + '.png');
    fs.writeFileSync(file + '.atlas', ['activity_entry.png', 'size: ' + width + ',' + height,
        'format: RGBA8888', 'filter: Linear,Linear', 'repeat: none', ...regions, ''].join('\n'));
    fs.writeFileSync(file + '.json', JSON.stringify({
        skeleton:{spine:'3.8.99', x:-52, y:-50, width:104, height:116},
        bones, slots, skins:[{name:'default',attachments}], animations:{idle:animation},
    }) + '\n');
}
build().catch(err => { console.error(err); process.exitCode = 1; });

