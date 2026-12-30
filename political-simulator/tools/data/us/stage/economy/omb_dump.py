"""Dump every OMB Historical Table workbook to a plain CSV grid. Usage: python3 -I omb_dump.py <unzipped_dir> <out_dir>"""
import sys, os, csv, glob, warnings, openpyxl
warnings.simplefilter('ignore')
D, O = sys.argv[1], sys.argv[2]; os.makedirs(O, exist_ok=True)
for p in sorted(glob.glob(f'{D}/hist*.xlsx')):
    wb = openpyxl.load_workbook(p, data_only=True)
    name = os.path.basename(p)[:-5]
    for i, ws in enumerate(wb.worksheets):
        rows = [[('' if c is None else c) for c in r] for r in ws.iter_rows(values_only=True)]
        while rows and not any(str(c).strip() for c in rows[-1]): rows.pop()
        out = f'{O}/{name}{"" if i == 0 else "_" + str(i)}.csv'
        with open(out, 'w', newline='') as f: csv.writer(f).writerows(rows)
        print(name, ws.title, len(rows), 'x', ws.max_column, '|', str(rows[0][0])[:95].replace('\n', ' '))
