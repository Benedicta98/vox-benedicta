"""Internal checks of the staged tables; also writes identity_candidates.csv and downloads.csv"""
import sys; sys.path.insert(0,sys.argv[1])
from net import *
import csv,re,collections,unicodedata
O=U+'/stage/hist2/mayors/'; rd=lambda f:list(csv.DictReader(open(f,encoding='utf-8')))
R=rd(O+'mayors.csv')
for r in R: r['person_key']=r['person_key'][1:] if r['key_type'] in('pack','wikidata') else r['person_key']     # the staged key is r + this
C=rd(TMP+'/cities.csv'); P=rd(TMP+'/persons.csv'); H=[r for r in R if r['status']=='held']
hi=lambda s:s+{4:'-01-01',7:'-01',10:'',0:'0000-00-00'}[len(s)]
def ck(n,x): print(f'{n}: {x}')
ck('rows',(len(R),len(C)*5)); ck('duplicate day+city',len(R)-len({(r['day'],r['geoid']) for r in R}))
ck('since later than the start day',[ (r['day'],r['city'],r['since']) for r in H if hi(r['since'])>r['day']])
bad=[r for r in H if re.search(r'\d|\(|elect|vacant',r['name']) or ' ' not in r['name']]; ck('odd names',[(r['day'],r['city'],r['name']) for r in bad])
ck('party codes',collections.Counter(r['party'] for r in H))
pk={p['key']:p for p in P}; ck('pack keys unknown',sum(1 for r in H if r['key_type']=='pack' and r['person_key'] not in pk))
def nz(s): return re.sub(r'[^a-z ]','',unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower().replace('.',' ')).split()
def fl(s): w=[x for x in nz(s) if x not in('jr','sr','ii','iii','iv')]; return (w[0],w[-1]) if w else ('','')
sameC=collections.defaultdict(set); k2=collections.defaultdict(set)
for r in H: sameC[r['geoid'],fl(r['name'])[1]].add(r['person_key']); k2[r['person_key']].add((r['geoid'],r['city']))
nm=collections.defaultdict(set)
for r in H: nm[r['person_key']].add(r['name'])
ck('same surname, same city, different keys',[(g,l,[(k,sorted(nm[k])) for k in v]) for (g,l),v in sameC.items() if len(v)>1])
ck('one key in several cities',[(k,sorted(v),sorted(nm[k])) for k,v in k2.items() if len(v)>1])
ck('one key, surnames differ',[(k,sorted(v)) for k,v in nm.items() if len({fl(x)[1] for x in v})>1])
# alternation: holder A at d1, B at d2, A's since
by=collections.defaultdict(list)
for r in H: by[r['geoid']].append(r)
z=[]
for g,v in by.items():
    v.sort(key=lambda r:r['day'])
    for a,b in zip(v,v[1:]):
        if a['person_key']!=b['person_key'] and hi(b['since'])<=a['day'] : z.append((a['city'],a['day'],a['name'],b['day'],b['name'],b['since']))
        if a['person_key']==b['person_key'] and a['since'][:4]!=b['since'][:4]: z.append(('SINCE',a['city'],a['name'],a['day'],a['since'],b['day'],b['since']))
ck('since contradicts an earlier start day',z)
# identity with 2027 row
c27={c['geoid']:c for c in C}; w=[]
for r in H:
    c=c27[r['geoid']]
    if r['day']=='2025-01-21' and c['start2027'] and c['start2027']<='2025-01-21' and c['key'] and c['key']!=r['person_key']: w.append((c['name'],c['usps'],c['name2027'],c['start2027'],c['conf'],'staged',r['name'],r['since'],r['n_sources'],r['sources'][:80]))
    if r['day']=='2025-01-21' and c['start2027']>'2025-01-21' and c['key']==r['person_key']: w.append(('START',c['name'],c['usps'],c['name2027'],c['start2027'],'staged since',r['since']))
ck('2025 holder against the 2027 pack row',len(w)); [print('  ',x) for x in w]
u=[c for c in C if c['key'] and c['start2027'] and c['start2027']<='2025-01-21']; st={r['geoid']:r for r in R if r['day']=='2025-01-21'}
ck('pack names a holder in office since before 2025-01-21 but the cell is u',[(c['name'],c['usps'],c['name2027'],c['start2027'],c['conf']) for c in u if st[c['geoid']]['status']=='u'])
ps=collections.defaultdict(list)
for p in P: ps[fl(p['name'])].append(p)
def pst(p): return set(re.findall(r'(?:[A-Z]+O|G|CJ|U|L|H|S|D):([A-Z]{2})',p['codes']))
cand={}
for r in H:
    if r['key_type']=='pack': continue
    for p in ps.get(fl(r['name']),[]):
        if r['usps'] in pst(p) : cand[r['person_key'],p['key']]=dict(staged_key=r['person_key'],staged_name=r['name'],usps=r['usps'],city=r['city'],pack_key=p['key'],pack_name=p['name'],pack_offices=p['codes'][:120],pack_wikidata=p['qid'],staged_wikidata=r['wikidata'])
for r in H:                                    # the same full name in another place of the state, one of them already in the pack
    for q in H:
        if r['key_type']=='provisional' and q['key_type']=='pack' and r['usps']==q['usps'] and r['geoid']!=q['geoid'] and r['person_key']!=q['person_key'] and fl(r['name'])==fl(q['name']): cand[r['person_key'],q['person_key']]=dict(staged_key=r['person_key'],staged_name=r['name'],usps=r['usps'],city=r['city'],pack_key=q['person_key'],pack_name=q['name'],pack_offices=pk[q['person_key']]['codes'][:120]+(' (in office elsewhere on the same day: two persons)' if r['day']==q['day'] else ''),pack_wikidata='',staged_wikidata='')
cand=[cand[k] for k in sorted(cand)]
with open(O+'identity_candidates.csv','w',newline='') as h:
    x=csv.DictWriter(h,'staged_key staged_name usps city pack_key pack_name pack_offices pack_wikidata staged_wikidata'.split(),lineterminator='\n'); x.writeheader(); x.writerows(cand)
ck('identity candidates',len(cand))
# precision: a day in the 2027 row must not be finer than the Wikidata statement behind it
WD=json.load(open(TMP+'/wd_terms.json')); uni={r['geoid']:r['qid'] for r in rd(U+'/stage/local-officials/_universe_step1.csv')}; pr=collections.defaultdict(set)
for t in WD:
    if t.get('start'): pr[t['item'],t['person'],t['start'][:10]].add(t.get('sp'))
ck('day precision finer than the source',[(r['day'],r['city'],r['since']) for r in H if r['since_source'] in('P27','WD') and len(r['since'])==10 and pr[uni[r['geoid']],r['wikidata'],r['since']] and '11' not in pr[uni[r['geoid']],r['wikidata'],r['since']]])
ck('article dated after the start day as only support',[(r['day'],r['city']) for r in H if r['how']=='snapshot' and re.search(r'\((\d{4}-\d\d-\d\d)\)',r['sources']) and re.search(r'\((\d{4}-\d\d-\d\d)\)',r['sources']).group(1)>r['day']])
ck('acting',[(r['day'],r['city'],r['name']) for r in H if 'acting' in r['flags'].split()])
D=[json.loads(l) for l in open(RAW+'/downloads.jsonl')]; last={d['file']:d for d in D if os.path.exists(RAW+'/'+d['file'])}
with open(O+'downloads.csv','w',newline='') as h:
    x=csv.writer(h,lineterminator='\n'); x.writerow('file host kind downloaded bytes sha256 licence'.split())
    for f in sorted(last): d=last[f]; wd='wikidata' in d['url']; x.writerow([f,d['url'].split('/')[2],f.split('/')[0],d['date'],d['bytes'],d['sha256'],'CC0 1.0' if wd else 'CC BY-SA 4.0 (facts only)'])
ck('downloads',len(last))
