#!/usr/bin/env python3
"""A választói modell területi különbségeinek mércéje a hivatalos körzeti listás eredményekből (2014, 2018, 2022; azonos körzetbeosztás).

    python3 tools/district-spread.py [data/hu]

Kiírja pártonként az országos (körzetekben leadott) listás arányt, a körzeti arányok szórását, a szórást az arányhoz mérve, a logit-szórást és a vezetett
körzetek számát; a logit-szórás és az arány közti illesztett egyenest; végül a körzeti mintázat tartósságát (ugyanannak a pártnak a körzeti logit-arányai két
választás között) és a pártok mintázatának egymáshoz viszonyított korrelációját. A modell (src/society/model.ts: geoSize) ebből az egyenesből veszi a méretfüggést.
"""
import json, math, sys

D = sys.argv[1] if len(sys.argv) > 1 else 'data/hu'
Y = ('2014', '2018', '2022')
R = {y: json.load(open(f'{D}/ogy-{y}.json', encoding='utf-8')) for y in Y}
logit = lambda x: math.log(min(max(x, 1e-4), 1 - 1e-4) / (1 - min(max(x, 1e-4), 1 - 1e-4)))

pts = []
for y in Y:
    cons = R[y]['cons']; tot = sum(sum(c['list'].values()) for c in cons)
    ids = sorted({p for c in cons for p in c['list']}, key=lambda p: -sum(c['list'].get(p, 0) for c in cons))
    print(f'{y} ({len(cons)} körzet)')
    for p in ids:
        nat = sum(c['list'].get(p, 0) for c in cons) / tot
        if nat < 0.03: continue
        sh = [c['list'].get(p, 0) / max(1, sum(c['list'].values())) for c in cons]; m = sum(sh) / len(sh)
        sd = math.sqrt(sum((x - m) ** 2 for x in sh) / len(sh)); lo = [logit(x) for x in sh]; lm = sum(lo) / len(lo)
        lsd = math.sqrt(sum((x - lm) ** 2 for x in lo) / len(lo)); lead = sum(1 for c in cons if max(c['list'], key=lambda q: c['list'][q]) == p)
        pts.append((nat, lsd)); print(f'  {p:10s} {100 * nat:5.1f}%  szórás {100 * sd:4.1f} pont  az arányhoz mérve {sd / m:.2f}  logit-szórás {lsd:.2f}  körzetet vezet {lead}')

n = len(pts); mx = sum(a for a, _ in pts) / n; my = sum(b for _, b in pts) / n
k = sum((a - mx) * (b - my) for a, b in pts) / sum((a - mx) ** 2 for a, _ in pts); c0 = my - k * mx
rms = math.sqrt(sum((b - (c0 + k * a)) ** 2 for a, b in pts) / n)
print(f'\nillesztett egyenes ({n} párt–év): logit-szórás = {c0:.2f} {"−" if k < 0 else "+"} {abs(k):.2f} × országos arány (az eltérések négyzetes középértéke {rms:.2f})')

def pat(y, ps):
    out = {}
    for c in R[y]['cons']:
        t = sum(c['list'].values()); out[c['id']] = logit(sum(c['list'].get(p, 0) for p in ps) / t)
    return out
def corr(a, b):
    ks = [i for i in a if i in b]; x = [a[i] for i in ks]; y = [b[i] for i in ks]; ax = sum(x) / len(x); ay = sum(y) / len(y)
    return sum((p - ax) * (q - ay) for p, q in zip(x, y)) / math.sqrt(sum((p - ax) ** 2 for p in x) * sum((q - ay) ** 2 for q in y))
print('\na körzeti mintázat tartóssága és a pártok mintázatának viszonya (korreláció a 106 körzeten):')
for name, a, b in [
    ('Fidesz–KDNP 2014 → 2018', ('2014', ['FIDESZ']), ('2018', ['FIDESZ'])), ('Fidesz–KDNP 2018 → 2022', ('2018', ['FIDESZ']), ('2022', ['FIDESZ'])),
    ('Fidesz–KDNP 2014 → 2022', ('2014', ['FIDESZ']), ('2022', ['FIDESZ'])), ('Jobbik 2014 → 2018', ('2014', ['JOBBIK']), ('2018', ['JOBBIK'])),
    ('LMP 2014 → 2018', ('2014', ['LMP']), ('2018', ['LMP'])), ('baloldal: 2014-es közös lista → 2018 (MSZP, DK, Együtt együtt)', ('2014', ['KOZOS14']), ('2018', ['MSZP', 'DK', 'EGYUTT'])),
    ('Fidesz–KDNP és a közös baloldali lista, 2014', ('2014', ['FIDESZ']), ('2014', ['KOZOS14'])), ('Fidesz–KDNP és Jobbik, 2014', ('2014', ['FIDESZ']), ('2014', ['JOBBIK'])),
    ('Fidesz–KDNP és MSZP, 2018', ('2018', ['FIDESZ']), ('2018', ['MSZP'])), ('Fidesz–KDNP és Jobbik, 2018', ('2018', ['FIDESZ']), ('2018', ['JOBBIK'])),
    ('Fidesz–KDNP és Egységben Magyarországért, 2022', ('2022', ['FIDESZ']), ('2022', ['EGYSEG']))]:
    print(f'  {name}: {corr(pat(*a), pat(*b)):+.2f}')
