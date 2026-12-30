# Az alkotmányos eljárások összesítése több tools/evolve.ts --json futásból (con: {"fajta/kimenetel": darab}).  python3 -I tools/evolve-constitution.py <mappa>
import json, glob, sys, collections
fs = sorted(glob.glob(sys.argv[1] + '/*.json')); tot = collections.Counter(); per = collections.defaultdict(list)
for f in fs:
    d = json.load(open(f)); c = d.get('con', {})
    for k, v in c.items(): tot[k] += v
    for k in set(list(c) + list(tot)): per[k].append(c.get(k, 0))
kinds = sorted(set(k.split('/')[0] for k in tot))
print('futások:', len(fs))
for k in kinds:
    row = {r: tot.get(k + '/' + r, 0) for r in ('start', 'ok', 'fail', 'ext')}
    rng = {r: (min(per.get(k + '/' + r, [0]) + [0] * (len(fs) - len(per.get(k + '/' + r, [])))), max(per.get(k + '/' + r, [0]))) for r in ('start', 'ok', 'fail', 'ext')}
    print('  %-14s indult %3d (%d–%d) | siker %3d (%d–%d) | kudarc %3d (%d–%d) | más folyamat hajtotta végre %3d' % (k, row['start'], *rng['start'], row['ok'], *rng['ok'], row['fail'], *rng['fail'], row['ext']))
print('  egyéb kulcsok:', {k: v for k, v in tot.items() if k.split('/')[1] not in ('start', 'ok', 'fail', 'ext')})
