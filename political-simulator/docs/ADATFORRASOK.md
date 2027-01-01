# Adatforrások és becslések

Az adatok állása: 2026. december. A játékban ugyanez az **Adatok és források** oldalon olvasható.

A program háromféle adatot különböztet meg: *dokumentált* (forrása és dátuma van), *becsült* (képletből vagy kézi közelítésből) és *szimulált* (a játszmában keletkezett). Az utóbbi sosem jelenik meg tényként.

## Magyarország

| Forrás | Érvényes |
|---|---|
| [Nemzeti Választási Iroda: a 2026. évi országgyűlési választás jogerős eredménye, körzethatárok, választópolgárok száma](https://vtr.valasztas.hu/ogy2026) | 2026-05-07 |
| [KSH STADAT 21.1.2.2.: egy főre jutó GDP vármegyénként](https://www.ksh.hu/stadat_files/gdp/hu/gdp0078.html) | 2025 |
| [KSH STADAT 20.1.2.8.: munkanélküliségi ráta vármegyénként](https://www.ksh.hu/stadat_files/mun/hu/mun0083.html) | 2022 (a tábla utolsó éve) |
| [KSH STADAT 22.1.2.2.: lakónépesség korcsoport és vármegye szerint](https://www.ksh.hu/stadat_files/nep/hu/nep0035.html) | 2026-01-01 |
| [KSH STADAT 8.1.2.2.: települések száma és népessége](https://www.ksh.hu/stadat_files/fol/hu/fol0007.html) | 2026-01-01 |
| [2011. évi CCIII. törvény az országgyűlési képviselők választásáról](https://njt.hu/jogszabaly/2011-203-00-00) | 2026-01-01 |
| [2024. évi LXXIX. törvény egyes választási tárgyú törvények módosításáról](https://mkogy.jogtar.hu/jogszabaly?docid=A2400079.TV) | 2025-01-01 |
| [Magyarország Alaptörvénye](https://njt.hu/jogszabaly/2011-4301-02-00) | 2026-07-20 |
| [Az NVB megállapítása a 2026. április 12-i választás országos listás eredményéről (sajtóközlés)](https://infostart.hu/belfold/2026/04/29/valasztas-2026-megallapitotta-az-orszagos-listas-eredmenyt-az-nvb) | 2026-04-29 |
| [IPU Parline: Hungary, National Assembly, April 2026](https://data.ipu.org/parliament/HU/HU-LC01/election/HU-LC01-E20260412) | 2026-04-12 |
| [1/2022. (IV. 26.) NVB közlemény a 2022. évi választás eredményéről](https://njt.jog.gov.hu/jogszabaly/2022-1-C0-6H) | 2022-04-26 |
| [Győzteskompenzáció – a 2022-es töredékszavazatok (NVI-adatok alapján)](https://hu.wikipedia.org/wiki/Gy%C5%91zteskompenz%C3%A1ci%C3%B3) | 2022-04-26 |
| [2018 Hungarian parliamentary election (NVI-adatok alapján)](https://en.wikipedia.org/wiki/2018_Hungarian_parliamentary_election) | 2018-04-08 |
| [2024 European Parliament election in Hungary (NVI-adatok alapján)](https://en.wikipedia.org/wiki/2024_European_Parliament_election_in_Hungary) | 2024-06-09 |
| [Közvélemény-kutatások, 2026. január (Medián, IDEA, Publicus, Závecz összefoglalói)](https://telex.hu/english/2026/01/14/tisza-party-gains-ground-again-currently-12-percentage-points-ahead-of-fidesz-among-likely-voters) | 2026-01-27 |
| [A 2027. évi központi költségvetés elfogadása](https://telex.hu/gazdasag/2026/12/14/2027-koltsegvetes-elfogadas-parlament-modosito-javaslatok) | 2026-12-14 |
| [Közlemény a Monetáris Tanács 2026. december 15-i üléséről](https://www.mnb.hu/monetaris-politika/a-monetaris-tanacs/kozlemenyek/2026/kozlemeny-a-monetaris-tanacs-2026-december-15-i-uleserol) | 2026-12-15 |
| [Fogyasztóiár-index, 2026. november (KSH-adat)](https://allampapirkalkulator.hu/inflacio) | 2026-11-30 |
| [Európai Bizottság, országprognózis: Magyarország](https://economy-finance.ec.europa.eu/economic-surveillance-eu-member-states/country-pages/hungary/economic-forecast-hungary_en) | 2026-11-15 |
| [Adóváltozások 2027 (elfogadva 2026. november 24.)](https://www.ey.com/hu_hu/insights/tax/kiemelt-adovaltozasok) | 2026-11-30 |
| [CIA World Factbook (factbook.json)](https://github.com/factbook/factbook.json) | 2026-02-01 |
| [Hivatalba lépett az új köztársasági elnök](https://telex.hu/belfold/2026/08/19/baka-andras-koztarsasagi-elnok-sandor-palota-atvette-hivatalat) | 2026-08-19 |
| [Megalakult a kormány (2026. május 12.)](https://telex.hu/belfold/2026/05/12/felallt-magyar-peter-vezetesevel-az-uj-kormany) | 2026-05-12 |

**Ellenőrzés a nyers adatokból.** A program saját választási motorja a 106 körzet és a 20 vármegye hivatalos 2026-os szavazataiból szavazatra pontosan a kihirdetett eredményt adja: 96 + 10 egyéni győztes, azonos töredékszavazatok, 26 712-es kedvezményes kvóta, 141/52/6 mandátum. A 2022-es listás mandátumokat szintén visszaadja.

Az NVI jelölteket is közöl. A letöltő (`tools/data/hu-official.mjs`) neveket nem ment, csak pártonként összesített szavazatot.

**Másodlagos forrásból származik** a 2018-as és a 2024-es eredmény (Wikipédia, NVI-adatok alapján) és az infláció (pénzügyi portál, KSH-adat). A Nemzeti Jogszabálytár (njt.hu) ebből a fejlesztői környezetből nem válaszolt, ezért a jogszabályok szövegét másodközlésből ellenőriztem.

**Becslés:**

- a **listás** szavazatok körzeti bontása: az NVI ezt a felhasznált fájlokban vármegyénként közli, a körzeteken belül az egyéni szavazatok mintáját követi;
- a 2018-as, 2022-es és 2026. januári kiindulópont területi mintája: a 2022-es egyéni eredményből készül. Budapest és Pest körzeteit azóta átrajzolták, ott a vármegyei arányt a 2026-os belső különbségek osztják tovább;
- a 2022-ben megválasztott ellenzéki egyéni képviselők pártok közti megoszlása;
- a 2022-es közös ellenzéki lista felosztása a tagpártok között;
- a 2018-as és 2022-es kiindulópont kerekített makroadatai;
- a 2026. januári támogatottság: öt közvélemény-kutatás kerekített átlaga;
- a vármegyék mai munkanélkülisége: a 2022-es arányokat vetíti a friss országos rátára;
- a választói csoportok (fiatalok, munkások, diplomások és mások) pártkötődése.

A 106 választókerület határvonala az NVI adataiból való, egyszerűsített rajzolattal.

## Önkormányzatok

| Adat | Forrás | Állapot |
|---|---|---|
| A 2024. június 9-i önkormányzati választás eredménye: polgármesterek, testületek, egyéni választókerületek, kompenzációs listák, vármegyei listák, főpolgármester, fővárosi lista | Nemzeti Választási Iroda, vtr.valasztas.hu/onk2024, jogerős eredmény | dokumentált; `data/hu/local-2024.json` |
| Településhatárok, vármegyehatárok, országhatár | Nemzeti Választási Iroda, a választási térkép határai, 100 méter körüli pontosságra egyszerűsítve | dokumentált; `data/hu/telep-geo.json` |
| Lakónépesség és terület településenként | KSH, Magyarország helységnévtára, 2024. január 1. | dokumentált |
| A választás szabályai | 2010. évi L. törvény | a szöveg ebből a környezetből nem volt letölthető (a Nemzeti Jogszabálytár nem válaszolt); a szabályok a hivatalos eredmények újraszámolásával ellenőrzöttek |
| A 2019. október 13-i önkormányzati választás eredménye: polgármesterek, testületek, egyéni választókerületek, vármegyei listák, főpolgármester, kerületi polgármesterek, fővárosi kompenzációs mandátumok | Nemzeti Választási Iroda, a 2019-es választás adatszolgáltatása (portal-data.valasztas.hu/onk2019) | dokumentált; `data/hu/local-2019.json`; mind a 3177 település; a kompenzációs listák töredékszavazata nincs a forrásban |
| A 2014. október 12-i önkormányzati választás eredménye: ugyanezek, a kompenzációs listák töredékszavazatával | Nemzeti Választási Iroda: a „Választási eredmények 1990–2024” adatcsomag, kiegészítve a 2014-es jegyzőkönyvi oldalakkal (static.valasztas.hu/dyn/onk14) | dokumentált; `data/hu/local-2014.json`; 3176 település (Tanakajd nem szerepel önállóan); hét kis településen a testületi létszám eggyel eltér a jegyzőkönyvtől, a fájl megjegyzése felsorolja |
| Időközi polgármester-választások eredménye | Nemzeti Választási Iroda, időközi önkormányzati választások (vtr.valasztas.hu/ionk) | dokumentált, de **csak 2025. december 7-től**; `data/hu/local-changes.json`. A 2014 és 2025 közötti időközi választásokról nem találtunk géppel olvasható hivatalos adatot |
| Polgármester-váltások 2014-től (hivatalba lépés, a megbízatás vége, halálozás napja) | Wikidata: a települések vezetői (P6, kezdő- és záródátummal) és a halálozási dátum (P570); CC0 | dokumentált, **nem teljes**: főként a nagyobb városokról; a dátumok egy része csak évre pontos; a jelölő szervezet nincs benne. `data/hu/local-changes.json` |

**Mit jelent a változások fájlja a játékban.** A játék a kezdőnap előtti legutóbbi általános választás győztesét csak akkor tekinti a kezdőnapon hivatalban lévőnek, ha nincs ismert változás. Ismert változásnál az utód szerepel (időközi választás hivatalos eredménye vagy a Wikidata szerinti hivatalba lépés), vagy ha az utód nem ismert, illetve a változás napja a kezdőnaphoz képest bizonytalan, a település polgármester nélkül indul. A fájl „megerősítés” listája azokat a településeket tartalmazza, ahol a Wikidata szerint a választás győztese a ciklusban végig hivatalban volt (2014: 276, 2019: 279, 2024: 286 település és mindhárom ciklusban a főváros); a Meridián műsora csak az így vagy időközi eredménnyel igazolt valós polgármestert nevezi meg. A kezdőnap utáni valós esemény nem kerül a játékba, és a településlapon sem jelenik meg.

A jelölő szervezetek országos csoportba sorolása a szervezetek hivatalos nevéből történik: egy országos párt önálló jelöltje a párt csoportjába, legalább két ellenzéki párt közös jelöltje az „ellenzéki összefogás”, minden más szervezet jelöltje a „helyi szervezet” csoportba kerül. A település országgyűlési választókerülete a település középpontjából számított besorolás (32 településnél a legközelebbi kerület).

## Önkormányzati kormányzás és helyi pálya: mi valós szabály, mi modell

**Valós szabályok, amelyeket a játék betart (jogszabályból):**

- A helyi iparűzési adó kulcsa legfeljebb 2 százalék (1990. évi C. törvény a helyi adókról, 40. § (1) bekezdés).
- Az önkormányzat költségvetési rendeletében működési hiány nem tervezhető (2011. évi CLXXXIX. törvény Magyarország helyi önkormányzatairól, 111. § (4) bekezdés).
- Az adósságot keletkeztető ügylethez a Kormány előzetes hozzájárulása kell (2011. évi CXCIV. törvény Magyarország gazdasági stabilitásáról, 10. §; 353/2011. (XII. 30.) Korm. rendelet).
- A helyi feladatok köre (településfejlesztés, településüzemeltetés, helyi közösségi közlekedés, kulturális szolgáltatás és a többi): a 2011. évi CLXXXIX. törvény 13. § (1) bekezdése alapján.
- A jelöltséghez szükséges ajánlások száma (2010. évi L. törvény): egyéni választókerületi jelöltnek a kerület választópolgárainak 1%-a; polgármesterjelöltnek tízezer lakosig a választópolgárok 3%-a, százezer lakosig 300, fölötte 500; főpolgármester-jelöltnek 5000 fővárosi választópolgár.

**Modell (nem mért adat, a játékban így jelölve):**

- A települések költségvetése: az országos GDP rögzített hányadából (5,5%: modellparaméter, nem statisztikai adat), a lakosságszámból, a településtípusból és a vármegye gazdasági mutatójából számolt érték. Nem a település valós költségvetése.
- A bevételek megoszlása, a feladatok szükséglete, az állapotmutatók változási sebessége, a beruházások ára és hatása, az elégedettség képlete, a kormánnyal való viszony hatása a pályázatokra és a hitelengedélyre.
- A játékos által összegyűjthető ajánlások száma, a személyes ismertség hatása a szavazatokra, a tisztújítás esélye.
- A helyi ügyek (csőtörés, betelepülő cég, viharkár és a többi) kitalált események.

## Valós személyek

A `data/people/hu.json` és a `data/people/world.json` csak dokumentált tényt tartalmaz: név, születési dátum, tisztség, annak kezdete és vége, forrás.

| Adat | Forrás | Megjegyzés |
|---|---|---|
| Országgyűlési képviselők, 2014–2026 négy ciklusa | Wikidata (CC0), „országgyűlési képviselő” tisztség ciklus, frakció és körzet szerint | 529 személy |
| Egyéni győztesek, 2022 és 2026 | NVI, vtr.valasztas.hu | ellenőrzés: 2022-ben 106-ból 104, 2026-ban 102 egyezett elsőre; 4 körzetszámot és 1 nevet a hivatalos adat javított, 1 mandátumot pótolt |
| Kormányfő, miniszterek, államfő, házelnök, jegybankelnök, legfőbb ügyész, az Alkotmánybíróság és a Kúria elnöke | Wikidata | az Alkotmánybíróság 2016–2024 közötti elnöke sajtóforrásból |
| Pártelnökök | Wikidata; ahol hiányos vagy csak évre pontos, sajtóforrás | a kézi sorok forrása a játék adatoldalán egyenként látszik |
| A világ állam- és kormányfői 2017-től | Wikidata, „államfő” és „kormányfő” állítások | 227 ország, 847 személy |

**A világ vezetőinek adata: mit ellenőriztem, mi bizonytalan (2026. december 28.)**

- *Javított hiba:* a Wikidata a személynevek egy részét a többnyelvű („mul”) címkében tárolja. A korábbi builder csak a magyar és az angol címkét olvasta, ezért nyolc vezető kimaradt (Giorgia Meloni, Claudia Sheinbaum, Andrés Manuel López Obrador, Enrique Peña Nieto, Rishi Sunak, Liz Truss, Miguel Díaz-Canel, Aleksandar Čupić). Most a többnyelvű címke a tartalék; teszt őrzi, hogy név helyett ne maradjon azonosító.
- *Sajtóforrásból ellenőrzött friss változások* (a Wikidata adata mindegyiknél helyesnek bizonyult): az Egyesült Királyság kormányfője 2026. július 20-tól Andy Burnham; Románia kormányfője 2026. október 20-tól Luca Niculescu; Dél-Korea miniszterelnöke 2026. július 1-jétől Han Seong-sook; Ukrajna kormányfője 2026. július 16-tól Szerhij Koreckij; Olaszország kormányfője változatlanul Giorgia Meloni. A linkek az összefoglaló jelentésben szerepelnek.
- *Ügyvivők:* a Wikidata nem jelöli, ha valaki csak ideiglenesen, hivatalból jár el. A sajtóforrásból ellenőrzött esetek kézi jelölést kapnak a builderben (forrással): Szerbiában 2026. szeptember 27-től a Nemzetgyűlés elnöke gyakorolja az államfői jogkört (november 19-től Aleksandar Čupić; az elnökválasztást december 27-re írták ki, az eredménye nincs betöltve). A játék az ilyen vezetőt „ügyvivő” megjegyzéssel mutatja.
- *Lezáratlan elődök:* a Wikidata sok helyen nem zárja le a korábbi tisztségviselő bejegyzését. Ha egy napra több bejegyzés áll, a játék a záródátummal rendelkezőt részesíti előnyben, azonos esetben a később kezdődőt, és az adatot bizonytalannak jelöli („a forrásban több, egymást átfedő bejegyzés áll”). A 2027-es kezdőnapon a 408 tisztségből 19 ilyen.
- *Amit nem ellenőriztem:* az első hullám húsz országán kívüli vezetőket egyenként nem vetettem össze második forrással. Ismert példa a hibára: Thaiföldnél a Wikidata utolsó bejegyzése egy 2025-ös ügyvivő kormányfő, a későbbi kormányfő hiányzik; a játék ezt bizonytalan adatként mutatja, de nem javítja.
- *Hiányzó adat az első hullámban:* az Egyesült Államoknál 2018-ra és 2022-re az „államfő” állítás kezdődátuma hiányzik (a kormányfői állításból ugyanaz a személy megvan); Dél-Koreánál 2018-ra és 2022-re nincs miniszterelnök, az országot az államfő képviseli.
- *Külföldi pártelnökök:* a Wikidata „elnök” (P488) állításait három országon kipróbáltam; a tizenöt azonosított pártból kettőnél elavult, lezáratlan bejegyzés állt (az osztrák ÖVP-nél a 2025-ben távozott, a német SPD-nél a 2021-ben távozott elnök). Ezért a külföldi pártelnökök nem kerültek be: második forrás szerinti, pártonkénti ellenőrzés nélkül téves valós adat jelenne meg. A külföldi pártok vezetői továbbra is kitalált szereplők.
- *Spanyolország:* a 2026. november 29-i választásról csak ideiglenes összesítést találtam (a sajtó szerint 99,99%-os feldolgozottságnál Néppárt 132, PSOE 116, Vox 52 mandátum), a kisebb pártok közül hét mandátum megoszlása a forrásaimban nem szerepelt, hivatalos végeredményt nem értem el. A játék ezért továbbra is a 2023-as összetétellel számol, és ezt jelzi.

Amit a builder kiszűr: a kezdeténél korábban végződő időszakot (1 sor), a szervezet nélküli, semmitmondó megnevezéseket („alelnök”, „szóvivő”), a nem személyre mutató bejegyzéseket.

Becslés és feltevés ezen a területen:

- A játék a 2026-os körzetbeosztást használja minden kezdőnapon. Akinek a korábbi körzete más pártnál van a játékban, az a pártja egy másik (lehetőleg azonos vármegyei) körzetébe kerül, „közelítő besorolás” jelöléssel.
- A 2014-es és 2018-as ciklusra nincs gépi hivatalos ellenőrzés; egy körzetütközést a 2022-es hivatalos adat alapján oldott fel a builder.
- A készségek és az ismertség játékparaméterek: csak a dokumentált tisztségekből, mindenkire azonos szabállyal készülnek (`src/people/model.ts`).
- Ha a születési dátum hiányzik, a szimuláció 50 éves kort feltételez a kezdőnapon; ez a felületen nem jelenik meg.

## Külföldi választási eredmények

| Ország | Választás | Forrás |
|---|---|---|
| Dél-afrikai Köztársaság | 2024-05-29 | Electoral Commission of South Africa, 2024. május 29. (kézi rögzítés, link nélkül, ellenőrizendő) |
| Kínai Köztársaság | 2024-01-13 | Central Election Commission, 2024. január 13. (kézi rögzítés, link nélkül, ellenőrizendő) |
| Németország | 2025-02-23 | [Bundeswahlleiterin: végleges eredmény](https://www.bundeswahlleiterin.de/info/presse/mitteilungen/bundestagswahl-2025/29_25_endgueltiges-ergebnis.html); a CDU-n kívüli mandátumszámok a World Factbookból (az összeg egyezik a hivatalos 630-cal), a CSU és az SSW aránya becsült |
| Ausztria | 2024-09-29 | [Bundesministerium für Inneres: végleges mandátumtükör](https://www.bmi.gv.at/412/nationalratswahlen/nationalratswahl_2024/files/endgueltiger_mandatsspiegel_bf_24102024.pdf); szavazatarány a BMI adatából (Statista) |
| Lengyelország | 2023-10-15 | [Państwowa Komisja Wyborcza (RMF24)](https://www.rmf24.pl/raporty/raport-wybory-parlamentarne-2023/news-100-proc-glosow-w-wyborach-do-sejmu-oto-wyniki,nId,7092635) |
| Szlovákia | 2023-09-30 | [Štatistický úrad SR (International IDEA, NDI)](https://idea.int/democracytracker/report/slovakia/september-2023) |
| Csehország | 2025-10-04 | [Český statistický úřad; a képviselőház parlamenti intézete](https://psp.cz/eknih/cdrom/ic/pdf/03_parlamentni_volby_12_2025.pdf) |
| Románia | 2024-12-01 | [Biroul Electoral Central, Autoritatea Electorală Permanentă (Agerpres)](https://agerpres.ro/english/2024/12/02/parliamentaryelection2024-aep---final-results-for-chamber-of-deputies-psd---21-96-aur---18-01-pnl-----1397191); a 19 nemzetiségi képviselő nélkül; az RMDSZ aránya a források között 6,33 és 6,38 százalék között szór |
| Dél-Korea | 2024-04-10 | [National Election Commission (CSIS)](https://www.csis.org/analysis/south-koreas-2024-general-election-results-and-implications); szavazatarány nélkül, a két nagy párt a listás szövetségesével együtt |
| Ukrajna | 2019-07-21 | [Központi Választási Bizottság (RFE/RL)](https://www.rferl.org/amp/final-ukraine-election-results-confirm-zelenskiy-landslide/30076731.html); 424 betöltött mandátum; a kisebb pártok mandátumszáma a World Factbookból, arányuk becsült; a hadiállapot miatt azóta nem volt választás |
| Egyesült Királyság | 2024-07-04 | [UK Parliament, Election Results](https://www.electionguide.org/elections/id/4446) |
| Amerikai Egyesült Államok | 2026-11-03 | [Roll Call, NBC News: a képviselőház végleges összetétele](https://rollcall.com/2026/12/12/louisiana-republicans-runoff-elections-miguez-firment) |
| Kanada | 2025-04-28 | [Elections Canada](https://en.wikipedia.org/wiki/Results_breakdown_of_the_2025_Canadian_federal_election) |
| Ausztrália | 2025-05-03 | [Australian Electoral Commission](https://results.aec.gov.au/31496/Website/HouseStateFirstPrefsByParty-31496-NAT.htm) |
| India | 2024-06-01 | [Election Commission of India](https://www.bankbazaar.com/voter-id/election-results.html) |
| Franciaország | 2024-07-07 | [Ministère de l’Intérieur; az első forduló szavazatarányai](https://lcp.fr/actualites/legislatives-2024-les-resultats-definitifs-du-1er-tour-le-rn-et-ses-allies-en-tete) |
| Olaszország | 2022-09-25 | [Ministero dell’Interno (Pagella Politica); a kisebb pártok aránya becslés](https://cdn.pagellapolitica.it/wp-content/uploads/2022/10/Guida-post-voto_def2.pdf) |
| Mexikó | 2024-06-02 | [Instituto Nacional Electoral (La Jornada)](https://comunicacion.diputados.gob.mx/sintesis/LINKSIN2/11624_P_889_0_PRESENTAINERESULTADOS_RESULTADOSDISTRITALES_3DIP.pdf) |
| Szlovénia | 2026-03-22 | [Državna volilna komisija](https://www.electionguide.org/elections/id/5063) |
| Svédország | 2026-09-13 | [Sveriges riksdag](https://www.riksdagen.se/en/news/articles/2026/sep/19/the-new-riksdag-after-the-elections_cmsad780a37-f1ae-4d47-a4a7-b6ea2a69a21een/) |
| Dánia | 2026-03-24 | [Danmarks Statistik](https://www.robert-schuman.eu/en/observatoire/6772) |
| Bulgária | 2026-04-19 | [Central Election Commission (BTA)](https://www.bta.bg/en/news/bulgaria/1112617-central-election-commission-announces-seat-distribution-in-52nd-national-assembl) |
| Szerbia | 2026-11-01 | [Republic Electoral Commission](https://en.wikipedia.org/wiki/2026_Serbian_parliamentary_election) |
| Lettország | 2026-10-03 | [Ośrodek Studiów Wschodnich a hivatalos eredményről](https://www.osw.waw.pl/en/publikacje/analyses/2026-10-06/latvian-parliamentary-election-historic-victory-united-list) |
| Ciprus | 2026-05-24 | [International IDEA, Democracy Tracker](https://www.idea.int/democracytracker/report/cyprus/may-2026) |
| Oroszország | 2026-09-20 | [Central Election Commission (Meduza, AP)](https://meduza.io/en/news/2026/09/25/united-russia-won-349-of-450-seats-in-russia-s-new-state-duma-parliament-will-include-46-war-participants) |
| Japán | 2026-02-08 | [nippon.com, Kyodo](https://www.nippon.com/en/japan-data/h02703/) |
| Izrael | 2026-10-27 | [Central Elections Committee (The Times of Israel)](https://www.timesofisrael.com/central-elections-committee-publishes-final-election-results-knesset-to-be-sworn-in-nov-10/) |
| Új-Zéland | 2026-11-07 | [Electoral Commission (1News)](https://www.1news.co.nz/2026/11/27/the-special-votes-are-in-whats-changed-since-election-night/) |
| Brazília | 2026-10-04 | [Agência Senado](https://www12.senado.leg.br/noticias/materias/2026/10/05/camara-pl-obtem-a-maior-bancada-federacao-pt-pcdob-pv-e-a-segunda-forca) |
| Thaiföld | 2026-02-08 | [AFP, Thairath; a győztes száma nem hivatalos összesítés](https://www.thestar.com.my/aseanplus/aseanplus-news/2026/03/06/election-results-certified) |
| Argentína | 2025-10-26 | [Buenos Aires Times, frakciólétszámok](https://www.batimes.com.ar/news/argentina/milei-in-pole-position-as-la-libertad-avanza-claims-first-minority-in-congress.phtml) |

A többi ország parlamenti összetétele a CIA World Factbook utolsó kiadásából való (2026. február), ezért elavult lehet.

**Elavult lehet.** Ahol a betöltött parlamenti adat saját menetrendje szerint (a forrás kitűzött napja, ennek híján a legutóbbi dokumentált választás napja és a megbízatás hossza) a kezdőnap előtt újabb választás volt esedékes, és a sor nem annak az eredménye, ott a választási archívum kezdő sora nem „a kezdőnapon érvényes, dokumentált összetétel”, hanem „elavult lehet”, és becsültnek számít; ugyanez áll az országmodul állapotleírásában. A jelölés nem állítja, hogy a választást megtartották, és nem tartalmaz eredményt: csak azt mondja ki, amit a betöltött adat maga mutat. A 2027. januári kezdőnapon 30 ország ilyen (`world/build.ts: overdueVote`, `world/archive.ts: overdueAt`); ezek tényleges eredményének betöltése forrásból külön adatfeladat.

**Levezetett kormányoldal.** Kézzel rögzített kormányösszetétel 51 országhoz van (`world/known.ts: GOVERNING`, állapot: 2026 vége), Magyarországé a keltezett kezdőpontból jön. A többi 145 országban a modell a legnagyobb pártokból ad össze többséget: ez a rezsim- és a választói modell bemenete, de nem dokumentált kormány, és elnöki rendszerben el is térhet az elnök pártjától. Ezért a választási archívum kezdő sora ezeknél „kormányoldal a mandátumokból levezetve (nem dokumentált kormányösszetétel)” feliratot visel, a vezető neve külön áll, és az „Ideológia és rendszer” képernyő pártlistája alatt megjegyzés jelzi, hogy a „kormányon” jelölés becslés. A jelölés az első szimulált választásig vagy kormányváltásig áll (`world/build.ts: govDerived`, `world/archive.ts: govEstimated`). A tényleges kormányösszetételek betöltése forrásból az elavult parlamenti adatokkal együtt külön adatfeladat.

**Magyarország, ha nem ez a játszott ország.** A világ más országából nézve Magyarország sora (pártok, mandátumok, támogatottság, kormánypárt, választási napok, a kormány hivatalba lépése) ugyanabból a keltezett magyar kezdőpontból épül, mint a játszott Magyarországé: abból, amelyik a játék kezdőnapján hivatalban lévő kormányt írja le (`hu-history.ts: datedChambers`, `world/build.ts`). A 2027. januári kezdőnapon ez a 2026. áprilisi választás hivatalos eredménye. A gazdasági adatok, a választási rendszer egyszerűsített leírása és a mandátumszorzók továbbra is az általános úton készülnek; az első kezdőpont előtti kezdőnapnál a Factbook adata marad.

**Elavult, jelölve:** Spanyolországban 2026. november 29-én előrehozott választást tartottak. A fellelt források (Wikipedia, LSE European Politics) a mandátumszámokban eltérnek, a külföldi szavazatok összesítése még folyt, ezért a végleges eredmény nincs betöltve: a játék a 2023-as összetétellel számol, és ezt az ország moduljánál „Elavult” jelzéssel kimondja (`NEWER`, `src/world/known.ts`).

**Az országmodulok állapota a játékban.** A Saját ország menü Modul füle és a Világ menü Modulok füle területenként megmutatja, mi kész, mi részleges és mi hiányzik (`src/institutions/status.ts`). A besorolás nem kézi címke: abból következik, hogy az országra van-e kézzel rögzített választási alapszabály, forrásolt legutóbbi eredmény, a kezdőnapra dokumentált állam- és kormányfő, kormánypárt-lista.

**Becslés vagy bizonytalan:**

- ahol nincs szavazatarány, a program a mandátumokból becsli;
- az Egyesült Államok 2026-os országos szavazataránya és az olasz kisebb pártok aránya becslés;
- a thaiföldi győztes mandátumszáma nem hivatalos összesítés; a bolgár Vazrazsdane 12 vagy 13 helye a forrásokban eltér;
- Kína, Kuba, Észak-Korea és Eritrea frakciómegoszlása becslés;
- a játszott ország kezdőnapi kamatkiadása becslés; ahol elérné vagy meghaladná a dokumentált összes kiadást (Szudán, Szíria, Venezuela, Zimbabwe), ott az infláció nélküli finanszírozási költséggel számol (modellfeltevés);
- a kormánypártok listája (`GOVERNING`) és az elnöki ciklusok dátumai (`GOV_SINCE`, `HEAD_UNTIL`) nagyrészt általános ismeretből származnak. Külön ellenőrizve: Szlovénia, Svédország, Dánia, Bulgária, Szerbia, Románia, Új-Zéland, Izrael, Lettország, Brazília.

## Világadatok és térkép

| Adat | Forrás |
|---|---|
| Országok intézményei és alapadatai | [CIA World Factbook, factbook.json](https://github.com/factbook/factbook.json) (közkincs) |
| Népesség, GDP, növekedés, infláció, munkanélküliség, termékenység, élettartam (1387 érték) | [Világbank, nyílt adatok](https://data.worldbank.org/), 2026. december 16-i kiadás (CC BY 4.0) |
| Országhatárok, tartományok, városok, vizek | [Natural Earth](https://github.com/nvkelso/natural-earth-vector) (közkincs) |
| Domborzat (magasságkép) | a [three-globe](https://www.npmjs.com/package/three-globe) npm-csomag (MIT licenc) `earth-topology.png` mintaképe, 1440×720 képpontra kicsinyítve; az eredeti mérési forrást a csomag nem nevezi meg |
| Tartományok lakossága | kerekített népszámlálási adatok; ahol nincs, városokból és területből becsült |

**A területi különbségek mércéje.** A játszott ország választói modelljében a körzetek közti különbség nagyságát a 2014., 2018. és 2022. évi országgyűlési választás hivatalos körzeti listás eredményeiből számolt szórás adja (`data/hu/ogy-2014.json`, `ogy-2018.json`, `ogy-2022.json`: a Nemzeti Választási Iroda „Választási eredmények 1990–2024” adatcsomagja, illetve a 2022-es eredményközlő rendszer; mindhárom fájl körzetenként tartalmazza a listás szavazatokat). A számítást a `tools/district-spread.py` ismétli meg; az eredmény és a belőle illesztett méretfüggés a [VALASZTOI_MODELL.md](VALASZTOI_MODELL.md) „Területi különbségek” fejezetében áll. A többi játszható ország körzeti alapszintjei nem hivatalos körzeti adatok, hanem a modell területi szórásából származnak.

**Elavult inflációs adat.** A legtöbb ország legutóbbi inflációs megfigyelése 2025-ös (167 ország), de 25 országé 2022-es, néhányé még régebbi (például Kuba, Szíria, Zimbabwe, Szudán és Jemen: 2022; Kongói DK: 2017). Ahol a megfigyelés legalább két évvel régebbi az adatállomány legfrissebb événél, a régi, kiugró érték nem tekinthető a kezdőnap állapotának: a modell a hiányzó évekre lecsengéssel számol (a 8% feletti rész kétévente feleződik; `src/world/build.ts: buildEconomy`). Ez **becslés, nem adat**: a dokumentált érték az adatfájlban változatlan, a játék induló inflációja ezekben az országokban a becsült érték. Argentína legutóbbi megfigyelése 2024-es (219,9%, egy évvel régebbi a többinél): ez nem esik a szabály alá, a játék a felső korláttal (120%) indul; a későbbi csökkenés a modellben a stabilizációs programtól függ (lásd `POLITIKAI_RENDSZER.md`).

A Balaton körvonala kézi közelítés.

**Vitatott területek.** A játék egyszerűsített, technikai besorolást használ: a Krím Ukrajnához, Szomáliföld Szomáliához, Észak-Ciprus Ciprushoz tartozik. Ez nem állásfoglalás.

**A 2024-es önkormányzati részvétel.** A műsorban és az Önkormányzatok menüben szereplő 58,1 százalék számított érték: a polgármester-választások jegyzőkönyvei szerinti megjelentek száma osztva a választópolgárok számával, azon a 3159 településen és kerületben, ahol volt polgármester-választás (NVI, jogerős eredmény). Nem az NVI által közölt országos részvételi adat átvétele.

**Nemzetközi tagságok időben.** A World Factbook egyetlen pillanatfelvétel, ezért az EU, a NATO és az euróövezet tagságát a játék a kezdőnaphoz igazítja (`src/world/membership.ts`): az Egyesült Királyság 2020. január 31-ig EU-tag (kilépési megállapodás, HL L 29, 2020. 01. 31.); NATO: Montenegró 2017. 06. 05., Észak-Macedónia 2020. 03. 27., Finnország 2023. 04. 04., Svédország 2024. 03. 07.; euróövezet: Litvánia 2015, Horvátország 2023, Bulgária 2026; Svédország nem tagja az euróövezetnek. A többi szervezet tagsága a forrás állapotát mutatja, időbeli változás nélkül.

## A beépített adatok újraépítése

Hálózati proxy mögött `NODE_USE_ENV_PROXY=1` kell a parancsok elé.

| Parancs | Mit tölt le |
|---|---|
| `node tools/data/hu-official.mjs` | NVI: körzethatárok, eredmények. Hibával leáll, ha nem 96 + 10 győztes jön ki |
| `node tools/data/ksh.mjs` | KSH: vármegyei táblák |
| `node tools/data/worldbank.mjs` | Világbank: országmutatók; csak azonos vagy újabb évű értéket vesz át |
| `node tools/data/people.mjs` | Wikidata: magyar képviselők, tisztségviselők, pártelnökök, a világ állam- és kormányfői; NVI: a 2022-es és 2026-os egyéni győztesek ellenőrzéshez |
| `python3 tools/data/onk.py` | NVI: a 2024-es önkormányzati eredmények és a településhatárok; KSH: helységnévtár. Hibával leáll, ha a listás mandátumok összege nem egyezik a közgyűlések létszámával |
| `python3 tools/data/onk_archive.py 2014 2019` | NVI: a 2014-es és a 2019-es önkormányzati eredmények a 2024-es településlistához illesztve. A letöltött fájlokat a `GPS_CACHE` mappában tartja |
| `python3 tools/data/onk_changes.py` | NVI: az időközi polgármester-választások eredménye; Wikidata: polgármester-váltások és megerősítések. A Wikidata lekérdezője erősen korlátozhatja a kérések számát; ilyenkor a gyorsítótárban lévő válaszból dolgozik |

Az államadósságot nem veszi át a Világbanktól, mert az csak a központi kormányzat adósságát közli.

## Frissítés

- **Játékon belül:** Beállítás → Adatok → *Lekérés a Világbanktól*. A heti ellenőrzés csak értesít, magától semmit nem telepít.
- **Parancssorból:** `node tools/update-data.mjs csomag.json`, majd a fájl tartalmának beillesztése ugyanitt.
- **Kézi csomag:** választási eredmény, kormány, választási szabály, parlamenti létszám és szervezeti tagság is frissíthető.

Automatikus lekérés csak a gazdasági és népesedési mutatókra van. Törvényt, választási eredményt és tagságot egyelőre kézzel kell csomagba írni; a magyar adatok a `hungary.ts` modulban frissíthetők.

Telepítés előtt minden eltérés látható. A program elutasítja a forrás vagy dátum nélküli, a tartományon kívüli és az összegükben hibás adatokat, és régebbi választással nem ír felül frissebbet. A csomag pontosan visszavonható, a már elindított játszmákat nem módosítja.

```json
{
  "format": 1, "id": "pl-minta", "version": "1", "title": "Minta: kitalált számok", "created": "2027-10-20",
  "source": { "title": "A forrás neve", "url": "https://example.org" },
  "patches": [{ "path": "country/POL/infl", "v": 2.9, "year": 2026 }],
  "facts": [{
    "country": "POL", "date": "2027-10-10",
    "election": [["Civic Coalition", "KO", 200, 36.5], ["Law and Justice", "PiS", 170, 31], ["Confederation", "Konf", 90, 17.2]],
    "government": { "parties": ["KO", "Konf"], "since": "2027-12-01" },
    "rules": { "kind": "pr_regional", "threshold": 0.05, "formula": "dhondt" },
    "house": { "seats": 460, "term": 4 }
  }]
}
```

## Korábbi kiindulópontok

A 2018-as és a 2022-es játszma Magyarországot az akkori adatokból indítja, a külföldet viszont a mai pártösszetétellel és mutatókkal. A külföldi választások naptára a kiindulóponthoz igazodik.

## Politikusportrék

**Állapot:** 1014 arckép van betöltve (245 magyar politikus és közjogi tisztségviselő, 769 külföldi állam- és kormányfő), letöltve 2026. december 28-án. Az adatbázisban 1064 személynek van a Wikidatán rögzített arcképe; 50 kép kimaradt (lásd lent). Akinek nincs képe, azt monogram jelöli.

- **Forrás:** Wikimedia Commons. Csak az a kép kerül be, amelyet a személy Wikidata-eleme arcképként rögzít (P18); más forrásból, keresésből vagy generálásból nem származik kép.
- **Személyazonosság:** kétlépcsős, gépi ellenőrzés. (1) A kép a személy Wikidata-elemének arcképe. (2) A letöltő lekérdezi a kép Commons-beli szerkezeti adatát („ábrázolja”, P180): ha az egy másik embert nevez meg, a kép kimarad (3 eset); ha ugyanazt a személyt nevezi meg, a jegyzék „azonosítás megerősítve” jelölést kap (559 kép). A többi 455 képnél a második lépés nem adott adatot, ott csak az első lépés áll. Kézi ellenőrzés nem történt.
- **Licenc:** a letöltő (`tools/data/portraits.mjs`) a Commons saját licencadatát olvassa ki, és csak szabad licencű képet fogad el (Creative Commons Nevezd meg és Nevezd meg – Így add tovább, CC0, közkincs, a brit, az indiai, a koreai és a francia nyílt kormányzati licenc és hasonlók). Kimarad az Európai Parlament licence alatt álló 20 kép (köztük Magyar Péteré, Dobrev Kláráé és Gyurcsány Ferencé), mert az a licenc csak a teljes kép átvételét engedi, a kivágást nem. A szerző, a licenc és a forrásoldal képenként bekerül a jegyzékbe (`data/people/portraits.json`).
- **Feldolgozás:** az arckereső lépés (`tools/data/portraits_faces.py`, OpenCV) megkeresi az arcok helyét; senkit nem azonosít. Az atlaszkészítő (`tools/data/portraits-atlas.mjs`) a legnagyobb arc köré négyzetet vág, és átméretezi (magyar szereplők: 96, külföldiek: 64 képpont). Ha a képen több hasonló méretű arc látható, vagy fekvő képen nem található arc, a kép kimarad (23 eset), mert nem dönthető el gépileg, ki a személy. Túl kicsi kép: 4. A képeken a kivágáson és az átméretezésen kívül más változtatás nincs: nincs retusálás, színezés, arccsere vagy generált tartalom.
- **Megjelenítés:** a szereplők listáiban, az adatlapon és az országlapon; az adatlapon a kép alatt áll a szerző és a licenc a forrásoldalra mutató hivatkozással, a teljes jegyzék a Beállítás Adatok fülén. A televíziós adásban és a 3D-s jelenetekben nem szerepel fénykép; ott a szereplők stilizált játékfigurák.
- **Kapcsolattartási cím:** a Wikimedia a gépi kliensektől kapcsolattartási címet kér. A kérések kliensneve ezért tartalmazza a projekt nyilvános GitHub-címét (a felhasználó jóváhagyásával). A letöltő betartja a kiszolgáló által kért várakozási időt.
- **Futtatás:** `node tools/data/portraits.mjs && python3 -I tools/data/portraits_faces.py <gyorsítótár> && node tools/data/portraits-atlas.mjs`. Az arckereséshez az OpenCV 4-es kiadása kell; ha a lépés kimarad, a kivágás a kép alakja szerint történik.
- **Ismert hiány:** a polgármesterekről, a helyi képviselőkről és a pártokról (logók) nincs kép; a kivágás minőségét csak a teljes képtábla átnézése ellenőrizte, képenkénti kézi ellenőrzés nem volt.

## 2.0, második szakasz: források és modellfeltevések

A szakasz négy részterületének forrásjegyzéke külön dokumentumban van; mindegyik tételesen megjelöli, mit sikerült forrásból igazolni, és mi modellérték:

- [ELEMZO_UZEMMOD.md](ELEMZO_UZEMMOD.md): az elemző üzemmód adatai (Nemzeti Választási Iroda: a 2014., 2018., 2022. és 2026. évi országgyűlési választás hivatalos eredményei).
- [HELYI_ES_ORSZAGOS_PALYA.md](HELYI_ES_ORSZAGOS_PALYA.md): a helyi és az országos pálya szabályai (összeférhetetlenség, időközi választás, jelöltség).
- [ORSZAGMODULOK.md](ORSZAGMODULOK.md): a tizennégy ország alkotmányos és választási szabályai, országonként a forrás bizonyítási szintjével.
- [TORTENELMI_KEZDOPONTOK.md](TORTENELMI_KEZDOPONTOK.md): az 1990 és 2014 közötti választások hivatalos eredményei, a korabeli kormányok és képviselők, az 1989. évi XXXIV. törvény.

### Időközi országgyűlési választás

- A megüresedő egyéni mandátum betöltésének rendje (időközi választás a körzetben; a listás hely a jelölő szervezetnél marad) a választási eljárásról és az országgyűlési képviselők választásáról szóló törvényen alapul. A törvény szövegét a jogszabálytárból nem tudtam megnyitni; a szabályt a Nemzeti Választási Iroda tájékoztató oldalai (`https://www.valasztas.hu/idokozi-orszaggyulesi-kepviselo-valasztas1`) és sajtóbeszámolók alapján rögzítettem: Telex, 2026. május 5. és 2023. május 18.; Economx, 2025. május 27.; Pénzcentrum, 2026. május 6.
- **Modellfeltevés:** a kitűzés időzítése (a megüresedés utáni 95. napot követő vasárnap), a 2024 előtti és a külföldi szabályok, az időközi választás részvétele és a kormánypárt időközi hátránya.

### A kormányt vezető párt megszakítás nélküli kormányzásának kezdete

A kormányzás kopása attól a naptól számol, amióta ugyanaz a párt vezeti a kormányt. Két dátum kézzel rögzített, a politikus-adatbázis (Wikidata) miniszterelnöki hivatali idői szerint: a Medgyessy-kormány 2002. május 27-én (a 2006-os kezdőponthoz), a második Orbán-kormány 2010. május 29-én lépett hivatalba (a 2014-es, 2018-as, 2022-es és 2026. januári kezdőponthoz). A többi magyar kezdőponton a hivatalban lévő kormány beiktatása a kezdet.

A többi országban a kezdet alapértelmezés szerint a legutóbbi választás (elnöki rendszerben a hivatalba lépés) napja. Tizennégy országban ennél régebb óta vezeti ugyanaz a párt a kormányt; ezeket a `src/world/known.ts` `LEAD_PARTY_SINCE` táblázata rögzíti, és csak akkor érvényesek, ha a kezdőnapon is az a párt a vezető kormánypárt. A dátum a jelenlegi vagy az azonos párthoz tartozó korábbi kormányfő beiktatásának napja (`data/people/world.json`, Wikidata P6); a kormányfők pártja a választási eredmények forrásaiból ismert, a személyi adatbázis ezt nem tartalmazza.

| Ország | Vezető kormánypárt | Megszakítás nélkül azóta | Alap |
|---|---|---|---|
| Japán | LDP | 2012. december 26. | a második Abe-kormány megalakulása; azóta minden kormányfő az LDP elnöke |
| Kanada | Liberálisok | 2015. november 4. | Justin Trudeau, majd Mark Carney kormánya |
| Ausztrália | Munkáspárt | 2022. május 23. | Anthony Albanese beiktatása |
| Spanyolország | PSOE | 2018. június 2. | Pedro Sánchez beiktatása |
| India | BJP | 2014. május 26. | Narendra Modi beiktatása |
| Dél-Afrika | ANC | 1994. május 10. | az első demokratikus választás utáni elnöki beiktatás; azóta minden elnök az ANC jelöltje (a dátum nem a személyi adatbázisból való) |
| Dánia | Szociáldemokraták | 2019. június 27. | Mette Frederiksen beiktatása |
| Norvégia | Munkáspárt | 2021. október 14. | Jonas Gahr Støre beiktatása |
| Svédország | Moderátok | 2022. október 18. | Ulf Kristersson beiktatása |
| Új-Zéland | Nemzeti Párt | 2023. november 27. | Christopher Luxon beiktatása |
| Horvátország | HDZ | 2016. október 19. | Andrej Plenković beiktatása |
| Észtország | Reformpárt | 2021. január 26. | Kaja Kallas, majd Kristen Michal kormánya |
| Törökország | AKP | 2002. november 18. | az első AKP-kormány megalakulása (a dátum nem a személyi adatbázisból való) |
| Mexikó | MORENA | 2018. december 1. | a párt első elnökének beiktatása; az utódja ugyanennek a pártnak a jelöltje (a dátum nem a személyi adatbázisból való) |

Ahol a kormányváltás óta nem volt újabb választás, vagy a pártok folytonossága nem egyértelmű (ügyvezető kormány, pártszakadás), a táblázat nem tartalmaz sort, és az alapértelmezés érvényes.

### Modellfeltevések a politikai eseménymotorban

Ezek nem adatok, hanem a szimuláció szabályai; a hosszú próbajátékok alapján állítottam be őket, mérésük a TESZTEREDMENYEK.md fájlban van.

- A körzetek közti különbség 26 éves időállandóval átalakul, a szórása megmarad; az új eltérések részben régiónként közösek.
- Nyolc évnyi megszakítás nélküli kormányzás után a vezető kormánypárt területi beágyazottsága kopik, amíg a támogatottsága 38 százalék felett van.
- Tartós fölény alatt a többségi elemű rendszerben az ellenzéki pártok összefognak; dokumentált pártok akkor, ha rokonok, vagy a szavazótáboruk közel áll egymáshoz és a viszonyuk nem ellenséges.
- A kormányfő megválasztásán és a bizalmatlansági indítványról szóló szavazáson minden képviselő jelen van. A kormányfőválasztás nyílt szavazás, kivéve a német kancellárválasztást, amely titkos (a Bundestag ügyrendje szerint; a szöveget nem nyitottam meg, a szabály közismert).
- Megismételt választás után a pártok eltűrik a legnagyobb párt kisebbségi kormányát.

## Nemzetközi kapcsolatok: kiinduló tények

Részletek és a tételes megbízhatósági megjegyzések: [NEMZETKOZI_KAPCSOLATOK.md](NEMZETKOZI_KAPCSOLATOK.md), `data/intl/source/seed-verified.md`.

- **Forrásfájl:** `data/intl/source/seed-verified.json`, a 2026. december 28-i gyűjtés eredménye, tételenként forráscímmel és állapottal (megerősített, javított, meg nem erősített). A gyűjtés az elsődleges oldalakat nem tudta megnyitni: a megerősítés keresési találatok összefoglalóin alapul.
- **Játékadat:** `data/intl/seed.json`, a forrásfájlból a `python3 -I tools/intl/mkseed.py data/intl/source/seed-verified.json data/intl/seed.json` paranccsal készül.
- **Tartalma:** az uniós szavazási szabályok; a soros elnökségek beosztása 2024-től 2030-ig; a többéves pénzügyi keretek időszakai; az Oroszország elleni uniós és nemzeti szankciós rendszerek a kezdő és a lejárati napokkal; szabadkereskedelmi megállapodások (hatályos, ideiglenesen alkalmazott, aláírt, tárgyalás alatt); az uniós tagjelöltek állapota; a G7, a G20, a NATO, a BRICS és az éghajlati konferencia ismert házigazdái és időpontjai; együttműködési formátumok tagsága; a nettó energiaexportőrök listája.
- **Bizonytalan adatként jelölve (általános ismeret, a gyűjtés nem ellenőrizte):** Koszovó el nem ismerése öt tagállam részéről; a tartós szembenállások listája; a nettó energiaexportőrök egy része; néhány napra pontos dátum.
- **Szárazföldi határok:** `data/intl/borders.json`, a játék világtérképének topológiájából (`python3 -I tools/intl/mkborders.py data/geo/world.json data/intl/borders.json`); a térkép felbontásától függő közelítés.
- **Modellértékek (nem adatok):** a szankciós szintek kereskedelmi hatása, a megállapodások és a csatlakozás kereskedelembővítő hatása, a befogadás éves felső korlátja, a tagállamok álláspontját adó képlet, a válságküszöbök, a csúcsok házigazdái és időpontjai a dokumentált éveken túl.

## Intézményi mutatók és pártprofilok

Részletek: [POLITIKAI_RENDSZER.md](POLITIKAI_RENDSZER.md).

- **Intézményi mutatók:** `data/world/vdem.json`. Forrás: Coppedge, Michael et al. (2026): *V-Dem Country-Year Dataset v16.* Varieties of Democracy (V-Dem) Project. 176 ország 1990 és 2025 közötti idősora, tizenhárom változó (a tíz játékbeli mutató forrásai, a Regimes of the World besorolás, a választási és a liberális demokrácia indexe), 0–100 közötti egész számokra kerekítve. A játék 197 szuverén országából 175-höz van adat; a maradék 22 (többnyire törpe- és kis szigetállamok) kiinduló értéke jelölt modellbecslés.
- **Pártprofilok:** `data/world/vparty.json`. Forrás: Lindberg, Staffan I. et al. (2022): *Varieties of Party Identity and Organization (V-Party) Dataset V2.* Varieties of Democracy (V-Dem) Project. Szakértői felmérés választásonként, 2019-ig. A játék pártjaihoz név és országkód szerint párosítva: 128 ország 352 pártja, valamint tizenegy magyar párt (DK, Együtt, Fidesz, FKGP, Jobbik, KDNP, LMP, MDF, MIÉP, MSZP, SZDSZ) választásonkénti értékei a történelmi kezdőpontokhoz. A program mindig a kezdőnap előtti legutóbbi felmért választás értékét használja, és a forrás évét kiírja.
- **Államfői megbízatások (hossz és megengedett szám):** `data/world/head-terms.json`. Forrás: az angol Wikipédia „List of political term limits” szócikkének államfői oszlopa (CC BY-SA 4.0), a 1390978808 azonosítójú, 2026. december 11-i változat; **másodlagos forrás**, amely az egyes alkotmányokra hivatkozik. 194 ország; országonként a megbízatások megengedett száma (0: nincs korlát vagy nincs megbízatási idő; ahol a hivatalban lévő nem követheti közvetlenül önmagát: 1), a megbízatás hossza években, ha a szócikk megadja, és a szócikk eredeti szövege ellenőrzéshez. A szócikk wikiszövegét a szerkesztő tölti le (MediaWiki API, `action=query&prop=revisions`), a feldolgozás: `node tools/data/head-terms.mjs <letöltött válasz.json>`. A játék a modul nélküli országok államfőválasztásánál használja (`src/polity/constitution.ts`: `headMax`; `src/institutions/derive.ts`: `listed`); a megbízatás hosszánál a játék saját táblája (`HEAD_TERM`) az elsődleges. Ahol a lista nem ad adatot, a játék általános szabálya érvényes (öt év, két megbízatás: modellfeltevés). A megkezdett megbízatások száma nem ebből, hanem a keltezett tisztségtáblából számított becslés.
- **Választási hatalomváltás:** `data/world/vdem-elections.json`. Forrás: ugyanaz a V-Dem Country-Year v16 csomag (CC BY-SA 4.0); 174 ország 1821 választási éve 1990 és 2025 között, a végrehajtó hatalom és a törvényhozási többség választási váltásának kódjaival (a mérce ebből azt az 1675 választást értékeli, amelynél a végrehajtó hatalom váltásának kódja és a játék besorolása is megvan). A játék nem tölti be: kizárólag a mércék számításához kell (`tools/bench/`), előállítása: `tools/data/vdem-elections.py`.
- **Licenc:** mindkét adatkészlet CC BY-SA 4.0; a belőlük készült két kivonat ugyanezen licenc alatt áll. Letöltve 2026. december 29-én a `vdeminstitute/vdemdata` csomagból.
- **Újraépítés:** `python3 -I tools/data/vdem.py <pyreadr mappa> <vdem.RData> <vparty.RData> data/world`; a két `.RData` fájlt a csomag `data` mappájából kell letölteni, a tárolóban nincsenek benne. A kimenet azonos bemenetre bájtra azonos.
- **Becslések (nem adatok):** a felmérésben nem szereplő pártok profilja (pártcsalád szerint vagy középérték körül, a felületen „becslés” jelöléssel); minden párt pragmatizmusa és kormányzati ambíciója; a hatfokozatú rezsimbesorolás küszöbei; az intézményi változás sebességei és a fordulópontok esélyei.
- **Valós személyek:** a program valós személyről nem tárol sem jellemvonást, sem egyéni ideológiai értéket.
