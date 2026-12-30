#!/usr/bin/env python3
"""Annual Survey of State & Local Government Finances bulk time series (pipe-delimited .dat) -> tidy CSV.
usage: python3 -I p03_state_local_finance.py <GS00LOCALFIN.dat> <GS00STATEFIN01.dat> <stage_dir>
Outputs:
  sl_finance_long.csv            year,st_fips,govtype,agg,amount_k,flag   (all LF aggregates; govtype 001 S&L,002 state,003 local, 005-009 by type in census years)
  sl_finance_agg_labels.csv      agg,label
  sl_finance_wide_selected.csv   one row per year x state x govtype with ~60 named columns ($1,000)
  state_gov_finance_agg.csv      year,st_fips,agg(SF....),amount_k   (state governments only, 2012-latest, aggregate lines only)
  state_gov_finance_agg_labels.csv
"""
import sys,csv,collections
lf,sf,out=sys.argv[1:4]
SEL=[('rev_total_ex_instrust','LF0001'),('gen_rev','LF0002'),('ig_rev','LF0003'),('ig_from_federal','LF0004'),('ig_from_state','LF0005'),('ig_from_local','LF0006'),
('own_source_gen_rev','LF0007'),('taxes','LF0008'),('tax_property','LF0009'),('tax_sales_total','LF0010'),('tax_general_sales','LF0011'),('tax_selective_sales','LF0012'),
('tax_motor_fuel','LF0015'),('tax_alcohol','LF0016'),('tax_tobacco','LF0017'),('tax_public_utility','LF0020'),('tax_income_total','LF0022'),('tax_indiv_income','LF0023'),
('tax_corp_income','LF0024'),('tax_motor_vehicle_license','LF0029'),('tax_other_total','LF0034'),('tax_death_gift','LF0035'),('tax_severance','LF0037'),
('charges_and_misc','LF0040'),('current_charges','LF0041'),('charges_higher_ed','LF0043'),('charges_hospital','LF0047'),('misc_gen_rev','LF0059'),('interest_earnings','LF0060'),
('net_lottery_rev','LF0067'),('utility_rev','LF0069'),('liquor_store_rev','LF0074'),('ins_trust_rev','LF0075'),
('exp_total_ex_instrust','LF0090'),('ig_exp','LF0092'),('direct_exp','LF0093'),('current_operations','LF0094'),('capital_outlay','LF0095'),('assistance_subsidies','LF0098'),
('interest_on_debt','LF0099'),('salaries_wages','LF0101'),('direct_gen_exp','LF0103'),
('f_education','LF0107'),('f_higher_ed','LF0110'),('f_k12','LF0113'),('f_libraries','LF0120'),('f_public_welfare','LF0123'),('f_hospitals','LF0129'),('f_health','LF0132'),
('f_highways','LF0141'),('f_airports','LF0144'),('f_police','LF0153'),('f_fire','LF0156'),('f_correction','LF0159'),('f_protective_inspection','LF0162'),('f_natural_resources','LF0165'),
('f_parks_recreation','LF0168'),('f_housing_community_dev','LF0171'),('f_sewerage','LF0174'),('f_solid_waste','LF0177'),('f_financial_admin','LF0180'),('f_judicial_legal','LF0183'),
('f_general_public_buildings','LF0186'),('f_other_gov_admin','LF0189'),('f_interest_general_debt','LF0192'),('f_other_unallocable','LF0196'),
('utility_exp','LF0199'),('transit_exp','LF0215'),('liquor_store_exp','LF0219'),('ins_trust_exp','LF0222'),('ins_unemployment_exp','LF0223'),('ins_employee_retirement_exp','LF0226'),
('debt_outstanding','LF0231'),('debt_short_term','LF0232'),('debt_long_term','LF0233'),('lt_debt_issued','LF0235'),('lt_debt_retired','LF0236'),('cash_securities','LF0237')]
labels={}; wide=collections.defaultdict(dict); n=0
with open(lf,encoding='latin-1') as f, open(out+'/sl_finance_long.csv','w',newline='') as g:
    r=csv.reader(f,delimiter='|'); h=[x.lstrip('#') for x in next(r)]; ix={k:i for i,k in enumerate(h)}
    w=csv.writer(g); w.writerow(['year','st_fips','govtype','agg','amount_k','flag'])
    for row in r:
        if len(row)<len(h): continue
        y,st,gt,agg,amt,fl=row[ix['YEAR']],row[ix['ST']],row[ix['GOVTYPE']],row[ix['AGG_DESC']],row[ix['AMOUNT']],row[ix['AMOUNT_F']]
        labels[agg]=row[ix['AGG_DESC_LABEL']]; w.writerow([y,st,gt,agg,amt,fl]); n+=1
        wide[(y,st,gt)][agg]=amt if fl=='' else (amt or fl)
print('sl_finance_long rows',n,'aggs',len(labels))
with open(out+'/sl_finance_agg_labels.csv','w',newline='') as g:
    w=csv.writer(g); w.writerow(['agg','label']); [w.writerow([k,labels[k]]) for k in sorted(labels)]
miss=[c for _,c in SEL if c not in labels]
if miss: print('WARNING selected codes not in file:',miss)
with open(out+'/sl_finance_wide_selected.csv','w',newline='') as g:
    w=csv.writer(g); w.writerow(['year','st_fips','govtype']+[k for k,_ in SEL])
    for key in sorted(wide): w.writerow(list(key)+[wide[key].get(c,'') for _,c in SEL])
print('sl_finance_wide rows',len(wide))
for y in ('2022','2024'):
    for gt in ('001','002','003'):
        d=wide[(y,'00',gt)]
        chk=int(d['LF0002'])+int(d['LF0069'])+int(d['LF0074'])
        print(f"US {y} govtype {gt}: total_rev={int(d['LF0001'])/1e6:.1f}B (gen+utility+liquor={chk/1e6:.1f}B) ins_trust_rev={int(d['LF0075'])/1e6:.1f}B taxes={int(d['LF0008'])/1e6:.1f}B total_exp={int(d['LF0090'])/1e6:.1f}B debt={int(d['LF0231'])/1e6:.1f}B")
# state governments
slab={}; n=0; yrs=set()
with open(sf,encoding='latin-1') as f, open(out+'/state_gov_finance_agg.csv','w',newline='') as g:
    r=csv.reader(f,delimiter='|'); h=[x.lstrip('#') for x in next(r)]; ix={k:i for i,k in enumerate(h)}
    w=csv.writer(g); w.writerow(['year','st_fips','agg','amount_k','flag'])
    for row in r:
        if len(row)<len(h) or row[ix['ITEM_CODE']]!='AGG': continue
        slab[row[ix['AGG_DESC']]]=row[ix['AGG_DESC_LABEL']]; yrs.add(row[ix['YEAR']])
        w.writerow([row[ix['YEAR']],row[ix['ST']],row[ix['AGG_DESC']],row[ix['AMOUNT']],row[ix['AMOUNT_F']]]); n+=1
with open(out+'/state_gov_finance_agg_labels.csv','w',newline='') as g:
    w=csv.writer(g); w.writerow(['agg','label']); [w.writerow([k,slab[k]]) for k in sorted(slab)]
print('state_gov_finance_agg rows',n,'aggs',len(slab),'years',min(yrs),max(yrs))
