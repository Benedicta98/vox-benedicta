// Applies the corrections of builder pack-fixes to the staged inputs. Always starts from <name>.before-fixes, so it can be repeated.
import fs from 'node:fs'; import path from 'node:path';
const U = '/tmp/claude-0/s/897627055868/scratchpad/us', S = path.join(U, 'stage');
const ok = (c, m) => { if (!c) throw new Error(m); };
const orig = (f) => { const p = path.join(S, f), b = p + '.before-fixes'; if (!fs.existsSync(b)) fs.copyFileSync(p, b); return fs.readFileSync(b, 'utf8'); };
const save = (f, t) => fs.writeFileSync(path.join(S, f), t);
// ---- 1. state_rules.json
{
  const f = 'state-rules-government/state_rules.json', raw = orig(f), J = JSON.parse(raw), G = J.states; let n = 0;
  const cell = (st, k, was, v, p, s, asof) => { const c = G[st][k]; ok(c && String(c.v) === was, `${st} ${k}: ${c?.v}`); G[st][k] = { v, p, s, asof, alt: [...(c.alt ?? []), { v: c.v, s: c.s[0] }] }; n++; };
  const L = (st, h, was, v, s = ['wptl', 'wpcmp']) => cell(st, `leg.${h}.term_limit`, was, v, 'confirmed', s, '2026');
  L('AR', 'upper', 'Two 4 year terms', '12 consecutive years in either house, combined', ['wptl', 'wpARGA', 'wsF']); L('AR', 'lower', 'Three terms', '12 consecutive years in either house, combined', ['wptl', 'wpARGA', 'wsF']);
  L('SD', 'upper', 'Two terms', 'Four consecutive terms', ['wptl', 'wpSDL', 'wsF']); L('SD', 'lower', 'Four terms', 'Four consecutive terms', ['wptl', 'wpSDL', 'wsF']);
  L('FL', 'upper', 'Two terms', 'Two consecutive terms'); L('FL', 'lower', 'Four terms', 'Four consecutive terms');
  L('LA', 'upper', 'Three terms', 'Three consecutive terms'); L('LA', 'lower', 'Three terms', 'Three consecutive terms');
  L('ME', 'upper', 'Four terms', 'Four consecutive terms', ['wsF', 'wptl', 'wpcmp']); L('ME', 'lower', 'Four terms', 'Four consecutive terms', ['wsF', 'wptl', 'wpcmp']);
  L('NE', 'upper', 'Two terms', 'Two consecutive terms'); L('OH', 'upper', 'Two terms', 'Two consecutive terms'); L('OH', 'lower', 'Four terms', 'Four consecutive terms');
  // the kind of the limit: yes = only uninterrupted service counts (or a sliding window), the member can return after a break; no = lifetime total
  const RET = { AZ: ['yes', 'wptl'], AR: ['yes', 'wptl'], CA: ['no', 'wptl'], CO: ['yes', 'wptl'], FL: ['yes', 'wptl'], LA: ['yes', 'wptl'], ME: ['yes', 'wptl'], MI: ['no', 'wptl'], MO: ['no', 'wptl'], MT: ['yes', 'wptl'], NE: ['yes', 'wptl'], NV: ['no', 'wsF'], ND: ['no', 'wptl'], OH: ['yes', 'wptl'], OK: ['no', 'wptl'], SD: ['yes', 'wptl'] };
  for (const [st, [v, s]] of Object.entries(RET)) { ok(!G[st]['leg.term_limit_return'], st); G[st]['leg.term_limit_return'] = { v, p: 'confirmed', s: s === 'wsF' ? ['wsF'] : ['wptl', 'wsF'], asof: '2026' }; n++; }
  cell('MP', 'exec.ag', 'not elected (GS)', 'elected', 'confirmed', ['wsF', 'wpMPAG'], '2026');
  cell('OR', 'exec.education', 'elected', 'not elected (the governor is superintendent; deputy appointed by the governor with Senate approval)', 'confirmed', ['wpORSPI'], '2026');
  cell('AS', 'leg.upper.election_pattern', 'all seats every two years (even years)', 'all seats together in presidential years (2024, 2028)', 'unverified', ['wsF'], '2026');
  save(f, JSON.stringify(J, null, 1) + (raw.endsWith("\n") ? "\n" : "")); console.log('state_rules cells', n);
}
// ---- 2. dated earlier values: key, unit, [from, to), value ('' = not documented), proof letter, sources
{
  const R = [], add = (key, st, from, to, value, proof, src) => R.push([key, st, from, to, value, proof, src].join(','));
  const size = (st, h, from, to, seats, dist, mmd, src, p = 'c', pd = p) => { add(`leg.${h}.seats`, st, from, to, seats, p, src); add(`leg.${h}.dist`, st, from, to, dist, pd, src); add(`leg.${h}.mmd`, st, from, to, mmd, pd, src); };
  size('NY', 'u', 0, '2003-01-01', 61, 61, '61x1', 'wsF'); size('NY', 'u', '2003-01-01', '2013-01-01', 62, 62, '62x1', 'wpNYS wsF');
  size('ND', 'u', 0, '2002-12-01', 49, 49, '49x1', 'wsF'); size('ND', 'l', 0, '2002-12-01', 98, 49, '49x2', 'wsF');
  add('leg.l.dist', 'ND', '2002-12-01', '2022-12-01', 47, 'u', 'wsF'); add('leg.l.mmd', 'ND', '2002-12-01', '2022-12-01', '47x2', 'u', 'wsF');
  size('RI', 'u', 0, '2003-01-07', 50, 50, '50x1', 'wsF'); size('RI', 'l', 0, '2003-01-07', 100, 100, '100x1', 'wsF');
  size('WY', 'u', 0, '2023-01-02', 30, 30, '30x1', 'bos21 wsF', 'o', 'c'); size('WY', 'l', 0, '2023-01-02', 60, 60, '60x1', 'bos21 wsF', 'o', 'c');
  const lim = (st, from, to, u, l, p, src) => { add('leg.limit.u', st, from, to, u, p, src); add('leg.limit.l', st, from, to, l, p, src); };
  lim('AR', '1992-11-03', '2014-11-04', 't2', 't3', 'c', 'wpARGA'); lim('AR', '2014-11-04', '2021-01-01', 'y16', 'y16', 'c', 'wpARGA wsF'); add('leg.limit.ret', 'AR', '1992-11-03', '2021-01-01', 0, 'c', 'wpARGA');
  lim('CA', 0, '2012-06-05', 't2', 't3', 'c', 'wptl'); lim('MI', 0, '2022-11-08', 't2', 't3', 'c', 'wptl'); lim('ND', 0, '2023-01-01', '0', '0', 'c', 'wptl wpNDS');
  lim('ID', 0, '2002', '', '', 'u', 'wptl wsF'); lim('UT', 0, '2003', '', '', 'u', 'wptl wsF'); lim('WY', 0, '2004', '', '', 'u', 'wsF'); lim('OR', 0, '2002', 't2', 't3', 'c', 'wsF');
  add('exec.edu', 'OR', 0, '2012-06-29', 'e', 'c', 'wpORSPI'); add('exec.ag', 'MP', 0, '2015-01-12', 'a', 'c', 'wsF');
  save('state-rules-government/dated_fixes.csv', 'key,st,from,to,value,proof,src\n' + R.join('\n') + '\n'); console.log('dated rows', R.length);
}
// ---- 3. governors
{
  const f = 'state-officials/governor_terms_reconciled.csv'; let t = orig(f); const rep = (a, b, k = 1) => { const c = t.split(a).length - 1; ok(c === k, `${a}: ${c}`); t = t.replaceAll(a, b); };
  rep('PR,Q2277878,Pedro Pierluisi,2019-08-02,2019-08-07,D,nga-person,', 'PR,Q2277878,Pedro Pierluisi,2019-08-02,2019-08-07,PNP,wp-list,');
  rep('PR,Q2277878,Pedro Pierluisi,2021-01-02,2025-01-02,D,nga-person,', 'PR,Q2277878,Pedro Pierluisi,2021-01-02,2025-01-02,PNP,wp-list,');
  rep('PR,Q16215793,Jenniffer González,2025-01-02,,R,nga-person,', 'PR,Q16215793,Jenniffer González,2025-01-02,,PNP,wp-list,');
  rep('AS,Q3672115,Lolo Letalu Matalasi Moliga,2013-01-03,2021-01-04,I,nga-person,,', 'AS,Q3672115,Lolo Letalu Matalasi Moliga,2013-01-03,2021-01-04,I,nga-person,2016:D,');
  rep('MP,Q939760,Benigno Fitial,2006-01-09,2013-02-20,R,nga-person,,', 'MP,Q939760,Benigno Fitial,2006-01-09,2013-02-20,O,wp-list,2011-01-05:R,');
  rep('MP,Q5367243,Eloy Inos,2013-02-20,2015-12-28,R,nga-person,,', 'MP,Q5367243,Eloy Inos,2013-02-20,2015-12-28,O,wp-list,2013-09:R,');
  rep('I,wd-person-dated,2024-01-01:R,', 'I,wd-person-dated,2024-12-23:R,'); rep('IPM,wd-person-dated,2000-01-01:IPM,', 'IPM,wd-person-dated,2000:IPM,');
  rep('I,wd-person-dated,2013-01-01:D,', 'I,wd-person-dated,2013:D,'); rep('D,wd-person-dated,2017-08-01:R,', 'D,wd-person-dated,2017-08:R,');
  save(f, t);
  const g = 'state-officials/governors_2026-12-30.csv'; t = orig(g);
  rep(',2019-12-10,2023-12-11,Q21572825,', ',2019-12-10,2023-12-12,Q21572825,'); rep(',2019-01-19,2019-01-19,Q58321685,', ',2019-01-19,2023-01-21,Q58321685,'); rep(',2020-01-14,2020-01-14,', ',2020-01-14,2024-01-09,');
  save(g, t); console.log('governors ok');
}
// ---- 4. seats up in November 2026 per chamber, from the cached Wikipedia table
{
  const W = path.join(U, 'raw/hist/legislatures/wikipedia/2026_United_States_state_legislative_elections@now'), t = fs.readFileSync(W + '.wikitext', 'utf8'), rev = JSON.parse(fs.readFileSync(W + '.meta.json', 'utf8')).revid;
  const i = t.indexOf('! Seats up'), seg = t.slice(i, t.indexOf('\n|}', i)), sp = JSON.parse(fs.readFileSync(path.join(S, 'spine.json'), 'utf8')).st, out = [];
  for (const r of seg.split(/\n\|-\s*/).slice(1)) {
    const m = /scope="row"\s*\|\s*\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/.exec(r); if (!m) continue; const st = sp.find((x) => x.name === m[1])?.usps; ok(st, m[1]);
    const c = r.split('\n').filter((x) => /^\|\s*\d/.test(x)).map((x) => +/^\|\s*(\d+)/.exec(x)[1]); ok(c.length === (st === 'NE' ? 4 : 8), st + ' ' + c);
    out.push([st, st === 'NE' ? 'unicameral' : 'upper', c[0], c[1], 'wp-' + rev]); if (st !== 'NE') out.push([st, 'lower', c[4], c[5], 'wp-' + rev]);
  }
  ok(out.length === 99, 'rows ' + out.length); save('state-officials/seats_up_2026.csv', 'st,chamber,up,total,source\n' + out.map((x) => x.join(',')).join('\n') + '\n'); console.log('seats up', out.reduce((a, x) => a + x[2], 0), 'of', out.reduce((a, x) => a + x[3], 0));
}
// ---- 5. birth years of the eight cabinet-rank holders (infobox of the article; fixed revisions)
{
  const D = path.join(U, 'raw/hist/fix/wikipedia'), N = { 'George Tenet': 'George_Tenet', 'Andy Card': 'Andrew_Card', 'Michael Hayden': 'Michael_Hayden_general_', 'Peter Orszag': 'Peter_R._Orszag', 'Reince Priebus': 'Reince_Priebus', 'Avril Haines': 'Avril_Haines', 'Ron Klain': 'Ron_Klain', 'Susie Wiles': 'Susie_Wiles' }, out = [];
  for (const [n, f] of Object.entries(N)) { const t = fs.readFileSync(`${D}/${f}@now.wikitext`, 'utf8'), m = /birth_date\s*=\s*\{\{birth date and age\s*\|(?:\s*m[fy]=y(?:es)?\s*\|)?\s*(\d{4})\|/i.exec(t); ok(m, n); out.push([n, m[1], JSON.parse(fs.readFileSync(`${D}/${f}@now.meta.json`, 'utf8')).revid]); }
  save('executive-courts-ec/cabinet_rank_persons.csv', 'name,born,wp_revision\n' + out.map((x) => x.join(',')).join('\n') + '\n'); console.log(out.map((x) => x.join(' ')).join('; '));
}
