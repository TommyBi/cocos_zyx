from pathlib import Path
import json,subprocess,shutil,tempfile
e=Path('output/releases/20261203-staging-kunming-review-02');old=Path('output/releases/20261203-staging-footprints-video-review-01')
guard=Path.home()/'.codex/skills/tcjstory-deploy/scripts/release_guard.py'
prev=json.loads((old/'client-source.json').read_text())
with tempfile.TemporaryDirectory() as t:
 tmp=Path(t)/'client-source.json'
 subprocess.run(['python3',str(guard),'snapshot','--root','.', '--kind','source','--output',str(tmp)]+sum((['--include',v] for v in prev['includes'] + ['server/src/footprints-art/v4/kunming/manifest.json']),[]),check=True)
 shutil.copyfile(tmp,e/'client-source.json')
cur=json.loads((e/'client-source.json').read_text())
delta=[k for k in sorted(set(prev['files'])|set(cur['files'])) if cur['files'].get(k)!=prev['files'].get(k)]
(e/'client-source-delta.json').write_text(json.dumps(delta,indent=2)+'\n')
print('Client delta',delta)
