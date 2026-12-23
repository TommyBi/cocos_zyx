import { gameSettings } from './GameSettings';
import { ASSET_PATHS, BundleName, getAudioClip, getNightClip, loadMusicClip, MusicName, NightSound, RemoteMusic } from './AssetLoader';
import { getWxApi } from './PlatformAdapter';

export type SoundName = 'break' | 'move' | 'hammer' | 'magicWand' | 'bomb' | 'lightning' | 'overtake' | 'emergencyLightning' | 'comboWow' | 'comboGood' | 'comboGreat' | 'comboPerfect' | 'footprintsUnlock';

type AudioResource = { bundle: BundleName; path: string };

const SOUND_RESOURCES: { [key in SoundName]: AudioResource } = {
    footprintsUnlock: { bundle: 'home', path: ASSET_PATHS.home.footprintsUnlockSound },
    overtake: { bundle: 'effects', path: ASSET_PATHS.effects.overtakeSound },
    emergencyLightning: { bundle: 'effects', path: ASSET_PATHS.effects.emergencyLightningSound },
    comboWow: { bundle: 'effects', path: ASSET_PATHS.effects.comboWowSound },
    comboGood: { bundle: 'effects', path: ASSET_PATHS.effects.comboGoodSound },
    comboGreat: { bundle: 'effects', path: ASSET_PATHS.effects.comboGreatSound },
    comboPerfect: { bundle: 'effects', path: ASSET_PATHS.effects.comboPerfectSound },
    lightning: { bundle: 'effects', path: ASSET_PATHS.effects.lightningSound },
    break: { bundle: 'game', path: ASSET_PATHS.game.breakSound },
    move: { bundle: 'game', path: ASSET_PATHS.game.moveSound },
    bomb: { bundle: 'effects', path: ASSET_PATHS.effects.bombSound },
    hammer: { bundle: 'game', path: ASSET_PATHS.game.hammerSound },
    magicWand: { bundle: 'game', path: ASSET_PATHS.game.magicWandSound },
};

export type MusicScene = 'silent' | 'home' | 'game' | 'footprints' | 'moodShop';

/** 音乐与音效的唯一控制者。页面声明场景，暂停/前后台/声音偏好共同决定是否播放。 */
export default class AudioManager {
    private static _instance: AudioManager;
    public static get instance(): AudioManager {
        if (!this._instance) this._instance = new AudioManager();
        return this._instance;
    }

    private initialized = false;
    private scene: MusicScene = 'silent';
    private gamePaused = false;
    private appVisible = true;
    private webFocused = true;
    private previewMuted = false;
    private previewAudioOwner = true;
    private currentMusic: MusicName = null;
    private musicLoadName: MusicName = null;
    private musicRequestId = 0;
    private musicAudioId = -1;
    private musicClip: cc.AudioClip = null;
    private appliedVolume = -1;
    private unsubscribeSettings: () => void = null;
    private audioInterrupted = false;
    private rewardVideoActive = false;
    private recoveryTimers: any[] = [];
    private wxAudioApi: any = null;
    private nativeRestartPending = false;
    private comboAudioId = -1;
    private overtakeAudioId = -1;

    private readonly onAudioInterruptionBegin = (): void => {
        this.audioInterrupted = true;
        this.clearRecoveryTimers();
        this.syncMusic();
        cc.audioEngine.stopAllEffects();
    };
    private readonly onAudioInterruptionEnd = (): void => {
        this.audioInterrupted = false;
        this.recoverMusic();
    };
    private readonly onRewardVideoState = (active: boolean): void => {
        this.rewardVideoActive = active;
        if (active) { this.clearRecoveryTimers(); this.syncMusic(); cc.audioEngine.stopAllEffects(); }
        else this.recoverMusic();
    };

    private readonly onHide = (): void => {
        this.appVisible = false;
        this.clearRecoveryTimers();
        this.syncMusic();
        cc.audioEngine.stopAllEffects();
    };
    private readonly onShow = (): void => { this.appVisible = true; this.recoverMusic(); };
    private readonly onBlur = (): void => {
        this.webFocused = false;
        this.syncMusic();
        cc.audioEngine.stopAllEffects();
    };
    private readonly onFocus = (): void => { this.webFocused = true; this.recoverMusic(); };
    private readonly onVisibility = (): void => {
        this.webFocused = document.hasFocus();
        this.syncMusic();
    };
    private readonly onPageHide = (): void => this.dispose();

    public initialize(): void {
        if (this.initialized) return;
        this.initialized = true;
        this.appVisible = true;
        this.previewAudioOwner = typeof window === 'undefined'
            || (window as any).__zyxPreviewAudioGranted !== false;
        this.unsubscribeSettings = gameSettings.onAudioChange(() => this.applySettings());
        cc.game.on(cc.game.EVENT_HIDE, this.onHide);
        cc.game.on(cc.game.EVENT_SHOW, this.onShow);
        cc.game.on('zyx:reward-video', this.onRewardVideoState);
        this.wxAudioApi = getWxApi();
        if (this.wxAudioApi) {
            if (this.wxAudioApi.onAudioInterruptionBegin) this.wxAudioApi.onAudioInterruptionBegin(this.onAudioInterruptionBegin);
            if (this.wxAudioApi.onAudioInterruptionEnd) this.wxAudioApi.onAudioInterruptionEnd(this.onAudioInterruptionEnd);
        }
        if (cc.sys.isBrowser && typeof window !== 'undefined') {
            this.webFocused = document.hasFocus();
            window.addEventListener('blur', this.onBlur);
            window.addEventListener('focus', this.onFocus);
            window.addEventListener('pagehide', this.onPageHide);
            document.addEventListener('visibilitychange', this.onVisibility);
        }
        this.applySettings();
    }

    /** 加载和结算使用 silent，足迹由入口传入这一趟选中的曲目。 */
    public enterScene(scene: MusicScene, track?: RemoteMusic): void {
        this.initialize();
        if (scene !== this.scene || scene === 'silent') this.clearRecoveryTimers();
        this.scene = scene;
        this.gamePaused = false;
        if (scene !== 'game') cc.audioEngine.stopAllEffects();
        const name: MusicName = scene === 'home' ? 'main' : scene === 'game' ? 'game'
            : scene === 'moodShop' ? 'moodShop' : scene === 'footprints' ? track || null : null;
        if (name !== this.currentMusic) {
            this.nativeRestartPending = false;
            this.musicRequestId++;
            this.musicLoadName = null;
            this.clearMusicClip();
            this.currentMusic = name;
        }
        this.syncMusic();
    }

    public setGamePaused(paused: boolean): void {
        this.gamePaused = paused;
        if (paused) cc.audioEngine.stopAllEffects();
        this.syncMusic();
    }

    /** 演示页静音独立于用户偏好，不能把试玩账号的声音开关永久关闭。 */
    public setPreviewMuted(muted: boolean): void {
        this.previewMuted = muted;
        this.syncMusic();
    }

    /** 本地嵌入式预览的播放权独立于focus/visibility；同一时刻只允许一个预览发声。 */
    public setPreviewAudioOwner(owner: boolean): void {
        this.previewAudioOwner = owner;
        this.syncMusic();
        if (!owner) cc.audioEngine.stopAllEffects();
    }

    private foreground(): boolean {
        return this.appVisible && this.previewAudioOwner && (!cc.sys.isBrowser || (this.webFocused
            && typeof document !== 'undefined' && !document.hidden));
    }

    private canPlayMusic(): boolean {
        return !!this.currentMusic && this.foreground() && !this.previewMuted && !this.audioInterrupted && !this.rewardVideoActive
            && !((this.scene === 'game' || this.scene === 'moodShop') && this.gamePaused)
            && gameSettings.soundEnabled && gameSettings.soundVolume > 0;
    }

    private syncMusic(): void {
        if (!this.initialized) return;
        if (!this.currentMusic) { this.stopCurrentMusic(); return; }
        if (!this.canPlayMusic()) {
            if (this.musicAudioId >= 0 && cc.audioEngine.getState(this.musicAudioId) === cc.audioEngine.AudioState.PLAYING) {
                cc.audioEngine.pause(this.musicAudioId);
            }
            return;
        }
        let resumeAt = 0;
        if (this.nativeRestartPending) {
            this.nativeRestartPending = false;
            // 活动里每个道具都会打断音乐。微信保留原生重建兜底，同时带回中断前的播放位置。
            if (this.scene === 'moodShop' && this.musicAudioId >= 0) {
                resumeAt = cc.audioEngine.getCurrentTime(this.musicAudioId);
            }
            this.stopCurrentMusic();
        }
        if (this.musicAudioId >= 0) {
            const state = cc.audioEngine.getState(this.musicAudioId);
            if (state === cc.audioEngine.AudioState.PAUSED) cc.audioEngine.resume(this.musicAudioId);
            if (state === cc.audioEngine.AudioState.PLAYING || state === cc.audioEngine.AudioState.PAUSED) return;
            this.stopCurrentMusic();
        }
        if (this.musicClip) {
            this.musicAudioId = cc.audioEngine.playMusic(this.musicClip, true);
            if (this.musicAudioId >= 0 && resumeAt > 0 && resumeAt < this.musicClip.duration) {
                cc.audioEngine.setCurrentTime(this.musicAudioId, resumeAt);
            }
            return;
        }
        if (this.musicLoadName) return;
        const name = this.currentMusic;
        const requestId = ++this.musicRequestId;
        this.musicLoadName = name;
        loadMusicClip(name).then(clip => {
            if (!this.initialized || requestId !== this.musicRequestId || this.currentMusic !== name) {
                if (name.startsWith('http')) clip.decRef();
                return;
            }
            this.musicLoadName = null;
            this.musicClip = clip;
            // 加载期间可能已经暂停、静音或切到后台，统一重新判断，不能直接play。
            this.syncMusic();
        }).catch((error: Error) => {
            if (requestId !== this.musicRequestId) return;
            this.musicLoadName = null;
            cc.warn('背景音乐加载失败', name, error);
        });
    }

    private stopCurrentMusic(): void {
        const id = this.musicAudioId;
        this.musicAudioId = -1;
        if (id < 0) return;
        cc.audioEngine.setFinishCallback(id, null);
        cc.audioEngine.stop(id);
    }

    private clearMusicClip(): void {
        this.stopCurrentMusic();
        if (this.currentMusic?.startsWith('http')) this.musicClip?.decRef();
        this.musicClip = null;
    }

    /** 广告关闭可能晚于onShow；先按当前状态恢复，再重建一次可能已失效的原生音轨。 */
    private recoverMusic(): void {
        this.clearRecoveryTimers();
        this.syncMusic();
        for (const delay of [150, 500, 1200]) {
            this.recoveryTimers.push(setTimeout(() => {
                if (!this.initialized) return;
                if (delay === 150 && !(this.scene === 'moodShop' && cc.sys.isBrowser)) this.nativeRestartPending = true;
                this.syncMusic();
            }, delay));
        }
    }

    private clearRecoveryTimers(): void {
        this.recoveryTimers.forEach(timer => clearTimeout(timer));
        this.recoveryTimers = [];
    }

    /** 结算前先停BGM；结束声仍遵循静音、音量和前后台限制。 */
    public playGameOver(): void {
        this.enterScene('silent');
        if (!this.foreground() || this.audioInterrupted || this.rewardVideoActive
            || !gameSettings.soundEnabled || gameSettings.soundVolume <= 0) return;
        cc.audioEngine.playEffect(getAudioClip('effects', ASSET_PATHS.effects.gameOverSound), false);
    }

    public playNightSound(name: NightSound): void {
        if (this.scene !== 'moodShop' || this.gamePaused) return;
        const result = name === 'win' || name === 'loss';
        if (result) {
            // 暂停音乐但保留最后一滴入篮的尾音。复活后从暂停点继续。
            this.gamePaused = true;
            this.syncMusic();
        }
        if (!this.foreground() || this.previewMuted || this.audioInterrupted || this.rewardVideoActive
            || !gameSettings.soundEnabled || gameSettings.soundVolume <= 0) return;
        const clip = getNightClip(name);
        if (!clip) return;
        // 动作文件已按选定比例混音。结算共用主玩法文件，仅调整本次播放的音量。
        if (result) cc.audioEngine.play(clip, false, gameSettings.soundVolume * .75);
        else cc.audioEngine.playEffect(clip, false);
    }

    public playSound(name: SoundName): void {
        const sceneAllowsEffect = name === 'footprintsUnlock'
            ? this.scene === 'footprints' && !this.previewMuted
            : this.scene === 'game' && !this.gamePaused;
        if (!sceneAllowsEffect || this.audioInterrupted || this.rewardVideoActive || !this.foreground()
            || !gameSettings.soundEnabled || gameSettings.soundVolume <= 0) return;
        const combo = name.indexOf('combo') === 0;
        if (combo && this.comboAudioId >= 0) cc.audioEngine.stop(this.comboAudioId);
        if (name === 'overtake' && this.overtakeAudioId >= 0) cc.audioEngine.stop(this.overtakeAudioId);
        const id = cc.audioEngine.playEffect(this.getClip(SOUND_RESOURCES[name]), false);
        if (combo) this.comboAudioId = id;
        if (name === 'overtake') this.overtakeAudioId = id;
    }

    /** 彩带与原始欢呼音频共用时长；静音时仍保留完整视觉庆祝。 */
    public playOvertake(): number {
        this.playSound('overtake');
        return this.getClip(SOUND_RESOURCES.overtake).duration;
    }

    public playCombo(combo: number): void {
        if (combo < 2) return;
        const names: SoundName[] = ['comboWow', 'comboGood', 'comboGreat', 'comboPerfect'];
        this.playSound(names[Math.min(3, combo - 2)]);
    }

    /** 设置只发变更通知，音量写入、静音暂停和重新启用都在这里处理。 */
    public applySettings(): void {
        const enabled = gameSettings.soundEnabled && gameSettings.soundVolume > 0;
        const volume = enabled ? gameSettings.soundVolume : 0;
        if (volume !== this.appliedVolume) {
            this.appliedVolume = volume;
            cc.audioEngine.setMusicVolume(volume);
            cc.audioEngine.setEffectsVolume(volume);
        }
        if (!enabled) cc.audioEngine.stopAllEffects();
        this.syncMusic();
    }

    /** 主组件销毁或网页离开时，取消所有旧加载并停止音乐，移除全部监听。 */
    public dispose(): void {
        this.clearRecoveryTimers();
        this.scene = 'silent';
        this.clearMusicClip();
        this.currentMusic = this.musicLoadName = null;
        this.musicRequestId++;
        this.gamePaused = this.previewMuted = false;
        cc.audioEngine.stopAllEffects();
        if (!this.initialized) return;
        this.initialized = false;
        cc.game.off(cc.game.EVENT_HIDE, this.onHide);
        cc.game.off(cc.game.EVENT_SHOW, this.onShow);
        cc.game.off('zyx:reward-video', this.onRewardVideoState);
        if (this.wxAudioApi) {
            if (this.wxAudioApi.offAudioInterruptionBegin) this.wxAudioApi.offAudioInterruptionBegin(this.onAudioInterruptionBegin);
            if (this.wxAudioApi.offAudioInterruptionEnd) this.wxAudioApi.offAudioInterruptionEnd(this.onAudioInterruptionEnd);
        }
        this.wxAudioApi = null;
        this.audioInterrupted = this.rewardVideoActive = false;
        this.nativeRestartPending = false;
        if (cc.sys.isBrowser && typeof window !== 'undefined') {
            window.removeEventListener('blur', this.onBlur);
            window.removeEventListener('focus', this.onFocus);
            window.removeEventListener('pagehide', this.onPageHide);
            document.removeEventListener('visibilitychange', this.onVisibility);
        }
        if (this.unsubscribeSettings) this.unsubscribeSettings();
        this.unsubscribeSettings = null;
    }

    private getClip(resource: AudioResource): cc.AudioClip {
        return getAudioClip(resource.bundle, resource.path);
    }
}

export const audioManager = AudioManager.instance;
