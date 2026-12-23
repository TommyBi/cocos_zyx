"""Rebuild the Guiyang preview from its locked master and registered underpaint."""
import argparse
import hashlib
import json
import runpy
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent
V5 = ROOT.parents[1]
LAYERS = ROOT / "layers"
shared = runpy.run_path(str(V5.parents[1] / "utopia-chengdu-20261201-new/production/assemble.py"))
over, peel = shared["over"], shared["peel"]


def matte(size, spec):
    mask = Image.new("L", size)
    pen = ImageDraw.Draw(mask)
    dy = spec["offset"]
    for field, value in (("polys", 255), ("holes", 0)):
        for outline in spec.get(field, []):
            pairs = [tuple(map(int, xy.split(","))) for xy in outline.split()]
            pen.polygon([(x, y + dy) for x, y in pairs], fill=value)
    for x, y, rx, ry in spec.get("ellipses", []):
        pen.ellipse((x-rx, dy+y-ry, x+rx, dy+y+ry), fill=255)
    return mask.filter(ImageFilter.GaussianBlur(spec["feather"])) if spec["feather"] else mask


def save_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n")


def main(frames):
    source = V5 / "D-gaopo-miao-attire.png"
    master = Image.open(source).convert("RGB")
    plan = json.loads((ROOT.parent / "group-plan.json").read_text())
    digest = hashlib.sha256(source.read_bytes()).hexdigest()
    assert digest == plan["imageSha256"]
    groups = sorted(plan["groups"], key=lambda g: g["order"])
    specs = json.loads((ROOT / "contours.json").read_text())
    plates = {p.stem.removeprefix("clean-"): Image.open(p).convert("RGB") for p in (ROOT / "plates").glob("clean-*.png")}
    before = Image.open(V5.parent / "v2/D-hillside-sketch-v2.png").convert("RGB")
    plates["beforeBridges"] = before
    bridge_changes = np.any(np.asarray(before) != np.asarray(master), axis=2)
    scene = np.array(master)
    w, h = master.size
    LAYERS.mkdir(exist_ok=True)
    entries, tiles = {}, {}
    for g in sorted(groups, key=lambda g: -g["paintOrder"]):
        key = g["id"]
        spec = specs[key]
        mask = matte(master.size, spec)
        if spec["plate"] == "beforeBridges":
            mask = Image.fromarray(np.asarray(mask) * bridge_changes)
        elif key == "yachi-bridge":
            mask = Image.fromarray(np.asarray(mask) * ~bridge_changes)
        x, y, r, b = mask.getbbox()
        x, y, r, b = max(0, x-2), max(0, y-2), min(w, r+2), min(h, b+2)
        target = plates[spec["plate"]].crop((x, y-spec["offset"], r, b-spec["offset"]))
        sprite, scene[y:b, x:r] = peel(scene[y:b, x:r], np.asarray(target), np.asarray(mask.crop((x,y,r,b))))
        tiles[key] = sprite
        name = f"{key}.png"
        Image.fromarray(sprite).save(LAYERS / name)
        entries[key] = {attr: g[attr] for attr in ("id", "label", "marker", "paintOrder")}
        entries[key]["layer"] = dict(file=name, x=x, y=y, width=r-x, height=b-y)
    empty = Image.fromarray(scene)
    bases = []
    for i, (top, bottom) in enumerate(((0,h//2), (h//2,h)), 1):
        name = f"base-{i}.png"
        empty.crop((0,top,w,bottom)).save(LAYERS/name)
        bases.append(dict(file=name, x=0, y=top, width=w, height=bottom-top))
    unlocks = [entries[g["id"]] for g in groups]
    manifest = dict(title="把贵阳画进本子里", canvas=dict(width=w,height=h),
                    windowCrop=dict(x=46,y=347,width=848,height=544,pixelWidth=440,pixelHeight=282),
                    bases=bases, unlocks=unlocks)
    save_json(LAYERS / "manifest.json", manifest)
    (ROOT / "manifest.js").write_text("window.guiyangProgress = " + json.dumps(manifest,ensure_ascii=False) + ";\n")
    counts = []
    previous = None
    if frames:
        frames.mkdir(exist_ok=True,parents=True)
    for n in range(len(groups)+1):
        canvas = scene.copy()
        for g in sorted(unlocks[:n], key=lambda g: g["paintOrder"]):
            layer = g["layer"]
            x, y = layer["x"], layer["y"]
            region = canvas[y:y+layer["height"], x:x+layer["width"]]
            region[:] = over(tiles[g["id"]], region)
        if previous is not None:
            count = int(np.any(canvas != previous, axis=2).sum())
            assert count > 0
            counts.append(count)
        previous = canvas
        if frames:
            Image.fromarray(canvas).save(frames / f"{n:02}.png")
    assert np.array_equal(canvas, np.asarray(master))
    save_json(ROOT / "pixel-check.json", dict(masterSha256=digest,width=w,height=h,
              stages=len(counts),differentPixelsAtFull=0,changedPixelsPerStep=counts))
    print(f"{len(counts)} unlocks verified; {w*h} exact final pixels")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--frames", type=Path)
    main(parser.parse_args().frames)
