// Build stage/hist2/fiscal from the cached downloads. Every value carries evidence: [source id, regex that must match the raw file]. args: U
import fs from 'node:fs'; import path from 'node:path';
const U = process.argv[2], OUT = path.join(U, 'stage/hist2/fiscal'); fs.mkdirSync(OUT, { recursive: true });
const W = 'raw/hist2/wikipedia/fiscal/', C = 'raw/hist2/congress-gov/', N = 'raw/hist2/archives-laws/', H = 'raw/hist2/whitehouse/', O = 'stage/executive-courts-ec/omb_csv/';
const norm = (s) => s.replace(/<[^>]*>/g, ' ').replace(/&nbsp;|\u00a0/g, ' ').replace(/&#8220;|&#8221;/g, '"').replace(/\s+/g, ' ');
const wiki = (f) => JSON.parse(fs.readFileSync(path.join(U, W, f))), man = Object.fromEntries(fs.readFileSync(path.join(U, W, 'manifest.csv'), 'utf8').trim().split('\n').slice(1).map((l) => { const m = /^([^,]+),(?:"[^"]*"|[^,]*),(\d+),/.exec(l); return [m[1], m[2]]; }));
// id -> [grade, file, url, licence, used for]
const PD = 'U.S. Government work (public domain)', CC = 'CC BY-SA 4.0 (facts only)', NA = 'https://www.archives.gov/';
const SRC = {};
const nara = { ofr105a: ['105-first-session.txt', 'files/federal-register/laws/past/105-first-session.txt'], ofr106b: ['106-second-session.txt', 'files/federal-register/laws/past/106-second-session.txt'], ofr110b: ['110-second-session.txt', 'files/federal-register/laws/past/110-second-session.txt'], ofr111a: ['111-first-session.txt', 'files/federal-register/laws/past/111-first-session.txt'], ofr114a: ['114-first-session.txt', 'files/federal-register/laws/114-first-session.txt'], ofr114b: ['114-second-session.txt', 'files/federal-register/laws/114-second-session.txt'], ofr115a: ['115-first-session.txt', 'files/federal-register/laws/115-first-session.txt'], ofr116a: ['116-first-session.txt', 'files/federal-register/laws/116-first-session.txt'], ofr116b: ['116-second-session.txt', 'files/federal-register/laws/116-second-session.txt'], ofr118a: ['118-first-session', 'federal-register/laws/118-first-session'], ofr118b: ['118-second-session', 'federal-register/laws/118-second-session'], ofr119a: ['119-first-session', 'federal-register/laws/119-first-session'], ofr119b: ['current.html', 'federal-register/laws/current.html'] };
for (const [k, [f, u]] of Object.entries(nara)) SRC[k] = ['o', N + f, NA + u, PD, 'public law number, bill number, title, date enacted'];
for (const [k, b] of Object.entries({ cg4577: '106/hr/4577', cg2638: '110/hr/2638', cg1314: '114/hr/1314', cg2028: '114/hr/2028', cg3877: '116/hr/3877', cg133: '116/hr/133', cg10545: '118/hr/10545', cg1520: '119/hr/1520' })) SRC[k] = ['o', C + 'bill_' + b.replaceAll('/', '_') + '_summaries.json', `https://api.congress.gov/v3/bill/${b}/summaries`, PD, 'what the law provides, expiry dates'];
for (const [k, f] of Object.entries({ wpDebt: 'History_of_the_United_States_debt_ceiling.json', wpApp: 'Appropriations_bill_United_States_.json', wpCr: 'Continuing_resolution.json', wpA106: 'List_of_acts_of_the_106th_United_States_Congress.json', wpA110: 'List_of_acts_of_the_110th_United_States_Congress.json', wpA114: 'List_of_acts_of_the_114th_United_States_Congress.json', wpA116: 'List_of_acts_of_the_116th_United_States_Congress.json', wpA118: 'List_of_acts_of_the_118th_United_States_Congress.json', wpA119: 'List_of_acts_of_the_119th_United_States_Congress.json', wpB09: '2009_United_States_federal_budget.json', wpB17: '2017_United_States_federal_budget.json', wpB21: '2021_United_States_federal_budget.json', wpB25: '2025_United_States_federal_budget.json', wpHAC: 'United_States_House_Committee_on_Appropriations.json', wpGap: 'List_of_United_States_federal_funding_gaps.json', wpFRA: '2023_United_States_debt-ceiling_crisis.json', wpBBA97: 'Balanced_Budget_Act_of_1997.json' })) SRC[k] = ['t', W + f, `https://en.wikipedia.org/w/index.php?oldid=${man[f]}`, CC, 'cross-check of dates, expiry and limits'];
SRC.omb73 = ['o', O + 'hist07z3.csv', 'https://www.whitehouse.gov/wp-content/uploads/2026/04/hist07z3_fy2027.xlsx', PD, 'statutory debt limit: statute, date, amount, suspension'];
SRC.omb72 = ['o', O + 'hist07z2.csv', 'https://www.whitehouse.gov/wp-content/uploads/2026/04/hist07z2_fy2027.xlsx', PD, 'debt subject to limit at the end of each fiscal year'];
SRC.ap11 = ['o', 'tmp/hist2/fiscal/ap11.txt', 'https://www.whitehouse.gov/wp-content/uploads/2026/04/ap_11_borrowing_fy2027.pdf', PD, 'debt subject to limit on 2025-01-02 and 2025-09-30; extraordinary measures in 2025'];
SRC.wh1520 = ['o', H + 'hr1520.html', 'https://www.whitehouse.gov/briefings-statements/2026/12/congressional-bill-h-r-1520-signed-into-law/', PD, 'signing date and expiry of P.L. 119-163'];
const cache = {}, text = (id) => cache[id] ??= (() => { const f = path.join(U, SRC[id][1]); return norm(SRC[id][1].startsWith(W) ? wiki(path.basename(f)).text : SRC[id][1].startsWith(C) ? JSON.parse(fs.readFileSync(f)).summaries.map((s) => s.text).join(' ') : fs.readFileSync(f, SRC[id][1].endsWith('.txt') && id !== 'ap11' ? 'latin1' : 'utf8')); })();
let nEv = 0; const used = new Set(), bad = [];
const check = (id, re) => { nEv++; used.add(id); if (!SRC[id]) throw new Error('source ' + id); if (!re.test(text(id))) bad.push(`${id}: ${re}`); };
const q = (s) => { s = String(s ?? ''); return /[",\n]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s; };
const write = (f, head, rows) => { fs.writeFileSync(path.join(OUT, f), head.join(',') + '\n' + rows.map((r) => r.map(q).join(',') + '\n').join('')); console.log(f, rows.length); };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'June?', 'July?', 'Aug', 'Sept?', 'Oct', 'Nov', 'Dec'], esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const ofrDate = (d) => { const [y, m, x] = d.split('-').map(Number); return `${MON[m - 1]}\\.? 0?${x}, ${y}`; };
const long = (d) => { const [y, m, x] = d.split('-').map(Number); return `${FULL[m - 1]} ${x}, ${y}`; };

// ---------------------------------------------------------------- laws
// pl, bill, title, enacted, kind, starts, provides, expiry, officialSrc, wikiSrc, extra evidence [[id, re, note]]
const L = [
  ['105-33', 'H.R. 2015', 'Balanced Budget Act of 1997', '1997-08-05', 'debt_limit', '2001', 'raised debt limit to $5,950 billion', '', 'ofr105a', 'wpDebt', [['omb73', /111 Stat\. 648,"August 5, 1997",Increased the debt limit to,5950\.0/]], 'August 5, 1997 \\| align="right" \\| 5,950 .{0,60}uspl\\|105\\|33'],
  ['106-246', 'H.R. 4425', 'Making appropriations for military construction, family housing, and base realignment and closure', '2000-07-13', 'regular', '2001', 'full-year FY2001 military construction', '2001-09-30', 'ofr106b', 'wpA106', []],
  ['106-259', 'H.R. 4576', 'Department of Defense Appropriations Act, 2001', '2000-08-09', 'regular', '2001', 'full-year FY2001 defense', '2001-09-30', 'ofr106b', 'wpA106', []],
  ['106-291', 'H.R. 4578', 'Department of the Interior and Related Agencies Appropriations Act, 2001', '2000-10-11', 'regular', '2001', 'full-year FY2001 interior', '2001-09-30', 'ofr106b', 'wpA106', []],
  ['106-346', 'H.R. 4475', 'Making appropriations for the Department of Transportation and related agencies', '2000-10-23', 'regular', '2001', 'full-year FY2001 transportation', '2001-09-30', 'ofr106b', 'wpA106', []],
  ['106-377', 'H.R. 4635', 'Making appropriations for the Departments of Veterans Affairs and Housing and Urban Development', '2000-10-27', 'regular', '2001', 'full-year FY2001 veterans, housing; energy and water', '2001-09-30', 'ofr106b', 'wpA106', [['wpA106', /Energy and Water Development Appropriations Act, 2001.{0,520}Similar provisions enacted in \{\{USStat\|114\|1441\}\}, \{\{USPL\|106\|377\}\}/]]],
  ['106-387', 'H.R. 4461', 'Making appropriations for Agriculture, Rural Development, Food and Drug Administration, and Related Agencies', '2000-10-28', 'regular', '2001', 'full-year FY2001 agriculture', '2001-09-30', 'ofr106b', 'wpA106', []],
  ['106-429', 'H.R. 4811', 'Making appropriations for foreign operations, export financing, and related programs', '2000-11-06', 'regular', '2001', 'full-year FY2001 foreign operations', '2001-09-30', 'ofr106b', 'wpA106', []],
  ['106-522', 'H.R. 5633', 'District of Columbia Appropriations Act, 2001', '2000-11-22', 'regular', '2001', 'full-year FY2001 District of Columbia', '2001-09-30', 'ofr106b', 'wpA106', []],
  ['106-543', 'H.J. Res. 133', 'Making further continuing appropriations for the fiscal year 2001, and for other purposes', '2000-12-15', 'cr', '2001', 'last FY2001 stopgap; superseded before start day', '', 'ofr106b', 'wpA106', [['wpCr', /2001 \(21st\): \{\{USPL\|106\|543\}\}/]]],
  ['106-553', 'H.R. 4942', 'Making appropriations for the government of the District of Columbia', '2000-12-21', 'regular', '2001', 'full-year FY2001 commerce, justice, state, judiciary', '2001-09-30', 'ofr106b', 'wpA106', [['wpA106', /106-553\|106-553.{0,900}Departments of Commerce, Justice, and State, the Judiciary, and Related Agencies Appropriations Act, 2001/]]],
  ['106-554', 'H.R. 4577', 'Consolidated Appropriations Act, 2001', '2000-12-21', 'omnibus', '2001', 'last three FY2001 regular acts, full year', '2001-09-30', 'ofr106b', 'wpA106', [['cg4577', /H\.R\. 5656 \(Departments of Labor.{0,200}H\.R\. 5657 \(Legislative Branch.{0,120}H\.R\. 5658 \(Treasury and General Government/]]],
  ['110-329', 'H.R. 2638', 'Consolidated Security, Disaster Assistance, and Continuing Appropriations Act, 2009', '2008-09-30', 'cr+regular', '2009', 'three full-year acts; stopgap for nine others', '2009-03-06', 'ofr110b', 'wpA110', [['cg2638', /earliest of: \(1\) enactment of an appropriation.{0,300}\(3\) March 6, 2009/], ['cg2638', /Department of Defense Appropriations Act, 2009/], ['cg2638', /Department of Homeland Security Appropriations Act, 2009/], ['cg2638', /Military Construction and Veterans Affairs and Related Agencies Appropriations Act, 2009/], ['cg2638', /\(1\) the Agriculture.{0,1300}\(9\) the Transportation, Housing and Urban Development, and Related Agencies Appropriations Act, 2008/]]],
  ['110-343', 'H.R. 1424', 'To provide authority for the Federal Government to purchase and insure certain types of troubled assets', '2008-10-03', 'debt_limit', '2009', 'raised debt limit to $11,315 billion', '', 'ofr110b', 'wpA110', [['omb73', /122 Stat\. 3790,"October 3, 2008",Increased the debt limit to,11315\.0/], ['wpDebt', /October 3, 2008 \| align="right" \| 11,315/]]],
  ['114-74', 'H.R. 1314', 'Bipartisan Budget Act of 2015', '2015-11-02', 'debt_limit', '2017', 'suspended debt limit through 15 March 2017', '2017-03-15', 'ofr114a', 'wpA114', [['cg1314', /The public debt limit is suspended through March 15, 2017/], ['omb73', /129 Stat\. 620,"November 2, 2015","Suspended the existing debt limit from November 2, 2015, through March 15, 2017/]]],
  ['114-223', 'H.R. 5325', 'Continuing Appropriations and Military Construction, Veterans Affairs, and Related Agencies Appropriations Act, 2017, and Zika Response and Preparedness Act', '2016-09-29', 'cr+regular', '2017', 'full-year military construction and veterans; first stopgap', '2016-12-09', 'ofr114b', 'wpA114', [['cg2028', /existing CR expires on December 9, 2016/], ['cg2028', /The Military Construction, Veterans Affairs, and Related Agencies Appropriations Act, 2017 was enacted earlier this year/]]],
  ['114-254', 'H.R. 2028', 'Further Continuing and Security Assistance Appropriations Act, 2017', '2016-12-10', 'cr', '2017', 'stopgap for the eleven other FY2017 acts', '2017-04-28', 'ofr114b', 'wpA114', [['cg2028', /through the earlier of April 28, 2017/], ['wpApp', /Dec 10, 2016 \| ?Apr 28, 2017/]]],
  ['116-37', 'H.R. 3877', 'Bipartisan Budget Act of 2019', '2019-08-02', 'debt_limit', '2021', 'suspended debt limit through 31 July 2021', '2021-07-31', 'ofr116a', 'wpA116', [['cg3877', /suspends the public debt limit through July 31, 2021/], ['omb73', /"August 2, 2019","Suspended the existing debt limit from August 2, 2019, through July 31, 2021/]]],
  ['116-159', 'H.R. 8337', 'Continuing Appropriations Act, 2021 and Other Extensions Act', '2020-10-01', 'cr', '2021', 'first FY2021 stopgap; superseded before start day', '2020-12-11', 'ofr116b', 'wpA116', [['wpApp', /Oct 1, 2020 \| ?Dec 11, 2020/]]],
  ['116-215', 'H.R. 8900', 'Further Continuing Appropriations Act, 2021, and Other Extensions Act', '2020-12-11', 'cr', '2021', 'second FY2021 stopgap; superseded before start day', '2020-12-18', 'ofr116b', 'wpA116', [['wpApp', /Dec 12, 2020 \| ?Dec 18, 2020/]]],
  ['116-225', 'H.J. Res. 107', 'Further Additional Continuing Appropriations Act, 2021', '2020-12-18', 'cr', '2021', 'third FY2021 stopgap; superseded before start day', '2020-12-20', 'ofr116b', 'wpA116', [['wpB21', /another two days through December 20/]]],
  ['116-226', 'H.J. Res. 110', 'Extension of Continuing Appropriations Act, 2021', '2020-12-20', 'cr', '2021', 'fourth FY2021 stopgap; superseded before start day', '2020-12-21', 'ofr116b', '', [['wpB21', /a third by one day through December 21/]]],
  ['116-246', 'H.R. 1520', 'Further Extension of Continuing Appropriations Act, 2021', '2020-12-22', 'cr', '2021', 'fifth FY2021 stopgap; superseded before start day', '2020-12-28', 'ofr116b', 'wpA116', [['wpB21', /a final one by seven days until December 28/]]],
  ['116-260', 'H.R. 133', 'Consolidated Appropriations Act, 2021', '2020-12-27', 'omnibus', '2021', 'all twelve FY2021 regular acts, full year', '2021-09-30', 'ofr116b', 'wpA116', 'ABCDEFGHIJKL'.split('').map((d) => ['cg133', new RegExp(`DIVISION ${d}--[A-Z, -]{3,110}APPROPRIATIONS ACT, 2021`)])],
  ['118-5', 'H.R. 3746', 'Fiscal Responsibility Act of 2023', '2023-06-03', 'debt_limit', '2025', 'suspended debt limit through 1 January 2025; then reset', '2025-01-01', 'ofr118a', 'wpDebt', [['omb73', /137 Stat\. 48,"June 3, 2023","Suspended the existing debt limit from June 3, 2023, through January 1, 2025/], ['ap11', /raised the debt limit on January 2, 2025, by \$4,723 billion, to \$36,104 billion/], ['wpFRA', /debt limit is suspended until January 1, 2025/]], 'June 3, 2023 \\| align="right" \\| Suspended'],
  ['118-83', 'H.R. 9747', 'Continuing Appropriations and Extensions Act, 2025', '2024-09-26', 'cr', '2025', 'first FY2025 stopgap; superseded before start day', '2024-12-20', 'ofr118b', 'wpA118', [['cg10545', /existing CR expires on December 20, 2024/], ['wpApp', /Sep 26, 2024 \| ?Dec 20, 2024/]]],
  ['118-158', 'H.R. 10545', 'American Relief Act, 2025', '2024-12-21', 'cr', '2025', 'stopgap for all twelve FY2025 acts; disaster relief', '2025-03-14', 'ofr118b', 'wpA118', [['cg10545', /through the earlier of March 14, 2025, or the enactment/], ['wpApp', /Dec 21, 2024 \| ?Mar 14, 2025/]]],
  ['119-21', 'H.R. 1', 'To provide for reconciliation pursuant to title II of H. Con. Res. 14', '2025-07-04', 'debt_limit', '2027', 'raised debt limit to $41,104 billion', '', 'ofr119a', 'wpA119', [['omb73', /139 Stat\. 332,"July 4, 2025",Increased to debt limit to,41104\.0/], ['ap11', /July 4, 2025, increased the debt limit to \$41,104 billion/], ['wpDebt', /July 4, 2025 \| align="right" \| 41,100/]]],
  ['119-103', 'H.R. 6500', 'Continuing Appropriations and Extensions Act, 2027', '2026-09-02', 'cr', '2027', 'first FY2027 stopgap; superseded before start day', '2026-12-11', 'ofr119b', 'wpA119', [['cg1520', /existing CR expires on December 11, 2026/], ['wpApp', /Oct 1, 2026 \| ?Dec 11, 2026/]]],
  ['119-163', 'H.R. 1520', 'Further Continuing Appropriations, Legislative Branch, Military Construction and Veterans Affairs, and Extensions Act, 2027', '2026-12-12', 'cr+regular', '2027', 'two full-year acts; stopgap for all others', '2027-03-19', 'ofr119b', 'wpA119', [['wh1520', /December 12, 2026, the President signed into law: H\.R\. 1520/], ['wh1520', /continuing Fiscal Year 2027 appropriations to other Federal agencies through March 19, 2027/], ['cg1520', /through the earlier of March 19, 2027/], ['wpApp', /Dec 12, 2026 \| ?Mar 19, 2027/]]],
];
const wpDate = { 'wpA106': (d) => long(d), 'wpA110': (d) => long(d), 'wpA114': (d) => long(d), 'wpA116': (d) => long(d), 'wpA118': (d) => { const [y, m, x] = d.split('-').map(Number); return `${MON[m - 1]}\\.? ${x}, ${y}`; }, 'wpA119': (d) => long(d) };
const lawRows = L.map(([pl, bill, title, en, kind, start, prov, exp, os, ws, ev, wre]) => {
  const html = !SRC[os][1].endsWith('.txt'), num = bill.replace(/\D+/g, ''), key = title.slice(0, 60).split(' ').map(esc).join(' ');
  check(os, html ? new RegExp(`${pl} ${esc(bill)} ${key}.{0,160}${ofrDate(en)}`) : new RegExp(`(?:Res\\.|RES\\.|R\\.) 0*${num} ?/ ?(?:P\\.L\\.|Public Law) ${pl}\\b.{0,20}${key}[^/]{0,560}\\(${ofrDate(en)};`, 'i'));
  if (ws) check(ws, wre ? new RegExp(wre) : new RegExp(`${pl.replace('-', '[-|]')}\\D{1,4}[^0-9]{0,30}.{0,40}${wpDate[ws](en)}`));
  for (const [i, r] of ev) check(i, r);
  // the staged expiry must itself occur in the evidence patterns (full-year acts: the fiscal year end)
  if (exp && /cr|debt/.test(kind)) { const [y, m, x] = exp.split('-').map(Number), forms = [`${FULL[m - 1]} ${x}`, `${FULL[m - 1].slice(0, 3)} ${x}, ${y}`]; if (!ev.some((e) => forms.some((f) => e[1].source.includes(f)))) bad.push(`expiry not in evidence ${pl} ${exp}`); }
  if (prov.split(' ').length > 10) throw new Error('long: ' + prov);
  const srcs = [...new Set([os, ws, ...ev.map((e) => e[0])].filter(Boolean))];
  return [pl, bill, title, en, kind, start, prov, exp, !exp ? '' : /^116-(159|215|225|226|246)$/.test(pl) ? 't' : /^(regular|omnibus)$/.test(kind) ? 'd' : 'o', 'o', srcs.join(';'), ws ? '' : 'conflict'];
});
write('fiscal_laws.csv', ['pl', 'bill', 'title', 'enacted', 'kind', 'start', 'provides', 'expires', 'expires_grade', 'grade', 'sources', 'flag'], lawRows);
const law = Object.fromEntries(L.map((l) => [l[0], l]));

// ---------------------------------------------------------------- the state on each start day
const D = {
  2001: { d0: '2001-01-21', cg: 107, fy: 2001, tot: 13, enacted: 13, fund: 'ok', full: '106-554', ncr: 21, lim: 5950, dpl: '105-33', eff: '1997-08-05', sub: 5591.625, asof: '2000-09-30', em: 'u' },
  2009: { d0: '2009-01-21', cg: 111, fy: 2009, tot: 12, enacted: 3, fund: 'cr', cr: '110-329', ncr: 1, lim: 11315, dpl: '110-343', eff: '2008-10-03', sub: 9959.85, asof: '2008-09-30', em: 'u' },
  2017: { d0: '2017-01-21', cg: 115, fy: 2017, tot: 12, enacted: 1, fund: 'cr', cr: '114-254', fypl: '114-223', ncr: 2, susp: '2017-03-15', dpl: '114-74', eff: '2015-11-02', sub: 19538.456, asof: '2016-09-30', em: 'u' },
  2021: { d0: '2021-01-21', cg: 117, fy: 2021, tot: 12, enacted: 12, fund: 'ok', full: '116-260', ncr: 5, susp: '2021-07-31', dpl: '116-37', eff: '2019-08-02', sub: 26920.38, asof: '2020-09-30', em: 'u' },
  2025: { d0: '2025-01-21', cg: 119, fy: 2025, tot: 12, enacted: 0, fund: 'cr', cr: '118-158', ncr: 2, lim: 36104, dpl: '118-5', eff: '2025-01-02', sub: 36104, asof: '2025-01-02', em: 'y' },
  2027: { d0: '2027-01-01', cg: 119, fy: 2027, tot: 12, enacted: 2, fund: 'cr', cr: '119-163', ncr: 2, lim: 41104, dpl: '119-21', eff: '2025-07-04', sub: 37526.321, asof: '2025-09-30', em: 'u' },
};
// count continuing resolutions enacted for the fiscal year before d0 from the official lists
const ofr = fs.readFileSync(path.join(U, 'tmp/hist2/fiscal/ofr_laws.csv'), 'utf8');
if ((ofr.match(/^106-\d+,.*continuing appropriations for the fiscal year 2001/gm) ?? []).length !== 21) bad.push('FY2001 CR count');
for (const [d, n] of [['2001', 9]]) if (L.filter((l) => l[5] === d && l[4] === 'regular').length !== n) bad.push('regular acts ' + d);
const cells = []; const cell = (s, field, value, grade, srcs, flag = '') => cells.push([s, field, value, grade, srcs, flag]);
const ev = (id, re) => { check(id, re); return id; };
for (const [s, x] of Object.entries(D)) {
  const two = (pl) => law[pl][8] + ';' + (law[pl][9] || law[pl][10][0]?.[0]);
  const appSrc = { 2001: ['d', 'ofr106b;wpA106;cg4577', 'count_of_acts'], 2009: ['o', 'cg2638;' + ev('wpB09', /Final funding for the \[\[United States Department of Defense.{0,600}was enacted on September 30, 2008/), ''], 2017: ['o', 'cg2028;' + ev('wpB17', /Funding for military construction.{0,140}was enacted on September 29, 2016/), ''], 2021: ['o', 'cg133;' + ev('wpB21', /final funding package was passed as a.{0,120}December 27, 2020/), ''], 2025: ['d', 'ofr118b;ofr119a;cg10545;' + ev('wpB25', /extended the \[\[2024 United States federal budget\|2024 budget\]\] for the whole 2025 fiscal year/), 'no_act_in_official_lists'], 2027: ['o', 'cg1520;wh1520;wpA119', ''] }[s];
  const totSrc = { 2001: ['d', 'ofr106b;wpA106;cg4577', 'count_of_acts'], 2009: ['o', 'cg2638;' + ev('wpHAC', /In 2007, the number of subcommittees was increased to 12/), ''], 2017: ['o', 'cg2028;wpApp', ''], 2021: ['o', 'cg133;wpB21', ''], 2025: ['t', ev('wpApp', /Regular appropriations bills are the twelve standard bills/) + ';wpHAC', ''], 2027: ['t', 'wpApp;wpHAC', ''] }[s];
  if (s === '2025') { // no regular FY2025 act among the public laws enacted up to d0
    const t = text('ofr118b') + ' ' + text('ofr119a'); for (const m of t.matchAll(/(\d+-\d+) (?:H\.|S\.)[^$]{0,40}?([A-Z][^$]{0,200}Appropriations Act, 2025|[^$]{0,200}fiscal year ending September 30, 2025)/g)) bad.push('FY2025 regular act? ' + m[0]); }
  cell(s, 'd0', x.d0, 'o', 'brief'); cell(s, 'congress', x.cg, 'o', 'pack'); cell(s, 'fy', x.fy, 'o', 'brief');
  cell(s, 'regular_total', x.tot, totSrc[0], totSrc[1], totSrc[2]); cell(s, 'regular_enacted', x.enacted, appSrc[0], appSrc[1], appSrc[2]);
  cell(s, 'fund_status', x.fund, 'o', x.cr ? two(x.cr) : two(x.full));
  cell(s, 'crs_enacted_fy', x.ncr, 'o', { 2001: 'ofr106b;wpCr', 2009: 'ofr110b;wpCr', 2017: 'ofr114b;wpApp', 2021: 'ofr116b;' + ev('wpB21', /series of five temporary/), 2025: 'ofr118b;wpApp', 2027: 'ofr119b;wpApp' }[s]);
  if (x.cr) { const l = law[x.cr]; cell(s, 'cr_pl', x.cr, 'o', two(x.cr)); cell(s, 'cr_enacted', l[3], 'o', two(x.cr));
    cell(s, 'cr_until', l[7], 'o', { 2009: 'cg2638', 2017: 'cg2028;wpApp', 2025: 'cg10545;wpApp', 2027: 'wh1520;cg1520;wpApp' }[s], s === '2009' ? 'single_source' : '');
    if (!(l[3] <= x.d0 && l[7] >= x.d0)) bad.push('CR dates ' + s); }
  if (x.full) { cell(s, 'full_year_pl', x.full, 'o', two(x.full)); cell(s, 'full_year_enacted', law[x.full][3], 'o', two(x.full)); if (law[x.full][3] > x.d0) bad.push('full ' + s); }
  const wdebt = { 2001: 'wpDebt', 2009: 'wpDebt', 2017: ev('wpDebt', /Suspended.{0,300}\{\{uspl\|114\|74\}\}/) && ev('wpB17', /suspend the \[\[United States debt ceiling\|debt limit\]\] until March 15, 2017/), 2021: ev('wpDebt', /August 2, 2019 \| align="right" \| Suspended/), 2025: ev('wpDebt', /January 2, 2025 \| align="right" \| 36,100/), 2027: 'wpDebt' }[s], ds = { 2017: 'omb73;cg1314;' + wdebt, 2021: 'omb73;cg3877;' + wdebt, 2025: 'omb73;ap11;' + wdebt }[s] ?? 'omb73;' + wdebt;
  cell(s, 'debt_status', x.susp ? 'suspended' : 'limit', 'o', ds); if (x.lim) cell(s, 'debt_limit_bn', x.lim, 'o', ds);
  if (x.susp) { cell(s, 'debt_susp_until', x.susp, 'o', ds); if (x.susp < x.d0) bad.push('susp ' + s); }
  cell(s, 'debt_pl', x.dpl, 'o', { 2001: 'ofr105a;wpDebt', 2009: 'ofr110b;wpDebt', 2017: 'cg1314;wpDebt', 2021: 'cg3877;wpDebt', 2025: 'ap11;wpFRA', 2027: 'ap11;wpDebt' }[s]); cell(s, 'debt_effective', x.eff, 'o', ds, s === '2017' ? 'conflict' : '');
  const fyEnd = { 2001: [2000, 5591625], 2009: [2008, 9959850], 2017: [2016, 19538456], 2021: [2020, 26920380], 2027: [2025, 37526321] }[s];
  if (fyEnd && (fyEnd[1] / 1000 !== x.sub || `${fyEnd[0]}-09-30` !== x.asof)) bad.push('subject ' + s);
  if (fyEnd) ev('omb72', new RegExp(`(?:^|[, ])${fyEnd[0]},${fyEnd[1]}(?:\\D|$)`));
  cell(s, 'debt_subject_bn', x.sub, 'o', s === '2025' ? 'ap11;omb73' : s === '2027' ? 'omb72;' + ev('ap11', /37,526\.3/) : 'omb72', s === '2025' || s === '2027' ? 'same_publisher' : 'single_source;fiscal_year_end');
  cell(s, 'debt_subject_asof', x.asof, 'o', s === '2025' ? 'ap11' : 'omb72', 'single_source'); if (x.asof > x.d0) bad.push('asof ' + s);
  if (x.em === 'y') cell(s, 'extraordinary_measures', 'u', 'u', ev('ap11', /Treasury used these extraordinary measures in 2025, from the January 2025 reaching of the then-debt limit until the debt limit was increased in July 2025/), 'unverified;source_says_from_january_2025_until_july_2025_without_a_day'); else cell(s, 'extraordinary_measures', 'u', 'u', '', 'not_documented');
}
write('fiscal_cells.csv', ['start', 'field', 'value', 'grade', 'sources', 'flag'], cells);
const F = ['d0', 'congress', 'fy', 'regular_total', 'regular_enacted', 'fund_status', 'cr_pl', 'cr_enacted', 'cr_until', 'full_year_pl', 'full_year_enacted', 'crs_enacted_fy', 'debt_status', 'debt_limit_bn', 'debt_susp_until', 'debt_pl', 'debt_effective', 'debt_subject_bn', 'debt_subject_asof', 'extraordinary_measures'];
const get = (s, f) => cells.find((c) => c[0] === s && c[1] === f);
write('fiscal.csv', ['start', ...F, 'grades', 'sources', 'flags'], Object.keys(D).map((s) => { const r = cells.filter((c) => c[0] === s); return [s, ...F.map((f) => get(s, f)?.[2] ?? ''), [...'odctu'].filter((g) => r.some((c) => c[3] === g)).join(''), [...new Set(r.flatMap((c) => c[4].split(';')).filter((v) => SRC[v]))].join(';'), r.filter((c) => c[5]).map((c) => c[1] + ':' + c[5].replaceAll(';', '+')).join(';')]; }));
// ---------------------------------------------------------------- pending, conflicts, coverage, sources
const pend = [];
for (const [s, x] of Object.entries(D)) {
  const add = (kind, last, pl, grade, src, flag = '') => { if (!(law[pl][3] <= x.d0 && last > x.d0)) bad.push(`pending ${s} ${kind}`); const n = new Date(last + 'T00:00Z'); n.setUTCDate(n.getUTCDate() + 1); pend.push([s, x.d0, kind, last, n.toISOString().slice(0, 10), pl, law[pl][3], grade, src, flag]); };
  if (x.cr) add('cr_expiry', law[x.cr][7], x.cr, 'o', get(s, 'cr_until')[4], get(s, 'cr_until')[5]);
  if (x.susp) add('debt_suspension_end', x.susp, x.dpl, 'o', get(s, 'debt_susp_until')[4]);
  add('fiscal_year_end', `${x.fy}-09-30`, x.full ?? x.fypl ?? x.cr, 'd', x.full ? get(s, 'full_year_pl')[4] : get(s, 'fund_status')[4], x.full ? 'whole_government' : x.enacted ? 'only_full_year_acts' : 'no_full_year_act');
}
write('pending.csv', ['start', 'd0', 'kind', 'last_day', 'first_day_after', 'pl', 'decided', 'grade', 'sources', 'flag'], pend.filter((p) => p[9] !== 'no_full_year_act'));
ev('wpA116', /116-226\|116-226\]\] \| \{\{dts\|December 18, 2020/); ev('wpDebt', /October 30, 2015 \| align="right" \| Suspended/); ev('wpB25', /American Relief Act, 2025'' \(\{\{USBill\|118\|HR\|10445\}\}, \{\{US public law\|118\|158/); ev('wpGap', /causing a short funding gap of less than an hour/); ev('wpGap', /causing a funding gap for part of the day on December 21/);
write('conflicts.csv', ['start', 'item', 'chosen', 'chosen_source', 'other', 'other_source', 'reason'], [
  ['2009', 'P.L. 110-329 date enacted', '2008-09-30', 'ofr110b;wpA110', '2008-09-27', 'cg2638 (actionDate of the enacted-law summary)', 'official_law_list_over_summary_metadata'],
  ['2017', 'P.L. 114-74 start of debt limit suspension', '2015-11-02', 'omb73;ofr114a', '2015-10-30', 'wpDebt', 'official_over_tertiary'],
  ['2021', 'P.L. 116-226 date enacted', '2020-12-20', 'ofr116b', '2020-12-18', 'wpA116', 'official_over_tertiary'],
  ['2021', 'funding gaps in FY2021 before d0', '0', 'pack fundingGaps() (CRS RS20348)', '2 (2020-10-01; 2020-12-22; each under a day, no shutdown)', 'wpGap', 'pack_table_kept'],
  ['2025', 'P.L. 118-158 bill number', 'H.R. 10545', 'ofr118b;cg10545;wpA118', 'H.R. 10445', 'wpB25', 'official_over_tertiary'],
  ['2025', 'extraordinary measures in use on d0', 'u', '', 'y (used from the January 2025 reaching of the limit until July 2025; no day given)', 'ap11', 'day_of_start_not_documented'],
  ['2025', 'funding gaps in FY2025 before d0', '0', 'pack fundingGaps() (CRS RS20348)', '1 (2024-12-21; part of a day, no shutdown)', 'wpGap', 'pack_table_kept'],
]);
const groups = { 2001: null };
const pub = (id) => id.startsWith('wp') ? 'wp' : id.startsWith('ofr') ? 'nara' : id.startsWith('cg') ? 'crs' : id === 'wh1520' ? 'wh' : 'omb';
const cov = Object.keys(D).map((s) => { const r = cells.filter((c) => c[0] === s && !['d0', 'congress', 'fy'].includes(c[1])); const k = r.map((c) => c[3] === 'u' ? 0 : new Set(c[4].split(';').map(pub)).size); return [s, r.length, k.filter((n) => n >= 2).length, k.filter((n) => n === 1).length, k.filter((n) => n === 0).length]; });
write('coverage.csv', ['start', 'cells_expected', 'two_sources', 'one_source', 'missing'], cov); for (const c of cov) console.log(' ', c.join(' '));
const sha = Object.fromEntries([...['raw/hist2/wikipedia/fiscal', 'raw/hist2/congress-gov'].flatMap((d) => fs.readFileSync(path.join(U, d, 'manifest.csv'), 'utf8').trim().split('\n').slice(1).map((l) => [d + '/' + l.split(',')[0], (/[0-9a-f]{64}/.exec(l) ?? [''])[0]]))]);
const { createHash } = await import('node:crypto');
write('sources.csv', ['id', 'grade', 'file', 'url', 'fetched', 'size', 'sha256', 'licence', 'used_for'], [...used].sort().map((id) => { const [g, f0, u, lic, use] = SRC[id], f = id === 'ap11' ? H + 'ap_11_borrowing_fy2027.pdf' : f0, b = fs.readFileSync(path.join(U, f)); return [id, g, f, u, id.startsWith('omb') ? '2026-12-30' : '2026-12-31', b.length, sha[f] ?? createHash('sha256').update(b).digest('hex'), lic, use]; }));
console.log('evidence checks', nEv, 'failed', bad.length); for (const b of bad) console.log('  FAIL', b);
process.exitCode = bad.length ? 1 : 0;
