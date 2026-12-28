/** Ausztria: szövetségi parlamentáris köztársaság közvetlenül választott elnökkel. Forrás: szövetségi alkotmánytörvény (B-VG) és a nemzeti tanácsi választási rend (NRWO). */
import { factbook, seen, type CountryModule } from './spec.ts';

export const AUT: CountryModule = {
  id: 'AUT', asOf: '2026-12-28', form: 'szövetségi parlamentáris köztársaság közvetlenül választott elnökkel', system: 'parliamentary', federal: true,
  head: { title: 'szövetségi elnök', termMonths: 72, veto: 'suspensive', how: 'A szövetségi nép közvetlenül választja hat évre; közvetlenül egyszer választható újra. Abszolút többség kell, szükség esetén második fordulóval.', powers: 'Kinevezi a kancellárt és javaslatára a kormány tagjait; a kormányt fel is mentheti. A Nemzeti Tanácsot a kormány javaslatára feloszlathatja.' },
  lower: { name: 'Nemzeti Tanács', seats: 183, termMonths: 60, kind: 'pr', threshold: 0.04, formula: 'dhondt', smc: 0, how: '183 hely arányos rendszerben, három elosztási szinten; a küszöb 4 százalék vagy egy körzeti alapmandátum.' },
  upper: { name: 'Szövetségi Tanács', seats: 60, termMonths: 0, elected: false, how: 'Nem választják közvetlenül: a tartományi gyűlések küldik a tagjait, a tartományi erőviszonyok szerint.', powers: 'A legtöbb törvény ellen csak halasztó hatályú kifogást emelhet, amelyet a Nemzeti Tanács megismételt határozattal felülbírál.' },
  gov: { pmTitle: 'kancellár', investiture: 'none', noConfidence: 'simple', formation: 'A kancellárt a szövetségi elnök nevezi ki; beiktatási szavazás nincs, de a kormánynak bírnia kell a Nemzeti Tanács többségének bizalmát.', removal: 'A Nemzeti Tanács egyszerű többséggel megvonhatja a bizalmat a kormánytól vagy egyes tagjaitól (74. cikk), a képviselők felének jelenlétében.', dissolution: 'A Nemzeti Tanács egyszerű törvénnyel feloszlathatja önmagát; a szövetségi elnök a kormány javaslatára oszlathatja fel (29. cikk).' },
  calendar: 'Ötéves törvényhozási időszak az első üléstől számítva; a választást úgy kell kitűzni, hogy az új Nemzeti Tanács az ötödik év letelte utáni napon összeülhessen. A szavazás vasárnap vagy ünnepnapon van.',
  territory: [{ name: 'tartomány', units: 9 }],
  referendum: 'Népszavazásról a Nemzeti Tanács dönt; a népi kezdeményezés (Volksbegehren) csak tárgyalási kötelezettséget keletkeztet.',
  rules: {
    v: 'AUT-2026.12', cal: { rule: 'max_term', weekday: 0, early: 'pm', snap: [65, 90] },
    head: { by: 'direct', lead: 100, runoff: 28, weekday: 0, maxTerms: 2, neutral: true },
    gov: { appoint: 'a szövetségi elnök', onDefeat: 'formation', dissolveText: 'A Nemzeti Tanács törvénnyel feloszlatta önmagát.' },
    upper: { mode: 'delegated', power: 'delay', pow: 1 }, ref: false, review: true,
    t: { court: 'Alkotmánybíróság', currency: 'euró', legislature: 'Nemzeti Tanács', mp: 'képviselő' },
  },
  sources: [
    factbook('europe/au.json'),
    seen('B-VG 27. cikk: ötéves törvényhozási időszak, a választás kitűzése', 'https://ris.bka.gv.at/eli/bgbl/1930/1/A27/NOR40087977'),
    seen('B-VG 60. cikk: a szövetségi elnök közvetlen választása hat évre, egyszeri újraválasztás', 'https://www.ris.bka.gv.at/eli/bgbl/1930/1/A60/NOR40235171'),
  ],
  unverified: ['B-VG 70. cikk: a kancellár kinevezése', 'B-VG 74. cikk: bizalmatlansági szavazás', 'B-VG 29. cikk: feloszlatás az elnök által, illetve önfeloszlatás', 'B-VG 26. cikk: a szavazás vasárnap vagy ünnepnapon', 'NRWO: 4 százalékos küszöb, alapmandátum', 'A szövetségi elnök választásának napja és a második forduló időpontja (Bundespräsidentenwahlgesetz)'],
  model: ['Az előrehozott választás a kiírás utáni 65–90. napon van: ez modellfeltevés, a határidő jogszabályhelye nincs rögzítve.', 'A rendes választás napja az előző választás ötödik évfordulója előtti utolsó vasárnap.', 'Az elnökválasztás első fordulója a megbízatás lejárta előtt mintegy 100 nappal, a második négy héttel később van.', 'Az önfeloszlatást a modell a kormánytöbbség döntéseként kezeli, a ciklus második felében.'],
  missing: ['A Szövetségi Tanács összetétele (a tartományi választásoktól függ)', 'Tartományi választások', 'Az elnök kormányfelmentési jogköre', 'Népi kezdeményezés és népszavazás'],
};
