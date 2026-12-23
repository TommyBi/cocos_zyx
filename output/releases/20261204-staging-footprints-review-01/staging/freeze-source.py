from pathlib import Path
import json,hashlib,shutil,tempfile,tarfile,subprocess,sys,re
root=Path.cwd()
ev=root/'output/releases/20261204-staging-footprints-review-01/staging'
old=root/'output/releases/20261203-staging-kunming-review-02/staging'
guard=Path.home()/'.codex/skills/tcjstory-deploy/scripts/release_guard.py'
src=Path(tempfile.mkdtemp(prefix='zyx-chengdu-stage-src-'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def dump(name,obj): (ev/name).write_text(json.dumps(obj,indent=2,ensure_ascii=False)+'\n')
def strings(obj):
 if isinstance(obj,str): yield obj
 if isinstance(obj,list):
  for val in obj: yield from strings(val)
 if isinstance(obj,dict):
  for val in obj.values(): yield from strings(val)
prev=json.loads((old/'server-source.json').read_text())
parts=prev['includes'] + ['server/Dockerfile', 'server/docker-compose.staging.yml']
files=set()
for rel in parts:
 p=root/rel
 if p.is_file(): files.add(p)
 else:
  files.update(q for q in p.rglob('*') if q.is_file() and q.name!='.DS_Store' and 'footprints-art' not in q.parts)
cities={}
for manifest in sorted((root/'server/src/footprints-art').rglob('manifest.json')):
 d=json.loads(manifest.read_text())
 names={v for k in (d.keys()-{'files'}) for v in strings(d[k]) if re.search(r'\.(jpe?g|png|webp)$',v)}
 declared=d.get('files')
 if declared: assert names==set(declared)
 assert all(Path(n).name==n for n in names)
 for n in names:
  p=manifest.parent/n
  if declared: assert p.stat().st_size==declared[n]['bytes'] and sha(p)==declared[n]['sha256']
  files.add(p)
 files.add(manifest)
 cities[manifest.parent.relative_to(root/'server/src/footprints-art').as_posix()]={'manifestSha256':sha(manifest),'assets':len(names),'bytes':sum((manifest.parent/n).stat().st_size for n in names),'unreferencedFilesSkipped':sum(q.is_file() and q.name not in names|{'manifest.json','.DS_Store'} for q in manifest.parent.iterdir())}
assert cities['v4/chengdu']['assets']==77 and cities['v4/chengdu']['bytes']==6084857
assert cities['v4/kunming']['assets']==51 and cities['v4/kunming']['manifestSha256']=='d19420daad10b1722376d68e1589bd98fab91c50c43e2325499c558c0dadf3d0'
for p in sorted(files):
 rel=p.relative_to(root); target=src/rel; target.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(p,target)
assert all(sha(p)==sha(src/p.relative_to(root)) for p in files)
shutil.copyfile(guard,ev/'release_guard.py')
subprocess.run([sys.executable,str(guard),'snapshot','--root',str(src),'--kind','source','--output',str(ev/'server-source.json')]+sum((['--include',v] for v in parts),[]),check=True)
new=json.loads((ev/'server-source.json').read_text()); vs=new['files']; vsold=prev['files']
assert all(sha(root/p)==v['sha256'] for p,v in vs.items())
changed=sorted(p for p in vs.keys()&vsold.keys() if vs[p]!=vsold[p])
removed=sorted(vsold.keys()-vs.keys()); newfiles=sorted(vs.keys()-vsold.keys())
dump('source-selection.json',dict(rawLocalTree='Only manifest-referenced assets for all three v4 cities and backwards-compatible Chongqing static-v2; all release server source, tests, fixtures and matching profiles',cities=cities,addedFiles=newfiles,changedFiles=changed,excludedFromPrevious=removed,oldSourceTreeSha256=prev['treeSha256'],sourceTreeSha256=new['treeSha256']))
expected={p.removeprefix('server/'):v['sha256'] for p,v in vs.items() if p.startswith('server/src/') or p in ('server/package.json','server/package-lock.json')}
for pn,p in [(32,'docs/difficulty-v32-harder-peak.json'),(33,'docs/difficulty-v33-score-rise.json')]: expected[f'review-config/difficulty-v{pn}.json']=vs[p]['sha256']
(ev/'expected-runtime.sha256').write_text(''.join(f'{v}  {k}\n' for k,v in sorted(expected.items())))
with tarfile.open(ev/'backend-candidate.tar.gz','w:gz',compresslevel=5) as archive:
 for name in sorted(vs):archive.add(src/name,arcname=name,recursive=False)
(ev/'backend-package.sha256').write_text(sha(ev/'backend-candidate.tar.gz')+'  backend-candidate.tar.gz\n')
print('source delta',changed,'removed',len(removed),'added',len(newfiles),cities)
