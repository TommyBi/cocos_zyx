import {
    CloudProfile, cloudService, FootprintsCity, FootprintsCityState, FootprintsOffer, FootprintsProgress, FootprintsRoute, getApiBase,
} from '../../script/manager/CloudService';
import { ViewportRect } from '../../script/manager/ResponsiveLayout';
import { playVerifiedRewardVideo, shareFootprintsCity } from '../../script/manager/ShareReward';
import { uimanager } from '../../script/manager/UIManager';
import { ASSET_PATHS, getSpriteFrame, RemoteMusic } from '../../script/manager/AssetLoader';
import { audioManager } from '../../script/manager/AudioManager';
import { createMoodBeanMascot, footprintStar } from '../../script/zyxGame/MoodArt';
import { fade, FootprintsArtwork } from './FootprintsArtwork';
import { completionFooter, FootprintsCompletion } from './FootprintsCompletion';
import { createCityShareCard, showCitySharePreview } from './FootprintsCityShare';
import { createLockGlyph, drawVideoBadge, lockFrameSeconds, paintLockFrame, unlockLockFrames } from './FootprintsLock';
import { createSceneGlass } from './FootprintsSceneGlass';
import { FootprintsNews } from './FootprintsNews';
import { capturePostcard, turnPostcard } from './FootprintsPostcard';
import { lockAnchor, lockHeight, lockWidth, visibleLocks } from './FootprintsMarkerLayout';

const music: { prefix: string; tracks: ReadonlyArray<{ file: string }> } = require('./FootprintsMusic');

export function pickFootprintsMusic(): RemoteMusic {
    const track = music.tracks[Math.floor(Math.random() * music.tracks.length)];
    if (getApiBase().startsWith('http://127.0.0.1:8080/') && typeof location !== 'undefined') {
        return `${location.origin}/${music.prefix}${track.file}` as RemoteMusic;
    }
    return `https://cdn.tcjstory.cn/${music.prefix}${track.file}`;
}

const { ccclass } = cc._decorator;
const cream = new cc.Color(255, 240, 210);
const paper = new cc.Color(249, 240, 224);
const ink = new cc.Color(70, 57, 53);
const moss = new cc.Color(62, 109, 72);
const shareInk = new cc.Color(48, 82, 68);
const maroon = new cc.Color(139, 51, 70);
const blue = new cc.Color(36, 42, 64);
const maximumStops = 3;
const maximumPostcards = 10;

const decorationRevealSeconds = .36;

type Point = { x: number; y: number };
type RoutePosition = { region: string; focusId: string; stopWidth: number;
    offset: () => number };
type Departure = { id: string; region: string; stops: number; centered: boolean };
type Marker = { node: cc.Node; glyph: cc.Node; cost: cc.Node; price: cc.Label; spot: Point; affordable: boolean };
type Purchase = { offer: FootprintsOffer; cost: number };
type Canvas = { root: cc.Node; art: cc.Node; backdrop: cc.Node; topEdge: cc.Node; bottomEdge: cc.Node;
    veil: cc.Node; backdropScope: FootprintsArtwork; scope: FootprintsArtwork; discardPrint?: () => void;
    data: FootprintsCityState; painted: Map<string, cc.Node>; full: boolean };

function title(parent: cc.Node, name: string, value: string, x: number, y: number, size: number, width: number,
    color = ink, left = false): cc.Label {
    const label = uimanager.createLabel(parent, value, x, y, size, color, width, size * 1.56);
    label.node.name = name;
    label.node.color = color;
    label.horizontalAlign = left ? cc.Label.HorizontalAlign.LEFT : cc.Label.HorizontalAlign.CENTER;
    label.enableWrapText = false;
    return label;
}

function button(parent: cc.Node, name: string, value: string, x: number, y: number, width: number, height: number,
    color: cc.Color, onTap: () => void, foreground = ink, alpha = 255): cc.Node {
    const node = alpha ? uimanager.createRect(parent, name, width, height, color, alpha, Math.min(27, height / 2), x, y)
        : child(parent, name);
    node.setContentSize(width, height);
    node.setPosition(x, y);
    const press = uimanager.addPressButton(node);
    if (value) title(node, 'label', value, 0, 0, 23, width - 12, foreground);
    node.on(cc.Node.EventType.TOUCH_END, () => { if (press.interactable) onTap(); });
    return node;
}

function shareButton(parent: cc.Node, name: string, x: number, y: number, width: number, height: number,
    onTap: () => void, reference?: cc.Node): cc.Node {
    const sourceLabel = reference?.getChildByName('label');
    const node = button(parent, name, sourceLabel ? '' : '分享', x, y, width, height, cream, onTap, shareInk);
    if (sourceLabel) {
        // Reuse the resolved font as well; bitmap glyph coverage differs for the two captions.
        const label = cc.instantiate(sourceLabel);
        node.addChild(label);
        label.getComponent(cc.Label).string = '分享';
        label.color = shareInk;
    }
    return node;
}

function child(parent: cc.Node, name: string): cc.Node {
    const node = new cc.Node(name);
    parent.addChild(node);
    return node;
}

function newDot(parent: cc.Node, left: number, top: number): void {
    const rim = uimanager.createCircle(parent, 'footprintsNewDot', 10, paper, left, top);
    rim.zIndex = 51;
    uimanager.createCircle(rim, 'footprintsNewDotInk', 8, new cc.Color(218, 67, 57));
}

function remove(node: cc.Node): void {
    if (!cc.isValid(node, true)) return;
    stopBranch(node);
    node.removeFromParent();
    node.destroy();
}

@ccclass
class FootprintsPanel extends cc.Component {
    private news: FootprintsNews;
    private viewport: () => ViewportRect;
    private onProfile: (profile: CloudProfile) => void;
    private onReturn: (changed: boolean) => void;
    private frame: cc.Node;
    private matte: cc.Node;
    private hud: cc.Node;
    private bottom: cc.Node;
    private overviewGlassAnchor: cc.Node;
    private overviewGlass: ReturnType<typeof createSceneGlass>;
    private overviewTop: cc.Node;
    private exploreHud: cc.Node;
    private locks: cc.Node;
    private status: cc.Node;
    private walletLabels: cc.Label[] = [];
    private progressLabels: cc.Label[] = [];
    private action: cc.Node;
    private quote: cc.Label;
    private city: FootprintsCity;
    private canvas: Canvas;
    private postcards = new Map<string, Canvas>();
    private preparing = '';
    private cancelPreparation: () => void;
    private finishTurn: () => void;
    private markers = new Map<string, Marker>();
    private cities: FootprintsCity[] = [];
    private routes: FootprintsRoute[] = [];
    private routeTabOffset = 0;
    private activeId = '';
    private account: CloudProfile;
    private exploring = false;
    private busy = false;
    private changed = false;
    private stamp = '';
    private request = 0;
    private route: RoutePosition;
    private purchases: Purchase[] = [];
    private openings = new Map<string, { marker: Marker; finish: () => void }>();
    private markerAlignmentPending = false;
    private captionTick: () => void;
    private fit = 1;
    private completion: FootprintsCompletion;
    private completionTick: (dt: number) => void;
    private completionShield: cc.Node;
    private continueButton: cc.Node;
    private exploreShare: cc.Node;
    private sharePreview: () => void;
    private sharing = false;
    private departure: Departure;
    private routeFocus = '';
    private browsingRegion = '';
    private ringStarted = 0;
    private ringFrom = 0;
    private showEarnedProgress = false;
    private ringTick: () => void = null;

    private get routeHeight(): number {
        return this.area.height < 1320 ? 238 : 260;
    }

    private get loading(): boolean {
        return !!this.preparing;
    }

    public startPanel(viewport: () => ViewportRect, ready: () => Promise<void>, onProfile: (profile: CloudProfile) => void,
        onReturn: (changed: boolean) => void, news: FootprintsNews, targetCityId?: string): void {
        this.news = news;
        this.viewport = viewport;
        this.onProfile = onProfile;
        this.onReturn = onReturn;
        this.matte = uimanager.createRect(this.node, 'footprintsMatte', cc.winSize.width, cc.winSize.height, blue);
        this.matte.zIndex = -1;
        this.frame = child(this.node, 'footprintsFrame');
        this.frame.zIndex = 0;
        this.locks = child(this.node, 'footprintsLocks');
        this.locks.zIndex = 2;
        this.layout();
        this.schedule(this.layout, .2);
        const load = async () => {
            try {
                await ready();
                if (!this.alive()) return;
                const listing = await cloudService.getFootprintsDirectory();
                if (!this.alive()) return;
                this.cities = listing.cities;
                const regions = Array.from(new Set(this.cities.map(city => city.region)));
                this.routes = listing.routes || regions.map((region, i) => ({
                    region, unlocked: i === 0, completed: false, blockedBy: i === 0 ? undefined : regions[0],
                    ready: this.cities.some(city => city.region === region && city.available),
                }));
                this.news.sync({ ...listing, routes: this.routes });
                this.activeId = listing.activeCityId;
                this.accept(listing.profile);
                // 任务只定位到城市预览。门票、路线限制及点亮均沿用足迹自己的确认流程。
                const available = (city: FootprintsCity) => city.available && this.routeFor(city.region)?.unlocked !== false;
                const first = this.cities.find(city => city.id === targetCityId && available(city))
                    || this.cities.find(city => city.id === this.activeId && available(city))
                    || this.cities.find(available);
                if (first) await this.select(first);
                const benefits = listing.legacyBenefits;
                if (this.alive() && benefits) {
                    const message = [benefits.stars && '过往足迹已折算为 ' + benefits.stars + ' 颗星星',
                        benefits.beans && '旧城门票差价已返还 ' + benefits.beans + ' 颗开心豆'].filter(Boolean).join('，');
                    uimanager.showToast(message, 3.5);
                    void cloudService.acknowledgeFootprintBenefits().catch(() => {});
                }
            } catch (_) {
                if (this.alive()) this.showLoading('足迹暂时打不开，点此重试', load);
            }
        };
        this.showLoading('正在打开足迹…');
        void load();
    }

    private alive(request = this.request): boolean {
        return cc.isValid(this.node, true) && this.request === request;
    }

    private get area() {
        const region = this.viewport();
        const safe = uimanager.getSafeAreaMetrics();
        const width = region.width, height = region.height;
        // Safe insets are measured from the window. A foldable pane may already exclude them.
        const dx = (cc.winSize.width - width) / 2, dy = (cc.winSize.height - height) / 2;
        const top = height / 2 - Math.max(16, Math.max(safe.top, safe.menuBottom) + 7 - (dy - region.y));
        const bottom = -height / 2 + Math.max(12, safe.bottom - (dy + region.y));
        const side = width / 2 - Math.max(19, safe.left + 7 - (dx + region.x), safe.right + 7 - (dx - region.x));
        return { ...region, top, bottom, side };
    }

    private layout = (): void => {
        const { x, y, width, height, top, bottom, side } = this.area;
        const stamp = [x, y, width, height, top, bottom, side].join(':');
        if (this.stamp === stamp) return;
        this.finishTurn?.();
        this.stamp = stamp;
        this.node.setContentSize(cc.winSize.width, cc.winSize.height);
        if (this.completionShield) this.completionShield.setContentSize(cc.winSize.width, cc.winSize.height);
        uimanager.drawRect(this.matte, cc.winSize.width + 2, cc.winSize.height + 2, blue);
        this.frame.setPosition(x, y);
        this.locks.setPosition(x, y);
        if (this.canvas) this.fitArt();
        this.renderHud();
        this.layoutCompletion();
        if (this.city) this.playQuote(false);
        if (this.exploring) {
            if (this.busy) this.markerAlignmentPending = true;
            else this.updateMarkers(true);
        }
    };

    public updateProfile(profile: CloudProfile): boolean {
        if (!this.alive() || this.account === profile
            || (this.account && (this.account.assetRevision || 0) > (profile.assetRevision || 0))) return false;
        this.account = profile;
        this.updateValues();
        return true;
    }

    public getReplayCity(): Pick<FootprintsCity, 'id' | 'name'> | null {
        if (!this.alive() || !this.canvas || this.loading || this.busy || this.purchases.length
            || this.openings.size || this.departure || this.sharing) return null;
        return { id: this.city.id, name: this.city.name };
    }

    public async replayCity<T extends { activeCityId: string; profile: CloudProfile }>(
        cityId: string, reset: () => Promise<T>,
    ): Promise<T> {
        if (this.getReplayCity()?.id !== cityId) throw new Error('请等城市场景准备好后重试');
        const request = this.request;
        const city = this.city;
        this.busy = true;
        try {
            const result = await reset();
            if (!this.alive(request)) return result;
            this.activeId = result.activeCityId;
            this.changed = true;
            this.exploring = false;
            this.routeFocus = cityId;
            this.clearCompletion();
            this.setCompletionShield(false);
            this.clearCity();
            this.accept(result.profile);
            this.busy = false;
            await this.select(city);
            return result;
        } finally {
            if (this.alive(request)) this.busy = false;
        }
    }

    private accept(profile: CloudProfile): void {
        if (this.updateProfile(profile)) this.onProfile(profile);
    }

    private showLoading(message: string, retry?: () => void): void {
        remove(this.status);
        this.status = child(this.node, 'footprintsLoadStatus');
        this.status.zIndex = 10;
        const { x, y } = this.area;
        this.status.setPosition(x, y);
        if (retry) button(this.status, 'footprintsRetry', message, 0, 0, 405, 73, cream, retry);
        else title(this.status, 'label', message, 0, 0, 25, 390, cream);
    }

    private cancelSelection(): void {
        this.request++;
        this.cancelPreparation?.();
        this.cancelPreparation = null;
        this.preparing = '';
        remove(this.status); this.status = null;
    }

    private async select(city: FootprintsCity, arriving = false): Promise<void> {
        if (this.busy || this.purchases.length || !this.canOpenRoute(city.region)) return;
        if (!city.available) { uimanager.showToast('城市即将开放'); return; }
        if (this.preparing === city.id) return;
        const previous = this.canvas;
        const same = previous?.data.scene.id === city.id;
        const regionChanged = this.browsingRegion !== city.region;
        if (same && !this.loading && !regionChanged && !this.status) return;
        this.finishTurn?.();
        this.cancelSelection();
        const id = this.request;
        this.browsingRegion = city.region;
        this.routeFocus = city.id;
        if (same) {
            this.renderHud();
            this.playQuote(false);
            return;
        }
        this.preparing = city.id;
        const cached = this.postcards.get(city.id);
        if (!previous) {
            this.city = city;
            this.renderHud();
            this.playQuote(true);
            this.showLoading('正在准备城市场景…');
        } else if (!cached && !arriving) {
            if (regionChanged) {
                remove(this.bottom.getChildByName('footprintsRoute'));
                const { width, bottom, height } = this.area;
                this.renderRoute(this.bottom, width, bottom, height, null);
            }
            if (this.action) this.action.getComponent(cc.Button).interactable = false;
            this.scheduleOnce(() => {
                if (!this.alive(id) || !this.loading || !this.action) return;
                this.action.children.slice().forEach(remove);
                title(this.action, 'label', '正在前往' + city.name + '…', 0, 0, 21, this.action.width - 12);
            }, .32);
        }
        let next = cached;
        if (cached) this.postcards.delete(city.id);
        else {
            try {
                const data = await cloudService.getFootprintsCity(city.id);
                if (!this.alive(id)) return;
                next = await this.prepareCanvas(data, id);
                if (!this.alive(id)) return;
                if (data.routes) this.routes = data.routes;
                city.owned = data.owned;
                city.entryCost = data.entryCost;
                city.count = data.unlocked.length;
                this.accept(data.profile);
            } catch (_) {
                if (!this.alive(id)) return;
                this.cancelSelection();
                if (arriving) {
                    this.departure = null;
                    this.setCompletionShield(false);
                }
                if (previous) {
                    this.browsingRegion = this.city.region;
                    this.routeFocus = this.city.id;
                    this.renderHud();
                    this.playQuote(false);
                }
                this.showLoading(city.name + '加载失败，点此重试', () => { void this.select(city); });
                return;
            }
        }
        this.cancelPreparation = null;
        if (previous) this.flatten(previous);
        const direction = this.cities.indexOf(city) > this.cities.indexOf(this.city) ? 1 : -1;
        this.city = city;
        this.canvas = next;
        next.root.parent = this.frame;
        this.fitArt();
        this.preparing = '';
        this.ringStarted = Date.now();
        this.ringFrom = 0;
        this.showEarnedProgress = false;
        remove(this.status); this.status = null;
        this.renderHud(false, false, previous && !this.reducedMotion ? direction : 0);
        this.playQuote(!!previous, !!cached);
        if (previous) {
            if (this.reducedMotion) this.storePostcard(previous);
            else this.finishTurn = turnPostcard(this.frame, next.root, direction, () => {
                this.finishTurn = null;
                this.storePostcard(previous);
            });
        }
        if (arriving) this.finishDeparture();
    }

    private async prepareCanvas(data: FootprintsCityState, request: number): Promise<Canvas> {
        const backdropScope = new FootprintsArtwork(data.scene.artRoot);
        const scope = new FootprintsArtwork(data.scene.artRoot);
        const root = new cc.Node('footprintsCityCanvas');
        this.cancelPreparation = () => { backdropScope.dispose(); scope.dispose(); remove(root); };
        const blurred = await backdropScope.load(data.scene.blur);
        if (!this.alive(request)) return null;
        const backdrop = backdropScope.picture(root, 'footprintsSoftBackdrop', blurred, blurred.width, blurred.height);
        const stripHeight = Math.ceil(blurred.height * .05);
        const topEdge = backdropScope.picture(root, 'footprintsSoftTop', blurred, blurred.width, stripHeight,
            cc.rect(0, 0, blurred.width, stripHeight));
        const bottomEdge = backdropScope.picture(root, 'footprintsSoftBottom', blurred, blurred.width, stripHeight,
            cc.rect(0, blurred.height - stripHeight, blurred.width, stripHeight));
        topEdge.scaleY = bottomEdge.scaleY = -1;
        const art = child(root, 'footprintsArt');
        const veil = backdropScope.picture(root, 'footprintsCityGlass', blurred, blurred.width, blurred.height);
        veil.active = !data.owned;
        const canvas: Canvas = { root, backdrop, topEdge, bottomEdge, art, veil, data, backdropScope, scope,
            painted: new Map(), full: false };
        if (data.owned) {
            if (this.canvas) this.flatten(this.canvas);
            await this.loadArt(canvas);
        }
        return canvas;
    }

    private fitArt(): void {
        const { art, data, backdrop, topEdge, bottomEdge, veil } = this.canvas;
        const { width, height } = data.scene.canvas;
        const area = this.area;
        this.fit = Math.min(area.width / width, area.height / height);
        art.setContentSize(width, height);
        cc.Tween.stopAllByTarget(art);
        art.setScale(this.fit * (this.exploring ? 1.012 : 1));
        const stretch = Math.max(cc.winSize.width / width, cc.winSize.height / height);
        const coverWidth = width * stretch + 4;
        const coverHeight = height * stretch + 4;
        veil.setContentSize(coverWidth, coverHeight);
        veil.setPosition(-area.x, -area.y);
        const fittedWidth = width * this.fit;
        const fittedHeight = height * this.fit;
        const fillsWidth = fittedWidth >= cc.winSize.width - 1 && Math.abs(area.x) < 1;
        backdrop.setContentSize(fillsWidth ? fittedWidth + 2 : coverWidth, fillsWidth ? fittedHeight + 2 : coverHeight);
        backdrop.setPosition(fillsWidth ? 0 : -area.x, fillsWidth ? 0 : -area.y);

        // Mirror each edge from the aligned soft image so the road and skyline meet the sharp art at the same x.
        const padding = (cc.winSize.height - fittedHeight) / 2;
        const topGap = padding - area.y;
        const bottomGap = padding + area.y;
        topEdge.active = fillsWidth && topGap > 1;
        bottomEdge.active = fillsWidth && bottomGap > 1;
        if (topEdge.active) {
            topEdge.setContentSize(fittedWidth + 2, topGap + 2);
            topEdge.y = (fittedHeight + topGap) / 2;
        }
        if (bottomEdge.active) {
            bottomEdge.setContentSize(fittedWidth + 2, bottomGap + 2);
            bottomEdge.y = -(fittedHeight + bottomGap) / 2;
        }
    }

    private async loadArt(canvas: Canvas): Promise<void> {
        if (canvas.full) return;
        const { art, data, scope } = canvas;
        const request = this.request;
        const owned = new Set(data.unlocked);
        const slices = data.scene.unlocks.filter(offer => owned.has(offer.id));
        const textures = await Promise.all([...data.scene.bases, ...slices.map(offer => offer.layer)]
            .map(slice => scope.load(slice.file)));
        if (!this.alive(request)) return;
        canvas.discardPrint?.();
        canvas.discardPrint = null;
        data.scene.bases.forEach((slice, i) => scope.slice(art, 'footprintsBase-' + i, textures[i], slice,
            data.scene.canvas.width, data.scene.canvas.height));
        slices.forEach((offer, index) => this.paintElement(canvas, offer, textures[data.scene.bases.length + index]));
        canvas.full = true;
    }

    private async addElement(canvas: Canvas, offer: FootprintsOffer, reveal = false): Promise<void> {
        if (canvas.painted.has(offer.id)) return;
        const texture = await canvas.scope.load(offer.layer.file);
        if (this.canvas !== canvas || !canvas.full || !this.alive() || canvas.painted.has(offer.id)) return;
        this.paintElement(canvas, offer, texture, reveal);
    }

    private paintElement(canvas: Canvas, offer: FootprintsOffer, texture: cc.Texture2D, reveal = false): void {
        const size = canvas.data.scene.canvas;
        const sprite = canvas.scope.slice(canvas.art, 'footprintElement-' + offer.id, texture, offer.layer, size.width, size.height);
        sprite.zIndex = offer.paintOrder + 1;
        canvas.painted.set(offer.id, sprite);
        if (reveal) {
            sprite.opacity = 0;
            cc.tween(sprite).to(decorationRevealSeconds, { opacity: 255 }, { easing: 'sineOut' }).start();
        }
    }

    private clearCity(): void {
        this.finishTurn?.();
        this.cancelSelection();
        this.sharePreview?.();
        this.clearOverviewGlass();
        const canvas = this.canvas;
        this.canvas = null;
        this.purchases.length = 0;
        this.clearMarkers();
        this.openings.forEach(({ finish }) => finish());
        if (canvas) this.disposeCanvas(canvas);
        this.postcards.forEach(item => this.disposeCanvas(item));
        this.postcards.clear();
    }

    private flatten(canvas: Canvas): void {
        if (!canvas.full || !canvas.data.owned || canvas.painted.size !== canvas.data.unlocked.length) return;
        cc.Tween.stopAllByTarget(canvas.art);
        canvas.art.scale = this.fit;
        const layers = canvas.art.children.slice();
        canvas.painted.forEach(node => { cc.Tween.stopAllByTarget(node); node.opacity = 255; });
        canvas.discardPrint = capturePostcard(canvas.root, canvas.art);
        if (!canvas.discardPrint) return;
        canvas.scope.dispose();
        layers.forEach(remove);
        canvas.painted.clear();
        canvas.full = false;
        canvas.scope = new FootprintsArtwork(canvas.data.scene.artRoot);
    }

    private storePostcard(canvas: Canvas): void {
        if (canvas.full || (canvas.data.owned && !canvas.discardPrint)) {
            this.disposeCanvas(canvas);
            return;
        }
        canvas.root.removeFromParent(false);
        this.postcards.set(canvas.data.scene.id, canvas);
        if (this.postcards.size > maximumPostcards) {
            const oldest = this.postcards.keys().next().value;
            this.disposeCanvas(this.postcards.get(oldest));
            this.postcards.delete(oldest);
        }
    }

    private disposeCanvas(canvas: Canvas): void {
        canvas.discardPrint?.();
        canvas.scope.dispose();
        canvas.backdropScope.dispose();
        remove(canvas.root);
    }

    private get reducedMotion(): boolean {
        return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    }

    private renderHud(centerRoute = false, returning = false, direction = 0): void {
        if (this.ringTick) { this.unschedule(this.ringTick); this.ringTick = null; }
        const previousRoute = this.route;
        const previousPosition = !centerRoute && previousRoute && previousRoute.region === this.browsingRegion
            && previousRoute.focusId === (this.routeFocus || this.activeId) ? previousRoute.offset() / previousRoute.stopWidth : null;
        this.route = null;
        this.clearOverviewGlass();
        this.overviewGlassAnchor = null;
        remove(this.hud);
        this.hud = child(this.node, 'footprintsUI');
        this.hud.zIndex = 3;
        const { x, y, width, height, top, bottom, side } = this.area;
        this.hud.setPosition(x, y);
        this.walletLabels = [];
        this.progressLabels = [];

        const glassDepth = Math.max(133, height * .116);
        const glassOpacity = 114;
        fade(this.hud, width, glassDepth, 0, height / 2 - glassDepth / 2, blue, 'down', glassOpacity);
        this.overviewTop = child(this.hud, 'footprintsOverviewHeader');
        title(this.overviewTop, 'footprintsTitle', '足迹', 0, top - 40, 47, 172, cream);
        button(this.overviewTop, 'footprintsBack', '‹ 首页', -side + 55, top - 41, 110, 61, blue, () => this.close(), cream, 150);
        this.wallet(this.overviewTop, side - 57, top - 41);

        this.exploreHud = child(this.hud, 'footprintsExploreHud');
        button(this.exploreHud, 'footprintsLeaveCity', '‹ 足迹', -side + 55, top - 41, 110, 61, blue,
            () => this.toggleScene(false), cream, 150);
        title(this.exploreHud, 'footprintsCityTitle', this.city?.name || '', 0, top - 35, 33, width - 246, cream);
        this.progressLabels.push(title(this.exploreHud, 'footprintsProgress', '', 0, top - 74, 19, 234, cream));
        this.wallet(this.exploreHud, side - 57, top - 41);
        const footerCenter = -height / 2 + glassDepth / 2;
        fade(this.exploreHud, width, glassDepth, 0, footerCenter, blue, 'up', glassOpacity);
        const tip = this.city?.trialOnly && !this.city.total ? '试玩预览 · 场景筹备中' : '点小锁，用开心豆或看视频点亮装饰';
        title(this.exploreHud, 'footprintsTip', tip, 0, footerCenter, 18, width - 44, cream);

        this.bottom = child(this.hud, 'footprintsOverviewBottom');
        this.quote = null;
        this.action = null;
        if (this.city) {
            const routeTop = bottom + this.routeHeight;
            fade(this.bottom, width + 2, height * .39, 0, routeTop + height * .1, blue, 'up', 243);
            const gridWidth = side * 2;
            const actionWidth = Math.max(180, Math.min(250, gridWidth * .355));
            const copyWidth = gridWidth - actionWidth - 20;
            const copyX = -side + copyWidth / 2;
            const glassLeft = Math.max(-width / 2, -side - 18);
            const glassRight = -side + copyWidth + 14;
            const glass = this.overviewGlassAnchor = child(this.bottom, 'footprintsOverviewGlassAnchor');
            glass.zIndex = -1;
            glass.setContentSize(glassRight - glassLeft, 282);
            glass.setPosition((glassLeft + glassRight) / 2, routeTop + 119);
            if (!this.exploring || returning) this.drawOverviewGlass();
            const copy = child(this.bottom, 'footprintsOverviewCopy');
            title(copy, 'footprintsRegion', this.city.region, copyX, routeTop + 202, 17, copyWidth, cream, true);
            title(copy, 'footprintsCityName', this.city.name, copyX, routeTop + 141, 82, copyWidth, cream, true);
            this.quote = title(copy, 'footprintsCityCaption', this.city.caption || '待开放', copyX, routeTop + 65, 22, copyWidth, cream, true);
            if (this.city.caption) this.quote.string = '';
            this.progressLabels.push(title(copy, 'footprintsOverviewProgress', '', copyX, routeTop + 25, 18, copyWidth, cream, true));
            if (direction) {
                copy.x = direction * 24;
                copy.opacity = 0;
                cc.tween(copy).delay(.12).to(.32, { x: 0, opacity: 255 }, { easing: 'sineOut' }).start();
            }
            if (this.city.available) {
                this.action = button(this.bottom, 'footprintsCityAction', '', side - actionWidth / 2, routeTop + 58,
                    actionWidth, 84, cream, () => this.travel());
                this.renderAction();
                this.renderOverviewShare();
            }
            this.renderRoute(this.bottom, width, bottom, height, previousPosition);
        }
        this.applyMode(false);
        this.updateValues();
    }

    private drawOverviewGlass(): void {
        const canvas = this.canvas;
        const anchor = this.overviewGlassAnchor;
        if (!anchor || anchor.width <= 0 || this.overviewGlass || !canvas || canvas.data.scene.id !== this.city?.id
            || (this.city.owned && !canvas.full && !canvas.discardPrint)) return;
        const scale = canvas.art.scale;
        const veiled = canvas.veil.active;
        try {
            // Sample at the settled overview position, even while the footer is moving.
            canvas.art.scale = this.fit;
            if (this.city.owned) canvas.veil.active = false;
            this.overviewGlass = createSceneGlass(this.hud, canvas.root, anchor.x, anchor.y,
                anchor.width, anchor.height, 'overview');
            this.overviewGlass.node.parent = anchor;
            this.overviewGlass.node.setPosition(0, 0);
        } finally {
            canvas.art.scale = scale;
            canvas.veil.active = veiled;
        }
    }

    private clearOverviewGlass(): void {
        this.overviewGlass?.dispose();
        this.overviewGlass = null;
    }

    private wallet(parent: cc.Node, x: number, y: number): void {
        const plate = uimanager.createRect(parent, 'footprintsWallet', 114, 61, blue, 158, 23, x, y);
        createMoodBeanMascot(plate, -32, 0, 31);
        this.walletLabels.push(title(plate, 'footprintsBalance', '', 16, 0, 23, 70, cream));
    }

    private renderAction(): void {
        if (!this.action) return;
        this.action.children.slice().forEach(remove);
        const width = this.action.width;
        if (this.city.owned) {
            const label = title(this.action, 'label', '前往 ' + this.city.name + ' ›', 0, 0, 25, width - 23);
            label.enableWrapText = true;
        } else if (this.city.entryCost === undefined) {
            title(this.action, 'label', '解锁', 0, 0, 22, width - 23);
        } else {
            title(this.action, 'label', '解锁城市', -width * .21, 0, 21, width * .50);
            createMoodBeanMascot(this.action, width * .105, 0, 29);
            title(this.action, 'footprintsCityPrice', String(this.city.entryCost), width * .29, 0, 24, width * .23,
                this.account?.moodBeanBalance >= this.city.entryCost ? moss : maroon);
        }
        const awaitingArrival = this.departure?.id === this.city.id;
        this.action.opacity = awaitingArrival ? 0 : this.loading ? 175 : 255;
        this.action.getComponent(cc.Button).interactable = !awaitingArrival && !this.loading
            && (this.city.owned || this.city.entryCost !== undefined);
    }

    private renderOverviewShare(): void {
        if (!this.action || !this.shareReady || this.departure || this.bottom.getChildByName('footprintsOverviewShare')) return;
        const { x, y, width, height } = this.action;
        shareButton(this.bottom, 'footprintsOverviewShare', x, y + height + 12, width, height,
            () => { void this.shareCity(); }, this.action);
    }

    private get shareReady(): boolean {
        return !this.loading && this.isCityComplete() && !!this.canvas
            && (!!this.canvas.discardPrint || this.canvas.painted.size === this.city.total);
    }

    private async shareCity(): Promise<void> {
        if (!this.shareReady || this.busy || this.completionShield || this.sharing) return;
        const { city, canvas, exploring } = this;
        const caption = city.caption?.trim();
        if (!caption) { uimanager.showToast('城市标语尚未准备好'); return; }
        this.sharing = true;
        try {
            const imageUrl = await createCityShareCard(this.node, canvas.art, caption, city.shareFocus);
            if (!this.alive() || this.canvas !== canvas || this.exploring !== exploring) return;
            if (imageUrl.startsWith('data:image/jpeg') && typeof document !== 'undefined') {
                this.sharePreview = showCitySharePreview(imageUrl, caption, city.name, () => { this.sharePreview = null; });
            } else if (!shareFootprintsCity(caption, imageUrl, city.id)) {
                throw new Error('暂时无法打开分享');
            }
        } catch (error) {
            if (this.alive() && this.canvas === canvas) uimanager.showToast(error?.message || '暂时无法生成分享图');
        } finally {
            this.sharing = false;
        }
    }

    private renderRoute(parent: cc.Node, width: number, bottom: number, height: number, previousPosition: number): void {
        const routeHeight = this.routeHeight;
        const bleed = Math.max(45, bottom + height / 2 + 35);
        const board = uimanager.createRect(parent, 'footprintsRoute', width + 2, routeHeight + bleed + 6, paper, 255, 38, 0,
            bottom + (routeHeight - bleed) / 2 - 3);
        const head = routeHeight / 2 + bleed / 2 - 47;
        this.renderRouteTabs(board, head, width - 36);
        const region = this.cities.filter(city => city.region === this.browsingRegion);
        const gutter = Math.min(62, width * .095);
        const viewWidth = width - 2 * gutter;
        const stopWidth = Math.min(146, viewWidth / 4.3);
        const focusId = this.routeFocus || this.activeId;
        const focusIndex = region.findIndex(city => city.id === focusId);
        const scrollNode = child(board, 'footprintsRouteScroll');
        scrollNode.setPosition(0, head - 119);
        scrollNode.setContentSize(viewWidth, 155);
        const view = child(scrollNode, 'view');
        view.setContentSize(viewWidth, 155);
        view.addComponent(cc.Mask).type = cc.Mask.Type.RECT;
        const rows = child(view, 'content');
        const span = Math.max(viewWidth, region.length * stopWidth);
        rows.setContentSize(span, 155);
        rows.x = (span - viewWidth) / 2;
        const x0 = (stopWidth - span) / 2;
        if (region.length > 1) {
            const line = child(rows, 'footprintsRouteLine').addComponent(cc.Graphics);
            line.fillColor = new cc.Color(171, 151, 119, 156);
            for (let x = x0; x <= x0 + (region.length - 1) * stopWidth; x += 11) line.rect(x, 32, 6, 2);
            line.fill();
        }
        region.forEach((city, i) => {
            const position = x0 + i * stopWidth;
            const stop = button(rows, 'footprintsStop-' + city.id, '', position, 0, stopWidth, 151, paper,
                () => {
                    if (this.busy || this.departure || this.purchases.length) return;
                    this.news.readCity(city.id);
                    remove(stop.getChildByName('footprintsNewDot'));
                    void this.select(city);
                }, ink, 0);
            const selected = city.id === this.city.id;
            this.drawStation(stop, city, selected);
            if (this.news.hasCity(city.id)) newDot(stop, city.owned ? 27 : 15, city.owned ? 59 : 48);
            title(stop, 'footprintsStopName', city.name, 0, -19, 24, stopWidth - 7, selected ? moss : ink);
            title(stop, 'footprintsStopStatus', this.cityStatus(city), 0, -51, 19, stopWidth - 7, selected ? moss : ink);
        });
        const scroll = scrollNode.addComponent(cc.ScrollView);
        scroll.content = rows;
        scroll.horizontal = true;
        scroll.vertical = false;
        scroll.elastic = false;
        scroll.inertia = true;
        scroll.brake = .82;

        const maxOffset = span - viewWidth;
        const clampOffset = (value: number): number => Math.max(0, Math.min(maxOffset, value));
        const journey = this.departure?.id === this.city.id ? this.departure : null;
        const centeredOffset = (focusIndex + .5) * stopWidth - viewWidth / 2;
        const initialOffset = clampOffset(journey || previousPosition == null ? centeredOffset : previousPosition * stopWidth);
        let targetOffset: number = initialOffset > 0 ? initialOffset : null;
        const visibleOffset = (): number => clampOffset(-scroll.getScrollOffset().x);
        const offset = (): number => targetOffset ?? visibleOffset();

        const veil = Math.min(48, viewWidth * .085);
        const leftFade = fade(board, veil, 126, -(viewWidth - veil) / 2, head - 119, paper, 'right', 255);
        const rightFade = fade(board, veil, 126, (viewWidth - veil) / 2, head - 119, paper, 'left', 255);
        const arrowX = (width - gutter) / 2;
        const previous = this.routeArrow(board, -1, arrowX, head - 119, gutter, () => shift(-1));
        const next = this.routeArrow(board, 1, arrowX, head - 119, gutter, () => shift(1));
        const fadeDistance = Math.min(24, stopWidth / 4);
        // Ignore the empty margin beside the terminal badge until the station itself starts to clip.
        const endMargin = Math.max(0, (stopWidth - 74) / 2);
        const updateArrow = (arrow: cc.Node, edgeFade: cc.Node, remaining: number, targetRemaining: number): void => {
            const clipped = remaining - endMargin;
            const opacity = clipped <= .5 ? 0 : Math.round(255 * Math.min(1, clipped / fadeDistance));
            edgeFade.opacity = opacity;
            arrow.opacity = opacity;
            arrow.active = opacity > 0;
            arrow.getComponent(cc.Button).interactable = opacity > 0 && targetRemaining > .5;
        };
        const refreshArrows = (): void => {
            const position = visibleOffset();
            const target = targetOffset ?? position;
            updateArrow(previous, leftFade, position, target);
            updateArrow(next, rightFade, maxOffset - position, maxOffset - target);
        };
        const moveTo = (target: number): void => {
            const destination = clampOffset(target);
            if (Math.abs(destination - offset()) < .5) return;
            targetOffset = destination;
            scroll.scrollToOffset(cc.v2(destination, 0), .42);
            refreshArrows();
        };
        const shift = (direction: number): void => moveTo(offset() + direction * 3 * stopWidth);
        this.route = { region: this.browsingRegion, focusId, stopWidth, offset };
        scrollNode.on('scrolling', refreshArrows);
        const centered = (): void => {
            if (!journey || this.departure !== journey) return;
            journey.centered = true;
            this.finishDeparture();
        };
        scrollNode.on('scroll-ended', () => { targetOffset = null; refreshArrows(); centered(); });
        scrollNode.on(cc.Node.EventType.TOUCH_START, () => { targetOffset = null; refreshArrows(); }, this, true);
        refreshArrows();
        if (journey) {
            const start = journey.region === this.browsingRegion ? clampOffset(journey.stops * stopWidth) : 0;
            const destination = initialOffset;
            this.scheduleOnce(() => {
                if (!cc.isValid(scrollNode, true) || this.departure !== journey) return;
                scroll.scrollToOffset(cc.v2(journey.centered ? destination : start, 0));
                if (journey.centered || Math.abs(destination - start) < .5) { centered(); return; }
                targetOffset = destination;
                scroll.scrollToOffset(cc.v2(destination, 0), .64);
                refreshArrows();
            }, 0);
        } else if (targetOffset !== null) {
            this.scheduleOnce(() => {
                if (!cc.isValid(scrollNode, true) || targetOffset === null) return;
                const destination = cc.v2(targetOffset, 0);
                if (previousPosition === null) scroll.scrollToOffset(destination, .38);
                else {
                    targetOffset = null;
                    scroll.scrollToOffset(destination);
                    refreshArrows();
                }
            }, 0);
        }
    }

    private routeFor(region: string): FootprintsRoute {
        return this.routes.find(route => route.region === region);
    }

    private canOpenRoute(region: string): boolean {
        const route = this.routeFor(region);
        if (!route || route.unlocked) return true;
        uimanager.showToast(`请先探索完${route.blockedBy || this.routes[0].region}风光`);
        return false;
    }

    private chooseRoute(route: FootprintsRoute, tab: cc.Node): void {
        if (this.exploring || this.busy || this.departure || this.purchases.length || !this.canOpenRoute(route.region)) return;
        this.news.readRoute(route.region);
        remove(tab.getChildByName('footprintsNewDot'));
        if (route.region === this.browsingRegion) return;
        const destinations = this.cities.filter(city => city.region === route.region && city.available);
        const first = destinations.find(city => city.id === this.activeId) || destinations[0];
        if (route.ready && first) void this.select(first);
        else {
            if (this.canvas) this.cancelSelection();
            this.browsingRegion = route.region;
            this.renderHud(true);
            this.playQuote(false);
        }
    }

    private renderRouteTabs(parent: cc.Node, y: number, outerWidth: number): void {
        const height = 58;
        const rail = uimanager.createRect(parent, 'footprintsRouteTabRail', outerWidth, height + 8,
            new cc.Color(222, 209, 187), 255, 18, 0, y);
        const strip = child(rail, 'footprintsRouteTabs');
        const width = outerWidth - 12;
        strip.setContentSize(width, height);
        strip.addComponent(cc.Mask).type = cc.Mask.Type.RECT;
        const content = child(strip, 'content');
        const pitch = Math.min(132, width / 5.45);
        const span = Math.max(width, this.routes.length * pitch);
        content.setContentSize(span, height);
        content.x = (span - width) / 2;
        const selected = this.routes.findIndex(route => route.region === this.browsingRegion);
        this.routes.forEach((route, index) => {
            const active = index === selected;
            const tabWidth = pitch - 7;
            const tab = button(content, 'footprintsRouteTab-' + route.region, '', -span / 2 + (index + .5) * pitch, 0,
                tabWidth, 52, paper, () => this.chooseRoute(route, tab), ink, 0);
            const face = tab.addComponent(cc.Graphics);
            face.fillColor = active ? new cc.Color(53, 91, 80)
                : route.unlocked ? new cc.Color(226, 235, 214) : new cc.Color(244, 233, 213);
            face.strokeColor = active ? new cc.Color(42, 76, 66)
                : route.unlocked ? new cc.Color(119, 148, 119) : new cc.Color(183, 159, 128);
            face.lineWidth = 1.8;
            face.roundRect(-tabWidth / 2, -26, tabWidth, 52, 13);
            face.fill();
            face.stroke();
            if (active) uimanager.createRect(tab, 'footprintsRouteTabIndicator', 30, 4,
                new cc.Color(236, 188, 129), 255, 2, 0, -17);
            title(tab, 'label', route.region, route.unlocked ? 0 : -10, active ? 3 : 0, 19, pitch - (route.unlocked ? 8 : 29),
                active ? cream : route.unlocked ? new cc.Color(46, 86, 73) : ink);
            if (this.news.hasRoute(route.region)) newDot(tab, tabWidth / 2 - 8, 18);
            if (!route.unlocked) {
                const lock = child(tab, 'footprintsRouteTabLock');
                const glyph = createLockGlyph(lock);
                glyph.setScale(.29);
                glyph.setPosition(pitch / 2 - 20, 0);
            }
        });
        const scroll = strip.addComponent(cc.ScrollView);
        scroll.content = content;
        scroll.horizontal = true;
        scroll.vertical = false;
        scroll.elastic = false;
        scroll.brake = .78;
        const clamp = (offset: number) => Math.max(0, Math.min(span - width, offset));
        const target = clamp(Math.max((selected + 1) * pitch - width, Math.min(selected * pitch, this.routeTabOffset)));
        this.routeTabOffset = target;
        if (target) scroll.scrollToOffset(cc.v2(target, 0));
        strip.on('scrolling', () => { this.routeTabOffset = clamp(-scroll.getScrollOffset().x); });
    }

    private routeArrow(parent: cc.Node, direction: number, x: number, y: number, width: number, onTap: () => void): cc.Node {
        const arrow = button(parent, direction < 0 ? 'footprintsRoutePrevious' : 'footprintsRouteNext', '',
            direction * x, y, width, 104, paper, onTap, ink, 0);
        const face = uimanager.createRect(arrow, 'footprintsRouteArrowFace', Math.min(43, width - 6), 60,
            new cc.Color(219, 229, 208), 255, 17);
        const glyph = child(face, 'footprintsRouteChevron').addComponent(cc.Graphics);
        glyph.lineCap = cc.Graphics.LineCap.ROUND;
        glyph.lineJoin = cc.Graphics.LineJoin.ROUND;
        glyph.strokeColor = new cc.Color(64, 98, 79);
        glyph.lineWidth = 3.4;
        glyph.moveTo(-4 * direction, 10);
        glyph.lineTo(5 * direction, 0);
        glyph.lineTo(-4 * direction, -10);
        glyph.stroke();
        return arrow;
    }

    private drawStation(stop: cc.Node, city: FootprintsCity, selected: boolean): void {
        const face = child(stop, 'footprintsStopRing');
        face.y = 33;
        const owned = city.available && city.owned && city.total > 0;
        if (owned) {
            const stamp = face.addComponent(cc.Sprite);
            stamp.sizeMode = cc.Sprite.SizeMode.CUSTOM;
            stamp.spriteFrame = getSpriteFrame('home', ASSET_PATHS.home.footprintRosette);
            face.setContentSize(74, 74);
        }
        const pen = child(face, 'stationProgress').addComponent(cc.Graphics);
        const fraction = owned ? Math.min(1, city.count / city.total) : 0;
        const ringWidth = owned ? 8 : 3.5;
        // The painted cream centre is at (77, 81) in the 160 px stamp, slightly off the sprite origin.
        const centerX = owned ? -1.15 : 0;
        const centerY = owned ? -.7 : 0;
        pen.node.setPosition(centerX, centerY);
        const r = owned ? 22.75 - ringWidth / 2 : 13;
        const paint = (progress: number): void => {
            pen.clear();
            pen.lineCap = cc.Graphics.LineCap.ROUND;
            if (!owned) {
                pen.fillColor = paper;
                pen.circle(0, 0, r); pen.fill();
            }
            pen.lineWidth = ringWidth;
            pen.strokeColor = new cc.Color(202, 177, 132);
            if (city.available) { pen.circle(0, 0, r); pen.stroke(); }
            else {
                for (let i = 0; i < 10; i++) {
                    pen.arc(0, 0, r, i * Math.PI / 5, (i + .4) * Math.PI / 5, true); pen.stroke();
                }
            }
            if (progress > 0) {
                pen.strokeColor = new cc.Color(94, 132, 84);
                if (progress >= 1) pen.circle(0, 0, r);
                else pen.arc(0, 0, r, Math.PI / 2, Math.PI / 2 - Math.PI * 2 * progress, false);
                pen.stroke();
            }
        };
        paint(fraction);
        if (owned && fraction === 1) footprintStar(face, centerX, centerY, 24);
        if (selected) {
            const offset = fraction === 1 ? 24 : 0;
            uimanager.createRect(face, 'footprintsStopDot', 15, 15, moss, 255, 8, centerX + offset, centerY - offset);
        } else if (!city.available) {
            const press = uimanager.createRect(face, 'stationPress', 13, 13, moss, 255, 7);
            press.active = false;
            stop.on(cc.Node.EventType.TOUCH_START, () => { press.active = true; });
            const release = () => { press.active = false; };
            stop.on(cc.Node.EventType.TOUCH_END, release);
            stop.on(cc.Node.EventType.TOUCH_CANCEL, release);
        }
        if (!selected || !owned || this.reducedMotion || Date.now() - this.ringStarted >= 500 || fraction <= this.ringFrom) return;
        const tick = () => {
            const elapsed = Math.min(1, (Date.now() - this.ringStarted) / 500);
            paint(this.ringFrom + (fraction - this.ringFrom) * (1 - Math.pow(1 - elapsed, 3)));
            if (elapsed === 1) { this.unschedule(tick); this.ringTick = null; }
        };
        this.ringTick = tick;
        tick();
        this.schedule(tick, 0);
    }

    private cityStatus(city: FootprintsCity): string {
        if (!city.available) return '待开放';
        if (!city.owned) return '待解锁';
        if (city.trialOnly) return '试玩预览';
        if (city.total > 0 && city.count >= city.total) return '已点亮';
        return city.count + '/' + city.total;
    }

    private captionAt = 0;

    private playQuote(restart: boolean, immediate = false): void {
        if (this.captionTick) this.unschedule(this.captionTick);
        if (!this.quote || this.exploring) return;
        const quote = this.quote;
        const copy = this.city.caption || '待开放';
        if (!this.city.caption) { quote.string = copy; return; }
        if (immediate) this.captionAt = Date.now() - copy.length * 85;
        else if (restart || !this.captionAt) this.captionAt = Date.now() + 1000;
        this.captionTick = () => {
            const elapsed = Date.now() - this.captionAt;
            const count = elapsed < 0 ? 0 : Math.min(copy.length, 1 + Math.floor(elapsed / 85));
            quote.string = copy.slice(0, count);
            if (count >= copy.length || !cc.isValid(quote.node, true)) this.unschedule(this.captionTick);
        };
        this.schedule(this.captionTick, .075);
        this.captionTick();
    }

    private updateValues(): void {
        const beans = this.account?.moodBeanBalance || 0;
        this.walletLabels.forEach(label => { label.string = String(beans); });
        const hint = this.city?.owned ? (this.city.trialOnly && !this.city.total
            ? '试玩预览' : '已点亮 ' + this.city.count + ' / ' + this.city.total) : '';
        this.progressLabels.forEach(label => { label.string = hint; });
        const tip = this.exploreHud?.getChildByName('footprintsTip');
        if (tip) tip.active = !this.isCityComplete();
        const price = this.action?.getChildByName('footprintsCityPrice');
        if (price) price.color = beans >= this.city.entryCost ? moss : maroon;
        this.markers.forEach((marker, id) => {
            const cost = this.canvas?.data.prices?.[id];
            if (cost === undefined) return;
            const enough = beans >= cost;
            if (marker.price) {
                marker.price.string = String(cost);
                marker.price.node.color = enough ? moss : maroon;
            }
            if (this.purchases.some(item => item.offer.id === id)) return;
            if (marker.affordable === enough) return;
            marker.affordable = enough;
            cc.Tween.stopAllByTarget(marker.glyph);
            marker.glyph.angle = 0;
            if (enough) cc.tween(marker.glyph).repeatForever(cc.tween().delay(2.5)
                .to(.12, { angle: -6 }).to(.13, { angle: 6 }).to(.13, { angle: -3 }).to(.12, { angle: 0 })).start();
        });
    }

    private async travel(): Promise<void> {
        if (this.loading || this.busy || !this.canvas) return;
        this.finishTurn?.();
        remove(this.status); this.status = null;
        if (this.city.owned) {
            const city = this.city;
            const canvas = this.canvas;
            if (!canvas.full && !this.isCityComplete()) {
                this.busy = true;
                try {
                    await this.loadArt(canvas);
                    if (!this.alive() || this.canvas !== canvas) return;
                } catch (_) {
                    if (this.alive()) uimanager.showToast('城市场景暂未准备好，请重试');
                    return;
                } finally {
                    this.busy = false;
                }
            }
            this.changed = this.changed || this.activeId !== city.id;
            this.activeId = city.id;
            this.routeFocus = '';
            this.toggleScene(true);
            void cloudService.visitFootprintsCity(city.id).catch(() => {});
            return;
        }
        const entryCost = this.city.entryCost;
        if (entryCost === undefined) return;
        if ((this.account?.moodBeanBalance || 0) < entryCost) {
            cc.Tween.stopAllByTarget(this.action);
            const x = this.area.side - this.action.width / 2;
            cc.tween(this.action).to(.075, { x: x - 11 }).to(.075, { x: x + 10 }).to(.075, { x: x - 5 }).to(.075, { x }).start();
            uimanager.showToast('开心豆不足，快去收集吧', 1.3);
            return;
        }
        const canvas = this.canvas;
        const city = this.city;
        this.busy = true;
        try {
            await this.loadArt(canvas);
            if (!this.alive() || canvas !== this.canvas) return;
            const result = await cloudService.unlockFootprintsCity(city.id, entryCost);
            if (!this.alive() || canvas !== this.canvas) { this.onProfile(result.profile); return; }
            Object.assign(canvas.data, result);
            if (result.routes) this.routes = result.routes;
            city.owned = true;
            this.changed = true;
            this.accept(result.profile);
            this.renderHud();
            this.playQuote(false);
            cc.tween(canvas.veil).to(.82, { opacity: 0 }, { easing: 'sineOut' }).call(() => {
                if (cc.isValid(canvas.veil, true)) canvas.veil.active = false;
                this.busy = false;
            }).start();
            return;
        } catch (error) {
            if (this.alive() && canvas === this.canvas) {
                uimanager.showToast(error?.message || '城市解锁暂未确认');
                if (error?.businessCode === 'FOOTPRINT_PRICE_CHANGED') {
                    const data = await cloudService.getFootprintsCity(city.id).catch(() => null);
                    if (data && this.alive() && canvas === this.canvas) {
                        city.entryCost = data.entryCost;
                        city.owned = data.owned;
                        Object.assign(canvas.data, data);
                        canvas.veil.active = !data.owned;
                        this.accept(data.profile);
                        this.renderAction();
                    }
                }
            }
        }
        this.busy = false;
    }

    private toggleScene(exploring: boolean): void {
        if (!this.canvas || this.exploring === exploring) return;
        if (!exploring) {
            this.clearCompletion();
            if (this.showEarnedProgress) {
                this.ringStarted = Date.now();
                this.showEarnedProgress = false;
            }
            this.renderHud(true, true);
        }
        this.exploring = exploring;
        if (this.captionTick) this.unschedule(this.captionTick);
        if (!exploring) {
            this.clearMarkers();
            this.openings.forEach(({ finish }) => finish());
        }
        this.renderHudLayout(exploring);
        if (exploring) {
            this.updateMarkers();
            this.preloadNext(this.canvas);
            if (this.isCityComplete() && !this.openings.size) this.showCompletion(false);
        } else this.playQuote(true);
    }

    private renderHudLayout(exploring: boolean): void {
        this.applyMode(true);
        const { art } = this.canvas;
        cc.Tween.stopAllByTarget(art);
        cc.tween(art).to(.72, { scale: this.fit * (exploring ? 1.012 : 1) }, { easing: 'sineOut' }).start();
    }

    private isCityComplete(city = this.city): boolean {
        return !!city?.owned && city.total > 0 && city.count >= city.total;
    }

    private nextCity(): FootprintsCity {
        const index = this.cities.findIndex(city => city.id === this.city?.id);
        const next = index < 0 ? null : this.cities[index + 1];
        return next && this.routeFor(next.region)?.unlocked !== false ? next : null;
    }

    private setCompletionShield(enabled: boolean): void {
        if (!enabled) {
            remove(this.completionShield);
            this.completionShield = null;
            return;
        }
        if (this.completionShield) return;
        const shield = child(uimanager.getLayer('inputShield'), 'footprintsCompletionShield');
        shield.setContentSize(cc.winSize.width, cc.winSize.height);
        shield.addComponent(cc.BlockInputEvents);
        this.completionShield = shield;
    }

    private async celebrate(canvas: Canvas): Promise<void> {
        this.setCompletionShield(true);
        try {
            const offers = [...canvas.data.scene.unlocks].sort((a, b) => a.paintOrder - b.paintOrder);
            await Promise.all(offers.map(offer => this.addElement(canvas, offer)));
            if (!this.alive() || this.canvas !== canvas || !this.exploring) return;
            const decorations = offers.map(offer => canvas.painted.get(offer.id)).filter(Boolean);
            decorations.forEach(node => {
                cc.Tween.stopAllByTarget(node);
                node.opacity = 255;
            });
            this.showCompletion(true, decorations);
        } catch (_) {
            this.setCompletionShield(false);
            this.busy = false;
            if (this.alive() && this.canvas === canvas && this.exploring) this.showCompletion(false);
        }
    }

    private showCompletion(animate: boolean, decorations: cc.Node[] = []): void {
        const copy = this.city.completionQuote || '走到这里，已经很了不起了。\n歇一歇，再慢慢出发。';
        this.exploreHud.getChildByName('footprintsTip').active = false;
        this.completion = new FootprintsCompletion(this.node, this.canvas.root, copy, decorations, !!this.nextCity(), animate);
        this.layoutCompletion();
        if (!animate) {
            this.revealCompletionButtons(false);
            return;
        }
        this.completionTick = dt => {
            if (!this.completion.advance(dt, this.area)) return;
            this.unschedule(this.completionTick);
            this.completionTick = null;
            this.revealCompletionButtons(true);
        };
        this.schedule(this.completionTick);
    }

    private revealCompletionButtons(animate: boolean): void {
        const hasNext = !!this.nextCity();
        const view = completionFooter(this.area, hasNext);
        const nodes: cc.Node[] = [];
        if (hasNext) {
            this.continueButton = button(this.node, 'footprintsContinue', '继续出发', 0, 0, view.buttonWidth, view.buttonHeight,
                cream, () => this.continueJourney());
            nodes.push(this.continueButton);
        }
        this.exploreShare = shareButton(this.node, 'footprintsExploreShare', 0, 0, view.buttonWidth, view.buttonHeight,
            () => { void this.shareCity(); }, this.continueButton);
        nodes.push(this.exploreShare);
        nodes.forEach(node => { node.zIndex = 8; });
        this.layoutCompletion();
        if (!animate) return;
        nodes.forEach(node => {
            node.opacity = 0;
            node.getComponent(cc.Button).interactable = false;
            const fadeIn = cc.tween(node).to(.34, { opacity: 255 }, { easing: 'sineOut' });
            if (node === this.exploreShare) fadeIn.call(() => {
                nodes.forEach(item => { item.getComponent(cc.Button).interactable = true; });
                this.busy = false;
                this.setCompletionShield(false);
            });
            fadeIn.start();
        });
    }

    private layoutCompletion(): void {
        const area = this.area;
        this.completion?.layout(area);
        const view = completionFooter(area, !!this.continueButton);
        this.continueButton?.setPosition(area.x + view.buttonX, area.y + view.continueY);
        this.exploreShare?.setPosition(area.x + view.buttonX, area.y + view.shareY);
    }

    private clearCompletion(): void {
        if (this.completionTick) this.unschedule(this.completionTick);
        this.completionTick = null;
        this.completion?.dispose();
        remove(this.completion?.node);
        remove(this.continueButton);
        remove(this.exploreShare);
        this.completion = null;
        this.continueButton = null;
        this.exploreShare = null;
    }

    private continueJourney(): void {
        const next = this.nextCity();
        if (this.busy || this.sharing || !this.exploring || !next || this.departure) return;
        if (!next.available) {
            uimanager.showToast('城市即将开放');
            return;
        }
        this.setCompletionShield(true);
        const route = this.route;
        const departure = this.departure = { id: next.id, region: this.city.region,
            stops: route ? route.offset() / route.stopWidth : 0, centered: false };
        [this.completion.node, this.continueButton, this.exploreShare].forEach(node => {
            cc.tween(node).to(.22, { opacity: 0 }, { easing: 'sineInOut' }).start();
        });
        this.scheduleOnce(() => {
            this.toggleScene(false);
            if (this.action) this.action.active = false;
            const share = this.bottom.getChildByName('footprintsOverviewShare');
            if (share) share.active = false;
            this.scheduleOnce(() => {
                if (this.departure !== departure) return;
                this.routeFocus = next.id;
                void this.select(next, true);
            }, .53);
        }, .22);
    }

    private finishDeparture(): void {
        if (!this.departure?.centered || this.city.id !== this.departure.id || this.loading) return;
        this.departure = null;
        const action = this.action;
        if (!action) { this.setCompletionShield(false); return; }
        cc.tween(action).to(.38, { opacity: 255 }, { easing: 'sineInOut' }).call(() => {
            action.getComponent(cc.Button).interactable = true;
            this.renderOverviewShare();
            this.setCompletionShield(false);
        }).start();
    }

    private applyMode(animated: boolean): void {
        const offset = -this.routeHeight - this.area.height * .24;
        const transitioning = [this.bottom, this.overviewTop, this.exploreHud, this.locks];
        transitioning.forEach(node => cc.Tween.stopAllByTarget(node));
        this.locks.active = this.exploring;
        const outgoing = this.exploring ? [this.bottom, this.overviewTop] : [this.exploreHud];
        const incoming = this.exploring ? [this.exploreHud] : [this.bottom, this.overviewTop];
        outgoing.forEach(node => node.pauseSystemEvents(true));
        incoming.forEach(node => node.resumeSystemEvents(true));
        if (!animated) {
            this.bottom.active = this.overviewTop.active = !this.exploring;
            this.exploreHud.active = this.exploring;
            this.bottom.y = this.exploring ? offset : 0;
            this.bottom.opacity = this.overviewTop.opacity = this.exploring ? 0 : 255;
            this.exploreHud.opacity = this.exploring ? 255 : 0;
            this.locks.opacity = 255;
            return;
        }
        this.bottom.active = this.overviewTop.active = this.exploreHud.active = true;
        if (this.exploring) {
            this.locks.opacity = 0;
            cc.tween(this.locks).delay(.23).to(.38, { opacity: 255 }).start();
            cc.tween(this.bottom).to(.52, { y: offset, opacity: 0 }, { easing: 'sineInOut' })
                .call(() => {
                    this.bottom.active = false;
                    this.clearOverviewGlass();
                }).start();
            cc.tween(this.overviewTop).to(.22, { opacity: 0 }).call(() => this.overviewTop.active = false).start();
            cc.tween(this.exploreHud).delay(.22).to(.32, { opacity: 255 }).start();
        } else {
            cc.tween(this.exploreHud).to(.2, { opacity: 0 }).call(() => this.exploreHud.active = false).start();
            cc.tween(this.bottom).to(.57, { y: 0, opacity: 255 }, { easing: 'sineOut' }).start();
            cc.tween(this.overviewTop).to(.3, { opacity: 255 }).start();
        }
    }

    private updateMarkers(reposition = false): void {
        if (!this.exploring || !this.canvas) return;
        const { data } = this.canvas;
        const available = new Set(data.available.slice(0, maximumStops));
        if (reposition || this.markerAlignmentPending) this.clearMarkers();
        this.markerAlignmentPending = false;
        const { width, height } = data.scene.canvas;
        const { side, top, bottom } = this.area;
        const inset = Math.ceil(lockWidth / 2);
        const bounds = { left: -side + inset, right: side - inset, bottom: bottom + 93, top: top - 155 };
        const fit = this.fit * 1.012;
        const floating = uimanager.getLayer('floating').children
            .filter(node => node.activeInHierarchy && node.getComponent(cc.Button)?.interactable)
            .map(node => {
                const rect = node.getBoundingBoxToWorld();
                const center = this.locks.convertToNodeSpaceAR(rect.center);
                return { x: center.x, y: center.y, halfWidth: (rect.width + lockWidth) / 2 + 6,
                    halfHeight: (rect.height + lockHeight) / 2 + 6 };
            });
        const candidates = data.scene.unlocks.filter(offer => available.has(offer.id) && data.prices?.[offer.id] !== undefined)
            .map(offer => {
                const target = { x: (offer.marker.x - width / 2) * fit, y: (height / 2 - offer.marker.y) * fit };
                return { offer, spot: lockAnchor(target, bounds, floating) as Point };
            });
        const opening = Array.from(this.openings.values(), item => item.marker.spot);
        const visible: typeof candidates = visibleLocks(candidates, opening);
        const ids = new Set(visible.map(item => item.offer.id));
        this.markers.forEach((marker, id) => {
            if (!ids.has(id) || (data.prices[id] === 0) !== (marker.price === null)) {
                remove(marker.node);
                this.markers.delete(id);
            }
        });
        for (const { offer, spot } of visible) {
            const marker = this.markers.get(offer.id);
            if (marker) {
                marker.spot = spot;
                marker.node.setPosition(spot.x, spot.y);
            } else this.addMarker(offer, data.prices[offer.id], spot);
        }
        this.updateValues();
    }

    private addMarker(offer: FootprintsOffer, priceInBeans: number, spot: Point): void {
        const chip = button(this.locks, 'footprintLock-' + offer.id, '', spot.x, spot.y, lockWidth, lockHeight, cream, () => this.buy(offer), ink, 0);
        const face = child(chip, 'footprintsLockButtonFace');
        const press = uimanager.addPressButton(chip, face);
        const glyph = createLockGlyph(face);
        const cost = child(face, 'footprintsCost');
        const capsule = uimanager.createRect(cost, 'footprintsCostPlate', 83, 36, cream, 255, 18, 0, -39);
        let price: cc.Label = null;
        if (priceInBeans === 0) {
            drawVideoBadge(capsule);
        } else {
            createMoodBeanMascot(capsule, -21, 0, 27);
            price = title(cost, 'footprintsPrice', String(priceInBeans), 15, -39, 22, 45);
        }
        this.markers.set(offer.id, { node: chip, glyph, cost, price, spot, affordable: false });
        const pending = this.purchases.some(item => item.offer.id === offer.id);
        press.interactable = !pending;
        if (pending) glyph.opacity = 168;
        chip.opacity = 0;
        cc.tween(chip).to(.18, { opacity: 255 }, { easing: 'sineOut' }).start();
    }

    private preloadNext(canvas: Canvas): void {
        const { prices, scene } = canvas.data;
        const beans = this.account?.moodBeanBalance || 0;
        scene.unlocks.filter(offer => beans >= prices?.[offer.id])
            .forEach(offer => { void canvas.scope.load(offer.layer.file).catch(() => {}); });
    }

    private clearMarkers(): void {
        this.markers.forEach(marker => remove(marker.node));
        this.markers.clear();
    }

    private playUnlock(canvas: Canvas, offer: FootprintsOffer, playSound: boolean): void {
        const marker = this.markers.get(offer.id);
        this.markers.delete(offer.id);
        let revealing = false;
        const reveal = (): void => {
            if (revealing || !this.alive() || this.canvas !== canvas) return;
            revealing = true;
            void this.addElement(canvas, offer, this.exploring).then(() => {
                if (!this.exploring && this.canvas === canvas) this.renderOverviewShare();
            }).catch(() => {});
        };
        if (!marker || !this.exploring) { reveal(); return; }
        const { node, glyph, cost } = marker;
        node.pauseSystemEvents(true);
        cc.Tween.stopAllByTarget(glyph);
        glyph.angle = 0;
        cc.tween(cost).to(.18, { opacity: 0 }, { easing: 'sineOut' }).start();

        let index = 0;
        const finish = (): void => {
            this.unschedule(advance);
            this.openings.delete(offer.id);
            remove(node);
            reveal();
            if (this.exploring && this.canvas === canvas) this.updateMarkers();
            this.finishUnlocks(canvas);
        };
        const advance = (): void => {
            if (!cc.isValid(glyph, true) || index === unlockLockFrames.length) { finish(); return; }
            const pose = unlockLockFrames[index++];
            paintLockFrame(glyph, pose);
            if (pose.opens) {
                if (playSound) audioManager.playSound('footprintsUnlock');
                reveal();
            }
        };
        this.openings.set(offer.id, { marker, finish });
        advance();
        this.schedule(advance, lockFrameSeconds);
    }

    private finishUnlocks(canvas: Canvas): void {
        if (!this.alive() || this.canvas !== canvas || !this.exploring || !this.isCityComplete() || this.completion) return;
        this.setCompletionShield(true);
        if (this.openings.size || this.busy) return;
        this.busy = true;
        void this.celebrate(canvas);
    }

    private buy(offer: FootprintsOffer): void {
        const canvas = this.canvas;
        if (!this.exploring || this.busy || !canvas?.data.available.includes(offer.id)
            || this.purchases.some(item => item.offer.id === offer.id)) return;
        const cost = canvas.data.prices?.[offer.id];
        if (cost === undefined) return;
        if (cost === 0 && this.purchases.length) {
            uimanager.showToast('请等上一把小锁打开后再看视频');
            return;
        }
        const reserved = this.purchases.reduce((sum, item) => sum + item.cost, 0);
        const beans = (this.account?.moodBeanBalance || 0) - reserved;
        if (beans < cost) {
            uimanager.showToast('还差 ' + (cost - beans) + ' 颗开心豆', 1.3);
            return;
        }
        const marker = this.markers.get(offer.id);
        if (marker) {
            marker.node.getComponent(cc.Button).interactable = false;
            cc.Tween.stopAllByTarget(marker.glyph);
            marker.glyph.angle = 0;
            marker.glyph.opacity = 168;
        }
        this.purchases.push({ offer, cost });
        if (this.purchases.length === 1) void this.purchaseVisible(canvas);
    }

    private async purchaseVisible(canvas: Canvas): Promise<void> {
        const request = this.request;
        const current = (): boolean => this.alive(request) && this.canvas === canvas;
        // Keep server receipts in order. The per-lock animation never holds the queue.
        while (current() && this.purchases.length) {
            const { offer, cost } = this.purchases[0];
            try {
                if (canvas.data.unlocked.includes(offer.id)) continue;
                if (canvas.data.prices?.[offer.id] !== cost) {
                    uimanager.showToast('价格已更新，请确认后重试');
                    continue;
                }
                const cityId = canvas.data.scene.id;
                let intentId = canvas.data.videoReceipts?.[offer.id];
                if (cost === 0 && !intentId) {
                    const watched = await playVerifiedRewardVideo(offer.label, 'footprints',
                        () => cloudService.prepareFootprintsVideo(cityId, offer.id),
                        async intent => {
                            await cloudService.completeRewardIntent(intent);
                            intentId = intent.intentId;
                        });
                    if (!watched) {
                        if (current()) uimanager.showToast('完整看完视频就能点亮这个装饰');
                        continue;
                    }
                    if (!current()) return;
                    canvas.data.videoReceipts[offer.id] = intentId;
                }
                await canvas.scope.load(offer.layer.file);
                if (!current()) return;
                const result = await cloudService.unlockFootprintsElement(cityId, offer.id, cost, intentId);
                if (!current()) { this.onProfile(result.profile); return; }
                this.commitDecorations(canvas, result, offer.id);
                this.playUnlock(canvas, offer, !result.duplicate);
                this.updateMarkers();
                if (this.exploring) this.preloadNext(canvas);
                this.finishUnlocks(canvas);
            } catch (error) {
                if (!current()) return;
                uimanager.showToast(error?.message || '解锁未确认，请重试');
                // Finish reconciliation before applying later taps to the new window.
                const data = await cloudService.getFootprintsCity(canvas.data.scene.id).catch(() => null);
                if (data && current()) {
                    this.commitDecorations(canvas, data);
                    this.updateMarkers();
                    this.finishUnlocks(canvas);
                }
            } finally {
                if (current()) {
                    this.purchases.shift();
                    const marker = this.markers.get(offer.id);
                    if (marker) {
                        marker.node.getComponent(cc.Button).interactable = true;
                        marker.glyph.opacity = 255;
                        marker.affordable = false;
                        this.updateValues();
                    }
                }
            }
        }
    }

    private commitDecorations(canvas: Canvas, result: FootprintsProgress, revealedId?: string): void {
        Object.assign(canvas.data, result);
        if (result.routes) this.routes = result.routes;
        if (this.city.count !== result.unlocked.length) {
            this.showEarnedProgress = true;
            this.ringFrom = this.city.count / Math.max(1, this.city.total);
            this.ringStarted = Date.now();
        }
        this.city.count = result.unlocked.length;
        this.changed = true;
        this.accept(result.profile);
        result.unlocked.forEach(id => {
            const item = canvas.data.scene.unlocks.find(entry => entry.id === id);
            if (item && id !== revealedId && !this.openings.has(id) && !canvas.painted.has(id)) {
                this.scheduleOnce(() => {
                    if (this.canvas === canvas) void this.addElement(canvas, item, this.exploring).catch(() => {});
                }, .04);
            }
        });
    }

    public close(): void {
        this.clearCompletion();
        this.setCompletionShield(false);
        this.clearCity();
        remove(this.node);
        this.onReturn(this.changed);
    }

    public onDestroy(): void {
        this.unscheduleAllCallbacks();
        this.clearCompletion();
        this.setCompletionShield(false);
        this.clearCity();
        this.node.children?.forEach(stopBranch);
    }
}

function stopBranch(node: cc.Node): void {
    cc.Tween.stopAllByTarget(node);
    node.children?.forEach(stopBranch);
}

export function showFootprints(
    viewport: () => ViewportRect, ready: () => Promise<void>,
    onProfile: (profile: CloudProfile) => void, onReturn: (changed: boolean) => void, news: FootprintsNews, targetCityId?: string,
): FootprintsPanel {
    const overlay = child(uimanager.getLayer('pages'), 'footprintsOverlay');
    overlay.setContentSize(cc.winSize.width, cc.winSize.height);
    overlay.addComponent(cc.BlockInputEvents);
    const panel = overlay.addComponent(FootprintsPanel);
    panel.startPanel(viewport, ready, onProfile, onReturn, news, targetCityId);
    return panel;
}
