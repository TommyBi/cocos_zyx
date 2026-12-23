const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const {execFileSync} = require('node:child_process');
let audioSource, assetSource, settingsSource;
const flush = () => new Promise(setImmediate);
test.before(() => {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'zyx-audio-'));
    try {
        execFileSync('npx', ['--yes', '-p', 'typescript@4.9.5', 'tsc', 'assets/script/manager/AudioManager.ts',
            '--outDir', out, '--module', 'commonjs', '--target', 'es2017', '--skipLibCheck'], {stdio: 'pipe'});
    } catch (_) { /* 独立编译不载入Cocos类型，测试生成产物。 */ }
    audioSource = fs.readFileSync(path.join(out, 'AudioManager.js'), 'utf8');
    assetSource = fs.readFileSync(path.join(out, 'AssetLoader.js'), 'utf8');
    settingsSource = fs.readFileSync(path.join(out, 'GameSettings.js'), 'utf8');
});

function harness(browser = false, previewOwner = true, wxApi = null) {
    const pending = [], active = new Map(), callbacks = new Map(), listeners = {}, appListeners = {}, docListeners = {}, stopped = [];
    const settings = {soundEnabled: true, soundVolume: 0.7};
    let nextId = 1, musicId = -1, focused = true, settingsListener = null;
    const timers = new Map(); let timerId = 0;
    const engine = {
        AudioState: {PLAYING: 1, PAUSED: 2, STOPPED: 3},
        getState: id => active.get(id)?.state ?? -1,
        getCurrentTime: id => active.get(id)?.time ?? 0,
        setCurrentTime(id, time) { active.get(id).time = time; },
        stop(id) {stopped.push(id);active.delete(id);},
        playMusic(clip, loop) {
            active.delete(musicId); musicId = nextId++;
            active.set(musicId, {clip, loop, state: 1}); return musicId;
        },
        play(clip, loop, volume) {
            const id = nextId++;
            callbacks.set('lastEffect', { clip, loop, id, volume });
            return id;
        },
        playEffect(clip, loop) { const id=nextId++; callbacks.set("lastEffect", {clip, loop,id});return id; },
        setFinishCallback(id, cb) {callbacks.set(id, cb);},
        setMusicVolume() {}, setEffectsVolume() {}, stopAllEffects() {},
        pause(id) {if (active.has(id)) active.get(id).state = 2;},
        resume(id) {if (active.has(id)) active.get(id).state = 1;},
    };
    const doc = {hidden: false, hasFocus: () => focused,
        addEventListener: (e, cb) => docListeners[e] = cb, removeEventListener: e => delete docListeners[e]};
    const exports = {};
    vm.runInNewContext(audioSource, {exports,
        setTimeout: (callback, delay) => { timers.set(++timerId, {callback, delay}); return timerId; },
        clearTimeout: id => timers.delete(id),
        cc: {audioEngine: engine, sys: {isBrowser: browser}, warn() {},
            game: {EVENT_HIDE: 'hide', EVENT_SHOW: 'show', on: (e, cb) => appListeners[e] = cb, off: e => delete appListeners[e]}},
        window: {__zyxPreviewAudioGranted: previewOwner,
            addEventListener: (e, cb) => listeners[e] = cb, removeEventListener: e => delete listeners[e]},
        document: doc,
        require: name => name.endsWith('PlatformAdapter') ? {getWxApi: () => wxApi} : name.endsWith('GameSettings') ? {gameSettings: {...settings,
            get soundEnabled() {return settings.soundEnabled;}, get soundVolume() {return settings.soundVolume;},
            onAudioChange: cb => {settingsListener = cb; return () => settingsListener = null;}}} : {
            getNightClip: name => name === 'sweep7' ? undefined : { name },
            ASSET_PATHS: {home: {footprintsUnlockSound: 'sound/footprints_unlock_v1'}, game: {}, effects: {lightningSound: 'sound/sound_sd', bombSound: 'sound/sound_bomb', gameOverSound: 'sound/sound_gameover',overtakeSound:'sound/sound_huanhu',emergencyLightningSound:'sound/sound_shandian',comboWowSound:'sound/combo_wow_v4',comboGoodSound:'sound/combo_good_v4',comboGreatSound:'sound/combo_great_v4',comboPerfectSound:'sound/combo_perfect_v4'}}, getAudioClip: (bundle, path) => ({bundle, path,duration:2.873469}), loadMusicClip: name => new Promise((resolve, reject) => pending.push({name, resolve, reject})),
        },
    });
    return {audio: new exports.default(), pending, active, callbacks, listeners, appListeners, docListeners, doc,
        focus: value => focused = value, settings, changed: () => settingsListener?.(), timers,stopped,
        advance: delay => { for (const [id, timer] of [...timers]) if (timer.delay <= delay) { timers.delete(id); timer.callback(); } }};
}

test('广告关闭晚于onShow，系统仍报PLAYING时重建失效BGM；音效不受损且不重复下载', async () => {
    const h = harness(); h.audio.enterScene('game'); h.pending[0].resolve('game'); await flush();
    const originalId = [...h.active.keys()][0];
    h.appListeners['zyx:reward-video'](true); h.appListeners.hide(); h.appListeners.show();
    assert.equal(h.active.get(originalId).state, 2, '广告未关闭不能恢复音乐');
    h.appListeners['zyx:reward-video'](false);
    h.active.get(originalId).state = 1; // 模拟微信原生轨已失声但引擎状态仍为PLAYING。
    h.advance(150);
    assert.equal(h.active.has(originalId), false); assert.equal(h.active.size, 1);
    assert.equal([...h.active.values()][0].state, 1); assert.equal(h.pending.length, 1);
    const recoveredId = [...h.active.keys()][0]; h.advance(1200); assert.equal(h.active.has(recoveredId), true);
    h.audio.playSound('lightning'); assert.equal(h.callbacks.get('lastEffect').clip.path, 'sound/sound_sd');
});

test('音频中断结束及广告延迟恢复不越过暂停/静音/后台/结算；注销微信监听', async () => {
    const wxListeners = {}, wx = {onAudioInterruptionBegin: cb => wxListeners.begin = cb, onAudioInterruptionEnd: cb => wxListeners.end = cb,
        offAudioInterruptionBegin: () => delete wxListeners.begin, offAudioInterruptionEnd: () => delete wxListeners.end};
    const h = harness(false, true, wx); h.audio.enterScene('game'); h.pending[0].resolve('game'); await flush();
    wxListeners.begin(); assert.equal([...h.active.values()][0].state, 2);
    h.audio.playSound('lightning'); assert.equal(h.callbacks.has('lastEffect'), false);
    h.audio.setGamePaused(true); wxListeners.end(); h.advance(1200); assert.equal([...h.active.values()][0].state, 2);
    h.audio.setGamePaused(false); assert.equal([...h.active.values()][0].state, 1);
    h.appListeners['zyx:reward-video'](true); h.appListeners['zyx:reward-video'](false);
    h.settings.soundEnabled = false; h.changed(); h.advance(1200); assert.equal([...h.active.values()][0].state, 2);
    h.audio.enterScene('silent'); h.appListeners.show(); h.advance(1200); assert.equal(h.active.size, 0);
    h.audio.dispose(); assert.equal(h.timers.size, 0); assert.deepEqual(wxListeners, {});
});

test('死亡结束停BGM后播放用户结束声，回前台不复活BGM且静音/后台不发声', async () => {
    const h = harness(); h.audio.enterScene('game'); h.pending[0].resolve('game'); await flush();
    h.audio.setGamePaused(true); h.audio.playGameOver(); assert.equal(h.active.size, 0);
    assert.equal(h.callbacks.get('lastEffect').clip.path, 'sound/sound_gameover');
    assert.equal(h.callbacks.get('lastEffect').loop, false);
    h.appListeners.show(); h.advance(1200); assert.equal(h.active.size, 0);
    h.callbacks.delete('lastEffect'); h.settings.soundEnabled = false; h.audio.playGameOver(); assert.equal(h.callbacks.has('lastEffect'), false);
    h.settings.soundEnabled = true; h.appListeners.hide(); h.audio.playGameOver(); assert.equal(h.callbacks.has('lastEffect'), false);
});

test('连击女声与Wow/Good/Great/Perfect四级同序，快速升级不叠人声且暂停静音不播放', async () => {
    const h=harness();h.audio.enterScene('game');h.pending[0].resolve('game');await flush();
    h.audio.playCombo(1);assert.equal(h.callbacks.has('lastEffect'),false);
    let previous=-1;
    for(const [combo,key] of [[2,'wow'],[3,'good'],[4,'great'],[5,'perfect'],[20,'perfect']]) {
        h.audio.playCombo(combo);const clip=h.callbacks.get('lastEffect');
        assert.equal(clip.clip.path,`sound/combo_${key}_v4`);assert.equal(clip.loop,false);
        if(previous>=0)assert.ok(h.stopped.includes(previous));previous=clip.id;
    }
    h.callbacks.delete('lastEffect');h.audio.setGamePaused(true);h.audio.playCombo(5);assert.equal(h.callbacks.has('lastEffect'),false);
    h.audio.setGamePaused(false);h.settings.soundEnabled=false;h.changed();h.audio.playCombo(5);assert.equal(h.callbacks.has('lastEffect'),false);
});

test('超越与急救使用各自原声，连续超越不叠欢呼，静音仍返回彩带时长', async () => {
    const h=harness();h.audio.enterScene('game');h.pending[0].resolve('game');await flush();
    assert.equal(h.audio.playOvertake(),2.873469);
    const first=h.callbacks.get('lastEffect');assert.equal(first.clip.path,'sound/sound_huanhu');
    h.audio.playOvertake();assert.ok(h.stopped.includes(first.id));
    h.audio.playSound('emergencyLightning');assert.equal(h.callbacks.get('lastEffect').clip.path,'sound/sound_shandian');
    h.callbacks.delete('lastEffect');h.settings.soundEnabled=false;h.changed();
    assert.equal(h.audio.playOvertake(),2.873469);assert.equal(h.callbacks.has('lastEffect'),false);
});

test('切换页面立即停旧轨，过期异步加载不能复活；同一页面只保留一个原生循环', async () => {
    const {audio, pending, active, callbacks} = harness();
    audio.enterScene('home'); pending[0].resolve('home'); await flush(); assert.equal(active.size, 1);
    audio.enterScene('game'); assert.equal(active.size, 0);
    audio.enterScene('home'); pending[1].resolve('stale-game'); await flush(); assert.equal(active.size, 0);
    pending[2].resolve('current-home'); await flush();
    assert.equal(active.size, 1); assert.equal([...active.values()][0].clip, 'current-home');
    audio.enterScene('home'); audio.enterScene('home'); assert.equal(pending.length, 3);
    assert.ok([...callbacks.values()].every(cb => cb === null));
    audio.enterScene('silent'); assert.equal(active.size, 0); assert.equal(audio.currentMusic, null);
});

test('音乐加载期间暂停，回执只缓存；点击继续才首次播放，不重复下载', async () => {
    const {audio, pending, active} = harness();
    audio.enterScene('game'); audio.setGamePaused(true); pending[0].resolve('game'); await flush();
    assert.equal(active.size, 0);
    audio.setGamePaused(false); assert.equal(active.size, 1); assert.equal(pending.length, 1);
});

test('暂停、静音和后台状态共同限制恢复；聚焦或微信onShow不能越过暂停和结算', async () => {
    const {audio, pending, active, listeners, appListeners, settings, changed, focus} = harness(true);
    audio.enterScene('game'); pending[0].resolve('game'); await flush(); const id = [...active.keys()][0];
    audio.setGamePaused(true); assert.equal(active.get(id).state, 2);
    focus(false); listeners.blur(); focus(true); listeners.focus(); assert.equal(active.get(id).state, 2);
    appListeners.hide(); appListeners.show(); assert.equal(active.get(id).state, 2);
    settings.soundEnabled = false; changed(); audio.setGamePaused(false); assert.equal(active.get(id).state, 2);
    settings.soundEnabled = true; changed(); assert.equal(active.get(id).state, 1);
    settings.soundVolume = 0; changed(); assert.equal(active.get(id).state, 2);
    appListeners.hide(); settings.soundVolume = 0.7; changed(); assert.equal(active.get(id).state, 2);
    appListeners.show(); assert.equal(active.get(id).state, 1);
    audio.enterScene('silent'); listeners.focus(); appListeners.show(); assert.equal(active.size, 0);
});

test('销毁取消待加载音乐并移除监听，新组件可重新初始化且没有重复回调', async () => {
    const {audio, pending, active, listeners, appListeners, docListeners} = harness(true);
    audio.enterScene('game'); audio.dispose(); pending[0].resolve('stale'); await flush();
    assert.equal(active.size, 0); assert.equal(Object.keys(listeners).length, 0);
    assert.equal(Object.keys(appListeners).length, 0); assert.equal(Object.keys(docListeners).length, 0);
    audio.enterScene('home'); pending[1].resolve('home'); await flush();
    assert.equal(active.size, 1); assert.equal(Object.keys(listeners).length, 3);
});

test('气球演示的静音不会加载或播放BGM，用户主动试听后才开始', async () => {
    const {audio, pending, active} = harness(); audio.initialize(); audio.setPreviewMuted(true); audio.enterScene('game');
    assert.equal(pending.length, 0); assert.equal(active.size, 0);
    audio.setPreviewMuted(false); assert.equal(pending.length, 1); pending[0].resolve('game'); await flush();
    assert.equal(active.size, 1); audio.setPreviewMuted(true); assert.equal([...active.values()][0].state, 2);
});

test('预览未取得播放权不得加载；失去播放权后焦点、前台和迟到加载都不能恢复音乐', async () => {
    const {audio, pending, active, listeners, appListeners} = harness(true, false);
    audio.enterScene('home'); assert.equal(pending.length, 0);
    audio.setPreviewAudioOwner(true); assert.equal(pending.length, 1);
    audio.setPreviewAudioOwner(false);
    pending[0].resolve('home'); await flush(); assert.equal(active.size, 0);
    listeners.focus(); appListeners.show(); assert.equal(active.size, 0);
    audio.setPreviewAudioOwner(true); assert.equal(active.size, 1);
    audio.setPreviewAudioOwner(false); assert.equal([...active.values()][0].state, 2);
    listeners.focus(); appListeners.show(); assert.equal([...active.values()][0].state, 2);
    audio.setPreviewAudioOwner(true); assert.equal([...active.values()][0].state, 1);
    assert.equal(pending.length, 1);
});

test('背景音乐必须等native音频就绪后才能交给播放器，元数据就绪不能提前播放', async () => {
    class AudioClip {} class SpriteFrame {}
    const clip = new AudioClip(); clip.loaded = false;
    let finishNative, ready = false;
    const exports = {};
    vm.runInNewContext(assetSource, {exports, Promise, cc: {AudioClip, SpriteFrame,
        assetManager: {getBundle: () => ({get: () => clip}), postLoadNative(asset, done) {
            assert.equal(asset, clip); finishNative = done;
        }}}});
    const loading = exports.loadMusicClip('game').then(result => {ready = true; return result;});
    await flush(); assert.equal(ready, false); assert.equal(typeof finishNative, 'function');
    clip.loaded = true; finishNative(null); assert.equal(await loading, clip); assert.equal(ready, true);
});

test('足迹只播放所选曲目，离开时释放音轨，迟到的足迹资源不会覆盖首页音乐', async () => {
    const h = harness();
    const first = 'https://cdn.tcjstory.cn/first.mp3';
    const second = 'https://cdn.tcjstory.cn/second.mp3';
    const remote = () => ({ released: 0, decRef() { this.released++; } });
    const late = remote(), played = remote();
    h.audio.enterScene('footprints', first);
    h.audio.enterScene('home');
    h.pending[1].resolve('main');
    h.pending[0].resolve(late);
    await flush();
    assert.equal(late.released, 1);
    assert.equal([...h.active.values()][0].clip, 'main');
    h.audio.enterScene('footprints', second);
    assert.equal(h.pending[2].name, second);
    h.pending[2].resolve(played);
    await flush();
    assert.equal(h.active.size, 1);
    assert.equal([...h.active.values()][0].clip, played);
    assert.equal([...h.active.values()][0].loop, true);
    h.settings.soundEnabled = false;
    h.changed();
    assert.equal([...h.active.values()][0].state, 2);
    h.audio.enterScene('silent');
    assert.equal(h.active.size, 0);
    assert.equal(played.released, 1);
});

test('用户闪电声使用预载分包音频，静音/暂停/切后台不发声', async () => {
    const {audio,pending,callbacks,appListeners,settings,changed}=harness(false);
    audio.enterScene('game');pending[0].resolve('game');await flush();audio.playSound('lightning');
    assert.equal(callbacks.get('lastEffect').clip.bundle,'effects');assert.equal(callbacks.get('lastEffect').clip.path,'sound/sound_sd');assert.equal(callbacks.get('lastEffect').loop,false);
    callbacks.delete('lastEffect');audio.setGamePaused(true);audio.playSound('lightning');assert.equal(callbacks.has('lastEffect'),false);
    audio.setGamePaused(false);settings.soundEnabled=false;changed();audio.playSound('lightning');assert.equal(callbacks.has('lastEffect'),false);
    settings.soundEnabled=true;changed();appListeners.hide();audio.playSound('lightning');assert.equal(callbacks.has('lastEffect'),false);
});

test('足迹开锁声使用首页分包，仅足迹前台且开启声音时播放', () => {
    const { audio, callbacks, settings, appListeners } = harness();
    audio.enterScene('home');
    audio.playSound('footprintsUnlock');
    assert.equal(callbacks.has('lastEffect'), false);

    audio.enterScene('footprints');
    audio.playSound('footprintsUnlock');
    const effect = callbacks.get('lastEffect');
    assert.equal(effect.clip.bundle, 'home');
    assert.equal(effect.clip.path, 'sound/footprints_unlock_v1');
    assert.equal(effect.loop, false);

    callbacks.delete('lastEffect');
    audio.setPreviewMuted(true);
    audio.playSound('footprintsUnlock');
    assert.equal(callbacks.has('lastEffect'), false);
    audio.setPreviewMuted(false);
    settings.soundEnabled = false;
    audio.playSound('footprintsUnlock');
    assert.equal(callbacks.has('lastEffect'), false);
    settings.soundEnabled = true;
    appListeners.hide();
    audio.playSound('footprintsUnlock');
    assert.equal(callbacks.has('lastEffect'), false);
});

test('声音默认 50%，已有音量和静音偏好继续生效', () => {
    for (const [stored, expected] of [[null, .5], [{}, .5], [{soundVolume: .7}, .7], [{soundVolume: 0}, 0]]) {
        const exports = {};
        vm.runInNewContext(settingsSource, {
            exports,
            cc: {sys: {localStorage: {getItem: () => stored && JSON.stringify(stored)}}},
            require: () => ({}),
        });
        assert.equal(exports.gameSettings.soundVolume, expected);
    }
});

test('收纳铺只使用活动配乐，迟到的曲目和未就绪的音效不会打断首页', async () => {
    const h = harness();
    h.audio.enterScene('moodShop');
    assert.equal(h.pending[0].name, 'moodShop');
    h.audio.playNightSound('sweep7');
    assert.equal(h.callbacks.has('lastEffect'), false);
    h.audio.enterScene('home');
    h.pending[0].resolve({}); h.pending[1].resolve('main'); await flush();
    h.audio.playNightSound('win');
    assert.equal(h.callbacks.has('lastEffect'), false);
    assert.equal(h.active.size, 1);
    assert.equal([...h.active.values()][0].clip, 'main');
});

test('收纳铺按场景播放，暂停、广告、静音和后台均抑制动作声及结算，复活从原位置继续', async () => {
    const h = harness();
    const music = () => [...h.active.values()][0];
    h.audio.enterScene('moodShop');
    h.pending[0].resolve({}); await flush();
    assert.equal(music().loop, true);
    h.audio.playSound('move');
    assert.equal(h.callbacks.has('lastEffect'), false);
    h.audio.playNightSound('pick');
    assert.equal(h.callbacks.get('lastEffect').clip.name, 'pick');
    const muted = () => {
        h.callbacks.delete('lastEffect');
        h.audio.playNightSound('drop2');
        assert.equal(h.callbacks.has('lastEffect'), false);
        assert.equal(music().state, 2);
    };
    h.audio.setGamePaused(true); muted(); h.audio.setGamePaused(false);
    h.appListeners['zyx:reward-video'](true); muted(); h.appListeners['zyx:reward-video'](false);
    h.settings.soundEnabled = false; h.changed(); muted();
    h.settings.soundEnabled = true; h.changed();
    h.appListeners.hide(); muted(); h.appListeners.show();
    assert.equal(music().state, 1);
    const clip = music();
    h.audio.playNightSound('loss');
    assert.equal(h.callbacks.get('lastEffect').clip.name, 'loss');
    assert.equal(h.callbacks.get('lastEffect').volume, .75 * h.settings.soundVolume);
    muted();
    h.audio.setGamePaused(false);
    assert.equal(music(), clip);
    assert.equal(music().state, 1);
    h.audio.playNightSound('win');
    assert.equal(h.callbacks.get('lastEffect').clip.name, 'win');
    assert.equal(h.callbacks.get('lastEffect').volume, .75 * h.settings.soundVolume);
    h.advance(1200);
    assert.equal(music().state, 2);
    h.audio.enterScene('silent');
    assert.equal(h.active.size, 0);
});

test('活动预载命中主玩法胜负原件，M8 从音乐包加载，点击只有一个样本', async () => {
    class AudioClip {}
    const exports = {}, paths = [];
    vm.runInNewContext(assetSource, {exports, Promise, cc: {AudioClip, SpriteFrame: class {},
        assetManager: { getBundle: bundle => ({get: path => {
            paths.push(bundle + '/' + path);
            return {bundle, path, loaded: true};
        }}) }}});
    exports.prepareNightSounds();
    const track = await exports.loadMusicClip('moodShop');
    await flush();
    assert.equal(track.path, 'music_mood_shop');
    assert.equal(track.bundle, 'music');
    assert.equal(exports.getNightClip('win').path, 'sound/sound_huanhu');
    assert.equal(exports.getNightClip('loss').path, 'sound/sound_gameover');
    assert.equal(exports.getNightClip('win').bundle, 'effects');
    assert.equal(exports.getNightClip('loss').bundle, 'effects');
    assert.deepEqual(paths.filter(k => k.includes('pick')), ['home/sound/mood_pick']);
    for (const n of [5, 6, 7]) assert.equal(exports.getNightClip('sweep' + n).path, 'sound/mood_sweep' + n);
});

test('收纳铺广告关闭后网页续播，微信重建音轨时保留原位置', async () => {
    for (const browser of [true, false]) {
        const h = harness(browser);
        h.audio.enterScene('moodShop');
        h.pending[0].resolve({duration: 62.61}); await flush();
        const old = [...h.active.values()][0];
        old.time = 28.83;
        h.appListeners['zyx:reward-video'](true);
        h.appListeners['zyx:reward-video'](false);
        h.advance(1200);
        const current = [...h.active.values()][0];
        assert.equal(h.active.size, 1);
        assert.equal(current === old, browser);
        assert.equal(current.time, 28.83);
        assert.equal(current.state, 1);
    }
});
