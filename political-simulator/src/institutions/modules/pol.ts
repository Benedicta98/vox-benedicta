/** Lengyelország: parlamentáris köztársaság közvetlenül választott elnökkel. Forrás: az 1997. április 2-i alkotmány és a Választási Kódex. */
import { factbook, seen, type CountryModule } from './spec.ts';

export const POL: CountryModule = {
  id: 'POL', asOf: '2026-12-28', form: 'parlamentáris köztársaság közvetlenül választott elnökkel', system: 'parliamentary', federal: false,
  head: { title: 'köztársasági elnök', termMonths: 60, veto: 'strong', how: 'Közvetlen választás abszolút többséggel, szükség esetén két fordulóban; öt évre, egyszer választható újra.', powers: 'Kijelöli a miniszterelnököt, és megvétózhatja a törvényeket; a vétót a Szejm háromötödös többséggel írhatja felül. A Szejm megbízatását csak a kormányalakítás vagy a költségvetés kudarca esetén rövidítheti meg.' },
  lower: { name: 'Szejm', seats: 460, termMonths: 48, kind: 'pr_regional', threshold: 0.05, formula: 'dhondt', smc: 0, how: '460 hely, többmandátumos körzetek, arányos elosztás d’Hondt-módszerrel; a küszöb 5, pártszövetségnek 8 százalék.' },
  upper: { name: 'Szenátus', seats: 100, termMonths: 48, elected: true, how: '100 egyéni körzet, relatív többség; a Szejmmel egy napon választják, azonos megbízatásra.', powers: 'Módosíthat vagy elutasíthat, de a Szejm abszolút többséggel felülbírálhatja.' },
  gov: { pmTitle: 'miniszterelnök', investiture: 'present', noConfidence: 'constructive', formation: 'Három lépés (154–155. cikk): az elnök kijelöli a miniszterelnököt, akinek 14 napon belül bizalmat kell kapnia a Szejmtől; ha nem sikerül, a Szejm maga választ kormányfőt; végül az elnök újra kinevez, és egyszerű többség is elég. Ha ez is kudarc, az elnök megrövidíti a Szejm megbízatását, és választást ír ki.', removal: 'Konstruktív bizalmatlansági indítvány (158. cikk): a képviselők törvényes létszámának többsége kell, és meg kell nevezni az új miniszterelnököt.', dissolution: 'A Szejm kétharmaddal megrövidítheti saját megbízatását (98. cikk); az elnök csak az alkotmányban felsorolt esetekben teheti meg.' },
  calendar: 'Négyéves megbízatás; a választást munkaszüneti napra, a ciklus lejárta előtti 30 napon belülre kell kitűzni. A Szejmet és a Szenátust egy napon választják.',
  territory: [{ name: 'vajdaság', units: 16 }],
  referendum: 'Országos népszavazást a Szejm vagy – a Szenátus hozzájárulásával – az elnök rendelhet el; a választópolgárok csak kérhetik a Szejmtől.',
  rules: {
    v: 'POL-2026.12', cal: { rule: 'max_term', weekday: 0, early: 'deadlock', snap: [40, 45] },
    head: { by: 'direct', lead: 80, runoff: 14, weekday: 0, maxTerms: 2, neutral: true },
    gov: { appoint: 'a köztársasági elnök jelöl, a Szejm ad bizalmat', onDefeat: 'formation', cohab: true },
    upper: { mode: 'with_lower', power: 'override', pow: 1.9 }, ref: false, review: true,
    t: { court: 'Alkotmánybíróság', currency: 'zloty', legislature: 'parlament', mp: 'képviselő' },
  },
  sources: [
    factbook('europe/pl.json'),
    seen('Alkotmány 98. cikk: négyéves megbízatás, a Szejm kétharmaddal megrövidítheti; 154–155. cikk: a kormány megalakítása és a bizalmi szavazás; 158. cikk: konstruktív bizalmatlanság', 'https://www.senat.gov.pl/gfx/senat/userfiles/_public/k10/kancelaria/wydawnictwa/pdf/konstytucja_rp_a5.pdf'),
    seen('A 155. cikk szerinti kötelező megbízatás-rövidítés magyarázata', 'https://zpe.gov.pl/a/przeczytaj/D152yTM91'),
  ],
  unverified: ['98. cikk (2) bekezdés: a választás napja a ciklus lejárta előtti 30 napon belüli munkaszüneti nap', '127–128. cikk: az elnök ötéves megbízatása, a választás a megbízatás lejárta előtt 100–75 nappal', '122. cikk: az elnöki vétó háromötödös felülírása', '158. cikk: az indítványhoz legalább 46 képviselő kell', '121. cikk: a Szenátus határozatának felülbírálása', 'Választási Kódex: 5 és 8 százalékos küszöb, d’Hondt-módszer, 100 egyéni szenátusi körzet'],
  model: ['Az előrehozott választás a kiírás utáni 40–45. napon van: ez modellfeltevés, a határidő jogszabályhelye nincs rögzítve.', 'A motor a vétó felülírásához kétharmadot kér; a lengyel szabály háromötöd, ez közelítés.', 'A három lépcsős kormányalakítást a játék egyetlen bizalmi szavazással közelíti.', 'A rendes választás napja a negyedik évforduló előtti utolsó vasárnap; az elnökválasztás első fordulója a megbízatás lejárta előtt mintegy 80 nappal van.', 'A Szenátus kezdő összetétele az alsóházi arányokból becsült.'],
  missing: ['A kormányalakítás második és harmadik lépése külön szakaszként', 'A Szenátus dokumentált kezdő összetétele (az adatfájlban megvan, a pártok megfeleltetése hiányzik)', 'Vajdasági (regionális) választások', 'A nemzetiségi listák küszöbmentessége'],
};
