#!/usr/bin/env python3
"""Row counts, sanity checks and a size test of the recommended compact extract.
usage: python3 -I p18_manifest.py <stage_dir>   -> MANIFEST.txt, compact_preview.json (size check only, not game data), mayor_bio_offices_wp.csv"""
import sys,csv,json,os,collections,shutil,gzip
st=sys.argv[1]; rd=lambda n: list(csv.DictReader(open(f'{st}/{n}')))
shutil.copyfile(f'{st}/_wp_mayor_terms.csv',f'{st}/mayor_bio_offices_wp.csv')
out=[]; P=lambda *a: out.append(' '.join(str(x) for x in a))
c=rd('cities_50k_mayors.csv'); pl=[r for r in c if r['kind']=='place']; mc=[r for r in c if r['kind']=='mcd']
P('cities_50k_mayors.csv rows',len(c),'= places',len(pl),'+ MCD (towns/townships not coextensive with a place)',len(mc))
P('  check: places >=50k in Census Vintage 2025 sub-est2025.csv = 824; >=100k = 343 ->',len(pl),sum(1 for r in pl if int(r['pop2025'])>=100000))
P('  check: sum POPESTIMATE2025 of the 824 places =',sum(int(r['pop2025']) for r in pl),'(New York city 8584629 =',pl[0]['pop2025'],')')
for lab,lst in(('top50',pl[:50]),('top100',pl[:100]),('top350',pl[:350]),('all824',pl),('mcd158',mc)):
    n=len(lst); f=lambda fn: sum(1 for r in lst if fn(r)); cc=collections.Counter(r['confidence'] for r in lst)
    P(f"  {lab}: head {f(lambda r:r['head_name'])}/{n}  start date {f(lambda r:r['head_start'])}  party {f(lambda r:r['head_party'])}  form {f(lambda r:r['form_of_government'])}  council size {f(lambda r:r['council_size'])}  confidence high/medium/low/none {cc['high']}/{cc['medium']}/{cc['low']}/{cc['none']}")
t=rd('wp_mayors_top50.csv'); pc=collections.Counter(r['party'] for r in t)
P('wp_mayors_top50.csv rows',len(t),'party',dict(pc),"| check vs the article's own sentence '41 Democrats, 7 Republicans, 2 Independents':",pc['Democratic']+pc['Democratic–Farmer–Labor'],pc['Republican'],pc['Independent'])
r=rd('state_local_rules.csv'); P('state_local_rules.csv rows',len(r),'(50 states + DC)')
for k in[x for x in r[0] if x.endswith('_proof')]:
    cnt=collections.Counter('O' if v[k].startswith('O (') else 'O-consistent/partial' if v[k].startswith('O') else 'W' if v[k].startswith('W') else 'M/differs' for v in r)
    P('  ',k.ljust(30),dict(cnt))
el=[v for v in r if v['sheriff_selection'].startswith('elected')]
P('  check: states electing sheriffs',len(el),'terms',dict(collections.Counter(v['sheriff_term_years'] for v in el)),"vs Wikipedia summary '4-year in 43 states, 2 NH, 3 NJ, 6 MA' (=46)")
P('  ISD 2012 township governments summed over the state headings =',sum(int(v['township_govs_2012'] or 0) for v in r),'(heading counts; not re-checked against a national table here)')
ce=rd('county_executives.csv'); P('county_executives.csv rows',len(ce),'with Wikidata holder',sum(1 for x in ce if x['wd_holder']))
ch=rd('counties_heads.csv'); P('counties_heads.csv rows',len(ch),'head named',sum(1 for x in ch if x['head_name']),'confidence',dict(collections.Counter(x['confidence'] for x in ch)))
P('wp_county_executives_by_state.csv rows',len(rd('wp_county_executives_by_state.csv')))
P('mayor_bio_offices_wp.csv rows',len(rd('mayor_bio_offices_wp.csv')),'(office groups of',len({x['title'] for x in rd('mayor_bio_offices_wp.csv')}),'mayor articles)')
P('_wd_city_heads.csv rows',len(rd('_wd_city_heads.csv')),'| _wp_city_infobox.csv rows',len(rd('_wp_city_infobox.csv')))
# ---- compact extract size test
PC={'Democratic':'D','Democratic (DFL)':'D','Republican':'R','Independent':'I','Nonpartisan':'N'}; FC={'mayor-council':'M','council-manager':'C','commission':'K','consolidated city-county':'M','township':'T','town-meeting':'T','other':'O','':''}
cities=[[x['geoid'],x['head_name'],PC.get(x['head_party'],'' if not x['head_party'] else 'O'),x['head_start'][:7],FC[x['form_of_government']],x['confidence'][:1] if x['head_name'] else ''] for x in c]
cnty=[[x['county_fips'],x['head_title'][:1],x['head_name'],PC.get(x['head_party'],''),x['confidence'][:1]] for x in ch if x['head_name']]
pr=lambda v: 'O' if v.startswith('O') else 'W' if v.startswith('W') else 'M'
rules={v['st']:[v['county_body'],v['county_executive'][:60],v['sheriff_selection'][:1],v['sheriff_term_years'],pr(v['sheriff_proof']),v['prosecutor_title'].split(' (')[0],v['prosecutor_selection'][:1],v['prosecutor_term_years'],v['prosecutor_unit'][:22],pr(v['prosecutor_term_proof']),v['school_board_selection'][:40],pr(v['school_board_proof']),v['school_board_partisan'][:12],v['municipal_partisan'][:14],v['municipal_election_timing'][:60]] for v in r}
comp={'cities':cities,'countyHeads':cnty,'rules':rules}
j=json.dumps(comp,ensure_ascii=False,separators=(',',':')); open(f'{st}/compact_preview.json','w').write(j)
P('compact_preview.json bytes',len(j.encode()),'gzip',len(gzip.compress(j.encode())),'| cities',len(json.dumps(cities,ensure_ascii=False,separators=(",",":")).encode()),'countyHeads',len(json.dumps(cnty,ensure_ascii=False,separators=(",",":")).encode()),'rules',len(json.dumps(rules,ensure_ascii=False,separators=(",",":")).encode()))
P('stage files:'); 
for f in sorted(os.listdir(st)): P('  ',f.ljust(40),os.path.getsize(f'{st}/{f}'))
open(f'{st}/MANIFEST.txt','w').write('\n'.join(out)+'\n'); print('\n'.join(out))
