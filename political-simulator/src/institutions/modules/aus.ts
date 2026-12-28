/** Ausztrália: szövetségi parlamentáris demokrácia alkotmányos monarchiában. Forrás: az Ausztrál Államszövetség alkotmánya és a Commonwealth Electoral Act 1918. */
import { factbook, seen, HEREDITARY, type CountryModule } from './spec.ts';

export const AUS: CountryModule = {
  id: 'AUS', asOf: '2026-12-28', form: 'szövetségi parlamentáris demokrácia alkotmányos monarchiában', system: 'monarchy', federal: true,
  head: { title: 'király', termMonths: 1200, veto: 'none', how: 'Örökletes uralkodó; Ausztráliában a főkormányzó képviseli, akit a miniszterelnök ajánlására az uralkodó nevez ki.', powers: 'A főkormányzó iktatja be a miniszterelnököt, és a tanácsára feloszlatja a Képviselőházat; a két ház tartós vitájában mindkettőt feloszlathatja.' },
  lower: { name: 'Képviselőház', seats: 150, termMonths: 36, kind: 'irv', threshold: 0, formula: 'dhondt', smc: 150, how: '150 egyéni körzet, rangsoroló (preferenciális) szavazás.' },
  upper: { name: 'Szenátus', seats: 76, termMonths: 72, elected: true, how: '76 hely arányos (átruházható szavazatos) rendszerben; az államok szenátorai hat évre szólnak, és választásonként a felük újul meg.', powers: 'Közel egyenrangú a Képviselőházzal, a törvényeket megakadályozhatja; tartós vita esetén mindkét ház feloszlatható (57. szakasz).' },
  gov: { pmTitle: 'miniszterelnök', investiture: 'none', noConfidence: 'simple', formation: 'A főkormányzó a képviselőházi többség vezetőjét iktatja be miniszterelnökként; beiktatási szavazás nincs.', removal: 'Ha a kormány elveszti a Képviselőház bizalmát, a miniszterelnök lemond vagy feloszlatást kér.', dissolution: 'A főkormányzó a miniszterelnök tanácsára feloszlathatja a Képviselőházat; a hároméves megbízatás az első üléstől számít.' },
  calendar: 'Legfeljebb három év az első üléstől számítva; a miniszterelnök korábban is kérhet feloszlatást. A szenátus felét rendszerint a képviselőházi választással együtt választják. A szavazás szombaton van.',
  territory: [{ name: 'állam', units: 6 }, { name: 'terület', units: 2 }],
  referendum: 'Népszavazás csak alkotmánymódosításról van, és a Parlament kezdeményezi; választópolgári kezdeményezés nincs.',
  rules: {
    v: 'AUS-2026.12', cal: { rule: 'max_term', weekday: 6, early: 'pm', snap: [33, 58] }, head: { ...HEREDITARY, rep: 'főkormányzó' },
    gov: { appoint: 'a főkormányzó', onDefeat: 'dissolve_or_resign', dissolveText: 'A főkormányzó a miniszterelnök tanácsára feloszlatta a Képviselőházat.' },
    upper: { mode: 'staggered', classes: 2, power: 'equal', pow: 1.03, threshold: 0.04 }, ref: false, review: true,
    t: { court: 'Legfelsőbb Bíróság', currency: 'dollár', legislature: 'Parlament', mp: 'képviselő' },
  },
  sources: [
    factbook('australia-oceania/as.json'),
    seen('Alkotmány 28. szakasz: a Képviselőház megbízatása az első üléstől számított három év', 'https://www.aph.gov.au/About_Parliament/House_of_Representatives/Powers_practice_and_procedure/Practice7/HTML/Chapter13/7chap13_2_4'),
    seen('Alkotmány 57. szakasz: a két ház egyidejű feloszlatása', 'https://peo.gov.au/elections-and-voting/double-dissolution'),
  ],
  unverified: ['7. és 13. szakasz: a szenátorok hatéves megbízatása és felenkénti megújulása (a Factbook megerősíti a részleges megújulást)', 'Commonwealth Electoral Act 1918: szombati szavazás, a kampány hossza, rangsoroló szavazás', 'A területek szenátorainak megbízatása a képviselőházi ciklushoz igazodik', 'A bizalmi szokások (szokásjog)'],
  model: ['A rendes választás napja az előző választás harmadik évfordulója előtti utolsó szombat.', 'A szenátus felét a modell mindig a képviselőházi választás napján újítja meg; a kettős feloszlatást nem követi.', 'A küszöb nélküli szenátusi rendszert a modell 4 százalékos természetes küszöbbel közelíti.', 'A Szenátus kezdő összetétele az alsóházi arányokból becsült.'],
  missing: ['Kettős feloszlatás (57. szakasz) és együttes ülés', 'A Szenátus dokumentált kezdő összetétele', 'Állami választások', 'A főkormányzó személye és tartalékjogkörei'],
};
