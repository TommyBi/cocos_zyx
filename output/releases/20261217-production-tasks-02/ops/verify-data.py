import json
import sqlite3
import sys

def read_only(file):
    return 'file:' + file + '?mode=ro&immutable=1'

db = sqlite3.connect(read_only(sys.argv[1]), uri=True)
db.execute('ATTACH DATABASE ? AS prior', (read_only(sys.argv[2]),))
def scalar(sql):
    return db.execute(sql).fetchone()[0]

def tables(schema):
    return {row[0] for row in db.execute(f"select name from {schema}.sqlite_master where type='table'")}

before, after = tables('prior'), tables('main')
assert after == before and {'task_claims','task_clears','task_bombs'} <= before
assert scalar('pragma main.integrity_check') == scalar('pragma prior.integrity_check') == 'ok'
assert scalar('pragma main.user_version') == 20 and scalar('pragma prior.user_version') == 20
counts = {}
changes = {}
for table in sorted(before):
    assert table.replace('_', '').isalnum()
    counts[table] = [scalar(f'select count(*) from {schema}.{table}') for schema in ('prior','main')]
    changed = scalar(f'select count(*) from (select * from prior.{table} except select * from main.{table})')
    if changed:
        changes[table] = changed
for table, columns in [('players','player_id'), ('game_rounds','player_id,round_id'), ('round_settlements','*'), ('night_wins','*'), ('task_claims','*'), ('task_clears','*'), ('task_bombs','*'),
                       ('footprint_unlocks','*'), ('footprint_city_passes','*'), ('footprint_legacy_benefits','player_id,stars,beans')]:
    missing = scalar(f'select count(*) from (select {columns} from prior.{table} except select {columns} from main.{table})')
    assert missing == 0, (table, missing)
for source in ('round_checkpoints','game_rounds'):
    condition = " where status='active'" if source == 'game_rounds' else ''
    missing = scalar(f'''select count(*) from (
        select player_id,round_id from prior.{source}{condition}
        except select player_id,round_id from main.{source}{condition}
        except select player_id,round_id from main.round_settlements)''')
    assert missing == 0, (source,missing)
active = [scalar(f"select count(*) from {name}.game_rounds where status='active'") for name in ('prior','main')]
print(json.dumps(dict(integrity='ok',schemaVersion=20,counts=counts,priorRowsChanged=changes,
    active=active,activeAndCheckpointsPreservedOrSettled=True,previousTables=len(before),newTables=sorted(after-before)), indent=2))
