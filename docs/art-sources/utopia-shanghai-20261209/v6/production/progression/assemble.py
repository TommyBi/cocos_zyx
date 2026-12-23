"""Build cumulative preview layers from registered underpaint and the approved Shanghai master."""
import argparse
import hashlib
import json
from pathlib import Path
import runpy

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent
V6 = ROOT.parents[1]
NAME = 'B-north-bund-after-work.png'
SIZE = (1024, 1536)
PLATES = {'top': (0, 0), 'street': (0, 454), 'bottom': (0, 660),
          'terrace': (0, 660), 'flowerbed': (0, 842), 'hand': (742, 746)}


def write_player_manifest():
    """Use the same lossless layers, purchase order and prices as the city archive."""
    library = runpy.run_path(str(ROOT.parents[5] / 'scripts/city-library.py'))
    game = library['game_config']('shanghai', 'review-candidate')
    layout = json.loads((ROOT.parent / 'runtime/layers/manifest.json').read_text())
    by_id = {item['id']: item for item in layout['unlocks']}
    assert set(by_id) == {offer['id'] for offer in game['offers']}
    layout['unlocks'] = [{**by_id[offer['id']], **offer} for offer in game['offers']]
    for key in ('caption', 'completionQuote', 'entryCost'):
        layout[key] = game[key]
    (ROOT / 'manifest.js').write_text('window.shanghaiProgress = ' +
                                      json.dumps(layout, ensure_ascii=False, indent=2) + ';\n')


def polygon(points, blur):
    shape = Image.new('L', SIZE)
    ImageDraw.Draw(shape).polygon([tuple(map(int, pair.split(','))) for pair in points.split()], fill=255)
    return shape.filter(ImageFilter.GaussianBlur(blur)) if blur else shape


def difference(a, b):
    r, g, blue = ImageChops.difference(a, b).split()
    return ImageChops.lighter(r, ImageChops.lighter(g, blue)).point(lambda n: 255 if n else 0)


def remove(group, restore, box):
    if group == 'after-work-couple':
        restore('bottom','-40,783 177,764 226,700 351,693 404,750 445,766 498,749 590,742 645,772 660,874 739,977 779,1068 774,1141 774,1570 -40,1570',3)
    elif group == 'evening-canopy':
        restore('top','-45,-40 705,-40 670,64 535,174 389,215 272,224 187,226 148,258 99,283 64,314 -45,308',5)
    elif group == 'bund-selfie-couple':
        box('v5',(815,540,1006,884))
        restore('hand','812,813 874,784 881,801 855,820 859,855 817,870 810,842',4)
    elif group == 'lujiazui-trio':
        restore('sunset','797,416 799,240 819,207 824,182 848,194 858,247 860,310 861,415',1.5)
    elif group == 'swfc':
        restore('sunset','858,416 860,160 915,155 918,253 930,296 927,412',1.5)
    elif group == 'shanghai-tower':
        restore('sunset','925,347 928,160 935,40 990,34 1008,198 1028,332',5)
    elif group == 'bund-dome':
        restore('quiet','211,308 214,243 236,210 278,218 286,268 288,342 265,342 240,320',4)
    elif group == 'pudong-glass':
        restore('sunset','464,373 489,332 640,252 670,254 667,335 667,445 471,446',1.5)
    elif group == 'evening-cloud':
        restore('quiet','214,176 334,89 520,63 775,36 1050,0 1050,298 908,317 869,408 780,426 523,418 417,310 307,280 214,268',19)
    elif group == 'bund-running-partners':
        box('v3',(555,530,600,638))
        box('v3',(510,638,600,666))  # long cast shadow to the left
    elif group == 'red-runner':
        box('v3',(600,530,656,666))
        box('v3',(510,666,656,715))
    elif group in ('hydrangea-bed','terrace-hydrangeas'):
        restore('flowerbed','-35,881 64,887 136,947 160,1044 242,1103 325,1191 400,1254 471,1295 541,1372 581,1462 586,1555 -35,1555',4)
    elif group == 'quayside-workers':
        restore('street','338,474 380,478 442,489 472,502 540,500 547,538 546,642 523,744 488,770 404,774 367,708 342,685 340,599',5)
        # All four runners have already been lifted. Continue through the
        # entire bay to the far post, feathering only in water and paving.
        restore('street','467,516 563,512 714,522 736,600 731,714 688,757 627,738 548,705 492,685',7)
    elif group == 'bund-clock':
        restore('quiet','281,355 286,278 296,262 301,254 293,253 293,237 311,230 313,254 323,264 333,288 343,361 318,361',1.6)
    elif group == 'bund-joggers':
        restore('street','521,564 525,548 531,544 528,534 531,526 545,527 548,539 553,549 555,566 552,601 550,629 542,635 528,631 528,614 526,585 529,570',1.2)
    elif group == 'green-runner':
        restore('street','655,619 661,576 676,569 675,547 685,540 705,542 714,556 713,572 728,583 731,622 723,660 709,704 716,754 671,754 674,703 666,663 663,627',2.5)
    elif group == 'bund-pedestrians':
        restore('street','232,472 279,472 287,489 284,564 288,610 240,611 235,582 240,538',3)
    elif group == 'skirt-walker':
        restore('street','281,465 348,467 343,513 342,570 346,652 302,670 285,640 287,571',3)
    elif group == 'cream-dress':
        restore('street','139,467 240,464 244,495 239,547 248,612 217,621 157,589 138,554',3)
    elif group == 'cafe-guests':
        restore('street','-20,464 149,464 154,560 99,571 -20,546',3)
    elif group == 'terrace-snacks':
        restore('street','-40,594 31,589 70,572 111,582 128,605 143,579 187,581 210,605 241,605 266,605 281,605 294,633 309,646 351,677 346,771 -40,771',1)
        restore('terrace','-50,671 46,666 109,674 155,667 210,670 272,665 313,674 347,691 362,760 363,850 326,929 280,949 130,925 95,884 -50,882',4)
        restore('terrace-gap','171,961 192,972 192,982 171,983',.55)
    elif group == 'promenade-grooming-cats':
        box('v3',(799,941,884,1044))
    elif group == 'tuxedo-cat':
        box('v3',(884,941,973,1044))
    elif group == 'distant-boat':
        restore('street','568,460 587,456 631,456 640,481 624,489 563,484',1.5)
    elif group == 'river-glow':
        restore('reflection','706,478 780,474 812,518 817,600 759,589 714,547',8)
    elif group == 'pavilion-lights':
        restore('unlit','-14,363 41,376 137,399 139,474 -14,467',6)
    elif group == 'river-lamps':
        for x,y,w,h in ((842,633,13,19),(456,539,7,11),(376,521,5,8),(349,502,4,6)):
            box('lamp',(x-w,y-h,x+w,y+h))
    elif group == 'oriental-pearl':
        restore('sunset','656,445 655,332 669,260 689,204 701,139 711,69 748,74 747,154 766,242 804,254 803,413 794,444',3)
    elif group == 'bund-ferry':
        restore('street','795,517 853,509 864,490 881,477 907,475 922,460 937,460 941,480 979,481 990,497 1000,532 975,545 833,548 791,536',4)
    else:
        raise ValueError(group)


def assemble(frames):
    master = Image.open(V6 / NAME).convert('RGB')
    assert master.size == SIZE
    plan = json.loads((ROOT.parent/'group-plan.json').read_text())
    digest = hashlib.sha256((V6/NAME).read_bytes()).hexdigest()
    assert plan['imageSha256'] == digest
    # Render the same PNGs as the offline player and Cocos, in paint order.
    # Re-running the removal masks in purchase order gives a different empty scene.
    source = ROOT.parent / 'runtime/layers'
    layout = json.loads((source / 'manifest.json').read_text())
    entries = layout['unlocks']
    assert [e['id'] for e in entries] == [g['id'] for g in sorted(plan['groups'], key=lambda g:g['order'])]
    layers = ROOT / 'layers'
    layers.mkdir(exist_ok=True)
    empty = Image.new('RGB', SIZE)
    for base in layout['bases']:
        empty.paste(Image.open(source / base['file']), (base['x'], base['y']))
    empty.save(layers / 'empty.png')
    if frames:
        frames.mkdir(parents=True, exist_ok=True)
        empty.save(frames / '00.png')
    scene = empty
    changed = []
    for stage, entry in enumerate(entries, 1):
        name = entry['layer']['file']
        (layers / name).write_bytes((source / name).read_bytes())
        previous = scene
        scene = empty.copy()
        for group in sorted(entries[:stage], key=lambda g:g['paintOrder']):
            layer = group['layer']
            tile = Image.open(layers / layer['file'])
            scene.paste(tile, (layer['x'], layer['y']), tile.getchannel('A'))
        changed.append(difference(previous, scene).histogram()[255])
        if frames:
            scene.save(frames / f'{stage:02}.png')
    assert not difference(scene, master).getbbox()
    write_player_manifest()
    (ROOT/'pixel-check.json').write_text(json.dumps(dict(masterSha256=digest,stages=len(entries),
        differentPixelsAtFull=0,changedPixelsPerStep=changed),indent=2)+'\n')

if __name__ == '__main__':
    args=argparse.ArgumentParser()
    args.add_argument('--frames',type=Path)
    args.add_argument('--manifest-only',action='store_true')
    options = args.parse_args()
    if options.manifest_only:
        write_player_manifest()
    else:
        assemble(options.frames)
