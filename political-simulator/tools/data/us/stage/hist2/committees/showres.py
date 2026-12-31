import json,glob,re,sys
b='/tmp/claude-0/s/897627055868/scratchpad/us/raw/hist2/congressgov/'
for c,t in [a.split('/') for a in sys.argv[2:]]:
  L={}
  for f in glob.glob(f'{b}bill_{c}_{t}_limit*'):
    j=json.load(open(f)); n=j['pagination']['count']
    for x in j['bills']: L[int(x['number'])]=x
  print('##',c,t,n,len(L))
  for k in sorted(L):
    x=L[k]
    if k<=int(sys.argv[1]) and re.search('appoint|member|chair|ommittees|procedure|party|electing',x['title'],re.I): print(' ',k,x['title'][:130],x['latestAction']['actionDate'],x['latestAction']['text'][:60])
