// Read-only export of the pack facts used by build.py. Usage: node pack_export.mjs <out.json>
import { writeFileSync } from 'node:fs';
const D = await import('/home/user/vox-benedicta/political-simulator/src/usa/data.ts');
const day = (s) => Math.round(Date.parse(s + 'T00:00:00Z') / 86400000);
const iso = (d) => (d == null ? '' : new Date(d * 86400000).toISOString().slice(0, 10));
const st = D.fedStates(), ter = ['DC', 'AS', 'GU', 'MP', 'PR', 'VI'];
const R = (x) => (typeof x === "object" ? x.row : x);
const P = (row) => { const p = D.fedPerson(row); return { row, name: p.name, bioguide: p.bioguide ?? '', key: D.realKey(row) }; };
const out = { posts: D.fedLeadPosts(), cab: D.fedCabPosts(), people: [], days: {}, spells: [], cabinet: [], rules: [] };
for (let r = 0; ; r++) { let p; try { p = D.fedPerson(r); } catch { break; } if (!p || p.name === undefined) break; out.people.push(P(r)); }
for (const s of D.fedLeadershipHistory()) out.spells.push({ ...P(s.row), post: s.key, title: s.title, start: iso(s.start), end: iso(s.end), endEst: s.endEst });
for (const c of D.fedCabinetHistory()) out.cabinet.push({ ...P(c.row), adm: c.adm, code: c.post.code, announced: iso(c.announced), decided: iso(c.decided), result: c.result, vote: c.vote });
for (const [y, c] of [[2001, 1990], [2009, 2000], [2017, 2010], [2021, 2010], [2025, 2020]]) {
  const d0 = day(y + '-01-21'), ap = D.seatsByCensus(c), o = { ap: st.slice(0, 56).map((u, i) => [u, ter.includes(u) ? null : Number(ap[i])]), census: c, seats: [], vacant: [], leaders: {}, vp: P(R(D.fedVicePresidentOn(d0))), pres: P(R(D.fedPresidentOn(d0))) };
  const seen = new Set();
  for (const t of D.fedSeatsOn(d0)) {
    const u = st[t.st], q = D.fedTermParty(t, d0), kind = t.ch === 'H' && ter.includes(u) ? 'D' : t.ch;
    o.seats.push({ ...P(t.row), kind, st: u, n: t.n, party: q.party, caucus: q.caucus, start: iso(t.start), end: iso(t.end) });
    if (seen.has(kind + u + t.n)) throw new Error('duplicate ' + kind + u + t.n);
    seen.add(kind + u + t.n);
  }
  for (let i = 0; i < 56; i++) {
    const u = st[i]; if (ter.includes(u)) { if (!seen.has('D' + u + '0')) o.vacant.push('D:' + u); continue; }
    const n = Number(ap[i]);
    for (let j = 1; j <= n; j++) if (!seen.has('H' + u + (n === 1 ? 0 : j))) o.vacant.push(`H:${u}-${n === 1 ? 0 : j}`);
    const cl = [1, 2, 3].filter((k) => seen.has('S' + u + k)); if (cl.length < 2) o.vacant.push(`S:${u}-?(has ${cl.join()})`);
  }
  // previous holders of vacant seats
  o.prev = o.vacant.map((v) => { const m = /^([HS]):(..)-(\d+|\?)/.exec(v); if (!m) return null; const c0 = D.fedAllTerms().filter((t) => t.ch === m[1] && st[t.st] === m[2] && (m[3] === '?' || t.n === +m[3]) && t.end <= d0).sort((a, b) => b.end - a.end)[0]; return { seat: v, n: c0.n, end: iso(c0.end), ...P(c0.row) }; });
  o.next = o.vacant.map((v) => { const m = /^([HS]):(..)-(\d+|\?)/.exec(v); if (!m) return null; const pr = o.prev.find((x) => x && x.seat === v); const c0 = D.fedAllTerms().filter((t) => t.ch === m[1] && st[t.st] === m[2] && t.n === pr.n && t.start > d0).sort((a, b) => a.start - b.start)[0]; return { seat: v, start: iso(c0.start) }; });
  for (const p of D.fedLeadPosts()) { const r = D.fedLeaderOn(p.key, d0); if (r >= 0) o.leaders[p.key] = P(r); }
  out.days[y] = o;
}
for (const r of D.fedRuleChanges().concat(D.stRuleChanges())) out.rules.push({ st: r.st < 0 ? 'US' : st[r.st], key: r.key, from: r.from, to: r.to, v: r.v, proof: r.proof, src: r.src });
out.ap2020 = st.map((u, i) => [u, Number(D.seatsByCensus(2020)[i])]); out.ap2000 = st.map((u, i) => [u, Number(D.seatsByCensus(2000)[i])]);
writeFileSync(process.argv[2], JSON.stringify(out, null, 1) + '\n');
