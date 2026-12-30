#!/usr/bin/env python3
"""Universe of 'cities >= 50,000': Census Vintage 2025 subcounty estimates (sub-est2025.csv, cached by the census-people family).
 - incorporated places (SUMLEV 162, includes the '(balance)' rows of consolidated cities) with POPESTIMATE2025 >= 50000
 - minor civil divisions (SUMLEV 061) >= 50000 that are NOT coextensive with an incorporated place (towns/townships: NY, NJ, PA, MI, MA, CT ...)
usage: python3 -I p01_universe.py <sub-est2025.csv> <wikidata fips_places json> <out_csv>
Matches each unit to a Wikidata item through P774 (FIPS 55-3) normalised to 7 digits (state+place / state+cousub code)."""
import sys,csv,json,re,collections
src,wdj,out=sys.argv[1:4]
USPS={'01':'AL','02':'AK','04':'AZ','05':'AR','06':'CA','08':'CO','09':'CT','10':'DE','11':'DC','12':'FL','13':'GA','15':'HI','16':'ID','17':'IL','18':'IN','19':'IA','20':'KS','21':'KY','22':'LA','23':'ME','24':'MD','25':'MA','26':'MI','27':'MN','28':'MS','29':'MO','30':'MT','31':'NE','32':'NV','33':'NH','34':'NJ','35':'NM','36':'NY','37':'NC','38':'ND','39':'OH','40':'OK','41':'OR','42':'PA','44':'RI','45':'SC','46':'SD','47':'TN','48':'TX','49':'UT','50':'VT','51':'VA','53':'WA','54':'WV','55':'WI','56':'WY'}
rows=list(csv.DictReader(open(src,encoding='latin-1')))
places=[r for r in rows if r['SUMLEV']=='162' and int(r['POPESTIMATE2025'])>=50000]
pnames={(r['STATE'],r['NAME']) for r in rows if r['SUMLEV']=='162'}
base=lambda n: re.sub(r' (city|town|township|village|borough|City township|charter township|plantation)$','',n)
pbase={(r['STATE'],base(r['NAME'])):int(r['POPESTIMATE2025']) for r in rows if r['SUMLEV'] in('162','170')}
def coext(r):   # MCD coextensive with (or dominated by) an incorporated place of the same name, e.g. Connecticut town/city pairs
    p=pbase.get((r['STATE'],base(r['NAME'])));  return p is not None and abs(p-int(r['POPESTIMATE2025']))<=0.06*int(r['POPESTIMATE2025'])
mcd=[r for r in rows if r['SUMLEV']=='061' and int(r['POPESTIMATE2025'])>=50000 and (r['STATE'],r['NAME']) not in pnames and r['FUNCSTAT'] in('A','B','C') and not coext(r)]
# manual Wikidata matches where P774 carries an older/other code (looked up by label, see raw/local-officials/wikidata/fix_*.json)
FIX={'2148006':'Q43668','1571550':'Q18094','2146027':'Q49241','1349008':'Q219656','2267303':'Q70735459','4827876':'Q920528','4813684':'Q620310','2540675':'Q54179','0947515':'Q755798'}
wd=collections.defaultdict(list)
for b in json.load(open(wdj))['results']['bindings']:
    code=re.sub(r'\D','',b['fips']['value'])
    wd[code].append((b['item']['value'].rsplit('/',1)[1],b['itemLabel']['value'],float(b['pop']['value'])))
res=[]
for kind,lst in(('place',places),('mcd',mcd)):
    for r in lst:
        code=r['STATE']+(r['PLACE'] if kind=='place' else r['COUSUB'])
        cands=sorted(set(wd.get(code,[])),key=lambda c:-c[2])
        # P1082 can carry several values -> keep distinct items only
        items=[];seen=set()
        if code in FIX: cands=[(FIX[code],'(manual match)',0)]
        for c in cands:
            if c[0] not in seen: seen.add(c[0]); items.append(c)
        res.append(dict(kind=kind,geoid=code,county_fips=(r['STATE']+r['COUNTY']) if kind=='mcd' else '',usps=USPS[r['STATE']],name=r['NAME'],funcstat=r['FUNCSTAT'],pop2020_base=r['ESTIMATESBASE2020'],pop2025=r['POPESTIMATE2025'],qid=items[0][0] if items else '',wd_label=items[0][1] if items else '',n_wd_candidates=len(items),alt_qids='|'.join(c[0] for c in items[1:])))
res.sort(key=lambda r:-int(r['pop2025']))
for i,r in enumerate(res): r['rank2025']=i+1
with open(out,'w',newline='') as f:
    w=csv.DictWriter(f,fieldnames=['rank2025']+[k for k in res[0] if k!='rank2025']); w.writeheader(); w.writerows(res)
print('places',len(places),'mcd',len(mcd),'total',len(res),'matched',sum(1 for r in res if r['qid']),'multi',sum(1 for r in res if r['n_wd_candidates']>1))
print('unmatched:',[(r['name'],r['usps'],r['geoid'],r['pop2025']) for r in res if not r['qid']])
print('multi:',[(r['name'],r['usps'],r['wd_label'],r['alt_qids']) for r in res if r['n_wd_candidates']>1][:20])
print('sum pop places',sum(int(r['pop2025']) for r in res if r['kind']=='place'))
