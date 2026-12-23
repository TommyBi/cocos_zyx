#!/usr/bin/env python3
import hashlib,json,sqlite3,sys
from pathlib import Path
def audit(path):
    db=sqlite3.connect(Path(path).resolve().as_uri()+'?mode=ro&immutable=1',uri=True)
    assert db.execute('PRAGMA integrity_check').fetchone()==('ok',)
    assert db.execute('PRAGMA user_version').fetchone()==(15,)
    rows=db.execute('SELECT type,name,sql FROM sqlite_master ORDER BY type,name').fetchall()
    report={}
    for table, in db.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"):
        quoted='"'+table.replace('"','""')+'"'
        values=db.execute('SELECT * FROM '+quoted).fetchall()
        encoded=sorted(json.dumps(r,ensure_ascii=False,separators=(',',':'),default=lambda b:{'hex':b.hex()}) for r in values)
        report[table]={'rows':len(values),'sha256':hashlib.sha256(json.dumps(encoded,ensure_ascii=False,separators=(',',':')).encode()).hexdigest()}
    db.close()
    return {'schemaVersion':15,'integrity':'ok','schemaSha256':hashlib.sha256(json.dumps(rows).encode()).hexdigest(),'tables':report}
before=audit(sys.argv[1]);after=audit(sys.argv[2]) if len(sys.argv)>2 else before
assert before==after, 'Staging data changed between stopped baseline and service startup'
print(json.dumps({'passed':True,**before},indent=2))
