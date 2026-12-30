#!/usr/bin/env python3
"""Statically parse (ast, no execution) the Open States metadata modules into chamber/seat/district-magnitude rows.
usage: python3 -I openstates_meta.py <dir with xx.py> <out_csv>"""
import sys, os, ast, csv, collections
out = []
def kw(call): return {k.arg: k.value for k in call.keywords}
def lit(n):
    try: return ast.literal_eval(n)
    except Exception: return None
for fn in sorted(os.listdir(sys.argv[1])):
    if not fn.endswith('.py') or fn in ('__init__.py', 'models.py'): continue
    tree = ast.parse(open(os.path.join(sys.argv[1], fn), encoding='utf8').read())
    for node in ast.walk(tree):
        if isinstance(node, ast.Call) and getattr(node.func, 'id', '') == 'State':
            k = kw(node); abbr = lit(k['abbr'])
            for role in ('upper', 'lower', 'legislature'):
                if role not in k or not isinstance(k[role], ast.Call): continue
                ck = kw(k[role]); d = ck.get('districts'); mags = collections.Counter(); nonvoting = 0
                if isinstance(d, ast.Call) and getattr(d.func, 'id', '') == 'simple_numbered_districts':
                    total = lit(d.args[2]); m = lit(kw(d).get('num_seats')) if 'num_seats' in kw(d) else 1
                    mags[m] = total
                elif isinstance(d, (ast.List, ast.BinOp)):
                    calls = [c for c in ast.walk(d) if isinstance(c, ast.Call) and getattr(c.func, 'id', '') == 'District']
                    for c in calls:
                        dk = kw(c); m = lit(c.args[3]) if len(c.args) > 3 else (lit(dk['num_seats']) if 'num_seats' in dk else 1)
                        if 'voting' in dk and lit(dk['voting']) is False: nonvoting += m; continue
                        mags[m] += 1
                    for c in ast.walk(d):
                        if isinstance(c, ast.Call) and getattr(c.func, 'id', '') == 'simple_numbered_districts':
                            mags[lit(kw(c).get('num_seats')) if 'num_seats' in kw(c) else 1] += lit(c.args[2])
                seats = lit(ck['num_seats'])
                out.append([abbr, lit(k['name']), lit(k['unicameral']), lit(k['legislature_name']), role, lit(ck['name']), lit(ck['title']), seats,
                            sum(mags.values()), sum(m * n for m, n in mags.items()), nonvoting, ' '.join('%dx%d' % (n, m) for m, n in sorted(mags.items())), max(mags) if mags else ''])
with open(sys.argv[2], 'w', newline='', encoding='utf8') as f:
    w = csv.writer(f); w.writerow(['usps', 'state', 'unicameral', 'legislature_name', 'chamber', 'chamber_name', 'member_title', 'num_seats', 'n_districts', 'seats_in_districts', 'nonvoting_seats', 'districts_x_magnitude', 'max_magnitude'])
    w.writerows(out)
print(len(out), 'chamber rows')
for r in out:
    if r[12] != 1 or r[7] != r[9]: print(r[0], r[4], r[5], r[7], r[8], r[9], r[10], r[11])
