/** Spanyolország: parlamentáris alkotmányos monarchia. Forrás: az 1978-as alkotmány és a választási alaptörvény (LOREG). */
import { factbook, seen, HEREDITARY, type CountryModule } from './spec.ts';

export const ESP: CountryModule = {
  id: 'ESP', asOf: '2026-12-28', form: 'parlamentáris alkotmányos monarchia', system: 'monarchy', federal: false,
  head: { title: 'király', termMonths: 1200, veto: 'none', how: 'Örökletes uralkodó.', powers: 'Jelképes államfő: a pártokkal egyeztetve jelöltet állít a kormányfői tisztségre, és a miniszterelnök javaslatára feloszlatja a Cortest.' },
  lower: { name: 'Képviselőház', seats: 350, termMonths: 48, kind: 'pr_regional', threshold: 0.03, formula: 'dhondt', smc: 0, how: '350 hely, tartományonkénti zárt listák, d’Hondt-módszer; a küszöb tartományonként 3 százalék.' },
  upper: { name: 'Szenátus', seats: 265, termMonths: 48, elected: true, how: '208 szenátort közvetlenül választanak a Képviselőházzal egy napon, 57-et az autonóm közösségek parlamentjei küldenek.', powers: 'Módosíthat és vétót emelhet, de a Képviselőház abszolút többséggel felülbírálhatja.' },
  gov: { pmTitle: 'miniszterelnök', investiture: 'present', noConfidence: 'constructive', formation: 'A király jelöltet állít; a Képviselőház első szavazásán abszolút többség, 48 órával később egyszerű többség kell (99. cikk). Ha az első szavazástól számított két hónapon belül senki sem kap bizalmat, a király feloszlatja a Cortest.', removal: 'Konstruktív bizalmatlansági indítvány (113. cikk): abszolút többség kell, és az indítványnak meg kell neveznie az új kormányfőt.', dissolution: 'A miniszterelnök javaslatára a király feloszlatja a Cortest (115. cikk); bizalmatlansági indítvány idején és az előző feloszlatást követő egy évben nem lehet.' },
  calendar: 'Legfeljebb négy év; a miniszterelnök korábban is kérhet feloszlatást. A szavazás a feloszlató rendelet utáni 54. napon, a gyakorlatban vasárnap van.',
  lastElection: { date: '2026-11-29', src: 'Sajtóbeszámolók a 2026. november 29-i előrehozott választásról (Demócrata, Diari Més, betevé)', url: 'https://www.democrata.es/en/general-elections-spain/the-new-result-of-the-29n-after-the-cera-vote-132-seats-for-the-pp-117-for-the-psoe-and-52-for-vox/', note: 'A választás napja megerősített, a hivatalos végeredményt azonban nem sikerült megnyitni, és a sajtóban közölt mandátumszámok eltérnek egymástól; ezért a játék a 2023-as összetétellel indul, elavultként jelölve.' },
  territory: [{ name: 'autonóm közösség', units: 17 }, { name: 'autonóm város', units: 2 }],
  referendum: 'Tanácsadó népszavazást a kormány javaslatára a király írhat ki; választópolgári kezdeményezésű kötelező népszavazás nincs.',
  rules: {
    v: 'ESP-2026.12', cal: { rule: 'max_term', weekday: 0, early: 'pm', snap: [54, 54] }, head: { ...HEREDITARY },
    gov: { appoint: 'a király jelöltet állít, a Képviselőház választ', onDefeat: 'formation', dissolveText: 'A király a miniszterelnök javaslatára feloszlatta a Cortest.' },
    upper: { mode: 'with_lower', power: 'override', pow: 1.6 }, ref: false, review: true,
    t: { court: 'Alkotmánybíróság', currency: 'euró', legislature: 'Cortes', mp: 'képviselő' },
  },
  sources: [
    factbook('europe/sp.json'),
    seen('Alkotmány 99. cikk: beiktatás abszolút, majd 48 óra múlva egyszerű többséggel; két hónap után feloszlatás', 'https://www.congreso.es/es/cem/sesiones-de-investidura'),
    seen('A 99. cikk (5) bekezdése szerinti feloszlatás magyarázata', 'https://www.garrigues.com/es_ES/noticia/cuestiones-sobre-la-investidura-presidencial'),
    seen('A 2026. november 29-i választás napja és előzetes eredménye', 'https://www.diarimes.com/es/actualidad/261130/psoe-pierde-5-escanos-elecciones-queda-116-peor-resultado-diez-anos_245058.html'),
  ],
  unverified: ['68. cikk: négyéves megbízatás, választás a megbízatás vége után 30–60 nappal', '113. cikk: konstruktív bizalmatlansági indítvány', '115. cikk: feloszlatás a miniszterelnök javaslatára, az egyéves tilalom', '90. cikk: a Szenátus vétójának felülbírálása', 'LOREG 42. és 163. cikk: szavazás a rendelet utáni 54. napon, 3 százalékos tartományi küszöb', 'A 2026. novemberi választás hivatalos végeredménye'],
  model: ['A rendes választás napja az előző választás negyedik évfordulója előtti utolsó vasárnap.', 'A kormányfő a ciklus második felében, kedvező közvélemény-kutatások mellett kér feloszlatást.', 'A Szenátus közvetlenül választott helyeit a modell a képviselőházi szavazatokból, többségi torzítással osztja ki; a kezdő összetétel becslés.'],
  missing: ['A 2026. novemberi választás hivatalos eredménye és az azt követő kormányalakítás', 'A beiktatás két szavazása külön lépésként', 'Az autonóm közösségek választásai és a regionális pártok területi koncentrációja', 'A Szenátus 57 delegált helye'],
};
