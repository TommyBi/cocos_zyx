// Generated from assets/bundles/home/NightPuzzle.ts; run npm run sync:engine.
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NightPuzzle = exports.EMPTY = exports.LOCKED = void 0;
exports.LOCKED = -2;
exports.EMPTY = -1;
class NightPuzzle {
    constructor(level, order, pins, total) {
        this.level = level;
        this.order = order;
        this.pins = pins;
        this.total = total;
        this.collected = Array(12).fill(0);
        this.boxes = [exports.EMPTY, exports.EMPTY, exports.LOCKED, exports.LOCKED];
        this.holes = [exports.EMPTY, exports.EMPTY, exports.EMPTY, exports.EMPTY, exports.EMPTY];
        // 同色可以有多笔订单，每张订单对应独立的三格，提前直收的数量也记入对应批次。
        this.offsets = [0, 0, 0, 0];
        this.next = 0;
        this.selecting = false;
        this.replace(0);
        this.replace(1);
    }
    filled(box) {
        return Math.max(0, Math.min(3, (this.collected[this.boxes[box]] || 0) - this.offsets[box]));
    }
    get count() { return this.collected.reduce((total, n) => total + n, 0); }
    get won() { return this.count === this.total; }
    get full() { return !this.holes.includes(exports.EMPTY); }
    get lastHole() {
        const first = this.holes.indexOf(exports.EMPTY);
        return first >= 0 && this.holes.lastIndexOf(exports.EMPTY) === first;
    }
    left(plate) {
        return this.pins[plate].map((color, pin) => color === exports.EMPTY ? -1 : pin).filter(pin => pin >= 0);
    }
    canUse(reward) {
        if (this.selecting || this.won)
            return false;
        // 满格后只允许凭本次失败的复活视频继续，普通清孔不能用于复活。
        if (reward === 'revive')
            return this.full;
        if (this.full)
            return false;
        if (reward === 2 || reward === 3)
            return this.boxes[reward] === exports.LOCKED && this.nextIndex() < this.order.length;
        if (reward === 'hole')
            return this.holes.length < 7;
        if (reward === 'clear')
            return this.holes.some(color => color !== exports.EMPTY);
        return reward === 'melt' && this.pins.some((_, i) => this.left(i).length > 0);
    }
    // 飞行起点即占用目标槽，避免连续点按飞到同一格。道具越过临时孔，但仍计入对应颜色。
    route(color, direct) {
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
        const hole = this.holes.indexOf(exports.EMPTY);
        this.holes[hole] = color;
        return { hole };
    }
    take(plate, pin, direct) {
        const color = this.pins[plate][pin];
        this.pins[plate][pin] = exports.EMPTY;
        return { color, from: { plate, pin }, to: this.route(color, direct) };
    }
    pick(plate, pin) {
        var _a;
        if (this.selecting || this.full || ((_a = this.pins[plate]) === null || _a === void 0 ? void 0 : _a[pin]) === undefined || this.pins[plate][pin] === exports.EMPTY)
            return [];
        return [this.take(plate, pin, false)];
    }
    melt(plate) {
        if (this.full || !this.selecting || !this.pins[plate] || !this.left(plate).length)
            return [];
        this.selecting = false;
        return this.left(plate).map(pin => this.take(plate, pin, true));
    }
    offset(index) {
        let n = 0;
        for (let i = 0; i < index; i++)
            if (this.order[i] === this.order[index])
                n += 3;
        return n;
    }
    nextIndex() {
        let i = this.next;
        while (i < this.order.length && this.collected[this.order[i]] >= this.offset(i) + 3)
            i++;
        return i;
    }
    replace(box) {
        var _a;
        this.next = this.nextIndex();
        this.boxes[box] = (_a = this.order[this.next]) !== null && _a !== void 0 ? _a : exports.EMPTY;
        this.offsets[box] = this.offset(this.next);
        if (this.boxes[box] !== exports.EMPTY)
            this.next++;
    }
    drain(all, limit = this.holes.length) {
        const moves = [];
        this.holes.forEach((color, hole) => {
            if (moves.length >= limit || color === exports.EMPTY)
                return;
            if (!all && !this.boxes.some((c, i) => c === color && this.filled(i) < 3))
                return;
            this.holes[hole] = exports.EMPTY;
            moves.push({ color, from: { hole }, to: this.route(color, true) });
        });
        return moves;
    }
    reward(reward) {
        if (!this.canUse(reward))
            return [];
        if (typeof reward === 'number') {
            this.replace(reward);
            return this.drain(false);
        }
        if (reward === 'clear' || reward === 'revive')
            return this.drain(true);
        if (reward === 'hole') {
            // 四盒都已开启，无法再靠开盒回填。临满加格时顺带把最左两块送入提篮。
            const assist = this.lastHole && !this.boxes.includes(exports.LOCKED);
            this.holes.push(exports.EMPTY);
            if (assist)
                return this.drain(true, 2);
        }
        if (reward === 'melt')
            this.selecting = true;
        return [];
    }
    readyBoxes() {
        return this.boxes.map((color, box) => color >= 0 && this.filled(box) === 3 ? box : -1).filter(box => box >= 0);
    }
    // 盒子合盖动画结束后再换色。临时孔回填也可能引发下一次合盖。
    advance() {
        this.readyBoxes().forEach(box => this.replace(box));
        return this.drain(false);
    }
}
exports.NightPuzzle = NightPuzzle;
