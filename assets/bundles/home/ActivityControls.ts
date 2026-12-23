import { BUTTON_COLORS, BUTTON_TEXT_COLOR, uimanager } from '../../script/manager/UIManager';
import { createPauseGlyph, decorateActionButton, decorateSettingsActionButton } from '../../script/zyxGame/GlyphFactory';
import { child, label, pen, rect, tint, video } from './NightArt';

// 面板、横幅各缓存一张透明圆角模板。遮罩裁掉贴图的直角，外面的矢量描线保留完整。
const stencils: { [shape: string]: cc.SpriteFrame } = {};
export function roundedClip(node: cc.Node, radius: number): void {
    const w = node.width, h = node.height;
    const key = [w, h, radius].join('/');
    if (!stencils[key]) {
        const cols = Math.ceil(w / 2), rows = Math.ceil(h / 2);
        const pixels = new Uint8Array(cols * rows * 4);
        pixels.fill(255);
        // 只有角落需要计算透明度。
        for (let y = 0; y < radius * rows / h; y++) {
            for (let x = 0; x < radius * cols / w; x++) {
                const d = Math.hypot(radius - (x + .5) * w / cols, radius - (y + .5) * h / rows);
                const alpha = Math.max(0, Math.min(255, (radius - d + 1) * 127.5));
                for (const row of [y, rows - 1 - y]) for (const col of [x, cols - 1 - x]) {
                    pixels[4 * (row * cols + col) + 3] = alpha;
                }
            }
        }
        const texture = new cc.Texture2D();
        texture.initWithData(pixels, cc.Texture2D.PixelFormat.RGBA8888, cols, rows);
        texture.packable = false;
        stencils[key] = new cc.SpriteFrame(texture);
        stencils[key].addRef();
    }
    const mask = node.addComponent(cc.Mask);
    mask.type = cc.Mask.Type.IMAGE_STENCIL;
    mask.spriteFrame = stencils[key];
    mask.alphaThreshold = .5;
}

export function outline(parent: cc.Node, radius: number, color: string, strength: number): void {
    const g = pen(child(parent, 'paperEdge'));
    g.roundRect(-parent.width / 2, -parent.height / 2, parent.width, parent.height, radius);
    g.strokeColor = tint(color);
    g.lineWidth = strength;
    g.stroke();
}

// 卡片保持原尺寸和点击范围。按下时只有键面、文字和箭头一起下沉。
export function bannerAction(card: cc.Node, name: string, title: string): void {
    const w = 190, h = 64, lift = 9;
    const base = child(card, 'actionBase', card.width / 2 - w / 2 - 19, -card.height / 2 + h / 2 + 21, w, h);
    const g = pen(base);
    rect(g, w + 19, h + 18, 32, '#754328', 0, -4, '', 0, 37);
    rect(g, w + 12, h + 13, 29, '#754328', 0, -4, '', 0, 65);
    rect(g, w + 10, h + lift + 10, 29, '#fff4d7', 0, lift / 2, '#985d35', 2);
    rect(g, w, h + lift, 24, '#347556', 0, lift / 2, '#356445', 2.5);

    const face = child(base, name, 0, lift, w, h);
    const paper = pen(face);
    rect(paper, w, h, 24, '#bdf1bb', 0, 0, '#356445', 2.5);
    rect(paper, w - 4, h - 7, 21, '#82d798', 0, -2);
    const ink = '#403428';
    label(face, title, -14, 0, 30, ink, 130);
    // 入口用与文字同色的弧形右箭头，和视频播放图标区分开。
    paper.strokeColor = tint(ink);
    paper.lineWidth = 5;
    paper.moveTo(60, 9.5);
    paper.quadraticCurveTo(67, 5.5, 70, 0);
    paper.quadraticCurveTo(67, -5.5, 60, -9.5);
    paper.stroke();

    const press = (down: boolean) => {
        cc.Tween.stopAllByTarget(face);
        cc.tween(face).to(down ? .065 : .12, { y: down ? 1 : lift }, { easing: 'quadOut' }).start();
    };
    card.on(cc.Node.EventType.TOUCH_START, () => press(true));
    card.on(cc.Node.EventType.TOUCH_END, () => press(false));
    card.on(cc.Node.EventType.TOUCH_CANCEL, () => press(false));
}

// 布拉手从木框左边露出。点按时只有布面向框内收，热区保持不动。
export function drawerHandle(panel: cc.Node, dismiss: () => void): void {
    const handle = child(panel, 'closeActivities', -panel.width / 2 - 34, 0, 104, 134);
    handle.zIndex = 30;
    const clip = child(handle, 'tabClip', -8, 0, 82, 148);
    clip.addComponent(cc.Mask).type = cc.Mask.Type.RECT;
    const tab = child(clip, 'pullTab');
    const g = pen(tab);
    rect(g, 122, 120, 43, '#482d25', 35, -4, '', 0, 50);
    rect(g, 114, 114, 39, '#fff2d5', 35, 0, '#a5734d', 3);
    rect(g, 102, 102, 33, '#72b89a', 35, 0, '#386c57', 3);

    // 沿弧边缝一圈短线，呼应收纳铺的布垫。
    g.strokeColor = tint('#e6f4cd');
    g.lineWidth = 2.4;
    for (const side of [-1, 1]) {
        for (const x of [12, 26]) {
            g.moveTo(x, side * 43);
            g.lineTo(x + 7, side * 43);
        }
        g.moveTo(0, side * 36);
        g.quadraticCurveTo(-3, side * 33, -5, side * 29);
        g.moveTo(-8, side * 20);
        g.lineTo(-8, side * 13);
    }
    g.moveTo(-8, 4);
    g.lineTo(-8, -4);
    g.stroke();

    // 圆头折角沿抽屉收起的方向。深色细边保留小屏幕上的对比度。
    for (const width of [15, 10]) {
        g.strokeColor = tint(width === 15 ? '#356a53' : '#fff8df');
        g.lineWidth = width;
        g.moveTo(8, 17);
        g.quadraticCurveTo(17, 10, 23, 2);
        g.quadraticCurveTo(24.5, 0, 23, -2);
        g.quadraticCurveTo(17, -10, 8, -17);
        g.stroke();
    }

    handle.addComponent(cc.Button).transition = cc.Button.Transition.NONE;
    const press = (down: boolean) => {
        cc.Tween.stopAllByTarget(tab);
        cc.tween(tab).to(down ? .08 : .14, { x: down ? 6 : 0 }, { easing: 'quadOut' }).start();
    };
    handle.on(cc.Node.EventType.TOUCH_START, () => press(true));
    handle.on(cc.Node.EventType.TOUCH_CANCEL, () => press(false));
    handle.on(cc.Node.EventType.TOUCH_END, () => press(false));
    handle.on('click', dismiss);
}

type Action = 'play' | 'video' | 'back' | 'restart' | 'pause' | 'rank';

function trophy(parent: cc.Node): void {
    const g = pen(child(parent, 'rankCup', 0, 2));
    const edge = '#7e512d', brass = '#ffcf61';
    // 两侧杯耳先画，杯身盖住连接处，让小屏上轮廓保持完整。
    for (const side of [-1, 1]) {
        for (const width of [8, 3.5]) {
            g.strokeColor = tint(width === 8 ? edge : brass);
            g.lineWidth = width;
            g.moveTo(15 * side, 16);
            g.lineTo(26 * side, 16);
            g.quadraticCurveTo(27 * side, -1, 10 * side, -3);
            g.stroke();
        }
    }
    rect(g, 9, 16, 3, brass, 0, -14, edge, 3);
    rect(g, 30, 8, 4, brass, 0, -23, edge, 3);
    g.moveTo(-18, 20);
    g.bezierCurveTo(-18, -20, 18, -20, 18, 20);
    g.close();
    g.fillColor = tint('#ffe28a');
    g.fill();
    g.lineWidth = 3;
    g.strokeColor = tint(edge);
    g.stroke();
    rect(g, 41, 7, 3.5, brass, 0, 21, edge, 3);
    for (let i = 0; i < 10; i++) {
        const a = Math.PI * i / 5, r = i % 2 ? 3.8 : 8.7;
        if (i === 0) g.moveTo(0, 6 + r);
        else g.lineTo(r * Math.sin(a), 6 + r * Math.cos(a));
    }
    g.close();
    g.fillColor = tint('#bc6d32');
    g.fill();
}

// 统一操作色和图标。阴影沿圆角向四周扩散，独立于点击热区，横幅只由整张卡片接收点击。
export function activityControl(parent: cc.Node, name: string, x: number, y: number, width: number,
    height: number, icon: Action, title = '', fontSize = 30, showGlyph = true): cc.Node {
    const node = child(parent, name, x, y, width, height);
    const color = icon === 'play' || icon === 'video' || icon === 'rank' ? BUTTON_COLORS.green :
        icon === 'restart' ? BUTTON_COLORS.yellow : BUTTON_COLORS.red;
    const radius = 20;
    const g = pen(node);
    for (const pad of [9, 6, 3]) {
        g.fillColor = new cc.Color(74, 40, 45, pad === 9 ? 15 : pad === 6 ? 26 : 52);
        g.roundRect(-width / 2 - pad, -height / 2 - pad - 2, width + pad * 2, height + pad * 2, radius + pad);
        g.fill();
    }
    g.fillColor = tint('#fff6de');
    g.roundRect(-width / 2 - 3, -height / 2 - 4, width + 6, height + 6, radius + 3);
    g.fill();
    uimanager.drawButtonSurface(child(node, 'paperFace'), width, height, color, radius, true);
    if (icon === 'pause') createPauseGlyph(node, 0, 1, .86);
    else if (icon === 'rank') trophy(node);
    else {
        const text = uimanager.createLabel(node, title, 0, 2, fontSize, BUTTON_TEXT_COLOR, width - 16, height - 8);
        text.fontSize = fontSize;
        text.lineHeight = fontSize + 8;
        if (!showGlyph) return node;
        if (icon === 'video') {
            text.node.x = -20;
            video(pen(child(node, 'videoGlyph', 37, 2)), 0, 0, 16);
        } else if (icon === 'play') decorateSettingsActionButton(node, 'play');
        else decorateActionButton(node, icon, fontSize);
    }
    return node;
}
