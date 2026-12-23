const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { minify } = require('terser');
const { CDN_ROOT, assertCdnRoot } = require('./wechat-remote');

assertCdnRoot(CDN_ROOT);

const APP_ID = 'wxdc39c78bfd045896';
const LIB_VERSION = '3.15.2';
const buildRoot = path.resolve(__dirname, '..', 'build', 'wechatgame');
const projectConfigPath = path.join(buildRoot, 'project.config.json');
const gameConfigPath = path.join(buildRoot, 'game.json');
const gameEntryPath = path.join(buildRoot, 'game.js');
const mainEntryPath = path.join(buildRoot, 'main.js');
const settingsPath = path.join(buildRoot, 'src', 'settings.js');

if (!fs.existsSync(projectConfigPath)
    || !fs.existsSync(gameConfigPath)
    || !fs.existsSync(gameEntryPath)
    || !fs.existsSync(mainEntryPath)
    || !fs.existsSync(settingsPath)) {
    throw new Error('微信小游戏构建产物不完整');
}

// 提审与正式发布共用同一产物，只允许客户端在运行时按微信环境选择后端。
// 旧审核标记会把 release 也固定到 Staging，任何情况下都禁止进入上传包。
const gameEntry = fs.readFileSync(gameEntryPath, 'utf8');
if (gameEntry.includes('__ZYX_WECHAT_REVIEW_BUILD__')) {
    throw new Error('微信包携带固定 Staging 的旧审核标记，禁止构建；请清理后重新构建同包环境路由版本');
}
function dirSizeBytes(target) {
    if (!fs.existsSync(target)) return 0;
    return fs.readdirSync(target, { withFileTypes: true }).reduce((total, entry) => {
        const absolute = path.join(target, entry.name);
        return total + (entry.isDirectory() ? dirSizeBytes(absolute) : fs.statSync(absolute).size);
    }, 0);
}

function formatMb(bytes) {
    return `${(bytes / 1024 / 1024).toFixed(2)}MiB`;
}

const projectConfig = JSON.parse(fs.readFileSync(projectConfigPath, 'utf8'));
projectConfig.appid = APP_ID;
projectConfig.compileType = 'game';
projectConfig.libVersion = LIB_VERSION;
projectConfig.projectname = '烦恼排排消';
projectConfig.setting = Object.assign({}, projectConfig.setting, {
    es6: true,
    disableSWC: false,
    minified: true,
    urlCheck: true,
});
const packOptions = projectConfig.packOptions && typeof projectConfig.packOptions === 'object'
    ? projectConfig.packOptions
    : {};
const ignoreRemote = (Array.isArray(packOptions.ignore) ? packOptions.ignore : [])
    .filter((item) => !(item && ((item.type === 'folder' && item.value === 'remote')
        || (item.type === 'file' && item.value === 'code.fortify.config.json'))));
ignoreRemote.push({ type: 'folder', value: 'remote' }, { type: 'file', value: 'code.fortify.config.json' });
projectConfig.packOptions = Object.assign({}, packOptions, {
    ignore: ignoreRemote,
    include: Array.isArray(packOptions.include) ? packOptions.include : [],
});
fs.writeFileSync(projectConfigPath, JSON.stringify(projectConfig));
fs.copyFileSync(path.join(__dirname, '../settings/code.fortify.config.json'), path.join(buildRoot, 'code.fortify.config.json'));

const subpackagesRoot = path.join(buildRoot, 'subpackages');
const subpackageNames = fs.readdirSync(subpackagesRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
const expectedSubpackages = ['effects', 'home'];
if (JSON.stringify(subpackageNames) !== JSON.stringify(expectedSubpackages)) {
    throw new Error(`Cocos 构建分包必须且只能是 ${expectedSubpackages.join(', ')}，实际为 ${subpackageNames.join(', ')}`);
}

const gameConfig = JSON.parse(fs.readFileSync(gameConfigPath, 'utf8'));
gameConfig.deviceOrientation = 'portrait';
// 原生 Canvas 开放域，不携带第二份 Cocos 引擎；每次构建均从源码复制。
gameConfig.openDataContext = 'openDataContext';
const openDataTarget = path.join(buildRoot, gameConfig.openDataContext);
fs.rmSync(openDataTarget, { recursive: true, force: true });
fs.cpSync(path.resolve(__dirname, '..', 'wechat-open-data'), openDataTarget, { recursive: true });
for (const file of ['footprint_star.png', 'travel_portrait.png']) {
    fs.copyFileSync(path.resolve(__dirname, '../assets/bundles/game/images/formal', file), path.join(openDataTarget, file));
}
gameConfig.subpackages = expectedSubpackages.map((name) => ({ name, root: `subpackages/${name}/` }));
fs.writeFileSync(gameConfigPath, JSON.stringify(gameConfig));

const settingsSource = fs.readFileSync(settingsPath, 'utf8');
const sandbox = { window: {} };
vm.runInNewContext(settingsSource, sandbox, { filename: settingsPath, timeout: 1000 });
const settings = sandbox.window._CCSettings;
const expectedRemoteBundles = ['music'];
if (!settings || !Array.isArray(settings.remoteBundles)
    || settings.remoteBundles.slice().sort().join(',') !== expectedRemoteBundles.join(',')) {
    throw new Error(`远程 Bundle 必须且只能是 ${expectedRemoteBundles.join(', ')}，实际为 ${settings && settings.remoteBundles}`);
}
settings.server = CDN_ROOT;
if (!Array.isArray(settings.subpackages) || settings.subpackages.slice().sort().join(',') !== expectedSubpackages.join(',')) {
    throw new Error(`Cocos 分包声明错误：${settings && settings.subpackages}`);
}
settings.subpackages = expectedSubpackages;
const settingsLiteral = `window._CCSettings=${JSON.stringify(settings)};`;
const settingsWithoutServer = settingsSource.replace(/window\._CCSettings\s*=\s*\{[\s\S]*?\};/, settingsLiteral);
if (settingsWithoutServer === settingsSource) throw new Error('无法更新微信 settings.js 分包声明');
fs.writeFileSync(settingsPath, settingsWithoutServer);

const finalSandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(settingsPath, 'utf8'), finalSandbox, { filename: settingsPath, timeout: 1000 });
const finalSettings = finalSandbox.window._CCSettings;
if (!finalSettings || JSON.stringify(finalSettings.subpackages) !== JSON.stringify(expectedSubpackages)) {
    throw new Error(`最终 settings.js 分包声明错误：${finalSettings && finalSettings.subpackages}`);
}
if (finalSettings.server !== CDN_ROOT) {
    throw new Error(`最终 settings.js 远程地址错误：${finalSettings.server}`);
}
if (JSON.stringify(finalSettings.remoteBundles) !== JSON.stringify(expectedRemoteBundles)) {
    throw new Error(`最终 settings.js 远程 Bundle 错误：${finalSettings.remoteBundles}`);
}
const finalGameConfig = JSON.parse(fs.readFileSync(gameConfigPath, 'utf8'));
if (JSON.stringify(finalGameConfig.subpackages.map((item) => item.name)) !== JSON.stringify(expectedSubpackages)) {
    throw new Error(`最终 game.json 分包声明错误：${finalGameConfig.subpackages}`);
}

// cc.game.run() 会重置引擎宏；必须在渲染器初始化完成后、启动场景加载前关闭图片回收。
// 这样既不会触发 Cocos 的运行时动态 atlas，又能让异步 Bundle 的 Sprite 保留原生 PNG。
const mainEntrySource = fs.readFileSync(mainEntryPath, 'utf8');
const onStartMarker = 'var onStart = function onStart() {';
const mainEntryWithoutImageCleanup = mainEntrySource.replace(
    onStartMarker,
    `${onStartMarker}\n    cc.macro.CLEANUP_IMAGE_CACHE = false;`,
);
if (mainEntryWithoutImageCleanup === mainEntrySource) {
    throw new Error('微信模板缺少 onStart 入口，无法在场景加载前关闭 PNG 回收');
}
fs.writeFileSync(mainEntryPath, mainEntryWithoutImageCleanup);

// Cocos 的入口与开放域源码默认不压缩；压缩局部变量、空白和注释，保留对外属性和函数名。
for (const relative of ['main.js', 'openDataContext/index.js', 'openDataContext/ranking.js']) {
    const file = path.join(buildRoot, relative);
    const result = minify(fs.readFileSync(file, 'utf8'), { compress: false, mangle: true, keep_fnames: true, output: { comments: false } });
    if (result.error) throw result.error;
    fs.writeFileSync(file, result.code + '\n');
}

if (!fs.existsSync(path.join(buildRoot, 'assets', 'game'))) {
    throw new Error('局内 game Bundle 没有进入主包');
}
if (fs.existsSync(path.join(buildRoot, 'assets', 'game-assets'))) {
    throw new Error('构建产物仍包含旧 game-assets Bundle');
}
const generatedRemoteRoot = path.join(buildRoot, 'remote');
const cdnRoot = path.resolve(buildRoot, '..', 'wechatgame-cdn');
const remoteRoot = path.join(cdnRoot, 'remote');
const remoteMusicRoot = path.join(generatedRemoteRoot, 'music');
if (!fs.existsSync(remoteMusicRoot)) {
    throw new Error('背景音乐远程 Bundle 没有生成到 build/wechatgame/remote/music');
}
if (fs.existsSync(path.join(buildRoot, 'assets', 'music'))) {
    throw new Error('音乐 Bundle 被打进了主包');
}
const remoteNames = fs.readdirSync(generatedRemoteRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
if (JSON.stringify(remoteNames) !== JSON.stringify(expectedRemoteBundles)) {
    throw new Error(`remote 目录必须且只能包含 ${expectedRemoteBundles.join(', ')}，实际为 ${remoteNames.join(', ')}`);
}

// CDN 文件不能留在微信项目目录：开发者工具会把它们计入本地主包体积。
fs.rmSync(cdnRoot, { recursive: true, force: true });
fs.mkdirSync(cdnRoot, { recursive: true });
fs.renameSync(generatedRemoteRoot, remoteRoot);

function walkFiles(target, files = []) {
    if (!fs.existsSync(target)) return files;
    fs.readdirSync(target, { withFileTypes: true }).forEach((entry) => {
        const absolute = path.join(target, entry.name);
        if (entry.isDirectory()) walkFiles(absolute, files);
        else files.push(absolute);
    });
    return files;
}

const packedOversizedAudio = walkFiles(buildRoot).filter((filePath) => (
    filePath.endsWith('.mp3') && fs.statSync(filePath).size > 128 * 1024
));
if (packedOversizedAudio.length > 0) {
    throw new Error(`超过 128KB 的音频仍在代码包内：${packedOversizedAudio.join(', ')}`);
}

// 保持 UUID 的贴图迁移不能因后续序列化引用而悄悄复制回主包。
const effectsSource = path.resolve(__dirname, '..', 'assets', 'bundles', 'effects');
const effectTextureIds = walkFiles(effectsSource).filter(file => file.endsWith('.png.meta'))
    .map(file => JSON.parse(fs.readFileSync(file, 'utf8')).uuid);
const leakedEffects = walkFiles(path.join(buildRoot, 'assets')).filter(file =>
    effectTextureIds.some(uuid => path.basename(file).startsWith(uuid)));
if (leakedEffects.length) throw new Error(`特效贴图重复进入主包：${leakedEffects.join(', ')}`);

const subpackageSizes = expectedSubpackages.map((name) => ({
    name,
    bytes: dirSizeBytes(path.join(subpackagesRoot, name)),
}));
subpackageSizes.forEach(({ name, bytes }) => {
    if (bytes > 20 * 1024 * 1024) throw new Error(`分包 ${name} 超过 20MB：${formatMb(bytes)}`);
});

const totalBytes = dirSizeBytes(buildRoot);
const subpackageBytes = subpackageSizes.reduce((sum, item) => sum + item.bytes, 0);
const remoteBytes = dirSizeBytes(remoteRoot);
const mainBytes = totalBytes - subpackageBytes;
if (mainBytes > 2.75 * 1024 * 1024) {
    throw new Error(`微信主包超过项目预算 2.75MiB：${formatMb(mainBytes)}`);
}

console.log(`Prepared WeChat mini game: ${APP_ID}`);
console.log(`Main package: ${formatMb(mainBytes)} (CDN directory is outside the WeChat project)`);
subpackageSizes.forEach(({ name, bytes }) => console.log(`Subpackage ${name}: ${formatMb(bytes)}`));
console.log(`Remote music: ${formatMb(remoteBytes)} -> ${CDN_ROOT}remote/music/`);
console.log('Upload build/wechatgame-cdn/remote to the CDN. Do not publish it from the API origin.');
