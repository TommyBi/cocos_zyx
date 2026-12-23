import glob,json,sys
for p in sorted(glob.glob('output/mood-shop-review*/'+sys.argv[1]+'*/*.jsonl')):
 r=[json.loads(l) for l in open(p)]
 print(p.split('/')[-2:],len(r),sum(a['ads']-a['segments'] for a in r),[(a['level'],a['adPicks']) for a in r if a['ads']!=a['segments']][:2])
