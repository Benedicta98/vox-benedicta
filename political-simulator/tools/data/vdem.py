#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
V-Dem- és V-Party-kivonat a játékhoz: data/world/vdem.json, data/world/vparty.json és data/world/partysys.json.

Mit csinál:
  1. vdem.json – a V-Dem Country-Year Dataset (v16) tizenhárom mutatója országonként, 1990-től a legutolsó évig
     (sajtó, bíróságok, választások, parlament, fékek, civil társadalom, ellenzék, jogok, korrupció, a közigazgatás
     és a választási szerv függetlensége, Regimes of the World, választási és liberális demokrácia indexe).
     Az indexek egész számok 0–100 között (= kerekített 100·x), a `row` 0–3, a hiányzó érték null.
  2. vparty.json – a V-Party Dataset (v2, 2019-ig) pártpozíciói azokra a pártokra, amelyek a játékban szerepelnek:
     [gazdaság, társadalom, nemzet, demokrácia, kisebbségi jogok, radikalizmus, populizmus, antipluralizmus], 0–100.
     A magyar pártok (`hu`) kézzel, a játék pártazonosítóihoz rendelve; a többi ország pártjai (`rows`) a játék
     pártnevei szerint, óvatos névegyeztetéssel és kézi megfeleltetési táblával. Téves egyezés rosszabb, mint
     a hiányzó: ami kétes, az kimarad (lásd BLOCK), és soha nem kerül más párt a helyére.

  3. partysys.json – a pártrendszer dokumentált mozgékonysága országonként a V-Party választási soraiból: átlagos
     választási ingadozás (Pedersen-index) és a vezető kormánypárt váltásainak száma 1990–2019 között (lásd build_partysys).

Honnan jön a bemenet:
  a V-Dem Intézet `vdemdata` R-csomagjának két adatfájlja (https://github.com/vdeminstitute/vdemdata, data/ mappa):
  vdem.RData (`vdem` adattábla) és vparty.RData (`vparty` adattábla). A fájlokat nem tároljuk a tárolóban;
  le kell tölteni őket, és az elérési útjukat paraméterként megadni. Az olvasáshoz a `pyreadr` Python-csomag kell,
  a könyvtárának mappája az első paraméter (pl. `pip install --target <mappa> pyreadr`).
  A játék pártnevei: src/world/known.ts (KNOWN, reguláris kifejezéssel kiolvasva) és data/world/countries.json;
  a magyar pártazonosítók: src/institutions/modules/hungary.ts és data/hu/history/*.json.

Futtatás (a political-simulator mappából):
  python3 -I tools/data/vdem.py <pyreadr lib mappa> <vdem.RData> <vparty.RData> <kimeneti mappa> [-v]
  például: python3 -I tools/data/vdem.py /tmp/py/lib /tmp/dl/vdem.RData /tmp/dl/vparty.RData data/world
  A `-v` kapcsoló kiírja a teljes párosítási listát (ellenőrzéshez). A kimenet determinisztikus: azonos bemenetre
  bájtra azonos fájlok készülnek.
"""
import sys, os, re, json, math, unicodedata

RETRIEVED = '2026-12-29'
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
Y0 = 1990          # a V-Dem-sorok első éve
P0 = 1989          # a V-Party-sorok első éve
LAST_MIN = 2005    # csak az a párt marad, amelynek utolsó V-Party-éve legalább ennyi

# V-Dem országkód → a játék országkódja, ahol eltér. Ami se itt, se a játék listájában nincs, kimarad.
ID_MAP = {'XKX': 'KOS', 'PSE': 'PSX', 'SSD': 'SDS'}

VDEM_VARS = [('press', 'v2x_freexp_altinf'), ('courts', 'v2x_jucon'), ('elect', 'v2xel_frefair'), ('parl', 'v2xlg_legcon'), ('checks', 'v2x_liberal'),
             ('civil', 'v2xcs_ccsi'), ('opp', 'v2x_frassoc_thick'), ('rights', 'v2x_civlib'), ('corr', 'v2x_corr'), ('auton', None), ('row', 'v2x_regime'),
             ('poly', 'v2x_polyarchy'), ('lib', 'v2x_libdem')]
AUTON = ['v2clrspct', 'v2elembaut']

DIMS = ['econ', 'soc', 'nat', 'dem', 'law', 'rad', 'pop', 'anti']

# A magyar pártazonosítók → V-Party pártazonosító (v2paid, Party Facts). Csak ugyanaz a szervezet; amit a V-Party nem kódolt
# (Tisza, Mi Hazánk, MKKP, Momentum, Munkáspárt, MSZDP, Agrárszövetség, Köztársaság Párt, Centrum, Párbeszéd, MLP), az kimarad.
HU = {
    'FIDESZ': 1691,   # Fidesz – Hungarian Civic Alliance
    'MSZP': 1408,     # Hungarian Socialist Party
    'SZDSZ': 910,     # Alliance of Free Democrats
    'MDF': 1697,      # Hungarian Democratic Forum
    'FKGP': 1294,     # Independent Smallholders Party (1988)
    'KDNP': 1412,     # Christian Democratic People's Party
    'MIEP': 1597,     # Hungarian Justice and Life Party
    'JOBBIK': 42,     # Movement for a Better Hungary
    'LMP': 1650,      # Politics Can Be Different
    'DK': 469,        # Democratic Coalition
    'EGYUTT': 2458,   # Together -- Party for a New Era
}

# Kézi megfeleltetés: ország → { a játék pártneve: a V-Party angol neve (v2paenname) }. Csak ugyanaz a szervezet (esetleg átnevezve);
# nem utódpárt, nem 2019 után alakult párt, nem több párt közös listája. Amit az automatikus szabályok megtalálnak, az nincs itt.
ALIAS = {
    'AUT': {'The Greens': 'The Greens -- The Green Alternative'},
    'BEL': {'Vlaams Belang': 'Flemish Interest', 'Vooruit': 'Socialist Party Differently',                      # sp.a → Vooruit (2021)
            'Christian Democratic and Flemish': 'Flemish Christian Peoples Party',                               # CVP → CD&V (2001)
            'LES ENGAGÉS': 'Francophone Christian Social Party'},                                                # PSC → cdH (2002) → Les Engagés (2022)
    'BIH': {'Social Democratic Party of Bosnia and Herzegovina': 'Social Democratic Party of Bosnia and Hercegovina'},
    'BRA': {'Republicanos': 'Brazilian Republican Party'},                                                       # PRB → Republicanos (2019)
    'CAN': {'Conservative Party of Canada': 'Conservative Party of Canada (2003)'},
    'CHE': {'Socialist Party': 'Social Democratic Party of Switzerland', 'FDP/The Liberals': 'Radical Democratic Party'},
    'CHN': {'Kínai Kommunista Párt': 'Communist Party of China'},
    'COL': {'Union Party for the People “Partido de la U”': 'Social Party of National Unity'},
    'CZE': {'Mayors and Independents': 'Mayors and Independents -- Your Option'},
    'DNK': {'Socialistisk Folkeparti': 'Socialist Peoples Party', 'Venstre': 'Liberal Party', 'Dansk Folkeparti': 'Danish Peoples Party',
            'Conservative Party': "Conservative People's Party", 'Enhedslisten': 'Red-Green Alliance',
            'Radikale Venstre': 'Danish Social-Liberal Party / Radical Liberal Party'},
    'ECU': {'Pachakutik': 'Pachakutik Plurinational Unity Movement – New Country'},
    'EST': {"Conservative People's Party": "Estonian People's Party",                                            # EKRE: 2019-ben 19 mandátum
            'Social Democratic Party': 'Social Democratic Party -- Moderates', 'Pro Patria': 'Pro Patria Union'},
    'FIN': {'The Finns Party': 'Finnish Party / True Finns', 'The Greens': 'Green League'},
    'FJI': {'FijiFirst': 'Fiji First Party'},
    'FRA': {'National Rally': 'National Front',                                                                  # FN → RN (2018)
            'The Republicans': 'Union for a Popular Movement'},                                                  # UMP → LR (2015)
    'GBR': {'Conservative and Unionist Party': 'Conservatives'},
    'GEO': {'Georgian Dream': 'Georgian Dream – Democratic Georgia'},
    'GNB': {'Movement for Democratic Alternation': 'Madem G15'},
    'GUY': {"People's Progressive Party/Civic": "People's Progressive Party"},
    'HTI': {'Fanmi Lavalas': 'Lavalas Family', 'Ayiti an aksyon': 'Haiti in Action', 'Patriotic Unity Party': 'Inite'},
    'IND': {'Samajwadi Party': 'Socialist Party'},
    'IRL': {'Fianna Fáil': 'Fianna Fail – The Republican Party', 'Fine Gael': 'Fine Gael (Familiy of the Irish)', 'Sinn Féin': 'Sinn Fein (Provisional)'},
    'ISL': {'Liberal Reform Party': 'Reform Party'},                                                             # Viðreisn
    'ISR': {'Likud': 'Likud-National Liberal Movement', 'Yisrael Beytenu': 'Israel is Our Home'},
    'JPN': {'Nippon Ishin': 'Japan Restoration [Innovation] Party'},                                             # a V-Party egy egységként kódolja 2012–2017
    'KAZ': {'Amanat party': 'Nur Otan',                                                                          # Nur Otan → Amanat (2022)
            'Ak Zhol Democratic Party of Kazakhstan': 'Democratic Party of Kazakhstan Bright Path',
            "People's Party of Kazakhstan": 'Communist People’s Party of Kazakhstan'},                           # névváltás 2020
    'KGZ': {'Butun Kyrgyzstan': 'United Kyrgyzstan'},
    'LTU': {'Lithuanian Farmers and Greens Union': 'Lithuanian Peasant [Popular/Greens] Union'},
    'LVA': {'Nacionālā apvienība': 'National Alliance / For Fatherland and Freedom / LNNK'},
    'MRT': {'El Insaf': 'Union for the Republic',                                                                # UPR → El Insaf (2022)
            'Tawassoul': 'National Rally for Reform and Development'},
    'NAM': {'Popular Democratic Movement': 'Democratic Turnhalle Alliance'},                                     # DTA → PDM (2017)
    'NPL': {'Communist Party of Nepal-Maoist Centre': 'Communist Party of Nepal (Maoist)'},
    'PAK': {"Pakistan People's Party Parliamentarians": 'Pakistan Peoples Party'},
    'PAN': {'Panamenista Party': 'Panamenista Party / Authentic Panameñista Party'},
    'SVK': {'Smer – Social Democracy': 'Direction -- Social Democracy',
            'OĽaNO and Friends (today: Slovensko)': 'Ordinary People and Independents'},
    'SVN': {'Socialni demokrati': 'Social Democrats / United List of Social Democrats'},
    'SWE': {'Socialdemokraterna': 'Social Democrats', 'Moderaterna': 'Right Party / Moderate Party', 'Sverigedemokraterna': 'Sweden Democrats',
            'Vänsterpartiet': 'Left Party / Communist Party', 'Centerpartiet': "Farmers' League / Centre Party", 'Kristdemokraterna': 'Christian Democrats',
            'Miljöpartiet': 'Greens', 'Liberalerna': 'The Liberals/The People’s Party'},
    'SYC': {'United Seychelles': "Seychelles People's Progressive Front / People's Party / Seychelles People's United Party"},
    'UZB': {'Movement of Entrepreneurs and Businesspeople - Liberal Democratic Party': 'Uzbekistan Liberal Democratic Party',
            'Milliy Tiklanish Democratic Party': 'Uzbekistan National Revival Democratic Party', 'Social Democratic Party': 'Justice Social Democratic Party'},
    'VUT': {"Vanua'aku Pati": 'Our Land Party', 'Graon mo Jastis Pati (Land and Justice Party, GJP)': 'Land and Justice Party'},
}
# Határesetek: a játékbeli sor a párt vezette lista vagy szövetség, és a V-Party utolsó sora ugyanennek a listának az eredménye
# (a mandátumarány egyezik). Ha szigorúbb egyeztetés kell, ez a négy sor törölhető.
ALIAS_LIST = {
    'GRC': {'Panhellenic Socialist Movement - Movement for Change': 'Panhellenic Socialist Movement'},           # PASOK–KINAL
    'LVA': {'Jaunā Vienotība': 'Unity'},                                                                         # az Új Egység listája 2018-ban 8 mandátum
    'MDG': {'Isika Rehetra Miaraka Amin’i Andry Rajoelina': 'With President Andry Rajoelina'},                   # MAPAR / IRD
    'POL': {'Civic Coalition': 'Civic Platform'},                                                                # a KO listája 2019-ben 134 mandátum
}
for _c, _m in ALIAS_LIST.items():
    ALIAS.setdefault(_c, {}).update(_m)

# Az automatikus szabályok téves vagy kétes találatai: ország → a játék pártnevei, amelyekhez nem rendelünk V-Party-pártot.
BLOCK = {
    'NLD': ['Green Left - Labour Party'],   # a GroenLinks–PvdA közös listája, nem a PvdA
    'PRT': ["Social Democratic Party (PPD/PSD) - Democratic and Social Centre - People's Party"],   # az AD szövetség, nem a CDS–PP
}

GENERIC = re.compile(r'^(Other|Independent|Non-partisan|Nonpartisan|Egyéb|Pártonkívüli|Független|A szövetséges pártok|Az egységfront)', re.I)
JUNK = re.compile(r'\(\d+\)')   # a Factbook összevont sorai („A párt (58), B párt (19), …”): nem egy párt
STOP = {'party', 'the', 'of', 'and', 'for', 'a', 'an', 'in', 'de', 'la', 'le', 'du', 'des', 'el', 'del', 'y', 'e', 'di', 'da', 'do'}
SPELL = {'labor': 'labour', 'center': 'centre', 'peoples': 'people', 'workers': 'worker', 'democrats': 'democrat'}
# az országnév általános szavai: ezeket nem vesszük ki a pártnevekből
GEO_GENERIC = {'democratic', 'republic', 'united', 'states', 'kingdom', 'people', 'new', 'south', 'north', 'east', 'west', 'central', 'federated',
               'islands', 'saint', 'coast', 'ivory', 'african', 'arab', 'emirates', 'federation', 'islamic'}


def fold(s):
    return ''.join(c for c in unicodedata.normalize('NFKD', s) if not unicodedata.combining(c)).lower()


def abbr(name):
    """Zárójeles rövidítés a névben, pl. „… (PRM)”: legalább a betűk fele nagybetű („(Maoist)” nem rövidítés)."""
    for m in re.finditer(r'\(([A-Z][A-Za-z0-9/&.\-–]{1,9})\)', name):
        letters = [c for c in m.group(1) if c.isalpha()]
        if letters and 2 * sum(c.isupper() for c in letters) >= len(letters) and sum(c.isupper() for c in letters) >= 2:
            return m
    return None


def tokens(name, stems=()):
    """Jelentős szavak: ékezet, írásjel és zárójeles rövidítés nélkül, a „party”, „the”, „of” stb. és az országnév (meg a belőle képzett melléknév) nélkül."""
    m = abbr(name)
    if m:
        name = name[:m.start()] + ' ' + name[m.end():]
    s = fold(name).replace('&', ' and ')
    s = re.sub(r"['’`´]s\b", '', s)
    s = re.sub(r"['’`´]", '', s)
    out = []
    for w in re.split(r'[^a-z0-9]+', s):
        w = SPELL.get(w, w)
        if w and w not in STOP and not any(w.startswith(x) for x in stems):
            out.append(w)
    return out


def country_stems(*names):
    """Az országnév szótövei: germany → german, estonia → estoni, canada → canad; így a „German”, „Estonian”, „Canadian” is kiesik."""
    out = set()
    for n in names:
        for w in tokens(n):
            if w in GEO_GENERIC or len(w) < 4:
                continue
            x = w[:-1] if w.endswith('ia') else w.rstrip('aeiouy')
            out.add(x if len(x) >= 4 else w)
    return out


def variants(name):
    """A V-Party-név változatai: a teljes név, a „/” jellel elválasztott névváltozatok, és mindez a szögletes zárójeles (elhagyható) szavak nélkül."""
    out = [name] + [x for x in re.split(r'\s*/\s*', name) if x]
    return out + [re.sub(r'\[[^\]]*\]', ' ', x) for x in out if '[' in x]


def short_key(s):
    return re.sub(r'[^a-z0-9]+', '', fold(s or ''))


def r100(x):
    return None if x is None else int(math.floor(x * 100 + 0.5 + 1e-9))


def num(v):
    return None if v is None or (isinstance(v, float) and math.isnan(v)) else float(v)


def mean(xs):
    xs = [x for x in xs if x is not None]
    return sum(xs) / len(xs) if xs else None


def phi(x):
    return 0.5 * (1.0 + math.erf(x / math.sqrt(2.0)))


def dumps(o):
    return json.dumps(o, ensure_ascii=False, separators=(',', ':'))


# ---------- a játék adatai ----------

def read(path):
    with open(os.path.join(ROOT, path), encoding='utf-8') as f:
        return f.read()


def known_rows():
    """KNOWN a src/world/known.ts-ből: { országkód: [[név, rövid név, mandátum], …] }."""
    src = read('src/world/known.ts')
    m = re.search(r'export const KNOWN\b[^=]*=\s*\{\n(.*?)\n\};', src, re.S)
    if not m:
        raise SystemExit('known.ts: a KNOWN blokk nem található')
    out = {}
    row = re.compile(r"\[\s*'((?:[^'\\]|\\.)*)'\s*,\s*'((?:[^'\\]|\\.)*)'\s*,\s*(\d+)\s*(?:,\s*[\d.]+\s*)?\]")
    for line in m.group(1).split('\n'):
        h = re.match(r"\s*([A-Z]{3}):\s*\{", line)
        if not h:
            continue
        r = re.search(r'\brows:\s*\[(.*)\]\s*\}', line)
        if not r:
            raise SystemExit('known.ts: nincs rows a sorban: ' + h.group(1))
        un = lambda s: re.sub(r'\\(.)', r'\1', s)
        out[h.group(1)] = [[un(a), un(b), int(c)] for a, b, c in row.findall(r.group(1))]
        if not out[h.group(1)]:
            raise SystemExit('known.ts: üres rows: ' + h.group(1))
    return out


def game_parties(countries):
    """{ országkód: [(név, rövid név)] } – KNOWN, ennek híján a Factbook alsóházi listájának első tíz, mandátummal bíró sora."""
    known, out = known_rows(), {}
    for c in countries:
        cid = c['id']
        rows = known.get(cid)
        if rows is None:
            rows = [p for p in ((c.get('lower') or {}).get('parties') or []) if p[2] > 0][:10]
        seen, lst = set(), []
        for p in rows:
            name, ab = p[0], p[1] or ''
            if not name.strip() or GENERIC.match(name) or JUNK.search(name) or name in seen:
                continue
            seen.add(name)
            if not ab:
                a = abbr(name)
                ab = a.group(1) if a else ''
            lst.append((name, ab))
        if lst and cid != 'HUN':
            out[cid] = lst
    return out


def hu_ids():
    ids = set(re.findall(r"\{ id: '([A-Z0-9]+)', name:", read('src/institutions/modules/hungary.ts')))
    hist = os.path.join(ROOT, 'data', 'hu', 'history')
    for fn in sorted(os.listdir(hist)):
        if not re.match(r'^\d{4}\.json$', fn):
            continue
        j = json.loads(read(os.path.join('data', 'hu', 'history', fn)))
        for p in j.get('scenario', {}).get('parties', []):
            ids.add(p['id'])
        for l in j.get('election', {}).get('lists', []):
            if not l['key'].startswith('x:'):
                ids.update(l['key'].split('+'))
    return ids


# ---------- V-Dem ----------

def build_vdem(df, game_ids):
    cols = [v for _, v in VDEM_VARS if v] + AUTON
    df = df[df['year'] >= Y0][['country_text_id', 'country_name', 'year'] + cols]
    y1 = int(df['year'].max())
    n = y1 - Y0 + 1
    rows, dropped = {}, {}
    for rec in df.to_dict('records'):
        vid = rec['country_text_id']
        cid = ID_MAP.get(vid, vid)
        if cid not in game_ids:
            dropped[vid] = rec['country_name']
            continue
        r = rows.setdefault(cid, {k: [None] * n for k, _ in VDEM_VARS})
        i = int(rec['year']) - Y0
        for k, v in VDEM_VARS:
            if k == 'auton':
                r[k][i] = r100(mean([None if num(rec[a]) is None else phi(num(rec[a])) for a in AUTON]))
            elif k == 'row':
                x = num(rec[v])
                r[k][i] = None if x is None else int(round(x))
            else:
                r[k][i] = r100(num(rec[v]))
    rows = {c: r for c, r in rows.items() if any(x is not None for a in r.values() for x in a)}
    head = {
        'source': 'V-Dem Institute: V-Dem Country-Year Dataset v16 (vdemdata R-csomag)',
        'url': 'https://github.com/vdeminstitute/vdemdata', 'license': 'CC BY-SA 4.0', 'retrieved': RETRIEVED,
        'cite': 'Coppedge, Michael et al. (2026): V-Dem Country-Year Dataset v16. Varieties of Democracy (V-Dem) Project.',
        'vars': {k: (v or 'Φ(v2clrspct) és Φ(v2elembaut) átlaga') for k, v in VDEM_VARS},
        'y0': Y0, 'y1': y1,
    }
    text = dumps(head)[:-1] + ',"rows":{\n' + ',\n'.join(dumps(c) + ':' + dumps(rows[c]) for c in sorted(rows)) + '\n}}\n'
    return text, rows, dropped


# ---------- V-Party ----------

def vector(rec):
    g = lambda k: num(rec.get(k))
    inv = lambda k: None if g(k) is None else 1 - g(k) / 4
    div = lambda k, d: None if g(k) is None else g(k) / d
    v = [div('v2pariglef_osp', 6),
         mean([inv('v2palgbt_osp'), inv('v2pawomlab_osp'), inv('v2parelig_osp')]),
         mean([inv('v2paimmig_osp'), inv('v2paculsup_osp')]),
         div('v2paplur_osp', 4), div('v2paminor_osp', 4),
         mean([inv('v2paviol_osp'), inv('v2paopresp_osp')]),
         g('v2xpa_popul'), g('v2xpa_antiplural')]
    return [None if x is None else max(0, min(100, r100(x))) for x in v]


def vparty_index(df):
    """{ játékbeli országkód: { v2paid: { n, sh, t } } } – szövetségi („alliance:”) sorok nélkül."""
    out = {}
    df = df[df['year'] >= P0]
    for rec in df.sort_values(['country_text_id', 'v2paid', 'year']).to_dict('records'):
        name = str(rec['v2paenname'])
        if name.lower().startswith('alliance:'):
            continue
        cid = ID_MAP.get(rec['country_text_id'], rec['country_text_id'])
        sh = rec['v2pashname']
        p = out.setdefault(cid, {}).setdefault(int(rec['v2paid']), {'n': name, 'sh': '' if not isinstance(sh, str) else sh, 't': []})
        v = vector(rec)
        if v[0] is not None or v[7] is not None:
            p['t'].append([int(rec['year'])] + v)
    return out


def match_country(cid, games, parties, stems, log):
    """A játék pártnevei → v2paid. Szabályok: 1 = azonos normalizált név (a V-Party bármelyik névváltozatával), 2 = azonos rövid név
    (és közös jelentős szó, vagy az országban egyedi, legalább hárombetűs rövidítés; a rövid név lehet maga a játékbeli név is, pl. „SWAPO Party”),
    3 = a jelentős szavak Jaccard-hasonlósága ≥ 0,8; A = kézi megfeleltetés. Több jelölt közül a jobb szabály, azon belül a frissebb utolsó év nyer."""
    cand = {i: p for i, p in parties.items() if p['t'] and p['t'][-1][0] >= LAST_MIN}
    shorts = {}
    for p in parties.values():
        k = short_key(p['sh'])
        if k:
            shorts[k] = shorts.get(k, 0) + 1
    pvar = {i: [t for t in (tokens(v, stems) for v in variants(p['n'])) if t] for i, p in cand.items()}
    alias, block, res = ALIAS.get(cid, {}), set(BLOCK.get(cid, [])), {}
    for name, ab in games:
        if name in alias:
            ids = [i for i, p in cand.items() if p['n'] == alias[name]]
            if not ids:
                raise SystemExit('ALIAS: nincs ilyen (vagy %d előtt megszűnt) V-Party-párt: %s / %s → %s' % (LAST_MIN, cid, name, alias[name]))
            best = max(ids, key=lambda i: (cand[i]['t'][-1][0], len(cand[i]['t']), -i))
            res[name] = (best, 'A')
            continue
        gt = tokens(name, stems)
        keys = {short_key(ab)} | ({''.join(tokens(name))} if len(tokens(name)) <= 2 else set())
        keys.discard('')
        found = []
        for i, p in cand.items():
            pk, rule = short_key(p['sh']), None
            common = set(gt) & set(pvar[i][0]) if pvar[i] else set()
            if gt and any(gt == pt for pt in pvar[i]):
                rule = 1
            elif pk in keys and (common or (len(pk) >= 3 and shorts.get(pk) == 1)):
                rule = 2
            elif gt and any(len(set(gt) & set(pt)) / len(set(gt) | set(pt)) >= 0.8 for pt in pvar[i]):
                rule = 3
            if rule:
                found.append((rule, -p['t'][-1][0], -len(p['t']), i))
        found.sort()
        desc = ''.join(' | %d:%s (%s, %d)' % (f[0], cand[f[3]]['n'], cand[f[3]]['sh'], -f[1]) for f in found)
        if name in block:
            log.append('  BLOCK %s [%s]%s' % (name, ab, desc))
            continue
        if found:
            res[name] = (found[0][3], str(found[0][0]))
            if len(found) > 1:
                log.append('  TÖBB JELÖLT %s:%s' % (name, desc))
    # egy V-Party-párt csak egy játékbeli párthoz tartozhat: a jobb szabály nyer, döntetlennél egyik sem
    used = {}
    for name, (i, rule) in sorted(res.items()):
        used.setdefault(i, []).append((rule, name))
    for i, lst in sorted(used.items()):
        if len(lst) > 1:
            lst.sort()
            keep = lst[0][1] if lst[0][0] != lst[1][0] else None
            log.append('  ÜTKÖZÉS %s ← %s; marad: %s' % (cand[i]['n'], [n for _, n in lst], keep))
            for _, n in lst:
                if n != keep:
                    del res[n]
    return res


def build_vparty(df, countries, verbose):
    idx = vparty_index(df)
    games = game_parties(countries)
    cname = {c['id']: c['en'] for c in countries}
    vname = {ID_MAP.get(a, a): b for a, b in zip(df['country_text_id'], df['country_name'])}
    # magyar pártok
    ids, hu = hu_ids(), {}
    for pid in sorted(HU):
        p = idx['HUN'].get(HU[pid])
        if pid not in ids:
            raise SystemExit('HU: ismeretlen játékbeli pártazonosító: ' + pid)
        if not p or not p['t']:
            raise SystemExit('HU: nincs V-Party-adat: ' + pid)
        hu[pid] = {'n': p['n'], 't': p['t']}
    # a többi ország
    rows = {}
    for cid in sorted(games):
        parties = idx.get(cid)
        if not parties:
            continue
        stems = country_stems(cname[cid], vname.get(cid, ''))
        clog = []
        res = match_country(cid, games[cid], parties, stems, clog)
        if res:
            rows[cid] = {name: {'n': parties[i]['n'], 't': parties[i]['t']} for name, (i, _) in sorted(res.items())}
        if verbose:
            print('== %s %s: %d/%d' % (cid, cname[cid], len(res), len(games[cid])))
            for name, ab in games[cid]:
                if name in res:
                    i, rule = res[name]
                    print('  %s  %s [%s] → %s (%s) %d–%d' % (rule, name, ab, parties[i]['n'], parties[i]['sh'], parties[i]['t'][0][0], parties[i]['t'][-1][0]))
                else:
                    print('  –  %s [%s]' % (name, ab))
            for l in clog:
                print(l)
    for cid in ALIAS:
        for name in ALIAS[cid]:
            if name not in dict(games.get(cid, [])):
                print('FIGYELEM: az ALIAS neve nincs a játékban: %s / %s' % (cid, name), file=sys.stderr)
    head = {
        'source': 'V-Dem Institute: V-Party Dataset v2 (vdemdata R-csomag)',
        'url': 'https://github.com/vdeminstitute/vdemdata', 'license': 'CC BY-SA 4.0', 'retrieved': RETRIEVED,
        'cite': 'Lindberg, Staffan I. et al. (2022): Varieties of Party Identity and Organization (V-Party) Dataset V2. Varieties of Democracy (V-Dem) Project.',
        'dims': DIMS,
    }
    text = (dumps(head)[:-1] + ',"hu":{\n' + ',\n'.join(dumps(k) + ':' + dumps(hu[k]) for k in sorted(hu)) + '\n},"rows":{\n'
            + ',\n'.join(dumps(c) + ':' + dumps(rows[c]) for c in sorted(rows)) + '\n}}\n')
    return text, hu, rows, sorted(ids - set(HU))


def build_partysys(df, game_ids):
    """
    partysys.json – a pártrendszer dokumentált mozgékonysága országonként a V-Party választási soraiból (1990–2019):
    [átlagos választási ingadozás (Pedersen-index, százalékpont) vagy null, az ehhez használt választáspárok száma,
     hányszor változott a vezető kormánypárt két egymást követő választás között, hány ilyen választáspárt figyeltünk meg].
    Ingadozás: a pártok szavazatarány-változásainak fél összege két egymást követő választás között; csak ott számoljuk,
    ahol a kódolt pártok a szavazatok 60–110%-át lefedik mindkét évben (a szövetségi sorok kettős számolása ellen).
    Vezető kormánypárt: v2pagovsup = 0 (a kormány vezető ereje a választás után); csak ott, ahol évente pontosan egy ilyen párt van.
    A pártazonosító folytonossága a V-Party kódolását követi: névváltás és pártegyesülés új azonosítót adhat, ez az ingadozást
    felfelé torzíthatja – a játék ezért az értéket csak durva besorolásra használja.
    """
    num_ = lambda v: None if v is None or (isinstance(v, float) and math.isnan(v)) else float(v)
    by = {}
    for rec in df[df['year'] >= Y0][['country_text_id', 'year', 'v2paid', 'v2pavote', 'v2pagovsup']].itertuples(index=False):
        cid = ID_MAP.get(rec[0], rec[0])
        if cid in game_ids:
            by.setdefault(cid, {}).setdefault(int(rec[1]), {})[int(rec[2])] = (num_(rec[3]), num_(rec[4]))
    rows = {}
    for cid in sorted(by):
        ys = by[cid]; years = sorted(ys); vols = []; ch = 0; n = 0
        for a, b in zip(years, years[1:]):
            A, B = ys[a], ys[b]
            sa = sum(v[0] for v in A.values() if v[0] is not None); sb = sum(v[0] for v in B.values() if v[0] is not None)
            if 60 <= sa <= 110 and 60 <= sb <= 110:
                vols.append(0.5 * sum(abs((A.get(i, (None,))[0] or 0) / sa - (B.get(i, (None,))[0] or 0) / sb) for i in sorted(set(A) | set(B))) * 100)
            la = [i for i, v in A.items() if v[1] == 0]; lb = [i for i, v in B.items() if v[1] == 0]
            if len(la) == 1 and len(lb) == 1:
                n += 1; ch += la[0] != lb[0]
        if vols or n:
            rows[cid] = [round(sum(vols) / len(vols), 1) if vols else None, len(vols), ch, n]
    head = {
        'source': 'V-Dem Institute: V-Party Dataset v2 (vdemdata R-csomag); saját számítás a v2pavote és a v2pagovsup változóból',
        'url': 'https://github.com/vdeminstitute/vdemdata', 'license': 'CC BY-SA 4.0', 'retrieved': RETRIEVED,
        'cite': 'Lindberg, Staffan I. et al. (2022): Varieties of Party Identity and Organization (V-Party) Dataset V2. Varieties of Democracy (V-Dem) Project.',
        'note': 'Sorok: [átlagos választási ingadozás (Pedersen-index, százalékpont) vagy null, választáspárok száma, a vezető kormánypárt váltásainak száma, megfigyelt választáspárok száma]; %d–2019.' % Y0,
    }
    lines = ['{'] + ['  %s: %s,' % (json.dumps(k), json.dumps(v, ensure_ascii=False)) for k, v in head.items()] + ['  "rows": {']
    keys = sorted(rows)
    lines += ['    %s: %s%s' % (json.dumps(k), json.dumps(rows[k], separators=(',', ':')), ',' if i + 1 < len(keys) else '') for i, k in enumerate(keys)]
    lines += ['  }', '}', '']
    return '\n'.join(lines), rows


def main():
    if len(sys.argv) < 5:
        raise SystemExit(__doc__)
    lib, vdem_path, vparty_path, out_dir = sys.argv[1:5]
    verbose = '-v' in sys.argv[5:]
    sys.path.insert(0, lib)
    import pyreadr
    countries = json.loads(read('data/world/countries.json'))['rows']
    game_ids = {c['id'] for c in countries}

    vp = pyreadr.read_r(vparty_path)['vparty']
    text, hu, rows, hu_missing = build_vparty(vp, countries, verbose)
    with open(os.path.join(out_dir, 'vparty.json'), 'w', encoding='utf-8', newline='\n') as f:
        f.write(text)
    print('vparty.json: %d bájt; hu: %d párt (nincs V-Party-adat: %s); rows: %d ország, %d párt' % (
        len(text.encode('utf-8')), len(hu), ', '.join(hu_missing), len(rows), sum(len(r) for r in rows.values())))

    text, prow = build_partysys(vp, game_ids)
    with open(os.path.join(out_dir, 'partysys.json'), 'w', encoding='utf-8', newline='\n') as f:
        f.write(text)
    print('partysys.json: %d bájt; %d ország; ingadozás %d országban, kormánypárt-váltási adat %d országban' % (
        len(text.encode('utf-8')), len(prow), sum(1 for r in prow.values() if r[0] is not None), sum(1 for r in prow.values() if r[3] > 0)))

    vd = pyreadr.read_r(vdem_path)['vdem']
    text, vrows, dropped = build_vdem(vd, game_ids)
    with open(os.path.join(out_dir, 'vdem.json'), 'w', encoding='utf-8', newline='\n') as f:
        f.write(text)
    nodata = sorted(c['id'] for c in countries if c.get('sov') and c['id'] not in vrows)
    print('vdem.json: %d bájt; %d ország; kimaradt V-Dem-egységek: %s; szuverén ország V-Dem-adat nélkül (%d): %s' % (
        len(text.encode('utf-8')), len(vrows), ', '.join('%s (%s)' % (k, dropped[k]) for k in sorted(dropped)), len(nodata), ', '.join(nodata)))


if __name__ == '__main__':
    main()
