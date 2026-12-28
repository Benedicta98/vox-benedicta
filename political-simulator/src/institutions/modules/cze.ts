/** Csehország: parlamentáris köztársaság közvetlenül választott elnökkel. Forrás: a Cseh Köztársaság alkotmánya (1/1993) és a 247/1995. számú választási törvény. */
import { factbook, seen, type CountryModule } from './spec.ts';

export const CZE: CountryModule = {
  id: 'CZE', asOf: '2026-12-28', form: 'parlamentáris köztársaság közvetlenül választott elnökkel', system: 'parliamentary', federal: false,
  head: { title: 'köztársasági elnök', termMonths: 60, veto: 'suspensive', how: 'Közvetlen választás abszolút többséggel, szükség esetén két fordulóban; öt évre, egymás után legfeljebb kétszer.', powers: 'Kinevezi a miniszterelnököt és javaslatára a kormány tagjait. A Képviselőházat csak az alkotmány 35. cikkében felsorolt esetekben oszlathatja fel.' },
  lower: { name: 'Képviselőház', seats: 200, termMonths: 48, kind: 'pr_regional', threshold: 0.05, formula: 'droop', smc: 0, how: '200 hely, 14 választókerület, arányos elosztás; a küszöb 5 százalék (koalícióknak magasabb).' },
  upper: { name: 'Szenátus', seats: 81, termMonths: 72, elected: true, how: '81 egyéni körzet, kétfordulós többségi választás, hat évre; kétévente a helyek harmada újul meg.', powers: 'Elutasíthat vagy módosítást javasolhat, de a Képviselőház az összes képviselő abszolút többségével felülbírálhatja.' },
  gov: { pmTitle: 'miniszterelnök', investiture: 'present', noConfidence: 'simple', formation: 'A köztársasági elnök kinevezi a miniszterelnököt és javaslatára a kormány tagjait; a kormány a kinevezéstől számított 30 napon belül bizalmat kér a Képviselőháztól (68. cikk).', removal: 'Bizalmatlansági indítványt legalább 50 képviselő nyújthat be; elfogadásához az összes képviselő abszolút többsége kell (72. cikk).', dissolution: 'A köztársasági elnök csak a 35. cikk eseteiben oszlathat (például ha a házelnök javaslatára kinevezett kormány sem kap bizalmat, vagy a ház három hónapnál tovább határozatképtelen).' },
  calendar: 'Négyéves megbízatás; a választást a megbízatás lejárta előtti 30 napon belül tartják, két napon (pénteken és szombaton). A Szenátus harmadát kétévente, ősszel választják.',
  territory: [{ name: 'kerület', units: 13 }, { name: 'főváros (Prága)', units: 1 }],
  referendum: 'Általános országos népszavazásról nincs törvény; népszavazás csak külön alkotmánytörvénnyel tartható.',
  rules: {
    v: 'CZE-2026.12', cal: { rule: 'max_term', weekday: 6, early: 'deadlock', snap: [50, 60] },
    head: { by: 'direct', lead: 54, runoff: 14, weekday: 6, maxTerms: 2, neutral: true },
    gov: { appoint: 'a köztársasági elnök', onDefeat: 'formation' },
    upper: { mode: 'own', classes: 3, own: [10, 1, 2, 0], power: 'override', pow: 1.9 }, ref: false, review: true,
    t: { court: 'Alkotmánybíróság', currency: 'korona', legislature: 'Parlament', mp: 'képviselő' },
  },
  sources: [
    factbook('europe/ez.json'),
    seen('Alkotmány 16. cikk (200 képviselő, négy év), 68. cikk (bizalmi szavazás 30 napon belül), 72. cikk (bizalmatlanság: 50 képviselő, az összes képviselő abszolút többsége)', 'https://vlada.gov.cz/assets/ppov/rnm/dokumenty/vladni-dokumenty/ustava_2.pdf'),
    seen('Az alkotmány harmadik fejezete (végrehajtó hatalom), 68. cikk', 'https://www.pracepropravniky.cz/zakony/ustava-ceske-republiky-cr-online/cl-68/'),
    seen('A feloszlatás esetei (másodlagos forrás)', 'https://is.cevro.cz/el/cevro/jaro2023/k101117/Cesky_parlamentarismus.pdf'),
  ],
  unverified: ['16. cikk (2) bekezdés: 81 szenátor hat évre, kétévente harmaduk megújul (a Factbook megerősíti a részleges megújulást)', '17. cikk: választás a megbízatás lejárta előtti 30 napon belül, feloszlatás után 60 napon belül', '35. cikk pontos szövege', '47. cikk: a Szenátus felülbírálása', '54–56. cikk: az elnök közvetlen választása, a választás határidői', '247/1995. törvény: kétnapos szavazás, küszöbök, a kiosztási képlet (a motor Droop-kvótával közelít)'],
  model: ['Az elnökválasztás első fordulója a megbízatás lejárta előtt mintegy nyolc héttel, szombaton, a második két héttel később van (modell; a kétnapos szavazás második napja).', 'A rendes választás napja az előző választás negyedik évfordulója előtti utolsó szombat (a kétnapos szavazás második napja).', 'A szenátusi választás a páros évek októberének első szombatján van; a két fordulót a játék egy napon számolja el.', 'A Szenátus kezdő összetétele az alsóházi arányokból becsült.'],
  missing: ['A Szenátus dokumentált kezdő összetétele', 'A képviselőház önfeloszlatása háromötödös határozattal', 'Kerületi (regionális) választások', 'Koalíciós küszöbök'],
};
