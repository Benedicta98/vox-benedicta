"""White House cabinet page + Senate cabinet-nomination tables -> cabinet_2026-12.json, cabinet_nominations_1977_2026.csv
Usage: python3 -I parse_cabinet.py <raw_family_dir> <stage_dir>   (imports tables.py from the script directory)"""
import sys, os, re, json, csv, datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tables import extract, clean
from bs4 import BeautifulSoup
R, S = sys.argv[1], sys.argv[2]
MON = {m: i + 1 for i, m in enumerate(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'])}
def d1(s):
    """first date in 'Jan 15-16, 2025' / 'Jan 29, 2025 Jan 30, 2025' -> ISO; None if unparseable"""
    m = re.search(r'([A-Z][a-z]{2})[a-z]*\.?\s+(\d{1,2})(?:[^,]*?),\s*(\d{4})', s or '')
    if not m or m.group(1) not in MON: return None
    return datetime.date(int(m.group(3)), MON[m.group(1)], int(m.group(2))).isoformat()
# ---- Senate tables
admins = [('Carter', 'Jimmy Carter'), ('Reagan', 'Ronald Reagan'), ('HW_Bush', 'George H. W. Bush'), ('Clinton', 'Bill Clinton'), ('Bush', 'George W. Bush'), ('Obama', 'Barack Obama'), ('Trump', 'Donald J. Trump (45)'), ('Biden', 'Joseph R. Biden Jr.'), ('Trump_47', 'Donald J. Trump (47)')]
noms = []
for key, pres in admins:
    t = extract(f'{R}/senate/cabinet/{key}_cabinet.html')[0]
    office = None
    for r in t['rows'][1:]:
        u = list(dict.fromkeys(r))
        if not any(u): continue
        if len(u) == 1:
            if len(u[0]) > 120 or u[0].startswith(('^', '1', '2', '3', 'Note')): continue  # footnote text
            office = u[0]; continue
        if len(r) < 6 or not office: continue
        name, _, mark = r[0].partition(' ^')
        vote = r[5]; m = re.match(r'\s*(\d+)\s*-\s*(\d+)', vote)
        noms.append({'administration': pres, 'office': re.sub(r'\s*\(.*$', '', office).strip(), 'office_raw': office, 'nominee': name.strip(), 'footnote': mark or '',
                     'announced': d1(r[1]), 'hearings_raw': r[2], 'received': d1(r[3]), 'confirmed': d1(r[4]), 'confirmed_raw': r[4],
                     'vote_raw': vote, 'yeas': int(m.group(1)) if m else None, 'nays': int(m.group(2)) if m else None,
                     'vote_type': 'roll call' if m else ('voice vote' if 'voice' in vote.lower() else ('unanimous consent' if 'unanim' in vote.lower() else (vote.strip() or None)))})
with open(f'{S}/cabinet_nominations_1977_2026.csv', 'w', newline='') as f:
    w = csv.DictWriter(f, fieldnames=list(noms[0].keys())); w.writeheader(); w.writerows(noms)
print('senate cabinet nomination rows', len(noms), {a: sum(1 for n in noms if n['administration'] == a) for _, a in admins})
print(' confirmed', sum(1 for n in noms if n['confirmed']), 'roll calls', sum(1 for n in noms if n['yeas'] is not None), 'not confirmed', [(n['administration'][:12], n['nominee'], n['confirmed_raw'], n['vote_raw']) for n in noms if not n['confirmed']][:40])
# ---- White House page
html = open(f'{R}/whitehouse/the-cabinet.html', encoding='utf-8').read()
soup = BeautifulSoup(html, 'lxml')
mod = soup.find('meta', {'property': 'article:modified_time'})
members = []
for h2 in soup.find_all('h2'):
    h3 = h2.find_next_sibling('h3')
    if not h3: continue
    bio = []
    for sib in h3.find_next_siblings():
        if sib.name in ('h2', 'h3'): break
        bio.append(clean(sib.get_text(' ')))
    members.append({'name': clean(h2.get_text(' ')), 'title': clean(h3.get_text(' ')), 'bio_first_sentence': (' '.join(bio).split('. ')[0] + '.')[:300]})
# ---- join: latest confirmed Senate row per office for Trump 47
OFFMAP = {'Secretary of the Treasury': 'Secretary of Treasury', 'Secretary of the Interior': 'Secretary of Interior', 'Secretary of War': 'Secretary of Defense',
          'Secretary of Health and Human Services': 'Secretary of Health & Human Services', 'Secretary of Housing and Urban Development': 'Secretary of Housing & Urban Development'}
DEPT15 = ['Secretary of State', 'Secretary of the Treasury', 'Secretary of War', 'Attorney General', 'Secretary of the Interior', 'Secretary of Agriculture', 'Secretary of Commerce', 'Secretary of Labor',
          'Secretary of Health and Human Services', 'Secretary of Housing and Urban Development', 'Secretary of Transportation', 'Secretary of Energy', 'Secretary of Education', 'Secretary of Veterans Affairs', 'Secretary of Homeland Security']
t47 = [n for n in noms if n['administration'].endswith('(47)')]
def lastname(s): return re.sub(r',?\s*(Jr\.?|Sr\.?|III|II)$', '', s).split()[-1].lower()
for m in members:
    so = OFFMAP.get(m['title'], m['title'])
    rows = [n for n in t47 if n['office'] == so]
    hit = [n for n in rows if lastname(n['nominee']) == lastname(m['name'])]
    m['kind'] = 'executive department head' if m['title'] in DEPT15 else 'cabinet-level official'
    m['succession_rank_among_departments'] = DEPT15.index(m['title']) + 1 if m['title'] in DEPT15 else None
    if hit:
        n = hit[-1]; m.update({'senate_confirmed': n['confirmed'], 'senate_vote': n['vote_raw'], 'yeas': n['yeas'], 'nays': n['nays'], 'announced': n['announced']})
        m['predecessors_this_term'] = [{'name': p['nominee'], 'confirmed': p['confirmed'], 'vote': p['vote_raw']} for p in rows if p is not n and p['confirmed']]
    else:
        m.update({'senate_confirmed': None, 'senate_vote': None, 'note': 'not in the Senate cabinet table (that table lists only the 15 department heads)' if not rows else 'name mismatch with Senate table: ' + ', '.join(p['nominee'] for p in rows)})
out = {'as_of': '2026-12-30 (page fetched); page article:modified_time ' + (mod['content'] if mod else '?'),
       'sources': ['https://www.whitehouse.gov/administration/the-cabinet/', 'https://www.senate.gov/legislative/nominations/Trump_47_cabinet.htm'],
       'note': 'The White House page lists the Vice President as a Cabinet member in its description; "Secretary of War" is the title used on the page for the head of the department the Senate table calls "Secretary of Defense".',
       'members': members}
json.dump(out, open(f'{S}/cabinet_2026-12.json', 'w'), ensure_ascii=False, indent=1)
print('white house cabinet members', len(members), '| modified', mod['content'] if mod else None)
for m in members: print('  ', m['name'], '|', m['title'], '|', m['kind'][:9], '|', m.get('senate_confirmed'), m.get('senate_vote'), '|', [p['name'] for p in m.get('predecessors_this_term', [])], m.get('note', '')[:40])
missing = [d for d in DEPT15 if d not in [m['title'] for m in members]]
print('department heads missing from WH page:', missing)
