import type { Reward } from '../../script/manager/NightProtocol';

export const LOCKED = -2;
export const EMPTY = -1;
export type Destination = { box: number; cell: number } | { hole: number } | { basket: true };
export type Transfer = { color: number; from: { plate: number; pin: number } | { hole: number }; to: Destination };

export class NightPuzzle {
    readonly collected = Array<number>(12).fill(0);
    readonly boxes = [EMPTY, EMPTY, LOCKED, LOCKED];
    readonly holes = [EMPTY, EMPTY, EMPTY, EMPTY, EMPTY];
    // 同色可以有多笔订单，每张订单对应独立的三格，提前直收的数量也记入对应批次。
    private offsets = [0, 0, 0, 0];
    next = 0;
    selecting = false;

    constructor(readonly level: number, readonly order: number[], readonly pins: number[][], readonly total: number) {
        this.replace(0);
        this.replace(1);
    }

    filled(box: number): number {
        return Math.max(0, Math.min(3, (this.collected[this.boxes[box]] || 0) - this.offsets[box]));
    }

    get count(): number { return this.collected.reduce((total, n) => total + n, 0); }
    get won(): boolean { return this.count === this.total; }
    get full(): boolean { return !this.holes.includes(EMPTY); }
    get lastHole(): boolean {
        const first = this.holes.indexOf(EMPTY);
        return first >= 0 && this.holes.lastIndexOf(EMPTY) === first;
    }

    left(plate: number): number[] {
        return this.pins[plate].map((color, pin) => color === EMPTY ? -1 : pin).filter(pin => pin >= 0);
    }

    canUse(reward: Reward): boolean {
        if (this.selecting || this.won) return false;
        // 满格后只允许凭本次失败的复活视频继续，普通清孔不能用于复活。
        if (reward === 'revive') return this.full;
        if (this.full) return false;
        if (reward === 2 || reward === 3) return this.boxes[reward] === LOCKED && this.nextIndex() < this.order.length;
        if (reward === 'hole') return this.holes.length < 7;
        if (reward === 'clear') return this.holes.some(color => color !== EMPTY);
        return reward === 'melt' && this.pins.some((_, i) => this.left(i).length > 0);
    }

    // 飞行起点即占用目标槽，避免连续点按飞到同一格。道具越过临时孔，但仍计入对应颜色。
    private route(color: number, direct: boolean): Destination {
        // 两个同色订单同屏时先填较早的一盒，即使它排在更右侧。
        const box = this.boxes.findIndex((c, i) => c === color && this.offsets[i] <= this.collected[c] && this.filled(i) < 3);
        if (box >= 0) {
            const cell = this.filled(box);
            this.collected[color]++;
            return { box, cell };
        }
        if (direct) {
            this.collected[color]++;
            return { basket: true };
        }
        const hole = this.holes.indexOf(EMPTY);
        this.holes[hole] = color;
        return { hole };
    }

    private take(plate: number, pin: number, direct: boolean): Transfer {
        const color = this.pins[plate][pin];
        this.pins[plate][pin] = EMPTY;
        return { color, from: { plate, pin }, to: this.route(color, direct) };
    }

    pick(plate: number, pin: number): Transfer[] {
        if (this.selecting || this.full || this.pins[plate]?.[pin] === undefined || this.pins[plate][pin] === EMPTY) return [];
        return [this.take(plate, pin, false)];
    }

    melt(plate: number): Transfer[] {
        if (this.full || !this.selecting || !this.pins[plate] || !this.left(plate).length) return [];
        this.selecting = false;
        return this.left(plate).map(pin => this.take(plate, pin, true));
    }

    private offset(index: number): number {
        let n = 0;
        for (let i = 0; i < index; i++) if (this.order[i] === this.order[index]) n += 3;
        return n;
    }

    nextIndex(): number {
        let i = this.next;
        while (i < this.order.length && this.collected[this.order[i]] >= this.offset(i) + 3) i++;
        return i;
    }

    private replace(box: number): void {
        this.next = this.nextIndex();
        this.boxes[box] = this.order[this.next] ?? EMPTY;
        this.offsets[box] = this.offset(this.next);
        if (this.boxes[box] !== EMPTY) this.next++;
    }

    private drain(all: boolean, limit = this.holes.length): Transfer[] {
        const moves: Transfer[] = [];
        this.holes.forEach((color, hole) => {
            if (moves.length >= limit || color === EMPTY) return;
            if (!all && !this.boxes.some((c, i) => c === color && this.filled(i) < 3)) return;
            this.holes[hole] = EMPTY;
            moves.push({ color, from: { hole }, to: this.route(color, true) });
        });
        return moves;
    }

    reward(reward: Reward): Transfer[] {
        if (!this.canUse(reward)) return [];
        if (typeof reward === 'number') {
            this.replace(reward);
            return this.drain(false);
        }
        if (reward === 'clear' || reward === 'revive') return this.drain(true);
        if (reward === 'hole') {
            // 四盒都已开启，无法再靠开盒回填。临满加格时顺带把最左两块送入提篮。
            const assist = this.lastHole && !this.boxes.includes(LOCKED);
            this.holes.push(EMPTY);
            if (assist) return this.drain(true, 2);
        }
        if (reward === 'melt') this.selecting = true;
        return [];
    }

    readyBoxes(): number[] {
        return this.boxes.map((color, box) => color >= 0 && this.filled(box) === 3 ? box : -1).filter(box => box >= 0);
    }

    // 盒子合盖动画结束后再换色。临时孔回填也可能引发下一次合盖。
    advance(): Transfer[] {
        this.readyBoxes().forEach(box => this.replace(box));
        return this.drain(false);
    }
}
