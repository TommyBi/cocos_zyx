import { ASSET_PATHS } from '../../script/manager/AssetLoader';
import { uimanager } from '../../script/manager/UIManager';
import { art, child, dot, label, line, pen, rect, sparkle, tint } from './NightArt';

export function taskPicture(parent: cc.Node, path: string, x: number, y: number, size: number): cc.Node {
    const node = art(parent, path, size, size);
    node.setPosition(x, y);
    uimanager.fitSpriteFrameInside(node, node.getComponent(cc.Sprite).spriteFrame, size, size);
    return node;
}

export function taskNotebook(note: cc.Node, x: number, y: number, ready: boolean): cc.Node {
    const book = child(note, 'beginnerNotebook', x, y, 60, 74);
    book.angle = 7;
    const g = pen(book);
    const edge = '#754a32';
    rect(g, 57, 61, 8, '#78bca0', 0, -2, edge, 3);
    // 让书签从纸页下缘露出，封面和装订环在两种状态下保持一致。
    g.moveTo(6, -23);
    g.lineTo(6, -38);
    g.lineTo(12, -34);
    g.lineTo(18, -38);
    g.lineTo(18, -23);
    g.close();
    g.fillColor = tint('#f37e5b');
    g.fill();
    g.strokeColor = tint(edge);
    g.lineWidth = 2;
    g.stroke();
    rect(g, 48, 51, 5, '#fff9e5', 0, -1, '#946640', 2);
    for (const x of [-15, 0, 15]) {
        dot(g, x, 19, 4.5, edge);
        rect(g, 6, 16, 3, '#ffcf67', x, 27, edge, 2.5);
    }
    if (ready) {
        const check = pen(child(book, 'notebookCheck'));
        line(check, '#246746', 10, -14, -4, -5, -14, 15, 8);
        line(check, '#43ba72', 6, -14, -4, -5, -14, 15, 8);
    } else {
        for (const y of [7, -4, -15]) {
            dot(g, -14, y, 2.8, '#e87853');
            line(g, '#987154', 3, -6, y, y === -15 ? 8 : 15, y);
        }
    }
    return book;
}

/** 数字跟随轨道居中，短进度也按实际比例填充，不挤占标题或奖励区。 */
export function progressBar(parent: cc.Node, name: string, x: number, y: number, w: number, h: number,
    current: number, total: number, prefix = '', claimed = false): cc.Node {
    const track = child(parent, name + 'Track', x, y, w, h);
    const amount = total > 0 ? w * Math.min(1, Math.max(0, current / total)) : 0;
    const complete = amount === w;
    rect(pen(track), w, h, h / 2, '#eedfc4', 0, 0, claimed ? '#a3b69e' : complete ? '#45926e' : '#cfae82', 2);
    const fill = child(track, name + 'Fill', (amount - w) / 2, 0, amount, h);
    const color = claimed ? '#bdd5b7' : '#88d5a6';
    if (amount > 0 && amount < h) {
        // 例如 2/500 只填到左端圆弧的一小段，避免细长矩形越出轨道。
        const g = pen(fill), r = h / 2;
        const angle = Math.acos((amount - r) / r);
        g.arc(r - amount / 2, 0, r, angle, 2 * Math.PI - angle, true);
        g.close();
        g.fillColor = tint(color);
        g.fill();
    } else if (amount) rect(pen(fill), amount, h, h / 2, color);
    const text = label(track, prefix + current + '/' + total, 0, 0, h < 38 ? 25 : 27,
        complete ? '#19563c' : '#503e31', w - 12);
    text.node.name = name + 'Progress';
    return track;
}

/** 奖励数量贴在右下角，轻叠豆子的下沿，给叶芽和表情留出空间。 */
export function rewardTile(parent: cc.Node, name: string, x: number, y: number, w: number,
    beans: number, claimed = false): void {
    const tile = child(parent, name, x, y, w, w);
    const g = pen(tile);
    rect(g, w, w, w * .21, claimed ? '#edf1de' : '#fff9e0', 0, 0, claimed ? '#a4b79e' : '#d08a3e', 2.5);
    rect(g, w - 8, w - 8, w * .16, claimed ? '#ebefdf' : '#ffe5a1');
    const bean = taskPicture(tile, ASSET_PATHS.home.taskBean, 0, 0, w * .78);
    if (!claimed) {
        sparkle(g, -w * .34, w * .26, w * .085, '#fffef3');
        sparkle(g, w * .34, w * .14, w * .07, '#fffef3');
    } else bean.opacity = 150;

    const size = Math.max(19, Math.round(w * .26));
    const bw = Math.round(size * 1.88), bh = Math.round(size * 1.2);
    const overhang = Math.round(w * .04);
    const badge = child(tile, 'rewardBadge', (w - bw) / 2 + overhang, (bh - w) / 2 - overhang, bw, bh);
    rect(pen(badge), bw, bh, bh * .29, claimed ? '#637865' : '#70402f', 0, 0, '#fff9e5', 2);
    // 数量比正文字号小，沿用同一套字库等比缩放。
    const count = label(badge, '×' + beans, 0, 0, 32, '#fffbed', 56);
    count.node.scale = size / 32;
}

/** 纸包装和蝴蝶结，作为领取操作的尾图标。 */
export function giftIcon(parent: cc.Node, x: number, y: number): void {
    const g = pen(child(parent, 'giftIcon', x, y));
    const edge = '#8d4931';
    for (const side of [-1, 1]) {
        g.moveTo(0, 7);
        g.bezierCurveTo(side * 6, 22, side * 19, 13, side * 9, 7);
        g.close();
        g.fillColor = tint('#ff8764');
        g.fill();
        g.lineWidth = 2;
        g.strokeColor = tint(edge);
        g.stroke();
    }
    rect(g, 25, 19, 3, '#fff1b6', 0, -5, edge, 2);
    rect(g, 30, 8, 2, '#fff6d4', 0, 5, edge, 2);
    rect(g, 6, 23, 1, '#df6444', 0, -2);
}
