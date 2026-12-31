# python3 -I sources.py <U> <out dir> : every downloaded file behind the tables
import sys,json,csv,os,hashlib,glob
U,O=sys.argv[1:3]; used=set()
for f in('officers.csv','conflicts.csv','rule_cells.csv','pending.csv'):
    for r in csv.DictReader(open(O+'/'+f)):
        for v in r.values():
            import re
            used|={x[3:] for x in re.findall(r'wp:\d+',v or '')}
R=[]
for d in('officers','officers-people','officers-dated'):
    B=U+'/raw/hist2/wikipedia/'+d
    for l in open(B+'/_index.jsonl'):
        r=json.loads(l)
        if r.get('missing') or str(r['revid']) not in used: continue
        R.append([f"wp:{r['revid']}",r['title'],r['url'],r['timestamp'],r['downloaded'],r['bytes'],r['sha256'],r['licence'],'t',f"raw/hist2/wikipedia/{d}/{r['file']}"])
for m in glob.glob(U+'/raw/hist/legislatures/wikipedia/*@now.meta.json'):
    j=json.load(open(m))
    if str(j['revid']) in used: R.append([f"wp:{j['revid']}",j['title'],j['url'],j['timestamp'],j['downloaded'],j['bytes'],j['sha256'],'CC BY-SA 4.0','t',os.path.relpath(m,U).replace('.meta.json','.wikitext')])
for f in sorted(glob.glob(U+'/raw/hist2/wikidata/officers/p*.json')):
    b=open(f,'rb').read(); R.append(['wd-query:'+os.path.basename(f)[:-5],'Wikidata SPARQL result (query text next to it: .rq)','https://query.wikidata.org/sparql','','2026-12-31',len(b),hashlib.sha256(b).hexdigest(),'CC0 1.0','t',os.path.relpath(f,U)])
D=list({r[0]:r for r in R}.values()); D.sort(key=lambda r:r[0])
w=csv.writer(open(O+'/sources.csv','w',newline=''),lineterminator='\n'); w.writerow('id,title,url,revision_time,downloaded,bytes,sha256,licence,grade,file'.split(',')); w.writerows(D)
print(len(D),'files; refs without a source row:',sorted(used-{r[0][3:] for r in D})[:5])
