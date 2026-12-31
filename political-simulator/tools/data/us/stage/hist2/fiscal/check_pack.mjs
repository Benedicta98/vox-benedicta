// Compare the staged rows with the pack (read-only import of the facade).
import fs from 'node:fs'; const U = process.argv[2], d = await import('/home/user/vox-benedicta/political-simulator/src/usa/data.ts');
const day = (s) => Math.round(Date.parse(s + 'T00:00Z') / 864e5), L = fs.readFileSync(U + '/stage/hist2/fiscal/fiscal_cells.csv', 'utf8').trim().split('\n').slice(1).map((l) => l.split(',')), g = (s, f) => L.find((r) => r[0] === s && r[1] === f)?.[2] ?? '';
let n = 0, bad = 0; const eq = (what, a, b) => { n++; const ok = String(a) === String(b); if (!ok) bad++; console.log(ok ? 'ok  ' : 'DIFF', what, a, b); };
for (const s of ['2001', '2009', '2017', '2021', '2025', '2027']) { const t = day(g(s, 'd0')), p = d.debtLimitAt(t);
  eq(s + ' suspended', g(s, 'debt_status') === 'suspended', p.suspended); eq(s + ' limit', g(s, 'debt_limit_bn'), p.limit ?? ''); eq(s + ' until', g(s, 'debt_susp_until') ? day(g(s, 'debt_susp_until')) : '', p.until ?? '');
  eq(s + ' lapse on d0', false, d.fundingGaps().some((x) => x.from !== null && x.from <= t && t < x.to));
  eq(s + ' gaps in the fiscal year before d0', 0, d.fundingGaps().filter((x) => x.fy === +g(s, 'fy') && (x.from === null || x.from < t)).length); }
const t = day('2027-01-01'); eq('2027 fund.fy', g('2027', 'fy'), d.fedRuleAt('fund.fy', t).v); eq('2027 fund.status', g('2027', 'fund_status'), d.fedRuleAt('fund.status', t).v); eq('2027 fund.until', g('2027', 'cr_until'), d.fedRuleAt('fund.until', t).v);
console.log('pack checks', n, 'different', bad); process.exitCode = bad ? 1 : 0;
