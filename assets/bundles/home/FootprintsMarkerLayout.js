const lockWidth = 101;
const lockHeight = 119;

// Anchor each lock to its decoration, keeping its entire hit area inside the playable pane.
// Floating controls (e.g. the development GM button) are outside the city unlock sequence.
function lockAnchor(target, bounds, floating) {
    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
    const x = clamp(target.x, bounds.left, bounds.right);
    const y = clamp(target.y, bounds.bottom, bounds.top);
    const clear = (x, y) => floating.every(rect => Math.abs(rect.x - x) >= rect.halfWidth - 1e-6
        || Math.abs(rect.y - y) >= rect.halfHeight - 1e-6);
    if (clear(x, y)) return { x, y };
    const xs = [x, bounds.left, bounds.right], ys = [y, bounds.bottom, bounds.top];
    for (const rect of floating) {
        xs.push(clamp(rect.x - rect.halfWidth, bounds.left, bounds.right), clamp(rect.x + rect.halfWidth, bounds.left, bounds.right));
        ys.push(clamp(rect.y - rect.halfHeight, bounds.bottom, bounds.top), clamp(rect.y + rect.halfHeight, bounds.bottom, bounds.top));
    }
    let best = { x, y }, distance = Infinity;
    for (const cx of xs) {
        for (const cy of ys) {
            const d = (cx - target.x) ** 2 + (cy - target.y) ** 2;
            if (d < distance && clear(cx, cy)) {
                best = { x: cx, y: cy };
                distance = d;
            }
        }
    }
    return best;
}

function locksOverlap(a, b) {
    return Math.abs(a.x - b.x) < lockWidth && Math.abs(a.y - b.y) < lockHeight;
}

// Slots follow the city's exploration order. A later lock waits for each overlapping predecessor,
// even if that predecessor is itself waiting. Separate locations stay independently tappable.
function visibleLocks(candidates, opening) {
    return candidates.filter(({ spot }, index) => !opening.some(other => locksOverlap(spot, other))
        && !candidates.slice(0, index).some(earlier => locksOverlap(spot, earlier.spot)));
}

module.exports = { lockWidth, lockHeight, lockAnchor, visibleLocks };
