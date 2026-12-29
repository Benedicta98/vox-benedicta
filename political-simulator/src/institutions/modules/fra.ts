/** Franciaország: félelnöki köztársaság. Forrás: az 1958. október 4-i alkotmány. */
import { factbook, seen, type CountryModule } from './spec.ts';

export const FRA: CountryModule = {
  id: 'FRA', asOf: '2026-12-28', form: 'félelnöki köztársaság', system: 'semipresidential', federal: false,
  head: { title: 'köztársasági elnök', termMonths: 60, veto: 'suspensive', how: 'Közvetlen választás, abszolút többséggel, szükség esetén két fordulóban; öt évre, egymás után legfeljebb kétszer. Az első forduló a megbízatás lejárta előtt 20–35 nappal van.', powers: 'Kinevezi a miniszterelnököt, és feloszlathatja a Nemzetgyűlést; a feloszlatás utáni választást követő egy évben újabb feloszlatás nem lehet.' },
  lower: { name: 'Nemzetgyűlés', seats: 577, termMonths: 60, kind: 'tworound', threshold: 0, formula: 'dhondt', smc: 577, how: '577 egyéni körzet, kétfordulós többségi választás.' },
  upper: { name: 'Szenátus', seats: 348, termMonths: 72, elected: false, how: 'Közvetett választás megyei elektori testületekben, hat évre; háromévente a helyek fele újul meg.', powers: 'Vita esetén a kormány kérésére a Nemzetgyűlés dönt végső fokon.' },
  gov: { pmTitle: 'miniszterelnök', investiture: 'none', noConfidence: 'simple', formation: 'A miniszterelnököt a köztársasági elnök nevezi ki (8. cikk); kötelező beiktatási szavazás nincs. Ha a Nemzetgyűlés többsége más politikai oldalhoz tartozik, mint az elnök, társbérlet (kohabitáció) alakul ki.', removal: 'Bizalmatlansági indítvány (49. cikk): a képviselők legalább tizede nyújthatja be, és a Nemzetgyűlés összes tagjának többsége kell hozzá.', dissolution: 'A köztársasági elnök feloszlathatja a Nemzetgyűlést (12. cikk); a választás a feloszlatás után 20–40 nappal van.' },
  calendar: 'Legfeljebb öt év; az elnök korábban is feloszlathatja a Nemzetgyűlést. A szavazás vasárnap van.',
  territory: [{ name: 'régió', units: 18, note: '13 anyaországi és 5 tengerentúli' }, { name: 'megye', units: 101, note: '96 anyaországi és 5 tengerentúli' }],
  referendum: 'Népszavazást a köztársasági elnök írhat ki; választópolgári kezdeményezésű kötelező népszavazás nincs.',
  rules: {
    v: 'FRA-2026.12', cal: { rule: 'max_term', weekday: 0, early: 'head', snap: [20, 40] },
    head: { by: 'direct', lead: 21, runoff: 14, weekday: 0, maxTerms: 2, dissolves: true, neutral: false },
    gov: { appoint: 'a köztársasági elnök', onDefeat: 'formation', cohab: true, dissolveText: 'A köztársasági elnök feloszlatta a Nemzetgyűlést.' },
    upper: { mode: 'indirect', power: 'override', pow: 1 }, ref: false, review: true,
    t: { court: 'Alkotmánytanács', currency: 'euró', legislature: 'Parlament', mp: 'képviselő' },
  },
  sources: [
    factbook('europe/fr.json'),
    seen('Alkotmány 7. cikk: az elnök választása abszolút többséggel, a megbízatás lejárta előtt 20–35 nappal', 'https://www.senat.fr/reglement/pouvoirs_publics6.html'),
    seen('Alkotmány 8. cikk (a miniszterelnök kinevezése) és 12. cikk (feloszlatás, választás 20–40 napon belül)', 'https://www.elysee.fr/la-presidence/le-president-dans-la-constitution'),
    seen('Alkotmány 49. cikk: bizalmatlansági indítvány, a tagok tizede és az összes tag többsége', 'https://www.village-justice.com/articles/confiance-censure-dissolution-demission-destitution-que-dit-constitution,54346.html'),
  ],
  unverified: ['6. cikk: ötéves megbízatás, legfeljebb két egymást követő ciklus (a Factbook megerősíti)', '7. cikk: a második forduló az első után 14 nappal', '12. cikk: a feloszlatást követő évben nincs újabb feloszlatás', '45. cikk: a Nemzetgyűlés végső szava a Szenátussal szemben', 'A Nemzetgyűlés megbízatásának pontos vége (Code électoral L.O. 121)'],
  model: ['A rendes nemzetgyűlési választás napja az előző választás ötödik évfordulója előtti utolsó vasárnap; a két fordulót a játék egy napon számolja el.', 'Az újonnan megválasztott elnök feloszlatja a Nemzetgyűlést, ha a kormány nem az ő oldalához tartozik, és a tilalmi év letelt.', 'Az elnökválasztás első fordulója a megbízatás lejárta előtti harmadik vasárnap körül van.'],
  missing: ['A Szenátus összetétele és választása', 'A 49. cikk (3) bekezdése: törvény elfogadása szavazás nélkül, a kormány felelősségvállalásával', 'Az elnöki rendeleti és rendkívüli jogkörök', 'Régiós és megyei választások'],
};
