"""Helpers: cleaned wikitext and date rows of downloaded Wikipedia pages (no network)."""
import json, os, re
MON = {m: i + 1 for i, m in enumerate('January February March April May June July August September October November December'.split())}
_M = '|'.join(MON)
DRX = re.compile(r'\b(' + _M + r') (\d{1,2}), (\d{4})\b|\b(\d{1,2}) (' + _M + r') (\d{4})\b')

def load(raw, page):
    return json.load(open(os.path.join(raw, 'wikipedia', page.replace(' ', '_') + '.json'), encoding='utf-8'))

def clean(raw, page):
    c = load(raw, page)['content'] or ''
    c = re.sub(r'(?s)<!--.*?-->|<ref[^>/]*/>|<ref.*?</ref>', '', c)
    c = re.sub(r'\[\[(?:File|Image):[^\[\]]*(?:\[\[[^\]]*\]\][^\[\]]*)*\]\]', '', c)
    c = re.sub(r'\[\[(?:[^\]|]*\|)?([^\]|]*)\]\]', r'\1', c)
    c = re.sub(r'\{\{(?:[Ss]ortname)\|([^|{}]*)\|([^|{}]*)[^{}]*\}\}', r'\1 \2', c)
    def dts(m):
        a = [x.strip() for x in m[1].split('|') if '=' not in x]
        if len(a) == 1: return a[0]
        if len(a) >= 3 and a[0].isdigit():
            mo = a[1] if a[1] in MON else (list(MON)[int(a[1]) - 1] if a[1].isdigit() else a[1])
            return f'{mo} {int(a[2])}, {a[0]}'
        return ' '.join(a)
    for _ in range(3):
        c = re.sub(r'\{\{(?:[Dd]ts|[Dd]ate table sorting|[Dd]tsh|[Ss]tart date)\|([^{}]*)\}\}', dts, c)
        c = re.sub(r'\{\{(?:small|nowrap|nobold|nobr)\|([^{}]*)\}\}', r'\1', c)
    c = c.replace('&nbsp;', ' ').replace('\u2013', '-').replace('–', '-')
    return re.sub(r"''+", '', c)

def rows(raw, page):
    out = []
    for r in re.split(r'\n\|-|\n\*+|\n==', clean(raw, page)):
        r = re.sub(r'\{\{[^{}]*\}\}', ' ', r)
        out.append(' '.join(re.sub(r'(?:style|class|bgcolor|align|colspan|rowspan|scope|width|data-sort-value)="?[^"|]*"?', ' ', r).split()))
    return out

def isos(s):
    return [f'{int(m[3] or m[6]):04d}-{MON[m[1] or m[5]]:02d}-{int(m[2] or m[4]):02d}' for m in DRX.finditer(s)]

def holders(raw, page, d0):
    """Rows whose first two dates bracket d0 (start <= d0 < end, or open end)."""
    h = []
    for r in rows(raw, page):
        d = isos(r)
        if not d or len(r) > 1500: continue
        s = d[0]; tail = r[DRX.search(r).end():]
        e = d[1] if len(d) > 1 else ''
        if not e and not re.search(r'(?i)present|incumbent', tail): continue
        if s < '1950': continue
        if s <= d0 and (not e or d0 < e): h.append((s, e, bool(re.search(r'(?i)\bacting\b', r)), r[:260]))
    return h
