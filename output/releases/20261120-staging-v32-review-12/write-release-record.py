from datetime import datetime, timezone
from hashlib import sha256
import json
from pathlib import Path
import sys

root = Path(sys.argv[1]).resolve()
release_id = '20261120-staging-v32-review-12'
client = '2026.11.20.12'
folder = root / 'output/releases' / release_id
remote = '/opt/tcjstory/apps/cocos-zyx/releases/' + release_id
backup = '/opt/tcjstory/backups/cocos-zyx-staging-' + release_id

def read(name):
    return json.loads((folder / name).read_text())

def write(name, value):
    (folder / name).write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n')

def digest(name):
    return sha256((folder / name).read_bytes()).hexdigest()

audit = read('db-audit.json')
smoke = read('staging-https-smoke.json')
preview = read('wechat-preview-result.json')
upload = read('wechat-upload-result.json')
assert smoke['passed'] and audit['preserved'] and preview == upload
assert smoke['configuration'] == read('image-profile.json')['profile']
before = (folder / 'before-runtime.txt').read_text().splitlines()
after = (folder / 'after-runtime.txt').read_text().splitlines()
assert before[1:] == after[1:]
_, container, image = after[0].split()
assert image == (folder / 'image-id.txt').read_text().strip()
archive = 'wechatgame-v' + client + '.zip'
qrcode = 'wechat-preview-qr.jpg'
release = {
    'releaseId': release_id, 'clientVersion': client,
    'preparedAt': datetime.now(timezone.utc).isoformat(),
    'stagingDeployed': True, 'stagingUrl': 'https://staging-api.tcjstory.cn/v1/cocos-zyx',
    'stagingImage': image, 'stagingContainer': container,
    'stagingImageRef': 'cocos-zyx-staging:' + release_id,
    'backup': backup,
    'rollbackImage': 'cocos-zyx-staging:20261120-staging-v22-review-01',
    'composeOverride': remote + '/staging-image.override.yml',
    'source': remote + '/source/server',
    'switchSeconds': float((folder/'switch-seconds.txt').read_text()),
    'apiVersion': 37, 'schemaVersion': 13, 'rulesVersion': 32,
    'difficultyForV32': smoke['configuration'],
    'difficultyProfileSha256': (folder / 'profile.sha256').read_text().strip(),
    'difficultyProfileVariable': 'DIFFICULTY_PROFILE_V32_PATH',
    'productionDeployedThisRelease': False, 'productionCurrentApiVersion': 26,
    'productionAndGatewayContainersUnchanged': True,
    'dataAuditPassed': True,
    'existingStagingPlayers': audit['tables']['players']['rows'],
    'existingStagingRounds': audit['tables']['game_rounds']['rows'],
    'reviewRoutingVerified': read('compiled-routing.json')['routing'],
    'tests': {'client': 276, 'server': 84, 'runtimeServer': 84, 'typecheck': True},
    'runtimeNode': (folder / 'image-environment.txt').read_text().strip(),
    'wechatPreviewGenerated': True,
    'readyForStagingAcceptance': True, 'readyForSubmission': True,
    'uploadedWeChat': True, 'experienceVersionConfigured': False,
    'submittedForReview': False, 'frontendPublished': False, 'phoneVerifiedThisRelease': False,
    'sourceTreeSha256': read('source.json')['treeSha256'],
    'backendSourceTreeSha256': read('server-source.json')['treeSha256'],
    'artifactTreeSha256': read('wechat-artifact.json')['treeSha256'],
    'archiveSha256': digest(archive), 'qrcodeSha256': digest(qrcode),
    'backendArchiveSha256': digest('backend-candidate.tar.gz'),
    'previousWeChatReleaseId': '20261120-staging-v22-review-01',
    'stagingBackendReleaseId': release_id, 'stagingRuntimeReused': False,
    'stagingSmoke': smoke, 'wechatPreview': preview, 'wechatUpload': upload,
    'artifactFiles': len(read('wechat-artifact.json')['files']),
    'archive': str(folder/archive), 'qrcode': str(folder/qrcode),
    'releaseNotes': str(folder/'提审说明.md'),
    'localWeChatProject': str(root/'build/wechatgame'),
}
write('release-info.json', release)
runtime_keys = (
    'releaseId', 'clientVersion', 'preparedAt', 'stagingDeployed', 'stagingUrl',
    'stagingImage', 'stagingContainer', 'stagingImageRef', 'backup', 'rollbackImage',
    'composeOverride', 'source', 'switchSeconds', 'apiVersion', 'schemaVersion',
    'rulesVersion', 'difficultyForV32', 'difficultyProfileSha256', 'difficultyProfileVariable',
    'dataAuditPassed', 'existingStagingPlayers', 'existingStagingRounds', 'tests', 'runtimeNode',
    'sourceTreeSha256', 'backendSourceTreeSha256', 'stagingSmoke'
)
write('staging-runtime-release.json', {key: release[key] for key in runtime_keys})
print(json.dumps({'releaseId': release_id, 'readyForSubmission': True, 'container': container}, ensure_ascii=False))
