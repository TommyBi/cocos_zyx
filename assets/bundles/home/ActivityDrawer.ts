import type { CloudProfile } from '../../script/manager/CloudService';
import { ASSET_PATHS, getSkeletonData, prepareFeature, prepareNightSounds } from '../../script/manager/AssetLoader';
import { insetGameRegion, ViewportRect } from '../../script/manager/ResponsiveLayout';
import { uimanager } from '../../script/manager/UIManager';
import { MOOD_COLORS } from '../../script/zyxGame/MoodArt';
import { art, button, child, cream, label, pen, rect, shadeNode } from './NightArt';
import { bannerAction, drawerHandle, outline, roundedClip } from './ActivityControls';
import { NightGame, RoundSource } from './NightGame';

const panelW = 610, panelH = 1110, bannerW = 566, bannerH = 344;
const gap = 18, inset = 8, travel = panelW + 72;
type ActivityPage = cc.Component & {
    begin(exit: () => void, onProfile: (profile: CloudProfile, earned?: number) => void, source?: RoundSource, exitTitle?: string): void;
    layout(area: ViewportRect): void;
};
type Activity = { name: string; image: string; spine: string; action: string; game: new () => ActivityPage };
export const activities: readonly Activity[] = [
    { name: 'nightButtons', image: ASSET_PATHS.home.moodShopBanner, spine: ASSET_PATHS.home.moodShopCast, action: '整理心情', game: NightGame },
];

export function createActivityEntry(home: cc.Node, x: number, y: number, open: () => void): void {
    const entry = child(home, 'activityEntry', x, y + 4, 122, 152);
    entry.zIndex = 125;
    const rig = child(entry, 'activityConsole', 0, 13);
    const skeleton = rig.addComponent(sp.Skeleton);
    skeleton.skeletonData = getSkeletonData('home', ASSET_PATHS.home.activityEntry);
    skeleton.premultipliedAlpha = false;
    skeleton.setAnimation(0, 'idle', true);
    // 与排行榜、商城使用相同字号与颜色，文字独立于掌机内部动画。
    const title = uimanager.createLabel(entry, '活动中心', 0, -53, 24, MOOD_COLORS.cocoa, 122, 32);
    title.enableWrapText = false;
    uimanager.applyTypography(title);
    button(entry, open);
}

export function openActivities(viewport: () => ViewportRect, home: cc.Node, done: () => void,
    onProfile: (profile: CloudProfile, earned?: number) => void, direct?: string) {
    const root = child(uimanager.getLayer('pages'), 'activities');
    const shade = shadeNode(root, 'drawerShade');
    const panel = child(root, 'activityPanel', 0, 0, panelW, panelH);
    if (direct) panel.active = false;
    const frame = pen(panel);
    rect(frame, panelW, panelH, 35, '#fff5de', 0, 0, '#cb9868', 4);
    rect(frame, panelW - 20, panelH - 20, 26, '#668e78', 0, 0, '#ffe8b5', 3);
    panel.addComponent(cc.BlockInputEvents);
    const view = child(panel, 'activityList', 0, 0, bannerW + 2 * inset, panelH - 28);
    roundedClip(view, 23);
    outline(child(panel, 'listBorder', 0, 0, view.width, view.height), 23, '#846147', 4);
    const listHeight = 2 * inset + activities.length * (bannerH + gap) - gap;
    const content = child(view, 'banners', 0, view.height / 2, view.width, Math.max(view.height, listHeight));
    content.setAnchorPoint(.5, 1);
    const scroll = view.addComponent(cc.ScrollView);
    scroll.horizontal = false;
    scroll.vertical = content.height > view.height;
    scroll.elastic = false;
    scroll.content = content;

    let game: ActivityPage = null;
    let closing = false, entered = false;
    const close = () => {
        if (!cc.isValid(root, true)) return;
        closing = true;
        home.active = true;
        root.destroy();
        done();
    };
    const dismiss = () => {
        if (game || closing) return;
        if (direct) { close(); return; }
        closing = true;
        cc.Tween.stopAllByTarget(panel);
        cc.Tween.stopAllByTarget(shade);
        cc.tween(shade).to(.24, { opacity: 0 }, { easing: 'sineInOut' }).start();
        cc.tween(panel).by(.25, { x: travel * panel.scale }, { easing: 'quadIn' }).call(close).start();
    };
    drawerHandle(panel, dismiss);
    shade.on(cc.Node.EventType.TOUCH_END, dismiss);
    const refreshLayout = () => {
        const { width, height } = cc.winSize;
        root.setContentSize(width, height);
        shade.setContentSize(width, height);
        const area = insetGameRegion(viewport(), width, height, uimanager.getSafeAreaMetrics());
        panel.scale = Math.min(1, area.height / (panelH + 30), area.width / travel);
        const right = area.x + area.width / 2;
        const x = right - (panelW / 2 + 4) * panel.scale;
        if (!closing) {
            cc.Tween.stopAllByTarget(panel);
            panel.setPosition(entered ? x : x + travel * panel.scale, area.y);
            if (!entered) cc.tween(panel).to(.36, { x }, { easing: 'cubicOut' }).start();
        }
        if (game) game.layout(area);
        entered = true;
    };
    refreshLayout();
    cc.tween(shade).to(.28, { opacity: 155 }, { easing: 'sineOut' }).start();

    const enter = (event: Activity, source?: RoundSource) => {
        if (game || closing) return;
        const page = child(root, 'nightGame');
        game = page.addComponent(event.game);
        game.begin(() => {
            if (direct) { close(); return; }
            // 抽屉一露出就能操作，不让淡出的场景拦截快速收起或再次进入。
            cc.Tween.stopAllByTarget(page);
            game = null;
            page.getComponent(cc.BlockInputEvents).enabled = false;
            home.active = true;
            panel.active = true;
            cc.tween(page).to(.2, { opacity: 0 }, { easing: 'sineInOut' }).call(() => page.destroy()).start();
        }, onProfile, source, direct ? '返回首页' : '返回活动');
        refreshLayout();
        page.opacity = 0;
        cc.tween(page).to(.28, { opacity: 255 }, { easing: 'sineInOut' }).call(() => {
            panel.active = false;
            home.active = false;
        }).start();
    };

    const loading = label(direct ? root : panel, '正在加载活动…', 0, 0, 28);
    prepareNightSounds();
    prepareFeature('activities').then(() => {
        if (closing || !cc.isValid(root, true)) return;
        loading.node.destroy();
        if (direct) {
            const target = activities.find(event => event.name === direct);
            if (!target) { close(); uimanager.showToast('活动暂未开放'); return; }
            enter(target);
            return;
        }
        art(view, ASSET_PATHS.home.moodShopCounter, view.width, view.height).setSiblingIndex(0);
        activities.forEach((event, i) => {
            const y = -inset - bannerH / 2 - (bannerH + gap) * i;
            const card = child(content, event.name, 0, y, bannerW, bannerH);
            rect(pen(card), bannerW + 9, bannerH + 9, 23, '#98603b', 0, -1);
            const picture = child(card, 'picture', 0, 0, bannerW, bannerH);
            roundedClip(picture, 18);
            art(picture, event.image, bannerW, bannerH);
            const rig = child(picture, 'bannerSpine');
            rig.scale = .5;
            const skeleton = rig.addComponent(sp.Skeleton);
            skeleton.skeletonData = getSkeletonData('home', event.spine);
            skeleton.premultipliedAlpha = false;
            skeleton.setAnimation(0, 'idle', true);
            outline(card, 18, cream, 5);
            // 图和按钮共用一个热区，滚动列表会取消本次点击。
            bannerAction(card, event.name + 'Action', event.action);
            card.opacity = 0;
            cc.tween(card).delay(Math.min(i, 2) * .06).to(.24, { opacity: 255 }, { easing: 'sineOut' }).start();
            card.addComponent(cc.Button).transition = cc.Button.Transition.NONE;
            card.on('click', (_: cc.Button, source?: RoundSource) => enter(event, source));
        });
    }).catch(error => {
        if (closing || !cc.isValid(root, true)) return;
        cc.warn('活动资源加载失败', error);
        uimanager.showToast('活动加载失败，请重新打开');
        dismiss();
    });
    return { close, refreshLayout };
}
