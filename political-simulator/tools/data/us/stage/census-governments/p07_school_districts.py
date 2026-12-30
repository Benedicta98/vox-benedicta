#!/usr/bin/env python3
"""Annual Survey of School System Finances (F-33, elsecYYt.txt) + NCES CCD LEA directory (029) -> tidy per-district CSV.
usage: python3 -I p07_school_districts.py <elsecYYt.txt> <ccd_lea_029.csv> <stage_dir>
Outputs: school_district_finance_fy<YY>.csv   one row per school system in F-33 (independent districts type 5 + dependent systems of state 0/county 1/city 2/township 3)
         school_districts_per_county_fy<YY>.csv   county FIPS -> number of systems, enrollment, revenue, spending
         nces_lea_directory_2526.csv               slim LEA directory (type, charter, grades, schools, status)
Amounts in $1,000; per-pupil in whole dollars; ENROLL = fall membership.
"""
import sys,csv,collections,os
f33,ccd,out=sys.argv[1:4]
yy=os.path.basename(f33)[5:7]
keep=['STATE','PID6','UNIT_TYPE','FIPST','NAME','CONUM','CBSA','SCHLEV','NCESID','ENROLL','TOTALREV','TFEDREV','TSTREV','TLOCREV','LOCRTAX','LOCRPROP','LOCRPAR','TOTALEXP','TCURSPND','TSALWAGE','TEMPBENE','TCURINST','TCAPOUT','TINTRST','DEBTOUT','PPCSTOT']
rows=list(csv.DictReader(open(f33,encoding='latin-1')))
lea={r['LEAID']:r for r in csv.DictReader(open(ccd,encoding='utf-8-sig'))}
cty=collections.defaultdict(lambda:[0,0,0,0,0,0]); tot=collections.Counter(); matched=0
with open(f'{out}/school_district_finance_fy{yy}.csv','w',newline='') as g:
    w=csv.writer(g); w.writerow([k.lower() for k in keep]+['nces_lea_type','nces_charter','nces_schools'])
    for r in rows:
        l=lea.get(r['NCESID']); matched+=bool(l)
        w.writerow([r[k] for k in keep]+([l['LEA_TYPE'],l['CHARTER_LEA'],l['OPERATIONAL_SCHOOLS']] if l else ['','','']))
        c=cty[r['CONUM']]; c[0]+=1; c[1]+=(r['UNIT_TYPE']=='5'); 
        for j,k in enumerate(('ENROLL','TOTALREV','LOCRPROP','TOTALEXP')): c[2+j]+=int(r[k] or 0)
        for k in ('ENROLL','TOTALREV','TFEDREV','TSTREV','TLOCREV','LOCRPROP','TOTALEXP','TCURSPND'): tot[k]+=int(r[k] or 0)
with open(f'{out}/school_districts_per_county_fy{yy}.csv','w',newline='') as g:
    w=csv.writer(g); w.writerow(['fips','systems','independent_districts','enrollment','total_rev_k','property_tax_k','total_exp_k'])
    for k in sorted(cty): w.writerow([k]+cty[k])
with open(f'{out}/nces_lea_directory_2526.csv','w',newline='') as g:
    w=csv.writer(g); w.writerow(['leaid','st','fipst','name','lea_type','charter','status','gslo','gshi','schools','city','zip'])
    for r in lea.values(): w.writerow([r['LEAID'],r['ST'],r['FIPST'],r['LEA_NAME'],r['LEA_TYPE'],r['CHARTER_LEA'],r['SY_STATUS'],r['GSLO'],r['GSHI'],r['OPERATIONAL_SCHOOLS'],r['LCITY'],r['LZIP']])
print('F-33 systems',len(rows),'matched to CCD LEA directory',matched,'counties',len(cty),'| CCD LEAs',len(lea))
print('US totals: enrollment',tot['ENROLL'],'| revenue $B',round(tot['TOTALREV']/1e6,1),'(fed',round(tot['TFEDREV']/1e6,1),'state',round(tot['TSTREV']/1e6,1),'local',round(tot['TLOCREV']/1e6,1),') property tax',round(tot['LOCRPROP']/1e6,1),'| total exp',round(tot['TOTALEXP']/1e6,1),'current',round(tot['TCURSPND']/1e6,1))
big=sorted(rows,key=lambda r:-int(r['ENROLL'] or 0))[:6]
for r in big: print('  ',r['NAME'][:40],r['CONUM'],r['UNIT_TYPE'],'enr',r['ENROLL'],'rev $B',round(int(r['TOTALREV'])/1e6,1),'pp cur $',r['PPCSTOT'])
print('systems with enrollment >=25k:',sum(1 for r in rows if int(r['ENROLL'] or 0)>=25000),'>=50k:',sum(1 for r in rows if int(r['ENROLL'] or 0)>=50000),'>=10k:',sum(1 for r in rows if int(r['ENROLL'] or 0)>=10000))
