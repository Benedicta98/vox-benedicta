#!/usr/bin/env python3
"""Annual Survey of Public Employment & Payroll (ASPEP / CoG-E) -> tidy CSV.
usage: python3 -I p06_apes.py <apes_raw_dir> <stage_dir>
 (a) GS00EMP01/02/03.dat (state&local / state / local, 1992-2025, pipe-delimited) -> public_employment_by_state.csv
 (b) 22empst.txt + 22empid.txt (2022 census year, every government) and 25empst/25empid (2025 sample) -> unit_employment_<yy>.csv
     fixed width: data 1-2 state (ALPHA order code, NOT FIPS) | 3 type | 4-6 county | 18-20 item | 21-30 FT emp | 33-44 FT pay | 47-56 PT emp | 59-70 PT pay | 75-80 PID6
                  id   1-14 legacy id | 15-78 name | 80-109 county | 110-111 FIPS state | 112-114 FIPS county | 126-134 pop/enrollment/function | 135-136 year | 146-151 prob. of selection | 208-213 PID6
     payroll = March payroll in whole dollars (31-day monthly equivalent)
"""
import sys,csv,collections,os
raw,out=sys.argv[1:3]
labels={}; n=0
with open(out+'/public_employment_by_state.csv','w',newline='') as g:
    w=csv.writer(g); w.writerow(['year','st_fips','govtype','func','ft_emp','pt_emp','fte','ft_pay','pt_pay','tot_pay'])
    for i in ('01','02','03'):
        with open(f'{raw}/x_GS00EMP{i}/GS00EMP{i}.dat',encoding='latin-1') as f:
            r=csv.reader(f,delimiter='|'); h=[x.lstrip('#') for x in next(r)]; ix={k:j for j,k in enumerate(h)}
            for row in r:
                if len(row)<len(h): continue
                labels[row[ix['AGG_DESC']]]=row[ix['AGG_DESC_LABEL']]
                w.writerow([row[ix[k]] for k in ('YEAR','ST','GOVTYPE','AGG_DESC','FT_EMP','PT_EMP','FTE','FT_PAY','PT_PAY','TOT_PAY')]); n+=1
                if row[ix['ST']]=='00' and row[ix['AGG_DESC']]=='EP0005' and row[ix['YEAR']] in ('1993','2022','2025'):
                    print(' US',row[ix['YEAR']],row[ix['GOVTYPE_LABEL']],'FT',row[ix['FT_EMP']],'PT',row[ix['PT_EMP']],'FTE',row[ix['FTE']],'March payroll $',row[ix['TOT_PAY']])
with open(out+'/public_employment_func_labels.csv','w',newline='') as g:
    w=csv.writer(g); w.writerow(['func','label']); [w.writerow([k,labels[k]]) for k in sorted(labels)]
print('public_employment_by_state rows',n,'functions',len(labels))
ITEMS=[('total','000'),('police_sworn','062'),('police_other','162'),('fire_fighters','024'),('fire_other','124'),('corrections','005'),('judicial_legal','025'),('financial_admin','023'),('other_admin','029'),
('highways','044'),('welfare','079'),('health','032'),('hospitals','040'),('k12_instr','012'),('k12_other','112'),('higher_ed_instr','018'),('higher_ed_other','016'),('parks','061'),('sewerage','080'),('solid_waste','081'),('water','091'),('electric','092'),('transit','094'),('libraries','052'),('housing','050')]
code2name={c:n for n,c in ITEMS}
for yy,sub in (('22','x_2022_COG-E_Individual_Unit_Files'),('25','x_2025_individual_unit_files')):
    d=f'{raw}/{sub}'
    if not os.path.exists(f'{d}/{yy}empid.txt'): continue
    ids={}
    for l in open(f'{d}/{yy}empid.txt',encoding='latin-1'):
        l=l.rstrip('\n').ljust(213); ids[l[207:213]]=dict(typ=l[2:3],name=l[14:78].strip(),county=l[79:109].strip(),st=l[109:111],co=l[111:114],pop=l[125:134].strip(),yr=l[134:136].strip(),prob=l[145:151].strip())
    ft=collections.defaultdict(dict); pay=collections.defaultdict(lambda:[0,0,0])
    for l in open(f'{d}/{yy}empst.txt',encoding='latin-1'):
        l=l.rstrip('\n').ljust(80); pid=l[74:80]; item=l[17:20]
        fte_=int(l[20:30] or 0); ftp=int(l[32:44] or 0); pte=int(l[46:56] or 0); ptp=int(l[58:70] or 0)
        if item in code2name: ft[pid][item]=fte_
        if item=='000': pay[pid]=[ftp,pte,ptp]
    cnt=collections.Counter(); tot=collections.Counter()
    with open(f'{out}/unit_employment_20{yy}.csv','w',newline='') as g:
        w=csv.writer(g); w.writerow(['pid6','type','st_fips','co_fips','name','county','pop_enr_func','pop_year','prob_selection','ft_pay_march','pt_emp','pt_pay_march']+['ft_'+n for n,_ in ITEMS])
        for pid in sorted(ft):
            u=ids.get(pid)
            if not u: cnt['noid']+=1; continue
            cnt[u['typ']]+=1; tot[u['typ']]+=ft[pid].get('000',0)
            w.writerow([pid,u['typ'],u['st'],u['co'],u['name'],u['county'],u['pop'],u['yr'],u['prob']]+pay[pid]+[ft[pid].get(c,0) for _,c in ITEMS])
    print(f'unit_employment_20{yy}: units by type',dict(sorted(cnt.items())),'| FT employees by type',dict(sorted(tot.items())),'| local FT sum',sum(v for k,v in tot.items() if k in '12345'))
