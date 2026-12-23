import { uimanager } from '../../script/manager/UIManager';
import { fade } from './FootprintsArtwork';

export function capturePostcard(scene: cc.Node, art: cc.Node): (() => void) | null {
    if (cc.game.renderType !== cc.game.RENDER_TYPE_WEBGL || !art.activeInHierarchy) return null;
    const scale = Math.min(1, art.scale * cc.view.getScaleX(), 800 / art.width, 1440 / art.height);
    const texture = new cc.RenderTexture();
    const lens = new cc.Node('footprintsPostcardCamera');
    scene.parent.addChild(lens);
    const camera = lens.addComponent(cc.Camera);
    camera.enabled = false;
    try {
        texture.initWithSize(Math.round(art.width * scale), Math.round(art.height * scale));
        texture.packable = false;
        camera.alignWithScreen = false;
        camera.ortho = true;
        camera.orthoSize = art.height * art.scale / 2;
        camera.farClip = 2048;
        camera.clearFlags = cc.Camera.ClearFlags.COLOR;
        camera.targetTexture = texture;
        lens.setPosition(0, 0, 1024);
        camera.render(scene);
    } catch (_) {
        texture.destroy();
        return null;
    } finally {
        camera.targetTexture = null;
        lens.removeFromParent();
        lens.destroy();
    }
    const print = new cc.Node('footprintsPostcardPrint');
    const frame = new cc.SpriteFrame(texture);
    frame.setFlipY(true);
    const sprite = print.addComponent(cc.Sprite);
    sprite.sizeMode = cc.Sprite.SizeMode.CUSTOM;
    sprite.spriteFrame = frame;
    print.setContentSize(art.width, art.height);
    art.addChild(print);
    return () => {
        if (cc.isValid(sprite, true)) sprite.spriteFrame = null;
        print.removeFromParent();
        print.destroy();
        frame.destroy();
        texture.destroy();
    };
}

export function turnPostcard(frame: cc.Node, incoming: cc.Node, direction: number, done: () => void): () => void {
    const width = cc.winSize.width + 2 * Math.abs(frame.x) + 18;
    const height = cc.winSize.height + 2 * Math.abs(frame.y) + 4;
    const sheet = new cc.Node('footprintsPostcard');
    frame.addChild(sheet);
    const clip = new cc.Node('footprintsPostcardWindow');
    clip.setContentSize(width, height);
    clip.addComponent(cc.Mask).type = cc.Mask.Type.RECT;
    sheet.addChild(clip);
    incoming.parent = clip;
    const edge = -direction * width / 2;
    fade(sheet, 42, height, edge - direction * 21, 0, new cc.Color(55, 40, 38), direction > 0 ? 'left' : 'right', 87);
    const trim = uimanager.createRect(sheet, 'footprintsPostcardEdge', 13, height, new cc.Color(255, 246, 225), 255, 0, edge, 0);
    const stitches = new cc.Node('footprintsPostcardStitches');
    trim.addChild(stitches);
    const pen = stitches.addComponent(cc.Graphics);
    pen.fillColor = new cc.Color(194, 140, 106);
    for (let top = height / 2; top > -height / 2; top -= 19) pen.rect(-1, top - 9, 2, 9);
    pen.fill();
    sheet.x = direction * (width + 48);
    incoming.x = -sheet.x * .94;
    const finish = () => {
        cc.Tween.stopAllByTarget(sheet);
        cc.Tween.stopAllByTarget(incoming);
        incoming.parent = frame;
        incoming.x = 0;
        sheet.removeFromParent();
        sheet.destroy();
        done();
    };
    const duration = .46;
    cc.tween(incoming).to(duration, { x: 0 }, { easing: 'sineInOut' }).start();
    cc.tween(sheet).to(duration, { x: 0 }, { easing: 'sineInOut' }).call(finish).start();
    return finish;
}
