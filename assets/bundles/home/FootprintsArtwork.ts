import { loadRemoteTexture } from '../../script/manager/AssetLoader';
import { FootprintsSlice, getApiBase } from '../../script/manager/CloudService';

function urlFor(root: string, file: string): string {
    if (!/^[\w-]+\.[0-9a-f]{16}\.(png|jpg)$/.test(file)) throw new Error('足迹资源文件名无效');
    if (root.startsWith('https://cdn.tcjstory.cn/cocos-zyx/footprints/v4/')) return root + '/' + file;
    if (!/^\/footprints\/art\/v4\/[a-z0-9-]+$/.test(root)) throw new Error('足迹资源目录无效');
    const api = getApiBase();
    const origin = api.startsWith('http://127.0.0.1:8080/') && typeof location !== 'undefined'
        ? location.origin + '/v1/cocos-zyx' : api;
    return origin + root + '/' + file;
}

type Waiting = { start: () => void; cancel: () => void };
type TextureEntry = { ready: Promise<cc.Texture2D>; owners: number };
const cityTextures = new Map<string, TextureEntry>();

function loadCutout(url: string): Promise<cc.Texture2D> {
    return new Promise((resolve, reject) => {
        // Match the decode and upload flags before either runs. Updating an already-uploaded
        // ImageBitmap asynchronously can reuse Cocos 2.4's shared texture upload options.
        const options = { ext: '.png', preset: 'remote', __isNative__: true, __premultiplyAlpha__: true };
        cc.assetManager.loadAny({ url }, options, (error: Error, image: HTMLImageElement) => {
            if (error || !image) {
                reject(error || new Error('足迹透明素材加载失败：' + url));
                return;
            }

            const texture = new cc.Texture2D();
            texture.name = url;
            texture.setPremultiplyAlpha(true);
            const onLoad = () => {
                texture.packable = false;
                resolve(texture);
            };
            texture.once('load', onLoad);
            try {
                texture.initWithElement(image);
            } catch (uploadError) {
                texture.off('load', onLoad);
                texture.destroy();
                reject(uploadError);
            }
        });
    });
}

function retainTexture(url: string): { ready: Promise<cc.Texture2D>; release: () => void } {
    let entry = cityTextures.get(url);
    const cutout = url.endsWith('.png');
    if (!entry) {
        const ready = cutout ? loadCutout(url) : loadRemoteTexture(url).then(texture => {
            texture.addRef();
            texture.packable = false;
            return texture;
        });
        entry = { ready, owners: 0 };
        cityTextures.set(url, entry);
        const loading = entry;
        void ready.catch(() => {
            if (cityTextures.get(url) === loading) cityTextures.delete(url);
        });
    }
    entry.owners++;
    const lease = entry;
    return { ready: lease.ready, release: () => {
        if (--lease.owners > 0) return;
        void lease.ready.then(texture => {
            if (lease.owners || cityTextures.get(url) !== lease) return;
            cityTextures.delete(url);
            if (cutout) texture.destroy(); // Own the native image exactly once across overlapping scopes.
            else texture.decRef();
        }, () => {});
    } };
}

/** One owner per visible city or home window. Background downloads are bounded and late results release themselves. */
export class FootprintsArtwork {
    private pending = new Map<string, Promise<cc.Texture2D>>();
    private leases = new Set<() => void>();
    private sprites: { sprite: cc.Sprite; frame: cc.SpriteFrame }[] = [];
    private waiting: Waiting[] = [];
    private active = 0;
    private disposed = false;

    constructor(private root: string) {}

    public load(file: string): Promise<cc.Texture2D> {
        if (this.disposed) return Promise.reject(new Error('足迹画面已关闭'));
        if (this.pending.has(file)) return this.pending.get(file);
        const url = urlFor(this.root, file);
        const request = new Promise<cc.Texture2D>((resolve, reject) => {
            this.waiting.push({
                cancel: () => reject(new Error('足迹画面已关闭')),
                start: () => {
                    this.active++;
                    const { ready, release } = retainTexture(url);
                    this.leases.add(release);
                    ready.then(texture => {
                        if (this.disposed) {
                            reject(new Error('足迹画面已关闭'));
                            return;
                        }
                        resolve(texture);
                    }, error => {
                        if (this.leases.delete(release)) release();
                        reject(error);
                    }).finally(() => { this.active--; this.pump(); });
                },
            });
        }).catch(error => { this.pending.delete(file); throw error; });
        this.pending.set(file, request);
        this.pump();
        return request;
    }

    private pump(): void {
        while (!this.disposed && this.active < 3 && this.waiting.length) this.waiting.shift().start();
    }

    public picture(parent: cc.Node, name: string, texture: cc.Texture2D, width: number, height: number, crop?: cc.Rect): cc.Node {
        const node = new cc.Node(name);
        parent.addChild(node);
        const sprite = node.addComponent(cc.Sprite);
        sprite.sizeMode = cc.Sprite.SizeMode.CUSTOM;
        const frame = new cc.SpriteFrame(texture, crop);
        if (texture.hasPremultipliedAlpha()) {
            sprite.srcBlendFactor = cc.macro.BlendFactor.ONE;
            sprite.dstBlendFactor = cc.macro.BlendFactor.ONE_MINUS_SRC_ALPHA;
        }
        sprite.spriteFrame = frame;
        node.setContentSize(width, height);
        this.sprites.push({ sprite, frame });
        return node;
    }

    public slice(parent: cc.Node, name: string, texture: cc.Texture2D, slice: FootprintsSlice,
        width: number, height: number): cc.Node {
        const node = this.picture(parent, name, texture, slice.width, slice.height);
        node.setPosition(slice.x + slice.width / 2 - width / 2, height / 2 - slice.y - slice.height / 2);
        return node;
    }

    public dispose(): void {
        if (this.disposed) return;
        this.disposed = true;
        this.waiting.splice(0).forEach(item => item.cancel());
        this.sprites.splice(0).forEach(({ sprite, frame }) => {
            if (cc.isValid(sprite, true)) sprite.spriteFrame = null;
            frame.destroy();
        });
        this.leases.forEach(release => release());
        this.leases.clear();
        this.pending.clear();
    }
}

let gradient: cc.SpriteFrame;

/** One shared 1 KiB ramp gives UI veils smooth alpha without a framebuffer capture. */
export function fade(
    parent: cc.Node, width: number, height: number, x: number, y: number,
    color: cc.Color, direction: 'up' | 'down' | 'left' | 'right', opacity: number,
): cc.Node {
    if (!gradient) {
        const rows = 128;
        const pixels = new Uint8Array(2 * rows * 4);
        pixels.fill(255);
        for (let y = 0; y < rows; y++) {
            const alpha = Math.round(255 * Math.pow(1 - y / (rows - 1), 1.8));
            pixels[y * 8 + 3] = pixels[y * 8 + 7] = alpha;
        }
        const texture = new cc.Texture2D();
        texture.initWithData(pixels, cc.Texture2D.PixelFormat.RGBA8888, 2, rows);
        (texture as any)._packable = false;
        gradient = new cc.SpriteFrame(texture);
        gradient.addRef();
    }
    const node = new cc.Node('footprintsFade');
    parent.addChild(node);
    node.setPosition(x, y);
    const sprite = node.addComponent(cc.Sprite);
    sprite.sizeMode = cc.Sprite.SizeMode.CUSTOM;
    sprite.spriteFrame = gradient;
    const horizontal = direction === 'left' || direction === 'right';
    node.setContentSize(horizontal ? height : width, horizontal ? width : height);
    node.angle = direction === 'right' ? 90 : direction === 'left' ? -90 : direction === 'up' ? 180 : 0;
    node.color = color;
    node.opacity = opacity;
    return node;
}
