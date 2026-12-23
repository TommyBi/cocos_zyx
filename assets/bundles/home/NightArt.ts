import { uimanager } from '../../script/manager/UIManager';
import { ASSET_PATHS, getSpriteFrame } from '../../script/manager/AssetLoader';
import { Plate, PLATE_STROKE } from './NightShapes';

export const ink = '#383658', cream = '#fff5dc', gold = '#ffda80';
export const colors = [
    '#ff8788', '#86bbff', '#ffda64', '#64d7ad', '#bf98f6',
    '#ffac56', '#6adbe2', '#f794c8', '#b3df69', '#e2aa87', '#fff1bb', '#9293ec',
];
const strokes = [
    '#ad434f', '#3c60af', '#b77924', '#277e65', '#7450a8',
    '#b35d2b', '#258197', '#aa437a', '#618929', '#955243', '#b68a53', '#51509e',
];

export function tint(hex: string, alpha = 255): cc.Color {
    const color = new cc.Color().fromHEX(hex);
    color.a = alpha;
    return color;
}

export function child(parent: cc.Node, name: string, x = 0, y = 0, w = 0, h = 0): cc.Node {
    const n = new cc.Node(name);
    parent.addChild(n);
    n.setContentSize(w, h);
    n.setPosition(x, y);
    return n;
}

export function pen(n: cc.Node): cc.Graphics {
    const g = n.getComponent(cc.Graphics) || n.addComponent(cc.Graphics);
    g.lineCap = cc.Graphics.LineCap.ROUND;
    g.lineJoin = cc.Graphics.LineJoin.ROUND;
    return g;
}

export function label(parent: cc.Node, text: string, x: number, y: number, size: number, color = cream, width = 500): cc.Label {
    const l = uimanager.createLabel(parent, text, x, y, size > 30 ? size : Math.round(size / 1.22),
        tint(color), width, size + 16);
    l.enableWrapText = false;
    l.node.color = tint(color);
    return l;
}

export function art(parent: cc.Node, path: string, w: number, h: number): cc.Node {
    const n = child(parent, path);
    const sprite = n.addComponent(cc.Sprite);
    sprite.sizeMode = cc.Sprite.SizeMode.CUSTOM;
    sprite.spriteFrame = getSpriteFrame('home', path);
    n.setContentSize(w, h);
    return n;
}

// Graphics 的顶点色不随节点透明度更新，遮罩使用可缓动的纯色精灵。
let shadeFrame: cc.SpriteFrame;
export function shadeNode(parent: cc.Node, name: string): cc.Node {
    if (!shadeFrame) {
        const texture = new cc.Texture2D();
        texture.initWithData(new Uint8Array([25, 24, 52, 255]), cc.Texture2D.PixelFormat.RGBA8888, 1, 1);
        texture.packable = false;
        shadeFrame = new cc.SpriteFrame(texture);
        shadeFrame.addRef();
    }
    const n = child(parent, name);
    const sprite = n.addComponent(cc.Sprite);
    sprite.sizeMode = cc.Sprite.SizeMode.CUSTOM;
    sprite.spriteFrame = shadeFrame;
    n.opacity = 0;
    return n;
}

export function button(n: cc.Node, tap: () => void): void {
    uimanager.addPressButton(n);
    n.on('click', tap);
}

export function rect(g: cc.Graphics, w: number, h: number, r: number, fill: string, x = 0, y = 0, line = '', thickness = 2, alpha = 255): void {
    g.roundRect(x - w / 2, y - h / 2, w, h, r);
    g.fillColor = tint(fill, alpha);
    g.fill();
    if (line) {
        g.strokeColor = tint(line, alpha);
        g.lineWidth = thickness;
        g.stroke();
    }
}

export function dot(g: cc.Graphics, x: number, y: number, r: number, fill: string, alpha = 255): void {
    g.fillColor = tint(fill, alpha);
    g.circle(x, y, r);
    g.fill();
}

export function line(g: cc.Graphics, color: string | cc.Color, width: number, ...points: number[]): void {
    g.strokeColor = typeof color === 'string' ? tint(color) : color;
    g.lineWidth = width;
    g.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]);
    g.stroke();
}

export function sparkle(g: cc.Graphics, x: number, y: number, r: number, fill = gold, alpha = 255): void {
    g.fillColor = tint(fill, alpha);
    g.moveTo(x, y + r);
    g.quadraticCurveTo(x + 1, y + 1, x + r * .86, y);
    g.quadraticCurveTo(x + 1, y - 1, x, y - r);
    g.quadraticCurveTo(x - 1, y - 1, x - r * .86, y);
    g.quadraticCurveTo(x - 1, y + 1, x, y + r);
    g.fill();
}

// 透明手绘店招与下方关号分开，切关时沿用同一张图片。
export function shopSign(parent: cc.Node, level: number): void {
    const sign = child(parent, 'shopSign', 0, 19);
    // 超过三位数时加宽关号牌，至多与店招等宽，特别长的数字由单行标签自适应。
    const width = Math.min(336, 150 + Math.max(0, String(level).length - 3) * 18);
    rect(pen(sign), width, 50, 19, '#416857', 0, -49, cream, 3);
    label(sign, '第 ' + level + ' 关', 0, -54, 27, cream, width - 6);
    art(sign, ASSET_PATHS.home.moodShopSign, 336, 74.5).name = '心情收纳铺';
}

// 透出少量木纹，转动时可以从花朵和缝线看出方向。
export function sortingMat(g: cc.Graphics, radius: number): void {
    dot(g, 0, 0, radius - 4, '#509d90', 208);
    for (const [width, color] of [[9, '#557f6e'], [5, '#fff3d4']] as const) {
        g.circle(0, 0, radius - 4);
        g.strokeColor = tint(color);
        g.lineWidth = width;
        g.stroke();
    }
    const r = radius - 19;
    for (let i = 0; i < 100; i++) {
        const a = i * Math.PI / 50, x = Math.cos(a), y = Math.sin(a);
        if (i % 25 === 0) {
            for (let petal = 0; petal < 6; petal++) {
                const t = petal * Math.PI / 3;
                dot(g, x * r + 7 * Math.cos(t), y * r + 7 * Math.sin(t), 4, cream);
            }
            dot(g, x * r, y * r, 4.5, '#ffc557');
        } else {
            line(g, cream, 3, x * r - 5 * y, y * r + 5 * x, x * r + 5 * y, y * r - 5 * x);
        }
    }
}

export function video(g: cc.Graphics, x: number, y: number, r: number, color = ink): void {
    dot(g, x, y, r, color);
    g.fillColor = tint(cream);
    g.moveTo(x - r * .28, y + r * .5);
    g.lineTo(x + r * .52, y);
    g.lineTo(x - r * .28, y - r * .5);
    g.close();
    g.fill();
}

// 颜色固定配表情。盒子、飞行物、临时孔和实物共享同一画法。
export function face(g: cc.Graphics, c: number, alpha = 255, expression = 0): void {
    const outline = strokes[c];
    rect(g, 62, 62, 16, colors[c], 0, 0, outline, 3.6, alpha);
    const curve = (x: number, y: number, w: number, h: number) => {
        g.strokeColor = tint(ink, alpha);
        g.lineWidth = 3.8;
        g.moveTo(x - w, y);
        g.quadraticCurveTo(x, y + h, x + w, y);
        g.stroke();
    };
    for (const side of [-1, 1]) {
        const x = side * 13;
        line(g, tint(c === 0 || c === 7 ? '#dc5667' : '#ed8580', alpha), 3.8, x * 1.4 - 2, -7, x * 1.4 + 2, -6);
        if (expression === 1) line(g, tint(ink, alpha), 4, x - 5, 4, x + 5, 4);
        else if (expression === 3) curve(x, 3, 5, 10);
        else if (expression === 2) {
            // 睡眼睁开、星星眼、调皮眨眼与大笑。颜色和描边始终不变。
            if ([1, 8, 11].includes(c)) {
                dot(g, x, 6, 5, ink, alpha);
                dot(g, x - 1, 8, 1.8, cream, alpha);
            } else if ([0, 5, 7].includes(c)) sparkle(g, x, 5, 9, ink, alpha);
            else if ([3, 4, 10].includes(c) && side < 0) dot(g, x, 5, 4, ink, alpha);
            else line(g, tint(ink, alpha), 4, x + 4 * side, 11, x - 4 * side, 5, x + 4 * side, 0);
        } else if (c === 10) sparkle(g, x, 5, 8, '#a87140', alpha);
        else if (c === 11) { line(g, tint(ink, alpha), 3.5, x - 5, 5, x + 5, 5); dot(g, x, 1, 2, ink, alpha); }
        else if (c === 0 || c === 2 || (c === 3 && side === 1)) curve(x, 3, 5, 10);
        else if (c === 1 || c === 8) curve(x, 8, 5, -9);
        else if (c === 5) line(g, tint(ink, alpha), 3.6, x + 4 * side, 10, x - 4 * side, 5, x + 4 * side, 1);
        else if (c === 7) {
            dot(g, x - 3, 7, 4, '#b22d5b', alpha);
            dot(g, x + 3, 7, 4, '#b22d5b', alpha);
            line(g, tint('#b22d5b', alpha), 5, x - 4, 6, x, 0, x + 4, 6);
        } else {
            dot(g, x, 5, 3.7, ink, alpha);
            if (c === 9) line(g, tint(ink, alpha), 2.8, x + 5 * side, 15, x - 3 * side, 12);
        }
    }
    if (expression === 1) dot(g, 0, -7, 3, ink, alpha);
    else if (expression === 3) curve(0, -4, 7, -11);
    else if (expression === 2 || c === 0 || c === 5) {
        g.fillColor = tint('#923746', alpha);
        g.moveTo(-8, -4);
        g.lineTo(8, -4);
        g.bezierCurveTo(7, -20, -7, -20, -8, -4);
        g.fill();
        line(g, tint('#ff9f98', alpha), 3, -2, -11, 2, -11);
    } else if (c === 1 || c === 6) dot(g, 0, -8, c === 1 ? 3.5 : 5.6, ink, alpha);
    else if (c === 4) { curve(-4, -5, 4, -7); curve(4, -5, 4, -7); }
    else if (c === 11) dot(g, 0, -8, 4, ink, alpha);
    else if (c === 8) line(g, tint(ink, alpha), 3.4, -5, -7, 5, -7);
    else curve(0, -5, 6, c === 9 ? 7 : -9);
}

export function pinNode(parent: cc.Node, name: string, c: number, x: number, y: number, size: number): cc.Node {
    const n = child(parent, name, x, y, 64, 64);
    face(pen(n), c);
    n.scale = size / 64;
    return n;
}

const papers = ['#79dfc1', '#a4caff', '#ffbc99', '#bfa9f6', '#ffb6cc',
    '#ffe399', '#b6edec', '#bce7ae', '#e3c1fd', '#fff5d6'];

// 退出时淡出整张板，预览转正时保持轮廓连续，只给板面上色并显出孔位。
export function paintPlate(g: cc.Graphics, plate: Plate, selecting: boolean, fade = 1, revealed = 1): void {
    g.clear();
    if (fade <= 0) return;
    const alpha = Math.round(255 * fade);
    const edge = plate.edge;
    g.moveTo(edge[0].x, edge[0].y);
    for (let i = 1; i < edge.length; i++) g.lineTo(edge[i].x, edge[i].y);
    g.close();
    g.strokeColor = tint('#39365e', Math.round(175 * fade));
    g.lineWidth = PLATE_STROKE;
    g.stroke();
    const paper = tint(papers[plate.depth % papers.length], Math.round((plate.depth === 0 ? 225 : 200) * fade));
    g.fillColor = revealed === 1 ? paper : tint('#bcbcc4', Math.round(225 * fade)).lerp(paper, revealed);
    g.fill();
    const rim = tint(selecting ? '#ffdf74' : '#fff9eb', alpha);
    g.strokeColor = revealed === 1 ? rim : tint('#e9e9ef', alpha).lerp(rim, revealed);
    g.lineWidth = selecting ? 8 : 6;
    g.stroke();
    if (!revealed) return;
    const holeAlpha = Math.round(alpha * revealed);
    for (const p of plate.pins) {
        dot(g, p.x, p.y, 15, '#fff9e5', holeAlpha);
        dot(g, p.x, p.y, 12, '#575579', holeAlpha);
    }
}

// 提梁、心情块和编织篮沿分开绘制，落入时只轻轻摇动篮身。
export function moodBasket(parent: cc.Node, colorsInPlay: number[]): cc.Node {
    const n = child(parent, 'moodBasket', 187, 2, 88, 82);
    const brown = '#875047', straw = '#ffce78';
    const handle = pen(n);
    for (const width of [10, 5]) {
        handle.strokeColor = tint(width === 10 ? brown : straw);
        handle.lineWidth = width;
        handle.moveTo(-29, -6);
        handle.bezierCurveTo(-26, 48, 26, 48, 29, -6);
        handle.stroke();
    }
    pinNode(n, 'basketLeft', colorsInPlay[0], -13, 6, 29).angle = 12;
    pinNode(n, 'basketRight', colorsInPlay[1], 14, 4, 29).angle = -9;
    const g = pen(child(n, 'weave'));
    g.moveTo(-36, -5);
    g.lineTo(-29, -28);
    g.quadraticCurveTo(-26, -37, 0, -36);
    g.quadraticCurveTo(26, -37, 29, -28);
    g.lineTo(36, -5);
    g.close();
    g.fillColor = tint(straw);
    g.fill();
    g.strokeColor = tint(brown);
    g.lineWidth = 3;
    g.stroke();
    for (let i = -2; i <= 2; i++) line(g, '#db9454', 3, i * 11, -10, i * 9, -30);
    for (const y of [-15, -24]) line(g, '#e9a256', 3, -26, y, 0, y - 2, 26, y);
    rect(g, 80, 12, 6, '#ffe5a0', 0, -5, brown, 3);
    sparkle(g, 0, -19, 12, cream);
    sparkle(g, 36, 23, 8);
    sparkle(g, -39, 14, 5, cream);
    return n;
}

// 图标在按钮和道具演出中共用同一套线条。
export function toolIcon(n: cc.Node, type: 'hole' | 'clear' | 'melt', disabled = false, alpha = 255): void {
    const g = pen(n);
    g.clear();
    if (type === 'hole') {
        n.angle = 0;
        rect(g, 53, 53, 15, disabled ? '#aaa9a3' : '#f6ae4e', 0, 0, disabled ? '#807f7b' : '#99572e', 4, alpha);
        const mark = tint(disabled ? '#f6f5f1' : cream, alpha);
        line(g, mark, 8, -13, 0, 13, 0);
        line(g, mark, 8, 0, -13, 0, 13);
    } else if (type === 'clear') {
        n.angle = -37;
        const outline = '#835133';
        rect(g, 10, 42, 5, '#c88452', 0, 15, outline, 3.5, alpha);
        g.moveTo(-13, 0);
        g.quadraticCurveTo(-15, -16, -28, -27);
        g.quadraticCurveTo(-5, -37, 27, -27);
        g.quadraticCurveTo(16, -17, 13, 0);
        g.close();
        g.fillColor = tint('#ffcf65', alpha);
        g.fill();
        g.strokeColor = tint(outline, alpha);
        g.lineWidth = 3.5;
        g.stroke();
        line(g, tint('#c6843b', alpha), 3, -10, -29, -6, -18);
        line(g, tint('#c6843b', alpha), 3, 6, -30, 5, -22);
        rect(g, 36, 12, 5, '#6ac8a2', 0, -2, '#3e6e58', 3.5, alpha);
    } else {
        n.angle = -16;
        const plum = '#644568';
        g.moveTo(-10, 24);
        g.lineTo(-10, 10);
        g.lineTo(-27, -17);
        g.quadraticCurveTo(-34, -31, -17, -31);
        g.lineTo(17, -31);
        g.quadraticCurveTo(34, -31, 27, -17);
        g.lineTo(10, 10);
        g.lineTo(10, 24);
        g.close();
        g.fillColor = tint('#fffaf1', alpha);
        g.fill();
        g.strokeColor = tint(plum, alpha);
        g.lineWidth = 3.8;
        g.stroke();
        g.moveTo(-13, -3);
        g.quadraticCurveTo(-2, -10, 14, 0);
        g.lineTo(23, -19);
        g.quadraticCurveTo(27, -26, 16, -26);
        g.lineTo(-16, -26);
        g.quadraticCurveTo(-27, -26, -23, -19);
        g.close();
        g.fillColor = tint('#9772d6', alpha);
        g.fill();
        dot(g, -9, -14, 4, '#fbe8ff', alpha);
        dot(g, 6, -19, 2.6, '#fbe8ff', alpha);
        rect(g, 30, 10, 4, '#cbb1f2', 0, 25, plum, 3.6, alpha);
    }
}
