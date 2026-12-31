"""Infobox offices 'Mayor of X' in the biographies -> tmp/hist2/mayors/bio_terms.json"""
import sys; sys.path.insert(0,sys.argv[1])
from pages import *; from wikiparse import *; from s05_parse_lists import ranges,ACT
import csv,collections
base={b['item']:b['enwiki'] for b in json.load(open(U+'/stage/local-officials/_wd_base.json')) if b.get('enwiki')}
base['Q6966932']='Nashville, Tennessee'
u=list(csv.DictReader(open(U+'/stage/local-officials/_universe_step1.csv')))
NAMES=dict(zip("AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC".split(),"Alabama,Alaska,Arizona,Arkansas,California,Colorado,Connecticut,Delaware,Florida,Georgia,Hawaii,Idaho,Illinois,Indiana,Iowa,Kansas,Kentucky,Louisiana,Maine,Maryland,Massachusetts,Michigan,Minnesota,Mississippi,Missouri,Montana,Nebraska,Nevada,New Hampshire,New Jersey,New Mexico,New York,North Carolina,North Dakota,Ohio,Oklahoma,Oregon,Pennsylvania,Rhode Island,South Carolina,South Dakota,Tennessee,Texas,Utah,Vermont,Virginia,Washington,West Virginia,Wisconsin,Wyoming,District of Columbia".split(',')))
full={};short=collections.defaultdict(list)
for r in u:
    e=base.get(r['qid']); 
    if e:
        full[e.lower()]=r; s=e.split(',')[0]; full.setdefault((s+', '+NAMES[r['usps']]).lower(),r) if r['usps'] in NAMES else 0; short[s.lower()].append(r)
        if s!=e: pass
for a,b in (('nashville','nashville'),('saint paul, minnesota','saint paul, minnesota')): pass
al={'nashville':'Nashville-Davidson','nashville, tennessee':'Nashville-Davidson','metropolitan nashville':'Nashville-Davidson','louisville':'Louisville/Jefferson','louisville metro':'Louisville/Jefferson','lexington':'Lexington-Fayette','lexington, kentucky':'Lexington-Fayette','honolulu':'Urban Honolulu','athens-clarke county':'Athens-Clarke','augusta, georgia':'Augusta-Richmond','columbus, georgia':'Columbus city','indianapolis':'Indianapolis','anchorage':'Anchorage','st. petersburg, florida':'St. Petersburg'}
LP=load('listpages'); own={}
for q,v in json.load(open(TMP+'/wl_used.json')).items():
    for x in v: own.setdefault(x,[]).append(q)
byq={r['qid']:r for r in u}
def city(link,text,st,lead):
    if link:
        z=resolve(LP,link)
        if z and len(own.get(z,[]))==1: return byq[own[z][0]]
    text=re.sub(r'Athens[-–]Clarke County','Athens',text or '')
    for c in (link,text):
        c=re.sub(r'^(.*\b)?(List of [Mm]ayors|Mayors?|Village President|President|Supervisor|Town Supervisor)\s+of\s+(the )?','',c or '',flags=re.I); c=re.sub(r'^(City|Town|Village|Township) of ','',c).strip(' .;')
        k=c.lower()
        if k in full: return full[k]
        k2=re.sub(r'\bst\.? ','saint ',k)
        for q in (k2,re.sub(r'\bsaint ','st. ',k)):
            if q in full: return full[q]
        m=k.split(',')[0]
        for kk in (m,re.sub(r'\bsaint ','st. ',m),re.sub(r'\bst\.? ','saint ',m)):
            L=short.get(kk,[])
            if ',' in k:
                L=[r for r in L if NAMES.get(r['usps'],'').lower() in k.split(',',1)[1]]
                if L: return L[0]
                continue
            sh=lambda r:(base.get(r['qid']) or r['name']).split(',')[0]
            L=[r for r in L if NAMES.get(r['usps'],'?')==st or re.search(re.escape(sh(r))+r'(?:\W[^.]{0,40})?, \[*'+re.escape(NAMES.get(r['usps'],'?'))+r'\b',lead)]
            if len(L)>1 and any(NAMES.get(r['usps'])==st for r in L): L=[r for r in L if NAMES.get(r['usps'])==st]
            if len(L)==1: return L[0]
    return None
S=load('biopages'); cats=json.load(open(TMP+'/bios.json')); out={}; un=collections.Counter(); n=0
OFF=re.compile(r'(?<!vice )(?<!vice-)(?<!deputy )\b(mayor|village president|town supervisor|supervisor of)\b',re.I)
for t,p in S['pages'].items():
    b=infobox(strip(p['text']))
    if not b: continue
    n+=1; st=cats.get(t,{}).get('st','')
    plead=plain(clean(re.sub(r'\{\{Infobox.*?\n\}\}','',strip(p['text']),flags=re.S|re.I)))[:3000]
    keys=sorted({k for k in b if re.fullmatch(r'(office|title|order|successor_office)\d*',k)},key=lambda k:int(re.sub(r'\D','',k) or 0))
    done=set()
    for k in keys:
        i=re.sub(r'\D','',k)
        if i in done: continue
        for kk in ('office','title','order'):
            v=b.get(kk+i,'')
            if OFF.search(v): break
        else: continue
        if re.search(r'candidate|deputy|vice[ -]mayor|pro[ -]tem|honorary|council ?(?:member|man|woman|or)\b|for[ -]life|chief of staff|staff to|president of the (united|senate)',v,re.I): continue
        done.add(i)
        c=clean(v); L=[a for a,x in links(c) if not re.search('Party',a)]; pv=plain(c); r=None
        pv0=re.split(r' ; ',pv)[0] if OFF.search(re.split(r' ; ',pv)[0]) else pv
        for a in L+['']:
            r=city(a,pv0,st,plead)
            if r: break
        if not r: un[pv[:60]]+=1; continue
        def d(x): z=dates(plain(clean(x))) if x else []; return iso(z[0][2]) if z else ''
        def d2(x): z=dates(plain(clean(x))) if x else []; return iso(z[-1][2]) if z else ''
        terms=[]
        a=b.get('term_start'+i,'') or b.get('termstart'+i,'') or b.get('start'+i,''); e=b.get('term_end'+i,'') or b.get('end'+i,'') or b.get('termend'+i,'')
        da=[iso(z[2]) for z in dates(plain(clean(a)))]; de=[iso(z[2]) for z in dates(plain(clean(e)))]
        ra=[z for z in ranges(plain(clean(a))) if z[1]]; re_=[z for z in ranges(plain(clean(e))) if z[1]]
        if ra and re_: terms+=[(z[0],z[1],False) for z in ra+re_]
        elif len(da)>1:
            opn=bool(re.search('present|incumbent',e,re.I)) or len(de)<len(da)
            for j,x in enumerate(da): terms.append((x,de[j] if j<len(de) else '',j>=len(de)))
        elif d(a): terms.append((d(a),d2(e),bool(re.search('present|incumbent',e,re.I)) or not e.strip()))
        tm=b.get('term'+i,'') or b.get('term'+i+'_',''); 
        if not terms and tm: terms=[(x[0],x[1] or '',x[2] or x[1] is None) for x in ranges(plain(clean(tm)))]
        nm=plain(clean(b.get('name','') or '')) or re.sub(r' \(.*','',t); nm=re.split(' ; ',nm)[0]
        nm=re.sub(r'\s*(\(.*|\btook office.*)$','',nm); nm=re.sub(r'^(The Honorable|Mayor|Hon\.|Dr\.|Rev\.)\s+','',nm)
        pt=party(plain(clean(b.get('party','')))) 
        # dated party switches in the infobox are kept raw for the resolver
        pr=plain(clean(b.get('party','')))+' ; '+plain(clean(b.get('otherparty','')))
        for x in terms: out.setdefault(r['qid'],[]).append({'name':nm,'link':t,'start':x[0],'end':x[1],'open':x[2],'party':pt,'partyraw':pr[:300],'acting':bool(ACT.search(pv0)),'office':pv0[:120],'page':t,'revid':p['revid'],'k':'bio','pred':plain(clean(b.get('predecessor'+i,'')))[:80],'succ':plain(clean(b.get('successor'+i,'')))[:80]})
json.dump(out,open(TMP+'/bio_terms.json','w'),ensure_ascii=False,indent=0)
print('infobox pages',n,'cities',len(out),'terms',sum(map(len,out.values())),'unmapped',sum(un.values())); print(un.most_common(60))
