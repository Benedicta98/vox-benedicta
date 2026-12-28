/** Kanada: szövetségi parlamentáris demokrácia alkotmányos monarchiában. Forrás: Constitution Act 1867 és 1982, Canada Elections Act. */
import { factbook, seen, HEREDITARY, type CountryModule } from './spec.ts';

export const CAN: CountryModule = {
  id: 'CAN', asOf: '2026-12-28', form: 'szövetségi parlamentáris demokrácia alkotmányos monarchiában', system: 'monarchy', federal: true,
  head: { title: 'király', termMonths: 1200, veto: 'none', how: 'Örökletes uralkodó; Kanadában a főkormányzó képviseli, akit a miniszterelnök tanácsára az uralkodó nevez ki.', powers: 'A főkormányzó nevezi ki a miniszterelnököt, és a miniszterelnök tanácsára feloszlatja a Parlamentet.' },
  lower: { name: 'Alsóház', seats: 343, termMonths: 48, kind: 'fptp', threshold: 0, formula: 'dhondt', smc: 343, how: '343 egyéni körzet, relatív többség.' },
  upper: { name: 'Szenátus', seats: 105, termMonths: 0, elected: false, how: '105 kinevezett szenátor.', powers: 'Formálisan a törvényhozás egyenrangú része, a gyakorlatban ritkán akadályozza meg az Alsóház döntését.' },
  gov: { pmTitle: 'miniszterelnök', investiture: 'none', noConfidence: 'simple', formation: 'A főkormányzó az Alsóház bizalmát bíró párt vezetőjét kéri fel; beiktatási szavazás nincs. Többség híján a legnagyobb párt jellemzően egyedül, kisebbségben kormányoz.', removal: 'Ha a kormány bizalmi kérdésben veszít az Alsóházban, a miniszterelnök lemond vagy feloszlatást kér.', dissolution: 'A főkormányzó a miniszterelnök tanácsára bármikor feloszlathatja a Parlamentet.' },
  calendar: 'Rögzített nap: az előző választás utáni negyedik naptári év októberének harmadik hétfője; az Alsóház megbízatása legfeljebb öt év. A miniszterelnök korábbi feloszlatást is kérhet.',
  territory: [{ name: 'tartomány', units: 10 }, { name: 'terület', units: 3 }],
  referendum: 'Országos népszavazást csak a szövetségi kormány kezdeményezhet; választópolgári kezdeményezés nincs.',
  rules: {
    v: 'CAN-2026.12', cal: { rule: 'fixed_date', weekday: 1, pick: 'thirdMon', month: 10, everyYears: 4, early: 'pm', snap: [36, 50] }, head: { ...HEREDITARY, rep: 'főkormányzó' },
    gov: { appoint: 'a főkormányzó', onDefeat: 'dissolve_or_resign', minority: true, dissolveText: 'A főkormányzó a miniszterelnök tanácsára feloszlatta a Parlamentet.' },
    upper: { mode: 'appointed', power: 'delay', pow: 1 }, ref: false, review: true,
    t: { court: 'Legfelsőbb Bíróság', currency: 'dollár', legislature: 'Parlament', mp: 'képviselő' },
  },
  sources: [
    factbook('north-america/ca.json'),
    seen('Canada Elections Act 56.1. szakasz: rögzített választási nap', 'https://laws-lois.justice.gc.ca/eng/acts/E-2.01/section-56.1.html'),
    seen('Constitution Act 1982, 4. szakasz: az Alsóház megbízatása legfeljebb öt év', 'https://justice.gc.ca/eng/csj-sjc/rfc-dlc/ccrf-ccdl/check/art4.html'),
    seen('House of Commons Procedure and Practice: a választás kitűzése', 'https://noscommunes.ca/Procedure/procedure-and-practice-3/ch_04_4-e.html'),
  ],
  unverified: ['Canada Elections Act 57. szakasz: a kampány hossza 36–50 nap', 'Constitution Act 1867: a szenátorok kinevezése', 'A bizalmi szokások és a kisebbségi kormányzás gyakorlata (szokásjog)'],
  model: ['Többség híján a legnagyobb párt egyedül alakít kisebbségi kormányt (szokás, nem jogszabály).', 'A kormányfő a ciklus második felében, kedvező közvélemény-kutatások mellett kér feloszlatást.'],
  missing: ['A Szenátus összetétele', 'Tartományi választások', 'A főkormányzó személye és kinevezése', 'Időközi választások'],
};
