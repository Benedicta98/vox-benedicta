#!/usr/bin/env python3
"""State & Local Government Finance individual unit files -> per-unit and per-county-area aggregates.
usage: python3 -I p04_unit_finance.py <FinEstDAT.txt> <Fin_PID.txt> <Finance_Aggregate_Lines_2021.xlsx> <year> <stage_dir>
Fixed-width layouts (public-use): data  1-12 id | 13-15 item | 16-27 amount($1,000) | 28-31 year | 32 flag
                                  PID   1-12 id | 13-76 name | 77-111 county | 112-116 FIPS place | 117-125 pop | 126-127 pop yr | 128-134 enrollment | 135-136 enr yr | 137-138 SD function | 139-140 school level | 141-144 FY end (MMDD) | 145-146 survey yr
id = state FIPS(2) + type(1: 0 state,1 county,2 city,3 township,4 special district,5 school district) + county FIPS(3) + PID6(6)
Outputs: unit_finance_<year>.csv (county, municipal, township governments), unit_finance_schools_special_<year>.csv (types 4,5; fewer columns),
         county_area_finance_<year>.csv (sum of all local governments assigned to each county area, by type)
"""
import sys,csv,collections
import openpyxl
dat,pid,agg,year,out=sys.argv[1:6]
wb=openpyxl.load_workbook(agg,read_only=True,data_only=True)
lines={}
for r in list(wb['Local'].iter_rows(values_only=True))[1:]:
    if r[0]: lines[int(r[0])]=set(c.strip() for c in str(r[2]).replace(' ',',').split(',') if c.strip())
COLS=[('rev_total',1),('gen_rev',2),('ig_federal',4),('ig_state',5),('taxes',8),('tax_property',9),('tax_general_sales',11),('tax_selective_sales',12),('tax_indiv_income',18),('tax_corp_income',19),
('current_charges',23),('misc_gen_rev',38),('utility_rev',43),('ins_trust_rev',49),
('exp_total',54),('ig_exp',55),('direct_exp',56),('capital_outlay',58),('salaries_wages',64),('direct_gen_exp',66),
('f_education',69),('f_k12',73),('f_libraries',76),('f_public_welfare',77),('f_hospitals',81),('f_health',83),('f_highways',86),('f_airports',88),('f_police',92),('f_fire',93),('f_correction',94),
('f_natural_resources',97),('f_parks_recreation',99),('f_housing_community_dev',101),('f_sewerage',102),('f_solid_waste',104),('f_financial_admin',106),('f_judicial_legal',107),('f_other_gov_admin',109),
('f_interest_general_debt',110),('utility_exp',113),('ins_trust_exp',120),('debt_outstanding',125),('debt_long_term',127),('cash_securities',136)]
item2col=collections.defaultdict(list)
for j,(name,ln) in enumerate(COLS):
    for c in lines[ln]: item2col[c].append(j)
units={}
with open(pid,encoding='latin-1') as f:
    for l in f:
        l=l.rstrip('\n').ljust(146); i=l[0:12]
        units[i]=dict(name=l[12:76].strip(),county=l[76:111].strip(),place=l[111:116].strip(),pop=l[116:125].strip(),popyr=l[125:127].strip(),enr=l[127:134].strip(),func=l[136:138].strip(),lvl=l[138:140].strip(),fy=l[140:144].strip())
vals=collections.defaultdict(lambda:[0]*len(COLS)); nrec=collections.Counter(); nimp=collections.Counter(); unk=collections.Counter()
with open(dat,encoding='latin-1') as f:
    for l in f:
        i,item,amt,fl=l[0:12],l[12:15],int(l[15:27]),l[31:32]
        nrec[i]+=1
        if fl=='I': nimp[i]+=1
        cs=item2col.get(item)
        if cs is None: unk[item]+=1; v=vals[i]; continue
        v=vals[i]
        for j in cs: v[j]+=amt
print(year,'units in PID file',len(units),'units with data',len(vals),'records',sum(nrec.values()))
print('item codes not in any selected aggregate (top):',unk.most_common(12))
hdr=['id','st_fips','type','co_fips','pid6','name','county_area','place_fips','pop','pop_yr','fy_end','n_items','imputed_share']+[c for c,_ in COLS]
tot=collections.defaultdict(lambda:[0]*len(COLS)); carea=collections.defaultdict(lambda:[0]*len(COLS)); cnt=collections.Counter()
with open(f'{out}/unit_finance_{year}.csv','w',newline='') as g1, open(f'{out}/unit_finance_schools_special_{year}.csv','w',newline='') as g2:
    w1=csv.writer(g1); w1.writerow(hdr)
    sel2=['rev_total','gen_rev','ig_federal','ig_state','taxes','tax_property','current_charges','utility_rev','exp_total','capital_outlay','salaries_wages','f_k12','utility_exp','debt_outstanding']
    ix2=[[c for c,_ in COLS].index(x) for x in sel2]
    w2=csv.writer(g2); w2.writerow(['id','st_fips','type','co_fips','pid6','name','county_area','enrollment','sd_function','school_level','n_items','imputed_share']+sel2)
    for i in sorted(vals):
        u=units.get(i,{}); t=i[2]; v=vals[i]; cnt[t]+=1
        sh=round(nimp[i]/nrec[i],3)
        if t=='0': 
            for j,x in enumerate(v): tot['state'][j]+=x
            continue
        for j,x in enumerate(v): tot['local'][j]+=x; tot[t][j]+=x; carea[(i[0:2]+i[3:6],t)][j]+=x; carea[(i[0:2]+i[3:6],'all')][j]+=x
        if t in '123': w1.writerow([i,i[0:2],t,i[3:6],i[6:12],u.get('name'),u.get('county'),u.get('place'),u.get('pop'),u.get('popyr'),u.get('fy'),nrec[i],sh]+v)
        else: w2.writerow([i,i[0:2],t,i[3:6],i[6:12],u.get('name'),u.get('county'),u.get('enr'),u.get('func'),u.get('lvl'),nrec[i],sh]+[v[j] for j in ix2])
with open(f'{out}/county_area_finance_{year}.csv','w',newline='') as g:
    w=csv.writer(g); w.writerow(['fips','govtype']+[c for c,_ in COLS])
    for k in sorted(carea): w.writerow([k[0],k[1]]+carea[k])
print('units with data by type',dict(cnt),'county areas',len(set(k[0] for k in carea)))
c=[x for x,_ in COLS]
for k in ('local','1','2','3','4','5','state'):
    v=tot[k]; print(f" sum[{k}] rev_total={v[c.index('rev_total')]/1e6:.1f}B gen_rev={v[c.index('gen_rev')]/1e6:.1f}B taxes={v[c.index('taxes')]/1e6:.1f}B property={v[c.index('tax_property')]/1e6:.1f}B exp_total={v[c.index('exp_total')]/1e6:.1f}B debt={v[c.index('debt_outstanding')]/1e6:.1f}B")
