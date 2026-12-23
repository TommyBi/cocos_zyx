from pathlib import Path
import sys, hashlib
root=Path(__file__).resolve().parents[4]
sys.path.insert(0,str(root/'scripts'))
from city_oss import Store
file=Path(sys.argv[1])
assert file.name in ('rollback.tar.gz.age','cutover.sqlite.gz.age')
prefix='internal/cocos-zyx/production'
store=Store(root,'tcjstory-cocos-zyx',prefix)
digest=hashlib.sha256(file.read_bytes()).hexdigest()
store.store(prefix+'/20261215-production-mood-shop-01/'+file.name,file,digest)
print('verified',digest)
