import { cloudService, CloudProfile } from '../../script/manager/CloudService';
import type { Task, TaskSnapshot } from '../../script/manager/TaskProtocol';
import { ASSET_PATHS, getSpriteFrame } from '../../script/manager/AssetLoader';
import { DESIGN_WIDTH } from '../../script/manager/ResponsiveLayout';
import { uimanager } from '../../script/manager/UIManager';
import { button, child, dot, label, line, pen, rect, shadeNode, sparkle } from './NightArt';
import { claimable, TaskState } from './TaskState';
import { BeginnerStrip, rewardDot } from './BeginnerStrip';
import { giftIcon, progressBar, rewardTile, taskNotebook, taskPicture } from './TaskWidgets';
export { STRIP_SPACE } from './BeginnerStrip';

const { ccclass } = cc._decorator;
type Page = 'checkin' | 'daily' | 'beginner';
const images = ASSET_PATHS.home;
const ink = '#603e32', muted = '#85634e', ivory = '#fff9e8', coral = '#dc5948', green = '#31785f';
const titles = { checkin: '七日签到', daily: '每日任务', beginner: '新手任务' };
const dailyPitch = 146;

function remove(node: cc.Node): void {
    if (!cc.isValid(node, true)) return;
    cc.Tween.stopAllByTarget(node);
    node.removeFromParent();
    node.destroy();
}

function check(g: cc.Graphics, x: number, y: number, size: number): void {
    dot(g, x, y, size, '#57a583');
    line(g, ivory, size * .24, x - size * .5, y, x - size * .13, y - size * .35, x + size * .5, y + size * .35);
}

function flower(g: cc.Graphics, x: number, y: number, r: number, color: string): void {
    for (let i = 0; i < 5; i++) {
        const a = i * Math.PI * .4 + .5;
        dot(g, x + Math.cos(a) * r * .6, y + Math.sin(a) * r * .6, r * .47, color);
    }
    dot(g, x, y, r * .33, '#ffc85b');
}

/** 在当前玩法之上显示，独立于首页的显隐和任务快照刷新。 */
export function showBeginnerComplete(task: Task): void {
    const view = new cc.Node('beginnerCompleteToast');
    view.setContentSize(514, 142);
    const safe = uimanager.getSafeAreaMetrics();
    view.scale = Math.min(1, (cc.winSize.width - safe.left - safe.right - 40) / view.width);
    const g = pen(view);
    rect(g, 514, 142, 36, '#285c50', 0, 0, '#ffe19a', 4);
    rect(g, 496, 124, 28, '#336f5e', 0, 0, '#589883', 2);
    const notebook = taskNotebook(view, -187, 0, true);
    notebook.scale = 1.2;
    sparkle(g, -228, 34, 11, '#ffdc75');
    sparkle(g, -141, -27, 8, '#fff0b3');
    label(view, '新手任务完成', -1, 21, 39, '#fff5d8', 266);
    label(view, task.title + ' · 首页可领', -1, -25, 26, '#ffdf8c', 282);
    rewardTile(view, 'completionReward', 189, 0, 82, task.reward);
    uimanager.showCenterNotice(view);
}

// 触摸范围固定，纸面、文字和图标一起按下。划出或取消时回到原位。
function pressControl(node: cc.Node, face: cc.Node, enabled: boolean, tap: () => void): void {
    const control = node.addComponent(cc.Button);
    control.transition = cc.Button.Transition.NONE;
    control.interactable = enabled;
    if (!enabled) return;
    const rest = face.y;
    let pressed = false;
    const press = (down: boolean) => {
        if (down === pressed || !cc.isValid(face, true)) return;
        pressed = down;
        cc.Tween.stopAllByTarget(face);
        cc.tween(face).to(down ? .065 : .14, { y: down ? rest - 7 : rest, scale: down ? .97 : 1 },
            { easing: down ? 'quadOut' : 'backOut' }).start();
    };
    node.on(cc.Node.EventType.TOUCH_START, () => press(true));
    node.on(cc.Node.EventType.TOUCH_MOVE, (event: cc.Event.EventTouch) => {
        const p = node.convertToNodeSpaceAR(event.getLocation());
        press(Math.abs(p.x) <= node.width / 2 && Math.abs(p.y) <= node.height / 2);
    });
    node.on(cc.Node.EventType.TOUCH_CANCEL, () => press(false));
    node.on(cc.Node.EventType.TOUCH_END, () => press(false));
    node.on('click', tap);
}

function action(parent: cc.Node, name: string, text: string, x: number, y: number, w: number, h: number,
    tap: () => void, enabled: boolean, reward = false): void {
    const node = child(parent, name, x, y, w + 12, h + 26);
    const face = child(node, 'taskButtonFace', 0, enabled ? 3 : 0, w, h);
    const g = pen(face);
    const gift = enabled && reward && name !== 'checkinAction';
    const arrow = text === '前往';
    const bg = !enabled ? '#e7e4d6' : reward ? '#ffca54' : '#88dda9';
    const edge = !enabled ? '#c9c3b2' : reward ? '#ab5829' : '#28684e';
    const color = !enabled ? '#756f61' : reward ? '#673719' : '#164634';
    const radius = h * .36;
    if (enabled) {
        const base = pen(node);
        rect(base, w + 6, h + 7, radius + 3, '#754627', 0, -6, '', 0, 34);
        rect(base, w, h, radius, reward ? '#e8983b' : '#50a57a', 0, -4, edge, 3.5);
    }
    rect(g, w, h, radius, bg, 0, 0, edge, enabled ? 3.5 : 2.5);
    if (enabled) rect(g, w - 12, h - 12, radius - 6, bg, 0, 0, reward ? '#fff0ae' : '#d6f8ca', 2.5);
    if (gift) giftIcon(face, w > 200 ? 78 : 35, 0);
    const size = w > 200 ? 37 : 29;
    label(face, text, arrow || gift ? -20 : 0, 0, size, color, w - (arrow || gift ? 48 : 14));
    if (arrow) {
        const ax = size + 5;
        line(g, color, 5, ax - 11, 0, ax + 10, 0);
        line(g, color, 5, ax + 1, 10, ax + 11, 0, ax + 1, -10);
    }
    pressControl(node, face, enabled, tap);
}

/** 翻页纸顶端保留两枚装订环。标题、关闭热区都在纸面内。 */
function notebook(panel: cc.Node, page: Page, top: number, dismiss: () => void): void {
    const g = pen(panel), warm = page === 'checkin';
    const cover = warm ? '#ec7661' : '#6cb19a';
    const edge = warm ? '#a84c3f' : '#397963';
    rect(g, 640, top * 2, 43, cover, 0, 0, edge, 4);
    rect(g, 620, top * 2 - 120, 34, ivory, 0, -50);
    for (const side of [-1, 1]) {
        const x = side * 187;
        dot(g, x, top - 28, 14, edge);
        rect(g, 17, 60, 8, '#fff1bf', x, top, ink, 3);
        flower(g, side * 128, top - 57, 13, '#fff1cf');
        sparkle(g, side * 153, top - 75, 8, '#fff0aa');
    }
    label(panel, titles[page], 0, top - 58, 50, '#fffbe8', 240);
    const close = child(panel, 'taskClose', 264, top - 56, 86, 86);
    dot(pen(close), 0, -4, 32, edge);
    const face = child(close, 'taskButtonFace', 0, 3);
    const cross = pen(face);
    dot(cross, 0, 0, 33, edge);
    dot(cross, 0, 0, 30, '#fff3d9');
    line(cross, edge, 6, -10, -10, 10, 10);
    line(cross, edge, 6, 10, -10, -10, 10);
    pressControl(close, face, true, dismiss);
}

/** 小日历里按实际数量排列，前后排稍微交错，留出上下两行数字。 */
function beanGroup(tile: cc.Node, count: number): void {
    const size = [0, 70, 61, 46, 40, 40, 40][count];
    const row = (n: number, y: number, shift = 0) => {
        for (let i = 0; i < n; i++) {
            const offset = i - (n - 1) / 2;
            const bean = taskPicture(tile, images.taskBean, offset * size * .89 + shift, y - Math.abs(offset) * 3, size);
            bean.angle = -offset * 10;
        }
    };
    if (count <= 2) row(count, 1);
    else {
        row(Math.floor(count / 2), 13, count % 2 ? 0 : -7);
        row(Math.ceil(count / 2), -12, count % 2 ? 0 : 7);
    }
}

/** 服务端已入账再撒彩纸。两侧的纸片按抛物线落下，避开居中的奖励数字。 */
function celebrate(root: cc.Node, large: boolean): void {
    const layer = child(root, 'taskConfetti');
    layer.zIndex = 101;
    const g = pen(layer);
    const colors = ['#ffd44c', '#fd8565', '#70ceaa', '#ffadda', '#fff6c4'];
    const pieces = Array.from({ length: large ? 44 : 24 }, (_, i) => ({
        side: i % 2 ? 1 : -1, speed: (i * 47 % 170) + 70,
        up: (large ? 1030 : 840) + i * 89 % 340, delay: i * 31 % 190 / 1000,
        color: colors[i % colors.length],
    }));
    const draw = (_: cc.Node, ratio: number) => {
        if (!cc.isValid(layer, true)) return;
        g.clear();
        pieces.forEach(({ side, speed, up, delay, color }, i) => {
            const t = ratio * 1.45 - delay;
            if (t < 0) return;
            const x = side * (306 - speed * t);
            const y = -178 + up * t - 1310 * t * t;
            const a = i + t * 11, dx = 10 * Math.cos(a), dy = 10 * Math.sin(a);
            if (i % 3 === 0) sparkle(g, x, y, 12, color);
            else line(g, color, 6, x - dx, y - dy, x + dx, y + dy);
        });
    };
    const motion = { easing: 'linear', onUpdate: draw };
    cc.tween(layer).to(1.45, { y: -30 }, motion).call(() => layer.destroy()).start();
}

/** 礼篮原画为 285 × 288，按透明留白划分两颗豆和前景。所有小块共用一张贴图。 */
function giftBasket(gift: cc.Node): void {
    const basket = child(gift, 'checkinGiftBasket', -126, 1);
    const texture = getSpriteFrame('home', images.taskBasket).getTexture();
    const scale = .61;
    // 使用原图左上角坐标，分段绕开相邻的叶尖和星星，旋转中心在各自的豆子上。
    const parts = (node: cc.Node, cx: number, cy: number, slices: number[][]) => {
        for (const [x, y, w, h] of slices) {
            const piece = child(node, 'giftArt', (x + w / 2 - cx) * scale, (cy - y - h / 2) * scale);
            const sprite = piece.addComponent(cc.Sprite);
            sprite.sizeMode = cc.Sprite.SizeMode.CUSTOM;
            sprite.spriteFrame = new cc.SpriteFrame(texture, cc.rect(x, y, w, h));
            piece.setContentSize(w * scale, h * scale);
        }
    };
    const left = child(basket, 'checkinJumpBean0', -27, 9);
    const right = child(basket, 'checkinJumpBean1', 31, 9);
    parts(left, 94, 64, [[48, 10, 72, 32], [49, 42, 94, 66], [79, 108, 22, 6]]);
    parts(right, 191, 63, [[161, 10, 78, 32], [145, 42, 88, 48], [166, 90, 64, 15], [188, 105, 13, 3]]);
    const front = child(basket, 'basketFront');
    parts(front, 137, 145, [[4, 114, 268, 168], [52, 108, 26, 6], [139, 108, 27, 6], [195, 108, 51, 6]]);
    [left, right].forEach((bean, i) => {
        const side = i ? 1 : -1;
        const startX = bean.x;
        bean.angle = side * 12;
        // Cocos 2.4 的无限重复动作需要直接作为根动作。把错峰间隔放入每次循环。
        const offset = i * .42;
        cc.tween(bean).repeatForever(cc.tween().delay(offset)
            .to(.39, { y: 49, angle: -side * 7, x: startX + side * 5 }, { easing: 'quadOut' })
            .to(.39, { y: 9, angle: side * 12, x: startX }, { easing: 'quadIn' })
            .delay(.57 - offset)).start();
        const star = child(basket, 'basketSpark', side * 98, i ? 9 : 27);
        sparkle(pen(star), 0, 0, 16, '#fffbea');
        star.scale = .5;
        cc.tween(star).repeatForever(cc.tween().delay(offset)
            .to(.39, { scale: 1.2, angle: 30 }, { easing: 'quadOut' })
            .to(.52, { scale: .5, angle: 0 }, { easing: 'quadIn' }).delay(.44 - offset)).start();
    });
    const star = child(basket, 'giftStar', 1, 60);
    parts(star, 138, 22, [[119, 3, 39, 39]]);
    cc.tween(star).repeatForever(cc.tween().to(.68, { angle: 18, y: 70 }, { easing: 'sineInOut' })
        .to(.67, { angle: -18, y: 60 }, { easing: 'sineInOut' })).start();
}

function calendar(panel: cc.Node, data: TaskSnapshot, busy: boolean, claim: () => void): void {
    const { rewards, day, signed } = data.checkin;
    const canClaim = !signed && !busy;
    const cards = child(panel, 'checkinRewards', 0, 30, 580, 574);
    rewards.slice(0, 6).forEach((amount, i) => {
        const today = i + 1 === day, done = i + 1 < day || (today && signed);
        const tile = child(cards, 'checkinDay' + (i + 1), (i % 3 - 1) * 191, i < 3 ? 195 : 12);
        const g = pen(tile);
        const current = today && !signed;
        if (today && canClaim) rect(pen(cards), 174, 164, 24, '#e49b51', tile.x, tile.y - 7, '#c76538', 4);
        rect(g, 174, 164, 24, done ? '#e2f0db' : current ? '#ffe49b' : '#fff0d0',
            0, 0, done ? '#a8cc9c' : current ? '#df6846' : '#ebce99', current ? 5 : 2);
        if (current) {
            rect(g, 116, 42, 18, coral, 0, 58);
            sparkle(g, -58, 14, 10, '#f1993c');
            sparkle(g, 57, -10, 12, '#f1993c');
        }
        label(tile, '第 ' + (i + 1) + ' 天', done ? -10 : 0, current ? 58 : 54, 26, current ? ivory : done ? green : muted, 118);
        beanGroup(tile, amount);
        label(tile, '×' + amount, 0, -53, 32, current ? '#ad462b' : ink, 110);
        if (done) check(g, 59, 55, 17);
    });

    const gift = child(cards, 'checkinDay7', 0, -184);
    const g = pen(gift), final = day === 7;
    if (final && canClaim) rect(pen(cards), 556, 182, 28, '#e49b51', 0, gift.y - 7, '#c76538', 4);
    rect(g, 556, 182, 28, '#ffe292', 0, 0, final ? coral : '#eaa74f', final ? 6 : 3);
    for (let i = 0; i < 12; i++) {
        const a = i * Math.PI / 6;
        const dx = Math.cos(a), dy = Math.sin(a);
        line(g, '#fff1b4', 11, -126 + 64 * dx, 45 * dy, -126 + 126 * dx, 78 * dy);
    }
    giftBasket(gift);
    flower(g, 238, -48, 13, '#fff6cd');
    flower(g, 214, -64, 8, '#fff6cd');
    rect(g, 159, 46, 22, coral, 112, 45);
    label(gift, '第 7 天', 112, 45, 30, ivory, 152);
    label(gift, '开心豆', 55, -26, 34, ink, 120);
    label(gift, '×' + rewards[6], 161, -24, 57, '#bf4527', 128);
    if (final && signed) check(g, 230, 48, 24);

    // 点任意卡片或间隙都按下当天的奖励卡，和下方按钮共用同一次签到。
    pressControl(cards, cards.getChildByName('checkinDay' + day), canClaim, claim);
    const text = signed ? '今日已签到' : busy ? '签到中…' : '签到领 ' + rewards[day - 1] + ' 个开心豆';
    action(panel, 'checkinAction', text, 0, -322, 424, 94, claim, canClaim, true);
    label(panel, '漏签保留进度', 0, -407, 25, muted, 550);
}

function dailyRows(panel: cc.Node, tasks: Task[], busy: boolean, choose: (task: Task) => void): void {
    const collected = tasks.filter(task => task.claimed).length;
    const top = panel.height / 2;
    const clock = pen(child(panel, 'resetClock', -256, top - 152));
    dot(clock, 0, 0, 16, green);
    dot(clock, 0, 0, 13, ivory);
    line(clock, green, 3, 0, 8, 0, 0, 7, -4);
    label(panel, '每天零点刷新', -144, top - 152, 27, muted, 182);
    progressBar(panel, 'dailyReward', 127, top - 152, 294, 44, collected, tasks.length, '奖励已领 ');
    label(panel, '消除任务在每局结算后更新，连锁引爆也算', 0, -top + 37, 24, muted, 574);
    tasks.forEach((task, i) => {
        const ready = claimable(task);
        const row = child(panel, task.id, 0, top - 262 - i * dailyPitch, 570, 132);
        const g = pen(row);
        rect(g, row.width, row.height, 23, ready ? '#fff0bf' : task.claimed ? '#edf2e6' : '#fff3db',
            0, 0, ready ? '#e5a356' : task.claimed ? '#bfd6b8' : '#e9d3aa', ready ? 3 : 2);
        const desc = label(row, task.description, -129, 24, 28, task.claimed ? '#597361' : ink, 270);
        desc.horizontalAlign = cc.Label.HorizontalAlign.LEFT;
        progressBar(row, 'task', -129, -24, 270, 36, task.progress, task.target, '', task.claimed);
        rewardTile(row, 'taskReward', 65, 0, 84, task.reward, task.claimed);
        const title = task.claimed ? '已领取' : ready ? '领取' : '前往';
        action(row, 'dailyAction_' + (task.id === 'daily-clear-more' ? 'clearMore' : task.kind), title,
            195, 0, 146, 78, () => choose(task), !busy && !task.claimed, ready);
    });
}

function beginnerDetail(panel: cc.Node, task: Task, busy: boolean, choose: () => void): void {
    const ready = claimable(task);
    const row = child(panel, 'beginnerGoal', 0, 87, 558, 236);
    rect(pen(row), 558, 236, 26, '#fff2d5', 0, 0, '#eac68d', 2);
    label(row, task.title, 0, 67, 37, green, 496).horizontalAlign = cc.Label.HorizontalAlign.LEFT;
    label(row, task.description, 0, 4, 31, ink, 496).horizontalAlign = cc.Label.HorizontalAlign.LEFT;
    progressBar(row, 'task', 0, -62, 496, 42, task.progress, task.target);
    const reward = child(panel, 'beginnerPrize', 0, -120);
    rewardTile(reward, 'taskReward', 0, 0, 110, task.reward);
    const g = pen(reward);
    sparkle(g, -82, 19, 12, '#efaf3f');
    sparkle(g, 82, -19, 9, '#efaf3f');
    action(panel, 'beginnerAction', busy ? '领取中…' : ready ? '领取奖励' : '前往', 0, -264,
        328, 92, choose, !busy, ready);
}

@ccclass
class TaskPanel extends cc.Component {
    private state: TaskState;
    private page: Page = null;
    private returnTo: Page = null;
    private overlay: cc.Node;
    private panel: cc.Node;
    private beginner: BeginnerStrip;
    private checkinDot: cc.Node;
    private dailyDot: cc.Node;
    private go: (task: Task) => void;

    public init(rail: cc.Node, stripY: number, ready: () => Promise<void>, apply: (profile: CloudProfile) => void,
        go: (task: Task) => void): void {
        this.go = go;
        const safe = uimanager.getSafeAreaMetrics(), home = this.node.parent;
        const entry = (key: Page, title: string, path: string, y: number) => {
            const node = child(rail, key + 'Entry', 0, y, 118, 143);
            taskPicture(node, path, 0, 17, 94);
            label(node, title, 0, -48, 29, ink, 105);
            button(node, () => this.open(key));
            const dot = rewardDot(node, 40, 54);
            dot.active = false;
            return dot;
        };
        this.checkinDot = entry('checkin', '签到', images.taskCalendar, 72);
        this.dailyDot = entry('daily', '每日任务', images.taskList, -72);
        const right = Math.min(home.width / 2 - safe.right, DESIGN_WIDTH / 2);
        this.beginner = new BeginnerStrip(this.node, right, stripY, () => {
            const task = this.state.data?.beginner;
            if (!task || this.state.claiming || this.overlay) return;
            if (claimable(task)) void this.state.claim(task.id);
            else this.open('beginner');
        });
        this.state = new TaskState(cloudService, ready, () => this.render(), apply, (msg, earned) => {
            if (earned > 0) celebrate(this.overlay || this.node, earned === 10);
            uimanager.showToast(msg);
        });
        this.refresh();
        this.schedule(() => this.state.tick(), 1);
    }

    public refresh(): void {
        if (this.node.activeInHierarchy) void this.state.refresh();
    }

    public dispose(): void {
        this.unscheduleAllCallbacks();
        this.beginner.dispose();
        this.state.dispose();
        this.close();
    }

    private open(page: Page): void {
        this.page = page;
        if (!this.overlay) {
            this.overlay = child(this.node, 'taskOverlay', 0, 0, this.node.parent.width, this.node.parent.height);
            this.overlay.zIndex = 100;
            this.overlay.addComponent(cc.BlockInputEvents);
            const shade = shadeNode(this.overlay, 'taskShade');
            shade.setContentSize(this.overlay.getContentSize());
            cc.tween(shade).to(.18, { opacity: 155 }).start();
        }
        if (this.state.error && !this.state.loading) this.refresh();
        this.renderPanel(true);
    }

    private close(): void {
        this.page = this.returnTo = null;
        if (this.overlay) remove(this.overlay);
        this.overlay = this.panel = null;
    }

    private dismiss(): void {
        if (this.returnTo && (this.returnTo !== 'beginner' || this.state.data?.beginner)) {
            const target = this.returnTo;
            this.returnTo = null;
            this.open(target);
        } else this.close();
    }

    private choose(task: Task): void {
        if (!task || task.claimed || this.state.claiming) return;
        if (claimable(task)) void this.state.claim(task.id);
        else if (task.kind === 'checkin') {
            this.returnTo = this.page;
            this.open('checkin');
        } else {
            this.close();
            this.go(task);
        }
    }

    private render(): void {
        if (!cc.isValid(this.node, true)) return;
        const data = this.state.data;
        this.dailyDot.active = !!data?.daily.some(claimable);
        this.checkinDot.active = !!data && !data.checkin.signed;
        this.beginner.sync(data?.beginner || null, this.state.claiming);
        if (this.page === 'beginner' && data && !data.beginner) this.close();
        else if (this.page) this.renderPanel(false);
    }

    private renderPanel(animate: boolean): void {
        const { data, claiming, loading, error } = this.state;
        const page = this.page;
        const height = !data ? 458 : page === 'checkin' ? 900 : page === 'daily' ? 248 + data.daily.length * dailyPitch : 710;
        if (this.panel) remove(this.panel);
        const panel = this.panel = child(this.overlay, page + 'Panel', 0, 0, 640, height);
        const safe = uimanager.getSafeAreaMetrics(), home = this.node.parent;
        const top = Math.max(safe.top, safe.menuBottom);
        const scale = Math.min(1, (home.width - safe.left - safe.right - 36) / 640,
            (home.height - top - safe.bottom - 90) / height);
        panel.setPosition((safe.left - safe.right) / 2, (safe.bottom - top) / 2);
        panel.scale = scale;
        notebook(panel, page, height / 2, () => this.dismiss());
        if (!data) {
            const retry = error && !loading;
            label(panel, retry ? '暂时无法同步进度' : '正在同步进度…', 0, 0, 32, ink);
            if (retry) action(panel, 'tasksRetry', '重新连接', 0, -120, 300, 86, () => {
                this.refresh();
                this.renderPanel(false);
            }, true);
        } else if (page === 'checkin') calendar(panel, data, claiming, () => void this.state.claim('checkin'));
        else if (page === 'daily') dailyRows(panel, data.daily, claiming, task => this.choose(task));
        else beginnerDetail(panel, data.beginner, claiming, () => this.choose(data.beginner));
        if (animate) {
            panel.scale = scale * .9;
            cc.tween(panel).to(.21, { scale }, { easing: 'backOut' }).start();
        }
    }
}

export function createTasks(home: cc.Node, rail: cc.Node, stripY: number, ready: () => Promise<void>,
    apply: (profile: CloudProfile) => void, play: () => void, city: (id?: string) => void, night: () => void): TaskPanel {
    const root = child(home, 'homeTasks');
    root.zIndex = 300;
    const panel = root.addComponent(TaskPanel);
    panel.init(rail, stripY, ready, apply, task => {
        if (['clear', 'bomb', 'score', 'collect', 'rounds'].includes(task.kind)) play();
        else if (task.kind === 'night') night();
        else city(task.cityId);
    });
    return panel;
}
