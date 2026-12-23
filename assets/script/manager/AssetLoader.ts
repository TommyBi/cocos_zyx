/**
 * 唯一资源入口。
 *
 * Bundle 与发布位置对应：
 * - game：主包内的消除玩法贴图、短音效和动画。
 * - home：首页分包。
 * - effects：连消大图与得分图片字分包，首屏交互后后台准备。
 * - music：背景音乐远程 Bundle。微信运行时只从 CDN 下载，不进代码包，也不走 API 源站。
 * Feature 是界面加载单元，不包含背景音乐。
 *
 * 界面只能在 prepareFeature 完成后渲染，并通过 get* 同步取得资源。
 * 背景音乐由 loadMusicClip 单独加载，失败时界面仍然可用。
 */

export type BundleName = 'game' | 'home' | 'effects' | 'music';
export type FeatureName = 'game' | 'home' | 'effects' | 'leaderboard' | 'activities';

type AssetSpec = {
    path: string;
    type: any;
};

export const ASSET_PATHS = {
    game: {
        background: 'images/formal/game_room_bg_v3',
        hammer: 'images/formal/relief_hammer_v2',
        magicWand: 'images/formal/magic_wand_v1',
        travelPortrait: 'images/formal/travel_portrait',
        footprintStar: 'images/formal/footprint_star',
        hudMascot: 'images/formal/bean_hud_mascot_v1',
        hudGlyphs: 'images/formal/hud_glyphs_v1',
        hudFont: 'images/formal/hud_round_v1',
        uiBitmapFont: 'fonts/zyx_happy_round_ui_bitmap_v1',
        breakSound: 'sound/sound_break',
        moveSound: 'sound/sound_move',
        hammerSound: 'sound/sound_tool1',
        magicWandSound: 'sound/sound_tool2',
    },
    effects: {
        rewardSpine: 'spine/get_1',
        bombSound: 'sound/sound_bomb',
        lightningSound: 'sound/sound_sd',
        gameOverSound: 'sound/sound_gameover',
        overtakeSound: 'sound/sound_huanhu',
        emergencyLightningSound: 'sound/sound_shandian',
        comboWowSound: 'sound/combo_wow_v4',
        comboGoodSound: 'sound/combo_good_v4',
        comboGreatSound: 'sound/combo_great_v4',
        comboPerfectSound: 'sound/combo_perfect_v4',
        reviveCard: 'images/formal/revive_card_v2',
        comboWow: 'images/formal/combo_wow_v1',
        comboGood: 'images/formal/combo_good_v1',
        comboGreat: 'images/formal/combo_great_v1',
        comboPerfect: 'images/formal/combo_perfect_v1',
        scoreDigits: 'images/formal/score_digits_green_v1',
    },
    home: {
        activityEntry: 'spine/activity_entry',
        moodPick: 'sound/mood_pick',
        moodDrop1: 'sound/mood_drop1',
        moodDrop2: 'sound/mood_drop2',
        moodDrop3: 'sound/mood_drop3',
        moodSlot: 'sound/mood_slot',
        moodSweep5: 'sound/mood_sweep5',
        moodSweep6: 'sound/mood_sweep6',
        moodSweep7: 'sound/mood_sweep7',
        moodMelt: 'sound/mood_melt',
        moodShopCast: 'spine/mood_shop_cast',
        moodShopBanner: 'images/mood_shop_banner',
        moodShopCounter: 'images/mood_shop_counter',
        moodShopSign: 'images/mood_shop_sign',
        footprintRosette: 'images/footprint_rosette',
        footprintsUnlockSound: 'sound/footprints_unlock_v1',
        background: 'images/home_studio_bg_v3',
        title: 'images/home_title_logo_v1',
        rankEntry: 'images/rank_entry_trophy_v2',
        taskCalendar: 'images/task_calendar',
        taskList: 'images/task_list',
        taskBean: 'images/task_bean',
        taskBasket: 'images/task_basket',
        guideHand: 'images/start_guide_hand_v3',
        startWordmark: 'images/start_wordmark_v2',
        leaderboardGold: 'images/leaderboard/award_gold',
        medalGold: 'images/leaderboard/medal_gold',
        leaderboardSilver: 'images/leaderboard/award_silver',
        medalSilver: 'images/leaderboard/medal_silver',
        leaderboardBronze: 'images/leaderboard/award_bronze',
        medalBronze: 'images/leaderboard/medal_bronze',
        leaderboardTitle: 'images/leaderboard/title_v2',
        leaderboardBodyFont: 'fonts/zyx_happy_round_body_v1',
        leaderboardDisplayFont: 'fonts/zyx_happy_round_display_v1',
    },
    music: {
        main: 'music_main',
        game: 'music_game',
        moodShop: 'music_mood_shop',
    },
};

const bundlePromises: { [name: string]: Promise<cc.AssetManager.Bundle> } = {};
const featurePromises: { [name: string]: Promise<void> } = {};
const readyFeatures: { [name: string]: boolean } = {};
let typographyPromise: Promise<void> = null;
let typographyReady = false;

/** 首屏共享的小字库，不为首次对局下载首页完整昵称字体或贴图。 */
export function prepareTypography(): Promise<void> {
    if (typographyPromise) return typographyPromise;
    typographyPromise = loadSpecs('game', [
        { path: ASSET_PATHS.game.uiBitmapFont, type: cc.BitmapFont },
    ]).then(() => { typographyReady = true; }).catch((error) => {
        typographyPromise = null;
        throw error;
    });
    return typographyPromise;
}

export function isTypographyReady(): boolean {
    return typographyReady;
}

function loadBundle(name: BundleName): Promise<cc.AssetManager.Bundle> {
    const existing = (cc.assetManager as any).getBundle
        ? (cc.assetManager as any).getBundle(name) as cc.AssetManager.Bundle
        : null;
    if (existing) return Promise.resolve(existing);
    if (bundlePromises[name]) return bundlePromises[name];

    bundlePromises[name] = new Promise<cc.AssetManager.Bundle>((resolve, reject) => {
        cc.assetManager.loadBundle(name, (error: Error, bundle: cc.AssetManager.Bundle) => {
            if (error || !bundle) {
                reject(new Error(`[资源] Bundle ${name} 加载失败：${error ? error.message : 'unknown error'}`));
                return;
            }
            resolve(bundle);
        });
    }).catch(error => {
        delete bundlePromises[name];
        throw error;
    });
    return bundlePromises[name];
}

function waitForNativeTexture<T extends cc.Asset>(
    bundleName: BundleName,
    path: string,
    type: any,
    asset: T,
): Promise<T> {
    if (type !== cc.SpriteFrame && type !== cc.BitmapFont) return Promise.resolve(asset);
    const frame: cc.SpriteFrame = type === cc.BitmapFont ? (asset as any).spriteFrame : asset as any as cc.SpriteFrame;
    if (!frame) return Promise.reject(new Error(`[资源] ${bundleName}/${path} 缺少图集`));
    if (frame.textureLoaded()) return Promise.resolve(asset);
    const texture = frame.getTexture();
    if (!texture) return Promise.reject(new Error(`[资源] ${bundleName}/${path} 缺少纹理引用`));

    return new Promise<T>((resolve, reject) => {
        const onLoaded = () => resolve(asset);
        frame.once('load', onLoaded);
        cc.assetManager.postLoadNative(texture, (error: Error) => {
            if (!error) return;
            frame.off('load', onLoaded);
            reject(new Error(`[资源] ${bundleName}/${path} 原生纹理加载失败：${error.message}`));
        });
    });
}

function loadAsset<T extends cc.Asset>(bundleName: BundleName, path: string, type: any): Promise<T> {
    return loadBundle(bundleName)
        .then((bundle) => new Promise<T>((resolve, reject) => {
            const cached = bundle.get(path, type) as T;
            if (cached) {
                resolve(cached);
                return;
            }
            bundle.load(path, type, (error: Error, asset: T) => {
                if (error || !asset) {
                    reject(new Error(`[资源] ${bundleName}/${path} 加载失败：${error ? error.message : 'asset is empty'}`));
                    return;
                }
                resolve(asset);
            });
        }))
        .then((asset) => waitForNativeTexture(bundleName, path, type, asset));
}

function loadSpecs(bundleName: BundleName, specs: AssetSpec[]): Promise<void> {
    return Promise.all(specs.map((spec) => loadAsset(bundleName, spec.path, spec.type)))
        .then(() => undefined);
}

function featureSpecs(feature: FeatureName): AssetSpec[] {
    if (feature === 'activities') return [
        { path: ASSET_PATHS.home.moodShopCast, type: sp.SkeletonData },
        ...[ASSET_PATHS.home.moodShopBanner, ASSET_PATHS.home.moodShopCounter, ASSET_PATHS.home.moodShopSign]
            .map(path => ({ path, type: cc.SpriteFrame })),
    ];
    // 排行榜贴图按打开行为准备，不加入首页首屏解码队列。
    if (feature === 'leaderboard') return [
        ASSET_PATHS.home.leaderboardTitle, ASSET_PATHS.home.leaderboardGold,
        ASSET_PATHS.home.leaderboardSilver, ASSET_PATHS.home.leaderboardBronze,
        ASSET_PATHS.home.medalGold, ASSET_PATHS.home.medalSilver, ASSET_PATHS.home.medalBronze,
    ].map(path => ({ path, type: cc.SpriteFrame }));
    if (feature === 'game') {
        return [
            { path: ASSET_PATHS.game.background, type: cc.SpriteFrame },
            { path: ASSET_PATHS.game.hammer, type: cc.SpriteFrame },
            { path: ASSET_PATHS.game.magicWand, type: cc.SpriteFrame },
            { path: ASSET_PATHS.game.travelPortrait, type: cc.SpriteFrame },
            { path: ASSET_PATHS.game.footprintStar, type: cc.SpriteFrame },
            { path: ASSET_PATHS.game.hudMascot, type: cc.SpriteFrame },
            { path: ASSET_PATHS.game.hudGlyphs, type: cc.SpriteFrame },
            { path: ASSET_PATHS.game.hudFont, type: cc.BitmapFont },
            { path: ASSET_PATHS.game.uiBitmapFont, type: cc.BitmapFont },
            { path: ASSET_PATHS.game.breakSound, type: cc.AudioClip },
            { path: ASSET_PATHS.game.moveSound, type: cc.AudioClip },
            { path: ASSET_PATHS.game.hammerSound, type: cc.AudioClip },
            { path: ASSET_PATHS.game.magicWandSound, type: cc.AudioClip },
        ];
    }
    if (feature === 'effects') return [
            { path: ASSET_PATHS.effects.comboWow, type: cc.SpriteFrame },
            { path: ASSET_PATHS.effects.comboGood, type: cc.SpriteFrame },
            { path: ASSET_PATHS.effects.comboGreat, type: cc.SpriteFrame },
            { path: ASSET_PATHS.effects.comboPerfect, type: cc.SpriteFrame },
            { path: ASSET_PATHS.effects.scoreDigits, type: cc.SpriteFrame },
    ];
    if (feature === 'home') {
        return [
            { path: ASSET_PATHS.home.background, type: cc.SpriteFrame },
            { path: ASSET_PATHS.home.title, type: cc.SpriteFrame },
            { path: ASSET_PATHS.home.rankEntry, type: cc.SpriteFrame },
            { path: ASSET_PATHS.home.taskCalendar, type: cc.SpriteFrame },
            { path: ASSET_PATHS.home.taskList, type: cc.SpriteFrame },
            { path: ASSET_PATHS.home.taskBean, type: cc.SpriteFrame },
            { path: ASSET_PATHS.home.taskBasket, type: cc.SpriteFrame },
            { path: ASSET_PATHS.home.activityEntry, type: sp.SkeletonData },
            { path: ASSET_PATHS.home.guideHand, type: cc.SpriteFrame },
            { path: ASSET_PATHS.home.footprintRosette, type: cc.SpriteFrame },
            { path: ASSET_PATHS.home.startWordmark, type: cc.SpriteFrame },
            { path: ASSET_PATHS.home.footprintsUnlockSound, type: cc.AudioClip },
            { path: ASSET_PATHS.home.leaderboardBodyFont, type: cc.TTFFont },
            { path: ASSET_PATHS.home.leaderboardDisplayFont, type: cc.BitmapFont },
        ];
    }
    throw new Error(`[资源] 未知 Feature：${feature}`);
}

/** 启动反馈与各页面共用主包中的角色，先确保原生纹理可用。 */
export function prepareMoodBeanArt(): Promise<void> {
    return loadSpecs('game', [ASSET_PATHS.game.hudMascot, ASSET_PATHS.game.footprintStar, ASSET_PATHS.game.travelPortrait].map(path => ({ path, type: cc.SpriteFrame })));
}

export function prepareReviveCardArt(): Promise<void> {
    return loadSpecs('effects', [{ path: ASSET_PATHS.effects.reviveCard, type: cc.SpriteFrame }]);
}

export function prepareFeature(feature: FeatureName): Promise<void> {
    if (readyFeatures[feature]) return Promise.resolve();
    if (featurePromises[feature]) return featurePromises[feature];

    // 默认头像和钱包图标属于主包，首页也预载同一角色，不复制一套到分包。
    const shared = feature === 'home' ? prepareMoodBeanArt() : Promise.resolve();
    const bundleName: BundleName = feature === 'leaderboard' || feature === 'activities' ? 'home' : feature;
    featurePromises[feature] = Promise.all([shared, loadSpecs(bundleName, featureSpecs(feature)),
        feature === 'game'
            ? loadSpecs('effects', [{ path: ASSET_PATHS.effects.reviveCard, type: cc.SpriteFrame },
                { path: ASSET_PATHS.effects.rewardSpine, type: sp.SkeletonData },
                { path: ASSET_PATHS.effects.bombSound, type: cc.AudioClip },
                { path: ASSET_PATHS.effects.lightningSound, type: cc.AudioClip },
                { path: ASSET_PATHS.effects.gameOverSound, type: cc.AudioClip },
                { path: ASSET_PATHS.effects.overtakeSound, type: cc.AudioClip },
                { path: ASSET_PATHS.effects.emergencyLightningSound, type: cc.AudioClip },
                { path: ASSET_PATHS.effects.comboWowSound, type: cc.AudioClip },
                { path: ASSET_PATHS.effects.comboGoodSound, type: cc.AudioClip },
                { path: ASSET_PATHS.effects.comboGreatSound, type: cc.AudioClip },
                { path: ASSET_PATHS.effects.comboPerfectSound, type: cc.AudioClip }]) : Promise.resolve()])
        .then(() => {
            readyFeatures[feature] = true;
        })
        .catch((error: Error) => {
            delete featurePromises[feature];
            throw error;
        });
    return featurePromises[feature];
}

export function isFeatureReady(feature: FeatureName): boolean {
    return readyFeatures[feature] === true;
}

function getLoadedAsset<T extends cc.Asset>(bundleName: BundleName, path: string, type: any): T {
    const bundle = (cc.assetManager as any).getBundle
        ? (cc.assetManager as any).getBundle(bundleName) as cc.AssetManager.Bundle
        : null;
    const asset = bundle ? bundle.get(path, type) as T : null;
    if (!asset) throw new Error(`[资源] ${bundleName}/${path} 尚未准备，禁止在渲染阶段异步补图`);
    return asset;
}

export function getSpriteFrame(bundleName: BundleName, path: string): cc.SpriteFrame {
    return getLoadedAsset<cc.SpriteFrame>(bundleName, path, cc.SpriteFrame);
}

export function getBitmapFont(bundleName: BundleName, path: string): cc.BitmapFont {
    return getLoadedAsset<cc.BitmapFont>(bundleName, path, cc.BitmapFont);
}

export function getTTFFont(bundleName: BundleName, path: string): cc.TTFFont {
    return getLoadedAsset<cc.TTFFont>(bundleName, path, cc.TTFFont);
}

export function getSkeletonData(bundleName: BundleName, path: string): sp.SkeletonData {
    return getLoadedAsset<sp.SkeletonData>(bundleName, path, sp.SkeletonData);
}

export function getAudioClip(bundleName: BundleName, path: string): cc.AudioClip {
    return getLoadedAsset<cc.AudioClip>(bundleName, path, cc.AudioClip);
}

// 音效预热与活动画面并行，缺失或仍在解码的音效跳过本次触发，避免迟到的反馈。
const nightSounds = {
    pick: ['home', ASSET_PATHS.home.moodPick],
    drop1: ['home', ASSET_PATHS.home.moodDrop1],
    drop2: ['home', ASSET_PATHS.home.moodDrop2],
    drop3: ['home', ASSET_PATHS.home.moodDrop3],
    slot: ['home', ASSET_PATHS.home.moodSlot],
    sweep5: ['home', ASSET_PATHS.home.moodSweep5],
    sweep6: ['home', ASSET_PATHS.home.moodSweep6],
    sweep7: ['home', ASSET_PATHS.home.moodSweep7],
    melt: ['home', ASSET_PATHS.home.moodMelt],
    win: ['effects', ASSET_PATHS.effects.overtakeSound],
    loss: ['effects', ASSET_PATHS.effects.gameOverSound],
} as const;
export type NightSound = keyof typeof nightSounds;
const nightClips: Partial<Record<NightSound, cc.AudioClip>> = {};

export function prepareNightSounds(): void {
    for (const key of Object.keys(nightSounds) as NightSound[]) {
        if (nightClips[key]) continue;
        const [bundle, path] = nightSounds[key];
        loadAsset<cc.AudioClip>(bundle, path, cc.AudioClip).then(readyAudioClip)
            .then(clip => { nightClips[key] = clip; })
            .catch(error => cc.warn('收纳铺音效未就绪', key, error));
    }
}

export function getNightClip(name: NightSound): cc.AudioClip {
    return nightClips[name];
}

export type RemoteMusic = `https://${string}` | `http://${string}`;
export type MusicName = keyof typeof ASSET_PATHS.music | RemoteMusic;

/** 独立 CDN 配乐由调用者持有引用，停止播放或废弃加载结果后释放。 */
export function loadMusicClip(name: MusicName): Promise<cc.AudioClip> {
    if (name !== 'main' && name !== 'game' && name !== 'moodShop') {
        return new Promise<cc.AudioClip>((resolve, reject) => {
            cc.assetManager.loadRemote(name, { ext: '.mp3' }, (error: Error, clip: cc.AudioClip) => {
                if (error || !clip) reject(error || new Error('远程背景音乐加载失败'));
                else {
                    clip.addRef();
                    resolve(clip);
                }
            });
        });
    }
    return loadAsset<cc.AudioClip>('music', ASSET_PATHS.music[name], cc.AudioClip).then(readyAudioClip);
}

// Clip 元数据可能先于音频解码完成。只允许就绪的音频进入播放队列。
function readyAudioClip(clip: cc.AudioClip): Promise<cc.AudioClip> {
    if (clip.loaded) return Promise.resolve(clip);
    return new Promise<cc.AudioClip>((resolve, reject) => {
        cc.assetManager.postLoadNative(clip, (error: Error) => {
            if (error) reject(error);
            else resolve(clip);
        });
    });
}

export function loadRemoteTexture(url: string): Promise<cc.Texture2D> {
    return new Promise<cc.Texture2D>((resolve, reject) => {
        const ext = /\.jpe?g(?:$|\?)/i.test(url) ? '.jpg' : '.png';
        cc.assetManager.loadRemote(url, { ext }, (error: Error, texture: cc.Texture2D) => {
            if (error || !texture) {
                reject(new Error(`[资源] 远程头像加载失败：${error ? error.message : url}`));
                return;
            }
            resolve(texture);
        });
    });
}
