type LockPose = { lift: number; angle: number; glint: number; opacity: number; opens?: true };

/** Closed, anticipation, spring, open hold, then dissolve. The same artwork is used for the idle lock. */
export const lockFrameSeconds = .052;
export const unlockLockFrames: readonly LockPose[] = [
    { lift: 0, angle: 0, glint: 0, opacity: 255 },
    { lift: -2, angle: -3, glint: 0, opacity: 255 },
    { lift: 0, angle: -2, glint: 0, opacity: 255 },
    { lift: 6, angle: 9, glint: 0, opacity: 255 },
    { lift: 10, angle: 22, glint: .55, opacity: 255, opens: true },
    { lift: 10, angle: 36, glint: .92, opacity: 255 },
    { lift: 7, angle: 33, glint: 1, opacity: 255 },
    { lift: 5, angle: 30, glint: .82, opacity: 255 },
    { lift: 5, angle: 30, glint: .52, opacity: 225 },
    { lift: 5, angle: 30, glint: .25, opacity: 143 },
    { lift: 5, angle: 30, glint: .1, opacity: 61 },
    { lift: 5, angle: 30, glint: 0, opacity: 0 },
];

export function createLockGlyph(parent: cc.Node): cc.Node {
    const glyph = new cc.Node('lockGlyph');
    parent.addChild(glyph);
    glyph.y = 21;
    const brush = glyph.addComponent(cc.Graphics);
    brush.lineCap = cc.Graphics.LineCap.ROUND;
    paintLockFrame(glyph, unlockLockFrames[0]);
    return glyph;
}

export function drawVideoBadge(parent: cc.Node): void {
    const icon = new cc.Node('videoGlyph');
    parent.addChild(icon);
    const brush = icon.addComponent(cc.Graphics);
    brush.fillColor = new cc.Color(68, 110, 91);
    brush.roundRect(-21, -13, 42, 26, 8);
    brush.fill();
    brush.fillColor = new cc.Color(255, 246, 219);
    brush.moveTo(-5, 8);
    brush.lineTo(9, 0);
    brush.lineTo(-5, -8);
    brush.close();
    brush.fill();
}

export function paintLockFrame(glyph: cc.Node, pose: LockPose): void {
    const brush = glyph.getComponent(cc.Graphics);
    brush.clear();
    glyph.opacity = pose.opacity;
    const angle = pose.angle * Math.PI / 180;
    const sine = Math.sin(angle);
    const cosine = Math.cos(angle);
    const hinge = -17;
    const origin = 3 + pose.lift;

    // Rotate the shackle around its left leg so the right leg visibly lifts out of the lock.
    const transform = (x: number, y: number): cc.Vec2 =>
        cc.v2(hinge + x * cosine - y * sine, origin + x * sine + y * cosine);
    const start = transform(0, 0);
    const left = transform(0, 16);
    const crownLeft = transform(0, 41);
    const crownRight = transform(34, 41);
    const right = transform(34, 16);
    const end = transform(34, 0);
    for (const [width, color] of [[7, new cc.Color(165, 121, 74)], [4, new cc.Color(255, 240, 210)]] as [number, cc.Color][]) {
        brush.strokeColor = color;
        brush.lineWidth = width;
        brush.moveTo(start.x, start.y);
        brush.lineTo(left.x, left.y);
        brush.bezierCurveTo(crownLeft.x, crownLeft.y, crownRight.x, crownRight.y, right.x, right.y);
        brush.lineTo(end.x, end.y);
        brush.stroke();
    }

    brush.roundRect(-31, -23, 62, 39, 13);
    brush.fillColor = new cc.Color(239, 203, 143);
    brush.strokeColor = new cc.Color(170, 126, 78);
    brush.lineWidth = 2;
    brush.fill();
    brush.stroke();
    brush.fillColor = new cc.Color(223, 155, 131);
    brush.roundRect(-23, -12, 8, 9, 3);
    brush.roundRect(15, -12, 8, 9, 3);
    brush.fill();
    brush.fillColor = new cc.Color(141, 91, 59);
    brush.roundRect(-5, -13, 10, 12, 4);
    brush.fill();

    if (pose.glint > 0) {
        const size = pose.glint;
        brush.fillColor = new cc.Color(255, 229, 157, Math.round(230 * size));
        brush.moveTo(38, 31 + 9 * size);
        brush.lineTo(38 + 5 * size, 31);
        brush.lineTo(38, 31 - 9 * size);
        brush.lineTo(38 - 5 * size, 31);
        brush.close();
        brush.circle(27, 47, 2.6 * size);
        brush.fill();
    }
}
