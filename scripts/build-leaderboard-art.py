#!/usr/bin/env python3
"""Pack the leaderboard title, travel portrait and three awards, preserving Cocos UUIDs."""
import json
from pathlib import Path
import uuid
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'docs/art-sources/leaderboard-v2'
TARGET = ROOT / 'assets/bundles/home/images/leaderboard'
TRAVEL = ROOT / 'docs/art-sources/travel-portrait-20261205'
PORTRAIT = ROOT / 'assets/bundles/game/images/formal/travel_portrait.png'
FILTER = Image.Resampling.LANCZOS


def assets():
    yield TARGET / 'title_v2.png', Image.open(SOURCE / 'title-source.png').convert('RGBA').resize((840, 280), FILTER)

    # Keep enough ribbon height for three digits even on the smallest rival portrait.
    original = Image.open(TRAVEL / 'portrait-source.png').convert('RGBA')
    frame = Image.new('RGBA', (240, 272))
    frame.paste(original.crop((25, 41, 1221, 955)).resize((240, 192), FILTER), (0, 0))
    frame.paste(original.crop((25, 955, 1221, 1247)).resize((240, 80), FILTER), (0, 192))
    # The main game and the friends canvas each carry this PNG. Keep the original
    # pixel dimensions and encode the warm wood and paper tones with a palette.
    yield PORTRAIT, frame.quantize(colors=256, method=Image.Quantize.FASTOCTREE)

    stages = Image.open(TRAVEL / 'stages-source.png').convert('RGBA')
    medals = Image.open(TRAVEL / 'medals-source.png').convert('RGBA')
    for i, metal in enumerate(('gold', 'silver', 'bronze')):
        x = i * 732
        # Give the player's name a clear line above the crown and flower motifs.
        stage = Image.new('RGBA', (384, 233))
        for y0, y1, dest_y, height in [(184, 452, 0, 145), (452, 501, 145, 55), (501, 609, 200, 33)]:
            strip = stages.crop((x, y0, x + 708, y1))
            stage.paste(strip.resize((384, height), FILTER), (0, dest_y))
        x = i * 724 + 53
        medal = medals.crop((x, 0, x + 618, 724)).resize((84, 98), FILTER)
        yield TARGET / f'award_{metal}.png', stage
        yield TARGET / f'medal_{metal}.png', medal



def write_json(path, data):
    path.write_text(json.dumps(data, indent=2) + '\n')


def main():
    TARGET.mkdir(exist_ok=True)
    folder_meta = Path(str(TARGET) + '.meta')
    if not folder_meta.exists():
        meta = json.loads((TARGET.parent.with_suffix('.meta')).read_text())
        meta['uuid'] = str(uuid.uuid4())
        write_json(folder_meta, meta)
    total = 0
    for output, image in assets():
        name, size = output.stem, image.size
        image.save(output, optimize=True, compress_level=9)
        meta_path = Path(str(output) + '.meta')
        if meta_path.exists():
            meta = json.loads(meta_path.read_text())
            frame = meta['subMetas'][name]
        else:
            meta = json.loads((TARGET.parent / 'home_title_logo_v1.png.meta').read_text())
            meta['uuid'] = str(uuid.uuid4())
            frame = next(iter(meta['subMetas'].values()))
            frame['uuid'] = str(uuid.uuid4())
        meta.update(width=size[0], height=size[1], packable=False)
        frame.update(rawTextureUuid=meta['uuid'], trimType='custom', offsetX=0, offsetY=0,
                     trimX=0, trimY=0, width=size[0], height=size[1], rawWidth=size[0], rawHeight=size[1])
        meta['subMetas'] = {name: frame}
        write_json(meta_path, meta)
        total += output.stat().st_size
    print(f'Leaderboard and portrait assets: {total / 1024:.1f} KiB')


if __name__ == '__main__':
    main()
