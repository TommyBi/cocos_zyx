# 上海《在武康路遇见你》· C 主稿精修

2026-12-09，按当时选定的第三轮 C 稿完成四处增绘，沿用其无字 PNG 的 1024 × 1536 画幅与街角构图。用户随后改选[第三轮 B 稿](../v3/B-north-bund-after-work.png)，此页保留 C 稿精修记录。

[全尺寸无损 PNG](C-wukang-date.png) · [390 像素宽预览](phone-390.png) · [四处增绘前后对照](four-details.jpg)

| 元素 | 画面与取景 | 高清局部原画 |
| --- | --- | --- |
| 糕点店咖啡座 | 一位艺术家低头写生，同伴端起咖啡，桌上还有蝴蝶酥。用后方拍楼人的头部、近处读书人的座面以及前景摄影者的脚底比较景深，在原画中定位椅脚与桌脚。 | [咖啡座](originals/pastry-shop-artists.png) |
| 武康大楼顶层 | 弧形阳台的双扇门开启，白衣女子站在栏杆内。人物依门洞高度缩配，手和上身高出栏杆，栏杆遮住腰部。 | [顶层阳台](originals/wukang-top-balcony.png) |
| 上海英伦出租车 | 香槟金 TX4 沿路缘内侧驶来，圆灯、直瀑式格栅和车顶灯是识别点。车型作为上海街头记忆入画。[上海首批英伦 TX4 运营报道](https://www.whb.cn/zhuzhan/kandian/20141011/16491.html) | [香槟金出租车](originals/shanghai-tx4-taxi.png) |
| 陆家嘴三件套 | 在武康大楼左侧的树隙中扩大三塔，分别画出金茂大厦逐层收分的塔冠、环球金融中心的梯形开口和上海中心的旋转外形。东方明珠缩小，给三塔留出轮廓。这是组合取景。 | [三塔](originals/lujiazui-three-towers.png) |

## 画质与来源

在四张裁片上使用内置 ImageGen，保留原始高清输出。把补画配准到 C 稿原坐标，以局部蒙版叠回。对最终 PNG 与第三轮 C 稿解码后的 RGBA 逐像素比较，1,572,864 个像素中有 107,474 个发生变化，93.17% 完全一致。四个增绘区域以外的变化像素为 0。检查了原尺寸细节与 390 像素宽整图；阳台人物在手机尺寸上主要靠白衣与深门洞辨认。

[稳定元素 ID、原始尺寸、SHA-256 与差异记录](source-index.json)

## 局部绘制提示词

各稿共用要求是按输入裁片保留取景、视角、边界、光向、配色与手绘线条，局部回贴原位。以下为各主体具体指令。

### pastry-shop-artists

Frame shows a bakery's paved sidewalk in spring in Shanghai. ADD exactly TWO distinct fashionable adult Chinese artists at ONE tiny dark-green round French-style sidewalk café table at the center of this patch, facing each other diagonally, both entirely on the sidewalk on the RIGHT side of the yellow curb line and behind the foreground flowers. At LEFT a handsome man with swept hair in an indigo artist's overshirt, seated in side profile on a compact bentwood chair, a small sketchbook open on his knee. At RIGHT a beautiful woman with cropped black hair, vermilion scarf and cream linen blouse, dressed differently from him, seated on separate bentwood chair, lifting a small porcelain demitasse to her lips and looking at his drawing. One additional real small espresso cup and a palmier on the tabletop. Physically legible limbs, relaxed eyes, hands holding objects, feet and chair legs resting on paving in dappled shadow. Composition: the ENTIRE group including their chairs and cast shadows fits the interior central 65 percent of the image horizontally, and middle 70 percent vertically, with a wide border of the supplied pavement around it, leaving edge people, bollard, yellow skirt and flowers intact. The visible partial figures and shoes on the edges belong to larger existing characters, do not draw extra people there or complete these fragments. No canopy, extra kiosk or architectural changes. The artists need natural scale appropriate for adults sitting closer than the standing pair whose feet are at the top edge of the crop.

### wukang-top-balcony

Highest balcony in the rounded red-brick prow of Shanghai Wukang Mansion. OPEN the original center tall glazed French doors in place, panes in dark timber leaves swung inward with a gently dark interior. Add ONE lovely young adult Shanghainese woman in a simple warm ivory blouse, soft dark hair over one shoulder, quietly stepping from the open doorway onto the INSIDE of that very balcony and enjoying the morning. Her head must fit under original door header, her face and gestures subtly detailed; her shoulders about half the width of the central opening. She is visible above waist-high iron railing, which passes IN FRONT OF her waist in correct perspective. One hand rests lightly on the top rail near existing greenery, fingers softly curled. Her body stands on balcony floor behind ironwork. Same original small scale, don't enlarge or restructure building, retain curvature of ironwork, brick, roofline, stone cornices and all leaves outside doorway. Original big foreground couple in other parts of master will stay dominant.

### shanghai-tx4-taxi

Street traffic detail. Add ONE recognizable Shanghai champagne-gold TX4 London-style taxi, with distinctive tall rounded cab roof, upright cabin, round separate headlamps flanking upright vertical chrome grille, short bonnet, small streamlined illuminated taxi roof light. A modest historically Shanghai cab, no luxury badges, dark tires planted on asphalt and short contact shadow. Coming slowly toward viewer angled slightly to viewer's LEFT in the right-hand traffic lane that occupies the center of this patch, tires on road to LEFT of diagonal yellow kerb at lower right. Place the vehicle body in the central part of crop x~18%-85%, y~24%-69%, its wheels approximately level with or just behind crosswalk, shadow below. Correct scale, complete silhouette, solid bumper and wheels, driver dimly seen. Preserve pedestrian standing on far pavement, near foreground brown handbag at left edge, iron bollard at bottom right which is closer, sidewalk, road markings, delicate warm painted lighting. No repetition of people or cars. Remain inside the crop boundaries.

### lujiazui-three-towers

Retain the exact overhanging trees, Wukang Mansion right edge, left dark awning tip and close flowers and tree crowns, and keep small DISTANT Oriental Pearl tower near the lower left. Replace the remaining pale generic high-rises in the open space between trees with a larger, accurate Lujiazui THREE-TOWER group, precise individually legible monument silhouettes. THREE clearly DIFFERENT and separated buildings all visible from base (behind the trees and small roofs at bottom) to crown in center-right of crop. 1. Jin Mao Tower with a REAL visibly stepped stainless-steel art-deco PAGODA spire, many diminishing tiers, silver-blue, in front and toward middle left, enough width to recognize. 2. SWFC Shanghai World Financial Center with crisp trapezoidal OPEN cutout near its broad squared blue top, slightly taller, toward middle. 3. SHANGHAI TOWER tallest at center-right, unmistakable twisting asymmetric tapered glass cylindrical form with layered spiral ribs and offset curved crown; tall enough to meet or tuck behind dangling leaves in upper quarter, TOP clearly readable against sky. At original positions approximately enlarge the trio by one third with stronger but atmospheric periwinkle and slate-blue contrasts. Harmonize as distant painted architecture on a bright spring day, no photoreal cut-and-paste. Their feet remain hidden behind close greenery and rooftops. No extra copies. Preserve original trees and edges. No huge up-close needle tower.
