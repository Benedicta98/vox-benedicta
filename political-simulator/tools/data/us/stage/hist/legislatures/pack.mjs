// node pack.mjs > pack.json : what the pack documents for the five start days (chamber sizes, governor party); read-only use of the facade
const D = await import('/home/user/vox-benedicta/political-simulator/src/usa/data.ts');
const day = (s) => Math.round(Date.parse(s + 'T00:00:00Z') / 86400000), o = { st: D.stAll().map((s) => ({ i: s.i, usps: s.usps, en: s.en, kind: s.kind })), days: {} };
for (const s of ['2001-01-21', '2009-01-21', '2017-01-21', '2021-01-21', '2025-01-21']) {
  const d = day(s); o.days[s] = o.st.map((x) => ({ u: D.ruleAt(x.i, 'leg.u.seats', d) ?? null, l: D.ruleAt(x.i, 'leg.l.seats', d) ?? null, gov: D.governorPartyAt(x.i, d) }));
}
o.rows = D.governorTerms().map((t, i) => ({ st: t.st, start: t.start, end: t.end, p: D.governorPartyOn?.(i, t.start) ?? '' }));
console.log(JSON.stringify(o));
