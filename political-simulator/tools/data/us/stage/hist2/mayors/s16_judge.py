"""Which dated city articles prove a holder.  A = revision online on the start day, B = start day + 30, C = start day + 130.
A name counts only if A gives it and a second, different revision (B or C) repeats it; a different name in C, or a stated term end before the
start day without a sign of re-election, rejects it.  -> snap_ok.json, snap_rejected.json; also chosen_by.json (how the city's present article says the mayor is chosen)"""
import sys; sys.path.insert(0,sys.argv[1])
from pages import *
import csv,re,unicodedata,collections
rj=lambda n:json.load(open(TMP+'/'+n)) if os.path.exists(TMP+'/'+n) else {}
Sb,Sa,Sc=rj('snaps.json'),rj('snaps_a.json'),rj('snaps_c.json'); Tb,Ta,Tc=rj('snap_terms.json'),rj('snap_terms_a.json'),rj('snap_terms_c.json'); Sd,Td=rj('snaps_d.json'),rj('snap_terms_d.json'); LV=json.load(open(RAW+'/later_verifier.json'))
no=lambda s:re.sub(r' +',' ',re.sub(r'[^a-z ]',' ',unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower())).strip()
last=lambda s:[x for x in no(s).split() if x not in('jr','sr','ii','iii','iv')][-1]
def near(x,y):                      # one letter apart (McKay / McCay, Siver / Silver)
    if abs(len(x)-len(y))>1 or min(len(x),len(y))<4: return False
    i=0
    while i<min(len(x),len(y)) and x[i]==y[i]: i+=1
    return x[i+1:]==y[i+1:] or x[i+1:]==y[i:] or x[i:]==y[i+1:]
same=lambda x,y:last(x)==last(y) or last(x) in no(y).split() or last(y) in no(x).split() or no(x).split()[0]==no(y).split()[0] and near(last(x),last(y))
cities={r['geoid']:r for r in csv.DictReader(open(TMP+'/cities.csv'))}
# change shown by C was read by hand: a spring election after the start day (the reason names the document)
KEEP=json.load(open(sys.argv[1]+'/spring_changes.json')) if os.path.exists(sys.argv[1]+'/spring_changes.json') else {}
ok={};rej={}
for k in sorted(set(Tb)|set(Ta)|set(Sa)):
    g,d=k.split('|')
    a,ra=(Ta.get(k),(Sa.get(k) or {}).get('revid')) if k in Sa else (Tb.get(k),Sb[k]['revid']) if k in Sb and Sb[k].get('ts','9')[:10]<=d else (None,None)
    b=Tb.get(k); c=Tc.get(k); rb=(Sb.get(k) or {}).get('revid'); rc=(Sc.get(k) or {}).get('revid'); cd=(Sc.get(k) or {}).get('ts','')[:10]
    v=LV.get(k) or {}
    if not c and v.get('k')=='snap' and v.get('revid') and a and last(a['name']) in no(' '.join(v.get('lead') or [])).split():
        te=re.findall(r'term ends (?:on )?([A-Z][a-z]+ \d+, \d{4})',' '.join(l for l in v['lead'] if last(a['name']) in no(l).split() and 'leader_name' in l)); c=dict(a,ref=f"{v['title']}@{v['revid']}",date=v['ts'][:10],term_end=te[0][-4:] if te else ''); rc=v['revid']; cd=v['ts'][:10]
    def out(why): rej[k]=dict(why=why,term=a and dict(a,ref=a['ref']+f" ({a['date']})"),later=[x['name'] for x in (b,c) if x and a and not same(x['name'],a['name'])],a=a and a['name'],a_ref=a and a['ref']+f" ({a['date']})",b=b and b['name'],b_ref=b and b['ref']+f" ({b['date']})",c=c and c['name'],c_ref=c and c['ref']+f" ({c['date']})")
    if k not in Sa and not a: out('start_day_revision_not_fetched'); continue
    if not a: out('no_name_in_the_revision_of_the_start_day'); continue
    e=Td.get(k); re_=(Sd.get(k) or {}).get('revid')
    if e and not same(e['name'],a['name']): e=None
    second=[x for x,r in ((b,rb),(c,rc),(e,re_)) if x and r!=ra and same(x['name'],a['name'])]
    if a['term_end'] and len(a['term_end'])==10 and a['term_end']<=d and not any(x['term_end'][:4]>=d[:4] and x['term_end']!=a['term_end'] for x in second if x['term_end']): out('stated_term_ended_before_the_start_day'); continue
    if c and not same(c['name'],a['name']) and k not in KEEP: out('another_name_within_130_days'); continue
    if b and not c and not same(b['name'],a['name']) and k not in KEEP: out('another_name_within_30_days'); continue
    if not second and k not in KEEP: out('name_in_one_revision_only'); continue
    x=dict(a); x['ref']=f"{a['ref']} ({a['date']}) + {second[-1]['ref'].split('@')[1]} ({second[-1]['date']})" if second else f"{a['ref']} ({a['date']}); {KEEP[k]}"; x['kept']=k in KEEP; x['_c']=c and c['name']; ok[k]=x
json.dump(ok,open(TMP+'/snap_ok.json','w'),indent=0,ensure_ascii=False); json.dump(rej,open(TMP+'/snap_rejected.json','w'),indent=0,ensure_ascii=False)
print('confirmed',len(ok),'rejected',len(rej),dict(collections.Counter(x['why'] for x in rej.values())))
# how the mayor is chosen, as the city's present article states it
C=load('cityart'); base={b['item']:b.get('enwiki','') for b in json.load(open(U+'/stage/local-officials/_wd_base.json'))}; uni={r['geoid']:r['qid'] for r in csv.DictReader(open(U+'/stage/local-officials/_universe_step1.csv'))}
def cl(t): 
    t=re.sub(r'<ref[^>]*/>|<ref.*?</ref>','',t,flags=re.S); t=re.sub(r'\[\[(?:[^\]|]*\|)?([^\]]*)\]\]',r'\1',t); return re.sub(r'[ \t]+',' ',re.sub(r"'''?|&nbsp;",' ',t))
NOT=r'(?!\W{0,2}(?:pro|-))'
CO=[r'(?<!vice )(?<!vice-)(?<!deputy )mayor\b'+NOT+r'[^.\n]{0,80}\b(?:is|are) (?:\w+ )?(?:selected|chosen|appointed|elected|picked|named)[^.\n]{0,60}\b(?:by|from among|from|among) (?:and (?:from )?among )?(?:the |its |fellow |their )?(?:other )?(?:city |town )?(?:council|members|commission|peers)',
 r'(?:council|commission|council members|commissioners)[^.\n]{0,60}\b(?:selects?|chooses?|choose|appoints?|elects?)\b (?:a|the|its|one of|from|an?)(?: own| among)?[^.\n]{0,50}\b(?<!vice )(?<!vice-)(?<!deputy )mayor\b'+NOT,
 r'(?<!vice )(?<!deputy )(?:mayor|mayorship)\b[^.\n]{0,50}\brotates|chosen annually by the city council|mayor is rotated|council members take turns rotating']
DI=[r'directly[- ]elected mayor',r'mayor[^.\n]{0,60}(?:directly|popularly) elected',r'mayor[^.\n]{0,60}elected (?:at[- ]large|city-?wide|separately|directly|by (?:the )?(?:voters|residents|citizens|popular|people))']
o={}
for g in cities:
    t=resolve(C,base.get(uni[g]) or ''); 
    if not t: continue
    x=cl(C['pages'][t]['text']); f=lambda P:next((m.group(0) for p in P for m in [re.search(p,x,re.I)] if m),'')
    c,e=f(CO),f(DI); o[g]=dict(v='council' if c and not e else 'direct' if e and not c else '',ref=f"{t}@{C['pages'][t]['revid']}" if bool(c)!=bool(e) else '',text=(c or e)[:120]); y=re.search(r'(?<!vice )(?<!deputy )mayor\b(?! pro)[^.\n]{0,80}(?:one-year|one year|annual|rotat)|annually[^.\n]{0,60}(?<!vice )mayor\b(?! pro)',x,re.I); o[g]['yearly']=bool(o[g]['v']=='council' and y)
json.dump(o,open(TMP+'/chosen_by.json','w'),indent=0,ensure_ascii=False); print('chosen by',collections.Counter(x['v'] for x in o.values()),'yearly',sum(x['yearly'] for x in o.values()))
