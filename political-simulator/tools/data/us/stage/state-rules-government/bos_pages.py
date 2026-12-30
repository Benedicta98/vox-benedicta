#!/usr/bin/env python3
"""Split the pdftotext -layout output of the Book of the States 2021 into the page ranges of the tables we use.
usage: python3 -I bos_pages.py <bos2021_layout.txt> <outdir>"""
import sys, os
T = {  # table id -> (first pdf page, last pdf page), 1-based, inclusive
 '1.3': (22, 23), '1.4': (25, 26), '1.5': (27, 27), '1.6': (28, 29),
 '3.1': (44, 44), '3.2': (45, 48), '3.3': (49, 50), '3.16': (87, 90),
 '4.1': (126, 127), '4.4': (131, 132), '4.8': (139, 140), '4.9': (141, 142), '4.10': (143, 150),
 '4.13': (161, 162), '4.14': (163, 166), '5.1': (210, 211), '5.6': (220, 222),
 '6.1': (234, 235), '6.2': (236, 237), '6.9': (257, 258), '6.18': None, '7.14': None, '7.23': None, '7.26': None, '7.28': None,
}
pages = open(sys.argv[1], encoding='utf8').read().split('\f')
import re
def find(prefix):
    # locate pages whose 2nd/3rd header line is the spaced-out "TABLE x .y z"
    num = prefix.replace('.', ' ?\\. ?')
    num = ''.join(c if not c.isdigit() else c + ' ?' for c in num)
    rx = re.compile(r'^\s*TA ?BLE ' + num + r'\s*$', re.M)
    hits = [i + 1 for i, p in enumerate(pages) if rx.search('\n'.join(p.split('\n')[:6]))]
    return (hits[0], hits[-1]) if hits else None
os.makedirs(sys.argv[2], exist_ok=True)
for k, r in T.items():
    r = r or find(k)
    if not r: print('NOT FOUND', k); continue
    a, b = r
    with open(os.path.join(sys.argv[2], 't%s.txt' % k.replace('.', '_')), 'w', encoding='utf8') as f:
        for i in range(a, b + 1):
            f.write('=====PAGE %d=====\n' % i); f.write(pages[i - 1]); f.write('\n')
    print(k, a, b)
