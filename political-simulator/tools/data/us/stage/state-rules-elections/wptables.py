"""Extract tables (with rowspan/colspan expansion) and section headings from a cached MediaWiki parse JSON.
usage: python3 -I wptables.py list <page.json>
       python3 -I wptables.py show <page.json> <tableIndex> [maxRows]
       python3 -I wptables.py text <page.json> <regex> [context]   (plain-text grep)
"""
import sys, json, re
from html.parser import HTMLParser

class TP(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.tables = []; self.stack = []; self.heading = ''; self.inh = False; self.hbuf = ''
        self.skip = 0; self.text = []
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in ('style', 'script'): self.skip += 1; return
        if tag == 'sup' and 'reference' in (a.get('class') or ''): self.skip += 1; self.supref = True; return
        if tag in ('h2', 'h3', 'h4'): self.inh = True; self.hbuf = ''
        if tag == 'table':
            t = {'heading': self.heading, 'caption': '', 'rows': [], 'cls': a.get('class', ''), 'incap': False}
            self.stack.append(t)
        elif self.stack:
            t = self.stack[-1]
            if tag == 'caption': t['incap'] = True
            elif tag == 'tr': t['rows'].append([])
            elif tag in ('td', 'th'):
                if not t['rows']: t['rows'].append([])
                def num(v):
                    m = re.match(r'\d+', v or '1'); return int(m.group()) if m else 1
                t['rows'][-1].append({'t': '', 'rs': num(a.get('rowspan')), 'cs': num(a.get('colspan')), 'h': tag == 'th'})
                t['incell'] = True
            elif tag == 'br' and t.get('incell'): t['rows'][-1][-1]['t'] += ' / '
            elif tag == 'li' and t.get('incell'): t['rows'][-1][-1]['t'] += ' ; '
        if tag in ('p', 'li', 'br', 'h2', 'h3', 'h4', 'tr', 'dd', 'dt'): self.text.append('\n')
    def handle_endtag(self, tag):
        if tag in ('style', 'script'): self.skip = max(0, self.skip - 1); return
        if tag == 'sup' and self.skip and getattr(self, 'supref', False): self.skip -= 1; self.supref = False; return
        if tag in ('h2', 'h3', 'h4') and self.inh: self.inh = False; self.heading = self.hbuf.strip(); self.text.append('\n')
        if self.stack:
            t = self.stack[-1]
            if tag == 'caption': t['incap'] = False
            elif tag in ('td', 'th'): t['incell'] = False
            elif tag == 'table':
                self.stack.pop(); t.pop('incap', None); t.pop('incell', None); self.tables.append(t)
    def handle_data(self, d):
        if self.skip: return
        self.text.append(d)
        if self.inh: self.hbuf += d
        if self.stack:
            t = self.stack[-1]
            if t.get('incap'): t['caption'] += d
            elif t.get('incell') and t['rows'] and t['rows'][-1]: t['rows'][-1][-1]['t'] += d

def clean(s): return re.sub(r'\s+', ' ', s.replace('\xa0', ' ')).strip(' /;')

def grid(t):
    out = []; pend = {}
    for r in t['rows']:
        row = []; ci = 0; cells = list(r)
        while cells or any(k >= ci for k in pend):
            if ci in pend:
                txt, left = pend[ci]; row.append(txt)
                if left > 1: pend[ci] = (txt, left - 1)
                else: del pend[ci]
                ci += 1; continue
            if not cells: break
            c = cells.pop(0); txt = clean(c['t'])
            for k in range(c['cs']):
                row.append(txt)
                if c['rs'] > 1: pend[ci] = (txt, c['rs'] - 1)
                ci += 1
        if row: out.append(row)
    return out

def load(fn):
    j = json.load(open(fn, encoding='utf-8'))
    p = TP(); p.feed(j['parse']['text']); return j, p

if __name__ == '__main__':
    cmd, fn = sys.argv[1], sys.argv[2]
    j, p = load(fn)
    if cmd == 'list':
        print(j['parse']['title'], 'rev', j['parse']['revid'])
        for i, t in enumerate(p.tables):
            g = grid(t)
            if len(g) < 3: continue
            print(f"[{i}] rows={len(g)} cols={max(len(r) for r in g)} sec='{t['heading'][:50]}' cap='{clean(t['caption'])[:60]}' hdr={' | '.join(g[0])[:150]}")
    elif cmd == 'show':
        g = grid(p.tables[int(sys.argv[3])]); n = int(sys.argv[4]) if len(sys.argv) > 4 else 80
        for r in g[:n]: print(' | '.join(x[:int(sys.argv[5]) if len(sys.argv) > 5 else 90] for x in r))
    elif cmd == 'text':
        txt = re.sub(r'[ \t]+', ' ', ''.join(p.text)); ctx = int(sys.argv[4]) if len(sys.argv) > 4 else 200
        for m in re.finditer(sys.argv[3], txt, flags=re.I):
            s = max(0, m.start() - ctx); print('...', txt[s:m.end() + ctx].replace('\n', ' ⏎ '), '...\n')
