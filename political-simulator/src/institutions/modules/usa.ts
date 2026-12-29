/** Egyesült Államok: szövetségi elnöki köztársaság. Az alkotmányból és a szövetségi törvénytárból (U.S. Code) rögzített szabályok. */
import { factbook, seen, type CountryModule } from './spec.ts';

export const USA: CountryModule = {
  id: 'USA', asOf: '2026-12-28', form: 'szövetségi elnöki köztársaság', system: 'presidential', federal: true,
  head: { title: 'elnök', termMonths: 48, veto: 'strong', how: 'Az elnököt és az alelnököt az államonként választott elektorok testülete (538 elektor, a győzelemhez 270 kell) választja négy évre; legfeljebb kétszer választható meg.', powers: 'Állam- és kormányfő egy személyben. A törvényt megvétózhatja; a vétót a Kongresszus két háza kétharmaddal írhatja felül. A törvényhozást nem oszlathatja fel.' },
  lower: { name: 'Képviselőház', seats: 435, termMonths: 24, kind: 'fptp', threshold: 0, formula: 'dhondt', smc: 435, how: 'Mind a 435 helyet kétévente, egyéni körzetekben, relatív többséggel töltik be.' },
  upper: { name: 'Szenátus', seats: 100, termMonths: 72, elected: true, how: 'Államonként két szenátor, hat évre; három osztályban, kétévente a helyek harmada újul meg, a képviselőházi választás napján.', powers: 'A törvényhozásban egyenrangú a Képviselőházzal; a kinevezésekhez és a nemzetközi szerződésekhez a hozzájárulása kell.' },
  gov: { pmTitle: 'elnök', investiture: 'none', noConfidence: 'none', formation: 'Nincs kormányalakítás: a megválasztott elnök január 20-án lép hivatalba, a minisztereit a Szenátus hozzájárulásával nevezi ki.', removal: 'Bizalmatlansági indítvány nincs. Az elnök csak közjogi felelősségre vonással (impeachment) mozdítható el.', dissolution: 'A Kongresszus nem oszlatható fel, előrehozott választás nincs.' },
  calendar: 'Rögzített nap: minden páros évben a november első hétfőjét követő kedd. Ekkor választják a teljes Képviselőházat és a Szenátus harmadát, minden negyedik évben az elnök elektorait is. A Kongresszus megbízatása január 3-án, az elnöké január 20-án kezdődik.',
  territory: [{ name: 'állam', units: 50 }, { name: 'szövetségi kerület', units: 1 }],
  referendum: 'Szövetségi szintű népszavazás nincs.',
  rules: {
    v: 'USA-2026.12', cal: { rule: 'fixed_date', weekday: 2, pick: 'tueAfterFirstMon', month: 11, everyYears: 2, early: 'none', snap: [0, 0] },
    head: { by: 'college', body: 'elektori testület', size: 538, lead: 0, runoff: 0, weekday: 2, maxTerms: 2, fixed: [1, 20], neutral: false },
    gov: { appoint: 'az elnök maga a kormányfő', onDefeat: 'formation' },
    upper: { mode: 'staggered', classes: 3, power: 'equal', pow: 1.9 }, ref: false, review: true,
    t: { court: 'Legfelsőbb Bíróság', currency: 'dollár', legislature: 'Kongresszus', mp: 'képviselő' },
  },
  sources: [
    factbook('north-america/us.json'),
    seen('2 U.S.C. § 7: a képviselők választásának napja', 'https://www.law.cornell.edu/uscode/text/2/7'),
    seen('3 U.S.C. § 1: az elnökválasztó elektorok kijelölésének napja', 'https://law.justia.com/codes/us/2021/title-3/chapter-1/sec-1'),
    seen('Az alkotmány XX. kiegészítése: a megbízatások kezdete (január 3., január 20.)', 'https://www.law.cornell.edu/constitution-conan/amendment-20/twentieth-amendment-doctrine-and-practice'),
    seen('Congressional Research Service R46413: a szenátus három osztálya, a választás napjának tartománya', 'https://www.congress.gov/crs_external_products/R/PDF/R46413/R46413.8.pdf'),
  ],
  unverified: ['Alkotmány I. cikk 7. szakasz: a vétó kétharmados felülírása', 'XXII. kiegészítés: legfeljebb két elnöki ciklus', 'XXIII. kiegészítés és II. cikk 1. szakasz: 538 elektor, ebből 3 a szövetségi kerületé', 'XVII. kiegészítés: a szenátorok közvetlen választása', 'II. cikk 4. szakasz: közjogi felelősségre vonás'],
  model: ['Minden állam elektorai a legtöbb szavazatot kapó jelölthöz kerülnek; Maine és Nebraska körzetenkénti elosztását a modell nem követi.', 'A szövetségi kerület három elektorát az országos szavazatok győztese kapja, mert a kerületnek a játékban nincs képviselői körzete.', 'Az elnökválasztás államonkénti eredménye a képviselőházi körzetek szavazataiból áll össze; a jelölt személye ezt legfeljebb néhány százalékponttal mozdítja el. A körzetek földrajza becsült, ezért az elektori és az országos eredmény eltérése nem a valós választási földrajzot tükrözi.', 'A Szenátus kezdő összetétele az alsóházi arányokból becsült, nem dokumentált adat.', 'Félidős választáson az elnök pártját kiegyensúlyozó és tiltakozó szavazás sújtja; a mértéke a kormány megítélésétől függ (45%-os megítélésnél nagyjából három százalékpont), népszerű elnök pártját nem. A nagyságrend modellfeltevés a félidős veszteségek hosszú távú átlaga alapján.', 'Megüresedéskor az elnök helyére a pártja egyik vezető politikusa lép, és kitölti a megbízatást (az alelnök nincs modellezve); rendkívüli elnökválasztás nincs.', 'A hivatalban lévő elnök korábbi megbízatásait a személyadatbázis hivatali sorai adják (2017–2021 és 2025–), ezért a kezdőnapi elnök nem választható újra.'],
  missing: ['Előválasztások és jelöltállítás', 'Közjogi felelősségre vonás (impeachment)', 'A szenátusi kinevezési meghallgatások', 'Az államok kormányzói és törvényhozásai', 'Az alelnök személye és szerepe'],
};
