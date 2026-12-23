"""Build the Chengdu paintings from the approved visible faces and registered underpaint."""
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw


ROOT = Path(__file__).resolve().parent
REPO = ROOT.parents[3]
LAYERS = ROOT / "layers"
REVIEW = ROOT / "review"
SIZE = (918, 1632)
WINDOW = dict(x=230, y=550, width=680, height=436, pixelWidth=440, pixelHeight=282)
GROUPS = ("sky", "upper", "lower", "gardens")


def load(path):
    return json.loads(path.read_text())


def save(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n")


def polygon_matte(polys, holes=()):
    # Supersample only the occupied box. Small distant figures still get a smooth edge.
    points = [pt for poly in polys for pt in poly]
    left = max(0, min(p[0] for p in points) - 2)
    top = max(0, min(p[1] for p in points) - 2)
    right = min(SIZE[0], max(p[0] for p in points) + 3)
    bottom = min(SIZE[1], max(p[1] for p in points) + 3)
    width, height = right - left, bottom - top
    ratio = 3
    high = Image.new("L", (width * ratio, height * ratio))
    draw = ImageDraw.Draw(high)
    for outlines, ink in ((polys, 255), (holes, 0)):
        for outline in outlines:
            draw.polygon([((x - left) * ratio, (y - top) * ratio) for x, y in outline], fill=ink)
    mask = Image.new("L", SIZE)
    mask.paste(high.resize((width, height), Image.Resampling.BOX), (left, top))
    return mask


def placed_image(folder, spec, mode):
    x, y, w, h = spec["at"]
    paint = Image.open(folder / spec["file"]).convert(mode)
    if paint.size != (w, h):
        paint = paint.resize((w, h), Image.Resampling.LANCZOS)
    return paint, (x, y)


def matte(folder, item, key="mask", at_key="maskAt"):
    if key not in item:
        return polygon_matte(item["polys"], item.get("holes", ()))
    source = Image.open(folder / item[key])
    source = source.getchannel("A") if source.mode == "RGBA" else source.convert("L")
    if source.size == SIZE:
        return source
    spec = item["plate"]
    x, y, w, h = item.get(at_key, spec["at"])
    assert source.size == (w, h), (item["id"], source.size, (w, h))
    result = Image.new("L", SIZE)
    result.paste(source, (x, y))
    return result


def over(tile, base):
    color = tile[:, :, :3].astype(np.int32)
    alpha = tile[:, :, 3:].astype(np.int32)
    return ((color * alpha + base.astype(np.int32) * (255 - alpha) + 127) // 255).astype(np.uint8)


def peel(visible, plate, mask, ink=None):
    """Recover straight-alpha edge colours that put every approved channel back exactly."""
    image, replacement = visible.astype(np.int32), plate.astype(np.int32)
    coverage = mask[:, :, None].astype(np.int32)
    bare = (replacement * coverage + image * (255 - coverage) + 127) // 255
    delta = image - bare
    capacity = np.where(delta >= 0, 255 - bare, bare)
    # Some bright edge pixels need more opacity to stay in the representable RGB range.
    minimum = (255 * np.abs(delta) + np.maximum(capacity, 1) - 1) // np.maximum(capacity, 1)
    # Subpixel ground and cast shadows should not become opaque pieces of the
    # pavement when the sprite is seen on its own. An author's object matte
    # designates the opaque figure, including parts revealed behind a neighbour.
    variation = np.abs(delta).max(axis=2, keepdims=True)
    edge = np.minimum(255, variation * 3)
    pigment_alpha = np.minimum(coverage, edge) if ink is None else np.minimum(coverage, ink[:, :, None])
    alpha = np.maximum(pigment_alpha, minimum.max(axis=2, keepdims=True))
    pigment = bare + np.floor((255 * delta) / np.maximum(1, alpha) + .5).astype(np.int32)
    pigment = np.where(alpha > 0, pigment.clip(0, 255), 0)
    tile = np.concatenate((pigment, alpha), axis=2).astype(np.uint8)
    assert np.array_equal(over(tile, bare), visible)
    return tile, bare.astype(np.uint8)


def main():
    LAYERS.mkdir(exist_ok=True)
    REVIEW.mkdir(exist_ok=True)
    source = ROOT / "approved.png"
    approved = Image.open(source).convert("RGB")
    assert approved.size == SIZE
    items = []
    for group in GROUPS:
        for one in load(ROOT / group / "items.json"):
            items.append(dict(one, folder=ROOT / group))
    items.sort(key=lambda item: (item["order"], item["id"]))
    ids = [item["id"] for item in items]
    prices = load(REPO / "server/src/footprints-pricing.json")["cities"]["chengdu"]["elementPrices"]
    assert len(ids) == len(set(ids)) == 43 and set(ids) == set(prices)
    assert sum(prices.values()) == 130

    masks = {item["id"]: matte(item["folder"], item) for item in items}
    inks = {item["id"]: matte(item["folder"], item, "inkMask", "inkAt")
            for item in items if item.get("inkMask")}
    # Every tea seat is separately purchasable. A repaint for the nearest
    # chair can also change a few pixels of the rear viewer's clothing. Leave
    # those pixels with their actual owner when reversing the stack.
    people = {"foreground-tea", "mahjong-table", "opera-tea-right", "opera-tea-left",
              "opera-tea-back", "shrine-near-couple"}
    rear_figures = {}
    prior_ink = np.zeros((SIZE[1], SIZE[0]), dtype=np.uint8)
    for item in items:
        key = item["id"]
        if key in people and key in inks:
            rear_figures[key] = prior_ink
            prior_ink = np.maximum(prior_ink, np.asarray(inks[key]))
    # When a front eave is lifted, the drawing hidden behind it belongs to the rear
    # stall. It must also disappear when that rear stall is independently removed.
    repairs = {}
    for item in items:
        # The path and planted edge share a clean patch where they run under
        # the stage flowers. Include the whole painted join in that reveal.
        if "groundPatch" in item:
            art, origin = placed_image(item["folder"], item["groundPatch"], "RGBA")
            shape = Image.new("L", SIZE)
            shape.paste(art.getchannel("A"), origin)
            key = item["id"]
            masks[key] = Image.fromarray(np.maximum(np.asarray(masks[key]), np.asarray(shape)))
            repairs.setdefault(key, []).append((art.convert("RGB"), origin, shape))
        for patch in item.get("underFront", []):
            art, origin = placed_image(item["folder"], patch, "RGBA")
            patch_mask = Image.new("L", SIZE)
            patch_mask.paste(art.getchannel("A"), origin)
            a = np.asarray(patch_mask)
            if patch.get("polys"):
                a = np.minimum(a, np.asarray(polygon_matte(patch["polys"])))
            union = np.zeros((SIZE[1], SIZE[0]), dtype=np.uint8)
            for front in patch["occludedBy"]:
                clipped = Image.fromarray(np.minimum(a, np.asarray(masks[front])))
                repairs.setdefault(front, []).append((art.convert("RGB"), origin, clipped))
                union = np.maximum(union, np.asarray(clipped))
            masks[item["id"]] = Image.fromarray(np.maximum(np.asarray(masks[item["id"]]), union))

    scene = np.array(approved)
    entries = {}
    for paint_order, item in reversed(list(enumerate(items))):
        key = item["id"]
        mask = masks[key]
        box = mask.getbbox()
        assert box and mask.getextrema()[1] > 128, key
        x, y, right, bottom = box
        visible = scene[y:bottom, x:right].copy()
        target = Image.fromarray(visible)
        under, (px, py) = placed_image(item["folder"], item["plate"], "RGB")
        target.paste(under, (px - x, py - y))
        for drawing, (rx, ry), patch_mask in repairs.get(key, []):
            cropped_mask = patch_mask.crop((rx, ry, rx + drawing.width, ry + drawing.height))
            target.paste(drawing, (rx - x, ry - y), cropped_mask)
        coverage = np.asarray(mask.crop(box))
        ink = inks.get(key)
        local_ink = np.asarray(ink.crop(box)) if ink is not None else None
        if key in rear_figures:
            rear = rear_figures[key][y:bottom, x:right].astype(np.int32)
            keep = 255 - (rear * (255 - local_ink.astype(np.int32)) + 127) // 255
            coverage = ((coverage.astype(np.int32) * keep + 127) // 255).astype(np.uint8)
        tile, bare = peel(visible, np.asarray(target), coverage,
                          local_ink)
        scene[y:bottom, x:right] = bare

        # Keep a two-pixel sampling margin for Cocos, clipped at canvas boundaries.
        l, t = max(0, x-2), max(0, y-2)
        r, b = min(SIZE[0], right+2), min(SIZE[1], bottom+2)
        padded = Image.new("RGBA", (r-l, b-t))
        padded.paste(Image.fromarray(tile), (x-l, y-t))
        padded.save(LAYERS / (key + ".png"))
        mx, my = item["marker"]
        assert 0 <= mx < SIZE[0] and 0 <= my < SIZE[1]
        entries[key] = dict(id=key, label=item["label"], marker=dict(x=mx, y=my),
                            paintOrder=paint_order, layer=dict(file=key+".png", x=l, y=t, width=r-l, height=b-t))

    empty = Image.fromarray(scene)
    empty.save(REVIEW / "empty.png")
    bases = []
    half = SIZE[1] // 2
    for number, (y, bottom) in enumerate(((0, half), (half, SIZE[1])), 1):
        name = f"base-{number}.png"
        empty.crop((0, y, SIZE[0], bottom)).save(LAYERS / name)
        bases.append(dict(file=name, x=0, y=y, width=SIZE[0], height=bottom-y))
    save(LAYERS / "manifest.json", dict(title="茶暖戏正好", canvas=dict(width=SIZE[0], height=SIZE[1]),
                                       windowCrop=WINDOW, bases=bases, unlocks=[entries[key] for key in ids]))
    partial = scene.copy()
    early = set(list(prices)[:12])
    for key in ids:
        layer = entries[key]["layer"]
        x, y = layer["x"], layer["y"]
        tile = np.asarray(Image.open(LAYERS / layer["file"]).convert("RGBA"))
        h, w = tile.shape[:2]
        for canvas in ([scene, partial] if key in early else [scene]):
            canvas[y:y+h, x:x+w] = over(tile, canvas[y:y+h, x:x+w])
    Image.fromarray(partial).save(REVIEW / "partial.png")
    count = int(np.count_nonzero(np.any(scene != np.asarray(approved), axis=2)))
    assert count == 0, f"{count} different pixels after full composition"
    save(REVIEW / "pixel-check.json", dict(masterSha256=hashlib.sha256(source.read_bytes()).hexdigest(),
         width=SIZE[0], height=SIZE[1], pixels=SIZE[0]*SIZE[1], different=count, layers=len(items),
         partialIds=[key for key in prices if key in early]))
    print(f"{len(items)} layers; all {SIZE[0]*SIZE[1]} approved pixels restored")


if __name__ == "__main__":
    main()
