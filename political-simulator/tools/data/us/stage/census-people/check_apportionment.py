#!/usr/bin/env python3
"""Sanity check: the method of equal proportions (Huntington-Hill) applied to the staged 2020 apportionment
populations must reproduce the official 2020 seat counts. Also prints what the same method gives on the
Vintage 2026 resident estimates (a MODEL ILLUSTRATION, not an official figure: the real 2030 apportionment
uses the 2030 census apportionment population incl. federal overseas personnel).
Usage: python3 -I check_apportionment.py <stage_dir>"""
import csv, heapq, math, os, sys
ST = sys.argv[1]
def hh(pops, seats=435):
    alloc = {s: 1 for s in pops}
    heap = [(-p / math.sqrt(2), s) for s, p in pops.items()]
    heapq.heapify(heap)
    for _ in range(seats - len(pops)):
        _, s = heapq.heappop(heap); alloc[s] += 1
        n = alloc[s]; heapq.heappush(heap, (-pops[s] / math.sqrt(n * (n + 1)), s))
    return alloc
rows = [r for r in csv.DictReader(open(os.path.join(ST, 'apportionment_2020.csv'))) if r['seats_2020']]
a = hh({r['name']: int(r['apportionment_pop_2020']) for r in rows})
bad = [(r['name'], r['seats_2020'], a[r['name']]) for r in rows if int(r['seats_2020']) != a[r['name']]]
print('2020 official seats reproduced:', not bad, bad)
est = {r['name']: int(r['pop2026']) for r in csv.DictReader(open(os.path.join(ST, 'popest_state_2020_2026.csv')))
       if r['sumlev'] == '040' and r['name'] not in ('District of Columbia', 'Puerto Rico')}
b = hh(est)
print('illustration on 7/1/2026 resident estimates, changes vs 2020:',
      sorted([(n, b[n] - a[n]) for n in b if b[n] != a[n]], key=lambda x: -x[1]))
