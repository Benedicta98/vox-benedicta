# python3 -I asof.py <scriptdir> <dated wiki dir> <out.json> : for every national list page as it stood on a start day, the text of the row(s) naming a state
import sys,json,re; sys.path.insert(0,sys.argv[1]); import wt
D,OUT=sys.argv[2:4]
N=dict(zip('AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY AS GU MP VI PR DC'.split(),'Alabama;Alaska;Arizona;Arkansas;California;Colorado;Connecticut;Delaware;Florida;Georgia;Hawaii;Idaho;Illinois;Indiana;Iowa;Kansas;Kentucky;Louisiana;Maine;Maryland;Massachusetts;Michigan;Minnesota;Mississippi;Missouri;Montana;Nebraska;Nevada;New Hampshire;New Jersey;New Mexico;New York;North Carolina;North Dakota;Ohio;Oklahoma;Oregon;Pennsylvania;Rhode Island;South Carolina;South Dakota;Tennessee;Texas;Utah;Vermont;Virginia;Washington;West Virginia;Wisconsin;Wyoming;American Samoa;Guam;Northern Mariana Islands;Virgin Islands;Puerto Rico;District of Columbia'.split(';')))
PG={'State treasurer':['TR'],'State auditor':['AU'],'State attorney general':['AG'],'Secretary of state (U.S. state government)':['SS'],'List of current United States lieutenant governors':['LG'],'Superintendent (education)':['SP'],'State education agency':['SP'],'List of U.S. statewide elected officials':['LG','AG','SS','TR','AU','SP']}
H={'LG':'lieutenant','AG':'attorney','SS':'secretary of|^secretary','TR':'treasurer|financial','AU':'auditor|comptroller|controller','SP':'superint|education|instruction'}
R={}
for l in open(D+'/_index.jsonl'):
    r=json.loads(l)
    if r.get('missing'): continue
    x=open(D+'/'+r['file']).read()
    for tb in wt.tables(x):
        G=wt.grid(tb)
        if len(G)<2: continue
        head=[wt.plain(c[0]).lower() for c in G[0]]
        for row in G[1:]:
            c=[wt.plain(re.sub(r'§[^§]*§','',re.sub(r'\[\[(?:File|Image)[^\]]*\]\]','',z[0]))) for z in row]; t=' | '.join(dict.fromkeys(c[:3])).replace('West Virginia','W.V.')
            for u,n in N.items():
                nn='W.V.' if u=='WV' else n
                if not re.search(r'(^|\W)'+re.escape(nn)+r'(\W|$)',' | '.join(c[:2]).replace('West Virginia','W.V.')): continue
                for o in PG[r['asked']]:
                    if len(PG[r['asked']])>1:
                        J=[j for j,h in enumerate(head) if re.search(H[o],h)]
                        tx=' | '.join(c[j] for j in J if j<len(c)) or ' | '.join(z for z in c if re.search(H[o],z,re.I))
                    else: tx=' | '.join(dict.fromkeys(c))
                    if tx.strip(' |—-'): R.setdefault(f"{r['wanted']}|{u}|{o}",[]).append([r['revid'],r['timestamp'][:10],r['title'],tx[:300]])
json.dump(R,open(OUT,'w'),ensure_ascii=False,indent=0); 
import collections; print(collections.Counter((k.split('|')[0],k.split('|')[2],v0[2]) for k,v in R.items() for v0 in v[:1]))
