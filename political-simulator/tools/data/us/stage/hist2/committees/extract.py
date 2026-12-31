#!/usr/bin/env python3
"""All candidate holders per (day, committee, role) from every source -> cand.json.   usage: extract.py <us root> <pack.json> <out>"""
import sys,os,json,re,unicodedata,glob
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import wt,snap
U,PACK,OUT=sys.argv[1:4]; W=U+'/raw/hist2/wikipedia/committees/'
DAYS={'2001-01-21':107,'2009-01-21':111,'2017-01-21':115,'2021-01-21':117,'2025-01-21':119}
pack=json.load(open(PACK)); seats=pack['seats']
ST='AL Alabama,AK Alaska,AZ Arizona,AR Arkansas,CA California,CO Colorado,CT Connecticut,DE Delaware,FL Florida,GA Georgia,HI Hawaii,ID Idaho,IL Illinois,IN Indiana,IA Iowa,KS Kansas,KY Kentucky,LA Louisiana,ME Maine,MD Maryland,MA Massachusetts,MI Michigan,MN Minnesota,MS Mississippi,MO Missouri,MT Montana,NE Nebraska,NV Nevada,NH New Hampshire,NJ New Jersey,NM New Mexico,NY New York,NC North Carolina,ND North Dakota,OH Ohio,OK Oklahoma,OR Oregon,PA Pennsylvania,RI Rhode Island,SC South Carolina,SD South Dakota,TN Tennessee,TX Texas,UT Utah,VT Vermont,VA Virginia,WA Washington,WV West Virginia,WI Wisconsin,WY Wyoming'
SN=[x.split(' ',1) for x in ST.split(',')]; SN.sort(); USPS='AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY AS GU MP PR VI'.split(); NAME={a:b for a,b in SN}; NAME.update(DC='District of Columbia',AS='American Samoa',GU='Guam',MP='Northern Mariana',PR='Puerto Rico',VI='Virgin Islands')
def norm(s):
    s=unicodedata.normalize('NFD',s); s=''.join(c for c in s if not unicodedata.combining(c)).lower()
    s=re.sub(r'\(.*?\)','',s); s=re.sub(r'\b(jr|sr|ii|iii|iv)\b\.?','',s); return re.sub(r'[^a-z ]',' ',s.replace("'",'').replace('’','')).split()
def last(n): w=norm(n); return w[-1] if w else ''
IDX={}
for d,l in seats.items():
    for m in l:
        w=norm(m['name'])
        for k in {w[-1],' '.join(w[-2:])}: IDX.setdefault((d,m['ch'],k),[]).append(m)
NICK=dict(l.split() for l in ['ted edward','ed edwin','buck howard','chuck charles','bill william','bob robert','jim james','dick richard','joe joseph','mike michael','kit christopher','jay john','chris christopher','tom thomas','ben benjamin','sandy sander','jerry jerrold','jodey joseph','mac william','gt glenn','fritz ernest'])
ALIAS={'Steve Kagan':'Steve Kagen','Mary Bono Mack':'Mary Bono','Jenniffer González':'Jenniffer González-Colón'}   # spelling in the source -> name in the pack
def who(d,ch,names,ctx='',side=None):
    """member of the chamber on d; names = possible spellings, ctx = text with the state"""
    c=[]; names=[ALIAS.get(n,n) for n in names]
    for n in names:
        w=norm(n)
        for k in ([' '.join(w[-2:]),w[-1]] if w else []):
            c=IDX.get((d,ch,k),[])
            if c: break
        if c: break
    def st(m): u=USPS[m['st']]; return bool(re.search(r'\b'+u+r'\b',ctx)) or (NAME[u] in ctx.replace('West Virginia','W_Va') if u=='VA' else NAME[u] in ctx)
    def fn(m):
        a=norm(m['name'])[0]
        return any(norm(n) and (norm(n)[0]==a or norm(n)[0][:3]==a[:3] or NICK.get(norm(n)[0])==a or NICK.get(a)==norm(n)[0]) for n in names)
    if ctx and any(st(m) for m in c): c=[m for m in c if st(m)]
    elif ctx and re.search('|'.join(NAME.values())+r'|\(?[DRI]-[A-Z]{2}',ctx) and len(c)>1: c=[]
    if len(c)>1 and any(fn(m) for m in c): c=[m for m in c if fn(m)]
    if len(c)>1 and side: c=[m for m in c if m['caucus']==side] or c
    if len(c)==1 and (fn(c[0]) or (ctx and st(c[0]))): return c[0]['bio']
    return ''
# ---- committees -----------------------------------------------------------------------------------
H=dict(AG00='Agriculture',AP00='Appropriations',AS00='Armed_Services',BA00='Financial_Services',BU00='the_Budget',ED00='Education_and_Labor',FA00='Foreign_Affairs',GO00='Oversight_and_Government_Reform',HA00='House_Administration',HM00='Homeland_Security',IF00='Energy_and_Commerce',II00='Natural_Resources',JU00='the_Judiciary',PW00='Transportation_and_Infrastructure',RU00='Rules',SM00='Small_Business',SO00='Ethics',SY00='Science__Space__and_Technology',VR00='Veterans__Affairs',WM00='Ways_and_Means')
S=dict(SSAF00='Agriculture__Nutrition_and_Forestry',SSAP00='Appropriations',SSAS00='Armed_Services',SSBK00='Banking__Housing__and_Urban_Affairs',SSBU00='the_Budget',SSCM00='Commerce__Science__and_Transportation',SSEG00='Energy_and_Natural_Resources',SSEV00='Environment_and_Public_Works',SSFI00='Finance',SSFR00='Foreign_Relations',SSGA00='Homeland_Security_and_Governmental_Affairs',SSHR00='Health__Education__Labor_and_Pensions',SSJU00='the_Judiciary',SSRA00='Rules_and_Administration',SSSB00='Small_Business_and_Entrepreneurship',SSVA00='Veterans__Affairs',SLIA00='Indian_Affairs')
PAGE={k:'United_States_House_Committee_on_'+v for k,v in H.items()}|{k:'United_States_Senate_Committee_on_'+v for k,v in S.items()}
PAGE.update(IG00='United_States_House_Permanent_Select_Committee_on_Intelligence',SLET00='United_States_Senate_Select_Committee_on_Ethics',SLIN00='United_States_Senate_Select_Committee_on_Intelligence',SPAG00='United_States_Senate_Special_Committee_on_Aging',ZS00='United_States_House_Select_Committee_on_Strategic_Competition_between_the_United_States_and_the_Chinese_Communist_Party',GW00='United_States_House_Select_Committee_on_Energy_Independence_and_Global_Warming',CN00='United_States_House_Select_Committee_on_the_Climate_Crisis')
KEYW=dict(AG00='Agriculture',AP00='Appropriations',AS00='Armed Services',BA00='Financial Services',BU00='Budget',ED00='Education and',FA00='Foreign Affairs|International Relations',GO00='Government Reform|Oversight',HA00='House Administration',HM00='Homeland Security',IF00='Energy and Commerce',II00='Natural Resources|Resources',JU00='Judiciary',PW00='Transportation and',RU00='Rules',SM00='Small Business',SO00='Ethics|Standards of Official',SY00='Science',VR00="Veterans",WM00='Ways and Means',IG00='Intelligence',ZS00='Strategic Competition',GW00='Energy Independence',CN00='Climate Crisis',
 SSAF00='Agriculture',SSAP00='Appropriations',SSAS00='Armed Services',SSBK00='Banking',SSBU00='Budget',SSCM00='Commerce',SSEG00='Energy and Natural',SSEV00='Environment',SSFI00='Finance',SSFR00='Foreign Relations',SSGA00='Governmental Affairs|Homeland Security',SSHR00='Health, Education',SSJU00='Judiciary',SSRA00='Rules',SSSB00='Small Business',SSVA00='Veterans',SLIA00='Indian Affairs',SLET00='Ethics',SLIN00='Intelligence',SPAG00='Aging')
ch=lambda k:'S' if k.startswith('S') and len(k)==6 else 'H'
C={}
def add(d,k,role,src,**x): C.setdefault(d,{}).setdefault(k,{}).setdefault(role,{}).setdefault(src,[]).append(x)
yr=lambda s:int(re.search(r'(1[789]|20)\d\d',s).group()) if re.search(r'(1[789]|20)\d\d',s) else 9999
ns=lambda L:[L[1],L[0]]
# ---- 1 leadership tables on the current committee pages
LT={}
for k,p in PAGE.items():
    f=W+p+'@now.json'
    if not os.path.exists(f): continue
    raw=json.load(open(f)); t=wt.strip(raw.get('content',''))
    for s,tb in wt.tables(t):
        r=wt.leader_table(tb)
        if not r: continue
        cap=re.search(r'\|\+(.*)',tb); h=re.findall(r'\n==+(.*?)==+',t[:s]); h=(cap.group(1) if cap else (h[-1] if h else '')).lower(); hh=' '.join(re.findall(r'\n==+(.*?)==+',t[:s])[-2:]).lower()
        role='rank' if re.search('rank|vice',h) else 'chair' if 'chair' in h or 'chair' in hh or 'present' in h or 'committee on small business and' in h else ''
        if not cap:                                             # nearest heading that names a role
            for x in reversed(re.findall(r'\n==+(.*?)==+',t[:s])):
                if re.search('(?i)rank|vice',x): role='rank'; break
                if re.search('(?i)chair',x): role='chair'; break
        if not cap and role=='chair' and re.search('rank|vice',hh.split('  ')[-1]) and not re.search('chairs',h): role='rank'
        if not role: continue
        LT.setdefault((k,role),[]).extend(r)
for (k,role),r in LT.items():
    for d in DAYS:
        y=int(d[:4]); keep=[]
        for i,(L,a,b,row) in enumerate(r):
            ya,yb=yr(a),yr(b)
            if ya<=y<=yb and not 'esignate' in b+a: add(d,k,role,'table',bio=who(d,ch(k),ns(L),row),name=L[1],start=a,end=b)
# ---- 2 the Senate's own list
pdf=os.popen(f"pdftotext -layout '{U}/raw/hist2/senate/artandhistory_history_resources_pdf_CommitteeChairs.pdf' -").read().split('\n')
PH=[('SSAF00','Agriculture, Nutrition'),('SSAP00','Appropriations'),('SSAS00','Armed Services'),('SSBK00','Banking, Housing'),('SSBU00','Budget'),('SSCM00','Commerce, Science'),('SSEG00','Energy and Natural'),('SSEV00','Environment and Public'),('SSFI00','Finance'),('SSFR00','Foreign Relations'),('SSGA00','Governmental Affairs'),('SSGA00','Homeland Security'),('SSHR00','Health, Education'),('SLIA00','Indian Affairs'),('SSJU00','Judiciary'),('SSRA00','Rules and Admin'),('SSSB00','Small Business'),('SSVA00',"Veterans")]
cur=None; PDF={}
for l in pdf:
    m=re.match(r'\s+((?:January |[A-Z][a-z]+ )?(\d{4})\s*(?:[–-]\s*(\d{4})?)?)\s*:?\s+([A-Z][^(]+?)\s*\(([DRI/]+(?:ID)?)-([A-Z]{2})',l)
    if m and cur:
        a=int(m.group(2)); b=int(m.group(3)) if m.group(3) else (9999 if re.search('[–-]',m.group(1)) else a)
        n=m.group(4).strip().rstrip(',')
        if n.startswith('Lott, '): n='Trent Lott'
        PDF.setdefault(cur,[]).append((n,a,b,m.group(6)))
    elif re.match(r'\s{8,}\S',l) and '(' not in l and len(l.strip())<80 and not re.search(r'\d',l):
        x=l.strip().replace('’',"'"); h=[k for k,w in PH if x.startswith(w) or x.startswith('Select Committee on '+w) or x.startswith('Committee on '+w)]
        cur=h[0] if h else None
for k,l in PDF.items():
    for d in DAYS:
        y=int(d[:4]); c=[x for x in l if x[1]<=y<=x[2]]
        if y==2001:
            one=[x for x in c if x[1]==x[2]==2001]          # the list has "2001" twice: 3-20 January, then from noon on 20 January
            c=[one[-1]] if one else c
        for n,a,b,s in c: add(d,k,'chair','pdf',bio=who(d,'S',[n],f'({s})'),name=n,start=str(a),end='' if b==9999 else str(b))
json.dump({k:v for k,v in PDF.items()},open(os.path.join(os.path.dirname(OUT),'pdf_chairs.json'),'w'),indent=0,ensure_ascii=False)
# ---- 3 S. Res. 7 (107th)
t=json.load(open(U+'/raw/hist2/congressgov/107_sres_7_summaries.json'))['summaries'][1]['text']
for n,c in re.findall(r'\(\d+\) (?:and \(\d+\) )?Mr\. ([A-Z]\w+), (.*?)(?=[;.])',t):
    k=[k for k,w in KEYW.items() if ch(k)=='S' and re.match(w,c.replace('Governmental','Governmental'))]
    if n=='Smith': b=who('2001-01-21','S',['Bob Smith'],'New Hampshire')
    else: b=who('2001-01-21','S',[n]) or ([m['bio'] for m in seats['2001-01-21'] if m['ch']=='S' and last(m['name'])==n.lower()]+[''])[0]
    assert len(k)==1,(n,c,k); add('2001-01-21',k[0],'chair','sres7',bio=b,name=n)
# ---- 4 the Congress pages
for d,n in DAYS.items():
    t=wt.strip(json.load(open(f'{U}/raw/hist/federal/wikipedia/{n}th_United_States_Congress.json'))['content'])
    a=re.search(r'\n==\s*Committees\s*==',t).start(); t=t[a:]; ih=re.search(r'\n===\s*House[^=]*===',t).start(); ij=re.search(r'\n===\s*Joint[^=]*===',t).start()
    for sec,c in ((t[:ih],'S'),(t[ih:ij],'H')):
        rows=[l for l in sec.split('\n') if re.match(r'\*(?!\*)',l)] if n==107 or (n==111 and c=='H') else re.split(r'\n\|-',sec)[1:]
        for r in rows:
            r=re.sub(r'\{\{[Ee]fn.*?\}\}','',r)
            if r.startswith('*'):
                m=re.match(r'\*\s*(\[\[.*?\]\][^(]*(?:\((?:Special|Select|Permanent Select)\))?)\s*\((.*)\)\s*$',r)
                if not m: continue
                head,body=m.groups()
                if n==107:
                    q=re.split(r'Ranking Member:',body); chair=re.split(r'Vice Chair:',q[0])[0]; rank=q[1] if len(q)>1 else ''
                    parts={'chair':re.split(r', then ',chair),'rank':re.split(r', then ',rank)}
                    if c=='S':                                   # chair: A (3-20 Jan), then B (from 20 Jan), then ...; ranking member likewise
                        for ro in parts: parts[ro]=parts[ro][1:2] if len(parts[ro])>1 else parts[ro]
                        if 'Ethics' in head: parts={'chair':re.split(r', then ',chair)[:1],'rank':re.split(r', then ',rank)[:1]}
                else:
                    q=body.split(';'); parts={'chair':[q[0]],'rank':[q[1]] if len(q)>1 else []}
            else:
                cs=wt.cells(r); 
                if len(cs)<3: continue
                head=cs[0]; cs=[x for x in cs[1:]]; parts={'chair':re.split(r'<br ?/?>|\n\n',cs[0]),'rank':re.split(r'<br ?/?>',cs[1])}
            hd=re.sub(r'\[\[(?:[^\]|]*\|)?([^\]]*)\]\]',r'\1',head)
            k=[k for k,w in KEYW.items() if ch(k)==c and re.match(w,hd.strip())]
            if not k: continue
            for role,l in parts.items():
                for x in l:
                    L=wt.link(x) or ((x.strip(' ,'),)*2 if n==107 and x.strip(' ,') else None)
                    if L: add(d,k[0],role,'congress',bio=who(d,c,ns(L),x),name=L[1],note=re.sub(r'\s+',' ',re.sub(r'\[\[.*?\]\]|\{\{sortname.*?\}\}|\{\{Party shading.*?\}\}|</?small>|[|{}]|\([DRI]-[A-Z]{2}\)','',x)).strip(' ,:')[:90])
# ---- 5 dated committee pages
ROS={}; BOX={}
def side(x): 
    m=re.search(r'\b(Dem|Rep|D|R)',re.sub(r'\[\[(?:[^\]|]*\|)?','',x)); return m.group(1)[0] if m else ''
for d,n in DAYS.items():
    for k,p in PAGE.items():
        for asof in ((d,'2009-02-06') if n==111 else (d,)):
            f=W+p+'@'+asof+'.json'
            if (k=='GW00' and n!=111) or (k=='CN00') or (k=='ZS00' and n!=119): continue
            if not os.path.exists(f): continue
            j=json.load(open(f)); t=j.get('content')
            if not t: continue
            t=wt.strip(t); src='snap' if asof==d else 'snap_feb'
            R=[(h,cs) for h,cs in snap.rosters(t.replace('! Democrats','! Majority'))]
            R=[(h,cs) for h,cs in R[:1] if True]
            con=''
            if R:
                m=re.search(r'(1\d\d)(?:st|nd|rd|th)',R[0][0]); con=m.group(1) if m else ''
                out=[]
                for sd,items in enumerate(R[0][1][:2]):
                    l=[]
                    for x in items:
                        if 'link' in x: x=dict(x,bio=who(d,ch(k),[x['name'],x['link']],x['raw']))
                        l.append(x)
                    out.append(l)
                ROS[d+'|'+k+'|'+asof]=dict(congress=con,heading=R[0][0],rev=j['revid'],ts=j['timestamp'],sides=out)
                for sd,l in enumerate(out):
                    for x in l:
                        r=x.get('role','')
                        if re.fullmatch(r'(?i)chair(man|woman|person)?',r): add(d,k,'chair',src,bio=x['bio'],name=x['name'],congress=con,ts=j['timestamp'][:10])
                        if sd==1 and re.fullmatch(r'(?i)ranking member|vice[- ]chair(man|woman)?',r) and not (k[0]!='S' and 'ice' in r): add(d,k,'rank',src,bio=x['bio'],name=x['name'],congress=con,ts=j['timestamp'][:10])
            b={}
            for key in ('chair','chair_since','ranking_member','rm_since','vice_chair','vc_since','vc_party','chair_party','seats','majority1','majority1_seats','minority1','minority1_seats','majority2_seats','minority2','minority2_seats','majority2','congress'):
                m=re.search(r'\n\s*\|\s*'+key+r'\s*=([^\n]*)',t[:9000])
                if m and m.group(1).strip(): b[key]=m.group(1).strip()
            if b:
                BOX[d+'|'+k]=dict(b,rev=j['revid'],ts=j['timestamp'])
                if asof==d:
                    for key,role,sk in (('chair','chair','chair_since'),('ranking_member','rank','rm_since')) + ((('vice_chair','rank','vc_since'),) if k in('SSAP00','SLIN00','SLIA00','SLET00') and not b.get('ranking_member') else ()):
                        if b.get(key):
                            L=wt.link(b[key]) or (b[key],b[key]); add(d,k,role,'box',bio=who(d,ch(k),ns(L)),name=re.sub("'",'',L[1]),since=b.get(sk,''),ts=j['timestamp'][:10])
json.dump(dict(cand=C,rosters=ROS,box=BOX),open(OUT,'w'),ensure_ascii=False,indent=0)
