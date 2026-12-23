from pathlib import Path
import json
root=Path.cwd()
r=root/'output/releases/20261213-hongkong-live-r01'
status=json.loads((r/'production-readback.json').read_bytes())
final=json.loads((r/'final-public-check.json').read_bytes())
assert len(final)==2 and all(x['revision']==status['revision'] for x in final)
assert status['cdnVerified']==48 and status['priorCitiesIdentical']
def prepend(p,section):
    existing=p.read_text()
    if section.strip() not in existing:p.write_text(section+existing)
def insert(path,needle,additional):
    old=path.read_text()
    if additional.strip() not in old:
        assert needle in old
        path.write_text(old.replace(needle,needle+additional,1))
release='20261213-hongkong-live-r01'
ref='../output/releases/'+release+'/'
links=f'[正式服读回]({ref}production-readback.json) · [测试服验收]({ref}staging-accepted.json) · [素材库回执]({ref}art-library-receipt.json)'
prepend(root/'docs/CHANGELOG.md',f'## 2026-12-13 · 香港《海风吹过相纸》正式开放\n\n港澳台首站香港已开放。沿维港点亮天星小轮、菠萝包和摄影师，共 22 颗足迹星。门票 50 豆，15 处付豆点合计 90 豆，另有 7 处视频点。城市介绍为“饮杯奶茶食个包，乜都过得去”。两服已读回同一份十城目录。{links}\n\n')
prepend(root/'docs/agent-handoff-phase-a.md',f'> 2026-12-13 香港正式开放。两环境使用[十城快照]({ref}cities.json)，SHA-256 为 `{status["revision"]}`。前九城逐项一致，实测旧进度、重复扣费、完整点亮、寄语与分享卡。正式服核验了 48 个 CDN 文件。此前九城快照 `{status["previous"]}` 已备份到各环境发布目录，可按城市内容流程回退。{links}\n\n')
insert(root/'docs/footprints-v4-runtime.md','### 城市内容独立发布\n',f'\n2026-12-13 香港加入港澳台路线，测试服与正式服启用同一份[十城快照]({ref}cities.json)。门票 50 豆，22 组装饰中 15 处付豆、7 处看视频。{links}\n')
p=root/'city/hongkong/README.md'
s=p.read_text().replace('价格与锁位仍为设计提案。','').replace('本机试玩使用此定价，正式开放待试玩确认。','正式服采用试玩版的价格与锁位。').replace('游戏用无损拆件与运行资源将在后续版本归档。','游戏用无损拆件与运行资源见上方正式包。')
p.write_text(s)
insert(p,'# 香港 · 海风吹过相纸\n',f'\n已于 2026 年 12 月 13 日在「足迹 → 港澳台 → 香港」正式开放。门票 50 颗，15 处共 90 颗开心豆，另有 7 处视频点。\n\n[正式素材包](packages/20261213-r01/hongkong-20261213-r01.zip) · [正式服验收](../{ref}production-readback.json) · [素材库回执](../{ref}art-library-receipt.json)\n')
insert(root/'city/README.md','# 足迹城市素材库\n',f'\n香港已于 2026-12-13 正式开放。[制作记录](hongkong/README.md) · [正式包读回回执]({ref}art-library-receipt.json)\n')
insert(root/'city/README.md','| 西安 · 等面的时候 | [20261212-r01](xian/packages/20261212-r01/xian-20261212-r01.zip) | 西北首站 B7 母图、26 组拆件、高清原稿、书包遮挡修复和正式定价 |\n','| 香港 · 海风吹过相纸 | [20261213-r01](hongkong/packages/20261213-r01/hongkong-20261213-r01.zip) | 港澳台首站天星小轮母图，22 组拆件、53 处讲解、3 则故事及正式定价 |\n')
