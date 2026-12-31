# python3 -I titles.py <strength dir> <out titles.txt> <out office_titles.json> : candidate Wikipedia titles per (state, office)
import glob,re,sys,json,os
sd,out,oj=sys.argv[1:4]
N={'AL':'Alabama','AK':'Alaska','AZ':'Arizona','AR':'Arkansas','CA':'California','CO':'Colorado','CT':'Connecticut','DE':'Delaware','FL':'Florida','GA':'Georgia','HI':'Hawaii','ID':'Idaho','IL':'Illinois','IN':'Indiana','IA':'Iowa','KS':'Kansas','KY':'Kentucky','LA':'Louisiana','ME':'Maine','MD':'Maryland','MA':'Massachusetts','MI':'Michigan','MN':'Minnesota','MS':'Mississippi','MO':'Missouri','MT':'Montana','NE':'Nebraska','NV':'Nevada','NH':'New Hampshire','NJ':'New Jersey','NM':'New Mexico','NY':'New York','NC':'North Carolina','ND':'North Dakota','OH':'Ohio','OK':'Oklahoma','OR':'Oregon','PA':'Pennsylvania','RI':'Rhode Island','SC':'South Carolina','SD':'South Dakota','TN':'Tennessee','TX':'Texas','UT':'Utah','VT':'Vermont','VA':'Virginia','WA':'Washington','WV':'West Virginia','WI':'Wisconsin','WY':'Wyoming','AS':'American Samoa','GU':'Guam','MP':'the Northern Mariana Islands','VI':'the United States Virgin Islands'}
el={'LG':'AL AK AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA MD MA MI MN MS MO MT NE NV NJ NM NY NC ND OH OK PA RI SC SD TX UT VT VA WA WI AS GU MP VI',
'AG':'AL AZ AR CA CO CT DE FL GA ID IL IN IA KS KY LA MD MA MI MN MS MO MT NE NV NM NY NC ND OH OK OR PA RI SC SD TX UT VT VA WA WV WI GU MP',
'SS':'AL AZ AR CA CO CT FL GA ID IL IN IA KS KY LA MA MI MN MS MO MT NE NV NM NC ND OH OR RI SC SD VT WA WV WI WY',
'TR':'AL AZ AR CA CO CT DE FL ID IL IN IA KS KY LA MA MN MS MO NE NV NM NC ND OH OK OR PA RI SC SD UT VT WA WV WI WY',
'AU':'AL AR DE IN IA KY MA MN MS MO MT NE NM NY NC ND OH OK PA SD UT VT WA WV WY GU CA CT FL ID IL MD NV SC TX',
'SP':'AZ CA FL GA ID IN MT NC ND OK OR SC WA WI WY'}
pat={'LG':['Lieutenant Governor of {n}','List of lieutenant governors of {n}'],'AG':['Attorney General of {n}','{n} Attorney General','List of attorneys general of {n}'],
'SS':['Secretary of State of {n}','{n} Secretary of State','List of secretaries of state of {n}'],'TR':['{n} State Treasurer','State Treasurer of {n}','{n} Treasurer','Treasurer of {n}'],
'AU':['{n} State Auditor','State Auditor of {n}','{n} Auditor of State'],'SP':['{n} Superintendent of Public Instruction']}
rx={'LG':r'lieut','AG':r'attorney','SS':r'secretar(y|ies) of (the )?(state|common)','TR':r'treasur|financial officer','AU':r'audit|comptroller|controller','SP':r'superint|department of education|public instruction'}
extra={('AR','TR'):['Treasurer of Arkansas','Arkansas State Treasurer'],('CT','SS'):['Secretary of the State of Connecticut'],('CT','AU'):['Connecticut State Comptroller'],('CA','AU'):['California State Controller'],('CA','SP'):['California State Superintendent of Public Instruction'],('FL','AU'):['Florida Comptroller'],('FL','SP'):['Florida Commissioner of Education','Florida Department of Education'],('GA','SP'):['Georgia State Superintendent of Schools','Georgia Department of Education','State School Superintendent of Georgia','Georgia State School Superintendent'],('ID','AU'):['Idaho State Controller'],('ID','SP'):['Idaho Superintendent of Public Instruction','Idaho State Superintendent of Public Instruction','Idaho State Department of Education'],('IL','AU'):['Illinois Comptroller'],('IN','AU'):['Indiana State Comptroller'],('KY','AU'):['Kentucky Auditor of Public Accounts'],('MA','SS'):['Secretary of the Commonwealth of Massachusetts'],('MD','AU'):['Comptroller of Maryland'],('MT','AU'):['Montana State Auditor','Montana Commissioner of Securities and Insurance'],('MT','SP'):['Montana Superintendent of Public Instruction','Montana Office of Public Instruction'],('NV','AU'):['Nevada State Controller'],('NY','AU'):['New York State Comptroller'],('OK','AU'):['Oklahoma State Auditor and Inspector'],('OK','SP'):['Oklahoma State Superintendent of Public Instruction'],('PA','AU'):['Pennsylvania Auditor General'],('SC','AU'):['South Carolina Comptroller General'],('SC','SP'):['South Carolina Superintendent of Education','South Carolina Department of Education'],('TX','AU'):['Texas Comptroller of Public Accounts'],('VT','AU'):['Vermont Auditor of Accounts'],('WA','SP'):['Washington State Superintendent of Public Instruction','Washington State Office of Superintendent of Public Instruction'],('WI','SP'):['Superintendent of Public Instruction of Wisconsin','List of superintendents of public instruction of Wisconsin'],('DE','AU'):['Delaware Auditor of Accounts'],('IA','AU'):['Iowa Auditor of State'],('GU','AU'):['Public Auditor of Guam','Guam Public Auditor','Office of Public Accountability (Guam)'],('RI','TR'):['General Treasurer of Rhode Island'],('WY','SP'):['Wyoming Superintendent of Public Instruction'],('MA','TR'):['Treasurer and Receiver-General of Massachusetts'],('GA','SS'):['Secretary of State of Georgia'],('FL','TR'):['Chief Financial Officer of Florida','Treasurer, Insurance Commissioner, and Fire Marshal of Florida'],('MP','AG'):['Attorney General of the Northern Mariana Islands'],('GU','AG'):['Attorney General of Guam'],('LA','SP'):[]}
res={}
for k,sts in el.items():
    for s in sts.split():
        n=N[s]; T=list(extra.get((s,k),[])); 
        g=[f for f in glob.glob(sd+'/Political_party_strength_in_*@now.wikitext') if os.path.basename(f)[28:-13].replace('_',' ').strip().split(' U.S.')[0].replace(' state','')==n and os.path.getsize(f)>3000]
        for f in g:
            L="\n".join(l for l in open(f).read().split('\n') if l.startswith(('!','*')))
            for a in re.findall(r'\[\[([^|\]#]*)',L):
                if re.search(rx[k],a,re.I) and a not in T: T.append(a)
        for p in pat[k]:
            t=p.format(n=n); 
            if t not in T: T.append(t)
        res[s+':'+k]=T
json.dump(res,open(oj,'w'),indent=1)
S=['Attorney General for the District of Columbia','Political party strength in Guam','Political party strength in Puerto Rico','Political party strength in American Samoa','Political party strength in the United States Virgin Islands','Political party strength in the Northern Mariana Islands']
for v in res.values(): S+=v
open(out,'w').write('\n'.join(dict.fromkeys(S))+'\n'); print(len(res),len(set(S)))
