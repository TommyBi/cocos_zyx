import { child, cream, dot, line, paintPlate, pen, sparkle, toolIcon } from './NightArt';
import type { Plate, Point } from './NightShapes';

// 按盘面时间推进。节点都归属本局，重开时和旧盘面一起销毁。
export type ToolEffect = (dt: number) => boolean;

function timeline(duration: number, paint: (t: number) => void, end: () => void): ToolEffect {
    let elapsed = 0;
    paint(0);
    return dt => {
        elapsed += dt;
        const t = Math.min(1, elapsed / duration);
        paint(t);
        if (t < 1) return false;
        end();
        return true;
    };
}

export function extendTray(slot: cc.Node): ToolEffect {
    const badge = child(slot, 'extraSlot');
    toolIcon(badge, 'hole');
    const rays = pen(child(slot, 'newSlotStars'));
    return timeline(.68, t => {
        const drop = Math.min(1, t / .56);
        slot.y = -72 * (1 - drop) ** 2;
        slot.angle = -18 * (1 - drop);
        slot.scale = .35 + .65 * drop + .16 * Math.sin(drop * Math.PI);
        badge.opacity = 255 * Math.min(1, (1 - t) * 3);
        rays.clear();
        if (t < .4) return;
        const u = (t - .4) / .6;
        for (let i = 0; i < 5; i++) {
            const a = 2 * Math.PI * i / 5, r = 29 + 21 * u;
            sparkle(rays, Math.sin(a) * r, Math.cos(a) * r, 11 * Math.sin(Math.PI * u), i % 2 ? cream : '#ffbd36');
        }
    }, () => {
        badge.destroy();
        rays.node.destroy();
    });
}

// 扫帚到达每一格时，里面的心情块沿原收集路径飞出，格底跟着弹起再落回。
export const sweepDelay = (hole: number) => .13 + hole * .087;
export function sweepTray(tray: cc.Node, slots: cc.Node[]): ToolEffect {
    const root = child(tray, 'traySweep');
    root.zIndex = 10;
    const marks = pen(root);
    const broom = child(root, 'sweepingBroom');
    toolIcon(broom, 'clear');
    broom.scale = 1.6;
    const duration = sweepDelay(slots.length) + .24;
    return timeline(duration, t => {
        const time = duration * t;
        const travel = (time - sweepDelay(0)) / .087;
        broom.x = slots[0].x + 66 * Math.min(slots.length - .35, travel) + 18;
        broom.y = 21 + 11 * Math.sin(t * Math.PI * 4);
        broom.angle = -36 + 13 * Math.cos(t * Math.PI * 4);
        broom.opacity = 255 * Math.min(1, 7 * t, 4 * (1 - t));
        marks.clear();
        slots.forEach((slot, i) => {
            const u = (time - sweepDelay(i)) / .31;
            const lift = u > 0 && u < 1 ? Math.sin(Math.PI * u) : 0;
            slot.y = 27 * lift;
            slot.angle = -12 * lift;
            slot.scale = 1 - .39 * lift;
            if (lift > 0) {
                sparkle(marks, slot.x - 18, 26 + 32 * u, 11 * lift, cream);
                dot(marks, slot.x + 21, 18 + 40 * u, 5 * lift, '#ffce61');
            }
        });
    }, () => root.destroy());
}

// 将纸片轮廓转到竖直坐标系。转盘转过任意角度，药滴仍然向下流。
export function dissolvePaper(sheet: cc.Node, plate: Plate, discAngle: number, contact: cc.Vec2): ToolEffect {
    const angle = (sheet.angle + discAngle) * Math.PI / 180;
    const sin = Math.sin(angle), cos = Math.cos(angle);
    const upright = (p: Point) => ({ x: p.x * cos - p.y * sin, y: p.x * sin + p.y * cos });
    const points = plate.edge.map(upright), hit = upright(contact);
    const max = Math.max(...points.map(p => p.y)), min = Math.min(...points.map(p => p.y));
    const surface = child(sheet, 'meltingPaper');
    surface.angle = -sheet.angle - discAngle;
    const g = pen(surface), liquid = pen(child(surface, 'reagent'));
    const body = { ...plate, pins: [], edge: points };
    pen(sheet).clear();
    // 逐边求液面交点，保留纸片尚未化开的下半部。轮廓退去时留下长短不同的液滴。
    return timeline(.89, t => {
        g.clear();
        liquid.clear();
        const u = Math.max(0, Math.min(1, (t - .13) / .67));
        const y = max - (max - min) * u;
        const edge: Point[] = [];
        const cuts: number[] = [];
        points.forEach((a, i) => {
            const b = points[(i + 1) % points.length];
            if (a.y <= y) edge.push(a);
            if ((a.y <= y) === (b.y <= y)) return;
            const x = a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y);
            edge.push({ x, y });
            cuts.push(x);
        });
        if (edge.length > 2 && u < 1) {
            body.edge = edge;
            paintPlate(g, body, false, 1 - u * .6);
        }
        if (t < .23) {
            const d = Math.min(1, t / .13);
            const r = Math.max(0, 1 - Math.max(0, t - .13) / .1);
            dot(liquid, hit.x, hit.y + 60 * (1 - d * d), (10 + 23 * (1 - r)) * r, '#c2a5ff');
            sparkle(liquid, hit.x, hit.y, 26 * d * r, cream);
        }
        cuts.sort((a, b) => a - b);
        for (let i = 1; i < cuts.length; i += 2) {
            const l = cuts[i - 1], r = cuts[i];
            if (r - l < 4) continue;
            const w = (r - l) / 5, wave: number[] = [];
            for (let j = 0; j <= 40; j++) {
                const x = l + w * j / 8, phase = j * Math.PI / 4;
                const depth = (15 + 10 * Math.sin(u * 12 + j * .22)) * Math.sin(u * Math.PI);
                const drip = Math.pow(.5 - .5 * Math.cos(phase), 3);
                wave.push(x, y - Math.min(w * .55, depth) * drip);
            }
            line(liquid, '#cfaaed', 12, ...wave);
            line(liquid, '#f5defd', 5, ...wave);
        }
        for (let i = 0; i < 9; i++) {
            const q = (t - .13 - i * .065) / .34;
            if (q <= 0 || q >= 1) continue;
            const p = points[Math.floor(i * points.length / 9)];
            const x = p.x * .7, v = p.y * .7 - 63 * q * q, r = 9 * Math.sin(q * Math.PI);
            dot(liquid, x, v, r, '#af84e6');
            dot(liquid, x - r * .2, v + r * .25, r * .43, cream);
        }
    }, () => {
        sheet.active = false;
        surface.destroy();
    });
}
