#!/usr/bin/env python3
"""Merge the four mayor sources into the stage table of cities/towns >= 50,000 (Census Vintage 2025).
usage: python3 -I p11_cities.py <stage_dir>
Inputs (all produced by p01..p09): _universe_step1.csv, _wd_city_heads.csv, _wp_city_infobox.csv, wp_mayors_top50.csv
Output: cities_50k_mayors.csv (+ printed coverage / agreement statistics)
Sources per unit:  wp50 = Wikipedia 'List of mayors of the 50 largest cities' ; wpib = infobox of the city's Wikipedia article ;
                   wd6 = Wikidata P6 (open statement) ; wd39 = Wikidata holder (P39, open) of the city's own P1313 office.
Confidence:  high   = at least two sources name the same person (wp50 counts as curated: wp50 + any other, or wpib + Wikidata)
             medium = infobox only (article revised in late 2026), or both Wikidata routes agree with a start date >= 2023, or wp50 only
             low    = one Wikidata route only / old or missing start date / sources conflict (see conflict column)
             none   = no head of government found in any source"""
import sys,csv,re,unicodedata,collections,datetime
st=sys.argv[1]
rd=lambda n: list(csv.DictReader(open(f'{st}/{n}')))
uni=rd('_universe_step1.csv'); wd={r['geoid']:r for r in rd('_wd_city_heads.csv')}; ib={r['qid']:r for r in rd('_wp_city_infobox.csv')}; top={}
ST={'Alabama':'AL','Alaska':'AK','Arizona':'AZ','Arkansas':'AR','California':'CA','Colorado':'CO','Connecticut':'CT','Delaware':'DE','District of Columbia':'DC','Florida':'FL','Georgia':'GA','Hawaii':'HI','Idaho':'ID','Illinois':'IL','Indiana':'IN','Iowa':'IA','Kansas':'KS','Kentucky':'KY','Louisiana':'LA','Maine':'ME','Maryland':'MD','Massachusetts':'MA','Michigan':'MI','Minnesota':'MN','Mississippi':'MS','Missouri':'MO','Montana':'MT','Nebraska':'NE','Nevada':'NV','New Hampshire':'NH','New Jersey':'NJ','New Mexico':'NM','New York':'NY','North Carolina':'NC','North Dakota':'ND','Ohio':'OH','Oklahoma':'OK','Oregon':'OR','Pennsylvania':'PA','Rhode Island':'RI','South Carolina':'SC','South Dakota':'SD','Tennessee':'TN','Texas':'TX','Utah':'UT','Vermont':'VT','Virginia':'VA','Washington':'WA','West Virginia':'WV','Wisconsin':'WI','Wyoming':'WY'}
def nk(n):
    n=unicodedata.normalize('NFKD',n).encode('ascii','ignore').decode().lower()
    n=re.sub(r'\b(jr|sr|ii|iii|iv)\b\.?','',n); n=re.sub(r'"[^"]*"|\([^)]*\)','',n); w=re.findall(r"[a-z']+",n)
    w=[x for x in w if len(x)>1] or w
    return (w[-1],w[0][0]) if w else None
same=lambda a,b: bool(a and b and nk(a) and nk(a)==nk(b))
def mdy(s):
    for f in('%B %d, %Y','%B %Y'):
        try: return datetime.datetime.strptime(s.strip(),f).strftime('%Y-%m-%d' if '%d' in f else '%Y-%m')
        except ValueError: pass
    return s
# top-50 list rows are matched by rank order of population within the list: use population figure (same Vintage 2025 numbers) + state
bypop={(u['usps'],u['pop2025']):u['geoid'] for u in uni if u['kind']=='place'}
unmatched50=[]
for r in rd('wp_mayors_top50.csv'):
    g=bypop.get((ST.get(r['state'],r['state']),r['pop_list']))
    if not g:   # consolidated cities are listed with the whole city-county population: fall back to name match within state
        c=[u for u in uni if u['kind']=='place' and u['usps']==ST.get(r['state']) and u['name'].lower().replace('urban ','').startswith(r['city'].lower().replace(' city','').split('/')[0][:9])]
        g=c[0]['geoid'] if c else None
    if g: top[g]=r
    else: unmatched50.append(r['city'])
import json,os
bio=collections.defaultdict(list); redir={}
if os.path.exists(f'{st}/_wp_mayor_terms.csv'):
    for r in rd('_wp_mayor_terms.csv'): bio[r['title']].append(r)
    redir=json.load(open(f'{st}/_wp_mayor_leads.json'))['redirects']
def bio_term(title,city):
    """open-ended 'mayor ...' office group in the person's own article; prefers a group naming the city"""
    title=redir.get(title,title); title=redir.get(title.replace('_',' '),title)
    g=[r for r in bio.get(title,[]) if re.search(r'mayor|supervisor|executive',r['office'],re.I) and not re.search(r'vice|deputy|pro tem|acting|candidate',r['office'],re.I) and not r['term_end_raw'] and r['term_start']<='2026-12-30']
    base=re.sub(r' (city|town|village|borough|township|municipality|CDP|charter township|\(balance\)|metropolitan government.*|unified government.*|consolidated government.*|urban county|metro government.*)$','',city).split('/')[0].split('-')[0].replace('Urban ','').strip()
    named=[r for r in g if base.lower() in r['office'].lower()]
    return (named[0],True) if named else ((g[0],False) if g else (None,False))
def form_norm(s):
    t=re.sub(r'\s*-\s*','-',s.lower().replace('–','-').replace('—','-'))
    if not t: return ''
    if 'manager' in t and 'mayor' not in t: return 'council-manager'
    if 'council-manager' in t or 'manager' in t and ('council' in t or 'commission' in t): return 'council-manager'
    if 'mayor-council' in t or 'strong mayor' in t or 'strong-mayor' in t or 'mayor-commission' in t or 'mayor-alder' in t or 'weak mayor' in t or 'mayor–' in t: return 'mayor-council'
    if 'mayor' in t and re.search(r'council|board|alder|commission',t): return 'mayor-council'
    if 'town meeting' in t: return 'town-meeting'
    if 'commission' in t: return 'commission'
    if 'township' in t: return 'township'
    if 'consolidated' in t or 'metropolitan' in t: return 'consolidated city-county'
    return 'other'
PN={'Democratic Party':'Democratic','Republican Party':'Republican','independent politician':'Independent','Minnesota Democratic–Farmer–Labor Party':'Democratic (DFL)','Democratic–Farmer–Labor':'Democratic (DFL)'}
rows=[]; rank=0
for u in uni:
    w=wd[u['geoid']]; i=ib.get(u['qid'],{}); t=top.get(u['geoid'])
    if u['kind']=='place': rank+=1
    wdok=lambda n: n and not re.match(r'^(Q\d+|http)',n)
    c=[]   # (source, name, start, party)
    if t: c.append(('wp50',t['mayor'],mdy(t['start']),t['party']))
    if i.get('mayor'): c.append(('wpib',i['mayor'],'',i['mayor_party']))
    if wdok(w['p6_person']): c.append(('wd6',w['p6_person'],w['p6_start'],PN.get(w['p6_party'],w['p6_party'])))
    if wdok(w['p39_person']): c.append(('wd39',w['p39_person'],w['p39_start'],PN.get(w['p39_party'],w['p39_party'])))
    src=dict((x[0],x) for x in c)
    chosen=None; conf='none'; conflict=''
    if c:
        wdn=[x for x in c if x[0].startswith('wd')]
        if 'wp50' in src: chosen=src['wp50']
        elif 'wpib' in src:
            chosen=src['wpib']; newer=[x for x in wdn if not same(x[1],chosen[1]) and x[2]>='2025']
            if newer and not any(same(x[1],chosen[1]) for x in wdn): chosen=max(newer,key=lambda x:x[2])
        else: chosen=max(wdn,key=lambda x:x[2])
        agree=[x for x in c if same(x[1],chosen[1])]; dis=[x for x in c if not same(x[1],chosen[1])]
        kinds={x[0] for x in agree}
        start=max((x[2] for x in agree if x[2]),default=''); start_src=next((x[0] for x in agree if x[2]==start and start),'')
        if 'wp50' in src and same(src['wp50'][1],chosen[1]): start,start_src=src['wp50'][2],'wp50'
        if len({'wp'if k.startswith('wp') else 'wd' for k in kinds})==2 or {'wp50','wpib'}<=kinds: conf='high'
        elif 'wpib' in kinds or 'wp50' in kinds: conf='medium'
        elif {'wd6','wd39'}<=kinds and start>='2023': conf='medium'
        else: conf='low'
        if dis:
            conflict='; '.join(f"{x[0]}: {x[1]}{' ('+x[2]+')' if x[2] else ''}" for x in dis)
            if conf=='high' and any(x[2]>start for x in dis if x[2]): conf='medium'
            # infobox-only against an OLDER Wikidata name is the usual 'Wikidata not yet updated' pattern (see spot check) -> stays medium;
            # any other disagreement lowers the level
            elif conf=='medium' and not (chosen[0]=='wpib' and all(x[0].startswith('wd') and x[2]<'2025' for x in dis)): conf='low'
        # the person's own Wikipedia article (officeholder infobox): open-ended mayoral term -> start date, party, extra confirmation
        btitle=i.get('mayor_link','') if same(i.get('mayor',''),chosen[1]) else (w['p6_person_enwiki'] if same(w['p6_person'],chosen[1]) else w['p39_person_enwiki'] if same(w['p39_person'],chosen[1]) else '')
        bt,bnamed=bio_term(btitle,u['name']) if btitle else (None,False)
        if bt:
            agree.append(('wpbio',chosen[1],bt['term_start'],bt['party']))
            if len(bt['term_start'])>=7 and start_src!='wp50' and (not start or bnamed): start,start_src=bt['term_start'],'wpbio'
            if bnamed and conf in('medium','low') and ('wpib' in kinds or 'wp50' in kinds): conf='high'
            elif bnamed and conf=='low': conf='medium'
            if dis and bt['predecessor'] and all(same(x[1],re.split(r' / | \(',bt['predecessor'])[0]) for x in dis): conflict+=' [resolved: the dissenting name is the predecessor per the mayor\'s own article]'
        party=next((x[3] for x in agree if x[0]=='wp50' and x[3]),'') or next((x[3] for x in agree if x[0]=='wpib' and x[3]),'') or next((x[3] for x in agree if x[3]),'')
        party={'Democrat':'Democratic','Democratic–Farmer–Labor':'Democratic (DFL)','Democratic-Farmer-Labor':'Democratic (DFL)','Republican Party':'Republican','Democratic Party':'Democratic','Independent politician':'Independent','Nonpartisan politician':'Nonpartisan'}.get(party,party); agree=[(x[0],x[1],x[2],{'Democrat':'Democratic','Democratic–Farmer–Labor':'Democratic (DFL)'}.get(x[3],x[3])) for x in agree]
        party_src=next((x[0] for x in agree if x[3]==party and party),'')
    ft=(t['form'] if t else '') or i.get('government_type','')
    rows.append(dict(rank_place_2025=rank if u['kind']=='place' else '',kind=u['kind'],geoid=u['geoid'],usps=u['usps'],name=u['name'],pop2025=u['pop2025'],pop2020_base=u['pop2020_base'],qid=u['qid'],enwiki=w['enwiki'],gnis=w['gnis'],
        wd_parent=w['wd_parent'],head_title=(i.get('mayor_title') or ('Mayor' if t else '')) if chosen else '',head_name=chosen[1] if chosen else '',head_start=start if chosen else '',head_start_source=start_src if chosen and start else '',head_start_other='; '.join(sorted({f'{x[0]}: {x[2]}' for x in agree if x[2] and x[2]!=start})) if chosen else '',head_party=party if chosen else '',head_party_source=party_src if chosen else '',
        de_jure_nonpartisan=t['de_jure_nonpartisan'] if t else '',next_election=t['next_election'] if t else '',sources_agreeing='+'.join(x[0] for x in agree) if chosen else '',confidence=conf,conflict=conflict,
        form_of_government=form_norm(ft),form_raw=ft,form_source='wp50' if t and t['form'] else ('wpib' if ft else ''),manager=i.get('manager',''),council_size=i.get('council_size_listed',''),council_size_source='wpib (members listed in infobox - count, verify)' if i.get('council_size_listed') else '',
        incoming=w.get('wd_incoming',''),wd_office=w['wd_office'],wd_body=w['wd_body'],wp_rev=f"https://en.wikipedia.org/w/index.php?oldid={i['revid']}" if i else '',wp_rev_time=i.get('rev_time','')[:10]))
with open(st+'/cities_50k_mayors.csv','w',newline='') as f:
    wr=csv.DictWriter(f,fieldnames=list(rows[0])); wr.writeheader(); wr.writerows(rows)
print('rows',len(rows),'| top50 list unmatched:',unmatched50,'| matched',len(top))
pl=[r for r in rows if r['kind']=='place']
def cov(lst,label):
    n=len(lst); f=lambda fn: sum(1 for r in lst if fn(r)); cc=collections.Counter(r['confidence'] for r in lst)
    print(f"{label}: n={n} head={f(lambda r:r['head_name'])} start={f(lambda r:r['head_start'])} party={f(lambda r:r['head_party'])} conf={dict(cc)} conflicts={f(lambda r:r['conflict'])} form={f(lambda r:r['form_of_government'])} council={f(lambda r:r['council_size'])} manager={f(lambda r:r['manager'])}")
cov(pl[:50],'top50'); cov(pl[:100],'top100'); cov(pl[:350],'top350'); cov(pl,'places>=50k'); cov([r for r in rows if r['kind']=='mcd'],'MCD>=50k')
print('form:',collections.Counter(r['form_of_government'] for r in pl).most_common()); print('party:',collections.Counter(r['head_party'] for r in pl).most_common(8))
print('start year:',sorted(collections.Counter(r['head_start'][:4] for r in pl if r['head_start']).items()))
# agreement statistics Wikidata vs Wikipedia
both=[(top[u['geoid']],wd[u['geoid']]) for u in uni if u['geoid'] in top]
print('WP top-50 vs Wikidata P6: same person',sum(1 for t,w in both if same(t['mayor'],w['p6_person'])),'of',len(both),'| vs P39 route',sum(1 for t,w in both if same(t['mayor'],w['p39_person'])),'| either',sum(1 for t,w in both if same(t['mayor'],w['p6_person']) or same(t['mayor'],w['p39_person'])))
print('  P6 mismatches:',[(t['city'],t['mayor'],t['start'],'WD:',w['p6_person'],w['p6_start']) for t,w in both if not same(t['mayor'],w['p6_person'])])
print('  start date equal (P6 vs list) among same person:',sum(1 for t,w in both if same(t['mayor'],w['p6_person']) and mdy(t['start'])==w['p6_start']),'of',sum(1 for t,w in both if same(t['mayor'],w['p6_person'])))
x=[(ib[u['qid']],wd[u['geoid']]) for u in uni if u['kind']=='place' and ib.get(u['qid'],{}).get('mayor') and wd[u['geoid']]['p6_person']]
print('infobox vs Wikidata P6 (places with both):',len(x),'same',sum(1 for i,w in x if same(i['mayor'],w['p6_person'])))
