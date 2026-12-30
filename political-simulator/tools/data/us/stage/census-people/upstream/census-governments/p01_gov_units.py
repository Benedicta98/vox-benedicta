#!/usr/bin/env python3
"""Government Units listing (GMAF snapshot) -> tidy CSV.
usage: python3 -I p01_gov_units.py <Govt_Units_YYYY_Final.xlsx> <year> <stage_dir>
Outputs (in stage_dir):
  gov_units_general_purpose_<year>.csv   one row per county/municipal/township government
  gov_units_special_districts_<year>.csv one row per special district
  gov_units_school_districts_<year>.csv  independent + dependent school systems (dep=1)
  county_gov_counts_<year>.csv           per county area (state FIPS + county FIPS): number of governments by type
  state_gov_counts_<year>.csv            per state: number of governments by type (sanity vs CoG ORG tables)
"""
import sys,csv,collections,os
import openpyxl
src,year,out=sys.argv[1],sys.argv[2],sys.argv[3]
os.makedirs(out,exist_ok=True)
wb=openpyxl.load_workbook(src,read_only=True,data_only=True)
def rows(name):
    ws=wb[name]; it=ws.iter_rows(values_only=True); hdr=[str(h).strip() for h in next(it)]
    for r in it:
        if r[0] is None: continue
        yield dict(zip(hdr,r))
def num(v):
    if v is None or v=='': return ''
    if isinstance(v,(int,float)): return int(v)
    v=str(v).replace(',','').strip()
    return int(v) if v.lstrip('-').isdigit() else ''
def s(v): return '' if v is None else str(v).strip()
def act(r): return s(r.get('ACTIVE',r.get('IS_ACTIVE')))
cc=collections.defaultdict(lambda: collections.Counter()); sc=collections.defaultdict(lambda: collections.Counter())
cname={}
def tally(r,key):
    st=s(r['FIPS_STATE']).zfill(2); co=s(r.get('FIPS_COUNTY')).zfill(3) if s(r.get('FIPS_COUNTY')) else ''
    sc[st][key]+=1
    if co: cc[st+co][key]+=1; cname.setdefault(st+co,s(r.get('COUNTY_AREA_NAME')))
    else: sc[st][key+'_nocounty']+=1
# general purpose
n=0
with open(f'{out}/gov_units_general_purpose_{year}.csv','w',newline='') as f:
    w=csv.writer(f); w.writerow(['pid6','gidid','name','type','political_desc','title','state','st_fips','co_fips','place_fips','county_area','pop','pop_year','active','web'])
    for r in rows('General Purpose'):
        t=s(r['UNIT_TYPE'])[:1]; key={'1':'county','2':'municipal','3':'township'}[t]
        tally(r,key); n+=1
        w.writerow([s(r['CENSUS_ID_PID6']),s(r.get('CENSUS_ID_GIDID')),s(r['UNIT_NAME']),t,s(r.get('POLITICAL_CODE_DESCRIPTION')),s(r['TITLE']),s(r['STATE']),s(r['FIPS_STATE']).zfill(2),s(r['FIPS_COUNTY']).zfill(3),s(r['FIPS_PLACE']),s(r['COUNTY_AREA_NAME']),num(r['POPULATION']),s(r.get('POPULATION_SOURCE_YEAR',r.get('POPULATION_YEAR'))),act(r),s(r['WEB_ADDRESS'])])
print('general purpose rows',n)
n=0
with open(f'{out}/gov_units_special_districts_{year}.csv','w',newline='') as f:
    w=csv.writer(f); w.writerow(['pid6','name','function_code','function','state','st_fips','co_fips','active'])
    for r in rows('Special District'):
        tally(r,'special'); n+=1
        fn=s(r['FUNCTION_NAME']); w.writerow([s(r['CENSUS_ID_PID6']),s(r['UNIT_NAME']),fn[:2],fn[5:],s(r['STATE']),s(r['FIPS_STATE']).zfill(2),s(r['FIPS_COUNTY']).zfill(3),act(r)])
print('special district rows',n)
n=[0,0]
with open(f'{out}/gov_units_school_districts_{year}.csv','w',newline='') as f:
    w=csv.writer(f); w.writerow(['pid6','name','dep','parent_type','parent_pid6','parent_name','level','state','st_fips','co_fips','enrollment','enr_year','active'])
    for dep,sheet in ((0,'School District'),(1,'DEP School Dist')):
        for r in rows(sheet):
            tally(r,'school_dep' if dep else 'school_ind'); n[dep]+=1
            enr=r.get('SCHOOL_ENROLLMENT',r.get('ENROLLMENT'))
            co=s(r.get('FIPS_COUNTY'))
            w.writerow([s(r['CENSUS_ID_PID6']),s(r['UNIT_NAME']),dep,s(r['UNIT_TYPE'])[:1] if dep else '5',s(r.get('PARENT_CENSUS_ID_PID6')),s(r.get('PARENT_UNIT_NAME')),s(r['SCHOOL_LEVEL_DESCRIPTION'])[:2],s(r['STATE']),s(r['FIPS_STATE']).zfill(2),co.zfill(3) if co else '',num(enr),s(r['ENROLLMENT_YEAR']),act(r)])
print('school districts independent, dependent',n)
keys=['county','municipal','township','special','school_ind','school_dep']
with open(f'{out}/county_gov_counts_{year}.csv','w',newline='') as f:
    w=csv.writer(f); w.writerow(['fips','county_area']+keys)
    for k in sorted(cc): w.writerow([k,cname[k]]+[cc[k][x] for x in keys])
print('county areas',len(cc))
tot=collections.Counter()
with open(f'{out}/state_gov_counts_{year}.csv','w',newline='') as f:
    w=csv.writer(f); w.writerow(['st_fips']+keys+['local_total_indep','school_dep_nocounty'])
    for k in sorted(sc):
        tl=sum(sc[k][x] for x in keys[:5]); w.writerow([k]+[sc[k][x] for x in keys]+[tl,sc[k]['school_dep_nocounty']])
        for x in keys: tot[x]+=sc[k][x]
        tot['local']+=tl
print('US totals',dict(tot))
