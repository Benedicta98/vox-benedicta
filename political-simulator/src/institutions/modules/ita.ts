/** Olaszország: parlamentáris köztársaság. Forrás: az Olasz Köztársaság alkotmánya és a 2017. évi 165. választási törvény. */
import { factbook, seen, type CountryModule } from './spec.ts';

export const ITA: CountryModule = {
  id: 'ITA', asOf: '2026-12-28', form: 'parlamentáris köztársaság', system: 'parliamentary', federal: false,
  head: { title: 'köztársasági elnök', termMonths: 84, veto: 'suspensive', how: 'A Parlament két házának együttes ülése választja hét évre, a régiók 58 küldöttével kiegészülve, titkos szavazással: az első három szavazáson kétharmad, a negyediktől abszolút többség kell. Újraválasztható.', powers: 'Kinevezi a miniszterelnököt, és feloszlathatja a házakat, kivéve megbízatása utolsó hat hónapjában („fehér félév”).' },
  lower: { name: 'Képviselőház', seats: 400, termMonths: 60, kind: 'parallel', threshold: 0.03, formula: 'hare', smc: 147, how: '400 hely: a helyek mintegy háromnyolcada egyéni körzetben, a többi arányosan, listán; a listás küszöb 3 százalék.' },
  upper: { name: 'Szenátus', seats: 205, termMonths: 60, elected: true, how: '200 választott és 5 kinevezett (örökös) szenátor; a Képviselőházzal egy napon, hasonló vegyes rendszerben választják.', powers: 'Teljesen egyenrangú a Képviselőházzal: a kormánynak mindkét ház bizalma kell, és minden törvényt mindkettőnek el kell fogadnia.' },
  gov: { pmTitle: 'miniszterelnök', investiture: 'present', noConfidence: 'simple', formation: 'A köztársasági elnök egyeztetések után kinevezi a miniszterelnököt és javaslatára a minisztereket; a kormánynak tíz napon belül mindkét házban bizalmi szavazást kell kérnie.', removal: 'Bármelyik ház megvonhatja a bizalmat; az indítványt a ház tagjainak legalább tizede írja alá.', dissolution: 'A köztársasági elnök oszlathatja fel a házakat, jellemzően akkor, ha nem alakítható többség.' },
  calendar: 'Legfeljebb öt év; az új házakat a megbízatás végétől számított 70 napon belül kell megválasztani. A szavazás vasárnap van.',
  territory: [{ name: 'régió', units: 20, note: '15 rendes és 5 különleges jogállású' }],
  referendum: 'Törvényt hatályon kívül helyező népszavazást 500 000 választópolgár vagy öt regionális tanács kezdeményezhet (75. cikk).',
  rules: {
    v: 'ITA-2026.12', cal: { rule: 'max_term', weekday: 0, early: 'deadlock', snap: [45, 70] },
    head: { by: 'assembly', body: 'a Parlament együttes ülése a régiók küldötteivel', rule: 'az első három szavazáson kétharmad, a negyediktől abszolút többség kell', size: 663, lead: 30, runoff: 0, weekday: 0, maxTerms: 0, neutral: true },
    gov: { appoint: 'a köztársasági elnök', onDefeat: 'formation' },
    upper: { mode: 'with_lower', power: 'equal', pow: 1.35, threshold: 0.03 }, ref: false, review: true,
    t: { court: 'Alkotmánybíróság', currency: 'euró', legislature: 'Parlament', mp: 'képviselő' },
  },
  sources: [
    factbook('europe/it.json'),
    seen('Alkotmány 83. cikk: az elnök választása együttes ülésen, kétharmad, a harmadik szavazás után abszolút többség', 'https://www.senato.it/istituzione/la-costituzione/parte-ii/titolo-ii/articolo-83'),
    seen('Alkotmány 88. cikk: a házak feloszlatása, a „fehér félév”', 'https://www.senato.it/istituzione/la-costituzione/parte-ii/titolo-ii/articolo-88'),
  ],
  unverified: ['56–57. cikk: 400 képviselő és 200 választott szenátor (a Factbook megerősíti)', '61. cikk: választás a megbízatás vége után 70 napon belül', '85. cikk: az elnökválasztó ülést a megbízatás lejárta előtt 30 nappal hívják össze', '92–94. cikk: a kormány kinevezése, bizalmi szavazás tíz napon belül, bizalmatlansági indítvány a tagok tizedével', '75. cikk: népszavazás 500 000 aláírással', '2017. évi 165. törvény: az egyéni és listás helyek aránya, 3 százalékos küszöb'],
  model: ['A kormány megalakulásához a játék egyetlen, az alsóházban tartott bizalmi szavazást vesz figyelembe; a szenátusi többséget a törvényhozásban érvényesíti.', 'A rendes választás napja az előző választás ötödik évfordulója előtti utolsó vasárnap.', 'A Szenátus kezdő összetétele az alsóházi arányokból becsült.'],
  missing: ['A szenátusi bizalmi szavazás külön lépésként', 'Hatályon kívül helyező népszavazás (a motor a magyar szabályt használná, ezért itt ki van kapcsolva)', 'Regionális választások', 'Választási koalíciók listaszintű bontása'],
};
