from pathlib import Path
import hashlib
import json
import shutil
import sys
import zipfile

root = Path(sys.argv[1]).resolve()
evidence = Path(sys.argv[2]).resolve()
version = sys.argv[3]
build = root / 'build/wechatgame'
frozen = evidence / f'wechatgame-v{version}'
archive = evidence / f'{frozen.name}.zip'

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def collect(directory):
    return {p.relative_to(directory).as_posix(): (p.stat().st_size, sha(p))
            for p in sorted(directory.rglob('*')) if p.is_file()}

assert build.is_dir() and not frozen.exists() and not archive.exists()
assert (build / 'game.js').is_file()
assert (build / 'assets/main/index.js').is_file()
baseline = collect(build)
assert not any(name.startswith(('remote/', 'node_modules/')) or Path(name).name.endswith('.key') for name in baseline)
shutil.copytree(build, frozen, copy_function=shutil.copyfile)
assert collect(frozen) == baseline
(evidence / "package-sha256.json").write_text(json.dumps({name: digest for name, (_, digest) in baseline.items()}, indent=2) + "\n")
with zipfile.ZipFile(archive, 'x', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as output:
    for relative in baseline:
        output.write(frozen / relative, f'{frozen.name}/{relative}')
with zipfile.ZipFile(archive) as check:
    assert check.testzip() is None
    assert set(check.namelist()) == {f'{frozen.name}/{name}' for name in baseline}
    for name, (size, digest) in baseline.items():
        data = check.read(f'{frozen.name}/{name}')
        assert len(data) == size and hashlib.sha256(data).hexdigest() == digest, name
assert collect(build) == baseline
main = sum(size for name, (size, _) in baseline.items() if not name.startswith('subpackages/'))
assert main <= 2883584
cdn = {entry['file']: entry['sha256'] for entry in json.loads((evidence/'cdn-music.json').read_text())['files']}
generated_cdn = {name: digest for name, (_, digest) in collect(root/'build/wechatgame-cdn').items()
                 if not Path(name).name.startswith('.')}
assert generated_cdn == cdn
result = {
    'directory': str(frozen), 'archive': str(archive), 'archiveSha256': sha(archive),
    'gameJsSha256': baseline['game.js'][1], 'mainModuleSha256': baseline['assets/main/index.js'][1],
    'mainBytes': main, 'mainBudgetRemainingBytes': 2883584-main, 'files': len(baseline),
    'cdnFilesVerified': len(cdn), 'postUploadVerified': True,
}
(evidence/'artifact-postupload-verified.json').write_text(json.dumps(result, indent=2)+'\n')
print(json.dumps(result, indent=2))
