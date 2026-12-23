import { getWxApi } from '../../script/manager/PlatformAdapter';

const width = 500;
const height = 400;
const quality = .87;

function capture(parent: cc.Node, art: cc.Node, focus: number): Uint8Array {
    if (cc.game.renderType !== cc.game.RENDER_TYPE_WEBGL || !art.activeInHierarchy) {
        throw new Error('城市场景尚未准备好');
    }

    const bounds = art.getContentSize();
    const cropHeight = Math.min(bounds.height, bounds.width * height / width);
    const half = cropHeight / 2;
    const fromTop = Math.max(half, Math.min(bounds.height - half, bounds.height * focus));
    const center = art.convertToWorldSpaceAR(cc.v2(0, bounds.height / 2 - fromTop));
    const edge = art.convertToWorldSpaceAR(cc.v2(0, bounds.height / 2 - fromTop + half));
    const position = parent.convertToNodeSpaceAR(center);
    const captureNode = new cc.Node('footprintsShareCamera');
    const texture = new cc.RenderTexture();
    parent.addChild(captureNode);
    const camera = captureNode.addComponent(cc.Camera);
    camera.enabled = false;
    try {
        texture.initWithSize(width, height);
        camera.alignWithScreen = false;
        camera.ortho = true;
        camera.orthoSize = Math.hypot(edge.x - center.x, edge.y - center.y);
        camera.farClip = 2048;
        camera.backgroundColor = cc.color(34, 33, 51, 0);
        camera.clearFlags = cc.Camera.ClearFlags.COLOR;
        camera.targetTexture = texture;
        captureNode.setPosition(position.x, position.y, 1024);
        camera.render(art);
        const pixels = texture.readPixels();
        if (!pixels?.[(width * (height / 2) + width / 2) * 4 + 3]) throw new Error('城市场景取样失败');
        return pixels;
    } finally {
        camera.targetTexture = null;
        captureNode.removeFromParent();
        captureNode.destroy();
        texture.destroy();
    }
}

function paint(context: CanvasRenderingContext2D, pixels: Uint8Array, caption: string): void {
    const image = context.createImageData(width, height);
    const stride = width * 4;
    for (let row = 0; row < height; row++) {
        const source = (height - 1 - row) * stride;
        image.data.set(pixels.subarray(source, source + stride), row * stride);
    }
    context.putImageData(image, 0, 0);

    const margin = 29;
    const available = width - margin * 2;
    const lines: string[] = [];
    const fontSize = 37;
    context.font = `bold ${fontSize}px serif`;
    caption.split('\n').forEach(paragraph => {
        let line = '';
        for (const glyph of Array.from(paragraph)) {
            if (line && context.measureText(line + glyph).width > available) {
                lines.push(line);
                line = '';
            }
            line += glyph;
        }
        lines.push(line);
    });
    const leading = 47;
    const textBottom = height - 29;
    const textTop = textBottom - (lines.length - 1) * leading;
    const fadeTop = Math.max(0, textTop - 114);
    const veil = context.createLinearGradient(0, fadeTop, 0, height);
    veil.addColorStop(0, 'rgba(28, 29, 48, 0)');
    veil.addColorStop(.42, 'rgba(28, 29, 48, .30)');
    veil.addColorStop(.77, 'rgba(28, 29, 48, .77)');
    veil.addColorStop(1, 'rgba(28, 29, 48, .89)');
    context.fillStyle = veil;
    context.fillRect(0, fadeTop, width, height - fadeTop);
    context.textBaseline = 'alphabetic';
    context.fillStyle = '#fff0d3';
    context.shadowColor = 'rgba(25, 23, 42, .65)';
    context.shadowOffsetY = 2;
    context.shadowBlur = 5;
    lines.forEach((line, index) => context.fillText(line, margin, textTop + index * leading));
}

/** Focus is measured from the top of the original city canvas. No HUD enters this render. */
export async function createCityShareCard(parent: cc.Node, art: cc.Node, caption: string, focus = .5): Promise<string> {
    const pixels = capture(parent, art, Number.isFinite(focus) ? focus : .5);
    const wxApi = getWxApi();
    const nativeCanvas = typeof wxApi?.createCanvas === 'function' ? wxApi.createCanvas() : null;
    const canvas = nativeCanvas || (typeof document !== 'undefined' && document.createElement('canvas'));
    if (!canvas || canvas === cc.game.canvas) throw new Error('分享画布创建失败');
    canvas.width = width;
    canvas.height = height;
    try {
        const context = canvas.getContext('2d');
        if (!context) throw new Error('分享画布无法绘制');
        paint(context, pixels, caption);
        if (!nativeCanvas) return canvas.toDataURL('image/jpeg', quality);
        return await new Promise<string>((resolve, reject) => {
            canvas.toTempFilePath({ width, height, destWidth: width, destHeight: height, fileType: 'jpg', quality,
                success: (result: { tempFilePath: string }) => result?.tempFilePath
                    ? resolve(result.tempFilePath) : reject(new Error('分享卡片导出失败')),
                fail: (error: { errMsg?: string }) => reject(new Error(error?.errMsg || '分享卡片导出失败')),
            });
        });
    } finally {
        canvas.width = 1;
        canvas.height = 1;
    }
}

/** Browser preview uses the exact card bytes and title passed to the native share sheet. */
export function showCitySharePreview(imageUrl: string, caption: string, cityName: string, onClose: () => void): () => void {
    const dialog = document.createElement('dialog');
    dialog.id = 'footprintsSharePreview';
    dialog.setAttribute('aria-label', '城市分享预览');
    dialog.style.cssText = 'box-sizing:border-box;width:min(420px,calc(100vw - 32px));max-height:90vh;' +
        'padding:16px;border:0;border-radius:16px;background:#f9f0e0;color:#463935;font:16px PingFang SC,sans-serif';
    const image = document.createElement('img');
    image.src = imageUrl;
    image.alt = cityName + '分享图';
    image.width = width;
    image.height = height;
    image.style.cssText = 'display:block;width:100%;height:auto;border-radius:10px';
    const title = document.createElement('p');
    title.textContent = caption;
    title.style.cssText = 'margin:12px 0;text-align:center;font-weight:600';
    const controls = document.createElement('div');
    controls.style.cssText = 'display:flex;justify-content:center;gap:10px';
    const save = document.createElement('a');
    save.href = imageUrl;
    save.download = cityName + '-足迹.jpg';
    save.textContent = '保存图片';
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = '关闭';
    const buttonStyle = 'padding:8px 16px;border:0;border-radius:10px;color:#2a5040;font:inherit;text-decoration:none;cursor:pointer';
    save.style.cssText = buttonStyle + ';background:#c7dcbf';
    close.style.cssText = buttonStyle + ';background:#eadfc9';
    const dismiss = (): void => { dialog.remove(); onClose(); };
    close.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', dismiss, { once: true });
    controls.append(save, close);
    dialog.append(image, title, controls);
    document.body.appendChild(dialog);
    try {
        dialog.showModal();
    } catch (error) {
        dismiss();
        throw error;
    }
    return dismiss;
}
