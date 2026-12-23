from pathlib import Path
import json
import sys

directory = Path(sys.argv[1]).resolve()
output = directory.parent.parent

def read(name):
    return json.loads((directory / name).read_text())

def write(path, data):
    temporary = path.with_suffix('.next.json')
    temporary.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')
    temporary.replace(path)

review = json.loads((output / 'current-wechat-release.json').read_text())
previous = read('previous-production-record.json')
audit = read('db-audit.json')
rehearsal = read('rehearsal-smoke.json')
health = read('health.json')['data']
assert audit['preserved'] and audit['integrity'] == 'ok' and audit['toSchema'] == 15
assert health['apiVersion'] == 41 and health['schemaVersion'] == 15
assert rehearsal['paidUnlocks'] == 48 and rehearsal['paidBeans'] == 110 and rehearsal['duplicateChargedOnce']
assert rehearsal['checkpointResumeAndSettlement'] and rehearsal['rankingsVerified']
before = [line.split() for line in (directory / 'before-runtime.txt').read_text().splitlines()]
production, staging, gateway = [line.split() for line in (directory / 'after-runtime.txt').read_text().splitlines()]
assert production[2] == staging[2] == review['stagingImage']
assert [staging, gateway] == before[1:]
assert before[0][2] == previous['image']
assert review['frontendPublished'] and review['reviewApprovedReportedByUser']
for name in ['gm-profile.json', 'gm-reset.json']:
    assert read(name)['errorCode'] == 'ENDPOINT_NOT_FOUND'
for name in ['auth.json', 'footprints-auth.json']:
    assert read(name)['code'] == 401

released = (directory / 'released-at.txt').read_text().strip()
release = directory.name
remote = '/opt/tcjstory/apps/cocos-zyx/releases/' + release
backup = '/opt/tcjstory/backups/cocos-zyx-production-' + release
tables = audit['tables']
record = {
    'releaseId': release,
    'image': production[2],
    'imageRef': 'cocos-zyx-production:' + release,
    'promotedFrom': review['stagingBackendReleaseId'],
    'approvedReviewReleaseId': review['releaseId'],
    'approvedClientVersion': review['clientVersion'],
    'reviewApprovedReportedByUser': True,
    'reviewApprovalSource': review['reviewApprovalSource'],
    'productionBackendMatchesApprovedReview': True,
    'productionBackendReleasedAt': released,
    'apiVersion': 41,
    'rulesVersion': 34,
    'schemaVersion': 15,
    'runtimeNode': review['runtimeNode'],
    'serverSourceTreeSha256': review['serverSourceTreeSha256'],
    'container': production[1],
    'backup': backup,
    'backupDatabaseSha256': (directory / 'before.sqlite.sha256').read_text().split()[0],
    'previousReleaseId': previous['releaseId'],
    'previousImage': previous['image'],
    'rollbackImage': previous['imageRef'],
    'releaseDirectory': remote,
    'composeOverride': remote + '/production-image.override.yml',
    'url': review['productionUrl'],
    'switchSeconds': float((directory / 'switch-seconds.txt').read_text()),
    'productionEnvironmentVerified': True,
    'productionHealthVerified': True,
    'runtimeSourceVerified': True,
    'gmRoutesDisabled': True,
    'footprintsCdnEnabled': True,
    'productionConfigAndDataVolumePreserved': True,
    'dataPreserved': True,
    'dataAuditPassed': True,
    'databaseIntegrity': audit['integrity'],
    'tablesPreserved': len(tables),
    'playersUnchanged': tables['players']['rows'],
    'roundsUnchanged': tables['game_rounds']['rows'],
    'preservedCheckpoints': tables['round_checkpoints']['rows'],
    'preservedSettlements': tables['round_settlements']['rows'],
    'copyCompatibility': {
        'versions': rehearsal['versions'],
        'checkpointResumeAndSettlement': True,
        'startAndSettlementIdempotency': True,
        'realV34Gameplay': rehearsal['realV34Gameplay'],
        'isolatedBackupCopy': True,
        'paidUnlocks': rehearsal['paidUnlocks'],
        'paidBeans': rehearsal['paidBeans'],
        'duplicateChargedOnce': rehearsal['duplicateChargedOnce'],
    },
    'productionReadOnlyVerification': {
        'healthApiVersion': health['apiVersion'],
        'unauthenticatedActiveStatus': 401,
        'unauthenticatedFootprintsStatus': 401,
        'gmRouteStatus': 404,
        'sharedDawnHealthy': read('dawn-health.json')['ok'],
        'footprintsAssetSha256Verified': (directory / 'footprints-asset-verified.txt').read_text().strip().endswith(': OK'),
        'cdnAssetsSha256Verified': len(read('cdn-readback.json')['files']),
        'writeOperationsPerformedOnUserAccounts': False,
    },
    'stagingContainerUnchanged': staging[1],
    'gatewayContainerUnchanged': gateway[1],
    'wechatUploadTaskId': review['uploadTaskId'],
    'wechatArchiveSha256': review['artifact']['archiveSha256'],
    'requiresWeChatPublication': False,
    'requiresProductionBackendUpgradeBeforePublication': False,
    'frontendPublished': True,
    'frontendPublicationSource': 'user_report',
    'releaseEvidence': str(directory),
}
assert record['productionReadOnlyVerification']['sharedDawnHealthy']
assert record['productionReadOnlyVerification']['footprintsAssetSha256Verified']
review.update(productionDeployedThisRelease=True, productionBackendChangedThisRelease=True,
    productionBackendReleaseId=release, productionBackendReleasedAt=released,
    requiresProductionBackendUpgradeBeforePublication=False, requiresWeChatPublication=False,
    productionReleaseEvidence=str(directory))
write(directory / 'release-record.json', record)
write(output / 'current-production-release.json', record)
write(output / 'current-wechat-release.json', review)
write(Path(review['releaseNotes']).parent / 'release-record.json', review)
print(json.dumps({k: record[k] for k in ['releaseId', 'apiVersion', 'switchSeconds', 'playersUnchanged', 'roundsUnchanged', 'preservedCheckpoints', 'preservedSettlements']}, ensure_ascii=False))
