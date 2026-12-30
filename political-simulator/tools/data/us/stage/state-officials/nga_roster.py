"""Parse the NGA Governors Roster PDF (text via `pdftotext -layout`) -> stage/nga_roster.csv
Usage: pdftotext -layout RAW/nga/Governors-Roster-2024-12.pdf - | python3 -I nga_roster.py STAGE_DIR"""
import sys, re, csv, os
stage = sys.argv[1]; txt = sys.stdin.read()
NOTES = dict(re.findall(r'^\s+([a-l])\)\s+(.+)$', txt, flags=re.M))
rows = []
for line in txt.split('\n'):
    m = re.match(r'^(\S.*?)\s{2,}(.+?) \(([DRI])\)\s+(\d{1,2}-\d{2})\s+(\d{1,2}-\d{2})(?:\s*\(([a-l])\))?\s*(.*)$', line)
    if not m: continue
    jur, gov, party, began, ends, endnote, rest = m.groups()
    toks = rest.split(); prev = ''; mx = ''; notes = [endnote] if endnote else []
    rest2 = rest.strip()
    mm = re.match(r'^(?:(\d\+?)?\s*(\([a-l]\))?)?\s*(?:(\d|—)\s*(\([a-l]\))?|(\([a-l]\)))?\s*$', rest2)
    cells = re.split(r'\s{2,}', rest2) if rest2 else []
    # the last cell is the maximum-consecutive-terms column when it starts with a digit, a dash or is a bare note; the one before is "previous terms"
    if cells:
        mx = cells[-1]; prev = cells[-2] if len(cells) > 1 else ''
    ym = lambda s: f"{2000 + int(s.split('-')[1])}-{int(s.split('-')[0]):02d}"
    notes += re.findall(r'\(([a-l])\)', rest2)
    rows.append(dict(jurisdiction=jur.strip(), governor=gov.strip(), party=party, term_began=ym(began), term_ends=ym(ends), previous_terms=re.sub(r'\s*\([a-l]\)', '', prev).strip(), max_consecutive_terms=re.sub(r'\s*\([a-l]\)', '', mx).strip().replace('—', 'none'), notes=' '.join(sorted(set(notes))), note_text=' | '.join(f'({n}) {NOTES.get(n, "")}' for n in sorted(set(notes)))))
with open(os.path.join(stage, 'nga_roster.csv'), 'w', newline='', encoding='utf-8') as fh:
    cw = csv.DictWriter(fh, fieldnames=list(rows[0].keys()), lineterminator='\n'); cw.writeheader(); cw.writerows(rows)
import collections
print('rows', len(rows), 'party', dict(collections.Counter(r['party'] for r in rows)), 'max terms', dict(collections.Counter(r['max_consecutive_terms'] for r in rows)))
for r in rows: print(' ', r['jurisdiction'], '|', r['governor'], r['party'], r['term_began'], r['term_ends'], '| prev', r['previous_terms'] or '-', '| max', r['max_consecutive_terms'], '|', r['notes'])
