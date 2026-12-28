#!/usr/bin/env python3
"""A 2024. június 9-i önkormányzati választás hivatalos adataiból építi fel a játék helyi adatait.

Forrás: Nemzeti Választási Iroda (vtr.valasztas.hu/onk2024) és a KSH Helységnévtára (2024. január 1.).
Kimenet:  data/hu/local-2024.json   települések, polgármesterek, testületek, megyei és fővárosi listák
          data/hu/telep-geo.json    egyszerűsített településhatárok
Futtatás: GPS_CACHE=<mappa> python3 tools/data/onk.py     (a letöltött fájlok a gyorsítótárban maradnak)
Kell hozzá: Python 3.10+, openpyxl.
"""
import json, os, re, sys, time, urllib.request, concurrent.futures as cf, datetime, math

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
CACHE = os.path.join(os.environ.get('GPS_CACHE', os.path.join(ROOT, '.cache')), 'onk2024')
BASE = 'https://vtr.valasztas.hu/onk2024/data'
KSH = 'https://www.ksh.hu/docs/helysegnevtar/hnt_letoltes_2024.xlsx'
UA = 'GPS-data-builder/2.0 (open-source political simulation; data tool)'
os.makedirs(CACHE, exist_ok=True)


def fetch(name, url, binary=False):
    """Letölt egy fájlt a gyorsítótárba, ha még nincs ott; visszaadja a tartalmát."""
    p = os.path.join(CACHE, name)
    if not (os.path.exists(p) and os.path.getsize(p) > 50):
        for k in range(4):
            try:
                with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=60) as r:
                    b = r.read()
                if not binary:
                    json.loads(b)
                with open(p, 'wb') as f:
                    f.write(b)
                break
            except Exception as e:  # noqa: BLE001
                if k == 3:
                    raise RuntimeError(f'nem tölthető le: {url}: {e}') from e
                time.sleep(1.5 * (k + 1))
    if binary:
        return p
    with open(p, encoding='utf-8') as f:
        return json.load(f)


cfg = fetch('config.json', f'{BASE}/config.json')
VER, RES = cfg['ver'], cfg['szavossz']
ver = lambda n: fetch(f'{n}.json', f'{BASE}/{VER}/ver/{n}.json')  # noqa: E731
tel = [x for x in ver('Telepulesek')['list']]
mand = {(m['maz'], m['taz']): m for m in ver('onkTelepulesiMandatumok')['list']}
cmand = {m['maz']: m['kozgyMand'] for m in ver('onkMegyeiMandatumok')['list']}
orgs = {s['szkod']: s for s in ver('onkSzervezetek')['list']}
jlcs = {j['kod']: j for j in ver('onkJlcs')['list']}
mazs = sorted({t['leiro']['maz'] for t in tel})

jobs = []
for m in mazs:
    jobs += [(f'SzeredmMegye-{m}.json', f'{BASE}/{RES}/szavossz/{m}/SzeredmMegye-{m}.json'), (f'Topo-{m}.json', f'{BASE}/{VER}/ver/{m}/Telep-Topo-{m}.json')]
jobs += [(f"T-{t['leiro']['maz']}-{t['leiro']['taz']}.json", f"{BASE}/{RES}/szavossz/{t['leiro']['maz']}/SzeredmTelep-{t['leiro']['maz']}-{t['leiro']['taz']}.json") for t in tel]
todo = [j for j in jobs if not os.path.exists(os.path.join(CACHE, j[0]))]
if todo:
    print(f'letöltés: {len(todo)} fájl', file=sys.stderr)
    with cf.ThreadPoolExecutor(4) as ex:
        list(ex.map(lambda j: fetch(*j), todo))
load = lambda n: json.load(open(os.path.join(CACHE, n), encoding='utf-8'))  # noqa: E731

# ---- jelölőcsoportok: megjelenített név és országos tömb ----
NATIONAL = [('FIDESZ', r'\bFIDESZ\b|\bKDNP\b'), ('TISZA', r'\bTISZA\b'), ('MH', r'MI HAZÁNK'), ('DK', r'\bDK\b'), ('MSZP', r'\bMSZP\b'), ('MOM', r'MOMENTUM'), ('JOBBIK', r'JOBBIK'),
            ('LMP', r'\bLMP\b'), ('PM', r'PÁRBESZÉD'), ('MKKP', r'\bMKKP\b'), ('MEMO', r'\bMEMO\b|MEGOLDÁS MOZGALOM'), ('MMN', r'MINDENKI MAGYARORSZÁGA'), ('2RK', r'2RK|MÁSODIK REFORMKOR')]
OPP = {'DK', 'MSZP', 'MOM', 'JOBBIK', 'LMP', 'PM', 'MMN'}


def bloc(kod):
    """A jelölőcsoport országos tömbje: csak a tagszervezetek hivatalos nevéből, következtetés nélkül."""
    if kod == 0:
        return 'FUGG'
    names = [(orgs.get(s, {}).get('r_nev') or orgs.get(s, {}).get('nev') or '').upper() for s in jlcs.get(kod, {}).get('szervezet_lst', [])]
    hit = [b for b, rx in NATIONAL if any(re.search(rx, n) for n in names)]
    if not hit:
        return 'CIV'
    if 'FIDESZ' in hit:
        return 'FIDESZ'
    opp = [b for b in hit if b in OPP]
    return 'ELL' if len(opp) > 1 else hit[0]


groups, gidx = [], {}


def g(kod):
    if kod not in gidx:
        j = jlcs.get(kod)
        label = 'Független' if kod == 0 else re.sub(r'\s+', ' ', (j or {}).get('nev', f'jelölőcsoport {kod}')).strip()
        gidx[kod] = len(groups)
        groups.append([label, bloc(kod), len((j or {}).get('szervezet_lst', [1]))])
    return gidx[kod]


g(0)
SMALL = {'de', 'von', 'van', 'és'}


def person(j):
    """A hivatalos, csupa nagybetűs névből olvasható alak."""
    def tok(w):
        return '-'.join(p.lower() if p.lower() in SMALL else p[:1].upper() + p[1:].lower() for p in w.split('-'))
    n = ' '.join(tok(w) for w in j['jelolt_neve'].split())
    return ('Dr. ' if j.get('dr_jelzo') else '') + n


# ---- KSH: lakónépesség, terület, jogállás ----
import openpyxl  # noqa: E402

ksh = {}
wb = openpyxl.load_workbook(fetch('hnt_2024.xlsx', KSH, binary=True), read_only=True)
for i, row in enumerate(wb.worksheets[0].iter_rows(values_only=True)):
    if i < 3 or not row[0] or not re.fullmatch(r'\d{4,5}', str(row[1] or '').strip()):  # az összesítő sorokat kihagyjuk
        continue
    ksh[str(row[0]).strip()] = {'code': str(row[1]).strip(), 'status': str(row[2]).strip(), 'county': str(row[3]).strip(), 'area': round(float(row[9])) if row[9] not in (None, '') else None,
                                'pop': int(row[10]) if row[10] not in (None, '') else None}
ksh_date = '2024-01-01'


def ksh_of(name):
    if name in ksh:
        return ksh[name]
    m = re.match(r'Budapest (\d\d)\. kerület', name)
    if m:
        for k in (f'Budapest {m.group(1)}. ker.', f'Budapest {int(m.group(1)):02d}. ker.'):
            if k in ksh:
                return ksh[k]
    return None


def tally(e):
    return {x['szavlap_sorsz']: x for x in e.get('tetelek', [])}


rows, miss_ksh, no_mayor, ties = [], [], [], 0
for t in tel:
    L, maz, taz = t['leiro'], t['leiro']['maz'], t['leiro']['taz']
    d = load(f'T-{maz}-{taz}.json')['data']
    M = mand[(maz, taz)]
    k = ksh_of(L['megnev'])
    if not k:
        miss_ksh.append(L['megnev'])
    r = {'m': maz, 't': taz, 'n': L['megnev'], 'k': int(L['tipus']), 'v': t['letszam']['onkVpSzumma'], 's': [M['testLetszam'], M.get('tevkMand', 0), M.get('kompMand', 0)]}
    if k:
        r['p'], r['a'], r['c'] = k['pop'], k['area'], k['code']
    res = {e['valaltip']: e for e in d['eredmenyek']}
    ball = {s['valaltip']: s for s in d['szavazolapok']}
    # polgármester
    if '1' in ball and '1' in res and res['1'].get('eredm') == '1':
        e, tt = res['1'], tally(res['1'])
        c = sorted(ball['1']['jeloltek'], key=lambda j: -tt.get(j['szavlap_sorsz'], {}).get('szavazat', 0))
        win = [j for j in c if j.get('mandatum') == 1]
        if win:
            w = win[0]
            sec = [j for j in c if j is not w]
            r['pm'] = [person(w), g(w['jlcs_id']), tt[w['szavlap_sorsz']]['szavazat'], e['szl_ervenyes'], e['vp_megjelent'], len(c)] + ([g(sec[0]['jlcs_id']), tt.get(sec[0]['szavlap_sorsz'], {}).get('szavazat', 0)] if sec else [])
            if w is not c[0]:
                ties += 1
    if 'pm' not in r:
        no_mayor.append(L['megnev'])
    # testület összetétele (polgármester nélkül)
    body = {}
    for st in (d.get('kozgyules_testulet') or {}).get('jlcs_stat_valaltip', []):
        if st['valaltip'] in ('3', '4', '5'):
            for x in st['jlcs_stat']:
                body[g(x['jlcs'])] = body.get(g(x['jlcs']), 0) + x['mandatum']
    r['b'] = sorted(([k2, v] for k2, v in body.items()), key=lambda x: -x[1])
    # pártlista a településen: megyei lista vagy fővárosi lista
    lk = '6' if '6' in res else 'F' if 'F' in res else None
    if lk:
        cfile = load(f'SzeredmMegye-{maz}.json')['data']
        cb = {j['szavlap_sorsz']: j for s in cfile['szavazolapok'] if s['valaltip'] == lk for j in s['jeloltek']}
        r['l'] = [[g(cb[x['szavlap_sorsz']]['jlcs_id']), x['szavazat']] for x in sorted(res[lk]['tetelek'], key=lambda x: -x['szavazat']) if x['szavazat'] > 0]
        r['lv'] = res[lk]['szl_ervenyes']
    # egyéni választókerületek és kompenzációs lista
    if '4' in ball:
        wards = []
        # a kerületek többször szerepelnek (polgármesteri, egyéni és listás eredmény külön bejegyzésben): az egyéni választás eredménye kell
        byw = {}
        for x in d.get('tevk_csoport', []):
            for q in x.get('eredmenyek', []):
                if q['valaltip'] == '4':
                    byw[x['tevk']] = q
        for w in ball['4']['tevk_csoport']:
            e = byw.get(w['tevk'])
            if not e:
                wards.append(None)
                continue
            tt = tally(e)
            c = sorted(([g(j['jlcs_id']), tt.get(j['szavlap_sorsz'], {}).get('szavazat', 0), j.get('mandatum', 0)] for j in w['jeloltek']), key=lambda x: -x[1])
            wards.append({'v': e['szl_ervenyes'], 'c': [x[:2] for x in c[:5]], 'w': next((x[0] for x in c if x[2] == 1), None)})
        r['w'] = wards
        if '5' in res:
            e = res['5']
            # a lista jelölőcsoportja: a szervezetkódok halmaza alapján
            def list_group(sz):
                key = sorted(sz)
                hit = [k2 for k2, j in jlcs.items() if sorted(j.get('szervezet_lst', [])) == key]
                return g(hit[0]) if hit else g(-abs(hash(tuple(key))) % 10**6 - 10**6)
            r['x'] = [[list_group(x['szKodok']), x['toredek_szavazat'], x.get('mandatum', 0), len(x['szKodok'])] for x in sorted(e['tetelek'], key=lambda x: -x['toredek_szavazat'])]
    rows.append(r)

# ---- megyei közgyűlések és a fővárosi lista ----
counties, bp = [], None
for m in mazs:
    d = load(f'SzeredmMegye-{m}.json')['data']
    res = {e['valaltip']: e for e in d['eredmenyek']}
    ball = {s['valaltip']: s for s in d['szavazolapok']}
    lk = '6' if '6' in res else 'F'
    e, tt = res[lk], tally(res[lk])
    lists = sorted(([g(j['jlcs_id']), tt[j['szavlap_sorsz']]['szavazat'], tt[j['szavlap_sorsz']].get('mandatum', 0), len(j['szKodok'])] for j in ball[lk]['jeloltek'] if j['szavlap_sorsz'] in tt), key=lambda x: -x[1])
    name = re.sub(r'\s+', ' ', d['megyenev']).strip()
    name = 'Budapest' if m == '01' else name.split(' ')[0].title().replace('-M', '-M') + ' vármegye'
    counties.append({'m': m, 'n': name, 's': cmand[m], 'v': e['vp_osszes'], 'cast': e['vp_megjelent'], 'valid': e['szl_ervenyes'], 'l': lists})
    assert sum(x[2] for x in lists) == cmand[m], (m, lists)
    if m == '01':
        e, tt = res['2'], tally(res['2'])
        c = sorted(ball['2']['jeloltek'], key=lambda j: -tt.get(j['szavlap_sorsz'], {}).get('szavazat', 0))
        bp = {'v': e['vp_osszes'], 'cast': e['vp_megjelent'], 'valid': e['szl_ervenyes'], 'c': [[person(j), g(j['jlcs_id']), tt.get(j['szavlap_sorsz'], {}).get('szavazat', 0), j.get('mandatum', 0)] for j in c if tt.get(j['szavlap_sorsz'], {}).get('szavazat', 0) > 0]}

# ---- országgyűlési egyéni választókerület (a játék 2026-os beosztása) a település középpontja alapján ----
MAZ = {'01': 'BU', '02': 'BA', '03': 'BK', '04': 'BE', '05': 'BZ', '06': 'CS', '07': 'FE', '08': 'GS', '09': 'HB', '10': 'HE', '11': 'JN', '12': 'KE', '13': 'NO', '14': 'PE', '15': 'SO', '16': 'SZ', '17': 'TO', '18': 'VA', '19': 'VE', '20': 'ZA'}
oevk = json.load(open(os.path.join(ROOT, 'data', 'hu', 'oevk.json'), encoding='utf-8'))['rows']


def inside(x, y, ring):
    c, n = False, len(ring)
    for i in range(n):
        (x1, y1), (x2, y2) = ring[i], ring[i - 1]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            c = not c
    return c


cent = {}
for m in mazs:
    for x in load(f'Topo-{m}.json')['list']:
        la, lo = x['centrum'].split(' ')
        cent[(x['maz'], x['taz'])] = (float(lo), float(la))
near = 0
for r in rows:
    lon, lat = cent[(r['m'], r['t'])]
    cand = [i for i, o in enumerate(oevk) if o['id'][:2] == MAZ[r['m']]]
    hit = [i for i in cand if any(inside(lon, lat, ring) for ring in oevk[i]['geo'])]
    if not hit:
        near += 1
        hit = [min(cand, key=lambda i: (oevk[i]['lon'] - lon) ** 2 + ((oevk[i]['lat'] - lat) * 1.47) ** 2)]
    r['o'] = hit[0]

gen = load('SzeredmMegye-01.json')['OvEpHeader']['generated'][:10]
out = {'status': 'documented', 'source': 'Nemzeti Választási Iroda: a 2024. június 9-i helyi önkormányzati választás jogerős eredménye', 'url': 'https://vtr.valasztas.hu/onk2024', 'election': '2024-06-09', 'final': gen,
       'retrieved': datetime.date.today().isoformat(), 'population': {'source': 'KSH Helységnévtár, lakónépesség', 'url': KSH, 'date': ksh_date},
       'groups': groups, 'counties': counties, 'bp': bp, 'rows': rows}
os.makedirs(os.path.join(ROOT, 'data', 'hu'), exist_ok=True)
p = os.path.join(ROOT, 'data', 'hu', 'local-2024.json')
json.dump(out, open(p, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))


# ---- településhatárok: Douglas–Peucker-egyszerűsítés, 1e-4 fokos rács, különbségi kódolás ----
def simplify(pts, tol):
    if len(pts) < 4:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    st = [(0, len(pts) - 1)]
    while st:
        a, b = st.pop()
        ax, ay, bx, by = *pts[a], *pts[b]
        dx, dy, best, bi = bx - ax, by - ay, 0.0, -1
        n = math.hypot(dx, dy) or 1e-12
        for i in range(a + 1, b):
            dist = abs(dy * (pts[i][0] - ax) - dx * (pts[i][1] - ay)) / n
            if dist > best:
                best, bi = dist, i
        if best > tol:
            keep[bi] = True
            st += [(a, bi), (bi, b)]
    return [p for p, k in zip(pts, keep) if k]


geo, npts, raw = [], 0, 0
TOL = float(os.environ.get('GPS_GEO_TOL', '0.0011'))
for m in mazs:
    for x in load(f'Topo-{m}.json')['list']:
        ring = [(float(b), float(a) * 0.68) for a, b in (q.split(' ') for q in x['poligon'].split(','))]  # (hossz., szél.·cos φ) a távolságméréshez
        raw += len(ring)
        if ring[0] == ring[-1]:
            ring = ring[:-1]
        # két távoli pontnál kettévágva egyszerűsítünk, hogy a zárt gyűrű ne essen össze
        far = max(range(len(ring)), key=lambda i: (ring[i][0] - ring[0][0]) ** 2 + (ring[i][1] - ring[0][1]) ** 2)
        s = simplify(ring[:far + 1], TOL)[:-1] + simplify(ring[far:] + [ring[0]], TOL)[:-1]
        q = [(round(a * 1e4), round(b / 0.68 * 1e4)) for a, b in s]
        q = [p for i, p in enumerate(q) if i == 0 or p != q[i - 1]]
        if len(q) < 3:
            q = [(round(a * 1e4), round(b / 0.68 * 1e4)) for a, b in ring[:: max(1, len(ring) // 6)]]
        flat = [q[0][0], q[0][1]] + [v for i in range(1, len(q)) for v in (q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1])]
        la, lo = x['centrum'].split(' ')
        geo.append([x['maz'], x['taz'], round(float(lo) * 1e4), round(float(la) * 1e4), flat])
        npts += len(q)
ids = {(r['m'], r['t']) for r in rows}
assert {(x[0], x[1]) for x in geo} == ids, 'a határok és a települések listája eltér'
order = {(r['m'], r['t']): i for i, r in enumerate(rows)}
geo.sort(key=lambda x: order[(x[0], x[1])])
p2 = os.path.join(ROOT, 'data', 'hu', 'telep-geo.json')
json.dump({'status': 'documented', 'source': 'Nemzeti Választási Iroda: településhatárok (egyszerűsítve)', 'url': 'https://vtr.valasztas.hu/onk2024', 'retrieved': datetime.date.today().isoformat(), 'scale': 1e4, 'tolerance_deg': TOL,
           'note': 'Soronként: [hosszúság, szélesség] a középpontra, majd a határ első pontja és a további pontok különbségei, 1e-4 fokban. A sorrend a local-2024.json sorrendje.',
           'rows': [[x[2], x[3], x[4]] for x in geo]}, open(p2, 'w', encoding='utf-8'), separators=(',', ':'))

# ---- összesítő ----
kinds = {1: 'fővárosi kerület', 2: 'megyei jogú város', 3: 'város', 4: 'község'}
cnt = {k: sum(1 for r in rows if r['k'] == k) for k in kinds}
mayors = {}
for r in rows:
    if 'pm' in r:
        b = groups[r['pm'][1]][1]
        mayors[b] = mayors.get(b, 0) + 1
print('települések:', len(rows), '|', ', '.join(f'{kinds[k]} {v}' for k, v in cnt.items()))
print('polgármester:', sum(mayors.values()), dict(sorted(mayors.items(), key=lambda x: -x[1])), '| eredmény nélkül:', len(no_mayor), '| sorsolással eldőlt:', ties)
print('vegyes rendszerű település:', sum(1 for r in rows if r['s'][1]), '| egyéni választókerület:', sum(r['s'][1] for r in rows), '| kompenzációs mandátum:', sum(r['s'][2] for r in rows), '| egyéni listás mandátum:', sum(r['s'][0] for r in rows if not r['s'][1]))
print('választókerületbe sorolva:', len(rows), '| a legközelebbi kerület alapján:', near)
print('jelölőcsoport:', len(groups), '| KSH-adat nélkül:', len(miss_ksh), miss_ksh[:8])
print(f'local-2024.json {os.path.getsize(p) // 1024} KB | telep-geo.json {os.path.getsize(p2) // 1024} KB, {npts} pont ({raw} helyett)')
