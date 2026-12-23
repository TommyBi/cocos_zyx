import json,sys,sqlite3
db=sqlite3.connect('file:'+sys.argv[1]+'?mode=ro&immutable=1',uri=True)
db.execute('attach database ? as prior',('file:'+sys.argv[2]+'?mode=ro&immutable=1',))
q=lambda sql:db.execute(sql).fetchone()[0]
assert q('pragma main.integrity_check')==q('pragma prior.integrity_check')=='ok'
tables=lambda schema:{r[0] for r in db.execute("select name from "+schema+".sqlite_master where type='table'")}
assert tables('main')==tables('prior')
result={'integrity':'ok','tables':len(tables('main'))}
for t,cols in [('players','player_id'),('game_rounds','player_id,round_id'),('round_settlements','player_id,round_id,score,awarded_mood_beans'),('footprint_city_passes','*'),('footprint_unlocks','*'),('footprint_legacy_benefits','player_id,stars,beans')]:
 missing=q('select count(*) from (select '+cols+' from prior.'+t+' except select '+cols+' from main.'+t+')')
 assert missing==0,(t,missing)
 result[t]=[q('select count(*) from '+dbn+'.'+t) for dbn in ('prior','main')]
assert q('select count(*) from (select player_id,round_id from prior.round_checkpoints except select player_id,round_id from main.round_checkpoints except select player_id,round_id from main.round_settlements)')==0
result['checkpointsPreservedOrSettled']=q('select count(*) from prior.round_checkpoints')
assert q("select count(*) from players p where not exists (select 1 from footprint_city_passes b where p.player_id=b.player_id and b.city_id='chongqing')")==0
print(json.dumps(result,indent=2))
