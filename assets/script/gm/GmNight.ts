// Web Debug 专用。只操作当前可见盘面，不预读关卡、不改棋盘和道具数量。
import { cloudService, getApiBase } from '../manager/CloudService';
import { uimanager } from '../manager/UIManager';
import type { Reward } from '../manager/NightProtocol';
import type { NightGame, RoundSource } from '../../bundles/home/NightGame';

// 只读调试视图。生产组件不依赖控制器，改动游戏字段时由 TypeScript 检查。
type Table = cc.Component & {
    playbackRate: NightGame['playbackRate'];
    readonly roundId: NightGame['roundId'];
    readonly version: NightGame['version'];
    readonly puzzle: NightGame['puzzle'];
    readonly stage: NightGame['stage'];
    readonly buttons: NightGame['buttons'];
    readonly sheets: NightGame['sheets'];
    readonly physics: NightGame['physics'];
    readonly plates: NightGame['plates'];
    readonly disc: NightGame['disc'];
    readonly fades: NightGame['fades'];
    readonly flights: NightGame['flights'];
    readonly busy: NightGame['busy'];
    readonly pending: NightGame['pending'];
    readonly watching: NightGame['watching'];
    readonly paused: NightGame['paused'];
    readonly turn: NightGame['turn'];
    readonly menu: NightGame['menu'];
    readonly frontAt: NightGame['frontAt'];
    readonly touch: NightGame['touch'];
    readonly watch: NightGame['watch'];
    readonly loadRound: NightGame['loadRound'];
    readonly reveals: NightGame['reveals'];
    readonly finished: NightGame['finished'];
};

function find(name: string, node: cc.Node = cc.director.getScene()): cc.Node {
    if (!cc.isValid(node, true) || (!(node instanceof cc.Scene) && !node.activeInHierarchy)) return null;
    if (node.name === name) return node;
    for (const child of node.children) {
        const match = find(name, child);
        if (match) return match;
    }
    return null;
}
const table = () => find('nightGame', uimanager.getLayer('pages'))?.getComponent('NightGame') as Table;
const local = () => /^http:\/\/(localhost|127\.0\.0\.1):\d+\//.test(getApiBase());
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const actionName = (reward: Reward) => typeof reward === 'number' ? '开盒'
    : { revive: '复活', hole: '加格', clear: '清空', melt: '融化' }[reward];
const policies = ['优先开盒', '优先加格', '清空暂存', '融化纸片', '失败复活'];

function choose(game: Table) {
    const p = game.puzzle;
    let best: { world: cc.Vec2; score: number; match: boolean };
    game.sheets.forEach((sheet, i) => {
        if (!sheet.active || game.fades[i] !== 1) return;
        const pins = p.left(i);
        for (const j of pins) {
            const world = game.buttons[i][j].convertToWorldSpaceAR(cc.v2());
            const front = game.frontAt(world);
            if (p.selecting ? front !== i : game.physics.coveringPin(i, j) !== -1 ||
                (front >= 0 && game.plates[front].depth < game.plates[i].depth)) continue;
            const match = p.boxes.includes(p.pins[i][j]);
            const score = (match ? 1000 : 0) - game.plates[i].depth * 10 - pins.length;
            if (!best || best.score < score) best = { world, score, match };
        }
    });
    return best;
}

class NightRunner {
    autoAds = false;
    private rate: NightGame['playbackRate'] = 1;
    policy = 0;
    history: string[] = [];
    private game: Table;
    private timer: number;
    private running = false;
    private opening = false;
    private lastStep = '';
    private retries = 0;
    private nextAt = 0;
    private menuSeen: cc.Node;
    private adCount = 0;
    private adStarted = 0;
    private preview: { step: string; reward: Reward; until: number };
    private hud: cc.Label;

    get level() { return table()?.puzzle?.level || 1; }
    get active() { return !!this.game && this.game === table(); }
    get playing() { return this.active && this.running; }
    get speed() { return this.rate; }

    set speed(rate: NightGame['playbackRate']) {
        this.rate = rate;
        if (this.running && this.active) {
            this.game.playbackRate = rate;
            this.status();
        }
    }

    private setRunning(run: boolean) {
        this.running = run;
        if (cc.isValid(this.game, true)) this.game.playbackRate = run ? this.rate : 1;
    }

    get strategy() { return policies[this.policy]; }
    cycle() { this.policy = (this.policy + 1) % policies.length; }

    toggle(level: number) {
        if (!this.active || level !== this.level) return this.start(level, true);
        this.setRunning(!this.running);
        this.preview = null;
        this.retries = 0;
        this.nextAt = Date.now() + 350 / this.rate;
        uimanager.closeModal();
        this.status();
    }

    async start(level: number, run: boolean) {
        if (this.opening || !Number.isSafeInteger(level) || level < 1) return;
        if (!local()) return uimanager.showToast('请在本地试玩页测试活动');
        this.opening = true;
        this.setRunning(false);
        uimanager.closeModal();
        try {
            let game = table();
            const source: RoundSource = (previous, won) => {
                if (!local()) throw new Error('仅限本地试玩');
                return cloudService.postAuthenticated('/debug/night/start', {
                    level: previous ? previous + Number(won) : level,
                });
            };
            if (game) {
                // 飞行、换盒和广告核销必须走完，不能让旧回执进入下一局。
                for (let i = 0; i < 120 && (game.pending || game.watching || game.busy || game.flights?.length); i++) {
                    if (!cc.isValid(game, true) || uimanager.currentModal) return;
                    await wait(80);
                }
                if (game.pending || game.watching || game.busy || game.flights?.length || game !== table()) {
                    return uimanager.showToast('本局操作还未结束，请稍后重试');
                }
                await game.loadRound(source);
            } else {
                if (!find('activities')) find('activityEntry')?.emit('click');
                for (let i = 0; i < 120 && !find('nightButtons') && find('activities'); i++) await wait(80);
                const card = find('nightButtons');
                if (!card) return uimanager.showToast('请先返回首页，或打开活动中心');
                card.emit('click', null, source);
                game = table();
            }
            if (!game || !cc.isValid(game, true)) return;
            this.game = game;
            this.setRunning(run);
            this.adCount = 0;
            this.preview = null;
            this.retries = 0;
            this.nextAt = 0;
            window.clearInterval(this.timer);
            this.timer = window.setInterval(() => this.tick(), 1000 / 60);
        } finally {
            this.opening = false;
        }
    }

    private status() {
        const game = this.game;
        if (!game?.stage?.activeInHierarchy) return;
        const header = game.stage.getChildByName('nightHeader');
        if (!cc.isValid(this.hud, true) || this.hud.node.parent.parent !== header) {
            const badge = uimanager.createRect(header, 'gmNightStatus', 150, 70, new cc.Color(55, 87, 76), 245, 17, 263, -3);
            this.hud = uimanager.createLabel(badge, '', 0, 0, 16, new cc.Color(255, 245, 218), 149, 64);
        }
        const mode = !this.running ? '已暂停' : game.watching ? '视频中' : game.paused ? '等待中'
            : this.preview ? '将' + actionName(this.preview.reward) : '自动 ×' + this.rate;
        const text = '测试 · ' + mode + '\n' + game.version + '步  ' + this.adCount + '次广告';
        if (this.hud.string !== text) {
            this.hud.string = text;
            uimanager.applyTypography(this.hud);
        }
    }

    private async watch(reward: Reward) {
        const g = this.game, p = g.puzzle;
        const version = g.version;
        const reason = actionName(reward);
        const log = '第' + p.level + '关 · ' + version + '步 · ' + Math.floor(100 * p.count / p.total) + '% · ' + reason;
        this.history.unshift(log + ' · 等待');
        this.history.length = Math.min(10, this.history.length);
        this.adCount++;
        this.adStarted = Date.now();
        await g.watch(reward);
        if (this.game !== g || !cc.isValid(g, true)) return;
        this.adStarted = 0;
        const ok = g.version !== version;
        this.history[0] = log + (ok ? ' · 完成' : ' · 未完成');
        if (!ok) this.setRunning(false);
        this.nextAt = Date.now() + (reward === 'melt' && find('nightMeltGuide', g.stage) ? 1250 : 450 / this.rate);
    }

    private tick() {
        const g = this.game;
        if (!cc.isValid(g, true) || !g.node.activeInHierarchy) {
            window.clearInterval(this.timer);
            this.game = null;
            this.setRunning(false);
            return;
        }
        if (!g.puzzle || this.opening || g.pending) return;
        this.status();
        if (!this.running || !local() || document.hidden) return;
        if (g.watching || uimanager.currentModal) {
            // 只响应此次自动操作唤起的本地网页模拟对话框。时间限制和凭证仍由原服务核验。
            if (this.autoAds && g.watching && this.adStarted && Date.now() - this.adStarted > 1500) {
                const complete = uimanager.currentModal?.getChildByName('panel')?.getChildByName('button_模拟观看完成');
                if (complete) {
                    this.adStarted = 0;
                    complete.emit(cc.Node.EventType.TOUCH_END, { stopPropagation() {} });
                }
            }
            return;
        }
        if (g.turn || g.busy || g.reveals.length || Date.now() < this.nextAt) return;
        if (g.menu) {
            if (this.menuSeen !== g.menu) {
                this.menuSeen = g.menu;
                // 失败后留出复活广告前的观察时间，通关等待跟随推关倍速。
                this.nextAt = Date.now() + (g.menu.name === 'nightWon' ? 1200 / this.rate : 1200);
            } else if (g.menu.name === 'nightWon') {
                if (g.finished) this.setRunning(false);
                else find('nightContinue', g.menu)?.emit('click');
            } else if (g.menu.name === 'nightFailed') void this.watch('revive');
            return;
        }
        if (g.paused || g.puzzle.won || g.puzzle.full) return;
        const choice = choose(g);
        const step = g.roundId + '/' + g.version;
        if (this.preview) {
            if (this.preview.step === step && Date.now() < this.preview.until) return;
            if (this.preview.step !== step) this.preview = null;
        }
        this.retries = step === this.lastStep ? this.retries + 1 : 0;
        this.lastStep = step;
        if (this.retries > 12) {
            this.setRunning(false);
            return uimanager.showToast('未找到可取的心情块，已暂停');
        }
        this.nextAt = Date.now() + 850 / this.rate;
        if (!choice || this.retries % 3 === 2) {
            // 与手转圆盘共用刚体重力方向，等待遮挡发生变化。
            g.disc.angle += 67;
            g.physics.setDiscAngle(g.disc.angle);
            if (choice) this.nextAt += 300 / this.rate;
            return;
        }
        const p = g.puzzle;
        if (!p.selecting && this.policy !== 4 && p.lastHole && !choice.match) {
            if (g.flights.length) return;
            const reward = this.policy === 3 ? 'melt' : this.policy === 2 ? 'clear'
                : this.policy === 1 && p.canUse('hole') ? 'hole' : p.canUse(2) ? 2 : p.canUse(3) ? 3 : 'clear';
            // 留出一段无遮挡时间。用户可以在这里暂停或手动取块，等待后重新检查盘面。
            if (this.preview?.reward !== reward) {
                this.preview = { step, reward, until: Date.now() + 1250 };
                this.lastStep = '';
                return;
            }
            this.preview = null;
            void this.watch(reward);
        } else {
            this.preview = null;
            g.touch(choice.world);
        }
    }
}

export const gmNight = new NightRunner();
