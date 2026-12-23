from pathlib import Path
import json
import sys

directory = Path(__file__).resolve().parent
output = directory.parent.parent
review = json.loads((output / 'current-wechat-release.json').read_text())


def read(name):
    return json.loads((directory / name).read_text())


def atomic_write(path, content):
    tmp = path.with_suffix('.json.production-tmp')
    with tmp.open('x') as file:
        file.write(content)
    tmp.replace(path)


def encode(data):
    return json.dumps(data, ensure_ascii=False, indent=2) + '\n'


if sys.argv[1] == 'activate':
    release_file = directory / 'release-record.json'
    record = read(release_file.name)
    production_pointer = output / 'current-production-release.json'
    assert read('previous-production-record.json') == json.loads(production_pointer.read_text())
    assert read('remote-pointer-verified.json')['releaseId'] == record['releaseId']
    assert record['approvedClientVersion'] == review['clientVersion']
    assert review['reviewApprovedReportedByUser'] and review['productionAuthorizationScope'] == 'backend-and-wechat-publication'
    review.update(
        productionDeployedThisRelease=True, productionBackendChangedThisRelease=True,
        productionBackendReleaseId=record['releaseId'], productionBackendReleasedAt=record['productionBackendReleasedAt'],
        requiresProductionBackendUpgradeBeforePublication=False, productionReleaseEvidence=str(directory))
    atomic_write(production_pointer, release_file.read_text())
    atomic_write(output / 'current-wechat-release.json', encode(review))
    atomic_write(Path(review['releaseNotes']).parent / 'release-record.json', encode(review))
    raise SystemExit(0)

assert sys.argv[1] == 'prepare'
previous = read('previous-production-record.json')
verified = read('production-verification.json')
production, staging, gateway = verified['afterRuntime']
before = verified['beforeRuntime']
assert before[0][1:] == [previous['container'], previous['image']]
assert before[1:] == [staging, gateway] and production[2] == staging[2] == review['stagingImage']
assert staging[1] == review['stagingContainer']
assert verified['dataAuditPassed'] and verified['databaseIntegrity'] == 'ok'
rows = verified['rows']
assert len(rows) == 16 and verified['schemaVersion'] == 15 and verified['apiVersion'] == 41
assert review['reviewApprovedReportedByUser'] and review['productionAuthorizationScope'] == 'backend-and-wechat-publication'
legacy = read('legacy-opening.json')
assert legacy['checked'] == 12 and sum(legacy['openingCounts'].values()) == legacy['checked']
copy = verified['copyCompatibility']
assert copy['openingSteps'] == [{'round': 5, 'steps': 15}, {'round': 6, 'steps': 10}]
assert copy['checkpointResumeAndSettlement'] and copy['realV34Gameplay']['actions'] >= 11
video = verified['footprintsVideo']
assert video['receipts']['zeroBalanceUnlock'] and video['receipts']['oldClientSeesOwnership'] and {k:len(v) for k,v in video['videoIds'].items()}=={'chongqing':10,'chengdu':9,'kunming':7}
checks = verified['liveChecks']
assert checks['apiHealthy'] and checks['gmRoutesNotFound'] and checks['sharedDawnHealthy'] and checks['stagingHealthy']
cdn = read('cdn-readback.json')
assert cdn['verified'] and len(cdn['files']) == 195
release = directory.name
remote = '/opt/tcjstory/apps/cocos-zyx/releases/' + release
record = {
    'releaseId': release, 'image': production[2], 'imageRef': 'cocos-zyx-production:' + release,
    'promotedFrom': review['stagingBackendReleaseId'], 'approvedReviewReleaseId': review['releaseId'],
    'approvedClientVersion': review['clientVersion'], 'reviewApprovedReportedByUser': True,
    'reviewApprovalSource': review['reviewApprovalSource'], 'productionBackendMatchesApprovedReview': True,
    'productionBackendReleasedAt': verified['releasedAt'], 'apiVersion': verified['apiVersion'],
    'rulesVersion': review['rulesVersion'], 'schemaVersion': verified['schemaVersion'], 'runtimeNode': review['runtimeNode'],
    'serverSourceTreeSha256': review['serverSourceTreeSha256'], 'clientSourceTreeSha256': review['clientSourceTreeSha256'],
    'container': production[1], 'backup': '/opt/tcjstory/backups/cocos-zyx-production-' + release,
    'backupDatabaseSha256': verified['backupDatabaseSha256'], 'backupImageSha256': verified['backupImageSha256'],
    'previousReleaseId': previous['releaseId'], 'previousImage': previous['image'], 'rollbackImage': previous['imageRef'],
    'releaseDirectory': remote, 'composeOverride': remote + '/production-image.override.yml', 'url': review['productionUrl'],
    'switchSeconds': verified['switchSeconds'], 'productionEnvironmentVerified': True, 'productionHealthVerified': True,
    'runtimeSourceVerified': True, 'gmRoutesDisabled': True, 'footprintsCdnEnabled': True,
    'productionConfigAndDataVolumePreserved': True, 'dataPreserved': True, 'dataAuditPassed': True,
    'databaseIntegrity': verified['databaseIntegrity'], 'tablesPreserved': len(rows), 'playersUnchanged': rows['players'],
    'roundsUnchanged': rows['game_rounds'], 'preservedCheckpoints': rows['round_checkpoints'],
    'preservedSettlements': rows['round_settlements'], 'footprintsPricing': verified['footprintsPricing'],
    'footprintsVideo': video, 'copyCompatibility': {**copy, 'existingCheckpointReplay': legacy},
    'productionReadOnlyVerification': {**checks, 'cdnAssetsSha256Verified': 195, 'writeOperationsPerformedOnUserAccounts': False},
    'stagingContainerUnchanged': staging[1], 'gatewayContainerUnchanged': gateway[1],
    'wechatUploadTaskId': review['uploadTaskId'], 'wechatArchiveSha256': review['artifact']['archiveSha256'],
    'requiresWeChatPublication': True, 'requiresProductionBackendUpgradeBeforePublication': False,
    'frontendPublished': review['frontendPublished'], 'releaseEvidence': str(directory)
}
atomic_write(directory / 'release-record.json', encode(record))
print(encode({k: record[k] for k in ['releaseId', 'switchSeconds', 'playersUnchanged', 'roundsUnchanged', 'preservedCheckpoints']}))
