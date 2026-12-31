import json,glob,sys
b='/tmp/claude-0/s/897627055868/scratchpad/us/raw/hist2/congressgov/'
for a in sys.argv[2:]:
  c,t,n=a.split('/')
  try: j=json.load(open(f'{b}bill_{c}_{t}_{n}_summaries.json'))
  except Exception as e: print(a,'none',e); continue
  if not j['summaries']: print(a,'EMPTY')
  for s in j['summaries'][-1:]: print('##',a,s['actionDate'],s['actionDesc'],'|',s['text'][:int(sys.argv[1])])
