/**
 * A játékos helyi politikai pályája Magyarországon: helyi politikus, önkormányzati képviselő, polgármester, főpolgármester,
 * vármegyei közgyűlési tag, majd innen országos pálya (saját párt alapítása vagy a saját párt elnöksége).
 * A játékos kitalált szereplő; minden, ami vele történik, szimuláció. A pálya a tízezer lakos feletti településeken és a fővárosi kerületekben érhető el.
 */
import type { Actor, LocalCareer, PartyId, TownGov, World } from '../world/types.ts';
import { clamp, clamp01, dexp } from '../core/dmath.ts';
import { ymd } from '../core/calendar.ts';
import { cap } from '../i18n/hungarian.ts';
import { actor, isPlayerPm, news, party, rngOf } from '../game/context.ts';
import { createActor } from '../actors/create.ts';
import { poolOf } from '../actors/names.ts';
import { ROWS, fullName, isMixed } from './data.ts';
import { AREAS, CAPITAL_KEY, DEV, NQ, PROJECT, TAX_MAX, ensureGov, govOf, keyOf, startProject, townName, townPop, type Finance, type Outcome } from './gov.ts';
import type { CharacterSpec, PartySpec } from '../game/player.ts';
import { foundParty } from '../game/player.ts';
import { afterFailedBid, incompatible, leadChance, natRole, stepNational, vacateParliamentSeat } from '../career/national.ts';
import { callBy } from './life.ts';
import { stepRivals } from './camp.ts';

export interface LocalSpec { town: number; bloc: string }
const FOCUS: Record<CharacterSpec['focus'], Partial<Actor['skills']>> = { orator: { rhetoric: 0.78, media: 0.7 }, organiser: { organisation: 0.8, policy: 0.55 }, expert: { economy: 0.72, policy: 0.75, law: 0.6 }, diplomat: { diplomacy: 0.8, rhetoric: 0.6 } };
export const OFFICE_HU: Record<LocalCareer['office'], string> = { '': 'helyi politikus', councillor: 'önkormányzati képviselő', mayor: 'polgármester', capital: 'főpolgármester' };
/** Ott indulhat a játékos, ahol egyéni választókerületek és polgármester-választás is van a modellben. */
export const canStartIn = (i: number): boolean => !!ROWS[i] && isMixed(ROWS[i]);
export const blocLabel = (w: World, b: string): string => party(w.nation, b)?.short ?? (b === 'CIV' ? 'helyi szervezet' : 'független');
const yes = (text: string): Outcome => ({ ok: true, text }), no = (text: string): Outcome => ({ ok: false, text });
const log = (w: World, text: string): Outcome => { w.player!.log.push({ day: w.day, text }); return yes(text); };

/** Helyi pályán induló szereplő: nincs országos tisztsége, a pártjában (ha van) egyszerű tag. */
export function createLocalPlayer(w: World, ch: CharacterSpec, spec: LocalSpec): void {
  const n = w.nation; if (n.id !== 'HUN' || !w.local || w.local.kind === 'none') throw new Error('A helyi pálya csak ott indítható, ahol van betöltött önkormányzati adat.'); if (!canStartIn(spec.town)) throw new Error('Ezen a településen a helyi pálya nem érhető el.');
  const r = rngOf(w, 'player'), y = ymd(w.day).y, a = createActor(n, r, poolOf('HUN'), 'politician', 'helyi politikus', null, y, { born: y - ch.age, fame: 0.04, approval: 50 });
  a.name = ch.name.trim().slice(0, 40) || a.name; a.sex = ch.sex; a.issue = ch.issue; a.look = ch.look ?? a.look; Object.assign(a.skills, FOCUS[ch.focus]); a.traits.ambition = Math.max(0.6, a.traits.ambition); Object.assign(a.traits, ch.traits ?? {}); a.exposure = 0.05; a.goals = [{ kind: 'career', w: 1 }];
  const bloc = party(n, spec.bloc)?.active ? spec.bloc : 'FUGG', lc: LocalCareer = { town: spec.town, bloc, office: '', since: w.day, run: '', ward: 0, known: 0.06, chapter: bloc === 'FUGG' ? 0.05 : 0.15, terms: 0 };
  w.player = { actor: a.id, party: null, capital: 10, influence: 8, actions: 5, delegate: {}, log: [{ day: w.day, text: `${a.name} helyi politikai pályája elkezdődik: ${fullName(ROWS[spec.town])}, ${blocLabel(w, bloc)}.` }], inbox: 0, local: lc };
  ensureGov(w);
}

export interface LocalActionDef { id: string; name: string; hint: string; cost: number; area?: boolean; office?: 'mayor' }
export const LOCAL_ACTIONS: LocalActionDef[] = [
  { id: 'forum', name: 'Lakossági fórum', hint: 'Ismertséget hoz; polgármesterként a hangulatot is javítja egy kicsit.', cost: 1 },
  { id: 'door', name: 'Körzeti bejárás', hint: 'Személyes találkozások a választókerületben. Lassan, de tartósan épít.', cost: 1 },
  { id: 'chapter', name: 'Helyi szervezet építése', hint: 'Aktivisták, ajánlásgyűjtők, szavazatszámlálók. A jelöléshez és a kampányhoz kell.', cost: 2 },
  { id: 'cause', name: 'Helyi ügy felkarolása', hint: 'Egy terület gondjainak napirenden tartása. Ott ér a legtöbbet, ahol a helyzet rossz.', cost: 1, area: true },
  { id: 'press', name: 'Helyi sajtó', hint: 'Interjú a helyi lapnak és rádiónak.', cost: 1 },
  { id: 'govt', name: 'Egyeztetés a kormánnyal', hint: 'Javítja a viszonyt, ami az állami forrásokon, a pályázatokon és a hitelengedélyen múlik. A hatása idővel elmúlik.', cost: 2, office: 'mayor' },
];
const use = (w: World, k: string): number => { const n = w.nation, kk = 'luse:' + k, x = n.effect[kk] ?? 0, last = n.effect[kk + ':d'] ?? w.day, v = x * dexp(-(w.day - last) / 60); n.effect[kk] = v + 1; n.effect[kk + ':d'] = w.day; return 1 / (1 + 0.45 * v); };
const myGov = (w: World): TownGov | undefined => { const lc = w.player?.local; return lc ? govOf(w.local, lc.office === 'capital' ? -1 : lc.town) : undefined; };
/** A település, amelyet a játékos vezet: a főváros kulcsa vagy a település sorszáma; null, ha nem vezet települést. */
export const ledKey = (w: World): string | null => { const lc = w.player?.local; return lc?.office === 'capital' ? CAPITAL_KEY : lc?.office === 'mayor' ? keyOf(lc.town) : null; };

/** Heti helyi cselekvés. */
export function localAct(w: World, id: string, a: { area?: number }): Outcome {
  const p = w.player, lc = p?.local, d = LOCAL_ACTIONS.find((x) => x.id === id); if (!p || !lc || !d) return no('Nincs ilyen cselekvés.');
  const me = actor(w.nation, p.actor)!, mayor = lc.office === 'mayor' || lc.office === 'capital'; if (d.office && !mayor) return no('Ehhez polgármesternek kell lenned.');
  if (p.actions < d.cost) return no('Ezen a héten már nincs rá időd. Hétfőn új hét kezdődik.'); p.actions -= d.cost;
  const r = rngOf(w, 'player'), g = myGov(w), town = govOf(w.local, lc.town), size = clamp(1.25 - 0.22 * Math.log10(Math.max(1000, townPop(keyOf(lc.town))) / 1000), 0.55, 1), gain = (v: number): void => { lc.known = clamp01(lc.known + v * size * (1 - lc.known)); };
  switch (id) {
    case 'forum': { const k = use(w, 'forum'), s = (0.5 + 0.6 * me.skills.rhetoric + r.n(0, 0.12)) * k; gain(0.035 * s); if (g) g.sat = clamp(g.sat + 0.5 * s, 5, 95); return log(w, `Lakossági fórum: ${s > 0.7 ? 'megtelt a terem' : 'kevesen jöttek el'}. Helyi ismertséged ${Math.round(lc.known * 100)}%.`); }
    case 'door': { const k = use(w, 'door'), s = (0.6 + 0.4 * me.traits.openness + r.n(0, 0.1)) * k; gain(0.028 * s); lc.chapter = clamp01(lc.chapter + 0.004 * s); return log(w, `Körzeti bejárás. Helyi ismertséged ${Math.round(lc.known * 100)}%.`); }
    case 'chapter': { const k = use(w, 'chapter'), s = (0.5 + me.skills.organisation) * k; lc.chapter = clamp01(lc.chapter + 0.05 * s * (1 - lc.chapter)); return log(w, `Helyi szervezet: ${Math.round(lc.chapter * 100)}%.`); }
    case 'cause': { const ar = clamp(Math.round(a.area ?? 1), 0, NQ - 1), k = use(w, 'cause' + ar), q = town?.q[ar] ?? 0.5, s = (0.5 + 0.5 * me.skills.policy + r.n(0, 0.1)) * k * clamp(1.6 - 2 * (q - 0.3), 0.5, 1.8); gain(0.03 * s);
      if (town && !mayor && lc.office === 'councillor') { const sp = town.spend.slice(); sp[ar] *= 1 + 0.06 * s; const t = sp.reduce((x, y) => x + y, 0); town.spend = sp.map((v) => v / t); }
      return log(w, `${AREAS[ar].name}: ${q < 0.45 ? 'sokan érzik a gondot, az ügy visszhangra talált' : 'az ügy mérsékelt figyelmet kapott'}${!mayor && lc.office === 'councillor' ? '; a testület valamivel többet szán rá' : ''}.`); }
    case 'press': { const k = use(w, 'press'), s = (0.4 + 0.7 * me.skills.media + r.n(0, 0.12)) * k; gain(0.03 * s); me.fame = clamp01(me.fame + 0.003 * s); return log(w, s > 0.7 ? 'Jól sikerült interjú a helyi lapban.' : 'Rövid hír jelent meg rólad a helyi lapban.'); }
    case 'govt': { const k = use(w, 'govt'), s = (0.5 + 0.8 * me.skills.diplomacy + r.n(0, 0.12)) * k; g!.relBoost = clamp((g!.relBoost ?? 0) + 0.12 * s, 0, 0.5); return log(w, `Egyeztetés a kormánnyal: ${s > 0.7 ? 'érdemi ígéreteket kaptál' : 'udvarias, de óvatos válaszok'}.`); }
  }
  return no('Ismeretlen cselekvés.');
}

/** Az ajánlások száma a polgármester-jelöltséghez (2010. évi L. törvény, a jelöltajánlás szabályai): tízezer lakosig a választópolgárok 3%-a, százezerig 300, fölötte 500; főpolgármester-jelöltnek 5000. */
export const recommendations = (i: number): number => { if (i < 0) return 5000; const r = ROWS[i], pop = r.p ?? r.v; return pop <= 10000 ? Math.ceil(r.v * 0.03) : pop <= 100000 ? 300 : 500; };
/** Egyéni választókerületi képviselőjelöltnek a kerület választópolgárai 1%-ának ajánlása kell (ugyanott). */
export const wardRecommendations = (i: number): number => Math.max(1, Math.ceil((0.01 * ROWS[i].v) / Math.max(1, ROWS[i].s[1])));
const BP_VOTERS = ROWS.reduce((a, r) => a + (r.k === 1 ? r.v : 0), 0);
/** Mennyi ajánlást tud összegyűjteni a játékos (modellfeltevés): az ismertségen és a helyi szervezeten múlik. */
export const collects = (lc: LocalCareer, i: number, ward = false): number => Math.round((i < 0 ? BP_VOTERS : ward ? ROWS[i].v / Math.max(1, ROWS[i].s[1]) : ROWS[i].v) * (i < 0 ? 0.012 : 0.05) * (0.15 + lc.known) * (0.4 + lc.chapter));
/** Jelentkezés a következő általános önkormányzati választásra (vagy visszalépés). */
export function setCandidacy(w: World, office: string, ward = 0, countyList = false): Outcome {
  const p = w.player, lc = p?.local; if (!p || !lc) return no('Nincs helyi pályád.'); const o = (['', 'councillor', 'mayor', 'capital'].includes(office) ? office : '') as LocalCareer['run'], r = ROWS[lc.town];
  if (o === 'capital') { if (r.k !== 1) return no('Főpolgármesternek csak fővárosi politikus indulhat.'); if (lc.office !== 'mayor' && lc.office !== 'capital' && (actor(w.nation, p.actor)?.fame ?? 0) < 0.3) return no('Főpolgármester-jelöltnek kerületi polgármesterként vagy országosan ismert politikusként indulhatsz.'); }
  if ((o === 'mayor' || o === 'capital') && collects(lc, o === 'capital' ? -1 : lc.town) < recommendations(o === 'capital' ? -1 : lc.town)) return no(`A jelöltséghez ${recommendations(o === 'capital' ? -1 : lc.town)} ajánlás kell; most nagyjából ${collects(lc, o === 'capital' ? -1 : lc.town)} gyűlne össze. Építs ismertséget és helyi szervezetet.`);
  if (o === 'councillor' && collects(lc, lc.town, true) < wardRecommendations(lc.town)) return no(`A képviselőjelöltséghez a választókerületben ${wardRecommendations(lc.town)} ajánlás kell; most nagyjából ${collects(lc, lc.town, true)} gyűlne össze. Építs ismertséget és helyi szervezetet.`);
  lc.run = o; lc.ward = clamp(Math.round(ward), 0, Math.max(0, r.s[1] - 1)); lc.countyList = countyList && lc.bloc !== 'FUGG' && r.k !== 1 && r.k !== 2 ? true : undefined; if (!lc.countyList) delete lc.countyList;
  return log(w, o ? `Jelentkeztél a következő önkormányzati választásra: ${o === 'councillor' ? `képviselőjelölt a ${lc.ward + 1}. választókerületben` : o === 'mayor' ? 'polgármesterjelölt' : 'főpolgármester-jelölt'}${lc.countyList ? ', és a vármegyei listán is szerepelsz' : ''}.` : 'Visszaléptél a jelöltségtől.');
}

/** A testület támogatása a polgármester mögött (0–1): a saját tömb teljes súllyal, a többiek részben. Modellfeltevés. */
export function councilSupport(w: World, i: number): number {
  const st = w.local, lc = w.player?.local; if (!st || !lc) return 0; const n = w.nation, body = i < 0 ? st.capital?.seats ?? [] : st.council[i] ?? [], gov = new Set(n.government?.parties ?? []), mine = lc.bloc, isParty = (b: string): boolean => n.parties.some((p) => p.id === b && p.active);
  let s = 1, tot = 1; for (const [b, k] of body) { tot += k; s += k * (b === mine || govOf(st, i)?.life?.coal?.[b] ? 1 : !isParty(mine) ? (isParty(b) ? 0.35 : 0.7) : !isParty(b) ? 0.5 : gov.has(b) === gov.has(mine) ? 0.55 : 0.1); }
  return s / tot;
}
const council = (w: World): { g: TownGov; k: number; i: number } | null => { const lc = w.player?.local, key = ledKey(w); if (!lc || !key) return null; const i = key === CAPITAL_KEY ? -1 : lc.town, g = govOf(w.local, i); return g ? { g, k: clamp(councilSupport(w, i) / 0.5, 0.2, 1), i } : null; };
/** Polgármesteri döntés az adókról és a kiadások megoszlásáról. Többség nélkül a testület csak részben fogadja el. */
export function mayorBudget(w: World, c: { tax?: number; res?: number; spend?: number[] }): Outcome {
  const x = council(w); if (!x) return no('Ezt a polgármester teheti meg.'); const { g, k } = x, part = k < 1;
  if (c.tax !== undefined) g.tax = Math.round(clamp(g.tax + (clamp(c.tax, 0, TAX_MAX) - g.tax) * k, 0, TAX_MAX) * 10) / 10;
  if (c.res !== undefined) { const to = clamp(c.res, 0, 1), d = (to - g.res) * k; g.res = Math.round((g.res + d) * 100) / 100; if (d > 0) g.sat = clamp(g.sat - 6 * d, 5, 95); }
  if (c.spend && c.spend.length === AREAS.length) { const want = c.spend.map((v) => Math.max(0.02, +v || 0)), t = want.reduce((a, v) => a + v, 0), mix = g.spend.map((v, j) => v + (want[j] / t - v) * k), s = mix.reduce((a, v) => a + v, 0); g.spend = mix.map((v) => v / s); }
  g.log.push({ day: w.day, text: part ? 'A költségvetés módosítását a testület csak részben fogadta el.' : 'A testület elfogadta a költségvetés módosítását.' }); if (g.log.length > 14) g.log.shift();
  return log(w, part ? 'A testületben nincs többséged: a módosításnak csak egy része ment át.' : 'A testület elfogadta a módosítást.');
}
/** Beruházás indítása polgármesterként. Többség nélkül alku kell hozzá (befolyás). */
export function mayorProject(w: World, id: string, fin: string): Outcome {
  const x = council(w), p = w.player; if (!x || !p) return no('Ezt a polgármester teheti meg.'); const f = (['grant', 'loan', 'own'].includes(fin) ? fin : 'grant') as Finance, d = PROJECT.get(id); if (!d) return no('Nincs ilyen beruházás.');
  if (x.k < 1) { if (p.influence < 6) return no('A testületben nincs többséged, az alkuhoz pedig kevés a befolyásod (6 kell).'); p.influence -= 6; }
  const out = startProject(w, x.i < 0 ? CAPITAL_KEY : keyOf(x.i), x.g, id, f, rngOf(w, 'player'), p.local?.county ? 0.1 : 0); if (out.ok) p.log.push({ day: w.day, text: out.text }); return out;
}

export interface LocalEventDef { kind: string; title: string; body: string; when?: (g: TownGov) => boolean; options: { label: string; detail: string; fx: (g: TownGov, lc: LocalCareer) => void }[] }
const bump = (g: TownGov, k: number, v: number): void => { g.q[k] = clamp01(g.q[k] + v); };
/** Helyi ügyek, amelyekben a polgármester dönt. Az első lehetőség a hivatal alapértelmezett megoldása, ha a határidő letelik. */
export const LOCAL_EVENTS: LocalEventDef[] = [
  { kind: 'pipe', title: 'Csőtörés a belvárosban', body: 'Egy régi fővezeték eltört, több utcában nincs víz. A szakemberek szerint a szakasz teljes cseréje volna a tartós megoldás.', options: [
    { label: 'Ideiglenes javítás', detail: 'Olcsó és gyors, de a hálózat állapota tovább romlik.', fx: (g) => { bump(g, 1, -0.02); g.sat = clamp(g.sat - 1, 5, 95); } },
    { label: 'Teljes csere hitelből', detail: 'Növeli az adósságot, cserébe javul az infrastruktúra.', fx: (g) => { g.debt += 0.03; bump(g, 1, 0.03); g.sat = clamp(g.sat + 1, 5, 95); } }] },
  { kind: 'investor', title: 'Egy nagyobb munkáltató telephelyet keres', body: 'Több település versenyez érte. A cég adókedvezményt és előkészített területet kér.', options: [
    { label: 'Nem teszünk külön ajánlatot', detail: 'Nem kerül semmibe; a cég valószínűleg máshol épít.', fx: () => {} },
    { label: 'Adókedvezmény', detail: 'Az iparűzési adó kulcsa 0,2 százalékponttal csökken, a helyi gazdaság erősödik.', fx: (g) => { g.tax = Math.max(0, Math.round((g.tax - 0.2) * 10) / 10); g.biz = clamp(g.biz + 0.04, 0.5, 1.7); } },
    { label: 'Terület-előkészítés hitelből', detail: 'Növeli az adósságot; a gazdaság és az infrastruktúra is nyer vele.', fx: (g) => { g.debt += 0.04; g.biz = clamp(g.biz + 0.03, 0.5, 1.7); bump(g, 1, 0.015); } }] },
  { kind: 'transfer', title: 'A kormány átszervezi az önkormányzati feladatfinanszírozást', body: 'A település idén a tervezettnél kevesebb állami forrást kap.', options: [
    { label: 'Tudomásul vesszük', detail: 'Idén kevesebb jut működésre.', fx: (g) => { g.cut = 0.06; } },
    { label: 'Tárgyalás a minisztériummal', detail: 'A kiesés fele visszaszerezhető, ha jó a viszony.', fx: (g) => { g.cut = g.rel > 0 ? 0.02 : 0.045; g.relBoost = clamp((g.relBoost ?? 0) + 0.05, 0, 0.5); } },
    { label: 'Nyilvános tiltakozás', detail: 'Helyben népszerű, de rontja a viszonyt a kormánnyal.', fx: (g, lc) => { g.cut = 0.06; g.relBoost = (g.relBoost ?? 0) - 0.15; g.sat = clamp(g.sat + 1.5, 5, 95); lc.known = clamp01(lc.known + 0.03); } }] },
  { kind: 'protest', title: 'Lakossági tiltakozás egy beruházás ellen', body: 'A környék lakói a zaj és a forgalom miatt a tervek módosítását kérik.', when: (g) => g.proj.length > 0, options: [
    { label: 'A tervek módosítása', detail: 'Fél évvel később készül el, de megnyugszanak a kedélyek.', fx: (g) => { g.proj[0].left += 6; g.sat = clamp(g.sat + 1.5, 5, 95); } },
    { label: 'Marad az eredeti terv', detail: 'Időben elkészül; a környéken romlik a hangulat.', fx: (g) => { g.sat = clamp(g.sat - 2.5, 5, 95); } }] },
  { kind: 'storm', title: 'Viharkár a parkokban és a közterületeken', body: 'Kidőlt fák, megrongált játszóterek és utcabútorok.', options: [
    { label: 'Fokozatos helyreállítás', detail: 'Az éves keretből, hónapok alatt.', fx: (g) => { bump(g, 3, -0.04); bump(g, 0, -0.02); } },
    { label: 'Azonnali helyreállítás hitelből', detail: 'Kis mértékben növeli az adósságot.', fx: (g) => { g.debt += 0.02; g.sat = clamp(g.sat + 1, 5, 95); } }] },
  { kind: 'wage', title: 'Bérvita a közszolgáltatóknál', body: 'Az óvodák és a szociális intézmények dolgozói béremelést kérnek, különben többen felmondanak.', options: [
    { label: 'Nincs rá keret', detail: 'A szolgáltatások színvonala romlik.', fx: (g) => { bump(g, 5, -0.04); g.sat = clamp(g.sat - 1.5, 5, 95); } },
    { label: 'Béremelés átcsoportosítással', detail: 'A közszolgáltatások aránya nő a költségvetésben, a városfejlesztésé csökken.', fx: (g) => { const s = g.spend.slice(); const d = Math.min(0.02, s[DEV] - 0.01); s[5] += Math.max(0, d); s[DEV] -= Math.max(0, d); g.spend = s; bump(g, 5, 0.01); } }] },
];
export const eventDef = (kind: string): LocalEventDef | undefined => LOCAL_EVENTS.find((e) => e.kind === kind);
/** Döntés a függő helyi ügyben. */
export function resolveLocalEvent(w: World, opt: number, auto = false): Outcome {
  const p = w.player, lc = p?.local, g = myGov(w), e = lc?.pending ? eventDef(lc.pending.kind) : undefined; if (!p || !lc || !lc.pending) return no('Nincs döntésre váró helyi ügy.');
  delete lc.pending; if (!e || !g) return yes('Az ügy lezárult.'); const o = e.options[clamp(Math.round(opt), 0, e.options.length - 1)]; o.fx(g, lc);
  const t = `${e.title}: ${o.label.toLowerCase()}${auto ? ' (a hivatal döntött helyetted)' : ''}.`; g.log.push({ day: w.day, text: t }); if (g.log.length > 14) g.log.shift(); return log(w, t);
}

/** Országos pályára lépés: saját párt alapítása, vagy a saját párt elnökségének megszerzése. */
export function goNational(w: World, how: string, ps: PartySpec = {}): Outcome {
  const p = w.player, lc = p?.local, n = w.nation; if (!p || !lc) return no('Nincs helyi pályád.'); if (p.party) return no('Már országos pártot vezetsz.'); const me = actor(n, p.actor)!, r = rngOf(w, 'player');
  const led = lc.office === 'mayor' || lc.office === 'capital';
  if (how === 'found') {
    if (!led && lc.terms < 1 && lc.known < 0.6 && !p.nat?.mp) return no('Országos párt alapításához polgármesteri múlt, képviselői mandátum vagy nagy helyi ismertség kell.'); if (p.influence < 12) return no('Ehhez 12 befolyás kell.'); p.influence -= 12;
    const pid = foundParty(w, me, { ...ps, issue: ps.issue ?? me.issue }, r, { cons: ROWS[lc.town].o, boost: 0.5 + 0.9 * lc.known + (lc.office === 'capital' ? 0.4 : 0) }); p.party = pid; p.founded = true; lc.bloc = led ? lc.bloc : pid;
    for (const m of n.mps) if (m.actor === me.id) { m.party = pid; const c = n.cons.find((x) => x.id === m.cid); if (c?.mp) c.mp.party = pid; } // a mandátum a képviselővel együtt az új párthoz kerül
    p.delegate = { formation: false, programme: false, campaign: false, debate: false, lines: true, ...p.delegate }; me.fame = clamp01(Math.max(me.fame, 0.3)); me.goals = [{ kind: 'leadership', w: 1 }];
    return log(w, `Országos pártot alapítottál: ${party(n, pid)!.name}. Mostantól a Politikai karrier menüben az országos teendőid is megjelennek.`);
  }
  if (how === 'lead') {
    const P = party(n, lc.bloc), L = actor(n, P?.leader); if (!P || !P.active) return no('Nem vagy országos párt tagja.'); const last = n.effect['llead'] ?? -9999; if (w.day - last < 365) return no('A legutóbbi tisztújítás óta nem telt el egy év.'); if (p.influence < 15) return no('Ehhez 15 befolyás kell.'); p.influence -= 15; n.effect['llead'] = w.day;
    const x = leadChance(w)!, ch = x.ch;
    if (!r.bool(ch)) { news(w, { topic: 'party', w: 0.4, title: x.open ? `${P.short}: ${me.name} alulmaradt a tisztújításon` : `${P.short}: a tisztújításon ${L?.name ?? 'az elnök'} maradt a párt élén`, body: x.open ? `${me.name} is indult az elnöki tisztségért, de a küldöttek többsége más jelöltet támogatott.` : `${me.name} kihívóként indult, de a küldöttek többsége a jelenlegi vezetést támogatta.`, actors: [me.id, ...(L && !x.open ? [L.id] : [])], tone: -0.1 }); afterFailedBid(w, ch, x.open); return log(w, `A tisztújításon alulmaradtál (az esélyed ${Math.round(ch * 100)}% volt). Egy év múlva újra megpróbálhatod.`); }
    if (L) { L.role = x.open ? 'volt pártelnök' : 'alelnök'; L.fame = clamp01(L.fame - 0.05); } for (const t of n.threads) if (!t.over && t.kind === 'leadership' && t.data.party === P.id) t.over = true;
    me.party = P.id; me.role = 'pártelnök'; me.fame = clamp01(Math.max(me.fame, 0.45)); me.goals = [{ kind: 'leadership', w: 1 }]; P.leader = me.id; p.party = P.id; p.delegate = { formation: false, programme: false, campaign: false, debate: false, lines: true, ...p.delegate };
    news(w, { topic: 'party', w: 0.7, title: `Új elnök a ${P.short} élén: ${me.name}`, body: `A tisztújító kongresszus ${fullName(ROWS[lc.town])} ${OFFICE_HU[lc.office]}${lc.office ? 'ét' : 'át'} választotta elnökké.`.replace('politikusét', 'politikusát'), actors: [me.id], tone: 0.2 });
    return log(w, `Megválasztottak a ${P.short} elnökévé. Mostantól a Politikai karrier menüben az országos teendőid is megjelennek.`);
  }
  return no('Ismeretlen lépés.');
}

/** Napi léptetés: ismertség, hírnév, helyi ügyek. wd: a hét napja (1 = hétfő). */
export function stepLocalCareer(w: World, wd: number): void {
  const p = w.player, lc = p?.local; if (!p || !lc) return; const me = actor(w.nation, p.actor); if (!me) return; const g = myGov(w), led = lc.office === 'mayor' || lc.office === 'capital';
  stepNational(w, wd); if (wd === 1) stepRivals(w);
  if (led && isPlayerPm(w)) { leaveOffice(w, 'Miniszterelnökként lemondtál a polgármesteri tisztségről; a település vezetését az alpolgármester vette át.'); return; }
  if (wd === 1) {
    lc.known = clamp01(lc.known * 0.9975 + (led ? 0.012 * (0.8 - lc.known) : lc.office === 'councillor' ? 0.004 * (0.4 - Math.min(0.4, lc.known)) : 0)); lc.chapter = clamp01(lc.chapter * 0.998);
    const pop = townPop(lc.office === 'capital' ? CAPITAL_KEY : keyOf(lc.town)), top = lc.office === 'capital' ? 0.62 : led ? clamp(0.12 + 0.11 * Math.log10(pop / 1000) + ((g?.sat ?? 50) - 50) / 200, 0.1, 0.55) : lc.office === 'councillor' ? 0.06 : 0.03;
    if (me.fame < top) me.fame = clamp01(me.fame + 0.02 * (top - me.fame));
  }
  if (lc.pending && w.day >= lc.pending.due) resolveLocalEvent(w, 0, true);
  if (led && g && !lc.pending && w.day % 30 === 11) { const r = rngOf(w, 'localgov'); if (r.bool(0.16 * (w.settings.events ?? 1))) { const c = LOCAL_EVENTS.filter((e) => !e.when || e.when(g)), e = r.pick(c); if (e) { lc.pending = { kind: e.kind, day: w.day, due: w.day + 21 }; p.inbox++; } } }
}
/** Lemondás a helyi tisztségről: a megüresedett helyet időközi választás tölti be. */
export function resignLocal(w: World): Outcome { const lc = w.player?.local; if (!lc?.office) return no('Nincs helyi tisztséged.'); const was = OFFICE_HU[lc.office]; leaveOffice(w, `Lemondtál a tisztségedről (${was}).`); return yes('Lemondtál a helyi tisztségedről.'); }
/** A tisztség megszűnése (vereség, lemondás): a hivatal újra önállóan dönt. */
export function leaveOffice(w: World, text: string, why = 'resign'): void {
  const p = w.player, lc = p?.local, st = w.local; if (!p || !lc || !st) return; const key = ledKey(w), g = key ? st.gov?.[key] : undefined; if (g) delete g.you;
  const cause = why === 'incompat' ? (lc.office === 'councillor' ? 'a képviselőt országgyűlési képviselővé választották' : 'a polgármestert országgyűlési képviselővé választották') : lc.office === 'councillor' ? 'a képviselő lemondott' : 'a polgármester lemondott';
  if (lc.office === 'mayor' || lc.office === 'capital') { const b = callBy(w, key!, 'mayor', cause); text += b ? ` A tisztséget időközi választás tölti be (${ymd(b.day).y}. ${ymd(b.day).m}. ${ymd(b.day).d}.).` : ' A tisztség az általános választásig betöltetlen marad.'; }
  else if (lc.office === 'councillor') { if (lc.via === 'ward') { const b = callBy(w, keyOf(lc.town), 'ward', cause, lc.ward); text += b ? ` A választókerületben időközi választás lesz (${ymd(b.day).y}. ${ymd(b.day).m}. ${ymd(b.day).d}.).` : ''; } else text += ' A helyedre a kompenzációs lista soron következő jelöltje lép.'; }
  lc.office = ''; delete lc.pending; p.log.push({ day: w.day, text }); setRole(w);
}
/** A szereplő megnevezése a tisztségéhez igazodik, amíg nincs országos tisztsége. */
export const syncRole = (w: World): void => setRole(w);
function setRole(w: World): void { const p = w.player, lc = p?.local, me = p ? actor(w.nation, p.actor) : undefined; if (p && lc && me && !p.party) me.role = natRole(p) ?? OFFICE_HU[lc.office]; }

/** A játékos indulása a mostani választáson, a választási motor számára. k: a jelölő párt sorszáma a pártlistában (−1 = független). */
export interface PlayerRun { town: number; office: LocalCareer['run']; ward: number; k: number; bloc: string; name: string; known: number; chapter: number; mayorNow: boolean; capitalNow: boolean; countyList: boolean }
export function playerRun(w: World, ids: PartyId[]): PlayerRun | null {
  const p = w.player, lc = p?.local; if (!p || !lc) return null; const me = actor(w.nation, p.actor); if (!me) return null;
  // a hivatalban lévő polgármester külön jelentkezés nélkül is újraindul, hacsak nem a fővárosért száll versenybe
  const office: LocalCareer['run'] = lc.run || (lc.office === 'mayor' ? 'mayor' : lc.office === 'capital' ? 'capital' : lc.office === 'councillor' ? 'councillor' : '');
  return { town: lc.town, office, ward: lc.ward, k: ids.indexOf(lc.bloc), bloc: lc.bloc, name: me.name, known: lc.known, chapter: lc.chapter, mayorNow: lc.office === 'mayor', capitalNow: lc.office === 'capital', countyList: !!lc.countyList };
}
/** A pártjelölt játékos személyes hatása a párt jelöltjének szavazataira, illetve a független jelölt aránya. Modellfeltevés. */
export const personalFactor = (y: PlayerRun): number => clamp(0.75 + 0.9 * y.known + 0.35 * y.chapter, 0.75, 1.9);
export const ownShare = (y: PlayerRun): number => clamp(0.02 + 0.6 * y.known + 0.15 * y.chapter, 0.02, 0.62);
export interface PlayerResult { office: LocalCareer['run']; won: boolean; share: number; place: number; via?: 'ward' | 'list'; county?: boolean; note?: string; alt?: PlayerResult }
/** A választás eredményének átvezetése a játékos pályájára. */
export function applyResult(w: World, y: PlayerRun, res: PlayerResult): void {
  const p = w.player, lc = p?.local, st = w.local; if (!p || !lc || !st) return; const was = lc.office, year = ymd(w.day).y, town = fullName(ROWS[lc.town]);
  if (st.gov) for (const g of Object.values(st.gov)) delete g.you;
  if (res.county !== undefined) { if (res.county) lc.county = true; else delete lc.county; }
  let text = '';
  if (res.note && !res.won) { lc.office = ''; text = res.note; }
  else if (res.office === 'mayor' || res.office === 'capital') {
    if (res.won) { lc.office = res.office; if (was !== res.office) { lc.since = w.day; lc.terms = 0; } lc.terms++; const g = govOf(st, res.office === 'capital' ? -1 : lc.town); if (g) g.you = true; text = `${res.office === 'capital' ? 'Budapest főpolgármesterévé' : `${town} polgármesterévé`} választottak (${Math.round(res.share / 10)}%).`; if (was !== res.office) { const me = actor(w.nation, p.actor); if (me) news(w, { topic: 'local', w: res.office === 'capital' ? 0.7 : 0.42, title: res.office === 'capital' ? `Budapest új főpolgármestere ${me.name}` : `${town} új polgármestere ${me.name}`, body: `${blocLabel(w, lc.bloc) === 'független' ? 'A független jelölt' : `${cap(blocLabel(w, lc.bloc))} jelöltje`} a szavazatok ${Math.round(res.share / 10)} százalékával nyerte meg a választást.`, actors: [me.id], tone: 0.2 }); } }
    else { lc.office = ''; text = `${res.office === 'capital' ? 'A főpolgármester-választáson' : 'A polgármester-választáson'} a ${res.place}. helyen végeztél (${Math.round(res.share / 10)}%).${was === 'mayor' || was === 'capital' ? ' Elveszítetted a tisztségedet.' : ''}`; }
  } else if (res.office === 'councillor') {
    if (res.won) { lc.office = 'councillor'; lc.via = res.via === 'list' ? 'list' : 'ward'; if (was !== 'councillor') lc.since = w.day; lc.terms++; text = res.via === 'list' ? `A kompenzációs listáról bejutottál ${town} képviselő-testületébe.` : `Megnyerted a ${lc.ward + 1}. választókerületet (${Math.round(res.share / 10)}%): önkormányzati képviselő lettél.`; }
    else { lc.office = ''; text = `A ${lc.ward + 1}. választókerületben a ${res.place}. helyen végeztél (${Math.round(res.share / 10)}%), mandátumot nem szereztél.`; }
  } else if (was) { lc.office = ''; text = 'Nem indultál a választáson; a megbízatásod lejárt.'; }
  if (res.alt && !res.won && (res.office === 'mayor')) { if (res.alt.won) { lc.office = 'councillor'; lc.via = res.alt.via === 'list' ? 'list' : 'ward'; if (was !== 'councillor') lc.since = w.day; lc.terms++; text += res.alt.via === 'list' ? ' A kompenzációs listáról viszont bejutottál a képviselő-testületbe.' : ` A ${lc.ward + 1}. választókerületet viszont megnyerted (${Math.round(res.alt.share / 10)}%), így képviselő lettél.`; } else text += ` A ${lc.ward + 1}. választókerületben sem szereztél mandátumot (${Math.round(res.alt.share / 10)}%).`; }
  if (res.county) text += ' A vármegyei közgyűlésbe is bejutottál.';
  // összeférhetetlenség: a helyi tisztséget szerző országgyűlési képviselő mandátuma megszűnik
  if ((lc.office || lc.county) && p.nat?.mp && incompatible(w.day)) { const i = w.nation.mps.findIndex((m) => m.actor === p.actor); if (i >= 0) { const smc = !!w.nation.mps[i].cid; vacateParliamentSeat(w, i, 'összeférhetetlenség: helyi önkormányzati tisztség'); text += ` Az új helyi megbízatásod összeférhetetlen a képviselői mandátummal, ezért az megszűnt${smc ? '; a körzetben időközi választás lesz' : ''}.`; } }
  lc.run = ''; delete lc.pending; if (text) { p.log.push({ day: w.day, text }); p.inbox++; } setRole(w); void year; void y;
}
export const townOf = (lc: LocalCareer): string => (lc.office === 'capital' ? townName(CAPITAL_KEY) : fullName(ROWS[lc.town]));
