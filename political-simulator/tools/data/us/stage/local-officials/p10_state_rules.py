#!/usr/bin/env python3
"""50-state (+DC) local rules table with a proof level per cell.
usage: python3 -I p10_state_rules.py <isd2012_dir> <elective_offices_1992_key_county_offices.csv> <isd2012_state_summary.csv> <raw_wikipedia_dir> <stage_dir> <elective_offices_1992.csv>
Proof levels:  O    = the value is supported by an official Census Bureau text opened here (ISD 2012; or 1992 Census of Governments
                      'Popularly Elected Officials' Appendix A, parsed by the census-governments family) - note the vintage in *_proof
               W    = supported by the cached English Wikipedia article text (revision of late 2026)
               M    = typed from model memory, NOT verified against any opened source
Values come from rules_data.py; this script only tests them."""
import sys,re,csv,os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from rules_data import R
isd_dir,c92f,isdsum,wpdir,st,off92f=sys.argv[1:7]
NAME={'AL':'Alabama','AK':'Alaska','AZ':'Arizona','AR':'Arkansas','CA':'California','CO':'Colorado','CT':'Connecticut','DE':'Delaware','DC':'District of Columbia','FL':'Florida','GA':'Georgia','HI':'Hawaii','ID':'Idaho','IL':'Illinois','IN':'Indiana','IA':'Iowa','KS':'Kansas','KY':'Kentucky','LA':'Louisiana','ME':'Maine','MD':'Maryland','MA':'Massachusetts','MI':'Michigan','MN':'Minnesota','MS':'Mississippi','MO':'Missouri','MT':'Montana','NE':'Nebraska','NV':'Nevada','NH':'New Hampshire','NJ':'New Jersey','NM':'New Mexico','NY':'New York','NC':'North Carolina','ND':'North Dakota','OH':'Ohio','OK':'Oklahoma','OR':'Oregon','PA':'Pennsylvania','RI':'Rhode Island','SC':'South Carolina','SD':'South Dakota','TN':'Tennessee','TX':'Texas','UT':'Utah','VT':'Vermont','VA':'Virginia','WA':'Washington','WV':'West Virginia','WI':'Wisconsin','WY':'Wyoming'}
norm=lambda s: re.sub(r'\s+',' ',s.replace('\u00ad','').replace('’',"'"))
isd={s:norm(open(f'{isd_dir}/{s}.txt').read()) for s in NAME}
c92={r['state']:r for r in csv.DictReader(open(c92f))}
summ={r['st']:r for r in csv.DictReader(open(isdsum))}
off92={}
for x in csv.DictReader(open(off92f)): off92.setdefault(x['state'],[]).append(x)
sh=open(wpdir+'/page_Sheriff_United_States_.wikitext').read()
shsec={}
for m in re.finditer(r'(?ms)^===\s*([^=\n]+?)\s*===\n(.*?)(?=^===[^=]|^==[^=])',sh): shsec[m.group(1).strip()]=norm(m.group(2))
sh_lead=norm(sh[:sh.index('==Duties==')])
da=norm(open(wpdir+'/page_District_attorney.wikitext').read())
ce={r['state']:r for r in csv.DictReader(open(st+'/wp_county_executives_by_state.csv'))}
WORD={2:'two',3:'three',4:'four',5:'five',6:'six',8:'eight'}
def snip(text,m,w=110): return text[max(0,m.start()-40):m.end()+w].strip()
rows=[]
for s,(unit,bodies,cexec,shsel,shterm,ptitle,psel,pterm,punit,sb,sbre,sbpart,mpart,mtime,special) in R.items():
    n=NAME[s]; r=dict(st=s,state=n,county_unit=unit)
    # --- county governing body vs ISD 2012
    found=[b for b in bodies if re.search(re.escape(b).replace(r'\ ',r'[ -]?'),isd[s],re.I)]
    r['county_body']=' / '.join(bodies) if bodies else 'none'
    if not bodies:
        m=re.search(r'not counted as (?:separate )?(?:county )?governments|no county governments|no associated governmental structure|county government was abolished',isd[s],re.I)
        r['county_body_proof']='O (ISD 2012)' if m else 'M'; r['county_body_evidence']=snip(isd[s],m) if m else ''
    else:
        r['county_body_proof']='O (ISD 2012)' if len(found)==len(bodies) else ('O partial (ISD 2012: '+'; '.join(found)+') + M' if found else 'M')
        m=re.search(r'[^.]*govern(?:ing|ed)[^.]*\.',isd[s][isd[s].find('GOVERNMENTS ('):][:3000]); r['county_body_evidence']=m.group(0).strip()[:260] if m else ''
    # --- areas without county government (ISD 2012 sentence, verbatim)
    m=re.search(r'(There are no areas in [A-Z][a-z ]+ lacking county government|The entire area of the state[^.]*\.|[^.]*not counted as (?:separate )?(?:county )?governments[^.]*\.|[^.]*no county governments[^.]*\.|[^.]*no associated governmental structure[^.]*\.)',isd[s])
    r['county_coverage_isd2012']=m.group(0).strip()[:300] if m else ''
    # --- county executive vs Wikipedia 'County executive' table
    r['county_executive']=cexec; row=ce.get(n)
    r['county_executive_wp']=row['text'][:600] if row else ''
    r['county_executive_proof']='W (state row of the County executive table, see county_executive_wp; wording of this cell is M)' if row else ('M' if not cexec.startswith('none') else 'M (W-consistent: state absent from the Wikipedia table of states with elected county executives)')
    # --- sheriff
    c=c92.get(n,{}); t92=c.get('sheriff_term',''); l92=c.get('sheriff_level','')
    r['sheriff_selection']=shsel; r['sheriff_term_years']=shterm or ''
    r['sheriff_1992_official']=f"{l92} {t92} {c.get('sheriff_title','')}".strip() or 'no elective sheriff listed'
    proofs=[]
    if shterm:
        if t92 and str(shterm)==t92: proofs.append('O (COG 1992 App.A)')
        sec=shsec.get(n,''); pat=rf"(?:{WORD[shterm]}|{shterm})[- ]year"
        m=re.search(pat,sec,re.I)
        if m and re.search(r'elect',sec,re.I): proofs.append('W (Sheriff article, state section)'); r['sheriff_evidence']=snip(sec,m,80)
        m2=re.search(rf"{WORD[shterm]}-year terms in \[\[{n}\]\]",sh_lead)
        if m2: proofs.append('W (Sheriff article, summary sentence)')
        if t92 and str(shterm)!=t92: proofs.append(f'DIFFERS from 1992 official term {t92}')
    else:
        if not l92: proofs.append('O-consistent (COG 1992 lists no elective sheriff)')
        else: proofs.append(f'DIFFERS from 1992 official (then elective: {l92} {t92})')
        sec=shsec.get(n,''); m=re.search(r'no (?:appointed or elected |elected |county )?sheriff|abolish|appointed|do(?:es)? not have|state troopers|State Sheriff|Division of Sheriffs',sec,re.I)
        if m: proofs.append('W (Sheriff article, state section)'); r['sheriff_evidence']=snip(sec,m,80)
    r['sheriff_proof']=' + '.join(proofs) if proofs else 'M'
    r.setdefault('sheriff_evidence','')
    # --- prosecutor
    r['prosecutor_title']=ptitle; r['prosecutor_selection']=psel; r['prosecutor_term_years']=pterm or ''; r['prosecutor_unit']=punit
    cands=[x for x in off92.get(n,[]) if re.search(r'attorney|solicitor|prosecut',x['office'],re.I) and not re.search(r'attorney general$|^attorney general|city attorney|state court|deputy',x['office'],re.I)]
    keys=[k.strip().lower().replace("’","'") for k in re.split(r' \(| / | \+ ',ptitle.replace(')','')) if k.strip()]
    stem=lambda t: frozenset(re.sub(r"'s$|s$",'',w) for w in re.findall(r"[a-z']+",t.lower().replace("’","'")) if w not in('and',))
    def match(x):
        o=stem(x['office'])
        if o==frozenset(['attorney']): return x['level']=='County' and any(stem(k)==frozenset(['county','attorney']) for k in keys)
        return any(o==stem(k) or (len(o)>=2 and (o<=stem(k) or stem(k)<=o)) for k in keys if stem(k))
    hit=[x for x in cands if match(x)]
    best=hit[0] if hit else None
    r['prosecutor_1992_official']='; '.join(sorted({f"{x['office']} [{x['level']}; term {x['term_years'] or '?'}; area: {x['election_area'] or '?'}]" for x in cands})) or 'no elective prosecutor listed'
    tp=[]
    if best: tp.append('O (COG 1992 App.A)')
    key=keys[0].rstrip('s') if keys else ''
    k2={'district attorney':"''District attorney''",'state attorney':"''State's attorney''","state's attorney":"''State's attorney''","commonwealth's attorney":"''Commonwealth's attorney''",'county attorney':"''County attorney''",'county prosecutor':"''County prosecutor''",'circuit solicitor':"''Solicitor''",'prosecuting attorney':"''Prosecuting attorney''"}.get(key)
    if k2:
        i=da.find(k2); j=da.find(" ''",i+len(k2)+30); para=da[i:(j if j>0 else i+900)][:1200] if i>=0 else ''
        if re.search(r'\[\['+re.escape(n)+r'(?: \([^)]*\))?(?:\|[^\]]*)?\]\]',para) or (n=='South Carolina' and 'South Carolina' in para): tp.append('W (District attorney article, nomenclature)')
    if n in('Rhode Island','Delaware','District of Columbia') and re.search(r'In \[\[Rhode Island\]\] and \[\[Delaware\]\], criminal prosecutions are handled by the \[\[state attorney general\]\]',da): tp.append('W (District attorney article)')
    r['prosecutor_title_proof']=' + '.join(tp) if tp else 'M'
    sp=[]
    if psel.startswith('elected') and best: sp.append('O (COG 1992 App.A: elective office)')
    if n=='New Jersey' and re.search(r'New Jersey\]\]\. This role differs from most other states as it is appointed',da): sp.append('W (District attorney article)')
    if n in('Virginia','Kentucky') and 'elected in their respective jurisdictions in both Virginia and Kentucky' in da: sp.append('W (District attorney article)')
    if n=='South Carolina' and "One solicitor is elected for each of the state's 16 judicial circuits" in da: sp.append('W (District attorney article)')
    if not psel.startswith('elected') and not cands: sp.append('O-consistent (COG 1992 lists no elective local prosecutor)')
    r['prosecutor_selection_proof']=' + '.join(sp) if sp else 'M'
    tp=[]
    if pterm and best and str(pterm)==best['term_years']: tp.append('O (COG 1992 App.A)')
    elif pterm and best and psel.startswith('elected'): tp.append(f'DIFFERS from 1992 official term "{best["term_years"]}" -> M')
    if n=='Virginia' and 'terms of four years and six years, respectively' in da and pterm==4: tp.append('W (District attorney article)')
    if n=='Kentucky' and 'terms of four years and six years, respectively' in da and pterm==6: tp.append('W (District attorney article)')
    r['prosecutor_term_proof']=' + '.join(tp) if tp else 'M'
    up=[]
    if best:
        ar=best['election_area'].lower(); pu=punit.lower()
        if (ar in('at large','county') and pu.startswith('county')) or ('circuit' in ar and 'circuit' in pu) or ('dist' in ar and 'district' in pu): up.append(f"O (COG 1992 App.A: election area '{best['election_area']}')")
        elif ar and not ar.startswith('see'): up.append(f"DIFFERS from 1992 official election area '{best['election_area']}' -> M")
    if n=='South Carolina' and '16 judicial circuits' in da: up.append('W (District attorney article)')
    r['prosecutor_unit_proof']=' + '.join(up) if up else 'M'
    # --- school boards vs ISD 2012
    r['school_board_selection']=sb; m=re.search(sbre,isd[s],re.I)
    r['school_board_proof']='O (ISD 2012)' if m else 'M'; r['school_board_evidence']=snip(isd[s],m,150)[:300] if m else ''
    r['school_board_partisan']=sbpart; r['school_board_partisan_proof']='M'
    r['municipal_partisan']=mpart; r['municipal_partisan_proof']='M'
    r['municipal_election_timing']=mtime; r['municipal_timing_proof']='M'
    # --- townships / dependent school systems: counts straight from the ISD 2012 headings
    q=summ.get(s,{}); r['township_govs_2012']=q.get('township_govs',''); r['school_district_govs_2012']=q.get('school_district_govs',''); r['dependent_school_systems_2012']=q.get('dependent_school_systems','')
    r['township_proof']='O (ISD 2012 heading count, regex-extracted by census-governments family)'
    r['special_notes']=special; r['special_notes_proof']='M'
    rows.append(r)
cols=['st','state','county_unit','county_body','county_body_proof','county_body_evidence','county_coverage_isd2012','county_executive','county_executive_proof','county_executive_wp','sheriff_selection','sheriff_term_years','sheriff_proof','sheriff_1992_official','sheriff_evidence','prosecutor_title','prosecutor_title_proof','prosecutor_selection','prosecutor_selection_proof','prosecutor_term_years','prosecutor_term_proof','prosecutor_unit','prosecutor_unit_proof','prosecutor_1992_official','school_board_selection','school_board_proof','school_board_evidence','school_board_partisan','school_board_partisan_proof','municipal_partisan','municipal_partisan_proof','municipal_election_timing','municipal_timing_proof','township_govs_2012','school_district_govs_2012','dependent_school_systems_2012','township_proof','special_notes','special_notes_proof']
with open(st+'/state_local_rules.csv','w',newline='') as f:
    w=csv.DictWriter(f,fieldnames=cols); w.writeheader(); w.writerows(rows)
import collections
for k in[c for c in cols if c.endswith('_proof')]:
    cnt=collections.Counter('O' if v[k].startswith('O (') else 'O-consistent/partial' if v[k].startswith('O') else 'W' if v[k].startswith('W') else 'DIFF' if v[k].startswith('DIFF') else 'M' for v in rows)
    print(k.ljust(30),dict(cnt), '| M:',' '.join(v['st'] for v in rows if not v[k].startswith(('O','W'))))
print('sheriff: term differs from 1992:',[(v['st'],v['sheriff_term_years'],v['sheriff_1992_official'],v['sheriff_proof']) for v in rows if 'DIFFERS' in v['sheriff_proof']])
print('elected sheriffs states:',sum(1 for v in rows if v['sheriff_selection'].startswith('elected')),' by term:',collections.Counter(v['sheriff_term_years'] for v in rows if v['sheriff_selection'].startswith('elected')))
