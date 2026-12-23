import { uimanager } from '../../script/manager/UIManager';
import { child, cream, gold, label, pen, rect, tint, toolIcon } from './NightArt';

type Tip = { text: string; icon?: 'hole' | 'clear' | 'melt' };
const tips: Tip[] = [
    { text: '同色心情块，三个装一篮' },
    { text: '优先收集与上方盒子同色的心情块' },
    { text: '被挡住了？试试转动圆盘' },
    { text: '纸片只剩一块时，会自由摆动' },
    { text: '新盒子会自动收走暂存的同色块' },
    { icon: 'hole', text: '可以增加一个暂存格' },
    { icon: 'clear', text: '可以清空暂存格' },
    { icon: 'melt', text: '可以融化整张纸片' },
    { text: '收集开心豆，点亮更多足迹风景' },
];
const PERIOD = 5, FADE = .32, SIZE = 27;

export class NightTips {
    private readonly text: cc.Label;
    private readonly prefix: cc.Node;
    private readonly icon: cc.Node;
    private remaining: Tip[] = [];
    private current: Tip;
    private elapsed = 0;
    private status = '';

    constructor(parent: cc.Node, tutorial: boolean, previous?: NightTips) {
        const paper = child(parent, 'tipPaper', 0, 101);
        rect(pen(paper), 530, 50, 25, '#416857');
        this.text = label(paper, '', 0, 0, SIZE, cream, 490);
        this.prefix = label(paper, '使用', 0, 0, SIZE, cream, 66).node;
        this.icon = child(paper, 'tipIcon');
        if (previous) {
            // 同一次进入活动，重开和下一关都接着读。只复制进度，旧场景节点能正常释放。
            this.remaining = previous.remaining.slice();
            this.current = previous.current;
            this.elapsed = previous.elapsed;
            this.showCurrent();
        } else this.next(tutorial);
    }

    // 每轮九条各一次，跨轮也不连续重复。首关先给最基础的收集规则。
    private next(tutorial = false): void {
        if (!this.remaining.length) this.remaining = tips.slice();
        const choices = this.remaining.filter(t => t !== this.current);
        this.current = tutorial ? tips[0] : choices[Math.floor(Math.random() * choices.length)];
        this.remaining.splice(this.remaining.indexOf(this.current), 1);
        this.showCurrent();
    }

    private showCurrent(): void {
        const { text, icon } = this.current;
        this.prefix.active = this.icon.active = !!icon;
        // “使用”、图标与后半句作为一行居中。预留两个汉字宽度放图标及左右留白。
        this.text.node.x = icon ? SIZE * 2 : 0;
        this.text.node.width = icon ? 490 - SIZE * 4 : 490;
        if (icon) {
            this.icon.scale = icon === 'hole' ? .58 : .51;
            this.icon.x = (2 - text.length) * SIZE / 2;
            this.prefix.x = this.icon.x - 2 * SIZE;
        }
        this.text.string = text;
        this.text.node.color = tint(cream);
        uimanager.applyTypography(this.text);
        this.fade(this.alpha());
    }

    private alpha(): number {
        const t = Math.min(1, this.elapsed / FADE, (PERIOD - this.elapsed) / FADE);
        return Math.round(255 * t * t * (3 - 2 * t));
    }

    private fade(alpha: number): void {
        this.text.node.opacity = alpha;
        if (!this.current.icon) return;
        this.prefix.opacity = alpha;
        // Graphics 的颜色烘在顶点里，图标需要随文字重新写入透明度。
        toolIcon(this.icon, this.current.icon, false, alpha);
    }

    setStatus(message: string): void {
        if (message === this.status) return;
        this.status = message;
        if (!message) return this.showCurrent();
        this.prefix.active = this.icon.active = false;
        this.text.node.x = 0;
        this.text.node.width = 490;
        this.text.node.opacity = 255;
        this.text.node.color = tint(message === '收纳完成' ? cream : gold);
        this.text.string = message;
        uimanager.applyTypography(this.text);
    }

    update(dt: number): void {
        if (this.status || !this.text.node.activeInHierarchy) return;
        this.elapsed += dt;
        if (this.elapsed >= PERIOD) {
            this.elapsed %= PERIOD;
            return this.next();
        }
        const alpha = this.alpha();
        if (this.text.node.opacity !== alpha) this.fade(alpha);
    }
}
