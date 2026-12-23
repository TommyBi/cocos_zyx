import sys,sqlite3,json
db=sqlite3.connect('file:'+sys.argv[1]+'?mode=ro&immutable=1',uri=True)
db.execute("attach database ? as old",('file:'+sys.argv[2]+'?mode=ro&immutable=1',))
def one(s):return db.execute(s).fetchone()[0]
def tables(name):return {r[0] for r in db.execute("select name from "+name+".sqlite_master where type='table'")}
assert one('pragma main.integrity_check')==one('pragma old.integrity_check')=='ok'
assert one('pragma old.user_version')==18 and one('pragma main.user_version')==20
assert tables('main')==tables('old')|{'task_claims','task_clears','task_bombs'}
counts={}
for t in sorted(tables('old')):
 assert t.replace('_','').isalnum()
 assert one('select count(*) from (select * from old.'+t+' except select * from main.'+t+')')==0,t
 counts[t]=one('select count(*) from old.'+t)
assert one('select count(*) from main.task_claims')==one('select count(*) from main.task_clears')==one('select count(*) from main.task_bombs')==0
print(json.dumps({'integrity':'ok','allExistingRowsPreserved':True,'counts':counts,'schemaVersion':20}))
