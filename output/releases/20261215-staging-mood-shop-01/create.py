import os,hashlib,json,shutil
from pathlib import Path
base=Path(__file__).resolve().parent
os.chdir(base.parents[2])
previous=json.loads((base/'previous-wechat-release.json').read_text())
assert previous['clientVersion']=='2026.12.14.01'
assert (base/'before-runtime.txt').read_bytes()==Path('output/releases/20261210-shanghai-live-r05/candidate/runtime.sha256').read_bytes()
before={l[66:]:l[:64] for l in (base/'before-runtime.txt').read_text().splitlines()}
disk={l[66:]:l[:64] for l in (base/'server-disk.txt').read_text().splitlines()}
for l in Path('output/releases/20261210-shanghai-live-r05/remote-source-hashes.txt').read_text().splitlines()[1:12]:
 assert disk[l[66:]]==l[:64]
after=before.copy()
hashes=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
project=json.loads((base/'client-source.json').read_text())
cand=base/'candidate'
img=cand/'image'
(img/'src').mkdir(parents=True,exist_ok=True)
for name in [*Path('server/src').glob('*.js'),Path('server/package-lock.json'),Path('server/package.json')]:
 key=name.relative_to('server').as_posix()
 sha=hashes(name)
 assert project['files'][str(name)]['sha256']==sha
 if sha!=before.get(key):
  assert name.name in ['index.js','riskControl.js','schema.js','rewardSecurity.js','nightActivity.js','nightGuard.js','nightLeaderboard.js','nightLevels.js','nightPuzzle.js','nightShapes.js'],name
  shutil.copyfile(name,img/key)
  after[key]=sha
assert not any(x.startswith('src/') and x.count('/')==1 and not (Path('server')/x).exists() for x in before)
for key in ['v32-harder-peak','v33-score-rise']:
 assert hashes(Path('docs/difficulty-'+key+'.json'))==before['review-config/difficulty-'+key[:3]+'.json']
(cand/'runtime.sha256').write_text(''.join(f'{v}  {k}\n' for k,v in sorted(after.items())))
shutil.copyfile(base/'before-runtime.txt',cand/'previous.sha256')
(img/'Dockerfile').write_text('FROM cocos-zyx-staging:20261210-shanghai-live-r05\nCOPY src/ /app/src/\n')
delta={k:v for k,v in after.items() if before.get(k)!=v}
print(list(delta))
(base/'candidate-delta.json').write_text(json.dumps(delta,indent=2))
