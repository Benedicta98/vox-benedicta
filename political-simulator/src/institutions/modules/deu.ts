/** Németország: szövetségi parlamentáris köztársaság. Forrás: Grundgesetz (GG) és a szövetségi választási törvény (BWahlG). */
import { factbook, opened, seen, type CountryModule } from './spec.ts';

const GG = 'https://raw.githubusercontent.com/bundestag/gesetze/master/g/gg/index.md';
export const DEU: CountryModule = {
  id: 'DEU', asOf: '2026-12-28', form: 'szövetségi parlamentáris köztársaság', system: 'parliamentary', federal: true,
  head: { title: 'szövetségi elnök', termMonths: 60, veto: 'suspensive', how: 'A Szövetségi Gyűlés választja öt évre: a Bundestag tagjai és ugyanennyi, a tartományi parlamentek által választott küldött. Az első két fordulóban a tagok többsége kell, a harmadikban a legtöbb szavazat elég. Közvetlenül egyszer választható újra.', powers: 'Javaslatot tesz a kancellár személyére és kinevezi. A Bundestagot csak a kancellárválasztás kudarca (GG 63. cikk) vagy elvesztett bizalmi szavazás (68. cikk) után oszlathatja fel.' },
  lower: { name: 'Bundestag', seats: 630, termMonths: 48, kind: 'mmp', threshold: 0.05, formula: 'saintelague', smc: 299, how: 'Vegyes arányos rendszer: 299 egyéni körzet és tartományi listák, a helyek a listás szavazatok arányában oszlanak el; a küszöb 5 százalék.' },
  upper: { name: 'Bundesrat', seats: 69, termMonths: 0, elected: false, how: 'Nem választják: a tartományi kormányok tagjaiból áll, tartományonként 3–6 szavazattal.', powers: 'A hozzájárulásához kötött törvényeket megakadályozhatja, a többi ellen kifogást emelhet.' },
  gov: { pmTitle: 'kancellár', investiture: 'all', noConfidence: 'constructive', formation: 'A kancellárt a szövetségi elnök javaslatára a Bundestag választja vita nélkül, a tagok többségével (kancellári többség). Ha ez nem sikerül, a Bundestag 14 napon belül maga választhat; ha ekkor csak relatív többség jön össze, az elnök hét napon belül kinevezi a megválasztottat vagy feloszlatja a Bundestagot.', removal: 'Csak konstruktív bizalmatlansági indítvánnyal: a Bundestag a tagok többségével utódot választ (67. cikk).', dissolution: 'A kancellár nem oszlathat szabadon. Ha a bizalmi szavazást elveszti (68. cikk), a szövetségi elnök a javaslatára 21 napon belül feloszlathatja a Bundestagot.' },
  calendar: 'Kötött megbízatás: a választást a ciklus kezdete után legkorábban 46, legkésőbb 48 hónappal kell megtartani; feloszlatás után 60 napon belül. A szavazás vasárnap vagy ünnepnapon van.',
  territory: [{ name: 'tartomány', units: 16 }],
  referendum: 'Országos népszavazás csak a szövetségi terület újrafelosztásáról lehet; választópolgári kezdeményezésű országos népszavazás nincs.',
  rules: {
    v: 'DEU-2026.12', cal: { rule: 'fixed_term', weekday: 0, early: 'deadlock', snap: [45, 60] },
    head: { by: 'assembly', body: 'Szövetségi Gyűlés', rule: 'az első két fordulóban a tagok többsége kell, a harmadikban a legtöbb szavazat elég', lead: 30, runoff: 0, weekday: 0, maxTerms: 2, neutral: true },
    gov: { appoint: 'a Bundestag választja a szövetségi elnök javaslatára', onDefeat: 'formation' },
    upper: { mode: 'delegated', power: 'consent', pow: 1 }, ref: false, review: true,
    t: { court: 'Szövetségi Alkotmánybíróság', currency: 'euró', legislature: 'Bundestag', mp: 'képviselő' },
  },
  sources: [
    factbook('europe/gm.json'),
    opened('Grundgesetz 51. cikk (Bundesrat), 54. cikk (szövetségi elnök), 63. cikk (kancellárválasztás), 68. cikk (bizalmi szavazás, feloszlatás 21 napon belül)', GG),
    seen('Grundgesetz 39. cikk: a választás a ciklus 46–48. hónapjában, feloszlatás után 60 napon belül', 'https://www.gesetze-im-internet.de/gg/art_39.html'),
    seen('Bundeswahlleiterin: a 2029-es választás időablaka, új választás feloszlatás után', 'https://bundeswahlleiterin.de/bundestagswahlen/2029.html'),
    seen('Grundgesetz 67. cikk: konstruktív bizalmatlansági indítvány', 'https://www.bundestag.de/services/glossar/konst_misstrau-245482'),
    seen('Grundgesetz VI. fejezet, a szövetségi kormány (63., 67., 68. cikk)', 'https://www.bpb.de/themen/menschenrechte/grundgesetz/44193/vi-die-bundesregierung/'),
  ],
  unverified: ['A 2023-as választójogi reform részletei (630 hely, a körzeti győzelem listás fedezete): a megnyitott törvényszöveg-tükör a korábbi, 598 fős állapotot mutatja; a 630-as létszám a Factbookból származik', 'BWahlG 16. §: a szavazás vasárnap vagy ünnepnapon van', 'A ciklus a megválasztott Bundestag első ülésével kezdődik (legkésőbb a választás utáni 30. napon)'],
  model: ['A ciklus kezdetét a modell a választás utáni 30. napra teszi; a rendes választás a négyéves évfordulóhoz legközelebbi, az ablakba eső vasárnap.', 'A Szövetségi Gyűlés létszáma a Bundestag kétszerese; a tartományi küldöttek megoszlását a modell a Bundestag arányaival közelíti.', 'A szövetségi elnök választása a megbízatás lejárta előtt 30 nappal van.'],
  missing: ['A Bundesrat összetétele (a tartományi kormányoktól függ) és a hozzájárulási törvények', 'Tartományi választások', 'A kancellárválasztás második és harmadik szakasza külön lépésként', 'A bizalmi szavazás mint a feloszlatás útja a játékos számára'],
};
