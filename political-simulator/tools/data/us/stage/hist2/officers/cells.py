# shared: which offices are filled by statewide election on a start day; per-person verdicts
D=['2001-01-21','2009-01-21','2017-01-21','2021-01-21','2025-01-21']
OFF=['LG','AG','SS','TR','AU','SP']; KEY={'AG':['exec.ag'],'SS':['exec.sos'],'TR':['exec.treas'],'AU':['exec.aud','exec.comp'],'SP':['exec.edu']}
def hold(r,d):
    s,e,sp,ep=r['s'],r['e'],r['sp'],r['ep']
    if sp=='Y': return 'M' if s[:4]==d[:4] else ''
    if sp=='n': return 'N' if e and e<=d else ''
    a='Y' if s<=d and (sp=='d' or s[:4]<d[:4] or sp=='m' and s[:7]<d[:7]) else ('M' if (sp=='y' and s[:4]==d[:4]) or (sp=='m' and s[:7]==d[:7]) else 'N')
    if ep=='o': b='Y'
    elif not e: b='M'
    elif ep=='d': b='Y' if e>d else 'N'
    elif ep=='y': b='Y' if e[:4]>d[:4] else 'M' if e[:4]==d[:4] else 'N'
    else: b='Y' if e[:7]>d[:7] else 'M' if e[:7]==d[:7] else 'N'
    return 'N' if 'N' in(a,b) else 'M' if 'M' in(a,b) else 'Y'
def best(rs,src,d):
    v=[hold(r,d) for r in rs if r['src']==src]; 
    return 'Y' if 'Y' in v else 'M' if 'M' in v else 'N' if 'N' in v else ''
