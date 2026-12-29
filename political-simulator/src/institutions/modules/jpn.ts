/** Japán: parlamentáris alkotmányos monarchia. Forrás: Japán 1946-os alkotmánya és a közhivatali választási törvény. */
import { factbook, seen, HEREDITARY, type CountryModule } from './spec.ts';

export const JPN: CountryModule = {
  id: 'JPN', asOf: '2026-12-28', form: 'parlamentáris alkotmányos monarchia', system: 'monarchy', federal: false,
  head: { title: 'császár', termMonths: 1200, veto: 'none', how: 'Örökletes uralkodó.', powers: 'Az állam jelképe, kormányzati jogköre nincs: a Parlament által kijelölt miniszterelnököt nevezi ki, és a kormány tanácsára hirdeti ki a feloszlatást.' },
  lower: { name: 'Képviselőház', seats: 465, termMonths: 48, kind: 'parallel', threshold: 0, formula: 'dhondt', smc: 289, how: '465 hely: 289 egyéni körzet relatív többséggel és 176 listás hely 11 regionális körzetben.' },
  upper: { name: 'Tanácsosok Háza', seats: 248, termMonths: 72, elected: true, how: '248 hely vegyes rendszerben, hat évre; háromévente a helyek fele újul meg.', powers: 'Elutasíthat törvényt, de a Képviselőház a jelenlévők kétharmadával felülbírálhatja; a miniszterelnök kijelölésében és a költségvetésben a Képviselőház döntése az erősebb.' },
  gov: { pmTitle: 'miniszterelnök', investiture: 'present', noConfidence: 'simple', formation: 'A miniszterelnököt a Parlament jelöli ki a tagjai közül, a császár nevezi ki.', removal: 'Ha a Képviselőház bizalmatlanságot szavaz, a kormány testületileg lemond, hacsak tíz napon belül fel nem oszlatják a Képviselőházat (69. cikk).', dissolution: 'A Képviselőházat a kormány tanácsára a császár oszlatja fel; a választást a feloszlatástól számított 40 napon belül kell megtartani.' },
  calendar: 'Legfeljebb négy év; a kormány korábban is feloszlathatja a Képviselőházat. A Tanácsosok Házának felét háromévente választják. A szavazás vasárnap van.',
  territory: [{ name: 'prefektúra', units: 47 }],
  referendum: 'Országos népszavazás csak alkotmánymódosításról tartható; választópolgári kezdeményezés nincs.',
  rules: {
    v: 'JPN-2026.12', cal: { rule: 'max_term', weekday: 0, early: 'pm', snap: [25, 40] }, head: { ...HEREDITARY },
    gov: { appoint: 'a Parlament jelöli ki, a császár nevezi ki', onDefeat: 'dissolve_or_resign', dissolveText: 'A kormány tanácsára a császár feloszlatta a Képviselőházat.' },
    upper: { mode: 'own', classes: 2, own: [7, 2, 3, 0], power: 'override', pow: 1.35 }, ref: false, review: true,
    t: { court: 'Legfelsőbb Bíróság', currency: 'jen', legislature: 'Parlament', mp: 'képviselő' },
  },
  sources: [
    factbook('east-n-southeast-asia/ja.json'),
    seen('Alkotmány 45. cikk: a Képviselőház négyéves megbízatása, amely feloszlatáskor korábban véget ér; 6. cikk: a császár a Parlament által kijelölt miniszterelnököt nevezi ki', 'https://japan.kantei.go.jp/constitution_and_government/the_constitution_of_japan.html'),
    seen('Az alkotmány angol szövege a Tanácsosok Háza oldalán', 'https://www.sangiin.go.jp/eng/law/tcoj/index.htm'),
  ],
  unverified: ['46. cikk: hatéves megbízatás, háromévente a tagok fele (a Factbook megerősíti a részleges megújulást)', '54. cikk: választás a feloszlatástól számított 40 napon belül', '59. cikk: kétharmados felülbírálás', '67. cikk: a miniszterelnök kijelölése', '69. cikk: bizalmatlanság utáni lemondás vagy feloszlatás tíz napon belül', 'A közhivatali választási törvény: 289 egyéni és 176 listás hely, a felsőház vegyes rendszere'],
  model: ['A rendes választás napja az előző választás negyedik évfordulója előtti utolsó vasárnap.', 'A felsőházi választás a modellben háromévente július második vasárnapján van (2028, 2031, …).', 'A kormányfő a ciklus második felében, kedvező közvélemény-kutatások mellett oszlatja fel a Képviselőházat.', 'A Tanácsosok Házának kezdő összetétele az alsóházi arányokból becsült.'],
  missing: ['A Tanácsosok Házának dokumentált kezdő összetétele', 'A kormánypárt elnökválasztása mint a kormányfőcsere útja', 'Prefektúrai választások', 'A császár személye és a trónöröklés'],
};
