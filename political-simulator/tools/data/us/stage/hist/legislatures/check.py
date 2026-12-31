"""python3 -I check.py <tmp dir> <OUT> <research csv> : arithmetic, sizes, completeness, control totals; prints and writes checks.csv"""
import sys,csv,json,collections,re
T,OUT,RES=sys.argv[1:4]; pack=json.load(open(T+'/pack.json')); KIND={x['usps']:x['kind'] for x in pack['st']}
C=list(csv.DictReader(open(OUT+'/composition.csv'))); out=[]
def rec(a,b,c=''): out.append(dict(check=a,result=b,detail=c)); print(a,'|',b,'|',c)
P=[r for r in C if KIND[r['usps']]=='state']; n=lambda v:int(v or 0)
bad=[r for r in C if not r['flag'].startswith('nonpartisan') and n(r['seats'])!=n(r['dem'])+n(r['rep'])+n(r['other'])+n(r['vacant'])]; rec('seats = sum of parts',f"{len(C)-len([r for r in C if r['flag'].startswith('nonpartisan')])-len(bad)} rows ok, {len(bad)} wrong",' '.join(r['start']+r['usps']+r['chamber'] for r in bad))
bad=[r for r in C if n(r['other'])!=sum(int(x.rsplit(':',1)[1]) for x in r['other_detail'].split(';') if x) and r['usps']!='PR']; rec('other = sum of other_detail',f'{len(bad)} wrong')
for y in ('2001','2009','2017','2021','2025'):
    q=[r for r in P if r['start']==y]; rec(f'{y}: state chambers present',len(q),f"{len({r['usps'] for r in q})} states")
    diff=[]; na=0
    for r in C:
        if r['start']!=y: continue
        x=pack['days'][y+'-01-21'][int(r['st'])]; v=x['l'] if r['chamber']=='L' else x['u']; v=v and v.get('v')
        if v is None or KIND[r['usps']]!='state': na+=1; continue
        if v!=n(r['seats']): diff.append(f"{r['usps']} {r['chamber']} pack {v} documented {r['seats']}")
    rec(f'{y}: chamber sizes against ruleAt()',f'{len(diff)} differences',('; '.join(diff)))
    c=collections.Counter((r['control'] or r['control_note_code']) for r in q); rec(f'{y}: chambers by control',' '.join(f'{k}={v}' for k,v in sorted(c.items())))
    L=collections.Counter()
    for u in {r['usps'] for r in q}:
        s=[r['control'] for r in q if r['usps']==u]; L['nonpartisan' if u=='NE' else 'D' if s==['D','D'] else 'R' if s==['R','R'] else 'split_or_other']+=1
    rec(f'{y}: legislatures D / R / split_or_other / nonpartisan',f"{L['D']} / {L['R']} / {L['split_or_other']} / {L['nonpartisan']}",'split_or_other: '+' '.join(sorted(u for u in {r['usps'] for r in q} if u!='NE' and sorted({r['control'] for r in q if r['usps']==u}) not in (['D'],['R']))))
    rec(f'{y}: seats D / R / other / vacant (49 partisan legislatures)',f"{sum(n(r['dem']) for r in q)} / {sum(n(r['rep']) for r in q)} / {sum(n(r['other']) for r in q)} / {sum(n(r['vacant']) for r in q)}",f"total with Nebraska {sum(n(r['seats']) for r in q)}")
pub=list(csv.DictReader(open(sys.argv[4]))) 
for p in pub: rec(f"published total {p['start']}: {p['what']}",p['value'],p['source'])
d=[]
for r in csv.DictReader(open(RES)):
    m=[x for x in P if x['start']=='2025' and x['usps']==r['abbr'] and x['chamber']==({'upper':'U','lower':'L'}.get(r['house']))]
    if m and r['dem_before'] and m[0]['dem']:
        a=n(m[0]['dem'])-int(r['dem_before']); b=n(m[0]['rep'])-int(r['rep_before'])
        if a or b: d.append((abs(a)+abs(b),f"{r['abbr']} {m[0]['chamber']} 2025 {m[0]['dem']}/{m[0]['rep']} -> before Nov 2026 {r['dem_before']}/{r['rep_before']}"))
rec('2025 against facts-states-2026 (before the November 2026 election)',f'{len(d)} chambers changed, {sum(x[0]>6 for x in d)} by more than 6 seats in sum',' ; '.join(x[1] for x in sorted(d,reverse=True)))
f=csv.DictWriter(open(OUT+'/checks.csv','w'),fieldnames=['check','result','detail'],lineterminator='\n'); f.writeheader(); f.writerows(out)
