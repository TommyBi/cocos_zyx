import { cloudService } from '../../script/manager/CloudService';
import { uimanager } from '../../script/manager/UIManager';
import { fade, FootprintsArtwork } from './FootprintsArtwork';
import { FootprintsNews } from './FootprintsNews';

const { ccclass } = cc._decorator;
export const FOOTPRINTS_ENTRY_HEIGHT = 328;

const mistBlue = new cc.Color(132, 158, 168);
const slateBlue = new cc.Color(40, 62, 76);
const paper = new cc.Color(237, 242, 241);
const lettering = new cc.Color(253, 250, 241);
const entryRadius = 34;
const windowInset = 12;
const panX = 16;
const panY = 7;
let tintTexture: cc.Texture2D;
let windowStencil: cc.SpriteFrame;

function roundedWindowStencil(width: number, height: number): cc.SpriteFrame {
    if (windowStencil) return windowStencil;
    const cols = 256, rows = 128;
    const radius = entryRadius - windowInset;
    const pixels = new Uint8Array(cols * rows * 4);
    pixels.fill(255);
    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
            const dx = Math.max(0, Math.abs((x + .5) / cols - .5) * width - width / 2 + radius);
            const dy = Math.max(0, Math.abs((y + .5) / rows - .5) * height - height / 2 + radius);
            pixels[(y * cols + x) * 4 + 3] = Math.min(255, Math.max(0, (radius + 1 - Math.hypot(dx, dy)) * 127.5));
        }
    }
    const texture = new cc.Texture2D();
    texture.initWithData(pixels, cc.Texture2D.PixelFormat.RGBA8888, cols, rows);
    texture.packable = false;
    windowStencil = new cc.SpriteFrame(texture);
    windowStencil.addRef();
    return windowStencil;
}

@ccclass
class FootprintsEntryArt extends cc.Component {
    private preview: cc.Node = null;
    private drift: cc.Node = null;
    private tint: cc.Node = null;
    private scope: FootprintsArtwork = null;
    private loading: FootprintsArtwork = null;
    private generation = 0;
    private signature = '';

    public async refresh(ready: () => Promise<void>, news?: FootprintsNews): Promise<void> {
        const id = ++this.generation;
        try {
            await ready();
            if (!this.alive(id)) return;
            if (news) void cloudService.getFootprintsDirectory().then(listing => {
                if (this.alive(id) && this.node.activeInHierarchy) news.sync(listing);
            }).catch(() => {});
            const glimpse = await cloudService.getFootprintsGlimpse();
            if (!this.alive(id)) return;
            const signature = [glimpse.artRoot, glimpse.file, ...glimpse.overlays.map(item => item.file)].join('/');
            if (signature === this.signature) return;

            if (this.loading) this.loading.dispose();
            const owner = new FootprintsArtwork(glimpse.artRoot);
            this.loading = owner;
            try {
                const [base, ...layers] = await Promise.all([glimpse.file, ...glimpse.overlays.map(item => item.file)]
                    .map(file => owner.load(file)));
                if (!this.alive(id)) { owner.dispose(); return; }

                this.clearPreview();
                this.scope = owner;
                this.preview = new cc.Node('footprintsGlimpse');
                this.preview.zIndex = 1;
                this.node.addChild(this.preview);
                const width = this.node.width - 2 * windowInset;
                const height = this.node.height - 2 * windowInset;
                const clip = new cc.Node('footprintsWindow');
                clip.setContentSize(width, height);
                const mask = clip.addComponent(cc.Mask);
                mask.type = cc.Mask.Type.IMAGE_STENCIL;
                mask.spriteFrame = roundedWindowStencil(width, height);
                mask.alphaThreshold = .5;
                this.preview.addChild(clip);
                const art = new cc.Node('footprintsDriftingScene');
                this.drift = art;
                clip.addChild(art);
                owner.picture(art, 'footprintsWindowBase', base, glimpse.width, glimpse.height);
                glimpse.overlays.forEach((slice, i) => owner.slice(art, 'footprintsWindowElement', layers[i], slice, glimpse.width, glimpse.height));
                if (!tintTexture) {
                    tintTexture = new cc.Texture2D();
                    tintTexture.initWithData(new Uint8Array([255, 255, 255, 255]), cc.Texture2D.PixelFormat.RGBA8888, 1, 1);
                    tintTexture.packable = false;
                }
                // Fade the composed art against paper once. Inherited opacity would blend every layer separately.
                const tint = owner.picture(art, 'footprintsWindowTint', tintTexture, glimpse.width, glimpse.height);
                this.tint = tint;
                tint.color = paper;
                tint.opacity = 17;
                art.setScale(Math.max((width + 2 * panX + 4) / glimpse.width, (height + 2 * panY + 4) / glimpse.height));
                art.setPosition(panX, panY);
                cc.tween(art).repeatForever(cc.tween().to(7.5, { x: -panX, y: -panY }, { easing: 'sineInOut' })
                    .to(7.5, { x: panX, y: panY }, { easing: 'sineInOut' })).start();
                cc.tween(tint).repeatForever(cc.tween().to(7.5, { opacity: 0 }, { easing: 'sineInOut' })
                    .to(7.5, { opacity: 17 }, { easing: 'sineInOut' })).start();
                // Both veils leave the moving city visible through the labels' background.
                fade(clip, width * .72, height, -width * .14, 0, slateBlue, 'right', 205);
                const veilHeight = 194;
                fade(clip, width, veilHeight, 0, (veilHeight - height) / 2, slateBlue, 'up', 236);
                this.signature = signature;
            } catch (_) {
                owner.dispose();
            } finally {
                if (this.loading === owner) this.loading = null;
            }
        } catch (_) { /* The entry stays usable while the optional window is offline. */ }
    }

    private alive(id: number): boolean {
        return cc.isValid(this.node, true) && this.generation === id;
    }

    private clearPreview(): void {
        if (cc.isValid(this.drift, true)) cc.Tween.stopAllByTarget(this.drift);
        if (cc.isValid(this.tint, true)) cc.Tween.stopAllByTarget(this.tint);
        if (this.scope) this.scope.dispose();
        if (cc.isValid(this.preview, true)) {
            this.preview.removeFromParent();
            this.preview.destroy();
        }
        this.scope = null;
        this.preview = null;
        this.drift = null;
        this.tint = null;
    }

    public onDestroy(): void {
        this.generation++;
        if (this.loading) this.loading.dispose();
        this.clearPreview();
    }
}

function createNewBookmark(button: cc.Node): cc.Node {
    const badge = new cc.Node('footprintsNewBadge');
    badge.setPosition(button.width / 2 - 57, button.height / 2 - 23);
    badge.zIndex = 51;
    badge.active = false;
    button.addChild(badge);

    const pen = badge.addComponent(cc.Graphics);
    const ivory = new cc.Color(255, 249, 222);
    pen.strokeColor = ivory;
    pen.lineJoin = cc.Graphics.LineJoin.ROUND;
    pen.lineWidth = 3;
    pen.fillColor = new cc.Color(222, 81, 77);
    pen.moveTo(-30, 19);
    pen.quadraticCurveTo(-30, 29, -20, 29);
    pen.lineTo(20, 29);
    pen.quadraticCurveTo(30, 29, 30, 19);
    pen.lineTo(30, -36);
    pen.quadraticCurveTo(30, -41, 25, -39);
    pen.lineTo(4, -30);
    pen.quadraticCurveTo(0, -28, -4, -30);
    pen.lineTo(-25, -39);
    pen.quadraticCurveTo(-30, -41, -30, -36);
    pen.close();
    pen.fill();
    pen.stroke();

    pen.fillColor = new cc.Color(141, 182, 91);
    pen.moveTo(0, 26);
    pen.bezierCurveTo(-12, 23, -22, 30, -21, 39);
    pen.bezierCurveTo(-12, 43, 0, 38, 0, 26);
    pen.close();
    pen.fill();
    pen.stroke();
    pen.fillColor = new cc.Color(99, 157, 99);
    pen.moveTo(0, 26);
    pen.bezierCurveTo(-1, 40, 11, 49, 23, 46);
    pen.bezierCurveTo(24, 33, 13, 24, 0, 26);
    pen.close();
    pen.fill();
    pen.stroke();

    const word = uimanager.createLabel(badge, '新', 0, 0, 30, ivory, 50, 44);
    word.node.color = ivory;
    word.enableWrapText = false;
    return badge;
}

export function createFootprintsEntry(
    parent: cc.Node, y: number, width: number, ready: () => Promise<void>, open: () => void,
) {
    const height = FOOTPRINTS_ENTRY_HEIGHT;
    const button = new cc.Node('footprintsEntry');
    button.setContentSize(width, height);
    button.setPosition(0, y);
    parent.addChild(button);
    uimanager.createRect(button, 'footprintsEntryShadow', width, height, new cc.Color(70, 88, 98), 62, entryRadius, 0, -6);
    uimanager.createRect(button, 'footprintsEntryFace', width, height, mistBlue, 255, entryRadius);
    uimanager.createRect(button, 'footprintsWindowBacking', width - 2 * windowInset, height - 2 * windowInset,
        new cc.Color(78, 101, 113), 255, entryRadius - windowInset);
    uimanager.addPressButton(button);
    const art = button.addComponent(FootprintsEntryArt);
    const refresh = () => { void art.refresh(ready); };
    const left = -width / 2 + 34;
    const title = uimanager.createLabel(button, '足迹', left + 89, -height / 2 + 111, 73, lettering, 178, 90);
    title.node.name = 'footprintsEntryTitle';
    title.node.color = lettering;
    title.fontFamily = 'Songti SC';
    title.horizontalAlign = cc.Label.HorizontalAlign.LEFT;
    title.enableWrapText = false;

    const captionWidth = width - 68;
    const caption = uimanager.createLabel(button, '世界这么大，从这里出发', left + captionWidth / 2, -height / 2 + 52, 24, lettering, captionWidth, 32);
    caption.node.name = 'footprintsEntryCaption';
    caption.node.color = lettering;
    caption.horizontalAlign = cc.Label.HorizontalAlign.LEFT;
    caption.enableWrapText = false;
    const badge = createNewBookmark(button);
    const news = new FootprintsNews(visible => { if (cc.isValid(badge, true)) badge.active = visible; });
    button.on(cc.Node.EventType.TOUCH_END, open);
    art.scheduleOnce(() => { void art.refresh(ready, news); }, .35);
    return { news, refresh };
}
