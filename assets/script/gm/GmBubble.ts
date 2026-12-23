/**
 * GM 悬浮气泡（Web Debug 专用）。
 *
 * 本目录（assets/script/gm/）是 GM 能力的唯一载体：微信构建前由 scripts/strip-gm-code.js
 * 整体剥离，微信产物不包含任何 GM UI、调试接口调用与相关文案；
 * 运行时另有 GmAccess.isGmEnvironmentAvailable 双条件守卫（CC_DEBUG && isBrowser）。
 *
 * 全流程都可访问的悬浮气泡：附着在场景根节点，不随页面切换销毁。可拖动，轻点打开工具箱。
 */
import { BUTTON_TEXT_COLOR, uimanager } from '../manager/UIManager';
import { showGmSupplyPanel } from './GmPanel';
import { pushDebugProfileToCloud, resetCloudAccount, resetCloudCity, GmCloudHooks, GmCityReplayResult } from './GmCloudApi';

export type GmBubbleHooks = GmCloudHooks & {
    /** 发放或重置后刷新首页/局内 HUD。 */
    refreshInventoryDisplays: () => void;
    previewUpdatePrompt: () => void;
    getReplayCity: () => { id: string; name: string } | null;
    replayCity: (id: string, reset: () => Promise<GmCityReplayResult>) => Promise<GmCityReplayResult>;
};

let gmBubble: cc.Node = null;

function loadBubblePosition(defaultX: number, defaultY: number): { x: number; y: number } {
    try {
        const raw = cc.sys.localStorage.getItem('zyx_gm_bubble_pos_v1');
        if (!raw) return { x: defaultX, y: defaultY };
        const parsed = JSON.parse(raw);
        const x = Number(parsed && parsed.x);
        const y = Number(parsed && parsed.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return { x: defaultX, y: defaultY };
        return { x, y };
    } catch (e) {
        return { x: defaultX, y: defaultY };
    }
}

function saveBubblePosition(x: number, y: number): void {
    try {
        cc.sys.localStorage.setItem('zyx_gm_bubble_pos_v1', JSON.stringify({ x, y }));
    } catch (e) {
        // ignore quota / private mode
    }
}

/** 只在 GM 环境下由场景调用；重复调用幂等。 */
export function attachGmBubble(hooks: GmBubbleHooks): void {
    if (gmBubble && cc.isValid(gmBubble)) return;
    const bubbleWidth = 88;
    const bubbleHeight = 48;
    const halfW = bubbleWidth / 2;
    const halfH = bubbleHeight / 2;
    const bubble = uimanager.createRect(uimanager.getLayer('floating'), 'gmFloatingBubble',
        bubbleWidth, bubbleHeight, new cc.Color(225, 127, 102), 255, 24);
    uimanager.drawButtonSurface(bubble, bubbleWidth, bubbleHeight, new cc.Color(225, 127, 102), 24);
    const tail = new cc.Node('gmBubbleTail');
    tail.setPosition(-25, -26);
    tail.zIndex = -1;
    bubble.addChild(tail);
    const tailGraphics = tail.addComponent(cc.Graphics);
    tailGraphics.fillColor = new cc.Color(180, 82, 69);
    tailGraphics.moveTo(-7, 8);
    tailGraphics.lineTo(12, 8);
    tailGraphics.lineTo(-2, -8);
    tailGraphics.close();
    tailGraphics.fill();
    const label = uimanager.createLabel(bubble, 'GM', -5, 1, 24, BUTTON_TEXT_COLOR, 54, 30);
    uimanager.applyTypography(label);
    const dot = uimanager.createCircle(bubble, 'gmBubbleDot', 5, new cc.Color(255, 227, 115), 28, 13);
    dot.zIndex = 60;
    bubble.addComponent(cc.Button);

    const dragThreshold = 8;
    let dragging = false;
    let moved = false;
    let startLocal = cc.v2(0, 0);
    let origin = cc.v2(0, 0);

    const clampBubble = (x: number, y: number) => {
        const area = uimanager.getSafeAreaMetrics();
        const minX = -cc.winSize.width / 2 + area.left + halfW + 8;
        const maxX = cc.winSize.width / 2 - area.right - halfW - 8;
        const minY = -cc.winSize.height / 2 + area.bottom + halfH + 8;
        const maxY = cc.winSize.height / 2 - area.top - halfH - 90;
        return cc.v2(
            Math.max(minX, Math.min(maxX, x)),
            Math.max(minY, Math.min(maxY, y)),
        );
    };
    const pages = uimanager.getLayer('pages');
    const restorePosition = (): void => {
        const area = uimanager.getSafeAreaMetrics();
        // 抽屉和活动共用左侧留白，避开收集盒，退出后恢复之前的位置。
        if (pages.getChildByName('activities')) {
            bubble.setPosition(clampBubble(-312, Math.min(790, (cc.winSize.height - area.top - area.bottom) / 2) - 431));
            return;
        }
        // 给首页资料和足迹的返回栏留出顶部空间。
        const saved = loadBubblePosition(-cc.winSize.width / 2 + area.left + halfW + 16,
            cc.winSize.height / 2 - area.top - 190);
        bubble.setPosition(clampBubble(saved.x, saved.y));
    };
    restorePosition();
    const updatePage = (page: cc.Node) => {
        if (page.name === 'activities') restorePosition();
    };
    pages.on(cc.Node.EventType.CHILD_ADDED, updatePage, bubble);
    pages.on(cc.Node.EventType.CHILD_REMOVED, updatePage, bubble);
    cc.view.on('design-resolution-changed', restorePosition, bubble);

    bubble.on(cc.Node.EventType.TOUCH_START, (event: cc.Event.EventTouch) => {
        dragging = true;
        moved = false;
        startLocal = event.getLocation();
        origin = bubble.getPosition();
        uimanager.animateButtonPress(bubble, true);
        event.stopPropagation();
    });
    bubble.on(cc.Node.EventType.TOUCH_MOVE, (event: cc.Event.EventTouch) => {
        if (!dragging) return;
        const loc = event.getLocation();
        const dx = loc.x - startLocal.x;
        const dy = loc.y - startLocal.y;
        if (!moved && (dx * dx + dy * dy) < dragThreshold * dragThreshold) return;
        moved = true;
        const next = clampBubble(origin.x + dx, origin.y + dy);
        bubble.setPosition(next);
        event.stopPropagation();
    });
    bubble.on(cc.Node.EventType.TOUCH_END, (event: cc.Event.EventTouch) => {
        dragging = false;
        uimanager.animateButtonPress(bubble, false);
        if (moved) {
            if (!pages.getChildByName('activities')) saveBubblePosition(bubble.x, bubble.y);
        } else {
            if (uimanager.currentModal) return;
            const city = hooks.getReplayCity();
            showGmSupplyPanel(
                () => hooks.refreshInventoryDisplays(),
                () => pushDebugProfileToCloud(hooks),
                async () => {
                    const reset = await resetCloudAccount(hooks);
                    if (reset && typeof window !== 'undefined') {
                        // 丢弃旧棋盘与内存中的开局/结算回执，以新账号进度进入教学。
                        window.location.assign(`${window.location.origin}${window.location.pathname}?localApi=1&autostart=1`);
                    }
                },
                () => hooks.previewUpdatePrompt(),
                city ? {
                    name: city.name,
                    reset: async () => {
                        const result = await hooks.replayCity(city.id, () => resetCloudCity(city.id, hooks.ensureCloudProfileReady));
                        hooks.applyServerProfile(result.profile);
                        hooks.refreshInventoryDisplays();
                        return result.refundedBeans;
                    },
                } : null,
            );
        }
        event.stopPropagation();
    });
    bubble.on(cc.Node.EventType.TOUCH_CANCEL, () => {
        dragging = false;
        uimanager.animateButtonPress(bubble, false);
        if (moved && !pages.getChildByName('activities')) saveBubblePosition(bubble.x, bubble.y);
    });
    gmBubble = bubble;
}
