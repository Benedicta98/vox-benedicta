#!/usr/bin/env python3
"""Fetch Wikipedia pages (wikitext + rendered HTML + revision id) through the MediaWiki API into the cache.
usage: python3 -I wp_fetch.py <outdir> <Title> [<Title> ...]   (never re-downloads a cached page)"""
import sys, os, json, time, urllib.request, urllib.parse
UA = 'GPS-data-builder/2.0 (https://github.com/Benedicta98/vox-benedicta; open-source political simulation data tool)'
out = sys.argv[1]
import random, urllib.error
def get(url):
    for i in range(40):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            err = e
            ra = e.headers.get('Retry-After') if e.code == 429 else None
            w = (int(ra) if ra and ra.isdigit() else 45) + random.uniform(5, 40)
            print('  HTTP', e.code, 'wait', round(w), flush=True); time.sleep(w)
        except Exception as e:
            err = e; time.sleep(5 * (i + 1))
    raise err
for t in sys.argv[2:]:
    fn = os.path.join(out, t.replace('/', '_').replace(' ', '_') + '.json')
    if os.path.exists(fn):
        print('cached', t); continue
    u = 'https://en.wikipedia.org/w/api.php?' + urllib.parse.urlencode({'action': 'parse', 'page': t, 'prop': 'text|wikitext|revid|displaytitle', 'format': 'json', 'formatversion': '2', 'redirects': '1'})
    try: j = get(u)
    except Exception as e:
        print('FAILED', t, repr(e), flush=True); continue
    if 'error' in j:
        print('ERROR', t, j['error'].get('code')); time.sleep(1.5); continue
    p = j['parse']
    json.dump({'title': p['title'], 'revid': p['revid'], 'fetched': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), 'url': 'https://en.wikipedia.org/w/index.php?oldid=%d' % p['revid'], 'wikitext': p['wikitext'], 'html': p['text']}, open(fn, 'w'))
    print('ok', t, '->', p['title'], p['revid'], len(p['wikitext']), len(p['text']), flush=True)
    time.sleep(1.5)
