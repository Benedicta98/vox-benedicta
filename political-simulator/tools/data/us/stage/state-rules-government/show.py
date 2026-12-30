import sys, json
d = json.load(open(sys.argv[1])); t = d[sys.argv[2]]
pg = set(int(x) for x in sys.argv[3].split(',')) if len(sys.argv) > 3 and sys.argv[3] != '-' else None
skip = set(int(x) for x in sys.argv[4].split(',')) if len(sys.argv) > 4 else set()
for st, rs in t['rows'].items():
    for r in rs:
        if pg and r['page'] not in pg: continue
        print(st + r['mark'], '|', ' | '.join(c for i, c in enumerate(r['cells']) if i not in skip))
