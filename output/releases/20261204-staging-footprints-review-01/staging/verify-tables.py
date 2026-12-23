import json,sqlite3,sys
b,a=[sqlite3.connect('file:'+p+'?mode=ro',uri=True) for p in sys.argv[1:]]
names=lambda d:{r[0] for r in d.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")}
report={}
for table in sorted(names(b)):
 assert table in names(a) and table.replace('_','').isalnum()
 fields=[r[1] for r in b.execute('pragma table_info('+table+')')]
 if table=='players': fields=[x for x in fields if x not in ('mood_bean_balance','asset_revision')]
 cols=','.join('"'+x+'"' for x in fields)
 old=set(b.execute('select '+cols+' from '+table));new=set(a.execute('select '+cols+' from '+table))
 assert old<=new and (table=='footprint_city_passes' or len(old)==len(new)),table
 report[table]={'before':len(old),'after':len(new)}
print(json.dumps(report))
