"""Parse Open States core district metadata (Python source, parsed with ast - never executed) -> stage/os_chambers.csv, os_districts.csv
Usage: python3 -I os_districts.py RAW_OPENSTATES_CORE_DIR STAGE_DIR"""
import sys, os, ast, csv
raw, stage = sys.argv[1], sys.argv[2]
def kw(call): return {k.arg: k.value for k in call.keywords}
def lit(n):
    try: return ast.literal_eval(n)
    except Exception: return None
chambers, districts = [], []
for f in sorted(os.listdir(raw)):
    if not f.endswith('.py') or f in ('models.py', '__init__.py'): continue
    tree = ast.parse(open(os.path.join(raw, f), encoding='utf-8').read())
    for node in ast.walk(tree):
        if isinstance(node, ast.Call) and getattr(node.func, 'id', '') == 'State':
            s = kw(node); abbr = lit(s['abbr']); div = lit(s['division_id'])
            for cname in ('lower', 'upper', 'legislature'):
                if cname not in s or not isinstance(s[cname], ast.Call): continue
                c = kw(s[cname]); ds = []
                def expand(dn):
                    if isinstance(dn, ast.BinOp): return expand(dn.left) + expand(dn.right)
                    if isinstance(dn, ast.Call) and getattr(dn.func, 'id', '') == 'simple_numbered_districts':
                        a = [lit(x) for x in dn.args]; k2 = {k.arg: lit(k.value) for k in dn.keywords}
                        total = a[2] if len(a) > 2 else k2.get('total'); ns = k2.get('num_seats', 1); ctype = a[1] if len(a) > 1 else k2.get('chamber_type')
                        prefix = 'sldl' if ctype == 'lower' else 'sldu'
                        return [(str(n), f'{div}/{prefix}:{n}', ns, 1) for n in range(1, total + 1)]
                    out = []
                    for d in getattr(dn, 'elts', []):
                        a = [lit(x) for x in d.args]; k2 = {k.arg: lit(k.value) for k in d.keywords}
                        out.append((a[0], a[2] if len(a) > 2 else k2.get('division_id'), a[3] if len(a) > 3 else k2.get('num_seats', 1), int(k2.get('voting', True))))
                    return out
                ds = expand(c.get('districts'))
                chambers.append(dict(st=abbr, fips=lit(s['fips']), chamber=lit(c.get('chamber_type')) or cname, name=lit(c['name']), title=lit(c.get('title')), num_seats=lit(c['num_seats']), n_districts=len(ds), seats_in_districts=sum(x[2] for x in ds), voting_seats=sum(x[2] for x in ds if x[3]), legislature_name=lit(s['legislature_name']), unicameral=lit(s['unicameral'])))
                for name, did, ns, vt in ds: districts.append(dict(st=abbr, chamber=chambers[-1]['chamber'], district=name, division_id=did, num_seats=ns, voting=vt))
def w(name, rows):
    with open(os.path.join(stage, name), 'w', newline='', encoding='utf-8') as fh:
        cw = csv.DictWriter(fh, fieldnames=list(rows[0].keys()), lineterminator='\n'); cw.writeheader(); cw.writerows(rows)
w('os_chambers.csv', chambers); w('os_districts.csv', districts)
S = [c for c in chambers if c['st'] not in ('DC', 'PR', 'US')]
print('chambers', len(chambers), '| 50-state chambers', len(S), 'seats', sum(c['num_seats'] for c in S), 'voting seats', sum(c['voting_seats'] for c in S), 'upper', sum(c['num_seats'] for c in S if c['chamber'] == 'upper'), 'lower', sum(c['num_seats'] for c in S if c['chamber'] == 'lower'), 'unicameral', sum(c['num_seats'] for c in S if c['chamber'] not in ('upper', 'lower')))
print('districts', len(districts), '| 50 states: upper', sum(1 for d in districts if d['chamber'] == 'upper' and d['st'] not in ('DC', 'PR')), 'lower', sum(1 for d in districts if d['chamber'] == 'lower' and d['st'] not in ('DC', 'PR')), 'other', sum(1 for d in districts if d['chamber'] not in ('upper', 'lower') and d['st'] not in ('DC', 'PR')))
print('num_seats != sum of district seats:', [(c['st'], c['chamber'], c['num_seats'], c['seats_in_districts']) for c in chambers if c['num_seats'] != c['seats_in_districts']])
print('multi-member chambers:', sorted({(d['st'], d['chamber']) for d in districts if d['num_seats'] > 1}))
