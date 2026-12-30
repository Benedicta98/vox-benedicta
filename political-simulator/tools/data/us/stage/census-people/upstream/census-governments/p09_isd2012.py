#!/usr/bin/env python3
"""Individual State Descriptions: 2012 (G12-CG-ISD, pdftotext raw output) -> per-state text + summary CSV.
usage: pdftotext Individual_State_Descriptions_2012.pdf isd2012_raw.txt ; python3 -I p09_isd2012.py isd2012_raw.txt <stage_dir>
Outputs: isd2012/<ST>.txt (full section text), isd2012_state_summary.csv (counts from headings + county-government paragraph + extracted governing-body name)
The text fields are verbatim Census Bureau prose (public domain); extraction of 'county_governing_body' is a regex heuristic -> verify before use.
"""
import sys,re,csv,os
src,out=sys.argv[1:3]
os.makedirs(out+'/isd2012',exist_ok=True)
ST={'Alabama':'AL','Alaska':'AK','Arizona':'AZ','Arkansas':'AR','California':'CA','Colorado':'CO','Connecticut':'CT','Delaware':'DE','District of Columbia':'DC','Florida':'FL','Georgia':'GA','Hawaii':'HI','Idaho':'ID','Illinois':'IL','Indiana':'IN','Iowa':'IA','Kansas':'KS','Kentucky':'KY','Louisiana':'LA','Maine':'ME','Maryland':'MD','Massachusetts':'MA','Michigan':'MI','Minnesota':'MN','Mississippi':'MS','Missouri':'MO','Montana':'MT','Nebraska':'NE','Nevada':'NV','New Hampshire':'NH','New Jersey':'NJ','New Mexico':'NM','New York':'NY','North Carolina':'NC','North Dakota':'ND','Ohio':'OH','Oklahoma':'OK','Oregon':'OR','Pennsylvania':'PA','Rhode Island':'RI','South Carolina':'SC','South Dakota':'SD','Tennessee':'TN','Texas':'TX','Utah':'UT','Vermont':'VT','Virginia':'VA','Washington':'WA','West Virginia':'WV','Wisconsin':'WI','Wyoming':'WY'}
txt=open(src,encoding='utf-8',errors='replace').read().replace('\x0c','\n')
starts=[]
for m in re.finditer(r'(?m)^(?:The )?([A-Z][A-Za-z ]+?) ranks ([a-z\-]+) among the states in\s+(?:the\s+)?number\s+of\s+local\s+governments,?\s+with\s+([\d,]+)',txt):
    if m.group(1) in ST: starts.append((m.start(),m.group(1),m.group(2),int(m.group(3).replace(',',''))))
dc=re.search(r'(?m)^The District of Columbia[^\n]*\n?[^\n]*local government',txt)
print('state sections found',len(starts), 'DC marker',bool(dc))
found={s[1] for s in starts}
print('missing:',sorted(set(ST)-found))
for name in sorted(set(ST)-found):   # fallback: heading line equal to the state name, placed after the table of contents
    ms=[m for m in re.finditer(r'(?m)^'+re.escape(name)+r'\s*$',txt) if m.start()>20000]
    for m in ms:
        nxt=txt[m.end():m.end()+400]
        if 'ranks' in nxt or 'permanent seat' in nxt:
            mm=re.search(r'with\s+([\d,]+)\s+active',nxt); mr=re.search(r'ranks ([a-z\-]+)',nxt)
            starts.append((m.start(),name,mr.group(1) if mr else '',int(mm.group(1).replace(',','')) if mm else '')); break
starts.sort()
rows=[]
for i,(pos,name,rank,nloc) in enumerate(starts):
    end=starts[i+1][0] if i+1<len(starts) else len(txt)
    sec=txt[pos:end]; open(f"{out}/isd2012/{ST[name]}.txt",'w').write(sec)
    def cnt(pat):
        m=re.search(pat,sec); return int(m.group(1).replace(',','')) if m else ''
    heads=re.findall(r'(?m)^([A-Z][A-Za-z ,\-]+?)\s*\n?\s*\(([\d,]+)\)\d?\s*$',sec)
    m=re.search(r'(?ms)^(?:COUNTY|PARISH|BOROUGH) GOVERNMENTS \([\d,]+\)\d?\s*\n(.*?)(?=^SUB(?:COUNTY|PARISH|BOROUGH)|^MUNICIPAL|^PUBLIC SCHOOL)',sec)
    para=re.sub(r'\s+',' ',m.group(1)).strip() if m else ''
    gb=re.search(r'governing bod(?:y|ies)[^.]{0,80}?(?:is|are) (?:called|known as|designated(?: as)?|generally called|usually called|termed)\s+(?:the |a |an )?([^.;]{3,90})',para)
    rows.append([ST[name],name,rank,nloc,cnt(r'(?m)^(?:COUNTY|PARISH|BOROUGH) GOVERNMENTS \(([\d,]+)\)'),cnt(r'(?m)^Municipal Governments \(([\d,]+)\)'),cnt(r'(?m)^(?:Town or )?Township Governments \(([\d,]+)\)'),cnt(r'(?m)^School District Governments \(([\d,]+)\)'),cnt(r'(?m)^Dependent Public School Systems \(([\d,]+)\)'),cnt(r'(?m)^SPECIAL DISTRICT GOVERNMENTS \(([\d,]+)\)'),gb.group(1).strip() if gb else '',len(sec),para[:1200]])
with open(out+'/isd2012_state_summary.csv','w',newline='') as f:
    w=csv.writer(f); w.writerow(['st','state','rank_local_govs','local_govs_2012','county_govs','municipal_govs','township_govs','school_district_govs','dependent_school_systems','special_district_govs','county_governing_body_regex','section_chars','county_government_paragraph'])
    w.writerows(rows)
print('rows',len(rows),'sum county govs',sum(r[4] for r in rows if r[4]!=''),'sum local govs',sum(r[3] for r in rows if r[3]!=''),'with governing-body regex hit',sum(1 for r in rows if r[10]))
for r in rows[:6]+rows[17:19]+rows[42:44]: print(' ',r[0],r[2],r[3],r[4],r[5],r[6],r[7],r[9],'|',r[10][:70])
