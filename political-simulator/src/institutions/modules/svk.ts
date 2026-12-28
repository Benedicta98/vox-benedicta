/** Szlovákia: parlamentáris köztársaság közvetlenül választott elnökkel. Forrás: a Szlovák Köztársaság alkotmánya (460/1992) és a 180/2014. számú választási törvény. */
import { factbook, seen, type CountryModule } from './spec.ts';

export const SVK: CountryModule = {
  id: 'SVK', asOf: '2026-12-28', form: 'parlamentáris köztársaság közvetlenül választott elnökkel', system: 'parliamentary', federal: false,
  head: { title: 'köztársasági elnök', termMonths: 60, veto: 'suspensive', how: 'Az állampolgárok közvetlenül, titkos szavazással választják öt évre, szükség esetén két fordulóban; egymás után legfeljebb kétszer.', powers: 'Kinevezi a miniszterelnököt. A Nemzeti Tanácsot csak az alkotmányban felsorolt esetekben oszlathatja fel.' },
  lower: { name: 'Nemzeti Tanács', seats: 150, termMonths: 48, kind: 'pr', threshold: 0.05, formula: 'droop', smc: 0, how: '150 hely egyetlen országos körzetben, arányosan; a küszöb 5 százalék (koalícióknak magasabb).' },
  upper: null,
  gov: { pmTitle: 'miniszterelnök', investiture: 'present', noConfidence: 'simple', formation: 'A köztársasági elnök kinevezi a miniszterelnököt és javaslatára a kormányt; a kormánynak a kinevezéstől számított 30 napon belül programot kell benyújtania, és bizalmat kell kérnie a Nemzeti Tanácstól.', removal: 'A Nemzeti Tanács az összes képviselő abszolút többségével megvonhatja a bizalmat a kormánytól vagy egy tagjától.', dissolution: 'A Nemzeti Tanács feloszlatása csak az alkotmányban felsorolt helyzetekben lehetséges (például ha fél éven belül nem hagyja jóvá a kormányprogramot).' },
  calendar: 'Négyéves megbízatás; a szavazás szombaton van.',
  territory: [{ name: 'kerület', units: 8 }],
  referendum: 'Népszavazást 350 000 állampolgár petíciója vagy a Nemzeti Tanács határozata alapján a köztársasági elnök ír ki; érvényességéhez a választók több mint felének részvétele kell.',
  rules: {
    v: 'SVK-2026.12', cal: { rule: 'max_term', weekday: 6, early: 'deadlock', snap: [60, 110] },
    head: { by: 'direct', lead: 84, runoff: 14, weekday: 6, maxTerms: 2, neutral: true },
    gov: { appoint: 'a köztársasági elnök', onDefeat: 'formation' }, ref: false, review: true,
    t: { court: 'Alkotmánybíróság', currency: 'euró', legislature: 'Nemzeti Tanács', mp: 'képviselő' },
  },
  sources: [
    factbook('europe/lo.json'),
    seen('Alkotmány 73. cikk (150 képviselő, négy év), 84. cikk (határozatképesség, a jelenlévők többsége), 101. cikk (az elnök közvetlen választása öt évre)', 'https://www.nrsr.sk/web/Static/sk-SK/NRSR/Doc/publikacie-ine_Ustava_SR_1992_2017.pdf'),
    seen('Az elnöki hivatal által közzétett alkotmányszöveg', 'https://www.prezident.sk/upload-files/36982.pdf'),
  ],
  unverified: ['88. cikk: a bizalom megvonása az összes képviselő abszolút többségével', '113. cikk: bizalmi szavazás 30 napon belül', '102. cikk: a feloszlatás esetei; a 2023-as módosítás szerinti megbízatás-rövidítés háromötöddel', '95. és 98. cikk: népszavazás 350 000 aláírással, érvényességi küszöb', '180/2014. törvény: szombati szavazás, 5 százalékos küszöb, koalíciós küszöbök'],
  model: ['Az előrehozott választás a kiírás utáni 60–110. napon van: ez modellfeltevés, a határidő jogszabályhelye nincs rögzítve.', 'A rendes választás napja az előző választás negyedik évfordulója előtti utolsó szombat.', 'Az elnökválasztás első fordulója a megbízatás lejárta előtt mintegy 12 héttel, a második két héttel később van.'],
  missing: ['Népszavazás (a motor a magyar szabályt használná, ezért itt ki van kapcsolva)', 'A megbízatás háromötödös megrövidítése', 'Kerületi (megyei) választások', 'Koalíciós küszöbök'],
};
