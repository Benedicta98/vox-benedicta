# Több független világ (tools/evolve.ts --json) összevetése: rezsimpályák ismétlődése a véletlenmagok között, váltások gyakorisága a kiinduló rezsim szerint,
# kormány- és vezetőváltások, a pártok mozgása, a pártrendszer megújulása, a demokráciaindex változása. A docs/POLITIKAI_RENDSZER.md „Mérési eredmények” fejezete ebből készült.
# Használat:  node tools/evolve.ts DEU 25 a2 - --json > ki/DEU-a2-25.json   (futásonként egy fájl, a név vége -<évek>.json)
#             python3 -I tools/evolve-summary.py ki 25 [figyelt országok vesszővel]
import json, glob, sys, collections, statistics as st
d = sys.argv[1]; yrs = sys.argv[2] if len(sys.argv) > 2 else '*'
R = [json.load(open(f)) for f in sorted(glob.glob(f'{d}/*-{yrs}.json'))]
if not R: sys.exit('nincs futás')
N = ['lib. dem.', 'vál. dem.', 'hibrid', 'vers. aut.', 'zárt aut.', 'totális']
print(f'{len(R)} futás, {R[0]["years"]} év:', ', '.join(f'{r["country"]}/{r["seed"]}' for r in R))
seq = lambda p: tuple(int(x.split('>')[-1]) for x in p.split(':'))   # a rezsimek sorrendje, évszámok nélkül
ids = sorted(set.intersection(*[set(r['paths']) for r in R]))
byr = collections.defaultdict(lambda: collections.Counter())
same = never = 0; kinds = []; rows = []
for c in ids:
    S = [seq(r['paths'][c]) for r in R]; r0 = S[0][0]; distinct = len(set(S)); ends = len(set(s[-1] for s in S)); nochg = sum(1 for s in S if len(s) == 1)
    byr[r0]['n'] += 1; byr[r0]['never'] += nochg == len(R); byr[r0]['always'] += nochg == 0; byr[r0]['sameend'] += ends == 1; byr[r0]['samepath'] += (distinct == 1 and nochg == 0); byr[r0]['distinct'] += distinct
    rows.append((c, r0, distinct, nochg, ends, S))
print('kiinduló rezsim | országok | egyik futásban sem változott | minden futásban változott | mindig ugyanaz a (változó) pálya | a végállapot minden futásban azonos | különböző pályák átlaga')
for k in range(6):
    b = byr[k]
    if b['n']: print(f'  {N[k]:11s} {b["n"]:4d}   {b["never"]:4d} ({100*b["never"]//b["n"]}%)   {b["always"]:4d} ({100*b["always"]//b["n"]}%)   {b["samepath"]:4d}   {b["sameend"]:4d} ({100*b["sameend"]//b["n"]}%)   {b["distinct"]/b["n"]:.2f}')
print('minden futásban ugyanúgy változó országok:', ', '.join(f'{c} {"→".join(N[x][:9] for x in S[0])}' for c, r0, dn, nc, e, S in rows if dn == 1 and nc == 0) or 'nincs')
print('minden futásban változó országok:', ' '.join(c for c, r0, dn, nc, e, S in rows if nc == 0))
watch = (sys.argv[3].split(',') if len(sys.argv) > 3 else 'CHN RUS SAU IRN PRK VNM EGY BLR KAZ CUB JOR MAR TUR USA JPN IND BRA POL'.split())
for c, r0, dn, nc, e, S in rows:
    if c in watch: print(f'  {c}: ' + ' | '.join('→'.join(str(x) for x in s) for s in S))
# hirtelen romlás és hirtelen javulás: egy naptári éven belül legalább két osztálynyi váltás, a megelőző év végi besorolás szerint.
# Mérce (V-Dem v16, 1990–2025, a játék besorolásával): romlás évente a választási demokráciákban 0,90%, a hibrid rendszerekben 1,49%, együtt 1,15%.
cy = collections.Counter(); dn2 = collections.Counter(); up2 = collections.Counter()
for r in R:
    y0 = min((int(x.split('>')[0]) for p in r['paths'].values() for x in p.split(':')[1:]), default=2027) - 1
    for c, p in r['paths'].items():
        parts = p.split(':'); cur = int(parts[0]); ch = {}
        for x in parts[1:]:
            y, to = x.split('>'); ch[int(y)] = int(to)
        for y in range(y0 + 1, y0 + 1 + int(r['years'])):
            nxt = ch.get(y, cur); cy[cur] += 1; dn2[cur] += nxt - cur >= 2; up2[cur] += cur - nxt >= 2; cur = nxt
pc = lambda a, b: f'{a}/{b} = {100 * a / max(1, b):.2f}%'
print('hirtelen romlás (egy naptári év alatt legalább két osztály), évente: ' + ' | '.join(f'{N[k]} {pc(dn2[k], cy[k])}' for k in range(4) if cy[k]) + f' | vál. dem. + hibrid {pc(dn2[1] + dn2[2], cy[1] + cy[2])}')
print('hirtelen javulás (egy naptári év alatt legalább két osztály), évente: ' + ' | '.join(f'{N[k]} {pc(up2[k], cy[k])}' for k in range(2, 6) if cy[k]))
tr = collections.Counter()
for r in R:
    for k, n in r['trans'].items(): tr[k] += n
print('rezsimváltások összesen:', ', '.join(f'{N[int(k.split(">")[0])]}→{N[int(k.split(">")[1])]} {n}' for k, n in tr.most_common(12)))
print('állam- és kormányforma-váltások futásonként:', [len(r['forms']) for r in R])
for k in range(5):
    el = sum(r['turnover'][k]['el'] for r in R); ch = sum(r['turnover'][k]['ch'] for r in R); n4 = sum(r['turnover'][k]['n4'] for r in R); nv = sum(r['turnover'][k]['never'] for r in R); hn = sum(r['heads'][k]['n'] for r in R); hc = sum(r['heads'][k]['ch'] for r in R); h0 = sum(r['heads'][k]['none'] for r in R)
    print(f'  {N[k]:11s} vezetőpárt-váltás {100*ch//max(1,el)}% ({ch}/{el}), soha {nv}/{n4} | kormányfőváltás/ország/10 év {10*hc/max(1,hn)/R[0]["years"]:.2f}, váltás nélkül {100*h0//max(1,hn)}% | ingadozás medián {st.median(r["vol"][k] for r in R):.1f}')
mk = sorted(set.intersection(*[set(r['move']) for r in R]), key=int)
print('elmozdulás mediánja (kvartilisek):', ' | '.join(f'{y} év: {st.mean(r["move"][y][1] for r in R):.3f} / {st.mean(r["move"][y][2] for r in R):.3f} / {st.mean(r["move"][y][3] for r in R):.3f}' for y in mk))
print('dimenziónkénti medián |Δ| a végén (econ, soc, nat, dem, rad, pop):', [round(st.mean(r['moveDim'][i] for r in R), 3) for i in range(6)])
print('jelleg (összes futás): ', {k: sum(r['style'][k] for r in R) for k in R[0]['style']})
print('pártok tényleges száma:', ' → '.join(f'{st.mean(r["enp"][i] for r in R):.2f}' for i in range(min(len(r['enp']) for r in R))), '| pártok: megmaradt', sum(r['parties']['survive'] for r in R), '/', sum(r['parties']['start'] for r in R), 'született', sum(r['parties']['born'] for r in R))
print('rezsimek a végén (átlag):', [round(st.mean(r['regimes'][-1][k] for r in R), 1) for k in range(6)], 'kezdet:', R[0]['regimes'][0], '| demokráciaindex:', f'{st.mean(r["dem"][0] for r in R):.3f} → {st.mean(r["dem"][-1] for r in R):.3f}')

# futásonkénti állandóság a kiinduló rezsim szerint (hat osztály), és a négyosztályos (V-Dem RoW-hoz hasonlított) változat
M4 = {0: 3, 1: 2, 2: 1, 3: 1, 4: 0, 5: 0}; N4 = ['zárt aut. (+totális)', 'hibrid / vers. aut.', 'vál. dem.', 'lib. dem.']
un = collections.Counter(); tot = collections.Counter(); chg = collections.Counter(); side = collections.Counter()
for r in R:
    for c in ids:
        s6 = seq(r['paths'][c]); s4 = [M4[x] for x in s6]; s4 = [x for i, x in enumerate(s4) if i == 0 or x != s4[i - 1]]; k = s4[0]
        tot[k] += 1; un[k] += len(s4) == 1; chg[k] += len(s4) - 1; side[k] += len(set(x >= 2 for x in s4)) == 1
print('futásonként, négy osztályban (a V-Dem RoW mércéhez): ' + ' | '.join(f'{N4[k]}: változatlan {100 * un[k] // max(1, tot[k])}%, a demokrácia–autokrácia határt nem lépte át {100 * side[k] // max(1, tot[k])}%, váltás/ország/évtized {10 * chg[k] / max(1, tot[k]) / R[0]["years"]:.2f}' for k in range(4)))
if 'renew' in R[0]:
    mk2 = sorted(set.intersection(*[set(r['renew']) for r in R]), key=int)
    print('pártrendszer megújulása: ' + ' | '.join(f'{y} év: megvan {st.mean(r["renew"][y]["keep"] for r in R):.0f}% (demokráciák {st.mean(r["renew"][y]["keepDem"] for r in R):.0f}%), új pártok aránya medián {st.mean(r["renew"][y]["newMed"] for r in R):.0f}%, felső kvartilis {st.mean(r["renew"][y]["newQ3"] for r in R):.0f}%' for y in mk2))

# hatosztályos váltások a kiinduló rezsim szerint (a játék besorolásával számolt dokumentált mércéhez: bench3.ts)
un6 = collections.Counter(); t6 = collections.Counter(); c6 = collections.Counter(); sd6 = collections.Counter()
for r in R:
    for c in ids:
        s6 = seq(r['paths'][c]); k = s6[0]; t6[k] += 1; un6[k] += len(s6) == 1; c6[k] += len(s6) - 1; sd6[k] += len(set(x <= 1 for x in s6)) == 1
print('futásonként, hat osztályban: ' + ' | '.join(f'{N[k]}: változatlan {100 * un6[k] // max(1, t6[k])}%, a demokrácia határát nem lépte át {100 * sd6[k] // max(1, t6[k])}%, váltás/ország/évtized {10 * c6[k] / max(1, t6[k]) / R[0]["years"]:.2f}' for k in range(6) if t6[k]) + f' | összesen {10 * sum(c6.values()) / sum(t6.values()) / R[0]["years"]:.3f}')
if 'demMove' in R[0]:
    mk3 = sorted(set.intersection(*[set(r['demMove']) for r in R]), key=int)
    for y in mk3: print(f'demokráciaindex |Δ| {y} év: kvartilisek ' + ' / '.join(f'{st.mean(r["demMove"][y]["all"][i] for r in R):.3f}' for i in range(4)) + ' | kiinduló rezsim szerint medián (90%): ' + ', '.join(f'{N[k]} {st.mean(r["demMove"][y]["by"][k][0] for r in R):.3f} ({st.mean(r["demMove"][y]["by"][k][1] for r in R):.3f})' for k in range(5)) + f' | javult {sum(r["demMove"][y]["up"] for r in R)}, romlott {sum(r["demMove"][y]["down"] for r in R)}')

# --- oda-vissza váltás és a váltások száma országonként (mérce: dokumentált 1990–2020 és 1995–2025: 6% fordul vissza két éven belül; 0 váltás 33–38%, 1: 15–18%, 2: 16–19%, 3: 9–12%, 4: 10%, 5+: 8–10%)
import collections as _c, glob as _g, json as _j, sys as _s
_H = _c.Counter(); _back = 0; _all = 0; _n = 0
for _f in sorted(_g.glob(_s.argv[1] + '/*.json')):
    _d = _j.load(open(_f))
    for _cid, _p in _d['paths'].items():
        _st = _p.split('>'); _seq = [(int(x.split(':')[0]), int(x.split(':')[1]) if ':' in x else None) for x in _st]
        _H[min(len(_seq) - 1, 5)] += 1; _n += 1; _all += max(0, len(_seq) - 1)
        for _i in range(len(_seq) - 2):
            if _seq[_i][0] == _seq[_i + 2][0] and _seq[_i + 1][1] - _seq[_i][1] <= 2: _back += 1
print('két éven belül visszaforduló váltás: %d / %d (%.0f%%) | váltások száma országonként: %s' % (_back, _all, 100 * _back / max(1, _all), ', '.join('%s: %.1f%%' % (('5+' if k == 5 else k), 100 * _H[k] / _n) for k in sorted(_H))))
