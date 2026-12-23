"""Solve the two overlapping sprites against four registered views of the fingers."""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter


def separate_hand(scene, sprites, master, previous, rear_plate, over):
    bounds = (802, 772, 876, 865)
    x,y,r,b = bounds
    floor = scene[y:b,x:r]
    def region(key):
        layer, tile = sprites[key]
        return tile[y-layer['y']:b-layer['y'],x-layer['x']:r-layer['x']]
    front = region('after-work-couple')
    rear = region('bund-selfie-couple')
    # Constrain the four views only on the small physical overlap.
    mask = Image.new('L', (r-x,b-y))
    ImageDraw.Draw(mask).polygon([(-1,45),(20,30),(62,13),(77,10),(79,29),
                                  (47,48),(53,57),(44,86),(3,87),(-3,68)],fill=255)
    weight = np.asarray(mask.filter(ImageFilter.GaussianBlur(2)))[:,:,None] / 255
    next_rear = over(rear,floor)
    def target(reference, current):
        return np.rint(weight*np.asarray(reference.crop(bounds)) + (1-weight)*current).astype(np.int32)
    a = np.asarray(master.crop(bounds)).astype(np.int32)
    b_only = target(previous,over(front,floor))
    c_goal = target(rear_plate,next_rear)
    d_goal = floor.astype(np.int32)
    # For each possible 8-bit alpha, invert the same rounded blend as Cocos.
    # Keep the clean pavement fixed and choose the closest single-pair views.
    best = np.full(floor.shape[:2], np.inf)
    for opacity in range(256):
        t = 255-opacity
        if opacity == 255:
            valid = np.ones(floor.shape[:2],bool)
            pigment, c, d = a,c_goal,d_goal
        elif opacity == 0:
            valid = np.ones(floor.shape[:2],bool)
            pigment,c,d = b_only,a,d_goal
        else:
            lo = np.maximum(0,(255*a-127-255*t+opacity-1)//opacity)
            hi = np.minimum(255,(255*a+127)//opacity)
            pigment = np.clip(np.rint((255*(a+b_only)-t*(c_goal+d_goal))/(2*opacity)),lo,hi).astype(np.int32)
            def under(visible):
                return np.clip((255*visible-opacity*pigment+t//2)//t,0,255)
            c,d = under(a),d_goal
            valid = np.all(lo<=hi,axis=2)
        only_front = (opacity*pigment+t*d_goal+127)//255
        score = np.sum((c-c_goal)**2+(only_front-b_only)**2,axis=2)
        use = (weight[:,:,0]>0) & valid & (score < best)
        best[use] = score[use]
        front[use,:3] = pigment[use]
        front[use,3] = opacity
        rear[use,:3] = c[use]
        rear[use,3] = 255
        floor[use] = d[use]
    area = weight[:,:,0]>0
    assert np.array_equal(floor, d_goal)
    assert np.array_equal(over(front,over(rear,floor))[area], a[area])
