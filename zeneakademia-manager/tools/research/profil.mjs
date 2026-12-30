/**
 * Szakmai (művészeti és pedagógiai) profil: a dimenziók jegyzéke és az a szabály, amely a dokumentált megnyilvánulásokból modellértéket képez.
 *
 * A profil nem jellemrajz. Egy valós oktató nyilvános megnyilvánulásait (interjú, saját írás, előadás, mesterkurzus) és dokumentált szakmai
 * gyakorlatát (tanított tárgy, műsor, felvétel, közös produkció) rögzíti szó szerinti idézettel, forrással és az eredeti szövegkörnyezet
 * leírásával. Minden megnyilvánulás legfeljebb három dimenzióhoz rendelhető, irány és erősség megjelölésével (−2 … +2).
 *
 * A modellérték számítása (ugyanez fut a fordítóban és a tesztekben):
 *   - a saját megnyilvánulás súlya 1, a dokumentált gyakorlaté 0,5; harmadik fél jellemzése csak háttér, a számításba nem kerül be;
 *   - a megítélést kifejező dimenzióknál (VELEMENY) csak a saját megnyilvánulás számít: abból, hogy valaki mit játszik, nem következik, mit gondol;
 *   - érték = 0,5 + 0,1 × (súlyozott erősségek összege), de a középtől legfeljebb 0,2-re távolodhat, ha egyetlen forrásra támaszkodik,
 *     0,3-ra két forrásnál, 0,4-re három vagy több forrásnál: egyetlen kijelentésből nem lesz szélső érték;
 *   - ha a dimenzióhoz nincs számításba vehető megnyilvánulás, az érték ismeretlen (null), nem semleges.
 */
export const ADIM_IDS = ['trad', 'rep', 'vers', 'techd', 'interp', 'improv', 'hip', 'flex', 'popview', 'film', 'genres', 'cross', 'popint', 'aud', 'prim'];
/** Megítélést kifejező dimenziók: ezekhez saját megnyilvánulás kell. */
export const VELEMENY = new Set(['popview', 'film', 'aud', 'prim']);
/** A megnyilvánulás fajtái és súlyuk. */
export const ST_TYPES = { 'interjú': 1, 'saját írás': 1, 'előadás, mesterkurzus': 1, 'hivatalos életrajz': 0.5, 'tanterv, kurzusleírás': 0.5, 'dokumentált gyakorlat': 0.5, 'harmadik fél': 0 };
export const SAJAT = new Set(Object.entries(ST_TYPES).filter(([, w]) => w === 1).map(([k]) => k));
export const MAX_DIMS_PER_STATEMENT = 3;
/** A dimenziók magyar neve és két végpontja a gépi jelentéshez: [név, alsó végpont, felső végpont]. Egyezniük kell a játék táblájával (src/sim/adims.ts); ezt teszt őrzi. */
export const ADIM_HU = {
  trad: ['Hagyomány és innováció', 'hagyományőrző', 'újító'],
  rep: ['Repertoárbeli nyitottság', 'szűk törzsrepertoár', 'széles, kortárs és ritkán játszott művek is'],
  vers: ['Specializáció és sokoldalúság', 'specialista', 'sokoldalú előadó és alkotó'],
  techd: ['Technikai követelmények', 'engedékeny', 'szigorú'],
  interp: ['Interpretációs szabadság', 'kottahű, kötött', 'szabad, egyéni'],
  improv: ['A rögtönzés és a komponálás szerepe', 'mellékes', 'központi'],
  hip: ['Történetileg informált előadásmód', 'nem tekinti mércének', 'elkötelezett híve'],
  flex: ['Pedagógiai rugalmasság', 'egységes követelmény és módszer', 'a hallgatóhoz igazított út'],
  popview: ['A klasszikus és a populáris zene viszonya', 'értékkülönbséget lát', 'egyenrangúnak tekinti'],
  film: ['A filmzene művészeti értéke', 'alkalmazott zenének tartja', 'önálló művészetnek tartja'],
  genres: ['Nyitottság a jazz, a rock, az elektronikus és a könnyűzene iránt', 'távolságtartó', 'nyitott'],
  cross: ['Műfajközi együttműködés', 'nem támogatja', 'támogatja, maga is műveli'],
  popint: ['Populáris művek a hangversenyen és az oktatásban', 'kívül tartaná', 'beemelné'],
  aud: ['Művészeti autonómia és közönségközpontúság', 'a művészi mérce az első', 'a közönség igénye az első'],
  prim: ['A klasszikus zene kulturális elsőbbsége', 'nem vall elsőbbséget', 'elsőbbséget vall'],
};
const r2 = (x) => Math.round(x * 100) / 100;

/**
 * Egy dimenzió modellértéke a megnyilvánulásokból. `statements`: [{ id, type, src: [forrásazonosítók], dims: { dimenzió: erősség } }].
 * Visszaad: { v, s, n, own, srcs, grade, st } vagy null (ismeretlen).
 */
export function dimValue(statements, dim) {
  const use = statements.filter((s) => s.dims && Number.isFinite(s.dims[dim]) && s.dims[dim] !== 0 && (ST_TYPES[s.type] ?? 0) > 0 && (!VELEMENY.has(dim) || SAJAT.has(s.type)));
  if (!use.length) return null;
  const srcs = new Set(use.flatMap((s) => s.src ?? [])), own = use.filter((s) => SAJAT.has(s.type)).length;
  const s = use.reduce((a, x) => a + ST_TYPES[x.type] * x.dims[dim], 0), cap = srcs.size >= 3 ? 0.4 : srcs.size === 2 ? 0.3 : 0.2;
  const v = r2(0.5 + Math.max(-cap, Math.min(cap, 0.1 * s)));
  // elég-e az alap ahhoz, hogy a játék a dimenziót döntésben is használja: legalább egy saját megszólalás, vagy legalább két dokumentált megnyilvánulás
  return { v, s: r2(s), n: use.length, own, srcs: srcs.size, solid: own >= 1 || use.length >= 2, grade: srcs.size >= 3 ? 'több forrás' : srcs.size === 2 ? 'két forrás' : use.length > 1 ? 'egy forrás, több megnyilvánulás' : 'egy megnyilvánulás', st: use.map((x) => x.id) };
}

/** A műfaji kérdések azonosítói (egyezniük kell a src/sim/adims.ts TOPIC kulcsaival): egy dimenzió érvényessége ezekre szűkíthető (`dims.<jel>.only`). */
export const TOPIC_IDS = ['pop', 'film', 'cross', 'jazz', 'early'];
