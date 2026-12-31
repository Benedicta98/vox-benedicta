"""One person, one key across the tables officers, mayors and committees (and their pending rows); names shared inside a state are listed"""
import sys; sys.path.insert(0,sys.argv[1])
from net import *
import csv,re,collections,unicodedata
O=U+'/stage/hist2/'; rd=lambda f:list(csv.DictReader(open(O+f,encoding='utf-8')))
A=[('officers',r['day'],r['usps'],r['name'] or r['acting_name'],r['person_key'] or r['acting_key'],r['qid'] or r['acting_qid'],r['bioguide']) for r in rd('officers/officers.csv') if r['person_key'] or r['acting_key']]
A+=[('mayors',r['day'],r['usps'],r['name'],r['person_key'],r['wikidata'],'') for r in rd('mayors/mayors.csv') if r['person_key']]
A+=[('committees',r['day'],'',r['name'],r['person_key'],r['wikidata'],r['bioguide']) for r in rd('committees/committee_leaders.csv') if r['person_key']]
P={p['qid']:p['key'] for p in csv.DictReader(open(TMP+'/persons.csv')) if p['qid']}; K={p['key']:p for p in csv.DictReader(open(TMP+'/persons.csv'))}
bad=0
def ck(n,x): 
    global bad
    bad+=len(x); print(f'{n}: {len(x)}',*x[:20],sep='\n   ' if x else '')
q=collections.defaultdict(set); k=collections.defaultdict(set)
for a in A:
    if a[5]: q[a[5]].add(a[4]); k[a[4]].add(a[5])
ck('one QID with several keys',[(x,sorted(v)) for x,v in q.items() if len(v)>1]); ck('one key with several QIDs',[(x,sorted(v)) for x,v in k.items() if len(v)>1])
ck('QID of a pack person without the pack key',sorted({(a[0],a[3],a[4],'r'+P[a[5]]) for a in A if a[5] in P and a[4]!='r'+P[a[5]]}))
ck('r-key that is neither a pack key nor a QID',sorted({a[:5] for a in A if a[4].startswith('r') and a[4][1:] not in K and not re.fullmatch(r'rQ\d+',a[4])}))
def nk(n):
    w=[x for x in re.sub(r'[^a-z ]',' ',unicodedata.normalize('NFKD',re.sub(r'["“(][^"”)]*["”)]','',n)).encode('ascii','ignore').decode().lower()).split() if x not in('jr','sr','ii','iii','iv')]; return (w[0],w[-1]) if w else ('','')
g=collections.defaultdict(lambda:collections.defaultdict(set))
for a in A:
    if a[0]!='committees': g[a[2],nk(a[3])][a[4]].add((a[0],a[1][:4],a[3]))
ls=[(s,n,{x:sorted(v) for x,v in d.items()}) for (s,n),d in g.items() if len(d)>1]; print('same first and last name in one state under different keys (to be read):',len(ls)); [print('   ',x) for x in ls]
raise SystemExit(1 if bad else 0)
