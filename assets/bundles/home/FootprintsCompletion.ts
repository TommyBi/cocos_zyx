import { ASSET_PATHS, getTTFFont } from '../../script/manager/AssetLoader';
import { uimanager } from '../../script/manager/UIManager';
import { createSceneGlass } from './FootprintsSceneGlass';

const sceneHoldSeconds = .5;
const fadeOutSeconds = .3;
const returnSeconds = 1.5;
const printInterval = .09;
const glyphFadeSeconds = .22;
const quoteHoldSeconds = 1;
const flightSeconds = 2;
const columnWidth = 38;
const lineHeight = 48;
const buttonWidth = 177;
const buttonHeight = 65;
const buttonGap = 12;
const cream = new cc.Color(255, 240, 210);

type Area = { x: number; y: number; width: number; height: number; bottom: number; side: number };
type Letter = { text: string; label: cc.Label };
const unit = (value: number): number => Math.max(0, Math.min(1, value));

export function completionFooter(area: Area, hasNext: boolean) {
    const width = Math.min(buttonWidth, area.side * .54);
    const glassDepth = Math.max(133, area.height * .116);
    const textY = area.bottom + Math.max(hasNext ? 77 : 38, glassDepth / 2);
    const pitch = hasNext ? (buttonHeight + buttonGap) / 2 : 0;
    return { buttonWidth: width, buttonHeight, buttonX: area.side - width / 2,
        continueY: textY + pitch, shareY: textY - pitch,
        textWidth: area.side * 2 - width - 20, textX: -(width + 20) / 2, textY };
}

/** Presentation only. Ownership and the next-city route stay in FootprintsPanel. */
export class FootprintsCompletion {
    public readonly node: cc.Node;
    private readonly letters: Letter[] = [];
    private readonly starts: number[] = [];
    private readonly returnAt: number;
    private readonly printAt: number;
    private readonly flightAt: number;
    private readonly endAt: number;
    private elapsed = 0;
    private glass: ReturnType<typeof createSceneGlass>;
    private glassLayout: string;

    constructor(parent: cc.Node, private readonly scene: cc.Node, copy: string, private readonly decorations: cc.Node[],
        private readonly hasNext: boolean, animate: boolean) {
        this.node = new cc.Node('footprintsCompletionQuote');
        parent.addChild(this.node);
        this.node.zIndex = 8;

        const lines = copy.split('\n').map(line => Array.from(line));
        const font = getTTFFont('home', ASSET_PATHS.home.leaderboardBodyFont);
        const lineCount = lines.length;
        const longest = Math.max(...lines.map(line => line.length));
        this.node.setContentSize(longest * columnWidth, lineCount * lineHeight);
        lines.forEach((line, row) => {
            if (row) this.addLetter('\n', 0, 0, font);
            line.forEach((letter, column) => this.addLetter(letter, (column - (line.length - 1) / 2) * columnWidth,
                ((lineCount - 1) / 2 - row) * lineHeight, font));
        });

        // The panel starts this timeline only after the last decoration has finished fading in.
        let waveStart = sceneHoldSeconds;
        decorations.forEach((_, index) => {
            this.starts.push(waveStart);
            if (index % 3 === 2) waveStart += Math.max(100, 400 - Math.floor(index / 3) * 50) / 1000;
        });
        this.returnAt = (this.starts[this.starts.length - 1] ?? sceneHoldSeconds) + fadeOutSeconds + .16;
        this.printAt = this.returnAt + returnSeconds;
        this.flightAt = this.printAt + Math.max(0, this.letters.length - 1) * printInterval + glyphFadeSeconds + quoteHoldSeconds;
        this.endAt = this.flightAt + flightSeconds;
        this.elapsed = animate ? 0 : this.endAt;
        this.updateLetters();
    }

    private addLetter(text: string, x: number, y: number, font: cc.TTFFont): void {
        const label = uimanager.createLabel(this.node, '', x, y, 37, cream, columnWidth + 12, lineHeight);
        label.node.opacity = 0;
        label.node.color = cream;
        label.enableWrapText = false;
        if (font) label.font = font;
        label.useSystemFont = !font;
        const outline = label.node.addComponent(cc.LabelOutline);
        outline.color = new cc.Color(32, 29, 45, 178);
        outline.width = 1.6;
        const shadow = label.node.addComponent(cc.LabelShadow);
        shadow.color = new cc.Color(30, 28, 44, 200);
        shadow.offset = cc.v2(0, -2);
        shadow.blur = 4;
        this.letters.push({ text, label });
    }

    public advance(dt: number, area: Area): boolean {
        this.elapsed = Math.min(this.endAt, this.elapsed + dt);
        const returning = this.elapsed >= this.returnAt;
        const returnAlpha = unit((this.elapsed - this.returnAt) / returnSeconds);
        if (this.decorations.length) {
            this.decorations.forEach((node, index) => {
                node.opacity = 255 * (returning ? cc.easing.sineInOut(returnAlpha)
                    : 1 - unit((this.elapsed - this.starts[index]) / fadeOutSeconds));
            });
            if (returnAlpha === 1) this.decorations.length = 0;
        }
        this.updateLetters();
        this.layout(area);
        return this.elapsed === this.endAt;
    }

    private updateLetters(): void {
        this.letters.forEach(({ text, label }, index) => {
            const alpha = unit((this.elapsed - this.printAt - index * printInterval) / glyphFadeSeconds);
            if (alpha > 0 && !label.string) label.string = text;
            label.node.opacity = 255 * alpha;
        });
    }

    public layout(area: Area): void {
        const view = completionFooter(area, this.hasNext);
        const flight = cc.easing.cubicInOut(unit((this.elapsed - this.flightAt) / flightSeconds));
        const startScale = Math.min(1, (area.width - 76) / this.node.width);
        const finalScale = Math.min(.92, view.textWidth / this.node.width);
        this.node.setPosition(area.x + view.textX * flight, area.y + view.textY * flight);
        this.node.setScale(startScale + (finalScale - startScale) * flight);
        this.layoutGlass(area, startScale);
    }

    private layoutGlass(area: Area, scale: number): void {
        if (this.elapsed < this.printAt || this.elapsed >= this.flightAt) {
            this.dispose();
            return;
        }
        const width = this.node.width * scale + 44;
        const height = this.node.height * scale + 34;
        const layout = [area.x, area.y, width, height].join(':');
        if (!this.glass || this.glassLayout !== layout) {
            this.dispose();
            this.glass = createSceneGlass(this.node.parent, this.scene, area.x, area.y, width, height, 'completion');
            this.glass.node.zIndex = 7;
            this.glassLayout = layout;
        }
        this.glass.node.opacity = 255 * Math.min(unit((this.elapsed - this.printAt) / .12),
            unit((this.flightAt - this.elapsed) / .17));
    }

    public dispose(): void {
        this.glass?.dispose();
        this.glass = null;
    }
}
