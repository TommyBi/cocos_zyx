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
    assert review['reviewApprovedReportedByUser'] and review['productionAuthorizationScope'] == 'backend'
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
audit = read('db-audit.json')
rehearsal = read('rehearsal-smoke.json')
health = read('health.json')['data']
before = [line.split() for line in (directory / 'before-runtime.txt').read_text().splitlines()]
production, staging, gateway = [line.split() for line in (directory / 'after-runtime.txt').read_text().splitlines()]
assert before[0][2] == previous['image']
assert [staging, gateway] == before[1:]
assert production[2] == staging[2] == review['stagingImage']
assert audit['passed'] and audit['integrity'] == 'ok' and audit['schemaVersion'] == 15
assert len(audit['tables']) == 16
assert health['apiVersion'] == 41 and health['schemaVersion'] == 15
assert rehearsal['passed'] and rehearsal['checkpointResumeAndSettlement'] and rehearsal['rankingsVerified']
assert rehearsal['duplicateChargedOnce'] and [city['total'] for city in rehearsal['cities']] == [230, 110]
assert review['reviewApprovedReportedByUser'] and review['productionAuthorizationScope'] == 'backend'
assert read('dawn-health.json')['ok'] and read('staging-health.json')['data']['ok']
assert read('running-fallback.json')['passed']
assert len(read('cdn-readback.json')['files']) == 144
assert len(read('https-assets.json')) == 4
for name in ['auth.json','footprints-auth.json']:
    assert read(name)['code'] == 401
for name in ['gm-profile.json','gm-reset.json','gm-footprints-cities-chengdu-reset.json']:
    assert read(name)['errorCode'] == 'ENDPOINT_NOT_FOUND'

release = directory.name
remote = '/opt/tcjstory/apps/cocos-zyx/releases/' + release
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
    'productionBackendReleasedAt': (directory / 'released-at.txt').read_text().strip(),
    'apiVersion': health['apiVersion'],
    'rulesVersion': review['rulesVersion'],
    'schemaVersion': health['schemaVersion'],
    'runtimeNode': review['runtimeNode'],
    'serverSourceTreeSha256': review['serverSourceTreeSha256'],
    'clientSourceTreeSha256': review['clientSourceTreeSha256'],
    'container': production[1],
    'backup': '/opt/tcjstory/backups/cocos-zyx-production-' + release,
    'backupDatabaseSha256': (directory / 'before.sqlite.sha256').read_text().split()[0],
    'backupImageSha256': (directory / 'running-image.sha256').read_text().split()[0],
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
    'footprintsPricing': read('live-pricing.json'),
    'copyCompatibility': {
        'versions': rehearsal['versions'],
        'checkpointResumeAndSettlement': True,
        'startAndSettlementIdempotency': True,
        'realV34Gameplay': rehearsal['realV34Gameplay'],
        'isolatedBackupCopy': True,
        'paidCities': rehearsal['cities'],
        'duplicateChargedOnce': True,
    },
    'productionReadOnlyVerification': {
        'healthApiVersion': health['apiVersion'],
        'unauthenticatedActiveStatus': 401,
        'unauthenticatedFootprintsStatus': 401,
        'gmRouteStatus': 404,
        'sharedDawnHealthy': True,
        'publicOriginAssetsVerified': len(read('https-assets.json')),
        'localOriginAssetsVerified': sum(city['files'] for city in read('running-fallback.json')['runningLocalFallback'].values()),
        'cdnAssetsSha256Verified': len(read('cdn-readback.json')['files']),
        'writeOperationsPerformedOnUserAccounts': False,
    },
    'stagingContainerUnchanged': staging[1],
    'gatewayContainerUnchanged': gateway[1],
    'wechatUploadTaskId': review['uploadTaskId'],
    'wechatArchiveSha256': review['artifact']['archiveSha256'],
    'requiresWeChatPublication': True,
    'requiresProductionBackendUpgradeBeforePublication': False,
    'frontendPublished': review['frontendPublished'],
    'releaseEvidence': str(directory),
}
atomic_write(directory / 'release-record.json', encode(record))
print(encode({k: record[k] for k in ['releaseId', 'switchSeconds', 'tablesPreserved', 'playersUnchanged',
                                     'roundsUnchanged', 'preservedCheckpoints', 'preservedSettlements',
                                     'footprintsPricing']}))
