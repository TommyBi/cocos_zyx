from pathlib import Path
import json
dest=Path('output/releases/20261210-beijing-live-r02')
results=json.loads((dest/'production-readback.json').read_bytes())
rev=results['revision']
prev=results['previous']
assert rev=='d3b1993f98af2d593f6d3287bb9f4f8b01aa5c68d553d6088dfa731049259936' and prev=='97efa502b24a4d197b253afbaa26ad62ddd7ba4ad0f3fe27bd05771ac9922b73' and len(results['cities'])==8
assert json.loads((dest/'production-release-record.json').read_bytes())['cityContentRevision']==rev
def insert(file,anchor,new):
    p=Path(file)
    text=p.read_text()
    assert anchor in text,anchor
    if new not in text:p.write_text(text.replace(anchor,new+anchor,1))
def prefix(file,content):
    p=Path(file)
    text=p.read_text()
    if content not in text:p.write_text(content+text)
r='../'+str(dest)
prefix('docs/CHANGELOG.md',f"""## 2026-12-10 · 北京《胡同望国贸》正式开放

足迹新增华北首站北京。第十二稿加入鸟巢、水立方和国贸新老楼群。城市简介为“北京！北京！”，全城点亮后显示两行寄语。门票 50 颗开心豆，20 组装饰共 90 颗，另有 10 组看视频点亮，共 30 星。

测试服和正式服使用同一份八城目录。原七城的配置、客户端和服务端镜像保持不变。[正式服读回]({r}/production-readback.json) · [测试服验收]({r}/staging-accepted.json) · [素材归档]({r}/art-library-receipt.json)

""")
prefix('docs/agent-handoff-phase-a.md',f"""> 2026-12-10 北京正式开放。测试服和正式服使用 `20261210-beijing-live-r02` 的[八城快照]({r}/cities.json)，SHA-256 为 `{rev}`。服务镜像沿用 `20261210-shanghai-live-r05`，本次只更新城市数据与北京资源。下一座城市以线上实际目录为准。[正式服读回]({r}/production-readback.json) · [素材回执]({r}/art-library-receipt.json)

> 如需回退北京，先确认目标环境使用的仍是上述八城快照，再按[城市内容独立发布](footprints-v4-runtime.md#城市内容独立发布)在目标容器内执行 `node /app/src/footprints-release.js rollback {prev}` 恢复七城。保留玩家数据和两版资源，核对公开接口的 `X-Footprints-Revision`、服务状态与环境记录。

""")
insert('docs/footprints-v4-runtime.md','2026-12-10 武汉加入华中路线',f"""2026-12-10 北京加入华北路线。两环境已启用同一份[八城快照]({r}/cities.json)，原七城逐项一致。北京 30 组中 10 组通过视频点亮，入城 50 豆，装饰共 90 豆。已验证 50 个 CDN 文件、旧进度、重复购买和重进。[正式服读回]({r}/production-readback.json) · [测试服验收]({r}/staging-accepted.json)

""")
insert('city/README.md','武汉已于 2026-12-10 正式开放。',f"""北京已于 2026-12-10 正式开放。[制作记录](beijing/README.md) · [正式包读回回执]({r}/art-library-receipt.json)

""")
p=Path('city/README.md')
p.write_text(''.join('| 北京 · 胡同望国贸 | [20261210-r02](beijing/packages/20261210-r02/beijing-20261210-r02.zip) | 第十二稿，含 30 组点亮、10 个视频点、51 处讲解、20 份原稿及补画和 3 则故事。[验收记录](beijing/README.md) |\n' if x.startswith('| 北京 · 胡同望国贸 |') else x for x in p.read_text().splitlines(True)))
v=Path('docs/art-sources/utopia-beijing-20261209/v12')
p=v/'README.md'
p.write_text(p.read_text().replace('2026-12-10 的本地候选稿。按第十一稿上圈出的两个区域调整。第十稿的已归档素材、第十一稿及线上游戏均保持原状。','2026-12-10 正式开放的华北首站。按第十一稿上圈出的两个区域调整。早期版本单独留档。[正式版素材与验收](../../../../city/beijing/README.md) · [51 处讲解](guide.html)'))
from shutil import copyfile
for name in ('results.json','play-small.json','play-large.json','motion-320.json','motion-390.json','preview-check.json'):
    src=dest/({'results.json':'cocos/results.json','preview-check.json':'offline/preview-check.json'}.get(name,name))
    copyfile(src,v/'production/review'/name)
p=Path('city/beijing/README.md')
v='../../'+str(v)
r='../'+r
p.write_text(f"""# 北京 · 胡同望国贸

2026-12-10 正式开放。华北第一站采用第十二稿，简介为“北京！北京！”。沿胡同向远处望，能看见天坛公园、鸟巢、水立方、运河和国贸新老楼群。画面采用艺术合景。

[高清原画]({v}/hutong-to-guomao.png) · [51 处讲解]({v}/guide.html) · [点亮预览]({v}/production/progression/index.html) · [新旧天际线对照]({v}/index.html)

## 20261210-r02 正式版

[素材包 ZIP](packages/20261210-r02/beijing-20261210-r02.zip) · [使用说明](review/20261210-r02/README.md) · [原稿出处](originals/index.json) · [逐项价格](packages/20261210-r02/config/game.json) · [讲解归属](packages/20261210-r02/config/element-owners.json) · [延展故事](stories.json) · [私有 OSS 回执]({r}/art-library-receipt.json)

解压后打开 beijing/index.html 可看标注和试点解锁。51 处讲解中，8 处属于固定底景，43 处关联 30 个点亮组。门票 50 颗开心豆，10 组各 4 颗、10 组各 5 颗，另有 10 组看视频点亮。共 140 颗开心豆，可得 30 星。双击[北京试玩.command](北京试玩.command)可用独立存档和模拟视频本地试玩。

## 上线验收

- [城市入口]({r}/staging-public-caption.png) · [完成寄语]({r}/complete-390.png) · [分享卡]({r}/share-390.jpg)。寄语以服务端配置为准，在“地铁”后换行。
- [320 × 568 顺序点亮]({r}/play-small.json) 与 [390 × 844 换序点亮]({r}/play-large.json) 均覆盖 30 组、分享、重进及新档。[无损复原]({v}/production/review/pixels.json)与母图逐像素一致。[Cocos 合成验收]({r}/cocos/results.json)覆盖空景、26 组、30 组及首页掠影。
- [测试服验收]({r}/staging-accepted.json)使用微信冻结首页分包和 Cocos 网页运行环境。购票、模拟视频回执、全城扣费和重进使用同镜像隔离账号。本次没有微信真机广告实测。
- [正式服读回]({r}/production-readback.json)核对原七城配置、北京文案与价格、全部 50 份 CDN 文件。客户端和服务镜像保持不变。[存档与回退测试]({r}/transition.json)在本地隔离目录进行。

## 历史版本

保留[第十稿本地候选包](packages/20261210-r01/beijing-20261210-r01.zip)、[当时的验收说明](review/20261210-r01/README.md)和[第十一稿](../{v[3:]}/../v11/index.html)。
""")
