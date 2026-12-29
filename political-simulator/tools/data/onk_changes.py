#!/usr/bin/env python3
"""
A polgármesteri tisztség változásai két általános önkormányzati választás között: data/hu/local-changes.json.

Miért kell: a játék települési állapota az általános választás hivatalos eredményéből indul. A kezdőnapig eltelt években
azonban polgármesterek haltak meg, mondtak le, és időközi választásokat tartottak. Ezek nélkül a játék olyan személyt
mutatna hivatalban lévő polgármesterként, aki a kezdőnapon már nem volt az.

Források:
  1. Nemzeti Választási Iroda, időközi önkormányzati választások (vtr.valasztas.hu/ionk): a 2025. december 7. óta tartott
     időközi polgármester-választások hivatalos eredménye és a kitűzött választások oka. Korábbi időközi választásról az
     NVI jelenlegi oldala nem ad gépi adatot.
  2. Wikidata (CC0): a települések „vezetője" (P6) állításai kezdő- és záródátummal, valamint a személyek halálozási
     dátuma. Ebből csak az kerül be, ami egy megbízatási időszak belsejébe esik, és nem mond ellent a hivatalos
     eredménynek. A jelölő szervezet innen nem ismert.

A fájl két dolgot tartalmaz:
  changes – ismert változás (megüresedés, halál, a megbízatás vége, utód, időközi választás eredménye);
  ok      – megerősítés: a Wikidata szerint az általános választás győztese a teljes ciklusban (2024-nél: a lekérdezés
            napjáig) hivatalban volt.
A fájl nem teljes: ami ebben nincs benne, arról nincs adat – nem azt jelenti, hogy nem történt változás.

Futtatás: GPS_CACHE=<mappa> python3 tools/data/onk_changes.py
A gyorsítótár: <mappa>/onk-changes/ (ionk-*.json, wd-heads.json).
"""
import datetime as dt
import json
import os
import re
import sys
import urllib.parse
import urllib.request

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
CACHE = os.path.join(os.environ.get('GPS_CACHE', os.path.join(ROOT, '.cache')), 'onk-changes')
UA = 'GPS-data-builder/2.0 (open-source political simulation; data tool)'
IONK = 'https://vtr.valasztas.hu/ionk/data'
SPARQL = """SELECT ?c ?cLabel ?h ?hLabel ?start ?end ?death WHERE {
  ?c wdt:P17 wd:Q28 ; p:P6 ?st . ?st ps:P6 ?h .
  OPTIONAL { ?st pq:P580 ?start } OPTIONAL { ?st pq:P582 ?end } OPTIONAL { ?h wdt:P570 ?death }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "hu,en". }
}"""
# (a választás éve, a megbízatás kezdete, a következő általános választás napja); a 2024-ben megválasztottak megbízatása 2024. október 1-jén kezdődött
TERMS = [(2014, '2014-10-12', '2019-10-13'), (2019, '2019-10-13', '2024-06-09'), (2024, '2024-10-01', None)]
ROMAN = {r: i + 1 for i, r in enumerate('I II III IV V VI VII VIII IX X XI XII XIII XIV XV XVI XVII XVIII XIX XX XXI XXII XXIII'.split())}
# az országos pártok hivatalos rövid neve → a játék tömbje (ugyanaz a szabály, mint az eredményfájlok építésénél)
PARTY = {'FIDESZ': 'FIDESZ', 'KDNP': 'FIDESZ', 'TISZA': 'TISZA', 'MI HAZÁNK': 'MH', 'DK': 'DK', 'MSZP': 'MSZP', 'MOMENTUM': 'MOM', 'JOBBIK': 'JOBBIK', 'LMP': 'LMP',
         'PÁRBESZÉD': 'PM', 'MKKP': 'MKKP', 'MEMO': 'MEMO', 'MINDENKI MAGYARORSZÁGA': 'MMN', '2RK': '2RK'}
SMALL = {'de', 'von', 'van', 'és'}


def get(name, url):
    p = os.path.join(CACHE, name)
    if not (os.path.exists(p) and os.path.getsize(p) > 20):
        os.makedirs(CACHE, exist_ok=True)
        with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': 'application/json'}), timeout=120) as r:
            b = r.read()
        with open(p, 'wb') as f:
            f.write(b)
    return json.load(open(p, encoding='utf-8'))


def norm(n):
    n = re.sub(r'\s+', ' ', n).strip()
    m = re.match(r'Budapest ([IVX]+)\.? ?ker', n)
    if m:
        return f'budapest {ROMAN[m.group(1)]:02d}'
    m = re.match(r'Budapest (\d+)\.? ?ker', n)
    if m:
        return f'budapest {int(m.group(1)):02d}'
    return n.lower()


def person(name, dr=False):
    def tok(w):
        return '-'.join(p.lower() if p.lower() in SMALL else p[:1].upper() + p[1:].lower() for p in w.split('-'))
    name = re.sub(r'\s*\(\d{4}\)\s*$', '', name)  # az azonos nevű jelöltek megkülönböztetésére szolgáló születési év nem része a névnek
    return ('Dr. ' if dr else '') + ' '.join(tok(w) for w in name.split())


def key(n):
    return re.sub(r'[^a-záéíóöőúüű]+', ' ', re.sub(r'\bdr\.?\s*', '', n.lower())).strip()


def same(a, b):
    """Azonos személy-e a két névalak (doktori cím és további utónév nélkül). Ugyanaz a szabály, mint a játékban (samePerson)."""
    x, y = key(a).split(), key(b).split()
    n = min(len(x), len(y))
    return n >= 2 and x[:n] == y[:n]


def bloc(label):
    if label.strip().lower().startswith('független'):
        return 'FUGG'
    hit = []
    for t in label.split('-'):
        b = PARTY.get(t.strip().upper())
        if b and b not in hit:
            hit.append(b)
    if not hit:
        return 'CIV'
    return 'FIDESZ' if 'FIDESZ' in hit else 'ELL' if len(hit) > 1 else hit[0]


def day(s):
    return dt.date.fromisoformat(s[:10])


def main():
    base = json.load(open(os.path.join(ROOT, 'data', 'hu', 'local-2024.json'), encoding='utf-8'))['rows']
    by_code = {(r['m'], r['t']): i for i, r in enumerate(base)}
    by_name = {norm(r['n']): i for i, r in enumerate(base)}
    full_docs = {y: json.load(open(os.path.join(ROOT, 'data', 'hu', f'local-{y}.json'), encoding='utf-8')) for y, _, _ in TERMS}
    docs = {y: d['rows'] for y, d in full_docs.items()}
    today = dt.date.today()
    out, notes, ok = [], [], {str(y): {'cap': False, 'rows': []} for y, _, _ in TERMS}

    # ---- 1. NVI: időközi polgármester-választások ----
    lst = get('ionk-list.json', f'{IONK}/ValleirtLista.json')['list']
    nvi = 0
    for vl in sorted({x['vl_id'] for x in lst if x['valaltip'] == '1'}):
        items = [x for x in lst if x['vl_id'] == vl and x['valaltip'] == '1']
        d = day(items[0]['valdat'])
        res = {}
        if d <= today:
            try:
                for x in get(f'ionk-{vl}.json', f'{IONK}/{vl}/OsszEredm.json')['list']:
                    if x['valaltip'] == '1':
                        res[(x['maz'], x['taz'])] = x
            except Exception as e:  # az eredmény még nincs közzétéve
                notes.append(f'{d}: az eredmény nem érhető el ({type(e).__name__})')
        for it in items:
            i = by_code.get((it['maz'], it['taz']))
            if i is None:
                notes.append(f"ismeretlen település: {it['tel_nev']}")
                continue
            why = it['valasztas_oka']
            # lemondás, haláleset, méltatlanság: a tisztség a választás előtt megüresedett (a törvény szerint legfeljebb 120 nappal korábban);
            # feloszlásnál a polgármester az időközi választásig hivatalban marad
            if why != 'Feloszlás':
                out.append({'y': 2024, 'm': it['maz'], 't': it['taz'], 'from': str(d - dt.timedelta(days=120)), 'sure': str(d), 'kind': 'vacant', 'why': why, 'src': 'nvi'})
            x = res.get((it['maz'], it['taz']))
            if not x or x.get('feldar') != 100.0:
                continue
            c = [j for j in x.get('egyeni_jeloltek') or [] if j.get('szavazat') is not None]
            win = [j for j in c if j.get('mandatum') == 1]
            if len(win) != 1:
                continue
            w, valid = win[0], sum(j['szavazat'] for j in c)
            label = w.get('jlcs_nev') or 'Független'
            out.append({'y': 2024, 'm': it['maz'], 't': it['taz'], 'from': str(d), 'sure': str(d), 'kind': 'by', 'n': person(w['neve'], bool(w.get('dr_jelzo'))), 'g': [label, bloc(label)],
                        'share': round(1000 * w['szavazat'] / max(1, valid)), 'votes': w['szavazat'], 'valid': valid, 'why': why, 'src': 'nvi'})
            nvi += 1

    # ---- 2. Wikidata: a települések vezetői ----
    try:
        wd = get('wd-heads.json', 'https://query.wikidata.org/sparql?format=json&query=' + urllib.parse.quote(SPARQL))
    except Exception as e:
        sys.exit(f'A Wikidata lekérdezése nem sikerült ({e}); a gyorsítótárban nincs korábbi válasz.')
    heads = {}
    for b in wd['results']['bindings']:
        v = {k: x['value'] for k, x in b.items()}
        i = -1 if v.get('cLabel') == 'Budapest' else by_name.get(norm(v.get('cLabel', '')))  # -1: a főváros (főpolgármester)
        if i is None or not v.get('hLabel') or re.fullmatch(r'Q\d+', v['hLabel']):
            continue
        heads.setdefault(i, []).append({'n': v['hLabel'], 'q': v['h'].rsplit('/', 1)[-1], 'start': v.get('start', '')[:10], 'end': v.get('end', '')[:10], 'death': v.get('death', '')[:10]})
    # a pontosság nem része a válasznak: a január 1-jei dátum évre szóló adatnak számít
    yearly = lambda s: s.endswith('-01-01')
    wdn = 0
    for y, d0s, d1s in TERMS:
        d0, d1 = day(d0s), day(d1s) if d1s else today
        y1 = d1.year if d1s else today.year + 1
        inside_year = lambda s: y < int(s[:4]) < y1
        for i, st in sorted(heads.items()):
            row = {'pm': [full_docs[y]['bp']['c'][0][0]]} if i < 0 else docs[y][i]
            if not row or not row.get('pm'):
                continue
            w, ev = row['pm'][0], []
            own = [s for s in st if same(s['n'], w)]
            for s in own:
                if s['death'] and d0 < day(s['death']) < d1:
                    ev.append({'from': s['death'], 'sure': s['death'], 'kind': 'death', 'q': s['q']})
                elif s['end'] and (inside_year(s['end']) if yearly(s['end']) else d0 + dt.timedelta(days=20) < day(s['end']) < d1 - dt.timedelta(days=30)):
                    ev.append({'from': s['end'], 'sure': f"{s['end'][:4]}-12-31" if yearly(s['end']) else s['end'], 'kind': 'end', 'q': s['q']})
            # a hivatalos győztes a Wikidata szerint is végigvitte a ciklust: ennek ellentmondó utódot nem veszünk át
            # megerősítés: a győztes megbízatása a Wikidata szerint a ciklus végéig tartott. Lezáratlan (vég nélküli) állítást csak akkor fogadunk el,
            # ha a személy a következő általános választást is megnyerte ugyanott (hivatalos adat), illetve a legutóbbi ciklusban, ahol még nincs következő választás.
            nxt = docs.get({2014: 2019, 2019: 2024}.get(y, 0))
            again = True if nxt is None else (same(full_docs[{2014: 2019, 2019: 2024}[y]]['bp']['c'][0][0], w) if i < 0 else bool(nxt[i] and nxt[i].get('pm') and same(nxt[i]['pm'][0], w)))
            until = lambda s: (int(s['end'][:4]) >= d1.year if yearly(s['end']) else day(s['end']) >= d1 - dt.timedelta(days=30)) if s['end'] else again
            full = any(s['start'] and day(s['start']) <= d0 + dt.timedelta(days=60) and until(s) and not (s['death'] and day(s['death']) < d1) for s in own)
            for s in st:
                if same(s['n'], w) or not s['start']:
                    continue
                if not (inside_year(s['start']) if yearly(s['start']) else d0 + dt.timedelta(days=60) < day(s['start']) < d1 - dt.timedelta(days=30)):
                    continue
                if full and not ev:
                    notes.append(f"{y} {base[i]['n'] if i >= 0 else 'Budapest'}: ellentmondó Wikidata-adat ({s['n']} {s['start']}), kihagyva")
                    continue
                ev.append({'from': s['start'], 'sure': f"{s['start'][:4]}-12-31" if yearly(s['start']) else s['start'], 'kind': 'succ', 'n': s['n'], 'q': s['q']})
            if i < 0:
                ok[str(y)]['cap'] = full and not ev
                if ev:
                    notes.append(f'{y} Budapest: a Wikidata változást jelez, kézzel ellenőrizendő: {ev}')
                continue
            if full and not ev:
                ok[str(y)]['rows'].append([base[i]['m'], base[i]['t']])
            seen = set()
            for e in sorted(ev, key=lambda e: (e['from'], e['kind'] == 'succ')):
                k = (e['from'], e['kind'], e.get('n'))
                if k in seen:
                    continue
                seen.add(k)
                out.append({'y': y, 'm': base[i]['m'], 't': base[i]['t'], **e, 'src': 'wikidata'})
                wdn += 1

    out.sort(key=lambda e: (e['y'], e['m'], e['t'], e['from'], e['kind'] in ('succ', 'by')))
    doc = {'status': 'documented', 'retrieved': str(today),
           'sources': [{'id': 'nvi', 'name': 'Nemzeti Választási Iroda: időközi önkormányzati választások', 'url': 'https://vtr.valasztas.hu/ionk', 'covers': '2025. december 7-től'},
                       {'id': 'wikidata', 'name': 'Wikidata: a települések vezetői (P6) és a halálozási dátumok (P570)', 'url': 'https://www.wikidata.org', 'licence': 'CC0', 'covers': '2014-től, főként a nagyobb városok'}],
           'note': 'Nem teljes: a 2014 és 2025 közötti időközi választásokról az NVI nem ad gépi adatot, a Wikidata pedig csak a települések egy részéről tud. A Wikidatából átvett utód jelölő szervezete nincs betöltve.',
           'ok': ok, 'changes': out}
    p = os.path.join(ROOT, 'data', 'hu', 'local-changes.json')
    with open(p, 'w', encoding='utf-8') as f:
        json.dump(doc, f, ensure_ascii=False, separators=(',', ':'))
    print(f'változások: {len(out)} (NVI időközi eredmény: {nvi}, Wikidata: {wdn}), megerősítés: ' + ', '.join(f"{y}: {len(v['rows'])}{' + főváros' if v['cap'] else ''}" for y, v in ok.items()) + f', méret: {os.path.getsize(p) // 1024} kB', file=sys.stderr)
    for n in notes[:40]:
        print('  megjegyzés:', n, file=sys.stderr)


if __name__ == '__main__':
    main()
