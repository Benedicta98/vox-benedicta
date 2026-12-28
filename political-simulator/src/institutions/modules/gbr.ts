/** Egyesült Királyság: parlamentáris alkotmányos monarchia. Írott alkotmány nincs; a szabályok törvényekből és alkotmányos szokásokból állnak. */
import { factbook, seen, HEREDITARY, type CountryModule } from './spec.ts';

export const GBR: CountryModule = {
  id: 'GBR', asOf: '2026-12-28', form: 'parlamentáris alkotmányos monarchia', system: 'monarchy', federal: false,
  head: { title: 'király', termMonths: 1200, veto: 'none', how: 'Örökletes uralkodó.', powers: 'Jelképes államfő: a miniszterelnök tanácsára jár el. Kinevezi a miniszterelnököt, és a miniszterelnök kérésére feloszlatja a Parlamentet.' },
  lower: { name: 'Alsóház', seats: 650, termMonths: 60, kind: 'fptp', threshold: 0, formula: 'dhondt', smc: 650, how: 'Mind a 650 helyet egyéni körzetben, relatív többséggel töltik be.' },
  upper: { name: 'Lordok Háza', seats: 800, termMonths: 0, elected: false, how: 'Kinevezett és örökletes tagok; létszáma nem rögzített (a forrás szerint mintegy 800).', powers: 'A törvényeket késleltetheti és módosítást kérhet, de az Alsóház akaratát nem akadályozhatja meg.' },
  gov: { pmTitle: 'miniszterelnök', investiture: 'none', noConfidence: 'simple', formation: 'Az uralkodó azt nevezi ki miniszterelnökké, aki az Alsóház bizalmát bírja: rendszerint a legtöbb helyet szerző párt vezetőjét. Beiktatási szavazás nincs.', removal: 'Az Alsóház egyszerű többséggel megvonhatja a bizalmat; a kormányfő ekkor lemond vagy a Parlament feloszlatását kéri.', dissolution: 'A miniszterelnök kérésére az uralkodó bármikor feloszlathatja a Parlamentet (a 2022-es törvény visszaállította ezt a jogkört).' },
  calendar: 'Legfeljebb öt év: a Parlament az első ülése ötödik évfordulóján magától feloszlik, a választás ezután következik. A kormányfő korábban is kérhet feloszlatást. A szavazás szokás szerint csütörtökön van.',
  territory: [{ name: 'országrész', units: 4, note: 'Anglia, Skócia, Wales, Észak-Írország' }],
  referendum: 'Népszavazást csak a Parlament írhat ki külön törvénnyel; választópolgári kezdeményezés nincs.',
  rules: {
    v: 'GBR-2026.12', cal: { rule: 'max_term', weekday: 4, early: 'pm', snap: [35, 45] }, head: { ...HEREDITARY },
    gov: { appoint: 'az uralkodó', onDefeat: 'dissolve_or_resign', dissolveText: 'A király a miniszterelnök kérésére feloszlatta a Parlamentet.' },
    upper: { mode: 'appointed', power: 'delay', pow: 1 }, ref: false, review: false,
    t: { court: 'Legfelsőbb Bíróság', currency: 'font', legislature: 'Parlament', mp: 'képviselő' },
  },
  sources: [
    factbook('europe/uk.json'),
    seen('Dissolution and Calling of Parliament Act 2022, 2. és 4. szakasz: a feloszlatási jogkör visszaállítása, önműködő feloszlás öt év után', 'https://www.legislation.gov.uk/ukpga/2022/11/section/4/'),
  ],
  unverified: ['A választás a feloszlás utáni 25. munkanapon van (Representation of the People Act 1983, 1. melléklet)', 'Parliament Acts 1911 és 1949: a Lordok Háza legfeljebb egy évig késleltethet', 'Beiktatási szavazás hiánya és a bizalmi szokások (Cabinet Manual)', 'A csütörtöki szavazás szokás, nem törvényi előírás'],
  model: ['A rendes választás napja az előző választás ötödik évfordulója előtti utolsó csütörtök.', 'A kormányfő a ciklus második felében, kedvező közvélemény-kutatások mellett kér feloszlatást.', 'A bíróság nem semmisíthet meg törvényt (a parlament szuverenitása), ezért a törvények bírósági megtámadása itt nem fordul elő.'],
  missing: ['A Lordok Háza összetétele és szavazásai', 'A skót, walesi és északír törvényhozás (devolúció)', 'Időközi választások', 'Az uralkodó személye és a trónöröklés'],
};
