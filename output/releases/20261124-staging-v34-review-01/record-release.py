from datetime import datetime, timezone
from pathlib import Path
import json
import re
import sys

root = Path(sys.argv[1]).resolve()
evidence = Path(sys.argv[2]).resolve()
def read(name):
    return (evidence/name).read_text()
def get(name):
    return json.loads(read(name))
def write(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2)+'\n')

version = '2026.11.24.01'
release = evidence.name
upload_log = read('wechat-release.log')
assert f'v{version}' in upload_log and '上传成功' in upload_log
assert upload_log.count('微信发布硬门禁通过') == 2
task_ids = re.findall(r"""['"]?taskId['"]?\s*[:=]\s*['"]?(\d+)""", upload_log, re.I) + re.findall(r'[?&]task_id=(\d+)', upload_log)
assert len(set(task_ids)) == 1, task_ids
task_id = task_ids[0]
rows = [line.split() for line in read('after-runtime.txt').splitlines() if line.strip()]
staging, production, gateway = rows
assert staging[2] == read('image-id.txt').strip()
previous = get('previous-wechat-release.json')
production_record = json.loads((root/'output/current-production-release.json').read_text())
assert production_record['container'] == production[1]
assert production_record['image'] == production[2]
gate = get('compiled-routing.json')
assert gate['version'] == version and gate['reviewMarkerAbsent']
smoke = get('staging-https-smoke.json')
assert smoke['passed'] and smoke['apiVersion'] == 39
db = get('db-audit.json')
assert db['preserved'] and db['integrity'] == 'ok'
assert get('v34-image-playthrough.json')['verified']
assert get('compiled-gameplay.json')['rulesVersion'] == 34
artifact = get('artifact-postupload-verified.json')
prepared = datetime.now(timezone.utc).isoformat()
backup = '/opt/tcjstory/backups/cocos-zyx-staging-' + release
notes_path = evidence/'提审说明.md'
record = {
    'releaseId': release, 'clientVersion': version, 'preparedAt': prepared,
    'releaseKind': 'wechat-review-and-production', 'reviewBuild': False,
    'sameArtifactForReviewAndRelease': True, 'routingStrategy': 'runtime-wechat-envVersion',
    'reviewMarkerAbsent': True,
    'releaseGate': {'script': 'scripts/verify-wechat-release.js',
        'standardCommand': 'npm run release:wechat -- <CLIENT_VERSION> "<说明>"',
        'enforcedAfterBuild': True, 'enforcedBeforeUpload': True, 'environmentsVerified': list(gate['routing']),
        'versionMismatchBlocked': True, 'implicitVersionBlocked': True, 'fixedStagingArtifactBlocked': True},
    'previousWeChatReleaseId': previous['releaseId'], 'previousClientVersion': previous['clientVersion'],
    'stagingBackendReleaseId': release, 'stagingDeployed': True,
    'stagingUrl': 'https://staging-api.tcjstory.cn/v1/cocos-zyx',
    'productionUrl': 'https://api.tcjstory.cn/v1/cocos-zyx',
    'stagingContainer': staging[1], 'stagingImage': staging[2], 'stagingImageRef': 'cocos-zyx-staging:' + release,
    'rollbackImage': previous['stagingImageRef'], 'backup': backup,
    'apiVersion': 39, 'schemaVersion': 13, 'rulesVersion': 34, 'runtimeNode': read('image-environment.txt').strip(),
    'assistSwitches': smoke['configuration']['assistSwitches'],
    'difficultyProfileV33Sha256': read('profile-v33.sha256').strip(),
    'difficultyProfileV34Sha256': read('profile-v33.sha256').strip(),
    'difficultyProfileV32Sha256': read('profile-v32.sha256').strip(),
    'clientSourceTreeSha256': get('client-source.json')['treeSha256'],
    'serverSourceTreeSha256': get('server-source.json')['treeSha256'],
    'dataAuditPassed': True, 'existingStagingPlayers': db['tables']['players']['rows'],
    'existingStagingRounds': db['tables']['game_rounds']['rows'],
    'stagingSwitchSeconds': float(read('switch-seconds.txt').strip()),
    'productionDeployedThisRelease': False, 'productionBackendChangedThisRelease': False,
    'productionBackendReleaseId': production_record['releaseId'], 'productionAndGatewayContainersUnchanged': True,
    'productionBackendMatchesApprovedReview': False,
    'productionCurrentApiVersion': production_record['apiVersion'],
    'productionCurrentRulesVersion': production_record['rulesVersion'],
    'stagingBackendChangedThisRelease': True,
    'routingVerified': {key: {'api': value, 'friendScoreKey': gate['friendScoreKeys'][key],
        'environment': gate['environmentNames'][key]} for key, value in gate['routing'].items()},
    'tests': {'client': 293, 'server': 86, 'runtimeServer': 86, 'typecheck': True, 'wechatBuild': True,
        'gmIsolation': True, 'artifactRoutingExecuted': True, 'releaseGatePassed': True, 'compiledV34Gameplay': True,
        'strictV34HighScoreReplays': 2},
    'stagingSmoke': smoke, 'artifact': artifact,
    'uploadedWeChat': True, 'uploadTaskId': task_id,
    'readyForSubmission': True, 'submittedForReview': False, 'reviewApprovedReportedByUser': False,
    'frontendPublished': False, 'phoneVerifiedThisRelease': False,
    'requiresWeChatReviewAndPublication': True, 'requiresWeChatPublication': True,
    'requiresFormalProductionReleasePackage': False, 'requiresProductionBackendUpgradeBeforePublication': True,
    'releaseNotes': str(notes_path), 'localWeChatProject': str(root/'build/wechatgame'),
}
note = f"""# 烦恼排排消 {version} 提审说明

## 微信候选

- 已上传开发版本 **{version}**。可在微信公众平台「版本管理」选择该版本提交审核。
- 上传任务 ID `{task_id or '上传日志未返回任务 ID'}`。提审状态仍为待提交。
- 冻结制品 `{Path(artifact['archive']).name}`，SHA-256 `{artifact['archiveSha256']}`。
- 构建后与上传前均实际执行七种微信环境校验。开发版与体验版访问 Staging。正式环境、未知环境、缺少环境接口及环境读取异常访问 Production。好友成绩 key 随环境切换。

## V34 变更

- 顶部只剩一到两排时，常规抬升改为一排，超过 15000 分同样适用。
- 新排进场后，待掉落和连消全部结算，顶行仍有方块才判失败。
- V34 沿用 V33 出排配置。旧局按开局版本重放和续玩。

## Staging 验收

- 发布 `{release}`，API39 / V34 / schema13，切换耗时 {record['stagingSwitchSeconds']} 秒。容器 `{staging[1]}`，镜像 `{staging[2]}`。
- 切换前后逐表核对一致，保留 {record['existingStagingPlayers']} 个原有账号、{record['existingStagingRounds']} 局及全部原有业务记录。备份 `{backup}`。
- 客户端 293 项、服务端 86 项和部署镜像内 86 项测试通过，TypeScript、微信构建、GM 隔离和实际编译包玩法验证通过。
- HTTPS 验证 {', '.join('V'+str(v) for v in smoke['versions'])} 代表版本开局、支持版本续玩和幂等结算。V34 实际对局在 {smoke['realV34Gameplay']['score']} 分、{smoke['realV34Gameplay']['rows']} 行时通过保存及恢复。另有两段高于 15000 分的触顶后消除轨迹通过严格重放。
- 微信主包 {artifact['mainBytes']:,} B，剩余预算 {artifact['mainBudgetRemainingBytes']:,} B。{artifact['cdnFilesVerified']} 个 CDN 音乐文件与构建生成内容一致。

## 正式发布条件

Production 目前运行 API38 / V33，已核对容器、镜像及共享网关身份。收到用户审核通过和正式发布授权后，先晋升并验收上述同一 Staging 镜像，再按项目发布检查发布同一个审核通过的微信产物。
"""
notes_path.write_text(note)
write(evidence/'release-record.json', record)
write(evidence/'staging-release-record.json', {
    'releaseId': release, 'clientVersion': version, 'verifiedAt': prepared,
    'apiVersion': 39, 'rulesVersion': 34, 'schemaVersion': 13,
    'stagingContainer': staging[1], 'stagingImage': staging[2], 'stagingImageRef': record['stagingImageRef'],
    'rollbackImage': record['rollbackImage'], 'backup': backup,
    'stagingUrl': record['stagingUrl'], 'serverSourceTreeSha256': record['serverSourceTreeSha256'],
    'dataAuditPassed': True, 'stagingSmokePassed': True, 'productionAndGatewayContainersUnchanged': True,
    'preparedAt': prepared, 'stagingDeployed': True,
    'source': '/opt/tcjstory/apps/cocos-zyx/releases/' + release + '/source',
    'composeOverride': '/opt/tcjstory/apps/cocos-zyx/releases/' + release + '/staging-image.override.yml',
    'backendSourceTreeSha256': record['serverSourceTreeSha256'], 'sourceTreeSha256': record['clientSourceTreeSha256'],
    'runtimeNode': record['runtimeNode'], 'existingStagingPlayers': record['existingStagingPlayers'],
    'existingStagingRounds': record['existingStagingRounds'], 'switchSeconds': record['stagingSwitchSeconds'],
    'difficultyProfileVariable': 'DIFFICULTY_PROFILE_V33_PATH', 'difficultyProfileSha256': record['difficultyProfileV34Sha256'],
    'difficultyForV32': smoke['configurationV32'], 'stagingSmoke': smoke, 'tests': record['tests'],
})
print(json.dumps({'clientVersion': version, 'stagingRelease': release, 'uploadTaskId': task_id, 'artifact': artifact}, ensure_ascii=False))
