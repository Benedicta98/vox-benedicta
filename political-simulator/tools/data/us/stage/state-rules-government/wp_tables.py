#!/usr/bin/env python3
"""Convert every <table class="wikitable"> of cached Wikipedia page JSONs (wp_fetch.py format: {title, revid, url, html}) into CSV.
Row/col spans are expanded, reference markers [1] removed. usage: python3 -I wp_tables.py <outdir> <page.json> [...]
Writes <outdir>/<Page>__t<N>.csv and prints an index line per table (rows x cols, caption / first header cells)."""
import sys, os, json, csv, re
from html.parser import HTMLParser
class P(HTMLParser):
    def __init__(s):
        super().__init__(convert_charrefs=True); s.tables = []; s.stack = []; s.cell = None; s.skip = 0; s.caption = None; s.heads = []
    def handle_starttag(s, tag, attrs):
        a = dict(attrs)
        if tag == 'table':
            s.stack.append({'rows': [], 'cur': None, 'wikitable': 'wikitable' in (a.get('class') or ''), 'caption': '', 'heading': s.heads[-1] if s.heads else ''})
        elif not s.stack:
            if tag in ('h2', 'h3', 'h4'): s.cell = {'t': '', 'head': True}
            return
        elif tag == 'tr': s.stack[-1]['cur'] = []
        elif tag in ('td', 'th'):
            def n(v):
                m = re.match(r'\d+', v or '1'); return max(1, min(int(m.group(0)) if m else 1, 400))
            s.cell = {'t': '', 'rs': n(a.get('rowspan')), 'cs': n(a.get('colspan')), 'th': tag == 'th'}
        elif tag == 'caption': s.cell = {'t': '', 'caption': True}
        elif tag in ('sup', 'style', 'script') or (tag == 'span' and 'display:none' in (a.get('style') or '').replace(' ', '')): s.skip += 1; s.skiptag = tag if s.skip == 1 else getattr(s, 'skiptag', tag)
        elif tag == 'br' and s.cell is not None: s.cell['t'] += ' / '
        elif tag == 'li' and s.cell is not None: s.cell['t'] += ' ; '
    def handle_endtag(s, tag):
        if s.skip and tag == getattr(s, 'skiptag', None): s.skip -= 1; return
        if tag in ('h2', 'h3', 'h4') and s.cell is not None and s.cell.get('head'):
            s.heads.append(re.sub(r'\s+', ' ', s.cell['t']).strip().replace('[edit]', '')); s.cell = None; return
        if not s.stack: return
        T = s.stack[-1]
        if tag in ('td', 'th') and s.cell is not None and 'rs' in s.cell:
            s.cell['t'] = re.sub(r'\s+', ' ', s.cell['t']).strip(' /;').strip()
            if T['cur'] is None: T['cur'] = []
            T['cur'].append(s.cell); s.cell = None
        elif tag == 'caption' and s.cell is not None: T['caption'] = re.sub(r'\s+', ' ', s.cell['t']).strip(); s.cell = None
        elif tag == 'tr' and T['cur'] is not None: T['rows'].append(T['cur']); T['cur'] = None
        elif tag == 'table':
            if T['cur']: T['rows'].append(T['cur'])
            s.stack.pop(); s.tables.append(T)
    def handle_data(s, d):
        if s.skip: return
        if s.cell is not None: s.cell['t'] += d
def grid(rows):
    out = []; pend = {}
    for r in rows:
        line = []; c = 0; it = iter(r)
        cells = list(r); i = 0
        while i < len(cells) or c in pend:
            if c in pend:
                t, left = pend[c]; line.append(t)
                if left > 1: pend[c] = (t, left - 1)
                else: del pend[c]
                c += 1; continue
            cell = cells[i]; i += 1
            for k in range(cell['cs']):
                line.append(cell['t'])
                if cell['rs'] > 1: pend[c] = (cell['t'], cell['rs'] - 1)
                c += 1
        while c in pend:
            t, left = pend[c]; line.append(t)
            if left > 1: pend[c] = (t, left - 1)
            else: del pend[c]
            c += 1
        out.append(line)
    return out
os.makedirs(sys.argv[1], exist_ok=True)
for fn in sys.argv[2:]:
    j = json.load(open(fn, encoding='utf8'))
    if 'parse' in j:  # format used by sibling caches: {parse: {title, revid, text, wikitext}, url}
        j = {'title': j['parse'].get('title'), 'url': 'https://en.wikipedia.org/w/index.php?oldid=%s' % j['parse'].get('revid'), 'html': j['parse'].get('text')}
    p = P(); p.feed(j.get('html') or j.get('text') or '')
    base = os.path.basename(fn)[:-5]; n = 0
    for T in p.tables:
        if not T['wikitable'] or len(T['rows']) < 3: continue
        g = grid(T['rows']); n += 1
        with open(os.path.join(sys.argv[1], '%s__t%02d.csv' % (base, n)), 'w', newline='', encoding='utf8') as f:
            w = csv.writer(f); w.writerow(['#source', j.get('url', ''), 'section: ' + T['heading'], 'caption: ' + T['caption']]); w.writerows(g)
        print('%s t%02d %3dx%-2d [%s] %s | %s' % (base[:40], n, len(g), max(len(x) for x in g), T['heading'][:40], T['caption'][:40], ' ; '.join(g[0])[:110]))
