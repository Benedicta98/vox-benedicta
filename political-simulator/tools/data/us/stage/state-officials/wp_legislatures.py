"""Parse the composition table of en.wikipedia 'List of U.S. state legislatures' -> stage/wp_legislature_composition.csv
Usage: python3 -I wp_legislatures.py RAW_WIKIPEDIA_DIR STAGE_DIR [PAGE_BASENAME OUT_SUFFIX]
Default page: List_of_United_States_state_legislatures (current revision) -> wp_legislature_composition.csv, wp_territorial_legislatures.csv
With e.g. List_of_US_state_legislatures_pre_election_2026-11-01 _pre -> wp_legislature_composition_pre.csv"""
import sys, os, re, csv, json
raw, stage = sys.argv[1], sys.argv[2]
PAGE = sys.argv[3] if len(sys.argv) > 3 else 'List_of_United_States_state_legislatures'; SUF = sys.argv[4] if len(sys.argv) > 4 else ''
t = open(os.path.join(raw, PAGE + '.wikitext'), encoding='utf-8').read()
meta = json.load(open(os.path.join(raw, PAGE + '.meta.json')))
sec = t[t.index('== State legislatures =='):t.index('===Current legislatures===')]
ABBR = {'Alabama':'AL','Alaska':'AK','Arizona':'AZ','Arkansas':'AR','California':'CA','Colorado':'CO','Connecticut':'CT','Delaware':'DE','Florida':'FL','Georgia':'GA','Hawaii':'HI','Idaho':'ID','Illinois':'IL','Indiana':'IN','Iowa':'IA','Kansas':'KS','Kentucky':'KY','Louisiana':'LA','Maine':'ME','Maryland':'MD','Massachusetts':'MA','Michigan':'MI','Minnesota':'MN','Mississippi':'MS','Missouri':'MO','Montana':'MT','Nebraska':'NE','Nevada':'NV','New Hampshire':'NH','New Jersey':'NJ','New Mexico':'NM','New York':'NY','North Carolina':'NC','North Dakota':'ND','Ohio':'OH','Oklahoma':'OK','Oregon':'OR','Pennsylvania':'PA','Rhode Island':'RI','South Carolina':'SC','South Dakota':'SD','Tennessee':'TN','Texas':'TX','Utah':'UT','Vermont':'VT','Virginia':'VA','Washington':'WA','West Virginia':'WV','Wisconsin':'WI','Wyoming':'WY'}
rows = []
for blk in re.split(r'\n\|-', sec):
    m = re.search(r'\{\{#invoke:flag\|\|([^}|(]+)', blk)
    if not m or m.group(1).strip() not in ABBR: continue
    st = ABBR[m.group(1).strip()]
    notes = re.findall(r'\{\{refn\|[^|]*\|((?:[^{}]|\{\{[^{}]*\}\})*)\}\}', blk)
    b = re.sub(r'\{\{refn\|[^|]*\|(?:[^{}]|\{\{[^{}]*\}\})*\}\}', '', blk); b = re.sub(r'<ref[^>]*>.*?</ref>|<ref[^>]*/>|<wbr>', '', b, flags=re.S)
    # chamber cells: [[Link|Name]] || seats ... {{#invoke:sort|sort|n|TEXT}} || term
    for cm in re.finditer(r'\[\[([^\]|]+)(?:\|([^\]]+))?\]\]\s*\|\|\s*(\d+)\s*\n?\|+\s*(?:\{\{[Pp]arty shading/([^}]+)\}\}\s*\|)?\s*\{\{#invoke:sort\|sort\|[\d.]+\|((?:[^{}]|\{\{[^{}]*\}\})*)\}\}\s*\|\|\s*(?:\{\{#invoke:sort\|sort\|[\d.]+\|)?([\d, or]+)', b):
        link, name, seats, shade, comp, term = cm.groups(); comp = re.sub(r'\{\{abbr\|([^|}]+)\|[^}]*\}\}', r'\1', comp).strip()
        lead = re.match(r'^([A-Za-z]+)\s', comp); nums = [int(x) for x in re.findall(r'\d+', comp)]
        chamber = 'upper' if re.search(r'Senate', link) else 'unicameral' if st == 'NE' else 'lower'
        d = dict(st=st, chamber=chamber, wp_name=link, seats=int(seats), control=shade or '', composition=comp, lead=lead.group(1) if lead else '', n1=nums[0] if nums else '', n2=nums[1] if len(nums) > 1 else '', extra=re.sub(r'^[A-Za-z]+\s*\d+\s*[–-]\s*\d+,?\s*', '', comp), term_years=term.strip(), note=' | '.join(re.sub(r'\s+', ' ', n) for n in notes if re.search(r'coalition|caucus|vacan', n, re.I))[:300])
        rows.append(d)
with open(os.path.join(stage, 'wp_legislature_composition' + SUF + '.csv'), 'w', newline='', encoding='utf-8') as fh:
    cw = csv.DictWriter(fh, fieldnames=list(rows[0].keys()), lineterminator='\n'); cw.writeheader(); cw.writerows(rows)
# ---- federal district and territories (same page, second table) ----
tsec = t[t.index('==Federal district and territorial legislatures=='):]; tsec = tsec[:tsec.index('===Current legislatures===')]
TERR = {'American Samoa': 'AS', 'District of Columbia': 'DC', 'Guam': 'GU', 'Northern Mariana Islands': 'MP', 'Puerto Rico': 'PR', 'United States Virgin Islands': 'VI'}
trow = []
for blk in re.split(r'\n\|-', tsec):
    m = re.search(r'\{\{#invoke:flag\|\|([^}|]+)\}\}', blk)
    if not m or m.group(1).strip() not in TERR: continue
    b = re.sub(r'\{\{refn\|[^|]*\|(?:[^{}]|\{\{[^{}]*\}\})*\}\}', '', blk)
    for cm in re.finditer(r'\[\[([^\]|]+)\|([^\]]+)\]\]\s*\|\|\s*(\d+)\s*\n?\|+\s*(?:\{\{[Pp]arty shading/[^}]+\}\}\s*\|)?\s*(.*?)\s*\|\|\s*(\d+)\s*(?=\|\||\n|$)', b):
        link, name, seats, comp, term = cm.groups(); comp = re.sub(r'\{\{#invoke:sort\|sort\|[\d.]+\|', '', comp); comp = re.sub(r'\{\{abbr\|([^|}]+)\|[^}]*\}\}', r'\1', comp); comp = re.sub(r'\[\[(?:[^\]|]*\|)?([^\]]*)\]\]', r'\1', comp).replace('}}', '').strip()
        trow.append(dict(st=TERR[m.group(1).strip()], chamber='upper' if 'Senate' in link else 'lower' if 'House' in link else 'unicameral', wp_name=link, seats=int(seats), composition=comp, term_years=term))
with open(os.path.join(stage, 'wp_territorial_legislatures' + SUF + '.csv'), 'w', newline='', encoding='utf-8') as fh:
    cw = csv.DictWriter(fh, fieldnames=list(trow[0].keys()), lineterminator='\n'); cw.writeheader(); cw.writerows(trow)
print('territorial chambers', len(trow)); [print('  ', r) for r in trow]
print('revision', meta['revid'], meta['timestamp'], '| chambers parsed', len(rows), 'states', len({r['st'] for r in rows}), 'seats', sum(r['seats'] for r in rows))
import collections
print('control:', dict(collections.Counter(r['control'] for r in rows)))
for r in rows: print(' ', r['st'], r['chamber'], r['seats'], '|', r['composition'], '|', r['extra'])
