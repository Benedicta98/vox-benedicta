#!/usr/bin/env python3
# Benchmark statistics a simulation should reproduce, computed from the staged files.
# usage: python3 -I benchmarks.py <stage dir> <pylib> <a1.xlsx> <a9.xlsx>  -> writes <stage dir>/benchmarks.json
import sys, csv, json, statistics as st, collections, warnings
warnings.simplefilter('ignore')
S = sys.argv[1]; sys.path.insert(0, sys.argv[2])
def rd(fn): return list(csv.DictReader(open(S + '/' + fn, encoding='utf8')))
def q(v, p):
    v = sorted(v); return round(v[min(len(v) - 1, int(p * len(v)))], 2) if v else None
def dist(v): return {'n': len(v), 'p10': q(v, .1), 'p25': q(v, .25), 'median': q(v, .5), 'p75': q(v, .75), 'p90': q(v, .9), 'mean': round(st.mean(v), 2) if v else None}
B = {'_note': 'All figures computed from staged files (see catalog election-results.md). 1976-2024 unless stated. Territories and special elections excluded unless stated.'}
# ---------- House / Senate
for off, fn in (('house', 'house_races_1976_2024.csv'), ('senate', 'senate_races_1976_2024.csv')):
    R = [r for r in rd(fn) if r['special'] == '0' and r['territory'] == '0']
    yrs = sorted({int(r['year']) for r in R}); per = {}
    prev = {}
    for y in yrs:
        Y = [r for r in R if int(r['year']) == y]
        n = len(Y); inc = [r for r in Y if r['inc_running'] == '1']; iw = [r for r in inc if r['inc_won'] == '1']
        m = [float(r['margin_pct']) for r in Y if r['margin_pct'] != '']
        cont = [r for r in Y if r['major_contested'] == '1' and r['margin_pct'] != '']
        d2 = {(r['state'], r['district']): 100 * int(r['dem_votes']) / (int(r['dem_votes']) + int(r['rep_votes'])) for r in cont if int(r['dem_votes']) + int(r['rep_votes']) > 0}
        sw = [d2[k] - prev[k] for k in d2 if k in prev] if not (off == 'house' and y % 10 == 2) else []
        if off == 'house': prev = d2
        dv = sum(int(r['dem_votes']) for r in Y if r['dem_votes'] != ''); rv = sum(int(r['rep_votes']) for r in Y if r['rep_votes'] != ''); tv = sum(int(r['total_votes']) for r in Y if r['total_votes'] != '')
        per[y] = {'races': n, 'D': sum(r['winner_party'] == 'D' for r in Y), 'R': sum(r['winner_party'] == 'R' for r in Y), 'O': sum(r['winner_party'] == 'O' for r in Y),
                  'inc_running': len(inc), 'inc_reelect_rate': round(len(iw) / len(inc), 4) if inc else None, 'open_seats': n - len(inc),
                  'seat_flips_vs_sitting_member': sum(r['flip'] == '1' for r in Y), 'flip_rate': round(sum(r['flip'] == '1' for r in Y) / n, 4),
                  'no_major_opponent_share': round(sum(r['major_contested'] == '0' for r in Y) / n, 4),
                  'margin_lt5_share': round(sum(x < 5 for x in m) / len(m), 4), 'margin_lt10_share': round(sum(x < 10 for x in m) / len(m), 4), 'margin_gt20_share': round(sum(x > 20 for x in m) / len(m), 4),
                  'median_margin': q(m, .5), 'dem_vote': dv, 'rep_vote': rv, 'total_vote': tv, 'dem_share': round(100 * dv / tv, 2), 'rep_share': round(100 * rv / tv, 2), 'other_share': round(100 * (tv - dv - rv) / tv, 2),
                  'district_swing_sd': round(st.pstdev(sw), 2) if len(sw) > 20 else None, 'district_mean_swing_dem2p': round(st.mean(sw), 2) if len(sw) > 20 else None}
    allinc = [r for r in R if r['inc_running'] == '1']
    B[off] = {'by_year': per,
              'summary': {'inc_reelect_rate_all': round(sum(r['inc_won'] == '1' for r in allinc) / len(allinc), 4),
                          'inc_reelect_rate_range': [min(v['inc_reelect_rate'] for v in per.values()), max(v['inc_reelect_rate'] for v in per.values())],
                          'flip_rate_mean': round(st.mean(v['flip_rate'] for v in per.values()), 4), 'flip_rate_range': [min(v['flip_rate'] for v in per.values()), max(v['flip_rate'] for v in per.values())],
                          'open_seat_share_mean': round(st.mean(v['open_seats'] / v['races'] for v in per.values()), 4),
                          'margin_distribution_all_years': dist([float(r['margin_pct']) for r in R if r['margin_pct'] != '']),
                          'margin_distribution_2012_2024': dist([float(r['margin_pct']) for r in R if r['margin_pct'] != '' and int(r['year']) >= 2012]),
                          'national_two_party_swing_sd_between_elections': round(st.pstdev([per[b]['dem_share'] / (per[b]['dem_share'] + per[b]['rep_share']) * 100 - per[a]['dem_share'] / (per[a]['dem_share'] + per[a]['rep_share']) * 100 for a, b in zip(yrs, yrs[1:])]), 2) if off == 'house' else None,
                          'other_party_vote_share_mean': round(st.mean(v['other_share'] for v in per.values()), 2)}}
# midterm change of the president's party computed from the House table (seats won at consecutive general elections)
PRES = {1978: 'D', 1982: 'R', 1986: 'R', 1990: 'R', 1994: 'D', 1998: 'D', 2002: 'R', 2006: 'R', 2010: 'D', 2014: 'D', 2018: 'R', 2022: 'D'}
hb = B['house']['by_year']
B['midterm'] = {'house_change_presidents_party_computed_1978_2022': {y: hb[y][p] - hb[y - 2][p] for y, p in PRES.items()},
                'cited_table_1946_2026': [dict(r) for r in rd('midterm_seat_change_wikipedia.csv') if int(r['year']) >= 1946]}
c = [int(r['house_change']) for r in B['midterm']['cited_table_1946_2026'] if int(r['year']) <= 2022]; s_ = [int(r['senate_change']) for r in B['midterm']['cited_table_1946_2026'] if int(r['year']) <= 2022]
B['midterm']['summary_1946_2022'] = {'n': len(c), 'house_mean': round(st.mean(c), 1), 'house_median': st.median(c), 'house_sd': round(st.pstdev(c), 1), 'house_min': min(c), 'house_max': max(c), 'house_loss_share': round(sum(x < 0 for x in c) / len(c), 3),
                                     'senate_mean': round(st.mean(s_), 1), 'senate_median': st.median(s_), 'senate_min': min(s_), 'senate_max': max(s_), 'senate_loss_share': round(sum(x < 0 for x in s_) / len(s_), 3)}
# ---------- President, states
P = rd('state_president_1976_2024.csv'); yrs = sorted({int(r['year']) for r in P}); pres = {}
by = {(int(r['year']), r['state']): r for r in P}
for y in yrs:
    Y = [r for r in P if int(r['year']) == y]; d = sum(int(r['dem']) for r in Y); rp = sum(int(r['rep']) for r in Y); t = sum(int(r['total']) for r in Y)
    m = [abs(float(r['dem_pct']) - float(r['rep_pct'])) for r in Y]
    e = {'dem_pct': round(100 * d / t, 2), 'rep_pct': round(100 * rp / t, 2), 'other_pct': round(100 * (t - d - rp) / t, 2), 'total_votes': t, 'states_D': sum(r['winner'] == 'D' for r in Y), 'states_R': sum(r['winner'] == 'R' for r in Y),
         'states_margin_lt5': sum(x < 5 for x in m), 'states_margin_gt20': sum(x > 20 for x in m), 'median_state_margin': q(m, .5)}
    if y - 4 in yrs:
        nat = 100 * d / (d + rp) - pres[y - 4]['_d2']
        sw = [float(r['dem_2p_pct']) - float(by[(y - 4, r['state'])]['dem_2p_pct']) for r in Y]
        e.update({'states_flipped': sum(r['winner'] != by[(y - 4, r['state'])]['winner'] for r in Y), 'national_swing_dem2p': round(nat, 2), 'state_swing_sd_around_national': round(st.pstdev([x - nat for x in sw]), 2), 'state_swing_abs_mean': round(st.mean(abs(x) for x in sw), 2)})
    e['_d2'] = 100 * d / (d + rp); pres[y] = e
for e in pres.values(): e['dem_2p_pct'] = round(e.pop('_d2'), 2)
B['president_states'] = {'by_year': pres, 'summary': {'states_flipped_mean': round(st.mean(v['states_flipped'] for v in pres.values() if 'states_flipped' in v), 1),
    'states_flipped_2000_2024': [pres[y]['states_flipped'] for y in yrs if y >= 2000], 'national_swing_abs_mean': round(st.mean(abs(v['national_swing_dem2p']) for v in pres.values() if 'national_swing_dem2p' in v), 2),
    'other_pct_range': [min(v['other_pct'] for v in pres.values()), max(v['other_pct'] for v in pres.values())]}}
# ---------- President, counties
Cn = rd('county_president_2000_2024.csv'); cby = {(int(r['year']), r['fips']): r for r in Cn}; cy = sorted({int(r['year']) for r in Cn}); co = {}
for y in cy:
    Y = [r for r in Cn if int(r['year']) == y and r['dem_2p_pct'] != '']
    m = [abs(2 * float(r['dem_2p_pct']) - 100) for r in Y]
    e = {'units': len(Y), 'counties_D': sum(float(r['dem_2p_pct']) > 50 for r in Y), 'landslide_2p_margin_gt20_share': round(sum(x > 20 for x in m) / len(m), 4), 'landslide_gt20_vote_share': round(sum(int(r['total']) for r, x in zip(Y, m) if x > 20) / sum(int(r['total']) for r in Y), 4), 'source': Y[0]['source']}
    if y - 4 in cy:
        pr = [(r, cby.get((y - 4, r['fips']))) for r in Y]; pr = [(a, b) for a, b in pr if b and b['dem_2p_pct'] != '']
        nat = pres[y]['dem_2p_pct'] - pres[y - 4]['dem_2p_pct']
        sw = [float(a['dem_2p_pct']) - float(b['dem_2p_pct']) for a, b in pr]
        e.update({'matched': len(pr), 'counties_flipped': sum((float(a['dem_2p_pct']) > 50) != (float(b['dem_2p_pct']) > 50) for a, b in pr), 'county_swing_sd_around_national': round(st.pstdev([x - nat for x in sw]), 2),
                  'corr_with_previous': round(st.correlation([float(a['dem_2p_pct']) for a, b in pr], [float(b['dem_2p_pct']) for a, b in pr]), 4)})
    co[y] = e
B['president_counties'] = {'by_year': co}
# ---------- split outcomes: Senate vs President in the same state and year; split Senate delegations
SR = [r for r in rd('senate_races_1976_2024.csv') if r['special'] == '0']; split = {}
for y in yrs:
    Y = [r for r in SR if int(r['year']) == y and (y, r['state']) in by]
    split[y] = {'senate_races': len(Y), 'split_with_president': sum(r['winner_party'] != by[(y, r['state'])]['winner'] for r in Y)}
    split[y]['share'] = round(split[y]['split_with_president'] / len(Y), 3)
deleg = collections.defaultdict(lambda: collections.defaultdict(list))
for r in rd('sitting_members_on_election_day_1976_2024.csv'):
    if r['chamber'] == 'S': deleg[int(r['year'])][r['state']].append('D' if r['party'].startswith('Democrat') else 'R' if 'Republican' in r['party'] else 'O')
B['split_ticket'] = {'senate_vs_president_same_year': split, 'states_with_split_senate_delegation_on_election_day': {y: sum(len(set(v[:2])) > 1 for v in d.values()) for y, d in sorted(deleg.items())},
                     'house_vs_president_by_district': 'NOT COMPUTABLE from staged sources (needs presidential vote by congressional district)'}
# ---------- turnout: ballots for the highest office / CPS voting-age population (thousands)
import openpyxl
vap = {}
for row in openpyxl.load_workbook(sys.argv[3], read_only=True, data_only=True).worksheets[0].iter_rows(values_only=True):
    if row[0] and str(row[0]).strip()[:4].isdigit() and row[1] and int(str(row[0]).strip()[:4]) not in vap: vap[int(str(row[0]).strip()[:4])] = (float(row[1]), float(row[2]), float(row[3]) if row[3] not in (None, 'NA', '(NA)') and str(row[3]).replace('.', '').isdigit() else None)
rows9 = list(openpyxl.load_workbook(sys.argv[4], read_only=True, data_only=True).worksheets[0].iter_rows(values_only=True))
hdr = [int(x) for x in rows9[3][1:] if x]; 
for i, y in enumerate(hdr): vap.setdefault(y, (float(rows9[6][1 + i]), float(rows9[8][1 + i]), None)) if y not in vap else None
to = {}
for y in sorted(set(yrs) | set(hb)):
    if y not in vap: continue
    votes = pres[y]['total_votes'] if y in pres else hb[y]['total_vote']
    to[y] = {'type': 'presidential' if y in pres else 'midterm', 'ballots_highest_office': votes, 'office': 'President' if y in pres else 'US House (sum of districts with reported votes)', 'cps_voting_age_pop_thousands': vap[y][0],
             'votes_per_vap_pct': round(100 * votes / (vap[y][0] * 1000), 1), 'cps_self_reported_voted_pct_of_vap': vap[y][1], 'cps_self_reported_voted_pct_of_citizens': vap[y][2]}
pm = [v['votes_per_vap_pct'] for v in to.values() if v['type'] == 'presidential']; mm = [v['votes_per_vap_pct'] for v in to.values() if v['type'] == 'midterm']
B['turnout'] = {'by_year': to, 'summary': {'presidential_mean_votes_per_vap': round(st.mean(pm), 1), 'midterm_mean_votes_per_vap': round(st.mean(mm), 1), 'midterm_to_presidential_ratio': round(st.mean(mm) / st.mean(pm), 3),
                'note': 'VAP = CPS civilian non-institutional population 18+ (includes non-citizens); House midterm ballots undercount turnout where unopposed winners have no reported vote. No 2022/2026 VAP in the cached CPS table A-1.'}}
# ---------- primaries (FEC 2020, 2022: PE winner indicator available)
F = rd('fec_congress_candidates_2002_2022.csv'); prim = {}
for y in ('2020', '2022'):
    for off in ('H', 'S'):
        I = collections.defaultdict(list)
        for r in F:
            if r['year'] == y and r['office'] == off and r['incumbent'] == '1' and r['term'] != 'unexpired' and r['combined_row'] != '1': I[(r['state'], r['district'], r['name'])].append(r)
        lost = [k for k, rs in I.items() if any(r['primary_votes'] or r['runoff_votes'] for r in rs) and not any(r['pe_winner'] == '1' for r in rs) and not any(r['general_votes'] or r['general_unopposed'] == '1' for r in rs)]
        unopp = [k for k, rs in I.items() if any(r['primary_unopposed'] == '1' for r in rs)]
        prim[y + off] = {'incumbents_listed': len(I), 'no_general_ballot_after_primary (defeat, death, resignation or withdrawal)': len(lost), 'who': ['%s-%s %s' % k for k in lost], 'primary_unopposed': len(unopp)}
PP = rd('fec_president_primaries_2004_2020.csv'); pp = {}
for y in sorted({r['year'] for r in PP}):
    for pc, labels in (('D', ('D', 'DEM', 'DFL')), ('R', ('R', 'REP'))):
        Y = [r for r in PP if r['year'] == y and r['party'].upper() in labels]
        pp[y + pc] = {'states_with_primary': len({r['state'] for r in Y}), 'votes': sum(int(r['votes']) for r in Y)}
B['primaries'] = {'congress_incumbents_fec': prim, 'presidential_primary_votes_fec': pp}
json.dump(B, open(S + '/benchmarks.json', 'w'), indent=1)
h = B['house']['summary']; s2 = B['senate']['summary']
print('HOUSE', json.dumps(h)); print('SENATE', json.dumps(s2)); print('MIDTERM', json.dumps(B['midterm']['summary_1946_2022']), json.dumps(B['midterm']['house_change_presidents_party_computed_1978_2022']))
print('PRES', json.dumps(B['president_states']['summary'])); print('COUNTY', json.dumps(co)); print('SPLIT', json.dumps(B['split_ticket']))
print('TURNOUT', json.dumps(B['turnout']['summary']), {y: v['votes_per_vap_pct'] for y, v in to.items()}); print('PRIM', json.dumps(prim), json.dumps(pp))
