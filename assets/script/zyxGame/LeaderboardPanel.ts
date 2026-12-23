import { BUTTON_COLORS, BUTTON_TEXT_COLOR, formatDisplayNickname, uimanager } from '../manager/UIManager';
import { cloudService, LeaderboardEntry, LeaderboardResult, LeaderboardType } from '../manager/CloudService';
import { footprintStar, createAvatarFrame, createMoodBeanMascot } from './MoodArt';
import HomeFriendRanking from './HomeFriendRanking';
import { ASSET_PATHS, getSpriteFrame, prepareFeature } from '../manager/AssetLoader';

const LIST_WIDTH = 584;
const MEDAL_HEIGHT = 74;
// 为放大的奖章预留纵向空间，同时保留榜单可见行数。
const PODIUM_BOTTOM = 458;
const ROW_HEIGHT = 82;
const ROW_GAP = 10;
// 四条完整记录与半条下一记录，明确提示列表可以继续滑动。
const LIST_HEIGHT = ROW_HEIGHT * 4.5 + ROW_GAP * 4;
const GOLD = new cc.Color(248, 205, 103);
const LEAF = new cc.Color(190, 218, 139);
const CREAM = new cc.Color(255, 248, 228);
let leaderboardOpening = false;

/** 全服积分与微信好友最高分。好友资料留在开放数据域。 */
export async function showLeaderboardPanel(ensureProfile: () => Promise<void>, authorizeProfile: () => Promise<any>, showsStars: () => boolean): Promise<void> {
    if (leaderboardOpening) return;
    leaderboardOpening = true;
    try {
        await ensureProfile();
        await authorizeProfile();
        await prepareFeature('leaderboard');
        await renderLeaderboard(showsStars());
    } catch (error) {
        uimanager.showToast('排行榜连接中，请稍后重试');
    } finally {
        leaderboardOpening = false;
    }
}

async function renderLeaderboard(showsStars: boolean): Promise<void> {
    let root: cc.Node = null;
    let body: cc.Node = null;
    type Tab = 'power' | 'friends' | 'stars';
    const types: Tab[] = showsStars ? ['power', 'friends', 'stars'] : ['power', 'friends'];
    const pitch = LIST_WIDTH / types.length, tabWidth = pitch - 7;
    let selected: Tab = null;
    let requestId = 0;
    let top = 0;
    const tabs: { type: Tab; node: cc.Node }[] = [];
    const clearBody = (): void => {
        body.children.slice().forEach(child => child.destroy());
        body.removeAllChildren();
    };
    const select = async (type: Tab, retry: boolean = false): Promise<void> => {
        if (selected === type && !retry) return;
        selected = type;
        const id = ++requestId;
        tabs.forEach(tab => {
            const active = tab.type === type;
            const fill = active ? (type === 'friends' ? LEAF : GOLD) : new cc.Color(255, 239, 206);
            uimanager.drawRect(tab.node, tabWidth, 70, fill, 18);
            if (active) uimanager.drawButtonSurface(tab.node, tabWidth, 70, fill, 18);
        });
        clearBody();
        if (type === 'friends') {
            body.name = 'leaderboardBody_friends';
            const friends = new cc.Node('friendLeaderboard');
            friends.setContentSize(LIST_WIDTH, Math.max(410, top * 2 - 192));
            friends.y = -65;
            friends.addComponent(HomeFriendRanking).showsStars = showsStars;
            body.addChild(friends);
            return;
        }
        text(body, '正在查看排行榜…', 0, top - 380, 24, 480, 42).node.name = 'leaderboardLoading';
        try {
            const result = await cloudService.getLeaderboard(type);
            // 关闭或快速切换后，迟到的响应不能覆盖当前页签。
            if (!cc.isValid(root, true) || selected !== type || id !== requestId) return;
            clearBody();
            body.name = 'leaderboardBody_' + type;
            if (result.entries.length) {
                createPodium(body, root, result.entries.slice(0, 3), top, type);
                createEntryList(body, result, top - PODIUM_BOTTOM - 48 - LIST_HEIGHT / 2, type);
            } else {
                createMoodBeanMascot(body, 0, top - 320, 110);
                text(body, type === 'stars' ? '点亮第一件城市场景元素，就能登上足迹榜' : '暂无排行，快来挑战', 0, top - 425, 24, 480, 42);
            }
            createSelfItem(body, result, -top + 76, type);
        } catch (error) {
            if (!cc.isValid(root, true) || selected !== type || id !== requestId) return;
            clearBody();
            text(body, '排行榜暂时没有连接上', 0, top - 355, 24, 480, 42);
            uimanager.createButton(body, '重新查看', 0, top - 430, 230, 64, BUTTON_COLORS.green,
                () => { void select(type, true); });
        }
    };
    root = uimanager.showModal('排行榜', '', [], panel => {
        top = panel.height / 2;
        for (const name of ['modalTitleShadow', 'modalTitlePlate']) {
            const oldTitle = panel.getChildByName(name);
            if (oldTitle) { oldTitle.removeFromParent(); oldTitle.destroy(); }
        }
        const title = art(panel, 'leaderboardTitle', ASSET_PATHS.home.leaderboardTitle, 420, 140, 0, top - 4);
        title.addComponent(cc.BlockInputEvents);
        // 依据奖杯右侧牌匾的可用区域对齐，并补偿圆体的视觉基线。
        text(title, '排行榜', 34, 0, 44, 246, 54).node.name = 'leaderboardTitleText';
        const track = uimanager.createRect(panel, 'leaderboardTabs', LIST_WIDTH, 80,
            new cc.Color(228, 193, 137), 255, 22, 0, top - 100);
        track.addComponent(cc.BlockInputEvents);
        for (const type of types) {
            const tab = uimanager.createRect(track, 'leaderboardTab_' + type, tabWidth, 70,
                CREAM, 255, 18, (types.indexOf(type) + .5) * pitch - LIST_WIDTH / 2, 2);
            uimanager.addPressButton(tab);
            const caption = text(tab, type === 'power' ? '积分榜' : type === 'stars' ? '足迹榜' : '开心榜', 0, 0, 25, 160, 46);
            caption.overflow = cc.Label.Overflow.NONE;
            uimanager.applyTypography(caption);
            (caption as any)._forceUpdateRenderData();
            const iconSize = 46, gap = 10;
            const iconX = -(caption.node.width + gap) / 2;
            caption.node.x = (iconSize + gap) / 2;
            if (type === 'friends') createMoodBeanMascot(tab, iconX, 0, iconSize);
            else if (type === 'stars') footprintStar(tab, iconX, 0, iconSize);
            else createTrophy(tab, iconX, 0, iconSize);
            tab.on(cc.Node.EventType.TOUCH_END, () => { void select(type); });
            tabs.push({ type, node: tab });
        }
        body = new cc.Node('leaderboardBody');
        panel.addChild(body);
    }, 780, false, true, 640, {
        closeOnBlank: true,
        onDismiss: () => { ++requestId; selected = null; },
    });
    await select('power');
}

function text(parent: cc.Node, value: string, x: number, y: number, size: number,
    width: number, height: number = 40, nickname: boolean = false): cc.Label {
    const label = uimanager.createLabel(parent, value, x, y, size, BUTTON_TEXT_COLOR, width, height);
    label.enableWrapText = false;
    uimanager.applyTypography(label);
    if (nickname) label.node.name = 'leaderNickname';
    return label;
}

function number(value: number): string {
    return String(Math.max(0, Math.floor(value || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function art(parent: cc.Node, name: string, path: string, width: number, height: number,
    x: number, y: number): cc.Node {
    const node = new cc.Node(name);
    parent.addChild(node);
    node.setPosition(x, y);
    const sprite = node.addComponent(cc.Sprite);
    sprite.sizeMode = cc.Sprite.SizeMode.CUSTOM;
    sprite.trim = false;
    sprite.spriteFrame = getSpriteFrame('home', path);
    node.setContentSize(width, height);
    return node;
}

function createTrophy(parent: cc.Node, x: number, y: number, size: number): void {
    const node = art(parent, 'leaderboardTrophy', ASSET_PATHS.home.rankEntry, size, size, x, y);
    node.getComponent(cc.Sprite).trim = true;
    const frame = node.getComponent(cc.Sprite).spriteFrame;
    uimanager.fitSpriteFrameInside(node, frame, size, size);
}

/** 图标与数字按实际文字宽度排在一起，短数字也不会留下空列。 */
function createValue(parent: cc.Node, value: number, type: LeaderboardType, x: number, y: number,
    size: number, maxWidth: number, rightAligned: boolean = false, maxHeight: number = Infinity): cc.Node {
    const group = new cc.Node('leaderboardValue');
    parent.addChild(group);
    group.setContentSize(1, size + 12);
    group.setAnchorPoint(rightAligned ? 1 : 0.5, 0.5);
    group.setPosition(x, y);
    const layout = group.addComponent(cc.Layout);
    layout.type = cc.Layout.Type.HORIZONTAL;
    layout.resizeMode = cc.Layout.ResizeMode.CONTAINER;
    layout.spacingX = 6;
    if (type === 'stars') footprintStar(group, 0, 0, size * .91);
    if (type === 'beans') {
        const icon = new cc.Node('valueBean');
        icon.setContentSize(size * 0.85, size + 8);
        group.addChild(icon);
        createMoodBeanMascot(icon, 0, 0, size * 0.85);
    }
    const label = text(group, number(value), 0, 0, size, 1, size + 12);
    label.overflow = cc.Label.Overflow.NONE;
    uimanager.applyTypography(label);
    label.horizontalAlign = cc.Label.HorizontalAlign.LEFT;
    const fit = (): void => {
        if (!cc.isValid(group, true)) return;
        layout.updateLayout();
        group.scale = Math.min(1, maxWidth / Math.max(1, group.width), maxHeight / Math.max(1, group.height));
    };
    label.node.on(cc.Node.EventType.SIZE_CHANGED, fit);
    fit();
    return group;
}

/** 每座领奖台从上到下分别留出名次、相纸、成绩和昵称的位置。 */
function createPodium(parent: cc.Node, modal: cc.Node, entries: LeaderboardEntry[], top: number, type: LeaderboardType): void {
    const stages = [ASSET_PATHS.home.leaderboardGold, ASSET_PATHS.home.leaderboardSilver, ASSET_PATHS.home.leaderboardBronze];
    const medals = [ASSET_PATHS.home.medalGold, ASSET_PATHS.home.medalSilver, ASSET_PATHS.home.medalBronze];
    entries.forEach((entry, index) => {
        const width = index === 0 ? 208 : 184;
        const height = width * 233 / 384;
        const tier = entry.rank - 1;
        const podium = art(parent, 'leaderPodium_' + index, stages[tier] || stages[index],
            width, height, [0, -190, 190][index], top - PODIUM_BOTTOM + height / 2);
        const py = (pixel: number) => height * (.5 - pixel / 233);
        // 绶带两端压进椭圆台面，中心的接触影补足纸边的弧度。
        const size = width * .56;
        const seat = py(69);
        const shadow = new cc.Node('portraitContact');
        podium.addChild(shadow);
        shadow.y = seat + 1;
        const pen = shadow.addComponent(cc.Graphics);
        pen.fillColor = new cc.Color(107, 72, 45, 57);
        pen.ellipse(0, 0, size * .43, 3);
        pen.fill();
        const frame = createAvatarFrame(podium, 'leaderAvatarFrame', 0, seat + (size + 6) / 2,
            size, entry.avatarUrl, entry.footprintStars);
        const badge = art(podium, 'rankRibbon', medals[tier] || medals[index], 64, MEDAL_HEIGHT, 0, 0);
        text(badge, String(entry.rank), 0, 6, 34, 40, 42);
        const positionBadge = () => {
            const unitsPerPixel = cc.winSize.height / cc.view.getFrameSize().height / modal.scaleY;
            badge.y = frame.y + frame.height / 2 + 10 * unitsPerPixel + badge.height / 2;
        };
        positionBadge();
        modal.on(cc.Node.EventType.SIZE_CHANGED, positionBadge, badge);
        modal.on(cc.Node.EventType.SCALE_CHANGED, positionBadge, badge);
        createValue(podium, entry.value, type, 0, py(109), index === 0 ? 25 : 22, width * .60, false, width * .16);
        const name = text(podium, formatDisplayNickname(entry.nickname), 0, py(175), 19, width * .56, 30, true);
        name.fontSize = Math.round(width * .10);
        name.lineHeight = name.fontSize + 4;
        name.node.setContentSize(width * .56, width * .14);
        uimanager.applyTypography(name);
    });
}

function createEntryList(parent: cc.Node, result: LeaderboardResult, y: number, type: LeaderboardType): void {
    // 表头占用领奖台下方原有留白，固定在滚动区域之外。
    const header = uimanager.createRect(parent, 'leaderboardColumns', LIST_WIDTH, 30,
        type === 'beans' ? LEAF : GOLD, 255, 10, 0, y + LIST_HEIGHT / 2 + 20);
    const headerColor = new cc.Color(125, 91, 63);
    text(header, '排名', -263, 0, 20, 54, 28).node.color = headerColor;
    const userHeading = text(header, '用户', -134, 0, 20, 192, 28);
    userHeading.node.setAnchorPoint(0, 0.5);
    userHeading.horizontalAlign = cc.Label.HorizontalAlign.LEFT;
    userHeading.node.color = headerColor;
    const valueHeading = text(header, type === 'stars' ? '收集星数' : type === 'beans' ? '开心豆' : '积分', 270, 0, 20, 158, 28);
    valueHeading.node.setAnchorPoint(1, 0.5);
    valueHeading.horizontalAlign = cc.Label.HorizontalAlign.RIGHT;
    valueHeading.node.color = headerColor;
    const view = new cc.Node('leaderboardScroll');
    view.setContentSize(LIST_WIDTH, LIST_HEIGHT); view.setPosition(0, y); parent.addChild(view);
    view.addComponent(cc.Mask).type = cc.Mask.Type.RECT;
    const scroll = view.addComponent(cc.ScrollView); scroll.horizontal = false; scroll.vertical = true;
    const content = new cc.Node('content'); content.width = LIST_WIDTH; content.setAnchorPoint(0.5, 1); view.addChild(content);
    const entries = result.entries.slice(3);
    content.height = Math.max(LIST_HEIGHT, entries.length * (ROW_HEIGHT + ROW_GAP) - ROW_GAP);
    entries.forEach((entry, index) => {
        const isSelf = entry.playerId === result.self.playerId;
        const row = uimanager.createRect(content, 'leaderboard_' + entry.playerId, LIST_WIDTH, ROW_HEIGHT,
            isSelf ? new cc.Color(218, 234, 177) : new cc.Color(255, 234, 193), 255, 16,
            0, -ROW_HEIGHT / 2 - index * (ROW_HEIGHT + ROW_GAP));
        const g = row.getComponent(cc.Graphics);
        g.strokeColor = isSelf ? new cc.Color(159, 186, 111) : new cc.Color(216, 177, 120);
        g.lineWidth = 2; g.roundRect(-291, -40, 582, 80, 15); g.stroke();
        text(row, String(entry.rank), -265, 0, 24, 48, 38);
        createAvatarFrame(row, 'leaderAvatarFrame', -178, 0, 72, entry.avatarUrl, entry.footprintStars);
        const nickname = text(row, formatDisplayNickname(entry.nickname), -134, 0, 24, 192, 38, true);
        nickname.node.setAnchorPoint(0, 0.5); nickname.horizontalAlign = cc.Label.HorizontalAlign.LEFT;
        if (isSelf) {
            const me = uimanager.createRect(row, 'leaderboardMe', 29, 27, LEAF, 255, 11, 76, 0);
            text(me, '我', 0, 0, 17, 27, 25);
        }
        createValue(row, entry.value, type, 270, 0, 27, 158, true);
    });
    content.y = LIST_HEIGHT / 2; scroll.content = content;
}

function createSelfItem(parent: cc.Node, result: LeaderboardResult, y: number, type: LeaderboardType): void {
    const self = result.self;
    const card = uimanager.createRect(parent, 'selfItem', LIST_WIDTH, 104,
        type === 'beans' ? new cc.Color(219, 234, 181) : new cc.Color(255, 226, 154), 255, 20, 0, y);
    card.addComponent(cc.BlockInputEvents);
    const g = card.getComponent(cc.Graphics);
    g.strokeColor = type === 'beans' ? new cc.Color(163, 185, 122) : new cc.Color(216, 169, 88);
    g.lineWidth = 2; g.roundRect(-291, -51, 582, 102, 19); g.stroke();
    createAvatarFrame(card, 'leaderAvatarFrame', -246, 0, 74, self.avatarUrl, self.footprintStars);
    const caption = text(card, '我的排名', -192, 20, 19, 200, 28);
    caption.node.setAnchorPoint(0, 0.5); caption.horizontalAlign = cc.Label.HorizontalAlign.LEFT;
    const ranking = text(card, self.rank ? `第 ${self.rank} 名` : '尚未上榜', -192, -16, 29, 200, 40);
    ranking.node.setAnchorPoint(0, 0.5); ranking.horizontalAlign = cc.Label.HorizontalAlign.LEFT;
    g.strokeColor = type === 'beans' ? new cc.Color(184, 203, 143) : new cc.Color(232, 189, 113);
    g.lineWidth = 1; g.moveTo(50, -31); g.lineTo(50, 31); g.stroke();
    text(card, type === 'stars' ? '累计点亮' : type === 'beans' ? '当前拥有' : '最高分', 163, 22, 19, 202, 28);
    const value = type === 'stars' ? self.value : type === 'beans' ? (self.moodBeanBalance === undefined ? self.value : self.moodBeanBalance) : self.bestScore;
    createValue(card, value, type, 163, -17, 32, 202);
}
