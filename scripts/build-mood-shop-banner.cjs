// 心情收纳铺横幅。原画背景与独立骨架同为 1132×688，左下角的篮沿放在角色前面。
// Node + sharp，仅在修改美术时运行。Spine 3.8 使用向上的 Y 轴。
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const root = path.resolve(__dirname, '..');
const home = path.join(root, 'assets/bundles/home');
const file = path.join(home, 'spine/mood_shop_cast');
const pieces = {}, bones = [{ name:'root' }], slots = [], attachments = {}, tracks = {};
function draw(name, w, h, shape) {
    pieces[name] = { w, h, input:Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"
        viewBox="${-w/2} ${-h/2} ${w} ${h}"><g fill="none" stroke-linecap="round" stroke-linejoin="round">${shape}</g></svg>`) };
}
function part(name, image, x, y, rotation = 0, parent = 'root') {
    bones.push({name, parent, x, y, rotation});
    if (image) {
        const {w, h} = pieces[image];
        slots.push({name, bone:name, attachment:image});
        attachments[name] = { [image]: { width:w, height:h } };
    }
    return tracks[name] = {};
}
const keys = (...rows) => rows.map(([time,x,y]) =>
    ({time, ...(y == null ? {angle:x} : {x,y}), curve:.36, c2:0, c3:.64, c4:1}));
const palette = {
    coral:['#ff9b86','#c05a46','#a64031','#ffcbc0'],
    blue:['#91b9f4','#557cbc','#414e77','#c4dbfa'],
    honey:['#ffda75','#c88b37','#964e2b','#fff0ac'],
};
function character(color, w, h) {
    const [paint,edge,ink,light] = palette[color];
    draw(color, w+10, h+10, `
        <rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" rx="40" fill="${paint}" stroke="${edge}" stroke-width="5"/>
        <path d="M${-w/2+9} ${-h/2+45} q0 -36 36 -36 h${w-90}" stroke="${light}" stroke-width="6" opacity=".65"/>
        <path d="M${-w/2+6} 50 Q0 88 ${w/2-6} 47" stroke="${edge}" stroke-width="34" opacity=".1"/>`);
    const eyes = color === 'blue' ? 'M-46 -4 Q-36 12 -23 -4 M23 -4 Q35 12 46 -4' :
        'M-46 4 Q-37 -12 -23 2 M23 2 Q36 -12 46 4';
    draw(color+'Eyes', 108, 26, `<path d="${eyes}" stroke="${ink}" stroke-width="6.5"/>`);
    draw(color+'Paw', 60, 45, `<path d="M-25 3 C-23 -24 20 -24 25 2 C30 20 -27 23 -25 3Z"
        fill="${paint}" stroke="${edge}" stroke-width="4"/>`);
    const mouth = color === 'blue' ? '<ellipse rx="5" ry="7" fill="#4e567d"/>' :
        `<path d="M-20 -12 Q0 -16 20 -12 C16 27 -16 27 -20 -12" fill="${ink}"/>
        <path d="M-12 5 Q0 -4 12 5 Q1 24 -12 5" fill="#f57461"/>`;
    draw(color+'Smile', 50, 44, mouth);
}
for (const c of Object.keys(palette)) character(c, c==='coral'?222:184, c==='coral'?227:178);
draw('cheeks', 146, 25, [-1,1].map(s => `<g transform="translate(${s*54} 0)">
    <ellipse rx="18" ry="10" fill="#f26c55" opacity=".35"/>
    <path d="M-12 4 l5 -9 M-3 4 l5 -9 M6 4 l5 -9" stroke="#e35a4e" stroke-width="3.8" opacity=".85"/></g>`).join(''));
draw('waving', 65, 104, `<path d="M-18 45 L-18 6 C-41 -16 -20 -47 1 -46 C34 -45 34 -10 18 3 L18 45"
    fill="#ff9982" stroke="#c05a46" stroke-width="5"/><path d="M-15 -23 q1 -8 9 -11" stroke="#ffc6ac" stroke-width="5"/>`);
draw('sprout', 134, 76, `<path d="M2 32 Q-1 -2 -19 -3" stroke="#60733c" stroke-width="8"/>
    <path d="M0 9 Q-49 14 -61 -18 Q-21 -39 0 9Z" fill="#bed557" stroke="#70813a" stroke-width="4"/>
    <path d="M2 9 C6 -38 66 -46 57 -22 Q48 7 2 9Z" fill="#9fbe50" stroke="#66803c" stroke-width="4"/>`);
draw('rays', 58, 60, '<path d="M5 -23 L-9 -8 M22 -5 L1 4 M24 17 L10 17" stroke="#e97049" stroke-width="6"/>');
draw('twinkle', 46, 56, '<path d="M0 -25 Q2 -3 21 0 Q2 3 0 25 Q-3 3 -21 0 Q-2 -3 0 -25" fill="#fff7c4" stroke="#e8aa55" stroke-width="2.5"/>');
function face(c, x, y, angle, beat) {
    const big = c === 'coral';
    const body = part(c, null, x-566, 344-y, angle);
    const size = big ? 1.26 : 1;
    if (big) {
        const sprout = part('leaves', 'sprout', 0, 139, 0, c);
        sprout.rotate = keys([0,0],[.52,-4],[.95,12],[1.35,-10],[1.75,4],[2.3,0],[4,4],[5.6,0]);
        for (const s of [-1,1]) {
            const arm = part('arm'+s, null, 99*s, 17, -45*s, c);
            part('hand'+s, 'waving', 0, 48, 0, 'arm'+s);
            arm.rotate = keys([0,0],[.48,-15*s],[.9,22*s],[1.17,-5*s],[1.49,25*s],[1.8,0],[2.04,12*s],[2.5,-8*s],[3.6,-4*s],[5.6,0]);
        }
    }
    part(c+'Paper', c, 0, 0, 0, c);
    const expression = part(c+'Face', null, 0, big?31:27, 0, c);
    expression.translate = keys([0,0,0],[beat-.4,0,0],[beat,1,6],[beat+.6,0,0],[5.6,0,0]);
    const eyes = part(c+'Eyes', c+'Eyes', 0, 12, 0, c+'Face');
    eyes.scale = keys([0,size,size],[beat-.34,size,size],[beat-.24,size,.12],[beat-.12,size,size],[5.6,size,size]);
    const smile = part(c+'Mouth', c+'Smile', 0, big?-18:-12, 0, c+'Face');
    smile.scale = keys([0,size,size*.73],[beat-.38,size,size*.6],[beat,size*1.12,size*1.2],[beat+.6,size,size*.85],[5.6,size,size*.73]);
    part(c+'Blush','cheeks',0,-10,0,c+'Face');
    return body;
}
async function build() {
    const backdrop = await sharp(path.join(root,'docs/art-sources/mood-shop-20261215/empty-basket.png'))
        .resize(1132,688,{fit:'fill'}).jpeg({quality:90,chromaSubsampling:'4:4:4'}).toBuffer();
    fs.writeFileSync(path.join(home,'images/mood_shop_banner.jpg'), backdrop);
    pieces.rim = {w:546,h:92,input:await sharp(backdrop).extract({left:66,top:596,width:546,height:92}).png().toBuffer()};
    const red = face('coral',340,496,8,1.15);
    red.translate = keys([0,0,0],[.52,0,-8],[1.08,-3,19],[1.85,2,10],[2.52,0,-5],[3.8,0,4],[5.6,0,0]);
    red.rotate = keys([0,0],[.6,-3],[1.25,2],[2.35,-4],[3.6,-1],[5.6,0]);
    const rays = part('hello','rays',168,106,-6,'coral');
    rays.scale = keys([0,.01,.01],[.67,.01,.01],[1,1,1],[1.26,.68,.68],[1.53,1,1],[1.91,.01,.01],[5.6,.01,.01]);
    const sleepy = face('blue',179,559,15,3.35);
    sleepy.rotate = keys([0,0],[1.7,-5],[2.62,6],[3.35,0],[4.12,-3],[5.6,0]);
    sleepy.translate = keys([0,0,0],[1.7,0,9],[2.68,4,-8],[3.35,1,5],[5.6,0,0]);
    const yellow = face('honey',494,555,-12,4.25);
    yellow.translate = keys([0,0,0],[2,0,6],[3.8,0,-9],[4.25,0,28],[4.62,0,-6],[4.97,0,7],[5.6,0,0]);
    yellow.rotate = keys([0,0],[3.8,-3],[4.28,6],[4.8,-2],[5.6,0]);
    part('front','rim',339-566,344-642);
    for (const [i,x] of [139,225,448,535].entries()) {
        const paw = part('paw'+i,(i<2?'blue':'honey')+'Paw',x-566,344-592,i%2?-11:8);
        if (i>=2) paw.translate = keys([0,0,0],[3.9,0,0],[4.25,0,16],[4.62,0,0],[5.6,0,0]);
    }
    for (const [i,x,y,t] of [[0,103,439,2.9],[1,608,465,4.4]]) {
        const glint = part('star'+i,'twinkle',x-566,344-y);
        glint.scale = keys([0,.01,.01],[t-.55,.01,.01],[t,1,1],[t+.53,.01,.01],[5.6,.01,.01]);
        glint.rotate = keys([0,-10],[t,8],[5.6,-10]);
    }
    const width = 768, layers = [], regions = [];
    let x = 3, y = 3, row = 0, seed = 25;
    for (const [name, {w,h,input}] of Object.entries(pieces).sort((a,b)=>b[1].h-a[1].h)) {
        if (x+w+3>width) { x=3; y+=row+6; row=0; }
        // 哑光纸面颗粒，保留轮廓的原始透明度。
        const data = await sharp(input).ensureAlpha().raw().toBuffer();
        if (name !== 'rim') for (let k=0;k<data.length;k+=4) {
            seed=(Math.imul(seed,1664525)+1013904223)>>>0;
            const delta=(seed>>>27)-15;
            for (let j=0;j<3;j++) data[k+j]=Math.max(0,Math.min(255,data[k+j]+delta));
        }
        layers.push({input:data,raw:{width:w,height:h,channels:4},left:x,top:y});
        regions.push([name,'  rotate: false','  xy: '+x+','+y,'  size: '+w+','+h,
            '  orig: '+w+','+h,'  offset: 0,0','  index: -1'].join('\n'));
        x+=w+6;
        row=Math.max(row,h);
    }
    const height = y+row+3;
    await sharp({create:{width,height,channels:4,background:'#00000000'}}).composite(layers)
        .png({palette:true,colours:256,dither:.2}).toFile(file+'.png');
    fs.writeFileSync(file+'.atlas',['mood_shop_cast.png','size: '+width+','+height,
        'format: RGBA8888','filter: Linear,Linear','repeat: none',...regions,''].join('\n'));
    for (const name of Object.keys(tracks)) if (!Object.keys(tracks[name]).length) delete tracks[name];
    fs.writeFileSync(file+'.json',JSON.stringify({
        skeleton:{spine:'3.8.99',x:-566,y:-344,width:1132,height:688},bones,slots,
        skins:[{name:'default',attachments}],animations:{idle:{bones:tracks}},
    })+'\n');
}
build().catch(e=>{console.error(e);process.exitCode=1;});
