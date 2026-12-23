import { cloudService, NightRank } from '../../script/manager/CloudService';
import { formatDisplayNickname } from '../../script/manager/UIManager';
import { createAvatarFrame } from '../../script/zyxGame/MoodArt';
import { button, child, cream, dot, face, label, line, pen, rect, shadeNode, sparkle, tint } from './NightArt';

const brown = '#654536', green = '#346957', paper = '#fff9e9', muted = '#8d6b53';
const medal = [
    { fill: '#ffce5f', edge: '#b17024', card: '#ffe9a9', ribbon: '#cf6846' },
    { fill: '#d5e5ea', edge: '#627f91', card: '#e1eff0', ribbon: '#619aaa' },
    { fill: '#efa976', edge: '#a45f3e', card: '#ffdfc5', ribbon: '#bb7356' },
];

function portrait(parent: cc.Node, entry: NightRank, x: number, y: number, size: number): void {
    createAvatarFrame(parent, 'nightRankAvatar', x, y, size, entry.avatarUrl, entry.footprintStars);
}

function badge(parent: cc.Node, rank: number, x: number, y: number): void {
    const n = child(parent, 'rankMedal', x, y), g = pen(n), colors = medal[rank - 1];
    for (const side of [-1, 1]) {
        g.moveTo(0, -12);
        g.lineTo(side * 14, -10);
        g.lineTo(side * 20, -34);
        g.lineTo(side * 11, -30);
        g.lineTo(side * 5, -37);
        g.close();
        g.fillColor = tint(colors.ribbon);
        g.fill();
    }
    dot(g, 0, 0, 25, paper);
    dot(g, 0, 0, 23, colors.edge);
    dot(g, 0, 0, 21, colors.fill);
    g.circle(0, 0, 17);
    g.strokeColor = tint(paper);
    g.lineWidth = 1.6;
    g.stroke();
    label(n, String(rank), 0, 1, 27, brown, 34);
}

const nameOf = (entry: NightRank) => formatDisplayNickname(entry.nickname) || '收纳达人';
const progress = (entry: NightRank) => entry.level ? '第 ' + entry.level + ' 关' : '暂未通关';

function podium(parent: cc.Node, entry: NightRank, rank: number, base: number): void {
    const win = rank === 1, x = win ? 0 : rank === 2 ? -205 : 205;
    const card = child(parent, entry ? 'nightRankRow-' + rank : 'vacancy-' + rank, x, base);
    const g = pen(card), colors = medal[rank - 1], h = win ? 182 : 151;
    const size = win ? 116 : 102;
    rect(g, 194, h, 22, entry ? colors.card : '#f9eed6', 0, h / 2, entry ? colors.edge : '#e1caa4', 2);
    if (entry) {
        portrait(card, entry, 0, h, size);
        if (win) {
            sparkle(g, -78, h + 23, 12, '#efa63f');
            sparkle(g, 77, h + 16, 9, '#efa63f');
        }
    } else {
        dot(g, 0, h, 43, '#ebdbbd');
        label(card, '?', 0, h, 38, paper, 70);
    }
    // 保留收纳铺的圆章，靠右挂在框边，避开相框底部的足迹星数。
    badge(card, rank, entry ? size / 2 + 11 : 43, h - (win ? 22 : 18));
    label(card, entry ? nameOf(entry) : '虚位以待', 0, win ? 91 : 74, 25, entry ? brown : muted, 177);
    if (entry) {
        const wide = entry.level > 999999;
        rect(g, 174, 45, 19, paper, 0, win ? 41 : 32);
        label(card, progress(entry), 0, win ? 41 : 32, wide ? 22 : 26, green, 164);
    }
}

function rankings(panel: cc.Node, entries: NightRank[], top: number, bottom: number): void {
    // 常规竖屏首屏展示六行，木框上下各留 5 像素。
    const height = top - bottom, rowHeight = 88, gap = 9, pitch = rowHeight + gap;
    const view = child(panel, 'nightRankScroll', 0, (top + bottom) / 2, 614, height);
    view.addComponent(cc.Mask);
    const content = child(view, 'nightRankContent', 0, height / 2, 614, Math.max(height, pitch * entries.length - gap));
    content.setAnchorPoint(.5, 1);
    const scroll = view.addComponent(cc.ScrollView);
    scroll.horizontal = false;
    scroll.vertical = true;
    scroll.elastic = false;
    scroll.content = content;
    const rows = entries.map((entry, i) => {
        const row = child(content, 'nightRankRow-' + entry.rank, 0, -rowHeight / 2 - pitch * i, 602, rowHeight);
        const g = pen(row);
        rect(g, 602, rowHeight - 2, 18, entry.isSelf ? '#d1ebd4' : '#fffdf4', 0, 0, entry.isSelf ? '#75a987' : '#ecd4ad', 2);
        label(row, String(entry.rank), -265, 0, 27, muted, 64);
        const nick = label(row, nameOf(entry), -143, 0, 26, brown, 202);
        nick.node.setAnchorPoint(0, .5);
        nick.horizontalAlign = cc.Label.HorizontalAlign.LEFT;
        const stage = label(row, progress(entry), 278, 0, 27, green, 208);
        stage.node.setAnchorPoint(1, .5);
        stage.horizontalAlign = cc.Label.HorizontalAlign.RIGHT;
        return row;
    });
    // 只为可见行和相邻行请求头像，快速滚动不会重复提交同一行。
    const refresh = () => {
        const from = Math.floor((content.y - height / 2) / pitch);
        const end = Math.min(rows.length, from + Math.ceil(height / pitch) + 2);
        for (let i = Math.max(0, from - 1); i < end; i++) {
            if (!rows[i].getChildByName('nightRankAvatar')) portrait(rows[i], entries[i], -192, 0, 72);
        }
    };
    content.on(cc.Node.EventType.POSITION_CHANGED, refresh);
    refresh();
}

function showResult(panel: cc.Node, list: NightRank[], self: NightRank): void {
    const top = panel.height / 2;
    const footer = child(panel, 'nightRankSelf', 0, -top + 85, 612, 111);
    rect(pen(footer), 612, 111, 23, green);
    portrait(footer, self, -244, 0, 82);
    label(footer, '我的排名', -91, 23, 23, '#f2e8c6', 195);
    label(footer, self.rank ? '第 ' + self.rank + ' 名' : '尚未上榜', -91, -19, 30, paper, 208);
    line(pen(footer), '#85ac92', 2, 38, -30, 38, 30);
    label(footer, '最高通关', 169, 23, 23, '#f2e8c6', 206);
    label(footer, progress(self), 169, -19, 30, '#ffe39b', 243);
    const base = top - 375;
    if (list.length) {
        for (const rank of [2, 1, 3]) podium(panel, list.find(e => e.rank === rank), rank, base);
        const remaining = list.filter(e => e.rank > 3);
        if (remaining.length) {
            label(panel, '名次', -265, base - 34, 22, muted, 80);
            label(panel, '昵称', -114, base - 34, 22, muted, 108);
            label(panel, '最高通关', 224, base - 34, 22, muted, 144);
            rankings(panel, remaining, base - 62, -top + 160);
            return;
        }
    }
    const empty = child(panel, 'nightRankEmpty', 0, list.length ? (base - top + 160) / 2 : 0);
    for (const side of [-1, 0, 1]) {
        const tile = child(empty, 'mood', side * 75, side ? 38 : 55);
        tile.angle = -side * 12;
        face(pen(tile), [1, 7, 4][side + 1]);
    }
    label(empty, list.length ? '还有位置，等你来挑战' : '还没有人上榜', 0, -41, 31, brown, 500);
    if (!list.length) label(empty, '通过第一关就能上榜', 0, -95, 26, green, 500);
}

function shop(panel: cc.Node): void {
    const top = panel.height / 2, g = pen(panel);
    rect(g, 668, panel.height, 42, '#dbac76', 0, 0, '#926744', 4);
    rect(g, 646, panel.height - 20, 34, '#fff3db', 0, 0, '#fffadf', 4);
    for (let i = 0; i < 11; i++) {
        const x = (i - 5) * 57, color = i % 2 ? '#ffeabe' : '#88bfa2';
        dot(g, x, top - 65, 28.5, i % 2 ? '#efd6a7' : '#6fa689');
        dot(g, x, top - 62, 28.5, color);
        rect(g, 57, 55, i === 0 || i === 10 ? 12 : 1, color, x, top - 42);
    }
    rect(g, 411, 85, 30, '#cb9256', 0, top - 70, '#975f36', 3);
    rect(g, 405, 78, 28, '#ffe2ab', 0, top - 66, '#fff2ce', 3);
    for (const x of [-170, 170]) dot(g, x, top - 66, 5.5, '#ad7545');
    label(panel, '收纳排行榜', 0, top - 66, 45, brown, 325);
}

export function showNightLeaderboard(parent: cc.Node, onClose: () => void): void {
    const width = parent.width || 750, height = parent.height || cc.winSize.height;
    const root = child(parent, 'nightRankPopup', 0, 0, width, height);
    root.zIndex = 500;
    root.addComponent(cc.BlockInputEvents);
    const shade = shadeNode(root, 'nightRankShade');
    shade.setContentSize(width, height);
    shade.opacity = 155;
    const panel = child(root, 'nightRankPanel', 0, 0, 668, Math.max(880, Math.min(1170, height - 120)));
    panel.scale = Math.min(1, (width - 32) / 668, (height - 48) / panel.height);
    shop(panel);
    const close = child(panel, 'nightRankClose', 273, panel.height / 2 - 65, 88, 88);
    const g = pen(close);
    dot(g, 0, 0, 36, '#995c45');
    dot(g, 0, 0, 33, cream);
    for (const side of [-1, 1]) line(g, brown, 5, -12, 12 * side, 12, -12 * side);
    button(close, () => {
        if (!cc.isValid(root, true)) return;
        root.destroy();
        onClose();
    });

    const load = async () => {
        const loading = child(panel, 'nightRankLoading');
        label(loading, '正在加载…', 0, 0, 28, green);
        try {
            const result = await cloudService.getNightLeaderboard();
            if (!cc.isValid(root, true)) return;
            if (!Array.isArray(result?.list) || !result.self) throw Error('排行榜未返回');
            showResult(panel, result.list.slice(0, 50), result.self);
        } catch (_) {
            if (!cc.isValid(root, true)) return;
            const failure = child(panel, 'nightRankError');
            label(failure, '排行榜加载失败', 0, 50, 30, brown);
            const retry = child(failure, 'nightRankRetry', 0, -39, 220, 72);
            rect(pen(retry), 220, 72, 26, green);
            label(retry, '重新加载', 0, 0, 29, cream, 195);
            button(retry, () => {
                if (!cc.isValid(failure, true)) return;
                failure.destroy();
                void load();
            });
        } finally {
            if (cc.isValid(loading, true)) loading.destroy();
        }
    };
    void load();
}
