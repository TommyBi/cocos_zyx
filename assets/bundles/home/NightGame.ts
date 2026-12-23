import { cloudService, CloudProfile, RewardIntent } from '../../script/manager/CloudService';
import { BUTTON_COLORS, uimanager } from '../../script/manager/UIManager';
import { audioManager } from '../../script/manager/AudioManager';
import { ASSET_PATHS } from '../../script/manager/AssetLoader';
import { playVerifiedRewardVideo } from '../../script/manager/ShareReward';
import { ViewportRect } from '../../script/manager/ResponsiveLayout';
import { contains, layerPlates, PIN_SIZE, PLATE_STROKE, Plate } from './NightShapes';
import { NightPhysics, LAYOUT_RADIUS } from './NightPhysics';
import { showNightLeaderboard } from './NightLeaderboard';
import { dissolvePaper, extendTray, sweepDelay, sweepTray, ToolEffect } from './NightToolEffects';
import { activityControl } from './ActivityControls';
import { NightTips } from './NightTips';
import { createSettlementMoodReward } from '../../script/zyxGame/MoodArt';
import type { NightAction, NightOutline, NightUpdate, Reward } from '../../script/manager/NightProtocol';
import { Destination, LOCKED, NightPuzzle, Transfer } from './NightPuzzle';
import { art, button, child, colors, cream, dot, face, gold, ink, label, line, moodBasket, paintPlate, pen, pinNode,
    rect, shadeNode, shopSign, sortingMat, sparkle, tint, toolIcon, video } from './NightArt';

const { ccclass } = cc._decorator;
const SPIN_SECONDS = 1;
const DISC_RADIUS = 350;

// 顺时针多转 10°，速度降至零后，最后 0.24 秒轻轻回正。
function spinEase(t: number): number {
    const peak = .76, overshoot = 10 / 360;
    if (t < peak) return (1 + overshoot) * (1 - (1 - t / peak) ** 2);
    return 1 + overshoot * (1 + Math.cos(Math.PI * (t - peak) / (1 - peak))) / 2;
}

const cells = [[0, 30], [-34, -29], [34, -29]];
const tools = ['hole', 'clear', 'melt'] as const;
const titles = { hole: '加一格', clear: '清空', melt: '融化', revive: '复活' };

export type RoundSource = (previous?: number, won?: boolean) => ReturnType<typeof cloudService.startNight>;

type Flight = {
    expression?: number;
    move: { color: number; to: Destination }; node: cc.Node; start: cc.Vec2; time: number; duration: number; size: number; angle: number;
};

type Turn = { id: number; point: cc.Vec2; dragged: boolean };

function appear(node: cc.Node, delay = 0, rate = 1): void {
    node.scale = .83;
    node.opacity = 0;
    cc.tween(node).delay(delay / rate).to(.23 / rate, { opacity: 255, scale: 1 }, { easing: 'backOut' }).start();
}

function remove(node: cc.Node): void {
    cc.Tween.stopAllByTarget(node);
    node.removeFromParent();
    node.destroy();
}

@ccclass
export class NightGame extends cc.Component {
    // 仅改变当前盘面的演出节奏。入场、弹窗和视频使用原来的时钟。
    public playbackRate: 1 | 2 | 4 = 1;
    private counter: cc.Node;
    private stage: cc.Node;
    private header: cc.Node;
    private rack: cc.Node;
    private tray: cc.Node;
    private field: cc.Node;
    private disc: cc.Node;
    private paperArea: cc.Node;
    private preview: cc.Node = null;
    private previewPlates: Plate[] = [];
    private turn: Turn = null;
    private fades: number[];
    private footer: cc.Node;
    private progress: cc.Label;
    private meter: cc.Graphics;
    private tips: NightTips;
    private boxes: cc.Node[];
    private holeNodes: cc.Node[];
    private sheets: cc.Node[];
    private buttons: cc.Node[][];
    private guide: cc.Node = null;
    private guidePicks = 0;
    private meltHintKey: string;
    private meltGuide: cc.Node = null;
    private meltContact: cc.Vec2;
    private effect: ToolEffect = null;
    private toolButtons: cc.Node[];
    private flights: Flight[];
    private puzzle: NightPuzzle;
    private plates: Plate[];
    private physics: NightPhysics;
    private area: ViewportRect;
    private exit: () => void;
    private paused = false;
    private busy = false;
    private watching = false;
    private menu: cc.Node;

    private basket: cc.Node;
    private basketLeft = true;
    private dropIndex = 0;
    private basketTappedThisFrame = false;
    private closingBoxes: number[] = [];
    private reveals: number[] = [];
    private roundId: string;
    private version: number;
    private beans = 0;
    private finished = false;
    private pending = false;
    private onProfile: (profile: CloudProfile, earned?: number) => void;

    private source: RoundSource = () => cloudService.startNight();
    private exitTitle: string;

    public begin(exit: () => void, onProfile: (profile: CloudProfile, earned?: number) => void, source?: RoundSource,
        exitTitle = '返回活动'): void {
        this.exitTitle = exitTitle;
        this.onProfile = onProfile;
        this.exit = () => {
            audioManager.enterScene('home');
            exit();
        };
        this.node.addComponent(cc.BlockInputEvents);
        this.counter = art(this.node, ASSET_PATHS.home.moodShopCounter, 750, 1621);
        void this.loadRound(source);
    }

    public layout(area: ViewportRect): void {
        this.area = area;
        const { width, height } = cc.winSize;
        this.node.setContentSize(width, height);
        this.counter.setContentSize(width, height);
        if (!this.stage) return;
        const scale = Math.min(area.width / 750, area.height / 1334, 1);
        const half = Math.min(790, area.height / scale / 2);
        this.stage.scale = scale;
        this.stage.setPosition(area.x, area.y);
        this.header.y = half - 63;
        this.rack.y = half - 201;
        this.tray.y = half - 338;
        this.footer.y = -half + 107;
        // 临时孔底边与提示条顶边之间的可用空间。
        const top = this.tray.y - 43, bottom = this.footer.y + 126;
        this.field.y = (top + bottom) / 2;
        this.turn = null;
        if (this.menu) {
            this.menu.setContentSize((width + 2 * Math.abs(area.x)) / scale, (height + 2 * Math.abs(area.y)) / scale);
            this.menu.getChildByName('shade').setContentSize(this.menu.getContentSize());
        }
    }

    public async loadRound(source?: RoundSource): Promise<void> {
        if (this.pending || this.watching) return;
        if (source) this.source = source;
        audioManager.enterScene('silent');
        this.pending = true;
        const loading = label(this.node, '正在铺开心情块…', 0, 0, 30, '#724323');
        if (this.stage) this.stage.active = false;
        try {
            const data = await this.source(source ? undefined : this.puzzle?.level, !source && this.puzzle?.won);
            if (!cc.isValid(this.node, true)) return;
            this.meltHintKey = 'night_melt_hint_' + data.profile.playerId;
            this.onProfile(data.profile);
            if ('roundId' in data) this.startRound(data);
            else {
                this.exit();
                // 兼容旧端的完成回执，正常开局不按关号判断是否结束。
                uimanager.showToast('当前可玩的关卡已完成');
            }
        } catch (error) {
            if (!cc.isValid(this.node, true)) return;
            cc.warn('活动开局失败', error);
            this.exit();
            const code = (error as any).businessCode;
            uimanager.showToast(code === 'NIGHT_LIMITED' || code === 'NIGHT_RESTRICTED'
                ? (error as Error).message : '暂时无法开始活动，请稍后再试');
        } finally {
            if (cc.isValid(loading.node, true)) remove(loading.node);
            this.pending = false;
        }
    }

    private startRound(data: NightUpdate): void {
        if (this.stage) remove(this.stage);
        this.guide = null;
        this.guidePicks = 0;
        this.meltGuide = null;
        this.followMeltGuide = null;
        this.effect = null;
        this.menu = null;
        this.unscheduleAllCallbacks();
        this.dropIndex = 0;
        this.roundId = data.roundId;
        this.version = data.version;
        this.beans = 0;
        this.finished = false;
        this.closingBoxes = [];
        this.puzzle = new NightPuzzle(data.level, data.orders, [], data.total);
        this.plates = [];
        for (const layer of data.layers) {
            this.plates.push(...layerPlates(layer));
            this.puzzle.pins.push(...layer.colors);
        }
        this.physics = new NightPhysics(this.plates);
        this.paused = false;
        this.turn = null;
        this.flights = [];
        this.busy = true;
        this.stage = child(this.node, 'nightStage');
        this.preview = null;
        this.createField();
        this.setPreview(data.preview);
        this.createHeader();
        this.createTray();
        this.createTools();
        this.refresh();
        if (this.area) this.layout(this.area);
        // 只转可玩的圆盘，收集盒、道具和触摸坐标系始终固定。重开和下一关复用同一段入场。
        audioManager.enterScene('moodShop');
        this.disc.angle = 360;
        cc.tween(this.disc).to(SPIN_SECONDS, { angle: 0 }, { easing: spinEase })
            .call(() => { this.busy = false; }).start();
    }

    private createHeader(): void {
        this.header = child(this.stage, 'nightHeader');
        const pause = activityControl(this.header, 'nightPause', -303, 0, 80, 80, 'pause');
        button(pause, () => { if (!this.pending && !this.busy && !this.paused && !this.flights.length) this.showMenu('pause'); });
        const ranks = activityControl(this.header, 'nightRankEntry', -215, 0, 76, 80, 'rank');
        button(ranks, () => {
            if (this.pending || this.busy || this.paused || this.watching || this.puzzle.won) return;
            this.turn = null;
            this.paused = true;
            showNightLeaderboard(this.node, () => { this.paused = false; });
        });
        shopSign(this.header, this.puzzle.level);
        this.rack = child(this.stage, 'collectionBoxes');
        this.boxes = this.puzzle.boxes.map((_, i) => this.makeBox(i));
    }

    private makeBox(i: number, incoming: Transfer[] = []): cc.Node {
        const color = this.puzzle.boxes[i];
        const box = child(this.rack, 'box-' + i, (i - 1.5) * 176, 0, 156, 148);
        const g = pen(box);
        rect(g, 162, 154, 28, '#996340', 0, -1);
        if (color < 0) {
            rect(g, 154, 146, 26, '#5e8579', 0, 0, cream, 4);
            if (color === LOCKED) {
                g.strokeColor = tint(cream);
                g.lineWidth = 6;
                g.moveTo(-15, 28);
                g.bezierCurveTo(-15, 62, 15, 62, 15, 28);
                g.stroke();
                rect(g, 47, 35, 9, cream, 0, 14);
                dot(g, 0, 17, 5, ink);
                line(g, ink, 4, 0, 16, 0, 8);
                rect(g, 124, 45, 22, '#c2efc8', 0, -37);
                label(box, '解锁', -17, -36, 26, ink, 70);
                video(g, 33, -37, 14);
                button(box, () => this.watch(i));
            } else {
                // 订单收完，合上抽屉。
                rect(g, 92, 52, 9, cream, 0, 12, '#d59c55', 5);
                line(g, '#527f65', 7, -15, 12, -4, 1, 16, 23);
                dot(g, 0, -36, 10, '#edbb70');
            }
        } else {
            rect(g, 154, 146, 26, colors[color], 0, 0, cream, 5);
            cells.forEach(([x, y], index) => {
                g.fillColor = tint('#302047', 104);
                g.roundRect(x - 27, y - 27, 54, 54, 12);
                g.fill();
                const reserved = incoming.some(({ to }) => 'box' in to && to.box === i && to.cell === index);
                if (!reserved && index < this.puzzle.filled(i)) pinNode(box, 'stored-' + index, color, x, y, 50);
            });
            sparkle(g, -47, 35, 9, cream);
            sparkle(g, 49, 25, 6, cream);
        }
        appear(box, this.boxes ? 0 : i * .04, this.playbackRate);
        return box;
    }

    private createTray(): void {
        this.tray = child(this.stage, 'nightTray');
        this.holeNodes = [];
        this.syncHoles();
        this.basketLeft = true;
        const goal = child(this.tray, 'collectionGoal', 247, 0, 208, 88);
        const g = pen(goal);
        rect(g, 208, 88, 31, '#835f41', 0, -2);
        rect(g, 204, 84, 29, '#386453', 0, 1, cream, 4);
        rect(g, 82, 10, 5, '#234738', 41, -20);
        this.meter = pen(child(goal, 'progressFill'));
        this.progress = label(goal, '0%', 41, 8, 31, cream, 106);
        this.basket = moodBasket(this.tray, this.puzzle.boxes);
        this.basket.x = 198;
    }

    private syncHoles(): void {
        const count = this.puzzle.holes.length;
        const g = pen(this.tray.getChildByName('holePaper') || child(this.tray, 'holePaper'));
        g.clear();
        rect(g, count * 66 + 20, 86, 32, cream, -340 + count * 33, 0, '#ae7751', 3);
        while (this.holeNodes.length < count) {
            const i = this.holeNodes.length;
            const slot = child(this.tray, 'hole-' + i, -307 + i * 66, 0, 56, 56);
            rect(pen(slot), 54, 54, 14, '#aa795a');
            this.holeNodes.push(slot);
            if (i < 5) appear(slot, .025 * i);
            else {
                this.effect = extendTray(slot);
                audioManager.playNightSound('slot');
            }
        }
    }

    private createTools(): void {
        this.footer = child(this.stage, 'nightTools');
        this.tips = new NightTips(this.footer, this.puzzle.level === 1, this.tips);
        this.toolButtons = tools.map((key, i) => {
            const tool = child(this.footer, key, (i - 1) * 230, -12, 204, 138);
            child(tool, 'icon', 0, 26).scale = key === 'hole' ? 1.03 : .94;
            label(tool, titles[key], -18, -34, 28, '#533d35', 114);
            button(tool, () => this.watch(key));
            this.paintTool(tool, i);
            appear(tool, .1 + i * .045);
            return tool;
        });
    }

    private paintTool(tool: cc.Node, i: number, disabled = false): void {
        const g = pen(tool);
        g.clear();
        const edge = disabled ? '#93928c' : ['#bd8245', '#5c9275', '#9b749e'][i];
        const fill = disabled ? '#deddd7' : ['#ffedc5', '#dcf2df', '#f5e3f7'][i];
        rect(g, 204, 133, 32, edge, 0, -3, cream, 4);
        rect(g, 201, 125, 30, fill, 0, 3, edge, 2);
        toolIcon(tool.getChildByName('icon'), tools[i], disabled);
        if (disabled) {
            tool.getComponent(cc.Button).interactable = false;
            const title = tool.getComponentInChildren(cc.Label).node;
            title.x = 0;
            title.color = tint('#75746f');
        } else video(g, i === 0 ? 45 : 32, -34, 13);
    }

    private createField(): void {
        this.field = child(this.stage, 'pinField', 0, 0, 730, 730);
        this.disc = child(this.field, 'nightDisc');
        sortingMat(pen(this.disc), DISC_RADIUS);
        // 保持固定排版比例。圆周只作装饰，悬挂的板可摆到圆周外。
        this.paperArea = child(this.disc, 'paperArea');
        this.paperArea.scale = DISC_RADIUS / (LAYOUT_RADIUS + PLATE_STROKE / 2);
        this.fades = [];
        this.reveals = [];
        this.buttons = [];
        this.sheets = [];
        this.addSheets(true);
        this.field.on(cc.Node.EventType.TOUCH_START, (e: cc.Event.EventTouch) => {
            if (this.turn || this.pending || this.busy || this.paused || this.watching || this.puzzle.won) return;
            this.turn = { id: e.getID(), point: this.field.convertToNodeSpaceAR(e.getLocation()), dragged: false };
        });
        this.field.on(cc.Node.EventType.TOUCH_MOVE, this.moveDisc, this);
        this.field.on(cc.Node.EventType.TOUCH_CANCEL, (e: cc.Event.EventTouch) => {
            if (this.turn && this.turn.id === e.getID()) this.turn = null;
        });
        this.field.on(cc.Node.EventType.TOUCH_END, (e: cc.Event.EventTouch) => {
            if (!this.turn || this.turn.id !== e.getID()) return;
            this.moveDisc(e);
            const tap = !this.turn.dragged;
            this.turn = null;
            if (tap) this.touch(e.getLocation());
        });
    }

    // 灰板只跟随圆盘绘制，不加入可点击板、融面板候选或物理世界。
    private setPreview(outline?: NightOutline): void {
        if (this.preview) remove(this.preview);
        this.preview = null;
        this.previewPlates = outline ? layerPlates(outline) : [];
        if (!outline) return;
        this.preview = child(this.paperArea, 'nightPreview');
        for (const p of this.previewPlates) {
            const sheet = child(this.preview, 'outline-' + p.depth, p.x, p.y);
            sheet.angle = p.angle;
            if (!this.reveals.length) paintPlate(pen(sheet), p, false, 1, 0);
        }
    }

    private addSheets(initial: boolean): void {
        for (let i = this.sheets.length; i < this.plates.length; i++) {
            const p = this.plates[i];
            const sheet = child(this.paperArea, 'plate-' + i, p.x, p.y);
            sheet.zIndex = 32 - p.depth;
            sheet.angle = p.angle;
            this.sheets.push(sheet);
            this.fades.push(initial ? 1 : 0);
            if (!initial) this.reveals.push(i);
            paintPlate(pen(sheet), p, false, 1, this.fades[i]);
            this.buttons.push(p.pins.map(({ x, y }, j) => {
                const pin = pinNode(sheet, 'pin-' + j, this.puzzle.pins[i][j], x, y, PIN_SIZE);
                pin.angle = -p.angle;
                if (!initial) pin.active = false;
                return pin;
            }));
        }
    }

    private moveDisc(e: cc.Event.EventTouch): void {
        const turn = this.turn;
        if (!turn || turn.id !== e.getID() || this.pending || this.paused || this.busy || this.watching) return;
        const a = turn.point, b = this.field.convertToNodeSpaceAR(e.getLocation());
        if (!turn.dragged && Math.hypot(b.x - a.x, b.y - a.y) < 14) return;
        turn.dragged = true;
        turn.point = b;
        // 略过圆心附近方向不稳定的手势。叉积和点积可跨过 ±180° 连续转动。
        if (a.mag() < 36 || b.mag() < 36) return;
        const delta = Math.atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y);
        this.disc.angle = (this.disc.angle + delta * 180 / Math.PI) % 360;
        this.physics.setDiscAngle(this.disc.angle);
    }

    private pointingHand(parent: cc.Node): void {
        const hand = art(parent, ASSET_PATHS.home.guideHand, 96, 108);
        hand.setAnchorPoint(.09, .93);
        hand.setPosition(28, -28);
        hand.opacity = 0;
        cc.tween(hand).to(.18, { opacity: 255 }, { easing: 'sineOut' }).start();
        cc.tween(hand).repeatForever(cc.tween()
                .delay(.18)
                .to(.32, { x: 14, y: -14, scale: .9 }, { easing: 'sineInOut' })
                .delay(.12)
                .to(.38, { x: 28, y: -28, scale: 1 }, { easing: 'sineInOut' }))
            .start();
    }

    // 第一次使用时找一张露出的纸片。手指只提示位置，不拦截触摸或限制玩家选择。
    private guideMelt(): void {
        try { if (cc.sys.localStorage.getItem(this.meltHintKey)) return; } catch (_) {}
        const targets = this.sheets.map((sheet, i) => ({ sheet, i, left: this.puzzle.left(i) }))
            .filter(t => t.sheet.active && t.left.length && this.fades[t.i] === 1)
            .sort((a, b) => b.left.length - a.left.length);
        for (const { sheet, i, left } of targets) {
            const points = [cc.v2(), ...left.map(j => this.buttons[i][j].getPosition())];
            const point = points.find(v => this.frontAt(sheet.convertToWorldSpaceAR(v)) === i);
            if (!point) continue;
            this.meltGuide = child(this.stage, 'nightMeltGuide');
            this.meltGuide.zIndex = 71;
            const ring = pen(this.meltGuide);
            ring.circle(0, 0, 27);
            ring.strokeColor = tint(cream);
            ring.lineWidth = 5;
            ring.stroke();
            this.pointingHand(this.meltGuide);
            const follow = () => {
                const pos = this.stage.convertToNodeSpaceAR(sheet.convertToWorldSpaceAR(point));
                this.meltGuide.setPosition(pos);
                this.meltGuide.active = !this.paused && !this.pending && this.frontAt(sheet.convertToWorldSpaceAR(point)) === i;
            };
            follow();
            this.followMeltGuide = follow;
            return;
        }
    }

    private followMeltGuide: () => void;

    private updateGuide(): void {
        // 前两次取块时，最上层的星星仍有至少两枚固定支点。手指跟着目标转，手腕始终朝右下。
        const visible = !this.busy && !this.pending && !this.paused && !this.watching &&
            !this.puzzle.selecting && !this.flights.length;
        if (!visible) {
            if (this.guide) this.guide.active = false;
            return;
        }
        if (!this.guide) {
            const next = this.puzzle.left(0)[0];
            if (next === undefined) return;
            this.guide = child(this.buttons[0][next], 'nightGuide');
            this.pointingHand(this.guide);
        }
        this.guide.active = true;
        this.guide.angle = -this.disc.angle;
    }

    private frontAt(world: cc.Vec2): number {
        return this.sheets.findIndex((sheet, i) =>
            sheet.active && contains(this.plates[i].edge, sheet.convertToNodeSpaceAR(world)));
    }

    private touch(world: cc.Vec2): void {
        if (this.pending || this.busy || this.paused || this.puzzle.won) return;
        const front = this.frontAt(world);
        if (this.puzzle.selecting) {
            if (front < 0 || !this.puzzle.left(front).length) return;
            if (this.fades[front] === 1) {
                this.meltContact = this.sheets[front].convertToNodeSpaceAR(world);
                void this.act({ type: 'melt', plate: front });
            }
            return;
        }
        if (this.puzzle.full) return;
        for (let i = 0; i < this.sheets.length; i++) {
            const sheet = this.sheets[i];
            if (!sheet.active || this.fades[i] < 1) continue;
            const local = sheet.convertToNodeSpaceAR(world);
            for (const j of this.puzzle.left(i)) {
                const p = this.plates[i].pins[j];
                if (Math.hypot(local.x - p.x, local.y - p.y) > 43) continue;
                // 同时拦住点在前景板上的扩大热区，以及只露出一部分的整颗方钉。
                if ((front >= 0 && this.plates[front].depth < this.plates[i].depth)
                    || this.physics.coveringPin(i, j) !== -1) {
                    // 只缩放被点到的方钉画面，刚体、遮挡和钉孔保持原位。
                    const target = this.buttons[i][j];
                    const scale = PIN_SIZE / 64;
                    cc.Tween.stopAllByTarget(target);
                    cc.tween(target).to(.11, { scale: scale * .76 }, { easing: 'sineOut' })
                        .to(.16, { scale: scale * 1.1 }, { easing: 'quadOut' })
                        .to(.12, { scale }, { easing: 'sineInOut' }).start();
                    this.unschedule(this.showCoveredTip);
                    this.scheduleOnce(this.showCoveredTip, .27);
                    return;
                }
                // 在有效抬手时反馈，避免网络延迟和重试造成迟震、重复震动。
                uimanager.tapFeedback();
                audioManager.playNightSound('pick');
                void this.act({ type: 'pick', plate: i, pin: j });
                return;
            }
        }
    }

    private showCoveredTip(): void {
        if (!this.paused && !this.watching && !this.puzzle.won) uimanager.showToast('等心情块完全露出来再点吧', .8);
    }

    private detach(index: number, moves: Transfer[]): void {
        if (!moves.length) return;
        this.unschedule(this.showCoveredTip);
        this.launch(moves);
        this.physics.release(index, this.puzzle.left(index));
    }

    private target(to: Destination): { parent: cc.Node; x: number; y: number; size: number } {
        if ('box' in to) return { parent: this.boxes[to.box], x: cells[to.cell][0], y: cells[to.cell][1], size: 50 };
        if ('hole' in to) return { parent: this.holeNodes[to.hole], x: 0, y: 0, size: 50 };
        return { parent: this.basket, x: 0, y: 2, size: 20 };
    }

    private launch(moves: Transfer[], timing?: 'clear' | 'melt'): void {
        moves.forEach((move, i) => {
            const { from, color } = move;
            const source = 'hole' in from ? this.holeNodes[from.hole].getChildByName('held') : this.buttons[from.plate][from.pin];
            const start = this.stage.convertToNodeSpaceAR(source.convertToWorldSpaceAR(cc.v2()));
            source.active = false;
            if ('hole' in from) remove(source);
            const size = 'hole' in from ? 50 : PIN_SIZE;
            const node = pinNode(this.stage, 'flyingPin', color, start.x, start.y, size);
            node.zIndex = 70;
            const angle = 'hole' in from ? 0 : (this.disc.angle + 540) % 360 - 180;
            node.angle = angle;
            node.scale *= 'hole' in from ? 1 : this.paperArea.scale;
            const delay = timing === 'clear' && 'hole' in from ? sweepDelay(from.hole)
                : timing === 'melt' ? .09 + i * .054 : i * .085;
            this.flights.push({ move, node, start, angle, size: node.scale * 64,
                time: -delay, duration: 'hole' in from ? .38 : .45 });
        });
        if (this.puzzle.readyBoxes().length || this.puzzle.full || moves.length > 1) this.busy = true;
    }

    private fly(flight: Flight, dt: number): boolean {
        const { node, start, move, size } = flight;
        flight.time += dt;
        if (flight.time < 0) return false;
        const end = this.target(move.to);
        const dest = this.stage.convertToNodeSpaceAR(end.parent.convertToWorldSpaceAR(cc.v2(end.x, end.y)));
        // 起跳先眯眼蓄力，在弧顶舒展，入盒前笑一下。只在换表情时重画五官。
        const lift = node.name === 'flyingPin' ? .115 : 0;
        const t = Math.min(1, Math.max(0, flight.time - lift) / flight.duration);
        const expression = flight.time < lift ? 1 : t < .68 ? 2 : 3;
        if (flight.expression !== expression) {
            const g = pen(node);
            g.clear();
            face(g, move.color, 255, expression);
            flight.expression = expression;
        }
        if (flight.time < lift) {
            const squeeze = Math.sin(Math.PI * flight.time / lift);
            node.scaleX = size / 64 * (1 + squeeze * .13);
            node.scaleY = size / 64 * (1 - squeeze * .16);
            return false;
        }
        const u = .5 - .5 * Math.cos(Math.PI * t);
        // 二次贝塞尔，缓入缓出。纵向长距离时弧顶略偏向外侧，避免直上直下。
        const arch = 4 * u * (1 - u);
        const dx = dest.x - start.x, dy = dest.y - start.y;
        const bend = (start.x < 0 ? -1 : 1) * Math.max(0, 1 - Math.abs(dx) / 450);
        node.setPosition(start.x + dx * u + 64 * bend * arch,
            start.y + dy * u + (105 + Math.abs(dy) * .18) * arch);
        node.scale = (size + (end.size - size) * u + 19 * arch) / 64;
        node.angle = flight.angle * (1 - u) + arch * (dx > 0 ? -14 : 14);
        if (t < 1) return false;
        remove(node);
        if ('basket' in move.to) {
            // 满盒、清空和融化都走这里。倍速下同帧落入多块时只震一次。
            if (!this.basketTappedThisFrame) {
                this.basketTappedThisFrame = true;
                uimanager.tapFeedback();
            }
            audioManager.playNightSound((['drop1', 'drop2', 'drop3'] as const)[this.dropIndex++ % 3]);
            const pocket = pen(this.basket.getChildByName(this.basketLeft ? 'basketLeft' : 'basketRight'));
            this.basketLeft = !this.basketLeft;
            pocket.clear();
            face(pocket, move.color);
            cc.Tween.stopAllByTarget(this.basket);
            cc.tween(this.basket).to(.07 / this.playbackRate, { angle: -7, scale: 1.12 }, { easing: 'sineOut' })
                .to(.19 / this.playbackRate, { angle: 0, scale: 1 }, { easing: 'backOut' }).start();
        } else {
            const name = 'box' in move.to ? 'stored-' + move.to.cell : 'held';
            const stored = pinNode(end.parent, name, move.color, end.x, end.y, end.size);
            cc.tween(stored).to(.07 / this.playbackRate, { scale: .87 }, { easing: 'sineOut' })
                .to(.1 / this.playbackRate, { scale: end.size / 64 }, { easing: 'sineInOut' }).start();
        }
        return true;
    }

    public update(dt: number): void {
        if (this.followMeltGuide) this.followMeltGuide();
        if (this.puzzle?.level === 1 && this.guidePicks < 2) this.updateGuide();
        if (this.paused || this.watching || !this.physics) return;
        // 使用真实游戏时间，GM 推关倍速不缩短提示的阅读时间。
        if (!uimanager.currentModal) this.tips.update(dt);
        this.basketTappedThisFrame = false;
        // 按原步长推进，避免高倍速受单帧限时影响或跳过落盒、回填和补层。
        for (let i = 0; i < this.playbackRate && !this.paused; i++) this.advanceBoard(dt);
    }

    private advanceBoard(dt: number): void {
        for (let k = this.reveals.length - 1; k >= 0; k--) {
            const i = this.reveals[k];
            const t = this.fades[i] = Math.min(1, this.fades[i] + dt / .36);
            const blend = t * t * (3 - 2 * t);
            // 每次只补一层。整组板共用同一条曲线，新灰板在下方同步淡入。
            if (k === 0) this.previewPlates.forEach((p, j) =>
                paintPlate(pen(this.preview.children[j]), p, false, blend, 0));
            paintPlate(pen(this.sheets[i]), this.plates[i], this.puzzle.selecting, 1, blend);
            // Graphics 的颜色烘在顶点上，节点 opacity 无法让眼睛、描边和底色一起淡入。
            this.buttons[i].forEach((pin, j) => {
                pin.active = true;
                pin.scale = (.82 + .18 * blend) * PIN_SIZE / 64;
                const g = pen(pin);
                g.clear();
                face(g, this.puzzle.pins[i][j], Math.round(255 * blend));
            });
            if (t === 1) this.reveals.splice(k, 1);
        }
        this.physics.step(dt, (index, x, y, angle, removed) => {
            const sheet = this.sheets[index];
            sheet.setPosition(x, y);
            sheet.angle = angle;
            if (removed) sheet.active = false;
            else if (this.puzzle.pins[index].some(color => color >= 0)) {
                this.buttons[index].forEach(n => n.angle = -angle);
            } else {
                // 空板保留同层碰撞，离开圆盘时整张渐隐，避免在固定边界上截出一条直线。
                const distance = Math.hypot(x, y) * this.paperArea.scale;
                const fade = Math.round(Math.max(0, Math.min(1, (500 - distance) / 160)) * 32) / 32;
                if (fade !== this.fades[index]) {
                    this.fades[index] = fade;
                    paintPlate(pen(sheet), this.plates[index], false, fade);
                }
            }
        });
        if (!this.flights.length && !this.effect) return;
        const elapsed = Math.min(dt, .06);
        if (this.effect && this.effect(elapsed)) this.effect = null;
        this.flights = this.flights.filter(f => !this.fly(f, elapsed));
        if (!this.flights.length && !this.effect) this.settle();
    }

    private settle(): void {
        this.refresh();
        if (this.closingBoxes.length) {
            const moves = this.puzzle.advance();
            this.closingBoxes.forEach(i => this.replaceBox(i, moves));
            this.closingBoxes = [];
            if (moves.length) this.launch(moves);
            else this.settle();
            return;
        }
        const ready = this.puzzle.readyBoxes();
        if (!ready.length) {
            this.busy = false;
            if (this.puzzle.won) this.showMenu('won');
            else if (this.puzzle.full) this.showMenu('failed');
            return;
        }
        this.busy = true;
        this.closingBoxes = ready;
        ready.forEach((i, order) => {
            const box = this.boxes[i], color = this.puzzle.boxes[i];
            cells.forEach((_, cell) => {
                const stored = box.getChildByName('stored-' + cell);
                const start = this.stage.convertToNodeSpaceAR(stored.convertToWorldSpaceAR(cc.v2()));
                stored.active = false;
                const node = pinNode(this.stage, 'basketFlight', color, start.x, start.y, 50);
                node.zIndex = 70;
                const move: Flight['move'] = { color, to: { basket: true } };
                this.flights.push({ move, node, start, angle: 0, size: 50,
                    time: -.07 * (cell + order * 3), duration: .41 });
            });
            const rate = this.playbackRate;
            cc.tween(box).delay((.15 + order * .21) / rate).to(.12 / rate, { scale: 1.04 }, { easing: 'sineOut' })
                .to(.22 / rate, { scale: .12 }, { easing: 'quadIn' }).start();
        });
    }

    private replaceBox(i: number, incoming: Transfer[]): void {
        remove(this.boxes[i]);
        this.boxes[i] = this.makeBox(i, incoming);
    }

    private refresh(): void {
        const puzzle = this.puzzle;
        this.progress.string = Math.floor(puzzle.count / puzzle.total * 100) + '%';
        this.meter.clear();
        if (puzzle.count) {
            const width = Math.max(10, 82 * puzzle.count / puzzle.total);
            rect(this.meter, width, 10, 5, gold, width / 2, -20);
        }
        this.tips.setStatus(puzzle.selecting ? '轻点一张纸片，把它融化' : puzzle.won ? '收纳完成'
            : puzzle.full ? '暂存已满' : puzzle.lastHole ? '暂存只剩 1 格，填满就会失败' : '');
        this.toolButtons.forEach((n, i) => {
            const enabled = puzzle.canUse(tools[i]);
            n.opacity = enabled || (puzzle.selecting && i === 2) ? 255 : 195;
        });
        this.boxes.forEach((n, i) => {
            if (puzzle.boxes[i] === LOCKED) n.opacity = puzzle.canUse(i) ? 255 : 140;
        });
    }

    private selectMode(active: boolean): void {
        this.sheets.forEach((n, i) => {
            if (n.active && this.puzzle.left(i).length) paintPlate(pen(n), this.plates[i], active, 1, this.fades[i]);
        });
        this.refresh();
    }

    private async watch(reward: Reward): Promise<void> {
        const revive = reward === 'revive';
        if (this.pending || this.busy || this.watching || this.flights.length || this.puzzle.selecting) return;
        if (revive ? this.menu?.name !== 'nightFailed' : this.paused) return;
        if (!this.puzzle.canUse(reward)) {
            if (reward !== 'hole') uimanager.showToast(reward === 'clear' ? '暂存格里还没有心情块' : '没有待开启的盒子了');
            return;
        }
        this.busy = true;
        this.watching = true;
        const puzzle = this.puzzle;
        const name = typeof reward === 'number' ? '收集盒'
            : reward === 'clear' ? '清空暂存' : reward === 'melt' ? '融化试剂' : titles[reward];
        const { roundId, version } = this;
        const token = cc.sys.localStorage.getItem('zyx_cloud_token');
        const current = () => cc.isValid(this.node, true) && this.puzzle === puzzle &&
            this.roundId === roundId && this.version === version && token === cc.sys.localStorage.getItem('zyx_cloud_token');
        const prepare = () => cloudService.prepareNightVideo(roundId, version, reward);
        let watched = false;
        let proof: RewardIntent;
        const confirm = async (intent: RewardIntent) => {
            proof = intent;
            if (current()) await cloudService.completeRewardIntent(intent, roundId);
        };
        try {
            // 只在完整观看后恢复确认。拿到凭证后始终使用原 ID，直到成功、明确拒绝或退出本局。
            while (current()) {
                try {
                    if (watched) await confirm(proof || await prepare());
                    else if (!await playVerifiedRewardVideo(name, revive ? 'revive' : 'tool',
                        prepare, confirm, 0, () => { watched = true; })) {
                        if (current()) uimanager.showToast(revive ? '完整看完视频才能复活' : '完整看完视频才能使用');
                        return;
                    }
                    break;
                } catch (error) {
                    if (!current()) return;
                    const { businessCode: code, status, message } = error as any;
                    const retryable = code === 'REWARD_TOO_EARLY' || status === 429 || status >= 500 || (!code && !status);
                    if (!watched || !retryable) {
                        uimanager.showToast(code ? message : '视频奖励未确认，请稍后再试');
                        return;
                    }
                    const retry = await new Promise<boolean>(resolve => {
                        if (!uimanager.showModal('视频奖励暂未确认', '已看完视频，请稍后重试，无需重复观看。', [
                            { text: '返回活动', color: BUTTON_COLORS.red, onClick: () => resolve(false) },
                            { text: '重试', color: BUTTON_COLORS.green, onClick: () => resolve(true) },
                        ])) resolve(false);
                    });
                    if (!retry) {
                        if (current()) this.exit();
                        return;
                    }
                }
            }
        } finally {
            this.watching = false;
            this.busy = false;
        }
        if (proof && current()) {
            await this.act({ type: 'reward', reward, intentId: proof.intentId });
        }
    }

    private async act(action: NightAction): Promise<void> {
        this.pending = true;
        // 点击时立即收起。服务端未确认则不消耗本次提示。
        if (this.guide && action.type !== 'reward') {
            remove(this.guide);
            this.guide = null;
        }
        const puzzle = this.puzzle;
        let reply: NightUpdate & { profile?: CloudProfile };
        try {
            reply = await cloudService.nightStep(this.roundId, this.version, action);
        } catch (error) {
            if (!cc.isValid(this.node, true)) return;
            const code = (error as any).businessCode;
            const throttled = code === 'NIGHT_EARLY' || code === 'NIGHT_TOO_FAST' || code === 'NIGHT_LIMITED';
            if (code === 'PROGRESS_INVALID' || code === 'REWARD_PROOF_INVALID' ||
                code === 'NIGHT_BAD_ACTION' || (throttled && action.type !== 'reward')) {
                this.pending = false;
                uimanager.showToast((error as Error).message);
                return;
            }
            if (code === 'NIGHT_FAILED') {
                this.pending = false;
                if (!this.menu) this.showMenu('failed');
                return;
            }
            if (code === 'NIGHT_STALE' || code === 'ACCOUNT_CHANGED' || code === 'NIGHT_PROGRESS_CONFLICT' ||
                code === 'NIGHT_RESTRICTED') {
                this.exit();
                uimanager.showToast(code === 'NIGHT_RESTRICTED' ? (error as Error).message : '活动已更新，请重新进入');
                return;
            }
            // 响应丢失时保留原版本和奖励凭证，复用服务端上次结果。
            uimanager.showModal('进度暂未确认', throttled ? (error as Error).message : '请检查网络后重试，已完成的操作会保留。', [
                { text: '返回活动', color: BUTTON_COLORS.red, onClick: this.exit },
                { text: '重试', color: BUTTON_COLORS.green, onClick: () => void this.act(action) },
            ]);
            return;
        }
        if (!cc.isValid(this.node, true) || puzzle !== this.puzzle) return;
        this.version = reply.version;
        this.pending = false;
        puzzle.order.splice(0, puzzle.order.length, ...reply.orders);
        if (reply.beans) {
            this.beans = reply.beans;
            this.finished = !!reply.finished;
            this.onProfile(reply.profile, reply.credited === false ? 0 : reply.beans);
        }
        if (action.type === 'reward') {
            const reward = action.reward;
            const moves = puzzle.reward(reward);
            if (typeof reward === 'number') this.replaceBox(reward, moves);
            if (reward === 'hole') {
                this.syncHoles();
                // 只在加格成功后判断上限，选片或满格时的临时禁用不改变按钮样式。
                if (!puzzle.canUse('hole')) this.paintTool(this.toolButtons[0], 0, true);
            }
            if (reward === 'clear') {
                this.effect = sweepTray(this.tray, this.holeNodes);
                const slots = this.holeNodes.length;
                audioManager.playNightSound(slots === 5 ? 'sweep5' : slots === 6 ? 'sweep6' : 'sweep7');
            }
            if (reward === 'melt') {
                this.selectMode(true);
                this.guideMelt();
            }
            if (reward === 'revive') {
                // 已收到核销回执。等弹窗收起后再让暂存块飞入篮子，保留原盘的刚体和支点。
                this.refresh();
                this.resumeFromMenu();
            }
            if (moves.length || this.effect) {
                this.busy = true;
                this.refresh();
                this.launch(moves, reward === 'clear' ? 'clear' : undefined);
            } else this.settle();
        } else {
            const moves = action.type === 'melt' ? puzzle.melt(action.plate) : puzzle.pick(action.plate, action.pin);
            if (puzzle.level === 1 && moves.length) {
                this.guidePicks = action.type === 'melt' ? 2 : this.guidePicks + 1;
            }
            if (action.type === 'melt') {
                this.followMeltGuide = null;
                if (this.meltGuide) remove(this.meltGuide);
                this.meltGuide = null;
                try { cc.sys.localStorage.setItem(this.meltHintKey, '1'); } catch (_) {}
                this.selectMode(false);
                this.busy = true;
                uimanager.tapFeedback();
                this.launch(moves, 'melt');
                this.physics.dissolve(action.plate);
                audioManager.playNightSound('melt');
                this.effect = dissolvePaper(this.sheets[action.plate], this.plates[action.plate], this.disc.angle, this.meltContact);
            } else this.detach(action.plate, moves);
        }
        if (reply.layers.length) {
            for (const layer of reply.layers) {
                this.plates.push(...layerPlates(layer));
                puzzle.pins.push(...layer.colors);
            }
            this.physics.append();
            this.addSheets(false);
            this.setPreview(reply.preview);
        }
    }

    private resumeFromMenu(): void {
        const menu = this.menu;
        const page = menu.getChildByName('nightMenu');
        cc.Tween.stopAllByTarget(page);
        cc.tween(page).to(.15, { scale: .84 }, { easing: 'sineIn' }).start();
        cc.tween(menu).to(.15, { opacity: 0 }, { easing: 'sineIn' }).call(() => {
            remove(menu);
            this.menu = null;
            this.paused = false;
            audioManager.setGamePaused(false);
        }).start();
    }

    private showMenu(mode: 'won' | 'failed' | 'pause'): void {
        const won = mode === 'won', failed = mode === 'failed', paused = mode === 'pause';
        this.turn = null;
        this.paused = true;
        if (paused) audioManager.setGamePaused(true);
        else audioManager.playNightSound(won ? 'win' : 'loss');
        this.menu = child(this.stage, won ? 'nightWon' : failed ? 'nightFailed' : 'nightPaused');
        this.menu.zIndex = 100;
        const shade = shadeNode(this.menu, 'shade');
        this.layout(this.area);
        this.menu.addComponent(cc.BlockInputEvents);
        cc.tween(shade).to(.2, { opacity: 170 }, { easing: 'sineOut' }).start();
        const page = child(this.menu, 'nightMenu');
        const g = pen(page);
        rect(g, 580, won ? 484 : failed ? 388 : 448, 42, cream, 0, 0, gold, 5);
        const top = won ? 180 : failed ? 132 : 162;
        moodBasket(page, [0, 2]).setPosition(0, top);
        sparkle(g, -62, top + 3, 13, '#ed996b');
        sparkle(g, 67, top - 27, 9, '#ed996b');
        if (won) {
            label(page, '收纳完成', 0, 102, 42, ink);
            createSettlementMoodReward(page, this.beans, -42);
        } else if (failed) {
            label(page, '闯关失败', 0, 52, 42, ink);
            label(page, '看完视频，清空暂存格继续闯关', 0, -12, 26, ink);
        } else {
            label(page, '休息一下', 0, 82, 42, ink);
            label(page, '重来会清空这局的进度和道具', 0, 17, 26, ink);
        }
        let chosen = false;
        const bind = (node: cc.Node, run: () => void, retryable = false) => {
            button(node, () => {
                if (chosen || this.pending || this.busy || this.watching) return;
                // 复活由 watch 和 act 锁住并发，广告取消或核销失败后仍可重新选择。
                chosen = !retryable;
                run();
            });
        };
        const action = (name: string, title: string, x: number, y: number, icon: 'restart' | 'play' | 'back' | 'video',
            run: () => void) => {
            const n = activityControl(page, name, x, y, 224, 68, icon, title, 30, paused || icon === 'video');
            bind(n, run, icon === 'video');
        };
        const exit = () => {
            cc.tween(this.stage).to(.22, { y: this.stage.y - 100, scale: this.stage.scale * .8 },
                { easing: 'sineInOut' }).call(() => {
                this.stage.active = false;
                this.exit();
            }).start();
        };
        if (failed) {
            action('nightRestart', '再来一次', -124, -105, 'restart', () => void this.loadRound());
            action('nightRevive', '复活', 124, -105, 'video', () => void this.watch('revive'));
            // 保留一个退出途径，玩家可以直接回活动列表。
            const close = child(page, 'nightExit', 239, 144, 78, 78);
            const cross = pen(close);
            line(cross, '#82718b', 5, -10, -10, 10, 10);
            line(cross, '#82718b', 5, -10, 10, 10, -10);
            bind(close, exit);
        } else if (paused) {
            action('nightRestart', '重新开始', -124, -68, 'restart', () => void this.loadRound());
            action('nightContinue', '继续', 124, -68, 'play', () => this.resumeFromMenu());
            action('nightExit', this.exitTitle, 0, -162, 'back', exit);
        } else {
            action('nightExit', this.exitTitle, this.finished ? 0 : -124, -163, 'back', exit);
            if (!this.finished) action('nightContinue', '下一关', 124, -163, 'play', () => void this.loadRound());
        }
        appear(page);
    }
}
