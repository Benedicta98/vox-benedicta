#!/usr/bin/env python3
"""State Government Tax Collections historical database -> tidy CSV.
usage: python3 -I p05_stc.py <STC-Historical-DB.xlsx> <FYyyyy-Flat-File.txt> <stage_dir>
Outputs: stc_historical.csv (year,state postal ('US' for national), fy_end, 33 tax columns in $1,000; 'X' = not applicable/not levied, blank = missing)
         stc_columns.csv (code,label)
"""
import sys,csv,collections
import openpyxl
src,flat,out=sys.argv[1:4]
wb=openpyxl.load_workbook(src,read_only=True,data_only=True); ws=wb.worksheets[0]
it=ws.iter_rows(values_only=True); codes=list(next(it)); labs=list(next(it))
with open(out+'/stc_columns.csv','w',newline='') as f:
    w=csv.writer(f); w.writerow(['code','label']); [w.writerow([c,l]) for c,l in zip(codes[4:],labs[4:])]
n=0; yrs=collections.Counter(); us={}
with open(out+'/stc_historical.csv','w',newline='') as f:
    w=csv.writer(f); w.writerow(['year','state','census_state_code','fy_end']+codes[4:])
    for r in it:
        if r[0] is None: continue
        st='US' if r[1]==0 else str(r[2]).split()[0]
        vals=['' if v is None else v for v in r[4:]]
        w.writerow([r[0],st,r[1],r[3]]+vals); n+=1; yrs[r[0]]+=1
        if st=='US': us[r[0]]=r[4]
print('rows',n,'years',min(yrs),'-',max(yrs),'rows/yr sample',{y:yrs[y] for y in (1902,1942,1950,1951,1976,2000,2025) if y in yrs})
print('US total taxes ($B):',{y:round(us[y]/1e6,1) for y in sorted(us) if y in (1902,1942,1950,1960,1970,1980,1990,2000,2010,2020,2024,2025)})
# cross-check against the annual flat file
rows=list(csv.reader(open(flat)))
h=rows[0]; d={r[0]:dict(zip(h[1:],r[1:])) for r in rows[1:]}
tot=sum(int(v['US']) for k,v in d.items() if k.startswith('T') and v['US'] not in('X',''))
print('flat file items',len(d),'sum of T-items US =',tot,'| DB US total for same year =',us[max(us)])
