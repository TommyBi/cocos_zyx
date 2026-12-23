# 武汉 E3 点亮预览

[逐步点亮 30 处](index.html) · [回到 48 处标注](../../index.html)

网页直接读取 `../runtime/layers/` 和 `../runtime/manifest.js`。支持暂停、拖动、标出位置、逐件独显、母女与茶桌合看。视频点仅标注观看要求。实际 Cocos 试玩由本地服务模拟观看完成。

从仓库根目录依次执行本目录的 `node assemble.cjs`、上级 runtime 目录的 `node export.cjs` 和 `node expand.cjs` 时，需为脚本传入相对于仓库根目录的路径。前两步以 `group-plan-12.json` 复原既有 12 组遮挡，写入本目录的 layers 和 runtime/original。最后一步按 `group-plan.json` 与 `regions.json` 将其余景物单独分层，输出 30 组。脚本使用 Node、pngjs 与 FFmpeg。

补画河岸和坡地的两张原稿分别为 [river-quiet](plates/river-quiet.png) 和 [slope-quiet](plates/slope-quiet.png)。以 E3 的两块空景为参考，由 ImageGen 分别补全山水和无人的台阶。配准到 941 × 836 后在江面接合，保留楼院下方的林坡。相邻透明层各自负责一件主体，后层在与前层接触处多保留一像素同色边，避免缩放采样露出底景。

[全亮像素核对](../runtime/pixel-check.json) · [浏览器逐步检查](preview-check.json)

## 局部补画依据

### upper

Produce a clean background plate of the attached EXACT Wuhan artwork upper region. Preserve the perspective, crop, matching exact position of city buildings, shores, river and tree details; fixed camera. Erase the following subjects completely including their own reflections, filling their silhouettes in place: top left overhanging orange maple AND its branches -> clear blue sky; plane and white contrail -> sky; red swallow kite including string and tails -> sky / hills / water; old yellow roof pagoda on far upper RIGHT hill -> trees on that hill; whole horizontal steel river bridge across the middle including piers, land approach viaduct, left bridgehead towers and their reflections -> the wide open river or matching shoreline behind each; red-and-green pavilion alone on lower LEFT peninsula -> matching trees; white ferry and its V-shaped white wake near bottom left -> smooth water matching adjacent strokes; solitary dark narrow low boat just below bridge at mid-right -> water. Preserve bright shoreline facades, water wall, river islets, winding far Y fork, natural water flow and warm direction of sunlight. Leave no faint silhouette of bridge. No replacement ships, bridges or landmarks, no objects in sky. Natural fine paper drawing same as original. No shift in geometry.

### empty-foreground

Create a meticulously registered EMPTY scenery underpainting for this exact game background crop. LOCK same camera, no zoom, same framing and coordinates. Keep foreground grass slope, its fallen orange leaves and manicured stone steps, central horizontal stone landing and shallow puddle as a STILL simple wet patch without rings or splashes. Keep the large tree trunk, near-right canopy of pergola, red flowering hedge, border, pillars, railing, background river and all topographic edges. REMOVE ALL PEOPLE in this crop near and far and their personal shadows, gear and reflections. Remove father AND boy, ALL strings / reels, mother AND daughter and both sets of shoes, all water droplets; fill the standing area with identically lit grass or flat paving respectively. Remove central descending stair walker. Remove entire little pale parasol and its tea table, seats and tiny seated patrons, restore the path. Remove ALL tables, chairs, plates, crayfish pot, steam, serving cart and seats at the right including distant seated customers. KEEP fixed permanent awning framework above the unoccupied right-hand terrace. Reconstruct the level empty paved seating area and the raised flowerbeds correctly, keep stone risers and walking route. The foreground should feel like the exact same hillside at a quiet time before anyone came, in matching golden autumn light. No ghostly figures, no replacement benches or objects or people. Preserve alignment, gouache paper/stroke style, no lettering.

### without-family

In this exact square-ish crop keep the existing busy tea terrace at right, crayfish pot, BIG black stove and its LEGS, the green-shirt man lifting camera, all diners, chairs, rear little parasol table, distant walkers, steps, handrails, original left boat and city fixed in position. Remove ONLY these 4 foreground family characters: father at far left raising hands, orange-hoodie running boy with spool, crouching mother in lilac skirt and small red-boot girl kicking water. Erase the kite string. Restore the grass that was behind father and son; restore a clear horizontal paved platform with a small calm rain puddle where mother and daughter stood, remove splashes, all their reflections & contact shadows. Reconstruct accurately where they covered the right-hand dining furniture behind them: full feet of stove and the nearest chairs. Do not add any new objects in foreground or more people. Match exactly the E3 paper gouache stroke and original frame geometry, frozen camera. Do NOT remove the crayfish pot or turn food into soup. Make a background plate for layer extraction, keeping contents aligned (no scaling) and continuous surfaces.
