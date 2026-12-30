#!/usr/bin/env python3
"""Census of Governments historical DB "3. Popularly Elected Officials" (1967,1977,1987,1992) -> tidy CSV.
usage: python3 -I p08_elected_officials_1992.py <3_Govt_Org_Elected_Officials.xls> <stage_dir>
NOTE state codes in the workbook are Census GOVS codes (alphabetical 01 AL .. 51 WY, DC=09), county-area codes are GOVS codes, not FIPS;
the workbook's 'FIPS Codes' sheet is used to add FIPS. '-' in the source = not applicable/not published (written as blank).
Outputs: elected_officials_state_<table>.csv for selected tables, elected_officials_county_area.csv (Table 26: per county area, 4 census years)
"""
import sys,csv,collections
sys.path.insert(0,'/tmp/claude-0/s/897627055868/scratchpad/us/tmp/census-governments/pylib')
import xlrd
src,out=sys.argv[1:3]
wb=xlrd.open_workbook(src)
def val(v):
    if isinstance(v,float): return int(v) if v==int(v) else v
    v=str(v).strip(); return '' if v in ('-','') else v
fs=wb.sheet_by_name('FIPS Codes'); g2f={}; st2f={}
for r in range(12,fs.nrows):
    gid=str(fs.cell_value(r,1)).strip()
    if gid: g2f[gid]=(str(fs.cell_value(r,6)).strip(),str(fs.cell_value(r,7)).strip()); st2f[gid[:2]]=str(fs.cell_value(r,6)).strip()
print('GOVS->FIPS entries',len(g2f),'states',len(st2f))
SPEC={
 'Table 5':('all_by_office_type',['sl_total','sl_gov_boards','sl_other_boards','sl_other_officials','state_total','state_gov_boards','state_other_boards','state_other_officials','local_total','local_gov_boards','local_other_boards','local_other_officials'],6),
 'Table 6':('state_gov',['total','legislature','senate','house','other_boards','other_officials'],7),
 'Table 7':('county_form',['county_govs','form_council_commission','form_council_administrator','form_council_elected_executive','form_other','home_rule_charter','n100plus','n80_99','n60_79','n40_59','n30_39','n20_29','n10_19','n1_9','n6_9','n1_5','none_reported'],6),
 'Table 8':('county_offices',['county_govs','total','gov_board_total','gov_board_at_large','gov_board_district','dep_school_board','other_boards','other_officials','avg_per_county','avg_gov_board','avg_others'],6),
 'Table 9':('municipal_form',['municipal_govs','form_mayor_council','form_council_manager','form_commission','form_selectmen','form_other','home_rule_charter','n100plus','n80_99','n60_79','n40_59','n30_39','n20_29','n10_19','n1_9','n6_9','n1_5','none_reported'],6),
 'Table 10':('municipal_offices',['municipal_govs','total','gov_board_total','gov_board_at_large','gov_board_district','dep_school_board','other_boards','other_officials','avg_per_muni','avg_gov_board','avg_others'],7),
}
for sheet,(name,cols,c0) in SPEC.items():
    s=wb.sheet_by_name(sheet); n=0
    with open(f'{out}/elected_officials_state_{name}.csv','w',newline='') as f:
        w=csv.writer(f); w.writerow(['govs_state','st_fips','state','year']+cols)
        for r in range(11,s.nrows):
            row=s.row_values(r)
            code=str(row[1]).strip(); yr=row[3]
            if not code or not isinstance(yr,float): continue
            vals=[val(v) for v in row[c0:]]
            # drop leading blanks so the first value is the first numeric column
            while vals and vals[0]=='': vals.pop(0)
            w.writerow([code,st2f.get(code,''),str(row[2]).strip(),int(yr)]+vals[:len(cols)]); n+=1
            if code=='00' and int(yr)==1992: print(sheet,name,'US 1992',dict(zip(cols,vals[:len(cols)])))
    print('  rows',n)
s=wb.sheet_by_name('Table 26'); n=0; miss=0
with open(f'{out}/elected_officials_county_area.csv','w',newline='') as f:
    w=csv.writer(f); w.writerow(['year','level','govs_id','fips','name','population','govs_total','govs_county','govs_municipal','govs_township','govs_school','govs_special','eo_total','eo_county','eo_municipal','eo_township','eo_school','eo_special'])
    for r in range(12,s.nrows):
        row=s.row_values(r)
        if not isinstance(row[2],float): continue
        gid=str(row[4]).strip(); fp=g2f.get(gid)
        if fp is None: miss+=1
        w.writerow([int(row[2]),val(row[3]),gid,(fp[0]+fp[1]) if fp else '',str(row[7]).strip(),val(row[11])]+[val(v) for v in row[12:24]]); n+=1
print('county-area rows',n,'without FIPS match',miss)
