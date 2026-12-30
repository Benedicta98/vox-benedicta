# Shared helpers for FEC "Federal Elections" workbooks. Import with sys.path set by caller.
import re
def sheets(fn):
    """yield (sheet name, list of rows as lists) for .xls and .xlsx"""
    if fn.lower().endswith('.xls'):
        import xlrd
        wb=xlrd.open_workbook(fn)
        for sh in wb.sheets():
            yield sh.name,[sh.row_values(r) for r in range(sh.nrows)]
    else:
        import openpyxl
        wb=openpyxl.load_workbook(fn,read_only=True,data_only=True)
        for ws in wb.worksheets:
            yield ws.title,[list(r[:40]) for r in ws.iter_rows(values_only=True)]
def s(v):
    if v is None: return ''
    if isinstance(v,float) and v==int(v): return str(int(v))
    return str(v).strip()
def num(v):
    """vote count or None; FEC cells may hold 'Unopposed', '#', 'n/a', '*', '[123]' or '1,234'"""
    if v is None or v=='': return None
    if isinstance(v,(int,float)): return int(round(v))
    t=re.sub(r'[,\s\[\]]','',str(v))
    return int(t) if re.fullmatch(r'\d+',t) else None
