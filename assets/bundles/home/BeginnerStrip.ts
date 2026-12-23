import type { Task } from '../../script/manager/TaskProtocol';
import { rewardTile, taskNotebook, progressBar } from './TaskWidgets';
import { button, child, dot, label, line, pen, rect, sparkle } from './NightArt';
import { claimable } from './TaskState';

const width = 316, height = 92, pad = 16;
export const STRIP_SPACE = height + 2 * pad;
const dock = pad, hidden = dock + width + 2 * pad;
const cream = '#fff9e8', ink = '#603e32';

export function rewardDot(parent: cc.Node, x: number, y: number): cc.Node {
    const node = child(parent, 'rewardDot', x, y);
    const g = pen(node);
    dot(g, 0, 0, 19, '#ba4236');
    dot(g, 0, 0, 18, cream);
    dot(g, 0, 0, 15, '#ef4234');
    line(g, cream, 4.6, 0, 8, 0, -1);
    dot(g, 0, -7, 2.6, cream);
    cc.tween(node).repeatForever(cc.tween().to(.6, { scale: 1.10 }, { easing: 'sineInOut' })
        .to(.6, { scale: 1 }, { easing: 'sineInOut' })).start();
    return node;
}

// 光晕与纸条同形。只生成一次小纹理，逐帧调整透明度，不重绘文字和进度条。
let halo: cc.SpriteFrame;
function glow(parent: cc.Node): void {
    const w = width + 2 * pad, h = height + 2 * pad;
    if (!halo) {
        const pixels = new Uint8Array(w * h * 4);
        const radius = 24;
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                const dx = pad + radius - x;
                const dy = Math.abs(y - h / 2) - height / 2 + radius;
                const d = Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(0, Math.max(dx, dy)) - radius;
                const i = (y * w + x) * 4;
                const rim = Math.max(0, 1 - Math.abs(d) / 5);
                pixels[i] = 255;
                pixels[i + 1] = d < 0 ? 248 : 162 + 89 * rim;
                pixels[i + 2] = 44 + 138 * rim;
                pixels[i + 3] = d < 0 ? 110 + 145 * rim : 255 * Math.pow(Math.max(0, 1 - d / pad), 1.6);
            }
        }
        const texture = new cc.Texture2D();
        texture.initWithData(pixels, cc.Texture2D.PixelFormat.RGBA8888, w, h);
        texture.packable = false;
        halo = new cc.SpriteFrame(texture);
        halo.addRef();
    }
    const n = child(parent, 'beginnerGlow');
    n.addComponent(cc.Sprite).spriteFrame = halo;
    n.opacity = 50;
    cc.tween(n).repeatForever(cc.tween().to(.62, { opacity: 255 }, { easing: 'sineInOut' })
        .to(.7, { opacity: 50 }, { easing: 'sineInOut' })).start();
    for (const side of [-1, 1]) {
        const star = child(parent, 'glint', side === 1 ? 88 : -128, side * 41);
        const g = pen(star);
        sparkle(g, 0, 0, 14, '#ee932b');
        sparkle(g, 0, 0, 11, '#ffffed');
        const offset = side === 1 ? 0 : .3;
        star.scale = .4;
        cc.tween(star).repeatForever(cc.tween().delay(offset)
            .to(.5, { scale: 1.18 }, { easing: 'sineOut' }).to(.5, { scale: .4 }, { easing: 'sineInOut' })
            .delay(.32 - offset)).start();
    }
}

function drawNote(parent: cc.Node, task: Task): cc.Node {
    const note = child(parent, 'taskNote');
    const ready = claimable(task);
    const g = pen(note);
    // 右端延伸至裁剪框外，按压或收回时仍保持贴边。
    rect(g, width + 32, height, 24, ready ? '#ffbe46' : '#fff3cf', 16, 0, ready ? '#ce6330' : '#bd935f', 3);
    if (ready) glow(note);
    taskNotebook(note, -115, 0, ready);
    const title = label(note, task.title, 0, 19, 28, ink, 148);
    title.node.name = 'beginnerTitle';
    title.horizontalAlign = cc.Label.HorizontalAlign.LEFT;
    progressBar(note, 'beginner', 0, -18, 148, 32, task.progress, task.target);
    rewardTile(note, 'beginnerReward', 116, 0, 64, task.reward);
    return note;
}

export class BeginnerStrip {
    private entry: cc.Node;
    private note: cc.Node;
    private shown: Task = null;
    private next: Task = null;
    private moving = false;
    private busy = false;

    constructor(root: cc.Node, right: number, y: number, onTap: () => void) {
        const w = width + 2 * pad;
        const slot = child(root, 'beginnerSlot', right - w / 2, y, w, STRIP_SPACE);
        slot.addComponent(cc.Mask).type = cc.Mask.Type.RECT;
        const entry = this.entry = child(slot, 'beginnerEntry', hidden, 0, width, height);
        entry.active = false;
        button(entry, onTap);
    }

    public dispose(): void {
        cc.Tween.stopAllByTarget(this.entry);
    }

    public sync(task: Task, busy: boolean): void {
        this.next = task;
        this.busy = busy;
        if (this.moving) return;
        const control = this.entry.getComponent(cc.Button);
        if (this.shown?.id === task?.id) {
            if (task && (this.shown.progress !== task.progress || this.shown.reward !== task.reward)) this.redraw();
            control.interactable = !!task && !busy;
            return;
        }
        control.interactable = false;
        this.moving = true;
        if (!this.shown) this.reveal();
        else cc.tween(this.entry).to(.24, { x: hidden }, { easing: 'quadIn' }).delay(.06)
            .call(() => this.reveal()).start();
    }

    private redraw(): void {
        if (this.note) {
            this.note.removeFromParent();
            this.note.destroy();
        }
        this.shown = this.next;
        this.note = this.shown && drawNote(this.entry, this.shown);
    }

    private reveal(): void {
        // 完全收进右侧才换内容。期间若回到首页或同步进度，始终采用最新回包。
        this.redraw();
        this.entry.active = !!this.shown;
        if (!this.shown) {
            this.moving = false;
            return;
        }
        cc.tween(this.entry).to(.35, { x: dock }, { easing: 'cubicOut' }).call(() => {
            this.moving = false;
            this.sync(this.next, this.busy);
        }).start();
    }
}
