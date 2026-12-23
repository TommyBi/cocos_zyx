const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');

const root = 'https://cdn.tcjstory.cn/cocos-zyx/footprints/v4/chongqing';
const cutout = 'branch.0123456789abcdef.png';
const background = 'base.0123456789abcdef.jpg';
const flush = () => new Promise(setImmediate);
let source;

test.before(() => {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'zyx-footprints-artwork-'));
    try {
        try {
            execFileSync('npx', ['--yes', '-p', 'typescript@4.9.5', 'tsc',
                path.join(__dirname, '../../assets/bundles/home/FootprintsArtwork.ts'),
                '--outDir', out, '--module', 'commonjs', '--target', 'es2017', '--noResolve', '--skipLibCheck'],
                { stdio: 'pipe' });
        } catch (_) { /* Cocos 与依赖模块在此测试中由桩提供。 */ }
        source = fs.readFileSync(path.join(out, 'FootprintsArtwork.js'), 'utf8');
    } finally {
        fs.rmSync(out, { recursive: true, force: true });
    }
});

function harness() {
    const native = [];
    const remote = [];
    const textures = [];
    const blend = { ONE: 1, SRC_ALPHA: 770, ONE_MINUS_SRC_ALPHA: 771 };
    class Texture2D {
        packable = true;
        destroyed = 0;
        refs = 0;
        premultiplied = false;
        constructor() { textures.push(this); }
        setPremultiplyAlpha(value) { this.premultiplied = value; }
        hasPremultipliedAlpha() { return this.premultiplied; }
        once(event, listener) { this[event] = listener; }
        initWithElement(image) { this.upload = { image, premultiplied: this.premultiplied }; }
        addRef() { this.refs++; }
        decRef() { this.refs--; }
        destroy() { this.destroyed++; }
    }
    class Sprite {
        static SizeMode = { CUSTOM: 0 };
        srcBlendFactor = blend.SRC_ALPHA;
        dstBlendFactor = blend.ONE_MINUS_SRC_ALPHA;
    }
    class SpriteFrame {
        destroy() { this.destroyed = true; }
    }
    class Node {
        addChild() {}
        setContentSize() {}
        addComponent(Component) { return this.sprite = new Component(); }
    }
    const exports = {};
    vm.runInNewContext(source, {
        exports,
        require(name) {
            if (name.endsWith('AssetLoader')) return {
                loadRemoteTexture(url) { remote.push(url); return Promise.resolve(new Texture2D()); },
            };
            if (name.endsWith('CloudService')) return {};
            throw new Error(`Unexpected dependency ${name}`);
        },
        cc: {
            Texture2D, Node, Sprite, SpriteFrame, macro: { BlendFactor: blend }, isValid: sprite => !!sprite,
            assetManager: { loadAny({ url }, options, complete) { native.push({ url, options, complete }); } },
        },
    });
    return { create: () => new exports.FootprintsArtwork(root), native, remote, textures, blend, Node };
}

test('透明切图预乘解码与上传，精灵采用匹配的混合因子', async () => {
    const { create, native, remote, textures, blend, Node } = harness();
    const scene = create();
    const ready = scene.load(cutout);
    assert.equal(native.length, 1);
    assert.equal(native[0].url, `${root}/${cutout}`);
    assert.equal(native[0].options.__isNative__, true);
    assert.equal(native[0].options.__premultiplyAlpha__, true);
    assert.deepEqual(remote, []);

    const image = {};
    native[0].complete(null, image);
    const [texture] = textures;
    assert.deepEqual(texture.upload, { image, premultiplied: true });
    let loaded = false;
    void ready.then(() => { loaded = true; });
    await flush();
    assert.equal(loaded, false);
    texture.load();
    assert.equal(await ready, texture);
    assert.equal(texture.packable, false);

    const { sprite } = scene.picture(new Node(), 'branch', texture, 100, 100);
    const frame = sprite.spriteFrame;
    assert.equal(sprite.srcBlendFactor, blend.ONE);
    assert.equal(sprite.dstBlendFactor, blend.ONE_MINUS_SRC_ALPHA);
    scene.dispose();
    assert.equal(sprite.spriteFrame, null);
    assert.equal(frame.destroyed, true);
});

test('切图在解码中离场，立即重进及重叠使用共享一次加载，最后一个场景退出时释放一次', async () => {
    const { create, native, textures } = harness();
    const discarded = create();
    const rejected = assert.rejects(discarded.load(cutout), /足迹画面已关闭/);
    discarded.dispose();

    const first = create();
    const second = create();
    const firstReady = first.load(cutout);
    const secondReady = second.load(cutout);
    assert.equal(native.length, 1);
    native[0].complete(null, {});
    const [texture] = textures;
    texture.load();
    await rejected;
    assert.equal(await firstReady, texture);
    assert.equal(await secondReady, texture);

    first.dispose();
    await flush();
    assert.equal(texture.destroyed, 0);
    second.dispose();
    second.dispose();
    await flush();
    assert.equal(texture.destroyed, 1);
});

test('JPEG 底图走常规加载及引用计数，保留默认混合因子', async () => {
    const { create, native, remote, blend, Node } = harness();
    const scene = create();
    const texture = await scene.load(background);
    assert.deepEqual(native, []);
    assert.deepEqual(remote, [`${root}/${background}`]);
    assert.equal(texture.refs, 1);
    assert.equal(texture.packable, false);
    const { sprite } = scene.picture(new Node(), 'background', texture, 100, 100);
    assert.equal(sprite.srcBlendFactor, blend.SRC_ALPHA);
    scene.dispose();
    await flush();
    assert.equal(texture.refs, 0);
    assert.equal(texture.destroyed, 0);
});
