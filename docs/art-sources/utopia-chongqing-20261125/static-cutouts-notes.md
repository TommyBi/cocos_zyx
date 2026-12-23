# 重庆足迹静态拆件

2026-11-27 以 [已确认母图](./chaotianmen-dusk-matte-local-v6.png) 为基准。原画 1882 × 3344。天空、岸线、固定街巷结构和部分常亮路灯留在底图。48 个可解锁点包括来福士、东水门大桥、船只、码头、店铺、灯笼、车辆、行人和小猫。候车亭与三位候车人作为一组，公交站牌单独解锁。

- 先用内置 ImageGen 补画八块背景，再按 [选区坐标](./static-cutouts.json) 合成两张无损底图。新增的最左侧人行道边缘从补画后路面延展以清理手提包和人物阴影。
- 每个透明 PNG 放回它在母图的位置。所有原图像素在任一裁片或底图中都只需要绘制一次。生成脚本重新读回实际输出的 PNG，校验全解锁图和母图的 RGB 完全一致。
- 早期静态试玩按 [无损拆件清单](../../../server/src/footprints-art/chongqing-static-v2/manifest.json) 定位图层与小锁，当时每项 10 颗开心豆。现行逐件价格与运行资源使用 [V4 规范](../../footprints-v4-runtime.md#查看和调整价格)。
- 用 `node scripts/split-chongqing-static.js <补画图目录>` 重建资源。补画目录使用与坐标清单匹配的 `*-clean.png` 尺寸。原始街道路面补画为 1310 × 1050，重建时其左侧镜像延展 100 像素。

## sky

原始裁片 1320 × 960，左上角原图坐标 (562, 0)。

```text
Image 1 is an exact crop of the approved 2D hand-painted Chongqing game illustration which will be inpainted as a background under movable original artwork. Return that EXACT original crop, position, aspect ratio and camera. Retain all architectural edges and depth, original color values and hand-painted paper grain, natural thin strokes, evening time, soft matte Japanese anime style. Restore the hidden lines using existing perspective. No new characters, vehicles, signage or objects. Preserve everything except the precise subjects requested to be erased. No borders, labels, gloss, clay, photorealism, 3D or global color grade.
Remove the entirety of the very large sky-spanning canopy of yellow/olive leaves and brown branches entering from the TOP AND RIGHT edge (only that one foreground tree). Replace the covered parts of the sky with a seamlessly consistent twilight periwinkle/lavender sky of exactly matching colors and paper grain, with a few soft dusk cloud traces only as needed to match the original nearby sky. Preserve the LEFT patch of dark foliage and building as an untouched silhouette. Separately erase the small airplane at mid-lower center and the suspended red cable car (including its small carriage hanger and wheels). Retain the exact fine fixed diagonal overhead wires, clean and aligned through where the hanger was. Retain skyline tower tips, eaves at right, clouds that were already visible and all else.
```

## river

原始裁片 982 × 1000，左上角原图坐标 (900, 840)。

```text
Image 1 is an exact crop of the approved 2D hand-painted Chongqing game illustration which will be inpainted as a background under movable original artwork. Return that EXACT original crop, position, aspect ratio and camera. Retain all architectural edges and depth, original color values and hand-painted paper grain, natural thin strokes, evening time, soft matte Japanese anime style. Restore the hidden lines using existing perspective. No new characters, vehicles, signage or objects. Preserve everything except the precise subjects requested to be erased. No borders, labels, gloss, clay, photorealism, 3D or global color grade.
Remove just the following distinct illustrated foreground pairs/entities. (1) The large Raffles towers and sky deck at top left: continue the current distant blue skyline at a lower, receding height with lively but muted generic distant blue city silhouettes; keep the existing dense golden riverfront houses intact. (2) The long orange-red suspension-truss bridge and both pale tall spindle pylons at middle/right, including cables and obvious immediate reflections that belong only to the two pylons. Reconstruct the blue skyline, water and dark hills behind its original geometry. Preserve right facade and golden riverfront buildings to the left. (3) The cream three-deck cruise ferry at lower left, with puff of smoke and wake and isolated reflection immediately beneath it. (4) The thin long blue cargo boat at lower mid-right, including its own immediate shadow. (5) The covered blue-roof / ochre-framed jetty structure starting at bottom left at stairs and going midway across the lower water. Reconstruct only coherent blue water and softly spaced golden existing waterfront reflections, keeping sloping foreground walls, stairs, the black/bronze rails at the near edge, and any foreground lamps. (6) The small cream boat just to the right of the jetty. Preserve other lights, any nearby leaves, buildings, far barge-free water; matches the original levels.
```

## wall

原始裁片 800 × 800，左上角原图坐标 (0, 610)。

```text
Image 1 is an exact crop of the approved 2D hand-painted Chongqing game illustration which will be inpainted as a background under movable original artwork. Return that EXACT original crop, position, aspect ratio and camera. Retain all architectural edges and depth, original color values and hand-painted paper grain, natural thin strokes, evening time, soft matte Japanese anime style. Restore the hidden lines using existing perspective. No new characters, vehicles, signage or objects. Preserve everything except the precise subjects requested to be erased. No borders, labels, gloss, clay, photorealism, 3D or global color grade.
Remove the 3 large hanging cloths (pink, periwinkle and violet) suspended on the main upper balcony and the 2 smaller hanging cloth pieces cropped at the very top. Continue the existing rail and wood window panels at their exact places, do not remove the railing. Remove only the big hanging pink-flowered central climbing vine, the one below the balcony cascading down the right side of the masonry and next to the stair near its lower half. Restore natural mauve stone blocks with matching perspective and mortar, and leave the adjacent coarse green ivy in the far left and large wall lamp exactly as painted. Keep same balconies, stair pedestrians and architecture.
```

## stairs

原始裁片 660 × 920，左上角原图坐标 (455, 1060)。

```text
Image 1 is an exact crop of the approved 2D hand-painted Chongqing game illustration which will be inpainted as a background under movable original artwork. Return that EXACT original crop, position, aspect ratio and camera. Retain all architectural edges and depth, original color values and hand-painted paper grain, natural thin strokes, evening time, soft matte Japanese anime style. Restore the hidden lines using existing perspective. No new characters, vehicles, signage or objects. Preserve everything except the precise subjects requested to be erased. No borders, labels, gloss, clay, photorealism, 3D or global color grade.
Erase five independent items fully: upper light-dressed person on the high stair, the upper orange-backpack boy wearing black trousers, the woman in red skirt livestreaming on the steps WITH her phone stand, ring-light tripod and each piece of gear, the lower orange-shirt man with navy backpack, and the small cream transit wayfinding panel WITH its dark slim pole on the lower platform. Remove corresponding object shadows only. Rebuild clear stone tread lines and mortar aligned precisely across the original surface. Preserve the precise true slope, stair nosings, brass/pink rail posts, side foliage, tiles and store. The long, broad stair remains intact, including the corner landing and new lower stairs.
```

## shop

原始裁片 900 × 920，左上角原图坐标 (57, 1360)。

```text
Image 1 is an exact crop of the approved 2D hand-painted Chongqing game illustration which will be inpainted as a background under movable original artwork. Return that EXACT original crop, position, aspect ratio and camera. Retain all architectural edges and depth, original color values and hand-painted paper grain, natural thin strokes, evening time, soft matte Japanese anime style. Restore the hidden lines using existing perspective. No new characters, vehicles, signage or objects. Preserve everything except the precise subjects requested to be erased. No borders, labels, gloss, clay, photorealism, 3D or global color grade.
This is the same crop and viewpoint of a two-level Chinese hotpot shop. Keep every architectural roofline, pillars, mullions, wooden rails, fixed warm lamp and under-eave details. Empty only these decorative elements: the rooftop pair of cats (restore roof tiles and their alignment), all six groups of diners with their stools, tables, food/pots and rising steam (restore empty amber rooms behind railing, original window frames, open shop floor), the large rectangular main red shop name board (continue the row of dark carved wooden storefront beam behind it) and hanging two red side menu boards with their thin bracket (wall behind them). Erase all six red round paper lanterns and their strings or tassels, preserving fixed interior amber lights and original underlying posts. Remove the two separate pink flower-pot groups at bottom, keeping paving and step edges. Remove the little three-level round rack of dishes at right by the wall. Keep the rest entirely stable. No other objects, no text.
```

## street

原始裁片 1310 × 1050，左上角原图坐标 (100, 1760)。

```text
Image 1 is an exact crop of the approved 2D hand-painted Chongqing game illustration which will be inpainted as a background under movable original artwork. Return that EXACT original crop, position, aspect ratio and camera. Retain all architectural edges and depth, original color values and hand-painted paper grain, natural thin strokes, evening time, soft matte Japanese anime style. Restore the hidden lines using existing perspective. No new characters, vehicles, signage or objects. Preserve everything except the precise subjects requested to be erased. No borders, labels, gloss, clay, photorealism, 3D or global color grade.
Erase only the following subjects and their true contact shadows in an exact stationary crop: small orange double-decker in the far roadway bend, blue rear-facing passenger car at middle-right, single motorcycle plus rider in middle-left lane, single yellow bicycle plus its long-haired rider in middle-right lane; two separate little pairs of walkers on left inner-bend sidewalk (far yellow-and-blue pair and nearer muted blue/purple pair), arm-in-arm couple on left bottom sidewalk, single office man with a brown briefcase stepping away on far left. Preserve the large yellow taxi entering bottom edge EXACTLY. Reconstruct existing dusk gray-violet asphalt and keep the centered dashed markings all in the original perspective, adding a little portion of the same line only if uncovered by the blue car. Do not remove terraces, lamps, existing furniture, stair rail, pavement boundary, restaurant, road posts, plants or sidewalks. Reveal clean coherent pink masonry joint and ground texture exactly matching the illustration.
```

## taxi

原始裁片 650 × 600，左上角原图坐标 (218, 2485)。

```text
Image 1 is an exact crop of the approved 2D hand-painted Chongqing game illustration which will be inpainted as a background under movable original artwork. Return that EXACT original crop, position, aspect ratio and camera. Retain all architectural edges and depth, original color values and hand-painted paper grain, natural thin strokes, evening time, soft matte Japanese anime style. Restore the hidden lines using existing perspective. No new characters, vehicles, signage or objects. Preserve everything except the precise subjects requested to be erased. No borders, labels, gloss, clay, photorealism, 3D or global color grade.
Remove only the large yellow foreground taxi including the TAXI roof sign, both mirrors, wheels and its soft cast shadow. Restore empty dusk gray-purple asphalt under its entire silhouette matching original paper texture, value and S-bend perspective. Existing rail with its posts, sidewalk, adjacent road curve/divider, barely visible office man at left and motorcycle at top stay exactly as shown. There is no lane marking behind the body except if matching visible continuation. Preserve all framing.
```

## right

原始裁片 535 × 1270，左上角原图坐标 (1347, 1695)。

```text
Image 1 is an exact crop of the approved 2D hand-painted Chongqing game illustration which will be inpainted as a background under movable original artwork. Return that EXACT original crop, position, aspect ratio and camera. Retain all architectural edges and depth, original color values and hand-painted paper grain, natural thin strokes, evening time, soft matte Japanese anime style. Restore the hidden lines using existing perspective. No new characters, vehicles, signage or objects. Preserve everything except the precise subjects requested to be erased. No borders, labels, gloss, clay, photorealism, 3D or global color grade.
Erase the distinct movable elements from this fixed crop, leaving a quiet continuous dusty pink street. (1) Erase the dark metal covered shelter, its wooden bench and all three seated people with their shadows, and the nearby blue square bus stop sign with its pole. Reconstruct the rose stone wall behind the shelter and pink pavement under it, precisely matching seams and keeping the dark vertical rain pipe to the right. Keep the railing, fixed streetlamp on left and exact curb. (2) Erase only the family standing to left of shelter, including both adults, stroller and child and their shadows. (3) Erase the two women with camera and ice cream standing at center, and the small orange-white seated cat to their right. (4) Erase only the two backpack students in the foreground and both of their cast shadows. (5) Erase the large blooming potted bush which enters from the right edge in the lower third, including the terracotta pot; maintain the pavement seams and exact perspective behind it. Keep the other fixed flowers and ivy climbing the right wall high above. Preserve original image bounds and all other elements exactly.
```

