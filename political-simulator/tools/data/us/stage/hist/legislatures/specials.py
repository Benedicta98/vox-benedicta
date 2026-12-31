"""python3 -I specials.py <scripts dir> <wikipedia dir> <year> : special elections of that calendar year -> state, chamber, district, party before, dates named in the result cell, party result"""
import sys,re,json; sys.path.insert(0,sys.argv[1]); import wt
y=sys.argv[3]; t,N=wt.notes_out(open(f'{sys.argv[2]}/{y}_United_States_state_legislative_elections@now.wikitext').read())
i=re.search(r'^==\s*Special elections.*$',t,re.M).end(); t=t[i:]; m=re.search(r'^==[^=]',t,re.M); t=t[:m.start()] if m else t
parts=re.split(r'^===\s*([^=].*?)\s*===\s*$',t,flags=re.M)
MON='January|February|March|April|May|June|July|August|September|October|November|December'
for st,b in zip(parts[1::2],parts[2::2]):
    for _,src in wt.tables(b):
        for r in wt.grid(src):
            c=[wt.plain(x[0]) for x in r]
            if len(c)<6 or not re.search(r'House|Senate|Assembly|Delegates|Council|Legisl',c[0]) or re.match('Chamber|District',c[0]): continue
            tx=' '.join(c[4:]); 
            ev=re.findall(r'(resign\w*|died|death|remov\w*|expel\w*|vacat\w*|elected|appointed|seat|win|disqual\w*|won|hold|gain|held)?[^.;]{0,80}?((?:%s) \d{1,2}(?:, \d{4})?)'%MON,tx)
            party=next((re.search(r'Democratic|Republican|Independent|DFL|Progressive',x)[0] for x in c[2:5] if re.search(r'^\W*(?:\{\{[^}]*\}\}\W*)?(Democratic|Republican|Independent|DFL|Progressive)',x)),'?')
            print(st,'|',c[0][:12],'|',c[1][:14],'|',party,'|',' ; '.join((a or '-')+' '+d for a,d in ev)[:200],'|',(re.search(r'(Democratic|Republican|DFL|Independent)[^.]{0,20}(hold|gain)',tx) or [''])[0])
