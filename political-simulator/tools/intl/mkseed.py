# A játék kiinduló nemzetközi adatfájlja az ellenőrzött kutatási eredményből. Futtatás: python3 -I mkseed.py <seed-verified.json> <ki: seed.json>
import json, sys
V = json.load(open(sys.argv[1], encoding='utf-8'))
def srcs(x, n=3):
    out = []
    def walk(v):
        if isinstance(v, dict):
            for k, q in v.items():
                if k.endswith('src') and isinstance(q, list): out.extend(q)
                else: walk(q)
        elif isinstance(v, list):
            for q in v: walk(q)
    walk(x); seen = []
    for u in out:
        if u not in seen: seen.append(u)
    return seen[:n]
def unsure(x): return x.get('status') != 'confirmed' or bool(x.get('unconfirmed_fields'))

# --- soros elnökségek ---
pres = []
for e in V['eu_presidency']['earlier']['list'] + V['eu_presidency']['schedule']:
    y, h = e['period'].split('-H'); pres.append([f"{y}-{'01' if h == '1' else '07'}", e['country']])
pres.sort()

# --- együttműködési formátumok ---
FM = {'Visegrad Group (V4)': ('V4', 'Visegrádi Négyek', True), 'Benelux Union': ('BENELUX', 'Benelux Unió', True), 'Nordic Council': ('NORDIC', 'Északi Tanács', True), 'Baltic Assembly': ('BALTIC', 'Balti Közgyűlés', True),
      'Weimar Triangle': ('WEIMAR', 'Weimari Háromszög', True), 'Bucharest Nine (B9)': ('B9', 'Bukaresti Kilencek', True), 'Three Seas Initiative (3SI)': ('3SI', 'Három Tenger Kezdeményezés', False),
      'Quad (Quadrilateral Security Dialogue)': ('QUAD', 'Quad (négyoldalú biztonsági párbeszéd)', False), 'AUKUS': ('AUKUS', 'AUKUS', False), 'G7': ('G7', 'G7', False), 'EU MED9 (EuroMed 9)': ('MED9', 'MED9 (dél-európai uniós tagállamok)', True)}
formats = []; p5 = None
for f in V['formats']:
    if f['name'].startswith('UN Security Council'): p5 = sorted(f['members']); continue
    i, hu, council = FM[f['name']]
    since = int(str(f.get('founded_date') or f.get('founded'))[:4])
    x = {'id': i, 'hu': hu, 'since': since, 'm': sorted(f['members']), 'src': srcs(f, 2)}
    if council: x['council'] = True
    if unsure(f): x['u'] = True
    formats.append(x)

# --- csúcstalálkozók: házigazdák és ismert időpontok ---
S = V['summits']; hosts = {'G7': {}, 'G20': {}, 'NATO': {}, 'COP': {}, 'BRICS': {}}; dates = {'G7': {}, 'G20': {}, 'NATO': {}, 'COP': {}, 'BRICS': {}, 'UNGA': {}}; skip = {'NATO': []}; unsureDates = []
for h in S['a_g7']['hosts']:
    hosts['G7'][str(h['year'])] = h['presidency']
    if h.get('from'): dates['G7'][str(h['year'])] = h['from']
for h in S['b_g20']:
    hosts['G20'][str(h['year'])] = h['presidency']
    if h.get('from'): dates['G20'][str(h['year'])] = h['from']
    if h.get('unconfirmed_fields'): unsureDates.append(f"G20 {h['year']}")
for h in S['c_nato']['summits']:
    if h.get('country'): hosts['NATO'][str(h['year'])] = h['country']
    if h.get('from'): dates['NATO'][str(h['year'])] = h['from']
    if not h.get('country') and h.get('status') == 'corrected': skip['NATO'].append(h['year'])
for h in S['d_cop']:
    y = h['from'][:4]; hosts['COP'][y] = h['country']; dates['COP'][y] = h['from']
    if h.get('unconfirmed_fields'): unsureDates.append(f"COP {y}")
for h in S['e_brics']['summits']:
    hosts['BRICS'][str(h['year'])] = h['host']; dates['BRICS'][str(h['year'])] = h['from']
dates['UNGA']['2026'] = S['f_unga_general_debate']['example_2026']['from']
brics = [{'id': m['country'], 'since': m['since'], **({'u': True} if m['status'] != 'confirmed' else {})} for m in S['e_brics']['members']]

# --- szankciók ---
R = V['eu_russia_sanctions']; ssrc = srcs(R['a_first_sectoral_sanctions'], 1) + srcs(R['a_expansion_2022'], 2) + srcs(R['b_renewal_rhythm_economic'], 2)
sanc = [
  {'by': 'EU', 'on': 'RUS', 'lvl': 2, 'since': R['a_first_sectoral_sanctions']['adopted'], 'until': R['a_expansion_2022']['second_package'], 'why': 'war', 'ref': 'UKR', 'hold': True, 'renew': ['01-31', '07-31'], 'src': srcs(R['a_first_sectoral_sanctions'], 2),
   'note': 'Az első ágazati szankciók elfogadásának napja (2014. augusztus 1-jétől alkalmazandók). Hathavonta, egyhangúsággal hosszabbították meg.'},
  {'by': 'EU', 'on': 'RUS', 'lvl': 3, 'since': R['a_expansion_2022']['second_package'], 'why': 'war', 'ref': 'UKR', 'needs': 'war', 'renew': ['01-31', '07-31'],
   'fixed': [['2026-06-25', '2027-07-31', 365], ['2026-12-17', '2029-12-31', 1095]], 'src': srcs(R['a_expansion_2022'], 2) + srcs(R['b_renewal_rhythm_economic'], 2), 'u': True,
   'note': 'A 2022. február 25-i második csomagtól. 2026 közepéig hathavonta hosszabbították meg; 2026. június 25-én 12 hónapra, 2026. december 17-én 36 hónapra (2029 decemberének végéig). A lejárat pontos napja és az évenkénti felülvizsgálat szavazási rendje nem volt megerősíthető, ezért a modell a lejáratkor szavaztat.'},
]
LV = {'USA': 3, 'GBR': 3, 'CAN': 3, 'JPN': 2, 'AUS': 3, 'CHE': 3, 'NOR': 3, 'NZL': 2, 'KOR': 1}
for s in R['d_non_eu_sanctioning_states']:
    sanc.append({'by': s['country'], 'on': 'RUS', 'lvl': LV[s['country']], 'since': '2022-02-25', 'why': 'war', 'ref': 'UKR', 'needs': 'war', 'src': s['src'][:2], 'sinceApprox': True,
                 'note': 'A szint a modell besorolása; a kezdőnap a 2022. február végi első intézkedések közelítő napja.'})

# --- kereskedelmi megállapodások ---
HU = {'EU-Japan Economic Partnership Agreement': 'EU–Japán gazdasági partnerségi megállapodás', 'EU-Canada Comprehensive Economic and Trade Agreement (CETA)': 'EU–Kanada átfogó gazdasági és kereskedelmi megállapodás (CETA)',
      'EU-South Korea Free Trade Agreement': 'EU–Dél-Korea szabadkereskedelmi megállapodás', 'EU-UK Trade and Cooperation Agreement': 'EU–Egyesült Királyság kereskedelmi és együttműködési megállapodás',
      'EU-Singapore Free Trade Agreement': 'EU–Szingapúr szabadkereskedelmi megállapodás', 'EU-Vietnam Free Trade Agreement': 'EU–Vietnám szabadkereskedelmi megállapodás', 'EU-New Zealand Free Trade Agreement': 'EU–Új-Zéland szabadkereskedelmi megállapodás',
      'EU-Mexico Global Agreement (Economic Partnership, Political Coordination and Cooperation Agreement)': 'EU–Mexikó globális megállapodás', 'EU-Chile Association Agreement (2002)': 'EU–Chile társulási megállapodás',
      'EU-Chile Interim Trade Agreement (ITA) / Advanced Framework Agreement (AFA)': 'EU–Chile ideiglenes kereskedelmi megállapodás', 'EU-Mercosur Partnership Agreement (EMPA) and Interim Trade Agreement (ITA)': 'EU–Mercosur ideiglenes kereskedelmi megállapodás',
      'EU-Turkey Customs Union': 'EU–Törökország vámunió', 'Agreement on the European Economic Area (EEA)': 'Európai Gazdasági Térség (EGT)', 'EU-Switzerland Free Trade Agreement (1972)': 'EU–Svájc szabadkereskedelmi megállapodás',
      'EU-India Free Trade Agreement': 'EU–India szabadkereskedelmi megállapodás', 'EU-Indonesia Comprehensive Economic Partnership Agreement (CEPA) and Investment Protection Agreement': 'EU–Indonézia átfogó gazdasági partnerségi megállapodás',
      'EU-Australia Free Trade Agreement': 'EU–Ausztrália szabadkereskedelmi megállapodás', 'United States-Mexico-Canada Agreement (USMCA / CUSMA / T-MEC)': 'Egyesült Államok–Mexikó–Kanada megállapodás (USMCA)',
      'Comprehensive and Progressive Agreement for Trans-Pacific Partnership (CPTPP)': 'Átfogó és előremutató csendes-óceáni partnerség (CPTPP)', 'Regional Comprehensive Economic Partnership (RCEP)': 'Regionális átfogó gazdasági partnerség (RCEP)',
      'United States-Korea Free Trade Agreement (KORUS)': 'Egyesült Államok–Dél-Korea szabadkereskedelmi megállapodás (KORUS)', 'Australia-United States Free Trade Agreement (AUSFTA)': 'Ausztrália–Egyesült Államok szabadkereskedelmi megállapodás',
      'China-Australia Free Trade Agreement (ChAFTA)': 'Kína–Ausztrália szabadkereskedelmi megállapodás', 'Japan-Australia Economic Partnership Agreement (JAEPA)': 'Japán–Ausztrália gazdasági partnerségi megállapodás',
      'UK-Japan Comprehensive Economic Partnership Agreement (CEPA)': 'Egyesült Királyság–Japán átfogó gazdasági partnerségi megállapodás', 'UK-Australia Free Trade Agreement': 'Egyesült Királyság–Ausztrália szabadkereskedelmi megállapodás',
      'UK-New Zealand Free Trade Agreement': 'Egyesült Királyság–Új-Zéland szabadkereskedelmi megállapodás', 'UK-India Comprehensive Economic and Trade Agreement (CETA)': 'Egyesült Királyság–India átfogó gazdasági és kereskedelmi megállapodás',
      'Canada-Korea Free Trade Agreement (CKFTA)': 'Kanada–Dél-Korea szabadkereskedelmi megállapodás'}
pacts = []
for t in V['trade_agreements']:
    n = t['name']
    if n not in HU: continue  # az afrikai kontinentális szabadkereskedelmi térség (nincs részes lista) és az EU–Mexikó korszerűsített megállapodás (hatálya nem megerősített) kimarad
    P = t['parties']; x = {'name': HU[n], 'src': t['src'][:2]}
    if unsure(t): x['u'] = True
    force = t.get('provisional_application') or t.get('entry_into_force')
    if 'members' in t: x['multi'] = sorted(P); x['force'] = t['entry_into_force']; x['joined'] = {m['country']: m['in_force'] for m in t['members'] if m.get('in_force') and m['in_force'] != t['entry_into_force']}
    elif len(P) == 3 and 'EU' not in P: x['multi'] = sorted(P); x['force'] = force
    elif P[0] == 'EU' and len(P) > 2: x['a'] = 'EU'; x['bs'] = P[1:]; x['force'] = force
    else: x['a'], x['b'] = P[0], P[1]
    if n.startswith('Agreement on the European Economic Area'): x['joined'] = {'LIE': '1995-05-01'}
    if n == 'EU-Chile Association Agreement (2002)': x['until'] = '2025-02-01'
    if 'force' not in x:
        if force: x['force'] = force
        elif t.get('signed'):
            sg = t['signed']; x['signed'] = sg if len(sg) == 10 else sg + '-21'; x['st'] = 'signed'
            x['note'] = 'Aláírva, de a kezdőnapon nem hatályos; a hatálybalépés időpontja a játékban a szimuláció eredménye.'
        elif t.get('negotiations_concluded'):
            x['signed'] = t['negotiations_concluded']; x['st'] = 'talks'; x['prog'] = 1
            x['note'] = 'A tárgyalások lezárultak, az aláírás és a tanácsi döntés a kezdőnapon még hátravan; a folytatás a játékban a szimuláció eredménye.'
    if t.get('provisional_application') and not t.get('entry_into_force'): x['note'] = 'Ideiglenesen alkalmazott megállapodás: a megadott nap az ideiglenes alkalmazás kezdete.'
    pacts.append(x)

# --- tagjelöltek: a tárgyalások előrehaladása a megnyitott és a lezárt fejezetek arányából (a modell mérőszáma) ---
PR = {'MNE': (33, 27, 33), 'ALB': (33, 7, 33), 'SRB': (22, 2, 35), 'UKR': (33, 0, 33), 'MDA': (33, 0, 33), 'MKD': (0, 0, 33), 'TUR': (16, 1, 35)}
cands = []
for c in V['eu_enlargement']['countries']:
    i = 'KOS' if c['country'] == 'XKX' else c['country']
    x = {'id': i, 'applied': c['applied'], 'src': c['src'][:2]}
    if isinstance(c.get('candidate_status'), str) and c['candidate_status'][:2] in ('19', '20'): x['candidate'] = c['candidate_status']
    if c.get('negotiations_opened'): x['talks'] = c['negotiations_opened']
    if i in PR: o, cl, n = PR[i]; x['prog'] = round(0.15 * o / n + 0.85 * cl / n, 3); x['asOf'] = '2026-12-28'
    if i in ('TUR', 'GEO', 'MKD'): x['frozen'] = True
    if unsure(c) or i in ('TUR', 'KOS'): x['u'] = True
    x['note'] = c['status_2026_12'][:400]
    cands.append(x)

E = V['energy_exporters']
out = {
  'version': '2026-12-28',
  'note': 'Dokumentált kiinduló tények a nemzetközi kapcsolatok szimulációjához. Az adatok keresési találatok kivonatain alapulnak (az elsődleges oldalak a gyűjtéskor nem voltak megnyithatók); az u: true jelű tételek egy része nem volt megerősíthető. A szankciós szintek és a csatlakozási előrehaladás (prog) a modell saját mérőszámai, nem hivatalos adatok. Ami a játék kezdőnapja után történik, az szimuláció.',
  'rules': {'qmv': {'states': 0.55, 'pop': 0.65, 'block': 4, 'src': V['eu_rules']['a_qualified_majority']['src'][:3]}},
  'energy': {'ids': sorted(E['combined_major_net_exporters_iso3']), 'unsure': sorted(E['combined_additional_unverified_iso3']), 'src': E['src'][:4], 'note': 'A legnagyobb nettó kőolaj- és földgázexportőrök; a sorrend közelítő, a lista a 2019–2025-ös adatokon alapul.'},
  'formats': formats, 'p5': p5, 'g7order': S['a_g7']['rotation_order'],
  'presidency': {'list': pres, 'src': V['eu_presidency']['legal_basis']['src'][:2], 'note': 'A 2016/1316 tanácsi határozat 2030 végéig rögzíti a sorrendet; utána a modell a legutóbbi teljes kört ismétli (feltevés).'},
  'hosts': hosts, 'dates': dates, 'skip': skip, 'unsureDates': unsureDates, 'bricsOrder': ['BRA', 'RUS', 'IND', 'CHN', 'ZAF'], 'brics': brics, 'natoNext': 'ALB',
  'summitSrc': {k: srcs(S[q], 2) for k, q in [('G7', 'a_g7'), ('G20', 'b_g20'), ('NATO', 'c_nato'), ('COP', 'd_cop'), ('BRICS', 'e_brics'), ('UNGA', 'f_unga_general_debate')]},
  'sanctions': sanc, 'pacts': pacts, 'candidates': cands,
  'rivals': {'u': True, 'note': 'Tartós, közismert szembenállások (megszakított vagy fel sem vett diplomáciai kapcsolat, fegyverszünet békeszerződés nélkül, kereskedelmi háború). Ebben a gyűjtésben nem ellenőrzött általános ismeret, a 2026 közepén ismert állapot szerint; a játék csak a kiinduló viszonyt állítja be belőle, a folytatás a szimuláció eredménye.',
             'list': [['USA', 'CHN', '2018-07-06', 28, 'kereskedelmi háború és technológiai korlátozások'], ['USA', 'IRN', '1980-04-07', 34, 'megszakított diplomáciai kapcsolat'], ['USA', 'PRK', '1950-06-25', 34, 'nincs diplomáciai kapcsolat'],
                      ['ISR', 'IRN', '1979-02-18', 36, 'megszakított diplomáciai kapcsolat'], ['IND', 'PAK', '1947-10-22', 30, 'a kasmíri konfliktus'], ['KOR', 'PRK', '1950-06-25', 34, 'fegyverszünet békeszerződés nélkül'],
                      ['SRB', 'KOS', '2008-02-17', 30, 'Szerbia nem ismeri el Koszovó függetlenségét'], ['CHN', 'TWN', '1949-12-07', 26, 'nincs hivatalos kapcsolat'], ['USA', 'CUB', '1962-02-07', 24, 'kereskedelmi embargó'], ['MAR', 'DZA', '2021-08-24', 26, 'megszakított diplomáciai kapcsolat']]},
  'norec': {'KOS': {'ids': ['CYP', 'ESP', 'GRC', 'ROU', 'SVK'], 'u': True, 'note': 'Az öt uniós tagállam, amely nem ismeri el Koszovó függetlenségét (a 2026 közepén ismert állapot; ebben a gyűjtésben nem ellenőrzött általános ismeret). Amíg ez fennáll, a csatlakozási folyamat lépéseihez nincs meg az egyhangúság.'}},
  'shy': {'ids': ['CHE', 'ISL', 'NOR'], 'u': True, 'note': 'Gazdag európai országok, amelyek korábban elutasították vagy visszavonták a csatlakozást; a modell feltevése, hogy csak erősen integrációpárti kormány adja be újra a kérelmet. Ebben a gyűjtésben nem ellenőrzött általános ismeret.'},
  'mff': {'periods': [[1988, 1992], [1993, 1999], [2000, 2006], [2007, 2013], [2014, 2020], [2021, 2027], [2028, 2034]], 'agreed': 2021, 'src': V['eu_enlargement']['mff']['src'][:2], 'note': V['eu_enlargement']['mff']['next_status_2026_12']},
}
json.dump(out, open(sys.argv[2], 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(pres), 'elnökség;', len(formats), 'formátum;', len(sanc), 'szankció;', len(pacts), 'megállapodás;', len(cands), 'tagjelölt')
