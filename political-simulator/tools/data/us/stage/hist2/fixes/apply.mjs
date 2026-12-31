// Applies the corrections of builder hist-offices to the staged inputs of build-rules.mjs and build-people-state.mjs.
// Always starts from <name>.before-hist2, so it can be repeated. Usage: node apply.mjs <US_STAGE>
import fs from 'node:fs'; import path from 'node:path';
const S = process.argv[2]; const ok = (c, m) => { if (!c) throw new Error(m); }; ok(S, 'US_STAGE');
const orig = (f) => { const p = path.join(S, f), b = p + '.before-hist2'; if (!fs.existsSync(b)) fs.copyFileSync(p, b); return fs.readFileSync(b, 'utf8'); };
{ // 1. present-day rule cells
  const f = 'state-rules-government/state_rules.json', raw = orig(f), J = JSON.parse(raw), G = J.states;
  const cell = (st, k, was, v, s) => { const c = G[st][k]; ok((c ? String(c.v) : '') === was, `${st} ${k}: ${c?.v}`); G[st][k] = { v, p: 'confirmed', s, asof: '2026', ...(c ? { alt: [...(c.alt ?? []), { v: c.v, s: c.s[0] }] } : {}) }; };
  cell('FL', 'exec.comptroller', 'elected', 'not elected (N.O.) (merged with the treasurer into the chief financial officer)', ['wpFLCFO', 'wpFLA8', 'wpFLDOE']);
  cell('IN', 'exec.education', 'elected', 'not elected (G) (secretary of education)', ['wpINSPI', 'wsH']);
  cell('DC', 'exec.ag', '', 'elected', ['wpDCAG']);
  fs.writeFileSync(path.join(S, f), JSON.stringify(J, null, 1) + (raw.endsWith('\n') ? '\n' : ''));
}
{ // 2. dated earlier values: key, unit, [from, to), value, proof letter, sources
  const f = 'state-rules-government/dated_fixes.csv', raw = orig(f), R = [
    ['exec.edu', 'FL', 0, '2003-01-07', 'e', 'c', 'wpFLDOE wpFLA8 wsH'], ['exec.sos', 'FL', 0, '2003-01-07', 'e', 'c', 'wpFLA8 wpFLDOE wsH'], ['exec.comp', 'FL', 0, '2003-01-07', 'e', 'c', 'wpFLA8 wpFLDOE wsH'],
    ['exec.treas', 'MN', 0, '2003-01-06', 'e', 'c', 'wpMNT wpMNA2'], ['exec.ag', 'GU', 0, '2003-01-06', 'a', 'c', 'wpGUAG wpGUM'], ['exec.ag', 'DC', 0, '2015-01-02', 'a', 'c', 'wpDCAG'],
    // as for Arizona: the office exists from the day of its first election; the succession changes when the first holder enters
    ['gov.lg', 'NJ', 0, '2009-11-03', 0, 'c', 'wpNJLG'], ['gov.lg.elect', 'NJ', 0, '2009-11-03', 'n', 'c', 'wpNJLG'], ['gov.succ', 'NJ', 0, '2010-01-19', 'ps', 'c', 'wpNJLG'],
    ['exec.edu', 'IN', 0, '2021-01-11', 'e', 'o', 'bos21 wpINSPI wsH'],
  ];
  fs.writeFileSync(path.join(S, f), raw + R.map((r) => r.join(',')).join('\n') + '\n'); console.log('dated rows', raw.trim().split('\n').length - 1 + R.length);
}
{ // 3. present-day heads of five places (a new staged table; cities_50k_mayors.csv itself is unchanged, so no person row moves)
  const R = [ // geoid, name before, name after, start (documented precision), start source letter, confidence, name conflict, sources
    ['0600884', 'Jeffrey Koji Maloney', 'Jeffrey Koji Maloney', '', '-', 'h', '-', '1393975476 1352722226 1270782460'],
    ['4738320', 'Todd Fowler', 'Todd Fowler', '2026-12', 'i', 'm', 'r', '1392299068 1390469407 1332970232'],
    ['4853388', 'Javier Joven', 'Cal Hendrick', '2024', 'i', 'm', 'r', '1393794517 1392151352 1261275984'],
    ['4861796', 'Amir Omar', 'Amir Omar', '2025-05-13', 'b', 'h', '-', '1390562354 1390051155 1270795341'],
    ['0681554', 'Ron Rowlett', 'Sarah Chapman', '2026-12', 'i', 'm', 'r', '1393806694 1391214622 1269230275']];
  fs.writeFileSync(path.join(S, 'local-officials/city_fixes.csv'), 'geoid,was,name,start,start_source,confidence,conflict,wp_revisions\n' + R.map((r) => r.join(',')).join('\n') + '\n'); console.log('city rows', R.length);
}
