import { gameSettings } from './GameSettings';
import { getWxApi } from './PlatformAdapter';
import { ASSET_PATHS, getBitmapFont, getTTFFont, isFeatureReady, isTypographyReady } from './AssetLoader';

export type ModalAction = {
    text: string;
    color: cc.Color;
    onClick: () => void;
    icon?: (button: cc.Node) => void;
    /** 竖排操作可用宽主按钮或纯文字，纯文字的 color 为字色。 */
    stackStyle?: 'primary' | 'text';
    /** 微信授权等依赖直接点击手势的操作，不能在调用前销毁弹窗。 */
    closeOnClick?: boolean;
};

export type ModalDecoration = (panel: cc.Node, centerY: number) => void;

export type ModalDismissOptions = {
    /** 仅遮罩、空白和关闭钮触发；操作按钮继续使用各自的 onClick。 */
    onDismiss?: () => void;
    closeOnBlank?: boolean;
    buttonHeight?: number;
    buttonGap?: number;
    buttonFontSize?: number;
    messageFontSize?: number;
    messageLineHeight?: number;
    messageHeight?: number;
    messageButtonGap?: number;
};

export type SafeAreaMetrics = {
    top: number;
    bottom: number;
    left: number;
    right: number;
    /** 微信右上角胶囊底边距屏幕顶部的设计坐标距离。 */
    menuBottom: number;
    /** 微信右上角胶囊左边缘相对屏幕中心的设计坐标；无胶囊时等于屏幕右边缘。 */
    menuLeft: number;
};

/** 全游戏只使用这三种动作色：黄=主要获取，绿=继续/确认，红=暂停/退出。 */
export const BUTTON_COLORS = {
    yellow: new cc.Color(244, 181, 60),
    green: new cc.Color(105, 181, 129),
    red: new cc.Color(226, 104, 95),
};
export const BUTTON_TEXT_COLOR = new cc.Color(88, 61, 55);
const BUTTON_PRESS_SCALE = 0.94;
const BUTTON_PRESS_SECONDS = 0.08;
const TOAST_HOLD = 1.1;

// 画布上的同级容器。页面内部的绘制顺序只在该页面内生效。
const UI_LAYERS = {
    pages: { name: 'uiPageLayer', order: 100 },
    floating: { name: 'uiFloatingLayer', order: 200 },
    modals: { name: 'uiModalLayer', order: 300 },
    notices: { name: 'uiNoticeLayer', order: 400 },
    inputShield: { name: 'uiInputShieldLayer', order: 500 },
};

/** 昵称只在展示层截断，服务端仍保存完整微信资料；按 Unicode 字符计数，避免拆散表情。 */
export function formatDisplayNickname(nickname: string): string {
    const characters = Array.from(typeof nickname === 'string' ? nickname.trim() : '');
    return characters.length > 7 ? `${characters.slice(0, 7).join('')}...` : characters.join('');
}

/** 只保留核心流程需要的轻量 UI 工厂与弹窗。 */
export default class UIManager {
    private static _instance: UIManager;

    public static get instance(): UIManager {
        if (!this._instance) this._instance = new UIManager();
        return this._instance;
    }

    private scene: cc.Node = null;
    private canvas: cc.Node = null;
    private modal: cc.Node = null;
    private toast: cc.Node = null;
    private centerNotice: cc.Node = null;
    private hapticRoot: cc.Node = null;
    private hapticTouchStart: cc.Vec2 = null;
    private hapticTouchMoved: boolean = false;
    private typographyLineHeights = new WeakMap<cc.Label, { logical: number; applied: number }>();

    /** 所有文本使用正常字重圆体；标题、按钮、数字和正文均不额外加粗。 */
    public applyTypography(label: cc.Label): void {
        if (!label || !isTypographyReady()) return;
        const previous = this.typographyLineHeights.get(label);
        const lineHeight = previous && label.lineHeight === previous.applied ? previous.logical : label.lineHeight;
        const bitmap = getBitmapFont('game', ASSET_PATHS.game.uiBitmapFont);
        const glyphs = (bitmap as any)?._fntConfig?.fontDefDictionary;
        const covered = !!glyphs && Array.from(label.string).every(char => /\s/.test(char) || !!glyphs[char.codePointAt(0)]);
        label.font = covered ? bitmap : isFeatureReady('home')
            ? getTTFFont('home', ASSET_PATHS.home.leaderboardBodyFont)
            : null;
        label.useSystemFont = !label.font;
        label.enableBold = false;
        label.cacheMode = cc.Label.CacheMode.NONE;
        // Cocos 2.4 的 BMFont + SHRINK 会按「实际字号 / 字库字号」缩放行距。
        // 业务行距使用设计坐标，先换算为字库坐标；重复应用或切回 TTF 时保留原值。
        label.lineHeight = label.font instanceof cc.BitmapFont && label.overflow === cc.Label.Overflow.SHRINK
            && label.fontSize > 0 ? lineHeight * (label.font as any).fontSize / label.fontSize : lineHeight;
        this.typographyLineHeights.set(label, { logical: lineHeight, applied: label.lineHeight });
    }

    public refreshTypography(root: cc.Node): void {
        root.getComponentsInChildren(cc.Label).forEach((label: cc.Label) => {
            this.applyTypography(label);
        });
    }

    public init(scene: cc.Node): void {
        if (this.scene !== scene) {
            this.dismissToast();
            this.modal = null;
            const modals = cc.isValid(this.canvas, true) ? this.canvas.getChildByName(UI_LAYERS.modals.name) : null;
            modals?.children.slice().forEach(root => {
                cc.Tween.stopAllByTarget(root);
                root.children.forEach(node => cc.Tween.stopAllByTarget(node));
                root.removeFromParent();
                root.destroy();
            });
        }
        this.scene = scene;
        this.canvas = scene?.getComponent(cc.Canvas) ? scene : scene?.parent;
        if (this.hapticRoot === this.canvas) return;
        this.unbindGlobalHaptics();
        this.hapticRoot = this.canvas;
        if (!this.hapticRoot) return;
        this.hapticRoot.on(cc.Node.EventType.TOUCH_START, this.handleHapticTouchStart, this, true);
        this.hapticRoot.on(cc.Node.EventType.TOUCH_MOVE, this.handleHapticTouchMove, this, true);
        this.hapticRoot.on(cc.Node.EventType.TOUCH_END, this.handleHapticTouchEnd, this, true);
        this.hapticRoot.on(cc.Node.EventType.TOUCH_CANCEL, this.handleHapticTouchCancel, this, true);
    }

    public getLayer(layer: keyof typeof UI_LAYERS): cc.Node {
        const { name, order } = UI_LAYERS[layer];
        const existing = this.canvas.getChildByName(name);
        if (existing) return existing;
        const node = new cc.Node(name);
        node.zIndex = order;
        this.canvas.addChild(node);
        return node;
    }

    /** 非 cc.Button 的点击区域（例如轮播侧击、滑杆）也通过这个入口保持反馈一致。 */
    public tapFeedback(): void {
        gameSettings.vibrateLight();
    }

    private unbindGlobalHaptics(): void {
        if (!this.hapticRoot || !cc.isValid(this.hapticRoot)) return;
        this.hapticRoot.off(cc.Node.EventType.TOUCH_START, this.handleHapticTouchStart, this, true);
        this.hapticRoot.off(cc.Node.EventType.TOUCH_MOVE, this.handleHapticTouchMove, this, true);
        this.hapticRoot.off(cc.Node.EventType.TOUCH_END, this.handleHapticTouchEnd, this, true);
        this.hapticRoot.off(cc.Node.EventType.TOUCH_CANCEL, this.handleHapticTouchCancel, this, true);
    }

    private handleHapticTouchStart(event: cc.Event.EventTouch): void {
        this.hapticTouchStart = event.getLocation();
        this.hapticTouchMoved = false;
    }

    private handleHapticTouchMove(event: cc.Event.EventTouch): void {
        if (!this.hapticTouchStart || this.hapticTouchMoved) return;
        const point = event.getLocation();
        const dx = point.x - this.hapticTouchStart.x;
        const dy = point.y - this.hapticTouchStart.y;
        this.hapticTouchMoved = dx * dx + dy * dy > 144;
    }

    private handleHapticTouchEnd(event: cc.Event.EventTouch): void {
        if (!this.hapticTouchMoved && this.hasInteractiveButtonAncestor((event as any).target)) {
            this.tapFeedback();
        }
        this.resetHapticTouch();
    }

    private handleHapticTouchCancel(): void {
        this.resetHapticTouch();
    }

    private resetHapticTouch(): void {
        this.hapticTouchStart = null;
        this.hapticTouchMoved = false;
    }

    private hasInteractiveButtonAncestor(target: cc.Node): boolean {
        let node = target;
        while (node) {
            const button = node.getComponent(cc.Button);
            if (button) return button.enabled && button.interactable;
            if (node === this.hapticRoot) break;
            node = node.parent;
        }
        return false;
    }

    /**
     * 将微信物理像素安全区换算成当前 Cocos 设计坐标。
     * Web 与不支持相关 API 的旧基础库返回 0，不改变现有布局。
     */
    public getSafeAreaMetrics(): SafeAreaMetrics {
        const empty = {
            top: 0,
            bottom: 0,
            left: 0,
            right: 0,
            menuBottom: 0,
            menuLeft: cc.winSize.width / 2,
        };
        const wxApi = getWxApi();
        if (!wxApi) return empty;

        let windowInfo: any = null;
        try {
            if (typeof wxApi.getWindowInfo === 'function') windowInfo = wxApi.getWindowInfo();
            else if (typeof wxApi.getSystemInfoSync === 'function') windowInfo = wxApi.getSystemInfoSync();
        } catch (error) {
            return empty;
        }
        if (!windowInfo || !windowInfo.windowWidth || !windowInfo.windowHeight) return empty;

        const scaleX = cc.winSize.width / windowInfo.windowWidth;
        const scaleY = cc.winSize.height / windowInfo.windowHeight;
        const safeArea = windowInfo.safeArea || {
            left: 0,
            top: 0,
            right: windowInfo.windowWidth,
            bottom: windowInfo.windowHeight,
        };
        let menuBottom = 0;
        let menuLeft = cc.winSize.width / 2;
        try {
            if (typeof wxApi.getMenuButtonBoundingClientRect === 'function') {
                const menuRect = wxApi.getMenuButtonBoundingClientRect();
                if (menuRect && Number.isFinite(menuRect.bottom)) {
                    menuBottom = menuRect.bottom * scaleY;
                    menuLeft = menuRect.left * scaleX - cc.winSize.width / 2;
                }
            }
        } catch (error) {
            menuBottom = 0;
            menuLeft = cc.winSize.width / 2;
        }
        return {
            top: Math.max(0, Number(safeArea.top) || 0) * scaleY,
            bottom: Math.max(0, windowInfo.windowHeight - (Number(safeArea.bottom) || windowInfo.windowHeight)) * scaleY,
            left: Math.max(0, Number(safeArea.left) || 0) * scaleX,
            right: Math.max(0, windowInfo.windowWidth - (Number(safeArea.right) || windowInfo.windowWidth)) * scaleX,
            menuBottom,
            menuLeft,
        };
    }

    public createRect(
        parent: cc.Node,
        name: string,
        width: number,
        height: number,
        color: cc.Color,
        opacity: number = 255,
        radius: number = 0,
        x: number = 0,
        y: number = 0,
    ): cc.Node {
        const node = new cc.Node(name);
        node.width = width;
        node.height = height;
        node.opacity = opacity;
        node.setAnchorPoint(0.5, 0.5);
        node.setPosition(x, y);
        parent.addChild(node);
        this.drawRect(node, width, height, color, radius, opacity);
        return node;
    }

    public createCircle(
        parent: cc.Node,
        name: string,
        radius: number,
        color: cc.Color,
        x: number = 0,
        y: number = 0,
    ): cc.Node {
        const node = new cc.Node(name);
        node.width = radius * 2;
        node.height = radius * 2;
        node.setAnchorPoint(0.5, 0.5);
        node.setPosition(x, y);
        parent.addChild(node);
        const graphics = node.addComponent(cc.Graphics);
        graphics.fillColor = color;
        graphics.circle(0, 0, radius);
        graphics.fill();
        return node;
    }

    /** 将自动裁边后的 SpriteFrame 等比放入目标区域，避免 CUSTOM 模式拉伸有效图形。 */
    public fitSpriteFrameInside(node: cc.Node, frame: cc.SpriteFrame, maxWidth: number, maxHeight: number): void {
        if (!node || !frame) return;
        const rect = frame.getRect();
        const sourceWidth = Math.max(1, rect.width);
        const sourceHeight = Math.max(1, rect.height);
        const scale = Math.min(maxWidth / sourceWidth, maxHeight / sourceHeight);
        node.setContentSize(sourceWidth * scale, sourceHeight * scale);
    }

    public createLabel(
        parent: cc.Node,
        text: string,
        x: number,
        y: number,
        fontSize: number,
        color: cc.Color,
        width: number = 300,
        height: number = 54,
    ): cc.Label {
        // 小号正文统一提高可读性；同步扩展行框，避免被 SHRINK 再压回小字。
        if (fontSize <= 30) {
            fontSize = Math.max(24, Math.round(fontSize * 1.22));
            height = Math.max(fontSize + 8, Math.round(height * 1.22));
        }
        const node = new cc.Node('label');
        node.width = width;
        node.height = height;
        let buttonAncestor = parent;
        while (buttonAncestor && buttonAncestor.parent && !buttonAncestor.getComponent(cc.Button)) buttonAncestor = buttonAncestor.parent;
        node.color = buttonAncestor && buttonAncestor.parent ? BUTTON_TEXT_COLOR : color;
        node.zIndex = 50;
        node.setAnchorPoint(0.5, 0.5);
        node.setPosition(x, y);
        parent.addChild(node);

        const label = node.addComponent(cc.Label);
        label.string = text;
        label.fontSize = fontSize;
        label.lineHeight = Math.max(fontSize + 8, Math.min(height, fontSize * 1.3));
        label.horizontalAlign = cc.Label.HorizontalAlign.CENTER;
        label.verticalAlign = cc.Label.VerticalAlign.CENTER;
        label.overflow = cc.Label.Overflow.SHRINK;
        label.enableWrapText = true;
        label.fontFamily = 'PingFang SC';
        label.cacheMode = cc.Label.CacheMode.CHAR;
        (label as any).isSystemFontUsed = true;
        this.applyTypography(label);
        // cc.Label 在 addComponent/string 初始化时会重置节点尺寸，尺寸必须最后写入。
        node.width = width;
        node.height = height;
        (label as any)._forceUpdateRenderData();
        return label;
    }

    /** 使用引擎按钮状态统一处理按下、抬起、取消与禁用。 */
    public addPressButton(node: cc.Node, target: cc.Node = node): cc.Button {
        const button = node.getComponent(cc.Button) || node.addComponent(cc.Button);
        if (button.target !== target) button.target = target;
        button.zoomScale = BUTTON_PRESS_SCALE;
        button.duration = BUTTON_PRESS_SECONDS;
        button.transition = cc.Button.Transition.SCALE;
        return button;
    }

    /** 拖拽控件自己管理触摸状态，只复用按压曲线。 */
    public animateButtonPress(node: cc.Node, pressed: boolean): void {
        cc.Tween.stopAllByTarget(node);
        cc.tween(node).to(BUTTON_PRESS_SECONDS, { scale: pressed ? BUTTON_PRESS_SCALE : 1 }).start();
    }

    public createButton(
        parent: cc.Node,
        text: string,
        x: number,
        y: number,
        width: number,
        height: number,
        color: cc.Color,
        onClick: () => void,
        fontSize: number = 24,
        style?: ModalAction['stackStyle'],
    ): cc.Node {
        const button = new cc.Node(`button_${text}`);
        button.setContentSize(width, height);
        button.setPosition(x, y);
        parent.addChild(button);
        const plain = style === 'text';
        if (!plain) this.drawButtonSurface(button, width, height, color, Math.min(20, height * 0.26), style === 'primary');
        // 纯文字触控区延伸到弹窗底边，字面往上靠近主按钮。
        const label = this.createLabel(button, text, 0, plain ? 12 : 2, fontSize, plain ? color : BUTTON_TEXT_COLOR, width - 24, height - 10);
        const control = this.addPressButton(button, plain ? label.node : button);
        this.applyTypography(label);
        label.enableWrapText = false;

        button.on(cc.Node.EventType.TOUCH_END, () => {
            if (control.interactable) onClick();
        });
        return button;
    }

    /** 与参考美术一致的软厚边按钮表面；高光只停留在左上角，不使用生硬长条。 */
    public drawButtonSurface(
        node: cc.Node,
        width: number,
        height: number,
        color: cc.Color,
        radius: number = 16,
        matte = false,
    ): void {
        const graphics = node.getComponent(cc.Graphics) || node.addComponent(cc.Graphics);
        const shade = matte ? 0.79 : 0.66;
        const edge = matte ? 2 : 5;
        const dark = new cc.Color(
            Math.round(color.r * shade),
            Math.round(color.g * shade),
            Math.round(color.b * shade),
        );
        graphics.clear();
        graphics.fillColor = new cc.Color(64, 42, 36, matte ? 24 : 38);
        graphics.roundRect(-width / 2 + 2, -height / 2 - edge, width - 4, height, radius);
        graphics.fill();
        graphics.fillColor = dark;
        graphics.roundRect(-width / 2, -height / 2 - 1, width, height, radius);
        graphics.fill();
        graphics.fillColor = color;
        graphics.strokeColor = new cc.Color(dark.r, dark.g, dark.b, 225);
        graphics.lineWidth = 2.4;
        graphics.roundRect(-width / 2, -height / 2 + edge, width, height - edge - 2, radius);
        graphics.fill();
        graphics.stroke();
        graphics.fillColor = new cc.Color(255, 255, 255, matte ? 18 : 26);
        graphics.roundRect(-width / 2 + 5, -height / 2 + 13, width - 10, height - 22, Math.max(7, radius - 5));
        graphics.fill();
        if (matte) return;
        graphics.fillColor = new cc.Color(255, 255, 255, 178);
        graphics.ellipse(-width / 2 + 20, height / 2 - 15, 9, 5);
        graphics.fill();
        graphics.fillColor = new cc.Color(255, 255, 255, 88);
        graphics.ellipse(-width / 2 + 31, height / 2 - 17, 5, 2.6);
        graphics.fill();
    }

    private dismissToast(): void {
        const toast = this.toast;
        this.toast = null;
        if (!toast || !cc.isValid(toast, true)) return;
        cc.Tween.stopAllByTarget(toast);
        toast.removeFromParent();
        toast.destroy();
    }

    private toastLane(): cc.Node {
        const layer = this.getLayer('notices');
        const lane = layer.getChildByName('toastLane');
        if (lane) return lane;
        const node = new cc.Node('toastLane');
        layer.addChild(node);
        return node;
    }

    /** 完成提示不拦截触摸。签到到账等普通提示可同时在下方显示。 */
    public showCenterNotice(view: cc.Node): void {
        if (cc.isValid(this.centerNotice, true)) {
            cc.Tween.stopAllByTarget(this.centerNotice);
            this.centerNotice.destroy();
        }
        this.centerNotice = view;
        this.getLayer('notices').addChild(view);
        const lane = this.toastLane();
        lane.y = -view.height / 2 - 94;
        const scale = view.scale;
        view.opacity = 0;
        view.scale = scale * .78;
        cc.tween(view).to(.18, { opacity: 255, scale }, { easing: 'quadOut' })
            .delay(TOAST_HOLD + 1)
            .to(.23, { opacity: 0, scale: scale * .75, y: 15 }, { easing: 'quadIn' })
            .call(() => {
                this.centerNotice = null;
                lane.y = 0;
                view.destroy();
            }).start();
    }

    /** 浮字与页面的显隐独立，且不拦截点击。 */
    public showToast(message: string, duration: number = TOAST_HOLD): void {
        if (!this.canvas || !cc.isValid(this.canvas, true)) return;
        this.dismissToast();

        const safe = this.getSafeAreaMetrics();
        const available = Math.max(180, cc.winSize.width - safe.left - safe.right - 52);
        const lines = message.split('\n').map(line => Array.from(line).length);
        const width = Math.min(570, available, Math.max(228, Math.max(...lines) * 26 + 66));
        const wrapped = lines.reduce((sum, length) => sum + Math.max(1, Math.ceil(length * 26 / (width - 50))), 0);
        const height = Math.max(72, wrapped * 36 + 32);
        const toast = this.createRect(this.toastLane(), 'toast', width, height, new cc.Color(54, 75, 65), 255, 24, 0, -12);
        this.createLabel(toast, message, 0, 0, 23, new cc.Color(255, 246, 226), width - 48, height - 18);
        this.toast = toast;
        toast.opacity = 0;
        cc.tween(toast)
            .to(.18, { opacity: 255, y: 0 }, { easing: 'sineOut' })
            .delay(duration)
            .to(.23, { opacity: 0, y: 13 }, { easing: 'sineIn' })
            .call(() => {
                if (this.toast === toast) this.toast = null;
                if (cc.isValid(toast, true)) toast.destroy();
            })
            .start();
    }

    /**
     * 首次微信资料授权的底部说明层。真正的点击由全屏透明 UserInfoButton 承接，
     * 这里只负责展示熟悉的授权上下文，不放置另一套可见原生按钮。
     */
    public showWeChatAuthorizationSheet(): () => void {
        if (!this.scene || !this.scene.isValid) return () => undefined;
        const root = this.createModalRoot('wechatAuthorizationSheet');
        root.zIndex = 1;
        const shade = new cc.Color(35, 35, 35);
        const mask = this.createRect(root, 'mask', root.width, root.height, shade, 150);
        mask.addComponent(cc.BlockInputEvents);
        this.fitModalMask(root, mask, shade, 150);

        const safeArea = this.getSafeAreaMetrics();
        const panelBottom = mask.y - mask.height / 2 + 24 + safeArea.bottom;

        const panelHeight = 290;
        const panelY = panelBottom + panelHeight / 2;
        const panelWidth = Math.min(640, Math.max(320, root.width - 40));
        const panel = this.createRect(root, 'authorizationPanel', panelWidth, panelHeight,
            new cc.Color(255, 252, 244), 255, 28, 0, panelY);
        this.createRect(panel, 'sheetHandle', 64, 6, new cc.Color(215, 211, 204), 255, 3, 0, 121);
        const title = this.createLabel(panel, '微信授权', 0, 72, 30, new cc.Color(45, 42, 39), 440, 42);
        this.applyTypography(title);
        this.createLabel(panel, '使用你的微信昵称和头像\n用于游戏资料与排行榜展示', 0, 16, 22,
            new cc.Color(112, 105, 98), panelWidth - 80, 66);
        this.createButton(panel, '微信一键授权', 0, -82, Math.min(480, panelWidth - 80), 74,
            BUTTON_COLORS.green, () => undefined, 26);

        mask.opacity = 0;
        panel.y = panelY - 46;
        panel.opacity = 0;
        cc.tween(mask).to(0.14, { opacity: 150 }).start();
        cc.tween(panel).to(0.18, { y: panelY, opacity: 255 }, { easing: 'quadOut' }).start();
        let closed = false;
        return () => {
            if (closed) return;
            closed = true;
            if (!cc.isValid(root)) return;
            cc.Tween.stopAllByTarget(panel);
            cc.Tween.stopAllByTarget(mask);
            cc.tween(panel).to(0.14, { y: panelY - 32, opacity: 0 }, { easing: 'quadIn' }).start();
            cc.tween(mask).to(0.14, { opacity: 0 }).start();
            cc.tween(root).delay(0.14).call(() => {
                if (cc.isValid(root)) root.destroy();
            }).start();
        };
    }

    public showModal(
        title: string,
        message: string,
        actions: ModalAction[],
        decoration: ModalDecoration = null,
        contentHeight: number = 0,
        horizontalActions: boolean = false,
        dismissible: boolean = false,
        panelWidth: number = 560,
        dismissOptions: ModalDismissOptions = {},
    ): cc.Node {
        if (!this.scene || !cc.isValid(this.scene, true)) return null;
        this.dismissToast();
        this.closeModal();

        const root = this.createModalRoot('modal');
        this.modal = root;

        const mask = this.createRect(root, 'mask', root.width, root.height, new cc.Color(65, 46, 40), 190);
        mask.addComponent(cc.BlockInputEvents);
        this.refreshModalLayout();
        mask.opacity = 0;
        cc.tween(mask).to(0.14, { opacity: 190 }).start();
        const buttonHeight = dismissOptions.buttonHeight || 72;
        const buttonFontSize = dismissOptions.buttonFontSize || 24;
        const textFooter = !horizontalActions && actions[actions.length - 1]?.stackStyle === 'text';
        const rowGap = textFooter ? 6 : 20;
        const rowHeight = (action: ModalAction) => action.stackStyle === 'text' ? 88 : buttonHeight;
        const actionsHeight = horizontalActions && actions.length ? buttonHeight + 20
            : actions.reduce((sum, action) => sum + rowHeight(action) + rowGap, 0);
        const panelHeight = 300 + actionsHeight + contentHeight;
        const panel = this.createRect(root, 'panel', panelWidth, panelHeight, new cc.Color(211, 164, 98), 255, 26, 0, 0);
        if (dismissible) {
            const dismiss = (): void => {
                if (this.modal !== root) return;
                this.closeModal();
                if (dismissOptions.onDismiss) dismissOptions.onDismiss();
            };
            mask.on(cc.Node.EventType.TOUCH_END, dismiss, this);
            panel.addComponent(cc.BlockInputEvents);
            this.createModalCloseButton(panel, panelHeight, dismiss);
            if (dismissOptions.closeOnBlank) {
                panel.on(cc.Node.EventType.TOUCH_END, (event: cc.Event.EventTouch) => {
                    if (event.target === panel) dismiss();
                }, this);
            }
        }
        this.createRect(panel, 'panelInner', panelWidth - 20, panelHeight - 20, new cc.Color(255, 244, 220), 255, 22);
        const titleBottom = this.createModalTitlePlate(panel, title, panelHeight);
        const body = this.createLabel(panel, message, 0, panelHeight / 2 - 150,
            dismissOptions.messageFontSize || 24, new cc.Color(124, 92, 76), panelWidth - 90, dismissOptions.messageHeight || 82);
        if (dismissOptions.messageLineHeight) {
            body.lineHeight = dismissOptions.messageLineHeight;
            this.applyTypography(body);
        }

        let startY = panelHeight / 2 - 245 - (buttonHeight - 72) / 2;
        if (dismissOptions.messageHeight) {
            body.enableWrapText = false;
            startY = Math.min(startY, body.node.y - body.node.height / 2 - buttonHeight / 2 - (dismissOptions.messageButtonGap || 24));
        }
        if (decoration && contentHeight > 0) {
            const contentCenterY = panelHeight / 2 - 235 - contentHeight / 2;
            decoration(panel, contentCenterY);
            startY = contentCenterY - contentHeight / 2 - 70;
        }
        if (horizontalActions && actions.length > 0) {
            const buttonWidth = actions.length === 2 ? 214 : Math.min(420, Math.floor(480 / actions.length) - 12);
            const gap = dismissOptions.buttonGap || 18;
            const totalWidth = actions.length * buttonWidth + (actions.length - 1) * gap;
            const left = -totalWidth / 2 + buttonWidth / 2;
            actions.forEach((action, index) => {
                let button: cc.Node = null;
                button = this.createButton(
                    panel,
                    action.text,
                    left + index * (buttonWidth + gap),
                    startY,
                    buttonWidth,
                    buttonHeight,
                    action.color,
                    () => {
                        cc.Tween.stopAllByTarget(button);
                        if (action.closeOnClick !== false) this.closeModal();
                        action.onClick();
                    },
                    buttonFontSize,
                );
                if (action.icon) action.icon(button);
            });
        } else {
            let top = textFooter ? -panelHeight / 2 + actionsHeight - rowGap : startY + buttonHeight / 2;
            if (textFooter && !contentHeight) body.node.y = (titleBottom + top) / 2;
            actions.forEach(action => {
                const height = rowHeight(action);
                const width = action.stackStyle === 'primary' ? panelWidth - 80 : action.stackStyle === 'text' ? 192 : 420;
                const button = this.createButton(panel, action.text, 0, top - height / 2, width, height, action.color, () => {
                    if (this.modal !== root) return;
                    cc.Tween.stopAllByTarget(button);
                    if (action.closeOnClick !== false) this.closeModal();
                    action.onClick();
                }, action.stackStyle === 'text' ? 23 : buttonFontSize, action.stackStyle);
                if (action.icon) action.icon(button);
                top -= height + rowGap;
            });
        }

        panel.scale = 0.82;
        panel.opacity = 0;
        cc.tween(panel).to(0.18, { scale: 1, opacity: 255 }, { easing: 'backOut' }).start();
        return root;
    }

    /** 圆角方形关闭钮：矢量边缘与叉号，避免细线圆环和文字字形缩放后的锯齿。 */
    private createModalCloseButton(panel: cc.Node, panelHeight: number, onClose: () => void): void {
        const button = this.createRect(
            panel,
            'modalCloseButton',
            56,
            56,
            new cc.Color(255, 232, 176),
            255,
            17,
            panel.width / 2 - 25,
            panelHeight / 2 - 25,
        );
        button.zIndex = 80;
        // 图形保持 56，触摸热区单独放大到 72。
        button.width = 72;
        button.height = 72;
        const graphics = button.getComponent(cc.Graphics);
        graphics.clear();
        graphics.fillColor = new cc.Color(88, 61, 55, 48);
        graphics.roundRect(-28, -30, 56, 56, 17);
        graphics.fill();
        graphics.fillColor = new cc.Color(255, 232, 176);
        graphics.strokeColor = new cc.Color(137, 98, 76);
        graphics.lineWidth = 3;
        graphics.roundRect(-28, -28, 56, 56, 17);
        graphics.fill();
        graphics.stroke();
        graphics.strokeColor = new cc.Color(88, 61, 55);
        graphics.lineWidth = 4.5;
        graphics.lineCap = cc.Graphics.LineCap.ROUND;
        graphics.moveTo(-10, -10);
        graphics.lineTo(10, 10);
        graphics.moveTo(10, -10);
        graphics.lineTo(-10, 10);
        graphics.stroke();
        this.addPressButton(button);
        button.on(cc.Node.EventType.TOUCH_END, () => onClose(), this);
    }

    /** 标题牌宽度随标题长度伸缩，返回含阴影的下边缘供正文定位。 */
    private createModalTitlePlate(panel: cc.Node, title: string, panelHeight: number): number {
        const plateWidth = Math.max(220, Math.min(500, 96 + title.length * 44));
        const plateHeight = 76;
        const plateY = panelHeight / 2 - 4;
        const shadow = this.createRect(
            panel,
            'modalTitleShadow',
            plateWidth + 6,
            plateHeight + 4,
            new cc.Color(88, 61, 55),
            118,
            24,
            0,
            plateY - 6,
        );
        shadow.zIndex = 18;
        const plate = this.createRect(
            panel,
            'modalTitlePlate',
            plateWidth,
            plateHeight,
            new cc.Color(220, 155, 70),
            255,
            23,
            0,
            plateY,
        );
        plate.zIndex = 20;
        const inner = this.createRect(
            plate,
            'modalTitlePlateInner',
            plateWidth - 12,
            plateHeight - 12,
            new cc.Color(245, 199, 102),
            255,
            19,
            0,
            2,
        );
        this.createCircle(plate, 'modalTitleRivetLeft', 3.2, new cc.Color(255, 244, 220), -plateWidth / 2 + 22, 2);
        this.createCircle(plate, 'modalTitleRivetRight', 3.2, new cc.Color(255, 244, 220), plateWidth / 2 - 22, 2);
        this.createLabel(inner, title, 0, 0, 36, new cc.Color(90, 64, 58), plateWidth - 54, 52);
        return shadow.y - shadow.height / 2;
    }

    /** 正在交互的弹窗。已关闭但还在播放退场动画的节点不再占用操作。 */
    public get currentModal(): cc.Node {
        return cc.isValid(this.modal, true) ? this.modal : null;
    }

    public closeModal(): void {
        const root = this.modal;
        this.modal = null;
        if (!root || !root.isValid) return;
        const panel = root.getChildByName('panel');
        const mask = root.getChildByName('mask');
        if (!panel) {
            root.destroy();
            return;
        }
        // 新弹窗可以立即创建；关闭中的旧层级退到其后，不拦截新面板。
        root.zIndex = -1;
        cc.Tween.stopAllByTarget(panel);
        cc.tween(panel).to(0.14, { scale: 0.86, opacity: 0 }, { easing: 'quadIn' }).start();
        if (mask) {
            cc.Tween.stopAllByTarget(mask);
            cc.tween(mask).to(0.14, { opacity: 0 }).start();
        }
        cc.tween(root).delay(0.14).call(() => {
            if (cc.isValid(root)) root.destroy();
        }).start();
    }

    /** 遮罩覆盖整个画布；面板仍使用安全区舞台的位置与缩放。 */
    public refreshModalLayout(): void {
        if (!this.modal || !this.modal.isValid || !this.scene || !this.canvas) return;
        const mask = this.modal.getChildByName('mask');
        if (!mask) return;
        this.alignModalRoot(this.modal);
        this.fitModalMask(this.modal, mask, new cc.Color(65, 46, 40), 190);
    }

    private createModalRoot(name: string): cc.Node {
        const root = new cc.Node(name);
        this.getLayer('modals').addChild(root);
        this.alignModalRoot(root);
        root.addComponent(cc.BlockInputEvents);
        return root;
    }

    private alignModalRoot(root: cc.Node): void {
        const stage = this.scene;
        const center = root.parent.convertToNodeSpaceAR(stage.convertToWorldSpaceAR(cc.v2(0, 0)));
        const unit = root.parent.convertToNodeSpaceAR(stage.convertToWorldSpaceAR(cc.v2(1, 0)));
        root.setPosition(center.x, center.y);
        root.scale = unit.x - center.x;
        root.setContentSize(stage.width, stage.height);
    }

    private fitModalMask(root: cc.Node, mask: cc.Node, color: cc.Color, opacity: number): void {
        const bottomLeft = root.convertToNodeSpaceAR(
            this.canvas.convertToWorldSpaceAR(cc.v2(-cc.winSize.width / 2, -cc.winSize.height / 2)),
        );
        const topRight = root.convertToNodeSpaceAR(
            this.canvas.convertToWorldSpaceAR(cc.v2(cc.winSize.width / 2, cc.winSize.height / 2)),
        );
        mask.setPosition((bottomLeft.x + topRight.x) / 2, (bottomLeft.y + topRight.y) / 2);
        mask.setContentSize(Math.abs(topRight.x - bottomLeft.x), Math.abs(topRight.y - bottomLeft.y));
        this.drawRect(mask, mask.width, mask.height, color, 0, opacity);
    }

    public drawRect(node: cc.Node, width: number, height: number, color: cc.Color, radius: number = 0, opacity: number = 255): void {
        const graphics = node.getComponent(cc.Graphics) || node.addComponent(cc.Graphics);
        graphics.clear();
        graphics.fillColor = new cc.Color(color.r, color.g, color.b, opacity);
        if (radius > 0) graphics.roundRect(-width / 2, -height / 2, width, height, radius);
        else graphics.rect(-width / 2, -height / 2, width, height);
        graphics.fill();
    }
}

export const uimanager = UIManager.instance;
