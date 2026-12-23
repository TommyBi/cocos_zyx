from pathlib import Path
import json, hashlib, os, re, tempfile, datetime
root=Path.cwd()
ev=root/'output/releases/20261203-staging-kunming-review-02'; stage=ev/'staging'; version='2026.12.03.02'
def get(p):return json.loads(p.read_text())
def save(p,obj):
 b=json.dumps(obj,ensure_ascii=False,indent=2)+'\n'
 h=tempfile.NamedTemporaryFile(mode='w',dir=p.parent,delete=False);h.write(b);h.flush();os.fsync(h.fileno());h.close();os.replace(h.name,p)
s=get(stage/'staging-release-record.json')
prod=get(root/'output/current-production-release.json');prev=get(ev/'previous-wechat-release.json')
a=get(ev/'artifact-postupload-verified.json');gate=get(ev/'frozen-compiled-routing.json')
log=(ev/'wechat-release.log').read_text(); tasks=set(re.findall(r'WeChat upload task_id=(\d+)',log))
assert len(tasks)==1 and '上传成功：wxdc39c78bfd045896 v'+version in log and log.count('微信发布硬门禁通过')==2
assert log.count('"procedure":"review-and-production"')==2 and '微信产物 GM 检查通过' in log
assert gate['version']==version and gate['sameArtifactForReviewAndRelease'] and gate['reviewMarkerAbsent'] and len(gate['routing'])==7 and a['postUploadVerified']
assert s['dataAuditPassed'] and s['stagingSmokePassed'] and s['productionAndGatewayContainersUnchanged'] and s['stagingSmoke']['footprints']['videoReceipts']['zeroBalanceUnlock']
assert get(stage/'staging-pointer-verified.json')['passed'] and s['productionImage']==prod['image']
assert get(ev/'client-source-postbuild-verified.json')['ok'] and get(ev/'client-source-prebuild-verified.json')['ok']
task=tasks.pop();rec={'clientVersion':version,'appId':'wxdc39c78bfd045896','uploadTaskId':task,'uploadedWeChat':True,'submittedForReview':False,'releaseGatePasses':2}
save(ev/'wechat-upload-receipt.json',rec)
record={**s,'previousWeChatReleaseId':prev['releaseId'],'previousClientVersion':prev['clientVersion'],'releaseKind':'wechat-review-and-production','reviewBuild':False,'sameArtifactForReviewAndRelease':True,'routingStrategy':'runtime-wechat-envVersion','reviewMarkerAbsent':True,
'releaseGate':{**prev['releaseGate'],'environmentsVerified':list(gate['routing'])},'stagingBackendReleaseId':s['releaseId'],'productionUrl':prod['url'],'productionBackendReleaseId':prod['releaseId'],'productionBackendChangedThisRelease':False,'productionDeployedThisRelease':False,'requiresProductionBackendUpgradeBeforePublication':True,'artifact':a,
'footprintsCityCdnFilesVerified':sum(get(ev/f'cdn-{c}.json')['verified'] for c in ['chengdu','chongqing','kunming']),'footprintsMusicCdnFilesVerified':get(ev/'cdn-footprints-music.json')['verified'],
'uploadedWeChat':True,'uploadTaskId':task,'uploadReceipt':str(ev/'wechat-upload-receipt.json'),'readyForSubmission':True,'submittedForReview':False,'reviewApprovedReportedByUser':False,'frontendPublished':False,'phoneVerifiedThisRelease':False,'requiresWeChatReviewAndPublication':True,'requiresWeChatPublication':True,'releaseNotes':str(ev/'提审说明.md'),'localWeChatProject':str(root/'build/wechatgame'),'stagingEvidence':str(stage/'staging-release-record.json'),'stagingHttpsEvidence':str(ev/'staging-https-smoke.json'),'freezeVerifiedAt':datetime.datetime.now(datetime.timezone.utc).isoformat()}
notes=f'''# 烦恼排排消 · 微信提审候选 {version}

微信开发版已上传，任务号 `{task}`。可在公众平台选择本版本提交审核。

## 可填写的版本说明

西南路线新增昆明《春城赶早》。视频锁数量按每城可解锁装饰总数的 20% 向上取整。重庆 48 件选 10 件，成都 43 件选 9 件，昆明 32 件选 7 件。三城门票与开心豆总预算沿用既有档位。

## 审核体验路径

1. 首页进入「足迹」，免费前往重庆。新账号可点首批锁中的路边小猫，提前关闭保留锁定，完整观看可在零余额时点亮。
2. 在西南路线选择昆明，门票为 100 豆。入城可分别体验红嘴鸥视频锁、4 豆的讲武堂、米线铺暖灯视频锁。整城 25 个豆锁共 130 豆，7 个视频锁零豆。已付费玩家保留所有权与实付记录。

## 验收和冻结

- 本地 303 项客户端、99 项服务端测试及 TypeScript 检查通过，提审镜像内 99 项服务端测试通过。Staging HTTPS 验证两套报价、新版零余额点亮、重复领取、旧版本开局、续玩和结算。微信真机广告展示待验收。[HTTPS 记录](staging-https-smoke.json)
- 切换前后 {s['tablesPreserved']} 张表逐表一致，保留 {s['existingStagingPlayers']} 个账号、{s['existingStagingRounds']} 局、{s['preservedCheckpoints']} 条续玩存档和 {s['preservedSettlements']} 条结算。原镜像及数据库备份在 `{s['backup']}`。[Staging 记录](staging/staging-release-record.json)
- 通过构建后和上传前两道七环境校验，冻结后再次验证。同一产物供提审与后续正式发布，归档 SHA-256 为 `{a['archiveSha256']}`。[冻结包](wechatgame-v{version}.zip) · [上传回执](wechat-upload-receipt.json)

正式上线按项目规范在审核通过并获授权后晋升本次 Staging 镜像，使用同一冻结包。当前正式后端版本为 `{prod['releaseId']}`。
'''
(ev/'提审说明.md').write_text(notes)
assert get(root/'output/current-wechat-release.json')==prev
save(ev/'release-record.json',record);save(root/'output/current-wechat-release.json',record)
print(version,task,a['archiveSha256'],s['stagingImage'])
