/**
 * GM 工具箱（Web Debug 专用）。
 *
 * 本文件位于 assets/script/gm/，微信构建前会被 scripts/strip-gm-code.js 整体剥离，
 * 微信产物中不包含任何 GM UI、调试接口调用与相关文案。
 * 面板只由全局悬浮气泡打开；发放后由场景回调同步云端与 HUD。
 */
import { zyxGameModule } from '../dataModule/ZyxGameModule';
import { BUTTON_COLORS, uimanager } from '../manager/UIManager';
import { gmNight } from './GmNight';

const COCOA = new cc.Color(101, 70, 58);

type CityReplay = { name: string; reset: () => Promise<number> };

function confirmCityReplay(city: CityReplay): void {
    let pending = false;
    let dialog: cc.Node;
    dialog = uimanager.showModal('重置城市', `将重置「${city.name}」的装饰与通行资格。\n门票和装饰的实付开心豆会退回。`, [
        { text: '取消', color: BUTTON_COLORS.yellow, closeOnClick: false, onClick: () => {
            if (!pending) uimanager.closeModal();
        } },
        { text: '确认重置', color: BUTTON_COLORS.red, closeOnClick: false,
            icon: button => { button.name = 'confirmFootprintsCityReset'; },
            onClick: async () => {
                if (pending) return;
                pending = true;
                try {
                    const refund = await city.reset();
                    if (cc.isValid(dialog, true)) uimanager.closeModal();
                    uimanager.showToast(`${city.name}已重置，退回 ${refund} 颗开心豆`);
                } catch (error) {
                    if (cc.isValid(dialog, true)) uimanager.closeModal();
                    uimanager.showToast(error?.message || '城市场景重置未确认，请重试');
                }
            },
        },
    ], null, 0, true, false, 560, { messageFontSize: 21, messageHeight: 88 });
}

/** GM 工具箱：点击按钮直接把资源加入背包，可选同步云端。 */
export function showGmSupplyPanel(
    onInventoryChanged?: () => void,
    onSyncCloud?: () => void | Promise<void>,
    onResetAccount?: () => Promise<void>,
    onPreviewUpdate?: () => void,
    cityReplay?: CityReplay,
): void {
    let resetting = false;
    let level = gmNight.level;
    type Action = { id: string; text: string | (() => string); run?: () => void; tint?: string; selected?: () => boolean; span?: number };
    type Section = { title: string; note?: () => string; rows: Action[][] };
    const mint = '#9ad7ae', gold = '#ffcf78', blue = '#badde4';
    const change = (amount: number): Action => ({
        id: 'gmChange' + amount, text: (amount > 0 ? '+' : '') + amount,
        run: () => { level = Math.max(1, Math.min(Number.MAX_SAFE_INTEGER, level + amount)); },
    });
    // 仅本地 Web GM 可输入任意关号。改选只更新面板，确认跳转后才重开测试局。
    const enterLevel = () => {
        const value = window.prompt('输入测试关号', String(level));
        if (value === null) return;
        const next = Number(value);
        if (!/^\d+$/.test(value.trim()) || !Number.isSafeInteger(next) || next < 1) {
            return uimanager.showToast('请输入有效的正整数关号');
        }
        level = next;
    };
    const speed = (rate: 1 | 2 | 4): Action => ({
        id: 'gmNightSpeed' + rate, text: '×' + rate,
        selected: () => gmNight.speed === rate,
        run: () => { gmNight.speed = rate; },
    });
    const grant = (id: string, text: string, beans: number, hammer: number, wand: number): Action => ({
        id, text, tint: beans ? '#ffe0a3' : blue, run: () => {
            zyxGameModule.grantDebugInventory(beans, hammer, wand);
            onInventoryChanged?.();
            uimanager.showToast(text);
            if (onSyncCloud) Promise.resolve(onSyncCloud()).catch(() => undefined);
        },
    });
    const confirmReset = () => uimanager.showModal('重置试玩账号', '清空本地试玩进度、开心豆和道具，恢复 10 点体力。', [
        { text: '取消', color: BUTTON_COLORS.yellow, onClick: () => undefined },
        { text: '确认重置', color: BUTTON_COLORS.red, onClick: async () => {
            if (resetting || !onResetAccount) return;
            resetting = true;
            try { await onResetAccount(); } finally { resetting = false; }
        } },
    ], null, 0, true);

    // 新模块只需声明标题、说明和各行操作，列表按实际行数排版。
    const sections: Section[] = [
        { title: '心情收纳铺', note: () => '点关号输入 · 不计进度和开心豆', rows: [
            [change(-10), change(-1), { id: 'gmLevel', text: () => '第 ' + level + ' 关',
                tint: '#ffebbf', run: enterLevel, span: 2.5 }, change(1), change(10)],
            [
                { id: 'gmNightJump', text: '跳到此关', tint: gold, run: () => void gmNight.start(level, gmNight.playing) },
                { id: 'gmNightAuto', text: () => gmNight.active && level === gmNight.level ?
                    gmNight.playing ? '暂停推关' : '继续推关' : '自动推关', tint: mint, run: () => gmNight.toggle(level) },
            ], [
                speed(1), speed(2), speed(4),
                { id: 'gmNightSkip', text: '跳过当前关', run: () => {
                    if (gmNight.level === Number.MAX_SAFE_INTEGER) return uimanager.showToast('已达到可表示的最大关号');
                    void gmNight.start(gmNight.level + 1, gmNight.playing);
                } },
            ], [
                { id: 'gmNightPolicy', text: () => '策略 · ' + gmNight.strategy, run: () => gmNight.cycle() },
                { id: 'gmNightAds', text: () => gmNight.autoAds ? '广告 · 自动模拟' : '广告 · 手动确认',
                    run: () => { gmNight.autoAds = !gmNight.autoAds; } },
            ],
        ] },
        { title: '广告记录', note: () => '最近 10 次自动触发', rows: gmNight.history.length ?
            gmNight.history.map((_, i) => [{ id: 'gmAd' + i, text: () => gmNight.history[i] }]) :
            [[{ id: 'gmAdEmpty', text: '暂无记录' }]] },
        { title: '资源补给', note: () => '豆 ' + zyxGameModule.getDisplayMoodBeanBalance() +
            '   Lv.' + zyxGameModule.getDisplayLevelAndExperience().level + '   锤 ' + zyxGameModule.hammerCount +
            '   魔法棒 ' + zyxGameModule.colorPurifierCount, rows: [
            [grant('grantMoodBeans', '开心豆 +500', 500, 0, 0), grant('grantMoodBeansLarge', '开心豆 +5000', 5000, 0, 0)],
            [grant('grantHammer', '解压锤 +1', 0, 1, 0), grant('grantMagicWand', '魔法棒 +1', 0, 0, 1)],
        ] },
        { title: '功能演示', rows: [[
            { id: 'heartRescuePreview', text: '爱心救场', run: () => {
                window.location.href = '/?localApi=1&balloonDemo=1&heartDemo=1';
            } },
            { id: 'updatePromptPreview', text: '提示更新', run: onPreviewUpdate },
        ]] },
    ];
    if (cityReplay) sections.push({ title: '足迹城市', rows: [[{
        id: 'resetFootprintsCity', text: '重置当前城市 · ' + cityReplay.name, run: () => confirmCityReplay(cityReplay),
    }]] });
    sections.push({ title: '账号重置', note: () => '仅限本地试玩账号', rows: [[{
        id: 'resetAccount', text: '重置账号并体验新手', tint: '#f6afa1', run: confirmReset,
    }]] });

    uimanager.showModal('GM 工具箱', '', [], panel => {
        const view = new cc.Node('gmList');
        panel.addChild(view);
        view.setPosition(0, -32);
        view.setContentSize(604, panel.height - 122);
        view.addComponent(cc.Mask);
        const content = new cc.Node('gmModules');
        view.addChild(content);
        content.setAnchorPoint(.5, 1);
        content.y = view.height / 2;
        const updates: Array<() => void> = [];
        const refresh = () => updates.forEach(update => update());
        const label = (parent: cc.Node, text: Action['text'], x: number, y: number, width: number, size: number, color = COCOA) => {
            const l = uimanager.createLabel(parent, '', x, y, size, color, width, 48);
            l.enableWrapText = false;
            const update = () => {
                const next = typeof text === 'string' ? text : text();
                if (l.string === next) return;
                l.string = next;
                uimanager.applyTypography(l);
            };
            if (typeof text === 'string') update();
            else updates.push(update);
            return l;
        };
        let top = 0;
        sections.forEach(section => {
            const height = 72 + 78 * section.rows.length;
            const card = uimanager.createRect(content, 'gm_' + section.title, 598, height,
                new cc.Color(255, 253, 240), 255, 20, 0, -top - height / 2);
            top += height + 15;
            label(card, section.title, -186, height / 2 - 35, 192, 23, new cc.Color(48, 99, 81));
            if (section.note) label(card, section.note, 95, height / 2 - 35, 370, 16);
            section.rows.forEach((row, index) => {
                const pitch = 574 / row.reduce((n, action) => n + (action.span || 1), 0);
                let left = -287;
                row.forEach(({ id, text, tint, selected, run, span = 1 }) => {
                    const x = left + pitch * span / 2, y = height / 2 - 101 - index * 78;
                    const width = pitch * span - 12;
                    left += pitch * span;
                    const node = uimanager.createRect(card, id, width, 65,
                        new cc.Color().fromHEX(tint || (run ? '#e2eddb' : '#fcf2dc')), 255, 15, x, y);
                    if (selected) {
                        const highlight = uimanager.createRect(node, 'selected', width, 65, new cc.Color(54, 114, 90), 255, 15);
                        const caption = label(node, text, 0, 0, width - 8, 24).node;
                        updates.push(() => {
                            highlight.active = selected();
                            caption.color = highlight.active ? new cc.Color(255, 252, 228) : COCOA;
                        });
                    } else label(node, text, 0, 0, width - 8, row.length > 2 || !run ? 19 : 21);
                    if (!run) return;
                    uimanager.addPressButton(node);
                    // ScrollView 滑动取消点击，避免滚动时误发资源或跳关。
                    node.on('click', () => {
                        if (resetting) return;
                        run();
                        if (cc.isValid(panel, true)) refresh();
                    });
                });
            });
        });
        refresh();
        content.setContentSize(view.width, Math.max(view.height, top));
        const scroll = view.addComponent(cc.ScrollView);
        scroll.horizontal = false;
        scroll.vertical = true;
        scroll.elastic = false;
        scroll.content = content;
        const overflow = content.height - view.height;
        if (overflow > 0) {
            const length = view.height * view.height / content.height;
            const bar = uimanager.createRect(panel, 'gmScrollBar', 6, length, new cc.Color(192, 158, 104),
                180, 3, 311, 0);
            const sync = () => {
                const ratio = Math.max(0, Math.min(1, (content.y - view.height / 2) / overflow));
                bar.y = view.y + (view.height - length) * (.5 - ratio);
            };
            content.on(cc.Node.EventType.POSITION_CHANGED, sync);
            sync();
        }
    }, 808, false, true, 664);
}
