import json,sys
E=json.load(open(sys.argv[1])); D=['2001-01-21','2009-01-21','2017-01-21','2021-01-21','2025-01-21']
def hold(r,d):
    s,e,sp,ep=r['s'],r['e'],r['sp'],r['ep']
    if sp=='Y': return 'M' if s[:4]==d[:4] else 'N'
    if sp=='n': return 'N' if e and e<=d else 'M' if e else 'M'
    a='Y' if s<=d and (sp=='d' or s[:4]<d[:4]) else ('M' if (sp=='y' and s[:4]==d[:4]) or (sp=='m' and s[:7]==d[:7]) else 'N')
    if ep=='o': b='Y'
    elif not e: b='M'
    elif ep=='d': b='Y' if e>d else 'N'
    else: b='Y' if e[:4]>d[:4] and ep=='y' or ep=='m' and e[:7]>d[:7] else ('M' if (e[:4]==d[:4] if ep=='y' else e[:7]==d[:7]) else 'N')
    return 'N' if 'N' in(a,b) else 'M' if 'M' in(a,b) else 'Y'
if __name__=='__main__':
    pass
