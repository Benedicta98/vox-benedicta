/**
 * Hosszú távú egyensúly: három, egymástól független, 50 éves autonóm szimuláció (külön folyamatban, egyszerre futtatva).
 * Nincs kötelező demokratizálódás, elkerülhetetlen radikalizálódás vagy automatikus kormányváltás; vannak hosszú stabil időszakok és fordulatok is.
 */
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { execFile } from 'node:child_process'; import { promisify } from 'node:util'; import { fileURLToPath } from 'node:url';
import type { PolityRun } from '../tools/polity.ts';

type Out = Omit<PolityRun, 'w'> & { noWhy: number; formChanged: number; bytes: number };
const tool = fileURLToPath(new URL('../tools/polity.ts', import.meta.url)), exec = promisify(execFile);
const one = async (args: string[]): Promise<Out> => JSON.parse((await exec(process.execPath, [tool, ...args, '--json'], { maxBuffer: 64 << 20 })).stdout) as Out;
const RUNS = [['HUN', '50', 'ötven-a', 'hu-2026-12'], ['DEU', '50', 'ötven-b', '-'], ['BRA', '50', 'ötven-c', '-']];
let cache: Promise<Out[]> | null = null; const runs = (): Promise<Out[]> => (cache ??= Promise.all(RUNS.map(one)));

// A „változatlan" országok aránya: a dokumentált múltban (V-Dem v16, a játék besorolásával és tehetetlenségével számolva) 2000–2025 között, 25 év alatt az országok 44%-ának
// nem változott a besorolása (liberális demokráciák 80%, választási demokráciák 39%, hibrid rendszerek 9%, versengő autokráciák 17%, zárt autokráciák 43%), 1990–2025 között
// 31%-ának. A korábbi elvárás (50 év alatt legalább 55% változatlan) ennél jóval mozdulatlanabb világot írt elő: a modell intézményi rétege a dokumentáltnál 5–10-szer
// lassabban változott. A vitatott átalakítások (contest.ts) óta az elvárás a dokumentált sávhoz igazodik: se mozdulatlan, se szétesett világ.
test('50 év, három független futás: a világ rendszerei mindkét irányban változnak; se mozdulatlan, se felbolydult világ', async () => {
  for (const r of await runs()) { const tag = `${r.country}/${r.seed}`, n = r.moved + r.stable;
    assert.ok(r.up >= 8 && r.down >= 8, `${tag}: javulás ${r.up}, romlás ${r.down}`);
    assert.ok(r.up < 5 * r.down && r.down < 5 * r.up, `${tag}: egyoldalú világ (javulás ${r.up}, romlás ${r.down})`);
    assert.ok(r.stable / n >= 0.25 && r.stable / n <= 0.75, `${tag}: változatlan ${r.stable}/${n}`); assert.ok(r.moved >= 20, `${tag}: mozdulatlan világ`);
    // A világ átlagos demokráciaindexe a dokumentált múltban (V-Dem v16, a játék képletével) 1990 és 2025 között 0,491-ről 0,575-re nőtt: 35 év alatt +0,084. Az itteni korlát
    // ennek az átlagos ütemnek felel meg 50 évre (0,12): a szimulált világ egyik irányban sem változhat gyorsabban a dokumentált korszak átlagánál. A korábbi korlát (0,08)
    // nem mércén alapult; a három futás mért értéke +0,076, +0,059 és +0,082 (a hat 50 éves mérőfutás átlaga +0,072). A lassú emelkedés ismert korlát: lásd
    // docs/POLITIKAI_RENDSZER.md, „Hosszú távon a világ demokratizálódik".
    assert.ok(Math.abs(r.dem[2] - r.dem[0]) < 0.12, `${tag}: átlagos demokráciaindex ${r.dem.map((x) => x.toFixed(3)).join(' → ')}`);
    for (const k of [0, 1, 2, 4]) assert.ok(r.counts[2][k] >= 8, `${tag}: eltűnt egy rezsimtípus (${r.counts[2].join('/')})`);
    // államforma-váltás ritka, de nem kizárt: az alkotmányos réteg folyamatai mellett a hatalmi kör modelljében a tömegtüntetés megbuktathatja az uralkodót is
    assert.equal(r.noWhy, 0, `${tag}: ok nélküli rendszerváltás`); assert.ok(r.formChanged <= 10, `${tag}: ${r.formChanged} országban változott az államforma (az alkotmányos réteg óta előfordulhat, de ritka: legfeljebb az országok huszada)`);
    for (const k of ['up', 'down', 'disputed', 'breakthrough']) assert.ok((r.events[k] ?? 0) > 0, `${tag}: nincs ${k} esemény`);
    assert.ok(r.bytes < 30e6, `${tag}: az állapot mérete ${(r.bytes / 1e6).toFixed(1)} MB`);
  }
});

test('50 év: nincs elkerülhetetlen radikalizálódás vagy mérséklődés, a pártok egy része mozdul, más része nem', async () => {
  for (const r of await runs()) { const tag = `${r.country}/${r.seed}`, L = r.light;
    assert.ok(L.radUp >= 10 && L.radDown >= 10, `${tag}: radikalizmus ↑${L.radUp} ↓${L.radDown}`); assert.ok(L.radUp < 4 * L.radDown && L.radDown < 4 * L.radUp, `${tag}: radikalizmus ↑${L.radUp} ↓${L.radDown}`);
    assert.ok(L.popUp >= 5 && L.popDown >= 5, `${tag}: populizmus ↑${L.popUp} ↓${L.popDown}`); assert.ok(L.demUp >= 5 && L.demDown >= 5, `${tag}: demokratikus elkötelezettség ↑${L.demUp} ↓${L.demDown}`);
    assert.ok(L.n - L.radUp - L.radDown >= 0.2 * L.n, `${tag}: alig maradt változatlan jellegű párt (${L.n - L.radUp - L.radDown}/${L.n})`);
    const moved = r.focus.parties.filter((p) => p.move > 0.04).length; assert.ok(moved >= 1, `${tag}: egy párt sem mozdult`);
  }
});

test('50 év: nincs automatikus kormányváltás minden választáson, de van váltógazdaság; a játszott ország története követhető', async () => {
  const rs = await runs(); let el = 0, fl = 0;
  for (const r of rs) { const tag = `${r.country}/${r.seed}`, f = r.focus; el += f.elections; fl += f.flips;
    assert.ok(f.elections >= 10 && f.elections <= 20, `${tag}: ${f.elections} választás`); assert.equal(f.regime.length, 51);
    // egy futáson belül nincs kötelező váltás: a tartós fölény lehetséges (a DEU/ötven-b futásban a 2041-ben első helyre kerülő párt kilenc választáson át a legnagyobb marad,
    // miközben a mandátumainak közel a felét elveszti és változó koalíciókban kormányoz). Megmerevedett világ ellen: a kormány élén álló párt ilyenkor is változik legalább egyszer.
    assert.ok(f.flips >= 1 && f.leadChanges >= 1, `${tag}: fél évszázad egyetlen váltás nélkül`);
    for (const p of f.parties) if (p.move > 0.08 && p.alive) assert.ok(Object.keys(p.events).length > 0, `${tag}/${p.short}: nagy elmozdulás naplózott ok nélkül`);
  }
  // nyolc független futásban (négy ország, két-két mag) a győztes 99 választásból 44-en váltott, a leghosszabb győzelmi sorozat 3–6 választás volt
  // (a játszott ország pályája a világ többi részének eseményeitől is függ: a három futásban a leghosszabb sorozat most 3, 3 és 3 választás – a korábbi 4, 3, 2 helyett)
  assert.ok(rs.filter((r) => r.focus.flips < 2).length <= 1, 'a három futásból legfeljebb egyben maradhat a legnagyobb párt tartósan ugyanaz');
  assert.ok(fl / el <= 0.7 && fl / el >= 0.2, `győztesváltás a választások ${(100 * fl / el).toFixed(0)}%-án`); assert.ok(rs.some((r) => r.focus.longest >= 3), 'legalább egy hosszabb győzelmi sorozat');
});
