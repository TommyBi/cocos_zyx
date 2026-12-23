const glassTint = new cc.Color(34, 39, 58);
const glassStyles = {
    completion: { name: 'footprintsCompletionGlass', tint: .61, opacity: 1 },
    overview: { name: 'footprintsOverviewGlass', tint: .27, opacity: .70 },
};
type GlassStyle = keyof typeof glassStyles;
const sigma = 3;
const padding = Math.ceil(3 * sigma);
const kernel = Array.from({ length: padding * 2 + 1 }, (_, index) =>
    Math.exp(-((index - padding) ** 2) / (2 * sigma ** 2)));
const weight = kernel.reduce((sum, value) => sum + value, 0);

function capture(parent: cc.Node, scene: cc.Node, x: number, y: number, width: number, height: number,
    pixelsPerUnit: number): Uint8Array {
    if (cc.game.renderType !== cc.game.RENDER_TYPE_WEBGL) return null;
    const texture = new cc.RenderTexture();
    const cameraNode = new cc.Node('footprintsGlassCamera');
    parent.addChild(cameraNode);
    const camera = cameraNode.addComponent(cc.Camera);
    camera.enabled = false;
    try {
        texture.initWithSize(width, height);
        camera.alignWithScreen = false;
        camera.ortho = true;
        camera.orthoSize = height / (2 * pixelsPerUnit);
        camera.farClip = 2048;
        camera.clearFlags = cc.Camera.ClearFlags.COLOR;
        camera.backgroundColor = glassTint;
        camera.targetTexture = texture;
        cameraNode.setPosition(x, y, 1024);
        camera.render(scene);
        return texture.readPixels();
    } finally {
        camera.targetTexture = null;
        cameraNode.removeFromParent();
        cameraNode.destroy();
        texture.destroy();
    }
}

/** A cropped, separable Gaussian. The margin keeps the kernel inside the captured scene. */
function edge(distance: number, feather: number): number {
    const t = Math.min(1, distance / feather);
    return t * t * (3 - 2 * t);
}

function soften(source: Uint8Array, width: number, height: number, scale: number, style: GlassStyle): Uint8Array {
    const stride = width + 2 * padding;
    const rows = height + 2 * padding;
    const horizontal = source ? new Float32Array(width * rows * 3) : null;
    if (horizontal) {
        for (let y = 0; y < rows; y++) for (let x = 0; x < width; x++) {
            const pixel = (y * width + x) * 3;
            const start = (y * stride + x) * 4;
            for (let i = 0; i < kernel.length; i++) {
                const sample = start + i * 4;
                horizontal[pixel] += source[sample] * kernel[i];
                horizontal[pixel + 1] += source[sample + 1] * kernel[i];
                horizontal[pixel + 2] += source[sample + 2] * kernel[i];
            }
        }
    }

    const pixels = new Uint8Array(width * height * 4);
    const appearance = glassStyles[style];
    const sceneWeight = horizontal ? (1 - appearance.tint) / (weight ** 2) : 0;
    const tintWeight = horizontal ? appearance.tint : 1;
    const opacity = horizontal ? appearance.opacity : appearance.opacity * appearance.tint;
    const radius = 32 * scale;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        // The capture begins at the bottom, while the sprite data begins at the top.
        const index = ((height - 1 - y) * width + x) * 4;
        let r = 0, g = 0, b = 0;
        if (horizontal) {
            for (let i = 0; i < kernel.length; i++) {
                const sample = ((y + i) * width + x) * 3;
                r += horizontal[sample] * kernel[i];
                g += horizontal[sample + 1] * kernel[i];
                b += horizontal[sample + 2] * kernel[i];
            }
        }
        pixels[index] = Math.round(r * sceneWeight + glassTint.r * tintWeight);
        pixels[index + 1] = Math.round(g * sceneWeight + glassTint.g * tintWeight);
        pixels[index + 2] = Math.round(b * sceneWeight + glassTint.b * tintWeight);
        let alpha: number;
        if (style === 'overview') {
            alpha = edge(x + .5, 24 * scale) * edge(width - x - .5, 96 * scale)
                * edge(y + .5, 26 * scale) * edge(height - y - .5, 65 * scale);
        } else {
            const cornerX = Math.max(0, Math.abs(x + .5 - width / 2) - (width / 2 - radius));
            const cornerY = Math.max(0, Math.abs(y + .5 - height / 2) - (height / 2 - radius));
            alpha = Math.max(0, Math.min(1, radius + .5 - Math.hypot(cornerX, cornerY)));
        }
        // Keep RGB in transparent pixels so texture filtering does not darken the edge.
        pixels[index + 3] = Math.round(alpha * (style === 'overview' ? opacity : 1) * 255);
    }
    return pixels;
}

export function createSceneGlass(parent: cc.Node, scene: cc.Node, x: number, y: number,
    width: number, height: number, style: GlassStyle) {
    const pixelWidth = Math.min(320, Math.ceil(width * .45));
    const scale = pixelWidth / width;
    const pixelHeight = Math.max(1, Math.round(height * scale));
    let source: Uint8Array = null;
    try {
        source = capture(parent, scene, x, y, pixelWidth + padding * 2, pixelHeight + padding * 2, scale);
    } catch (_) {
        // A graphics context loss still leaves the quote readable.
    }
    const texture = new cc.Texture2D();
    texture.initWithData(soften(source, pixelWidth, pixelHeight, scale, style), cc.Texture2D.PixelFormat.RGBA8888, pixelWidth, pixelHeight);
    texture.packable = false;
    const frame = new cc.SpriteFrame(texture);
    const node = new cc.Node(glassStyles[style].name);
    parent.addChild(node);
    node.setPosition(x, y);
    const sprite = node.addComponent(cc.Sprite);
    sprite.sizeMode = cc.Sprite.SizeMode.CUSTOM;
    sprite.spriteFrame = frame;
    node.setContentSize(width, height);
    return {
        node,
        dispose: (): void => {
            if (cc.isValid(sprite, true)) sprite.spriteFrame = null;
            frame.destroy();
            texture.destroy();
            if (cc.isValid(node, true)) {
                node.removeFromParent();
                node.destroy();
            }
        },
    };
}
