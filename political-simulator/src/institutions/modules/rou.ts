/** Románia: félelnöki köztársaság. Forrás: Románia alkotmánya (2003-ban módosítva) és a 208/2015. számú választási törvény. */
import { factbook, seen, type CountryModule } from './spec.ts';

export const ROU: CountryModule = {
  id: 'ROU', asOf: '2026-12-28', form: 'félelnöki köztársaság', system: 'semipresidential', federal: false,
  head: { title: 'államelnök', termMonths: 60, veto: 'suspensive', how: 'Közvetlen választás abszolút többséggel, szükség esetén két fordulóban; öt évre, legfeljebb két ciklusra.', powers: 'Kijelöli a miniszterelnök-jelöltet. A Parlamentet csak akkor oszlathatja fel, ha az 60 napon belül nem ad bizalmat kormánynak, és legalább két felkérést elutasított; évente legfeljebb egyszer, és megbízatása utolsó hat hónapjában nem.' },
  lower: { name: 'Képviselőház', seats: 331, termMonths: 48, kind: 'pr', threshold: 0.05, formula: 'dhondt', smc: 0, how: 'Megyei listás, arányos választás; a küszöb 5 százalék. A létszámban a nemzeti kisebbségek képviselői is benne vannak.' },
  upper: { name: 'Szenátus', seats: 136, termMonths: 48, elected: true, how: '136 hely megyei listás, arányos választással; a Képviselőházzal egy napon, azonos megbízatásra.', powers: 'A törvényhozásban a két ház közel egyenrangú; a kormány beiktatásáról és megbuktatásáról együttes ülésen döntenek.' },
  gov: { pmTitle: 'miniszterelnök', investiture: 'all', noConfidence: 'simple', formation: 'Az államelnök kijelöli a miniszterelnök-jelöltet, aki a két ház együttes ülésén kér bizalmat; ehhez az összes képviselő és szenátor többsége kell.', removal: 'Bizalmatlansági (cenzúra-) indítvány a két ház együttes ülésén, az összes képviselő és szenátor többségével.', dissolution: 'Csak az elnök oszlathat, és csak sikertelen kormányalakítás után (89. cikk).' },
  calendar: 'Négyéves megbízatás; a választást a megbízatás lejártától vagy a feloszlatástól számított három hónapon belül kell megtartani. A két házat egy napon választják, vasárnap.',
  territory: [{ name: 'megye', units: 41 }, { name: 'főváros (Bukarest)', units: 1 }],
  referendum: 'Népszavazást az államelnök (a Parlament véleményének kikérése után) kezdeményezhet; választópolgári kezdeményezésű kötelező népszavazás nincs.',
  rules: {
    v: 'ROU-2026.12', cal: { rule: 'max_term', weekday: 0, early: 'deadlock', snap: [60, 90] },
    head: { by: 'direct', lead: 21, runoff: 14, weekday: 0, maxTerms: 2, neutral: true },
    gov: { appoint: 'az államelnök jelöl, a Parlament ad bizalmat', onDefeat: 'formation', cohab: true },
    upper: { mode: 'with_lower', power: 'equal', pow: 1.03, threshold: 0.05 }, ref: false, review: true,
    t: { court: 'Alkotmánybíróság', currency: 'lej', legislature: 'Parlament', mp: 'képviselő' },
  },
  sources: [
    factbook('europe/ro.json'),
    seen('Alkotmány 89. cikk: a Parlament feloszlatásának feltételei (60 nap, két elutasított felkérés, évente egyszer, nem az elnöki megbízatás utolsó hat hónapjában)', 'https://legeaz.net/constitutia-romaniei/articolul-89-constitutie'),
    seen('Alkotmány 63. cikk: választás a feloszlatástól számított három hónapon belül', 'https://www.cdep.ro/ords/pls/dic/site.page?id=371'),
    seen('A beiktatáshoz szükséges szavazatszám (az összes képviselő és szenátor többsége) egy 2026-os szavazás példáján', 'https://spotmedia.ro/stiri/opinii-si-analize/in-premiera-pentru-romania-toate-criteriile-pentru-anticipate-au-fost-indeplinite-decizia-e-exclusiv-la-nicusor-dan'),
  ],
  unverified: ['63. cikk (1) bekezdés: négyéves megbízatás', '81. és 83. cikk: az elnök kétfordulós választása, ötéves megbízatás, legfeljebb két ciklus (a Factbook megerősíti)', '85. és 103. cikk: a miniszterelnök-jelölt kijelölése és a bizalmi szavazás', '113. cikk: cenzúraindítvány', '208/2015. törvény: 5 százalékos küszöb, megyei listák', 'A Képviselőház pontos létszáma ciklusonként változhat (a Factbook 331-et ad meg)'],
  model: ['Az előrehozott választás a kiírás utáni 60–90. napon van: ez modellfeltevés, a határidő jogszabályhelye nincs rögzítve.', 'A rendes választás napja az előző választás negyedik évfordulója előtti utolsó vasárnap.', 'Az elnökválasztás első fordulója a megbízatás lejárta előtti harmadik vasárnap körül, a második két héttel később van.', 'A beiktatást és a cenzúraindítványt a játék az alsóházban szavaztatja meg, az összes képviselő többségével; a Szenátust a törvényhozásban veszi figyelembe.', 'A Szenátus kezdő összetétele az alsóházi arányokból becsült.'],
  missing: ['Együttes ülés a két ház tagjaival', 'A Szenátus dokumentált kezdő összetétele (az adatfájlban megvan, a pártok megfeleltetése hiányzik)', 'Megyei és helyi választások', 'Az elnök felfüggesztése népszavazással', 'A kormányfői tisztség koalíciós megállapodás szerinti rotációja'],
};
