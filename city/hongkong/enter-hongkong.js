// Only the Hong Kong trial launcher selects the station automatically.
(() => {
    if (!document.referrer) return;
    const source = new URL(document.referrer);
    if (source.origin !== location.origin || source.pathname !== '/footprints-v4.html' ||
        source.searchParams.get('city') !== 'hongkong') return;
    const lastLock = source.searchParams.get('completion') === '1';
    function find(name, root = window.cc?.director?.getScene()) {
        if (!root || (!(root instanceof cc.Scene) && !root.activeInHierarchy)) return;
        if (root.name === name) return root;
        for (const child of root.children) {
            const hit = find(name, child);
            if (hit) return hit;
        }
    }
    function press(name) {
        const button = find(name);
        if (!button || button.getComponent(cc.Button)?.interactable === false) return false;
        button.emit(cc.Node.EventType.TOUCH_END, { getLocation: () => cc.v2(), stopPropagation() {} });
        return true;
    }
    const deadline = Date.now() + 45000;
    let entered = false;
    const timer = setInterval(() => {
        if (Date.now() > deadline) return clearInterval(timer);
        if (!entered) {
            entered = press('footprintsEntry');
            return;
        }
        const panel = find('footprintsOverlay')?._components.find(component => Array.isArray(component.cities));
        if (!panel?.city || panel.loading || panel.busy) return;
        if (panel.city.id !== 'hongkong') {
            press('footprintsRouteTab-港澳台');
            return;
        }
        if (!lastLock || (panel.canvas?.full && press('footprintsCityAction'))) clearInterval(timer);
    }, 120);
})();
