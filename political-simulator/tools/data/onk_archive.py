#!/usr/bin/env python3
"""A 2014. október 12-i és a 2019. október 13-i önkormányzati választás hivatalos eredményéből építi fel a játék archív helyi adatait.

Források (Nemzeti Választási Iroda):
  2019: https://portal-data.valasztas.hu/onk2019/data   a valasztas.hu/onk2019 oldal gépi adatai
  2014: https://static.valasztas.hu/dyn/onk14/szavossz/hu   települési (tjk.html) és megyei (mered.html) jegyzőkönyv-oldalak,
        valamint a „Választási eredmények 1990–2024” csomag 2014-es táblázatai (megyei listás szavazatok településenként, főpolgármester-választás)
Kimenet:  data/hu/local-2014.json, data/hu/local-2019.json — a sorok a 2024-es településlista (data/hu/local-2024.json) sorrendjében
Futtatás: GPS_CACHE=<mappa> python3 tools/data/onk_archive.py [2014] [2019]     (a letöltött fájlok a gyorsítótárban maradnak)
Kell hozzá: Python 3.10+. A 2014-es táblázatokhoz a 309 MB-os csomagot egyszer letölti.
"""
import concurrent.futures as cf
import csv
import datetime
import html
import io
import json
import os
import re
import sys
import time
import urllib.request
import zipfile

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
CACHE = os.path.join(os.environ.get('GPS_CACHE', os.path.join(ROOT, '.cache')), 'onk-archive')
UA = 'GPS-data-builder/2.0 (open-source political simulation; data tool)'
B19 = 'https://portal-data.valasztas.hu/onk2019/data'
B14 = 'https://static.valasztas.hu/dyn/onk14/szavossz/hu'
ZIP = 'https://static.valasztas.hu/dyn/letoltesek/valasztasi_eredmenyek_1990-2024.zip'
YEARS = [int(a) for a in sys.argv[1:]] or [2014, 2019]


def fetch(path, url):
    """Letölt egy fájlt a gyorsítótárba, ha még nincs ott; visszaadja az útvonalát."""
    p = os.path.join(CACHE, path)
    if not (os.path.exists(p) and os.path.getsize(p) > 50):
        os.makedirs(os.path.dirname(p), exist_ok=True)
        for k in range(4):
            try:
                with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=120) as r:
                    b = r.read()
                with open(p + '.part', 'wb') as f:
                    f.write(b)
                os.replace(p + '.part', p)
                break
            except Exception as e:  # noqa: BLE001
                if k == 3:
                    raise RuntimeError(f'nem tölthető le: {url}: {e}') from e
                time.sleep(1.5 * (k + 1))
    return p


def fetch_all(jobs):
    todo = [j for j in jobs if not os.path.exists(os.path.join(CACHE, j[0]))]
    if todo:
        print(f'letöltés: {len(todo)} fájl', file=sys.stderr)
        with cf.ThreadPoolExecutor(8) as ex:
            list(ex.map(lambda j: fetch(*j), todo))


def jload(path):
    with open(os.path.join(CACHE, path), encoding='utf-8') as f:
        return json.load(f)


# ---- a 2024-es településlista a közös sorrend ----
BASE = json.load(open(os.path.join(ROOT, 'data', 'hu', 'local-2024.json'), encoding='utf-8'))['rows']
ROMAN = {r: i + 1 for i, r in enumerate('I II III IV V VI VII VIII IX X XI XII XIII XIV XV XVI XVII XVIII XIX XX XXI XXII XXIII'.split())}


def norm(n):
    n = re.sub(r'\s+', ' ', n).strip()
    m = re.match(r'Budapest ([IVX]+)\.? ?ker', n)
    if m:
        return f'budapest {ROMAN[m.group(1)]:02d}'
    m = re.match(r'Budapest (\d+)\.? ?ker', n)
    if m:
        return f'budapest {int(m.group(1)):02d}'
    return n.lower()


INDEX = {(r['m'], norm(r['n'])): i for i, r in enumerate(BASE)}

# ---- jelölő szervezetek: országos tömb csak a szervezet hivatalos rövid nevéből, következtetés nélkül ----
PARTY = {'FIDESZ': 'FIDESZ', 'KDNP': 'FIDESZ', 'JOBBIK': 'JOBBIK', 'MSZP': 'MSZP', 'DK': 'DK', 'LMP': 'LMP', 'MOMENTUM': 'MOM', 'MI HAZÁNK': 'MH', 'EGYÜTT': 'EGYUTT', 'PM': 'PM', 'PÁRBESZÉD': 'PM',
         'MLP': 'MLP', 'LIBERÁLISOK': 'MLP', 'MKKP': 'MKKP', 'MINDENKI MAGYARORSZÁGA': 'MMN'}
MINOR = {'MLP', 'MMN'}  # önálló tömbként csak akkor, ha egyedül állít jelöltet


def bloc_of(tokens):
    """tokens: a jelölő szervezetek rövid nevei. Egy országos párt → a párt; több ellenzéki párt → ELL; különben helyi szervezet."""
    if not tokens:
        return 'FUGG'
    hit = []
    for t in tokens:
        b = PARTY.get(t.strip().upper())
        if b and b not in hit:
            hit.append(b)
    if not hit:
        return 'CIV'
    if 'FIDESZ' in hit:
        return 'FIDESZ'
    major = [b for b in hit if b not in MINOR] or hit
    if set(major) <= {'EGYUTT', 'PM'}:
        return 'EGYUTT' if 'EGYUTT' in major else 'PM'
    return 'ELL' if len(major) > 1 else major[0]


class Groups:
    def __init__(self):
        self.list, self.idx = [['Független', 'FUGG', 1]], {None: 0}

    def get(self, key, label, tokens):
        if key not in self.idx:
            self.idx[key] = len(self.list)
            self.list.append([label, bloc_of(tokens), max(1, len(tokens))])
        return self.idx[key]


SMALL = {'de', 'von', 'van', 'és'}


def person(name, dr=False):
    """A hivatalos, csupa nagybetűs névből olvasható alak."""
    def tok(w):
        return '-'.join(p.lower() if p.lower() in SMALL else p[:1].upper() + p[1:].lower() for p in w.split('-'))
    return ('Dr. ' if dr else '') + ' '.join(tok(w) for w in name.split())


def place(rows_by_index, m, name, row, extra):
    i = INDEX.get((m, norm(name)))
    if i is None:
        extra.append(name)
    else:
        rows_by_index[i] = row


def finish(year, day, source, url, G, counties, capital, bp, rows, extra, notes):
    missing = [BASE[i]['n'] for i, r in enumerate(rows) if r is None]
    out = {'status': 'documented', 'source': source, 'url': url, 'election': day, 'retrieved': datetime.date.today().isoformat(), 'groups': G.list, 'counties': counties, 'capital': capital, 'bp': bp,
           'rows': rows, 'missing': missing, 'extra': sorted(extra), 'notes': notes}
    p = os.path.join(ROOT, 'data', 'hu', f'local-{year}.json')
    json.dump(out, open(p, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    have = [r for r in rows if r]
    print(f'{year}: {len(have)} település a 2024-es {len(BASE)}-ből, polgármester: {sum(1 for r in have if "pm" in r)}, egyéni kerületes: {sum(1 for r in have if r["s"][1] > 0)}, '
          f'jelölőcsoport: {len(G.list)}, hiányzik: {missing[:12]}, a 2024-es listán nincs: {sorted(extra)[:12]}, méret: {os.path.getsize(p) // 1024} kB')


# =====================================================================================================================
# 2019
# =====================================================================================================================
def build_2019():
    cfg = json.load(open(fetch('2019/config.json', f'{B19}/config.json')))
    for n in ['Telepulesek', 'OnkTelepulesiMandatumok', 'OnkMegyeiMandatumok', 'onkSzervezetek']:
        fetch(f'2019/{n}.json', f"{B19}/{cfg['ver']}/ver/{n}.json")
    tel = jload('2019/Telepulesek.json')['list']
    mand = {(m['maz'], m['taz']): m for m in jload('2019/OnkTelepulesiMandatumok.json')['list']}
    cmand = {m['maz']: m['kozgyMand'] for m in jload('2019/OnkMegyeiMandatumok.json')['list']}
    so = jload('2019/onkSzervezetek.json')
    orgs = {s['szkod']: s for s in so['list']}
    members = {int(k): v for k, v in so['jlcs_szkodok'].items()}
    mazs = sorted({t['leiro']['maz'] for t in tel})
    fetch_all([(f"2019/T-{t['leiro']['maz']}-{t['leiro']['taz']}.json", f"{B19}/{cfg['szavossz']}/szavossz/{t['leiro']['maz']}/SzeredmTelep-{t['leiro']['maz']}-{t['leiro']['taz']}.json") for t in tel]
              + [(f'2019/M-{m}.json', f"{B19}/{cfg['szavossz']}/szavossz/{m}/SzeredmMegye-{m}.json") for m in mazs])
    G = Groups()

    def g(jlcs, szkodok=None):
        if not jlcs:
            return 0
        sz = members.get(jlcs) or szkodok or []
        names = [(orgs.get(s, {}).get('r_nev') or orgs.get(s, {}).get('nev') or '?').strip() for s in sz]
        return G.get(jlcs, '-'.join(names) or f'jelölőcsoport {jlcs}', names)

    tally = lambda e: {x['szavlap_sorsz']: x.get('szavazat', 0) for x in e.get('tetelek', [])}  # noqa: E731
    rows, extra, no_mayor = [None] * len(BASE), [], []
    for t in tel:
        L, maz, taz = t['leiro'], t['leiro']['maz'], t['leiro']['taz']
        d = jload(f'2019/T-{maz}-{taz}.json')['data']
        M = mand[(maz, taz)]
        ball, lists = {}, {}
        for s in d['szavazolapok']:
            if s['valaltip'] == '6':
                lists[s['szavlap_sorsz']] = g(s['jlcs'], s.get('szKodok'))
            else:
                ball[s['valaltip']] = s
        res = {e['valaltip']: e for e in d['eredmenyek']}
        mixed = '4' in ball
        r = {'v': t['letszam']['onkVpSzumma'], 's': [M['testLetszam'], M.get('tevkMand', 0) if mixed else 0, M.get('kompMand', 0) if mixed else 0]}
        if '1' in ball and '1' in res:
            e, tt = res['1'], tally(res['1'])
            c = sorted(ball['1']['jeloltek'], key=lambda j: -tt.get(j['szavlap_sorsz'], 0))
            win = [j for j in c if j.get('mandatum') == 1]
            if win:
                w = win[0]
                sec = [j for j in c if j is not w and j['szavlap_sorsz'] in tt]
                r['pm'] = [person(w['jelolt_neve'], bool(w.get('dr_jelzo'))), g(w['jlcs_id'], w.get('szKodok')), tt.get(w['szavlap_sorsz'], 0), e['szl_ervenyes'], e['vp_megjelent'], sum(1 for j in c if j['szavlap_sorsz'] in tt)]
                if sec:
                    r['pm'] += [g(sec[0]['jlcs_id'], sec[0].get('szKodok')), tt.get(sec[0]['szavlap_sorsz'], 0)]
        if 'pm' not in r:
            no_mayor.append(L['megnev'])
        body, comp = {}, []
        for st in (d.get('kozgyules_testulet') or {}).get('jlcs_stat_valaltip', []):
            if st['valaltip'] in ('3', '4', '5'):
                for x in st['jlcs_stat']:
                    k = g(x['jlcs'], x.get('szKodok'))
                    body[k] = body.get(k, 0) + x['mandatum']
                    if st['valaltip'] == '5':
                        comp.append([k, 0, x['mandatum'], len(x.get('szKodok') or [1])])
        b = sorted(([k, v] for k, v in body.items() if v > 0), key=lambda x: (-x[1], x[0]))
        if b and not (len(b) == 1 and b[0][0] == 0):
            r['b'] = b
        F = P = 0
        if '6' in res:
            for sorsz, v in tally(res['6']).items():
                bl = G.list[lists[sorsz]][1] if sorsz in lists else 'CIV'
                if bl not in ('FUGG', 'CIV'):
                    P += v
                    F += v if bl == 'FIDESZ' else 0
        if mixed:
            byw = {x['tevk']: q for x in d.get('tevk_csoport', []) for q in x.get('eredmenyek', []) if q['valaltip'] == '4'}
            wards = []
            for wk in ball['4']['valasztokeruletek']:
                e = byw.get(wk['tevk'])
                if not e:
                    wards.append(None)
                    continue
                tt = tally(e)
                c = sorted(([g(j['jlcs_id'], j.get('szKodok')), tt.get(j['szavlap_sorsz'], 0), j.get('mandatum', 0)] for j in wk['jeloltek']), key=lambda x: -x[1])
                wards.append({'v': e['szl_ervenyes'], 'c': [x[:2] for x in c[:5] if x[1] > 0], 'w': next((x[0] for x in c if x[2] == 1), None)})
                if '6' not in res:
                    for k, v, _ in c:
                        bl = G.list[k][1]
                        if bl not in ('FUGG', 'CIV'):
                            P += v
                            F += v if bl == 'FIDESZ' else 0
            r['w'] = wards
            if comp:
                r['x'] = comp
        if P > 0:
            r['f'] = [F, P]
        place(rows, maz, L['megnev'], r, extra)

    counties, bp, capital = [], None, None
    for m in mazs:
        d = jload(f'2019/M-{m}.json')['data']
        res = {e['valaltip']: e for e in d['eredmenyek']}
        seats = {}
        for x in d['kozgyules_testulet']['jlcs_stat']:
            k = g(x['jlcs'], x.get('szKodok'))
            seats[k] = seats.get(k, 0) + x['mandatum']
        if m == '01':
            e, tt = res['2'], tally(res['2'])
            ballot = [s for s in d['szavazolapok'] if s['valaltip'] == '2'][0]['jeloltek']
            c = sorted((j for j in ballot if j['szavlap_sorsz'] in tt), key=lambda j: -tt[j['szavlap_sorsz']])
            bp = {'v': e['vp_osszes'], 'cast': e['vp_megjelent'], 'valid': e['szl_ervenyes'], 'c': [[person(j['jelolt_neve'], bool(j.get('dr_jelzo'))), g(j['jlcs_id'], j.get('szKodok')), tt[j['szavlap_sorsz']], 1 if j.get('mandatum') == 1 else 0] for j in c]}
            part = {st['valaltip']: sorted(([g(x['jlcs'], x.get('szKodok')), x['mandatum']] for x in st['jlcs_stat']), key=lambda x: -x[1]) for st in d['kozgyules_testulet']['jlcs_stat_valaltip']}
            capital = {'mayors': part.get('1', []), 'top': part.get('2', [[0, 1]])[0][0], 'comp': [[k, 0, n] for k, n in part.get('7', [])]}
            counties.append({'m': m, 's': cmand[m], 'v': e['vp_osszes'], 'cast': e['vp_megjelent'], 'valid': e['szl_ervenyes'], 'l': sorted(([k, 0, n, G.list[k][2]] for k, n in seats.items()), key=lambda x: -x[2])})
        else:
            e, tt = res['6'], tally(res['6'])
            ls = sorted(([g(s['jlcs'], s.get('szKodok')), tt.get(s['szavlap_sorsz'], 0), 0, len(s.get('szKodok') or [1])] for s in d['szavazolapok'] if s['valaltip'] == '6'), key=lambda x: -x[1])
            for x in ls:
                x[2] = seats.get(x[0], 0)
            counties.append({'m': m, 's': cmand[m], 'v': e['vp_osszes'], 'cast': e['vp_megjelent'], 'valid': e['szl_ervenyes'], 'l': ls})
        assert sum(x[2] for x in counties[-1]['l']) == cmand[m], (m, counties[-1])
    finish(2019, '2019-10-13', 'Nemzeti Választási Iroda: a 2019. október 13-i helyi önkormányzati választás eredménye', 'https://www.valasztas.hu/onk2019', G, counties, capital, bp, rows, extra,
           ['A kompenzációs listák töredékszavazatai nem szerepelnek (a forrás csak a megszerzett mandátumokat közli).', f'Polgármester nélkül maradt települések: {len(no_mayor)}.'])


# =====================================================================================================================
# 2014
# =====================================================================================================================
def clean(s):
    s = re.sub(r'<img[^>]*check\.gif[^>]*>', '✓', s, flags=re.I)
    s = html.unescape(re.sub(r'<[^>]+>', ' ', s)).replace('\xa0', ' ')
    return re.sub(r'\s+', ' ', s).strip()


def tables(seg):
    """A szakasz táblázatai: soronként a cellák szövege. (A cellákat a nyitó címke választja el, mert a forrásban több záró címke hiányzik.)"""
    out = []
    for t in re.findall(r'<table[^>]*>(.*?)</table>', seg, flags=re.S | re.I):
        out.append([[clean(c) for c in re.split(r'<t[dh][^>]*>', r)[1:]] for r in re.findall(r'<tr[^>]*>(.*?)</tr>', t, flags=re.S | re.I)])
    return out


def num(s):
    s = re.sub(r'[^\d]', '', s or '')
    return int(s) if s else 0


def protocol(seg):
    """Jegyzőkönyv: névjegyzék, megjelentek, érvényes szavazólapok és a jelöltek (vagy listák) sorai."""
    A = B = V = 0
    cand = []
    for t in tables(seg):
        if not t or not t[0]:
            continue
        head = ' '.join(t[0])
        if 'névjegyzékben' in head:
            A, B = num(t[-1][0]), num(t[-1][1])
        elif 'Érvényes szavazólapok' in head:
            V = num(t[-1][-1])
        elif 'A jelölt neve' in head and 'Kapott' in head:
            for r in t[1:]:
                if len(r) >= 4 and r[3] and 'Vissza' not in ' '.join(r):
                    cand.append({'name': r[1], 'org': r[2], 'votes': num(r[3]), 'win': '✓' in r[-1]})
    return A, B, V, cand


def tokens14(org):
    return [] if org.lower().startswith('független') else [t.strip() for t in org.split('-') if t.strip()]


def build_2014():
    zp = fetch('valasztasi_eredmenyek_1990-2024.zip', ZIP)
    with zipfile.ZipFile(zp) as z:
        inner = zipfile.ZipFile(io.BytesIO(z.read([n for n in z.namelist() if n.endswith('2014_onkormanyzati.zip')][0])))

    def table(part):
        name = [n for n in inner.namelist() if n.encode('cp437').decode('cp852').lower().split('/')[-1].startswith(part)][0]
        return csv.DictReader(io.StringIO(inner.read(name).decode('cp1250')))

    codes, flist, bpF, bpC = {}, {}, [0, 0, 0], {}
    for part in ['polgármester_választás', 'egyéni_listás', 'egyéni_választókerületi']:
        for r in table(part):
            if r['MEGYEKÓD'] and r['TELEPÜLÉS_SORSZÁM']:
                codes[(r['MEGYEKÓD'], r['TELEPÜLÉS_SORSZÁM'])] = r['TELEPÜLÉS']
    for r in table('megyei_közgyűlés'):
        if r['SZAVAZÓKÖR_AZON'].endswith('-T'):
            m, t = r['SZAVAZÓKÖR_AZON'].split('-')[:2]
            f = flist.setdefault((m, t), {})
            f[r['LISTA']] = f.get(r['LISTA'], 0) + num(r['SZAVAZAT'])
    for r in table('főpolgármester'):
        if r['SZAVAZÓKÖR_AZON'].endswith('-F'):
            bpF[0] += num(r['VÁLASZTÓPOLGÁROK_SZÁMA'])
            bpF[1] += num(r['MEGJELENTEK_SZÁMA'])
            bpF[2] += num(r['ÉRVÉNYES_SZAVAZÓLAP'])
        elif r['JELÖLT']:
            k = (r['JELÖLT'], r['SZERVEZET'])
            bpC[k] = bpC.get(k, 0) + num(r['SZAVAZAT'])
    mazs = sorted({m for m, _ in codes})
    fetch_all([(f'2014/T-{m}-{t}.html', f'{B14}/M{m}/T{t}/tjk.html') for (m, t) in codes] + [(f'2014/M-{m}.html', f'{B14}/M{m}/mered.html') for m in mazs])
    G = Groups()

    def g(org):
        org = re.sub(r'\s+', ' ', org or '').strip()
        tk = tokens14(org)
        return G.get(org, org, tk) if tk else 0

    rows, extra, no_mayor, odd = [None] * len(BASE), [], [], []
    for (maz, taz), name in sorted(codes.items()):
        page = open(os.path.join(CACHE, f'2014/T-{maz}-{taz}.html'), encoding='utf-8', errors='replace').read()
        parts = re.split(r'<h2>(.*?)</h2>', page, flags=re.S | re.I)
        secs = [(clean(parts[i]), parts[i + 1]) for i in range(1, len(parts) - 1, 2)]
        head = secs[0][1]
        size = lambda rx: num((re.search(rx + r'\s*:.*?<strong>(.*?)</strong>', head, flags=re.S) or [None, ''])[1])  # noqa: E731
        tot, nw, nc = size('tagjainak száma'), size('Egyéni választókerületben megválasztható'), size('Kompenzációs listáról mandátumhoz jutó')
        r = {'s': [tot, nw, nc]}
        body, winners = {}, {}
        comp_at = head.find('Az önkormányzat összetétele')
        if comp_at >= 0:
            for t in tables(head[comp_at:])[:1]:
                for c in t[1:]:
                    if len(c) >= 2 and c[0]:
                        k = g(c[1])
                        body[k] = body.get(k, 0) + 1
                        if len(c) >= 3 and re.match(r'\d+', c[2] or ''):
                            winners[int(re.match(r'\d+', c[2]).group())] = k
        if sum(body.values()) != tot:
            odd.append(f'{name}: testület {sum(body.values())}/{tot}')
        b = sorted(([k, v] for k, v in body.items()), key=lambda x: (-x[1], x[0]))
        if b and not (len(b) == 1 and b[0][0] == 0):
            r['b'] = b
        wards, F, P = {}, 0, 0
        for title, seg in secs[1:]:
            if 'polgármester választás' in title:
                A, B, V, cand = protocol(seg)
                if A:
                    r['v'] = A
                c = sorted(cand, key=lambda x: -x['votes'])
                win = [x for x in c if x['win']]
                if win:
                    w = win[0]
                    sec = [x for x in c if x is not w]
                    r['pm'] = [w['name'], g(w['org']), w['votes'], V, B, len(c)] + ([g(sec[0]['org']), sec[0]['votes']] if sec else [])
            elif 'egyéni választókerületi' in title:
                A, B, V, cand = protocol(seg)
                j = int(re.search(r'(\d+)\. számú', title).group(1))
                c = sorted(([g(x['org']), x['votes'], x['win']] for x in cand), key=lambda x: -x[1])
                wards[j] = {'v': V, 'c': [x[:2] for x in c[:5] if x[1] > 0], 'w': next((x[0] for x in c if x[2]), winners.get(j))}
                for k, v, _ in c:
                    bl = G.list[k][1]
                    if bl not in ('FUGG', 'CIV'):
                        P += v
                        F += v if bl == 'FIDESZ' else 0
            elif 'egyéni listás' in title and not r.get('v'):
                A = protocol(seg)[0]
                if A:
                    r['v'] = A
            elif 'kompenzációs' in title:
                for t in tables(seg):
                    if t and 'Kompenzációs lista neve' in ' '.join(t[0]):
                        r['x'] = sorted(([g(c[1]), num(c[2]), num(c[3]), max(1, len(tokens14(c[1])))] for c in t[1:] if len(c) >= 4), key=lambda x: -x[1])
        if not r.get('v'):
            odd.append(f'{name}: nincs névjegyzéki adat')
            continue
        if 'pm' not in r:
            no_mayor.append(name)
        if nw > 0:
            r['w'] = [wards.get(j) for j in range(1, nw + 1)]
        lv = flist.get((maz, taz))
        if lv:
            F = P = 0
            for ln, v in lv.items():
                bl = bloc_of(tokens14(ln))
                if bl not in ('FUGG', 'CIV'):
                    P += v
                    F += v if bl == 'FIDESZ' else 0
        if P > 0:
            r['f'] = [F, P]
        r = {k: r[k] for k in ('v', 's', 'pm', 'b', 'f', 'w', 'x') if k in r}
        place(rows, maz, name, r, extra)

    counties, capital = [], None
    for m in mazs:
        page = open(os.path.join(CACHE, f'2014/M-{m}.html'), encoding='utf-8', errors='replace').read()
        T = tables(page)
        if m == '01':
            comp, mix = [], []
            for t in T:
                h = ' '.join(t[0]) if t and t[0] else ''
                if 'Kompenzációs lista neve' in h:
                    comp = [[g(c[0]), num(c[1]), num(c[2])] for c in t[1:] if len(c) >= 3]
                elif 'Jelölő szervezet' in h and 'Összesen' in h:
                    mix = [[g(c[0]), num(c[1]), num(c[2]), num(c[3]), num(c[4])] for c in t[1:] if len(c) >= 5]
            assert sum(x[4] for x in mix) == 33 and sum(x[2] for x in comp) == 9, (mix, comp)
            capital = {'mayors': sorted(([x[0], x[2]] for x in mix if x[2]), key=lambda x: -x[1]), 'top': next(x[0] for x in mix if x[1]), 'comp': comp}
            counties.append({'m': m, 's': 33, 'v': bpF[0], 'cast': bpF[1], 'valid': bpF[2], 'l': sorted(([x[0], 0, x[4], G.list[x[0]][2]] for x in mix), key=lambda x: -x[2])})
            continue
        total = num(re.search(r'megválasztható tagjainak száma:(.*?)</t[dr]>', re.sub(r'<t[dh][^>]*>', '', page), flags=re.S).group(1))
        seats, votes, A, B, V = {}, {}, 0, 0, 0
        for t in T:
            h = ' '.join(t[0]) if t and t[0] else ''
            if 'Megyei lista neve' in h:
                seats = {c[0]: num(c[1]) for c in t[1:] if len(c) >= 2}
            elif 'névjegyzékben' in h:
                A, B = num(t[-1][0]), num(t[-1][1])
            elif 'Érvényes szavazólapok' in h:
                V = num(t[-1][-1])
            elif 'Lista neve' in h and 'Kapott' in h:
                votes = {c[1]: num(c[2]) for c in t[1:] if len(c) >= 3}
        ls = sorted(([g(n), v, seats.get(n, 0), max(1, len(tokens14(n)))] for n, v in votes.items()), key=lambda x: -x[1])
        assert total and sum(x[2] for x in ls) == total and sum(votes.values()) == V, (m, total, seats, votes, V)
        counties.append({'m': m, 's': total, 'v': A, 'cast': B, 'valid': V, 'l': ls})
    win = max(bpC.values())
    bp = {'v': bpF[0], 'cast': bpF[1], 'valid': bpF[2], 'c': sorted(([n, g(o), v, 1 if v == win else 0] for (n, o), v in bpC.items() if v > 0), key=lambda x: -x[2])}
    assert G.list[bp['c'][0][1]][1] == G.list[capital['top']][1], (bp, capital)
    if odd:
        print('2014, eltérések:', odd[:20], file=sys.stderr)
    finish(2014, '2014-10-12', 'Nemzeti Választási Iroda: a 2014. október 12-i helyi önkormányzati választás eredménye', 'https://www.valasztas.hu/onkormanyzati-valasztasok', G, counties, capital, bp, rows, extra,
           [f'Polgármester nélkül maradt települések: {len(no_mayor)}.'] + ([f'Eltérés a jegyzőkönyv-oldalon: {len(odd)} település.'] if odd else []))


if 2019 in YEARS:
    build_2019()
if 2014 in YEARS:
    build_2014()
