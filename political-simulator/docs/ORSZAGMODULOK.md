# Országmodulok: az első külföldi országok

Ez a leírás az első hullám tizennégy országáról szól: Egyesült Államok, Egyesült Királyság, Németország, Franciaország,
Olaszország, Spanyolország, Lengyelország, Ausztria, Románia, Szlovákia, Csehország, Kanada, Japán, Ausztrália.

A cél az volt, hogy ezek az országok ne a magyar politikai rendszer másolatai legyenek: mindegyik a saját alkotmányos
rendje szerint válasszon, alakítson és buktasson kormányt, és a választásaik akkor is megtörténjenek, amikor a játékos
Magyarországon játszik. A lap végén országonként olvasható, mi készült el, milyen forrásból, és mi hiányzik.

**Fontos:** egyik ország sem „részletes” modul. Az állapotlap a játékban (Saját ország / Modul, illetve Világ / egy ország
lapja) mindegyiknél részlegesnek mutatja az országspecifikus szabályokat, és felsorolja a hiányokat. A külföldi
pártvezetők, miniszterek és képviselők továbbra is kitalált szereplők; valós személy csak a kezdőnapi állam- és kormányfő,
a már korábban betöltött, forrásolt adatokból.

## 1. Felmérés játszva

Mind a tizennégy országgal lefutott egy tizenkét éves megfigyelői és egy tizenkét éves karrierjátszma, a változtatások
előtt és után is (2027. január 1. – 2039. január 1.). A futtatások futási hibát egyik esetben sem adtak (előtte és utána
is 0), a hiba tartalmi volt: a külföldi országok magyar szabályok szerint működtek.

### Amit a változtatások előtt találtam

- **Választási naptár.** A következő választás napja „az előző választás + a ciklus hónapjai × 30,44 nap” volt, bármilyen
  hétnapon. Az Egyesült Államokban nem volt félidős választás a szabály szerinti napon, Kanadában nem volt rögzített nap.
  Spanyolországban a naptár a 2023-as választásból számolt, noha 2026. november 29-én előrehozott választás volt.
- **Kitalált helyi választás.** Minden országban négyévente szeptember 20-án „helyi választás” volt, magyar mintára.
- **Államfő.** Lengyelországban, Ausztriában, Szlovákiában és Csehországban az elnököt a parlament választotta, a magyar
  kétharmados szöveggel; a megbízatások vége kitalált nap volt. A monarchiák államfője „uralkodó” néven szerepelt, a
  főkormányzó nélkül. Az Egyesült Államok elnöke „miniszterelnök” szerepben futott, elektori testület és Szenátus
  nélkül, és a játék bizalmatlansági indítványt is benyújtott ellene.
- **Kormányalakítás.** Minden országban ugyanaz a menet futott: koalíciós alku, majd beiktatási szavazás. Így volt ez ott
  is, ahol nincs beiktatási szavazás (Egyesült Királyság, Kanada, Ausztrália, Franciaország, Ausztria). A német és az
  osztrák kancellárt a játék miniszterelnöknek hívta, a második kamarák neve több helyen lefordítatlan maradt.
- **Magyar intézménynevek külföldi hírekben.** Tizenkét év alatt országonként: „forint” 8–21, „Alkotmánybíróság” 7–16
  (olyan országokban is, ahol nincs ilyen testület), „köztársasági elnök” 1–4 (monarchiákban is), „Országgyűlés” 0–1.
- **Magyar szabályú népszavazás** (választópolgári aláírásgyűjtés, magyar érvényességi szabály) minden országban.
- **Választások a világban.** A nem játszott országok a fenti közelítő napon „választottak”; az eredményről csak hír
  készült, visszakereshető archívum nem; államfőválasztás nem volt.

### Ugyanez a változtatások után

| Ország | „forint” | „Alkotmánybíróság” | „köztársasági elnök” | „Országgyűlés” | Megjegyzés |
|---|---|---|---|---|---|
| USA | 14 → 0 | 10 → 0 | 2 → 0 | 0 → 0 | Legfelsőbb Bíróság, dollár, elnök |
| GBR | 17 → 0 | 8 → 0 | 2 → 0 | 1 → 0 | bíróság nem semmisít meg törvényt |
| DEU | 11 → 0 | 9 → 6 | 1 → 0 | 0 → 0 | Szövetségi Alkotmánybíróság, szövetségi elnök |
| FRA | 15 → 0 | 10 → 0 | 2 → 23 | 1 → 0 | Alkotmánytanács; a „köztársasági elnök” itt helyes |
| ITA | 15 → 0 | 10 → 10 | 4 → 11 | 0 → 0 | mindkét név helyes |
| ESP | 15 → 0 | 7 → 8 | 3 → 0 | 1 → 0 | király; Alkotmánybíróság helyes |
| POL | 13 → 0 | 14 → 13 | 1 → 10 | 1 → 0 | zloty; mindkét név helyes |
| AUT | 13 → 0 | 13 → 11 | 1 → 0 | 1 → 0 | szövetségi elnök, kancellár |
| ROU | 16 → 0 | 13 → 16 | 2 → 0 | 0 → 0 | államelnök, lej |
| SVK | 9 → 0 | 11 → 9 | 2 → 9 | 0 → 0 | mindkét név helyes |
| CZE | 12 → 0 | 10 → 12 | 2 → 11 | 1 → 0 | korona; mindkét név helyes |
| CAN | 8 → 0 | 9 → 0 | 1 → 0 | 0 → 0 | főkormányzó, Legfelsőbb Bíróság |
| JPN | 21 → 0 | 16 → 0 | 1 → 0 | 0 → 0 | császár, jen |
| AUS | 15 → 0 | 13 → 0 | 1 → 0 | 1 → 0 | főkormányzó, Legfelsőbb Bíróság |

(Előfordulások száma a megfigyelői és a karrierjátszma belföldi híreiben együtt, előtte → utána.)

A megfigyelői játszmák választásai a változtatások után (tizenkét év, `audit` magok):

| Ország | Alsóházi választások | Államfőválasztás | Megjegyzés |
|---|---|---|---|
| USA | 2028, 2030, 2032, 2034, 2036, 2038: mindig a november első hétfőjét követő kedd | 2028, 2032, 2036 (elektori szavazás; beiktatás január 20-án) | bizalmatlansági indítvány nem volt |
| GBR | 2029. 06. 28., 2034. 06. 22. (csütörtök) | – (örökletes) | a kormányfőt a király nevezi ki, szavazás nélkül |
| DEU | 2029. 02. 25., 2033. 02. 27., 2037. 03. 01. (vasárnap) | a Szövetségi Gyűlés választ, 30 nappal a megbízatás vége előtt | kancellárválasztás az összes képviselő többségével |
| FRA | 2027. 06. 13. (feloszlatás után), 2032. 06. 13., 2037. 06. 07. | 2027, 2032, 2033 (megüresedés), 2038: két forduló | az új elnök feloszlatta a Nemzetgyűlést |
| ITA | 2027. 09. 19., 2032. 09. 19., 2037. 09. 13. | a választógyűlés választ | a Szenátus az alsóházzal együtt újul meg |
| ESP | 2030. 11. 24., 2034. 11. 19., 2038. 11. 14. | – (örökletes) | nyolc kormány tizenkét év alatt: lásd a közös korlátokat |
| POL | 2027. 10. 10., 2031. 10. 05., 2035. 09. 30. | 2028 (megüresedés), 2033, 2038: közvetlen | társbérlet az elnök és a kormány között |
| AUT | 2029. 09. 23., 2034. 09. 17. | 2028, 2034: közvetlen | a kancellárt az elnök nevezi ki |
| ROU | 2028. 11. 26., 2032. 11. 21., 2036. 11. 16. | 2030, 2035: közvetlen | |
| SVK | 2027. 09. 25., 2031. 09. 20., 2035. 09. 15. (szombat) | 2029, 2034, 2036 (megüresedés): közvetlen | |
| CZE | 2029. 09. 29., 2033. 09. 24., 2037. 09. 19. (szombat) | 2028, 2033, 2038: közvetlen | szenátusi részválasztás a páros évek októberében |
| CAN | 2027. 02. 22. (bizalmi vereség után), 2031. 10. 20., 2035. 10. 15. (hétfő) | – (örökletes, főkormányzó képviseli) | kisebbségi kormány alku nélkül |
| JPN | 2030. 02. 03., 2034. 01. 29., 2038. 01. 24. (vasárnap) | – (örökletes) | felsőházi részválasztás háromévente |
| AUS | 2028. 04. 29., 2031. 04. 26., 2034. 04. 22., 2037. 04. 18. (szombat) | – (örökletes, főkormányzó képviseli) | a Szenátus fele az alsóházzal újul meg |

A megbízatás közbeni megüresedések (lemondás, visszavonulás) a meglévő eseménymotorból jönnek; a modul ilyenkor a szabály
szerinti hétnapra írja ki az új államfőválasztást.

## 2. Felépítés

| Fájl | Mit tartalmaz |
|---|---|
| `src/institutions/modules/spec.ts` | A modul adatszerkezete (`CountryModule`), a forrásmegjelölés (`Cite`) |
| `src/institutions/modules/<iso>.ts` | Országonként egy fájl: alkotmányos rend, választási naptár, kormányalakítás, területi beosztás, források, ellenőrizetlen tételek, modellfeltevések, hiányok |
| `src/institutions/modules/index.ts` | A nyilvántartás: `MODULES`, `MODULE_IDS`, `moduleOf` |
| `src/institutions/rules.ts` | Tiszta függvények a szabályokból: a rendes és az előrehozott választás napja, az államfőválasztás napja, a megbízatás vége, mit enged a szabály (bizalmatlansági indítvány, népszavazás, bírósági felülvizsgálat, feloszlatás), intézménynevek, a hírszövegek honosítása |
| `src/institutions/country.ts` | A játszott ország motorja: a nap elején és végén a szabályhoz igazítja a naptárat, lebonyolítja az államfőválasztást és a kinevezést, megújítja a második kamarát, elutasítja a szabály által nem engedett játékosparancsot |
| `src/world/archive.ts` | Országonkénti választási archívum és a második kamara összetétele |
| `src/world/diplomacy.ts` (`stepElections`) | A nem játszott országok választásai a szabály szerinti napon |

A modul a `deriveInstitutions` lépésben kerül az ország intézményleírására (`inst.rules`), játszmánként saját másolatban.
A választási rendszer képlete, a házak létszáma és a ciklus hossza továbbra is a meglévő szabálytáblából és az
adatcsomagokból jön: a modul ezeket nem írja felül.

**Mentések.** Minden új állapotmező elhagyható (`Country.upper`, `headUntil`, `headParty`, `headTerms`, `headElect`,
`World.archive`, `InstitutionSpec.rules`). A korábbi mentés betöltés után az első napon megkapja a modul szabályait, a
naptár a szabályhoz igazodik, és az archívum első sora „a mentés betöltésekor érvényes összetétel” megjegyzést kap (teszt:
„régi mentés”).

**Véletlen.** Az új véletlenhasználat a `rngOf(w, 'elections')` folyamon megy (más országok választásai), a játszott
országban a meglévő `country` és `election` folyamokon. Azonos magból azonos világ lesz (teszt ellenőrzi). A korábbi
változathoz képest ugyanabból a magból más idővonal következik, mert a világ választásai más napra esnek és hatnak a
partnerországokra; ezért kellett újragenerálni a két tárolt Unreal-mintafájlt (`tools/unreal/sample/`).

## 3. Mit vezérel a modul a játékban

1. **Választási naptár.** Három szabályfajta: rögzített nap (Egyesült Államok: páros év, a november első hétfőjét követő
   kedd, kétévente, feloszlatás nélkül; Kanada: a negyedik naptári év októberének harmadik hétfője), legfeljebb adott
   hosszú ciklus (a választás a ciklus utolsó hetében, az országban szokásos hétnapon) és rögzített ciklus (Németország:
   az alaptörvény szerinti ablakban, vasárnap). Az előrehozott választás csak ott és úgy lehetséges, ahogy a szabály
   engedi: a kormányfő kezdeményezésére, az államfő döntésével, csak válság után, vagy sehogy; a kampány hossza
   országonként adott.
2. **Államfő.** Közvetlen, kétfordulós választás (Franciaország, Lengyelország, Ausztria, Románia, Szlovákia, Csehország),
   választógyűlés (Németország, Olaszország), elektori testület (Egyesült Államok) vagy örökletes tisztség (Egyesült
   Királyság, Spanyolország, Kanada, Japán, Ausztrália). A megbízatások száma korlátos, ahol a szabály korlátozza. Az
   Egyesült Államokban az elnök a kormány feje: a novemberi választás győztese január 20-án lép hivatalba.
3. **Kormányalakítás.** Ahol nincs beiktatási szavazás, az államfő nevezi ki a kormányfőt, a választás után napokon
   belül; ahol van, ott a szabály szerinti többséggel (jelenlévők vagy az összes képviselő). Kanadában a legnagyobb párt
   többség nélkül is egyedül alakít kormányt.
4. **A kormány megbuktatása.** Egyszerű vagy konstruktív bizalmatlansági indítvány, illetve semmilyen (elnöki rendszer).
   Ahol a szokás ez, a bizalmi vereség után a kormányfő feloszlatást kér (Egyesült Királyság, Kanada, Japán, Ausztrália).
5. **Második kamara.** A választott felsőházak összetételét a játék számon tartja: az alsóházzal együtt (Olaszország,
   Spanyolország, Lengyelország, Románia), osztályonként az alsóházi választás napján (Egyesült Államok, Ausztrália) vagy
   saját naptár szerint (Csehország, Japán) újulnak meg. Ha a kormányoldalnak nincs többsége, a javaslatok a második
   kamarában elakadhatnak. A kezdő összetétel becslés, és ezt a felület jelzi.
6. **Intézménynevek.** A hírek és a felület az ország saját intézményeit nevezik meg (alsóház, felsőház, kormányfő,
   államfő, legfelső vagy alkotmánybíróság, pénznem).
7. **Kikapcsolt magyar sajátosságok.** A választópolgári kezdeményezésű, magyar szabályú népszavazás és a kitalált
   naptárú helyi választás a modulországokban nem fordul elő; ahol bíróság nem semmisíthet meg törvényt, ott a törvények
   megtámadása sem.
8. **Játékosparancsok.** Amit a szabály nem enged meg, azt a játék indoklással elutasítja: előrehozott választás kiírása
   ott, ahol a kormányfő nem oszlathat fel, bizalmi szavazás és bizalmatlansági indítvány elnöki rendszerben.

Az európai parlamenti választás (meglévő funkció) az uniós tagállamokban változatlanul ötévente júniusban megtörténik.

## 4. Választások az egész világon

- A `stepElections` minden nap megnézi, van-e a tizennégy ország valamelyikében alsóházi, felsőházi vagy
  államfőválasztás, és a szabály szerinti napon megtartja, akkor is, ha a játékos Magyarországon játszik.
- Minden eredmény az országonkénti archívumba kerül (`World.archive`): nap, fajta, mandátumok vagy szavazatarányok,
  kormány, vezető, megjegyzés. Az első sor a kezdőnapi összetétel, „dokumentált”, „elavult”, „nem korhű” vagy „becslés”
  jelöléssel; minden későbbi sor „szimulált”.
- **Felület:** Világ / Választások (a közelgő és a legutóbbi választások), az országlapon és a Saját ország /
  Intézmények fülön a „Választások” szakasz (naptárszabály, közelgő választások, a második kamara összetétele, archívum),
  a Választások / Naptár a játszott ország minden kiírt választását mutatja.
- **Hírek:** a választásokról, a félidős választásról, az államfőválasztásról, a feloszlatásról és a felsőházi
  megújulásról készül hír; ha a hivatalban lévő valós személy marad, a hír „(Szimulált esemény.)” jelölést kap, az új
  vezetők „(kitalált szereplő)” megjelöléssel szerepelnek.

### Országok közötti hatások

A meglévő kapcsolatok változatlanok: a kereskedelmi partnerek kibocsátási rése továbbgyűrűzik, az euróövezet közös
kamatot kap, a világ energiaára, technológiai hulláma és feszültsége mindenkire hat, a kétoldalú viszonyok, a háborúk, a
szervezeti tagság és az adósságválságok országok között terjednek.

Újdonság:

- kormányváltáskor a legfontosabb öt kereskedelmi partner (legalább 4 százalékos részesedéssel) üzleti bizalma megrezzen
  (legfeljebb ±1,2 százalék, öt hónapos felezési idővel lecsengve), és a kétoldalú viszonyuk részben újrarendeződik
  (modell);
- a kormányváltáskor eddig is meglévő viszonyváltozás az elektori rendszerben az elnök pártjának cseréjéhez kötődik;
- a félelnöki rendszerben az új elnök feloszlathatja az alsóházat, ha a kormány más oldalon áll.

## 5. Állapot és őszinteség

Az állapotlap (`src/institutions/status.ts`) a modulországoknál hat új sort mutat: Országspecifikus intézmények
(részleges), Választási naptár (teljes csak a rögzített napú Egyesült Államoknál és Kanadánál, máshol részleges), Államfő
(részleges), Kormányalakítás és -buktatás (részleges), Második kamara (részleges, ha választott; hiányzik, ha nem),
Népszavazás és alkotmánybíráskodás (részleges). A Területi és helyi szint, a Korábbi kezdőnapok és a Miniszterek,
képviselők, pártvezetők sor továbbra is „hiányzik”. A besorolás nem változott: egyik ország sem „részletes”
(Spanyolország „származtatott”, mert a legutóbbi választás eredménye nincs betöltve; a többi „alap”). A Modul fül alján
olvasható a források listája a bizonyítás szintjével, az ellenőrizetlen tételek, a modellfeltevések és a hiányok.

## 6. Közös korlátok

Ezek minden modulországra igazak, és a meglévő, általános motorból következnek:

- **Pártok és ideológia.** A külföldi pártok programbeli helyzete nem forrásolt adat, hanem véletlenül kiosztott érték;
  a koalíciós alku ezért valószerűtlen párosításokat is adhat. A nem játszott országokban a kormány a mandátumok
  sorrendjében áll össze, ideológia nélkül.
- **Támogatottság a nem játszott országokban.** A pártok támogatottsága visszahúzó erő nélküli véletlen bolyongás:
  hosszú távon nagy kilengések lehetnek (kétpártrendszerben akár 64–36).
- **Személyek.** A pártvezetők, miniszterek, képviselők kitalált szereplők. A kezdőnapi valós állam- és kormányfő a
  szimulált eseményekben a leváltásáig szerepel; személyes tulajdonságot, botrányt a játék valós személyhez nem rendel.
- **Kormányválságok.** A konstruktív bizalmatlansági indítvány az általános motorban túl könnyen sikerül, ezért például
  Spanyolországban a megfigyelői játszmában tizenkét év alatt nyolc kormány volt. A bizalmi indítvány feltételei
  (aláírások száma, tilalmi idők) nincsenek modellezve.
- **Kormányalakítás lépései.** A többlépcsős eljárások (német kancellárválasztás három szakasza, lengyel három lépés,
  spanyol két szavazás, olasz és román kétkamarás bizalmi szavazás) egyetlen szavazásként futnak.
- **Második kamara.** A kezdő összetétel az alsóházi arányokból becsült; a tagok nem szereplők. A nem közvetlenül
  választott kamarák (Lordok Háza, Bundesrat, osztrák Szövetségi Tanács, francia és kanadai Szenátus) összetétele és
  törvényhozási szerepe nincs modellezve.
- **Választási naptár.** A legfeljebb adott hosszú ciklust a játék az előző választás napjától számítja; a jog szerint a
  ciklus az új ház első ülésétől indul, és a napot az arra jogosult szerv tűzi ki. A kétnapos vagy kétfordulós
  szavazásokat a játék egy napon számolja el (kivétel a közvetlen államfőválasztás a játszott országban).
- **Az előrehozott választás napja.** A kiírás utáni, országonként megadott ablakba esik. Ahol a modul jogszabályhelyet
  nevez meg, ott az ablak felső határa a törvényi határidő (több országban ellenőrizetlen tételként); az alsó határ, és
  Lengyelország, Ausztria, Románia, Szlovákia teljes ablaka modellfeltevés.
- **Államfőválasztás a nem játszott országokban.** Az eredmény az első forduló napján jelenik meg, a második forduló
  külön nap nélkül; a jelöltek pártok jelöltjei, független jelölt nincs.
- **Területi szint.** A területi beosztás (államok, tartományok, régiók) fel van sorolva, de a területi kormányok,
  törvényhozások és választások hiányoznak; magyar típusú önkormányzati játék külföldön nincs.
- **Névkészlet és pártnevek.** A játék közben alakuló új pártok neve és a kitalált személyek névkészlete általános.
- **Korábbi kezdőnapok.** A modulok a 2026. december 28-i állapotot rögzítik. Korábbi magyar kezdőnapnál a naptár a
  szabályból indul, de a külföldi összetétel a későbbi dokumentált állapot, „nem korhű” jelöléssel; korhű külföldi
  kezdőállapot nincs.

## 7. Országonként

A táblázatok a modulfájlokból készültek (`src/institutions/modules/<iso>.ts`). A forrásoknál a szögletes zárójel a
bizonyítás szintje:

- **megnyitva:** a forrás szövegét ebben a fejlesztési szakaszban megnyitottuk és elolvastuk;
- **megerősítve:** a hivatalos oldalt közvetlenül nem lehetett megnyitni, de a webes keresés a jogszabályhelyet idéző
  oldalt adott vissza, és a kivonat egyezett a rögzített szabállyal;
- **megjelölve / ellenőrizetlen:** a jogszabályhelyet rögzítettük, a szövegét nem sikerült megnyitni.

Új, valós számadat (mandátum, szavazatarány, személy) nem került a játékba; a rögzített adatok szabályok (létszám,
megbízatás, határidő, többség).

### Egyesült Államok (USA)

Szövetségi elnöki köztársaság. A szabályok állapota: 2026-12-28.

| Terület | A játékban |
|---|---|
| Alsóház | Képviselőház, 435 hely, 2 év; Mind a 435 helyet kétévente, egyéni körzetekben, relatív többséggel töltik be. |
| Második kamara | Szenátus, 100 hely, választott; Államonként két szenátor, hat évre; három osztályban, kétévente a helyek harmada újul meg, a képviselőházi választás napján. |
| Választási naptár | Rögzített nap: minden páros évben a november első hétfőjét követő kedd. Ekkor választják a teljes Képviselőházat és a Szenátus harmadát, minden negyedik évben az elnök elektorait is. A Kongresszus megbízatása január 3-án, az elnöké január 20-án kezdődik. Előrehozott választás: nincs. Hétnap: kedd. |
| A kezdőnap (2027. január 1.) utáni első választás | 2028-11-07, kedd (az előző, dokumentált: 2026-11-03) |
| Államfő | elnök; elektori testület, legfeljebb 2 megbízatás, 4 év. Az elnököt és az alelnököt az államonként választott elektorok testülete (538 elektor, a győzelemhez 270 kell) választja négy évre; legfeljebb kétszer választható meg. A kezdőnapon futó megbízatás vége: 2029-01-20; az elektorokat a megelőző novemberi választás napján választják (2028-11-07). |
| Kormányalakítás | nincs beiktatási szavazás, kinevezés. Nincs kormányalakítás: a megválasztott elnök január 20-án lép hivatalba, a minisztereit a Szenátus hozzájárulásával nevezi ki. |
| A kormány megbuktatása | Bizalmatlansági indítvány: nincs. Bizalmatlansági indítvány nincs. Az elnök csak közjogi felelősségre vonással (impeachment) mozdítható el. |
| Feloszlatás | A Kongresszus nem oszlatható fel, előrehozott választás nincs. |
| Népszavazás | Szövetségi szintű népszavazás nincs. |
| Területi beosztás | 50 állam; 1 szövetségi kerület – a területi szint nincs szimulálva |
| Nevek a hírekben | Képviselőház, elnök, elnök, Legfelsőbb Bíróság, dollár |

**Források**

- [megnyitva] CIA World Factbook, „Government” szakasz: államforma, államfő választása és megbízatása, kamarák létszáma, megbízatása és megújulása, közigazgatási egységek – https://raw.githubusercontent.com/factbook/factbook.json/144d6977b2b01ac1cbd220de754c0a005616760b/north-america/us.json
- [megerősítve] 2 U.S.C. § 7: a képviselők választásának napja – https://www.law.cornell.edu/uscode/text/2/7
- [megerősítve] 3 U.S.C. § 1: az elnökválasztó elektorok kijelölésének napja – https://law.justia.com/codes/us/2021/title-3/chapter-1/sec-1
- [megerősítve] Az alkotmány XX. kiegészítése: a megbízatások kezdete (január 3., január 20.) – https://www.law.cornell.edu/constitution-conan/amendment-20/twentieth-amendment-doctrine-and-practice
- [megerősítve] Congressional Research Service R46413: a szenátus három osztálya, a választás napjának tartománya – https://www.congress.gov/crs_external_products/R/PDF/R46413/R46413.8.pdf

**Ellenőrizetlen (jogszabályhely szerint rögzítve, a szöveg megnyitása nélkül)**

- Alkotmány I. cikk 7. szakasz: a vétó kétharmados felülírása
- XXII. kiegészítés: legfeljebb két elnöki ciklus
- XXIII. kiegészítés és II. cikk 1. szakasz: 538 elektor, ebből 3 a szövetségi kerületé
- XVII. kiegészítés: a szenátorok közvetlen választása
- II. cikk 4. szakasz: közjogi felelősségre vonás

**Modellfeltevések**

- Minden állam elektorai a legtöbb szavazatot kapó jelölthöz kerülnek; Maine és Nebraska körzetenkénti elosztását a modell nem követi.
- A szövetségi kerület három elektorát az országos szavazatok győztese kapja, mert a kerületnek a játékban nincs képviselői körzete.
- Az elnökválasztás államonkénti eredménye a képviselőházi körzetek szavazataiból áll össze; a jelölt személye ezt legfeljebb néhány százalékponttal mozdítja el. A körzetek földrajza becsült, ezért az elektori és az országos eredmény eltérése nem a valós választási földrajzot tükrözi.
- A Szenátus kezdő összetétele az alsóházi arányokból becsült, nem dokumentált adat.
- Félidős választáson az elnök pártját kiegyensúlyozó és tiltakozó szavazás sújtja; a mértéke a kormány megítélésétől függ (45%-os megítélésnél nagyjából három százalékpont), népszerű elnök pártját nem. A nagyságrend modellfeltevés a félidős veszteségek hosszú távú átlaga alapján.
- Megüresedéskor az elnök helyére a pártja egyik vezető politikusa lép, és kitölti a megbízatást (az alelnök nincs modellezve); rendkívüli elnökválasztás nincs.
- A hivatalban lévő elnök korábbi megbízatásait a személyadatbázis hivatali sorai adják (2017–2021 és 2025–), ezért a kezdőnapi elnök nem választható újra.

**Hiányzik**

- Előválasztások és jelöltállítás
- Közjogi felelősségre vonás (impeachment)
- A szenátusi kinevezési meghallgatások
- Az államok kormányzói és törvényhozásai
- Az alelnök személye és szerepe

### Egyesült Királyság (GBR)

Parlamentáris alkotmányos monarchia. A szabályok állapota: 2026-12-28.

| Terület | A játékban |
|---|---|
| Alsóház | Alsóház, 650 hely, 5 év; Mind a 650 helyet egyéni körzetben, relatív többséggel töltik be. |
| Második kamara | Lordok Háza, 800 hely, nem közvetlenül választott; Kinevezett és örökletes tagok; létszáma nem rögzített (a forrás szerint mintegy 800). |
| Választási naptár | Legfeljebb öt év: a Parlament az első ülése ötödik évfordulóján magától feloszlik, a választás ezután következik. A kormányfő korábban is kérhet feloszlatást. A szavazás szokás szerint csütörtökön van. Előrehozott választás: a kormányfő kezdeményezésére (35–45 nappal a kiírás után). Hétnap: csütörtök. |
| A kezdőnap (2027. január 1.) utáni első választás | 2029-06-28, csütörtök (az előző, dokumentált: 2024-07-04) |
| Államfő | király; örökletes. Örökletes uralkodó. |
| Kormányalakítás | nincs beiktatási szavazás, kinevezés. Az uralkodó azt nevezi ki miniszterelnökké, aki az Alsóház bizalmát bírja: rendszerint a legtöbb helyet szerző párt vezetőjét. Beiktatási szavazás nincs. |
| A kormány megbuktatása | Bizalmatlansági indítvány: egyszerű. Az Alsóház egyszerű többséggel megvonhatja a bizalmat; a kormányfő ekkor lemond vagy a Parlament feloszlatását kéri. |
| Feloszlatás | A miniszterelnök kérésére az uralkodó bármikor feloszlathatja a Parlamentet (a 2022-es törvény visszaállította ezt a jogkört). |
| Népszavazás | Népszavazást csak a Parlament írhat ki külön törvénnyel; választópolgári kezdeményezés nincs. |
| Területi beosztás | 4 országrész (Anglia, Skócia, Wales, Észak-Írország) – a területi szint nincs szimulálva |
| Nevek a hírekben | Alsóház, miniszterelnök, király, Legfelsőbb Bíróság, font |

**Források**

- [megnyitva] CIA World Factbook, „Government” szakasz: államforma, államfő választása és megbízatása, kamarák létszáma, megbízatása és megújulása, közigazgatási egységek – https://raw.githubusercontent.com/factbook/factbook.json/144d6977b2b01ac1cbd220de754c0a005616760b/europe/uk.json
- [megerősítve] Dissolution and Calling of Parliament Act 2022, 2. és 4. szakasz: a feloszlatási jogkör visszaállítása, önműködő feloszlás öt év után – https://www.legislation.gov.uk/ukpga/2022/11/section/4/

**Ellenőrizetlen (jogszabályhely szerint rögzítve, a szöveg megnyitása nélkül)**

- A választás a feloszlás utáni 25. munkanapon van (Representation of the People Act 1983, 1. melléklet)
- Parliament Acts 1911 és 1949: a Lordok Háza legfeljebb egy évig késleltethet
- Beiktatási szavazás hiánya és a bizalmi szokások (Cabinet Manual)
- A csütörtöki szavazás szokás, nem törvényi előírás

**Modellfeltevések**

- A rendes választás napja az előző választás ötödik évfordulója előtti utolsó csütörtök.
- A kormányfő a ciklus második felében, kedvező közvélemény-kutatások mellett kér feloszlatást.
- A bíróság nem semmisíthet meg törvényt (a parlament szuverenitása), ezért a törvények bírósági megtámadása itt nem fordul elő.

**Hiányzik**

- A Lordok Háza összetétele és szavazásai
- A skót, walesi és északír törvényhozás (devolúció)
- Időközi választások
- Az uralkodó személye és a trónöröklés

### Németország (DEU)

Szövetségi parlamentáris köztársaság. A szabályok állapota: 2026-12-28.

| Terület | A játékban |
|---|---|
| Alsóház | Bundestag, 630 hely, 4 év; Vegyes arányos rendszer: 299 egyéni körzet és tartományi listák, a helyek a listás szavazatok arányában oszlanak el; a küszöb 5 százalék. |
| Második kamara | Bundesrat, 69 hely, nem közvetlenül választott; Nem választják: a tartományi kormányok tagjaiból áll, tartományonként 3–6 szavazattal. |
| Választási naptár | Kötött megbízatás: a választást a ciklus kezdete után legkorábban 46, legkésőbb 48 hónappal kell megtartani; feloszlatás után 60 napon belül. A szavazás vasárnap vagy ünnepnapon van. Előrehozott választás: csak kormányalakítási vagy bizalmi válság után (45–60 nappal a kiírás után). Hétnap: vasárnap. |
| A kezdőnap (2027. január 1.) utáni első választás | 2029-02-25, vasárnap (az előző, dokumentált: 2025-02-23) |
| Államfő | szövetségi elnök; választógyűlés, legfeljebb 2 megbízatás, 5 év. A Szövetségi Gyűlés választja öt évre: a Bundestag tagjai és ugyanennyi, a tartományi parlamentek által választott küldött. Az első két fordulóban a tagok többsége kell, a harmadikban a legtöbb szavazat elég. Közvetlenül egyszer választható újra. A kezdőnapon futó megbízatás vége: 2027-03-19; a következő választás napja a játékban: 2027-02-17. |
| Kormányalakítás | beiktatási szavazás, az összes képviselő többsége. A kancellárt a szövetségi elnök javaslatára a Bundestag választja vita nélkül, a tagok többségével (kancellári többség). Ha ez nem sikerül, a Bundestag 14 napon belül maga választhat; ha ekkor csak relatív többség jön össze, az elnök hét napon belül kinevezi a megválasztottat vagy feloszlatja a Bundestagot. |
| A kormány megbuktatása | Bizalmatlansági indítvány: konstruktív. Csak konstruktív bizalmatlansági indítvánnyal: a Bundestag a tagok többségével utódot választ (67. cikk). |
| Feloszlatás | A kancellár nem oszlathat szabadon. Ha a bizalmi szavazást elveszti (68. cikk), a szövetségi elnök a javaslatára 21 napon belül feloszlathatja a Bundestagot. |
| Népszavazás | Országos népszavazás csak a szövetségi terület újrafelosztásáról lehet; választópolgári kezdeményezésű országos népszavazás nincs. |
| Területi beosztás | 16 tartomány – a területi szint nincs szimulálva |
| Nevek a hírekben | Bundestag, kancellár, szövetségi elnök, Szövetségi Alkotmánybíróság, euró |

**Források**

- [megnyitva] CIA World Factbook, „Government” szakasz: államforma, államfő választása és megbízatása, kamarák létszáma, megbízatása és megújulása, közigazgatási egységek – https://raw.githubusercontent.com/factbook/factbook.json/144d6977b2b01ac1cbd220de754c0a005616760b/europe/gm.json
- [megnyitva] Grundgesetz 51. cikk (Bundesrat), 54. cikk (szövetségi elnök), 63. cikk (kancellárválasztás), 68. cikk (bizalmi szavazás, feloszlatás 21 napon belül) – https://raw.githubusercontent.com/bundestag/gesetze/master/g/gg/index.md
- [megerősítve] Grundgesetz 39. cikk: a választás a ciklus 46–48. hónapjában, feloszlatás után 60 napon belül – https://www.gesetze-im-internet.de/gg/art_39.html
- [megerősítve] Bundeswahlleiterin: a 2029-es választás időablaka, új választás feloszlatás után – https://bundeswahlleiterin.de/bundestagswahlen/2029.html
- [megerősítve] Grundgesetz 67. cikk: konstruktív bizalmatlansági indítvány – https://www.bundestag.de/services/glossar/konst_misstrau-245482
- [megerősítve] Grundgesetz VI. fejezet, a szövetségi kormány (63., 67., 68. cikk) – https://www.bpb.de/themen/menschenrechte/grundgesetz/44193/vi-die-bundesregierung/

**Ellenőrizetlen (jogszabályhely szerint rögzítve, a szöveg megnyitása nélkül)**

- A 2023-as választójogi reform részletei (630 hely, a körzeti győzelem listás fedezete): a megnyitott törvényszöveg-tükör a korábbi, 598 fős állapotot mutatja; a 630-as létszám a Factbookból származik
- BWahlG 16. §: a szavazás vasárnap vagy ünnepnapon van
- A ciklus a megválasztott Bundestag első ülésével kezdődik (legkésőbb a választás utáni 30. napon)

**Modellfeltevések**

- A ciklus kezdetét a modell a választás utáni 30. napra teszi; a rendes választás a négyéves évfordulóhoz legközelebbi, az ablakba eső vasárnap.
- A Szövetségi Gyűlés létszáma a Bundestag kétszerese; a tartományi küldöttek megoszlását a modell a Bundestag arányaival közelíti.
- A szövetségi elnök választása a megbízatás lejárta előtt 30 nappal van.

**Hiányzik**

- A Bundesrat összetétele (a tartományi kormányoktól függ) és a hozzájárulási törvények
- Tartományi választások
- A kancellárválasztás második és harmadik szakasza külön lépésként
- A bizalmi szavazás mint a feloszlatás útja a játékos számára

### Franciaország (FRA)

Félelnöki köztársaság. A szabályok állapota: 2026-12-28.

| Terület | A játékban |
|---|---|
| Alsóház | Nemzetgyűlés, 577 hely, 5 év; 577 egyéni körzet, kétfordulós többségi választás. |
| Második kamara | Szenátus, 348 hely, nem közvetlenül választott; Közvetett választás megyei elektori testületekben, hat évre; háromévente a helyek fele újul meg. |
| Választási naptár | Legfeljebb öt év; az elnök korábban is feloszlathatja a Nemzetgyűlést. A szavazás vasárnap van. Előrehozott választás: az államfő döntésével (20–40 nappal a kiírás után). Hétnap: vasárnap. |
| A kezdőnap (2027. január 1.) utáni első választás | 2029-07-01, vasárnap (az előző, dokumentált: 2024-07-07) |
| Államfő | köztársasági elnök; közvetlen, két forduló, legfeljebb 2 megbízatás, 5 év. Közvetlen választás, abszolút többséggel, szükség esetén két fordulóban; öt évre, egymás után legfeljebb kétszer. Az első forduló a megbízatás lejárta előtt 20–35 nappal van. A kezdőnapon futó megbízatás vége: 2027-05-13; a következő választás napja a játékban: 2027-04-18. |
| Kormányalakítás | nincs beiktatási szavazás, kinevezés. A miniszterelnököt a köztársasági elnök nevezi ki (8. cikk); kötelező beiktatási szavazás nincs. Ha a Nemzetgyűlés többsége más politikai oldalhoz tartozik, mint az elnök, társbérlet (kohabitáció) alakul ki. |
| A kormány megbuktatása | Bizalmatlansági indítvány: egyszerű. Bizalmatlansági indítvány (49. cikk): a képviselők legalább tizede nyújthatja be, és a Nemzetgyűlés összes tagjának többsége kell hozzá. |
| Feloszlatás | A köztársasági elnök feloszlathatja a Nemzetgyűlést (12. cikk); a választás a feloszlatás után 20–40 nappal van. |
| Népszavazás | Népszavazást a köztársasági elnök írhat ki; választópolgári kezdeményezésű kötelező népszavazás nincs. |
| Területi beosztás | 18 régió (13 anyaországi és 5 tengerentúli); 101 megye (96 anyaországi és 5 tengerentúli) – a területi szint nincs szimulálva |
| Nevek a hírekben | Nemzetgyűlés, miniszterelnök, köztársasági elnök, Alkotmánytanács, euró |

**Források**

- [megnyitva] CIA World Factbook, „Government” szakasz: államforma, államfő választása és megbízatása, kamarák létszáma, megbízatása és megújulása, közigazgatási egységek – https://raw.githubusercontent.com/factbook/factbook.json/144d6977b2b01ac1cbd220de754c0a005616760b/europe/fr.json
- [megerősítve] Alkotmány 7. cikk: az elnök választása abszolút többséggel, a megbízatás lejárta előtt 20–35 nappal – https://www.senat.fr/reglement/pouvoirs_publics6.html
- [megerősítve] Alkotmány 8. cikk (a miniszterelnök kinevezése) és 12. cikk (feloszlatás, választás 20–40 napon belül) – https://www.elysee.fr/la-presidence/le-president-dans-la-constitution
- [megerősítve] Alkotmány 49. cikk: bizalmatlansági indítvány, a tagok tizede és az összes tag többsége – https://www.village-justice.com/articles/confiance-censure-dissolution-demission-destitution-que-dit-constitution,54346.html

**Ellenőrizetlen (jogszabályhely szerint rögzítve, a szöveg megnyitása nélkül)**

- 6. cikk: ötéves megbízatás, legfeljebb két egymást követő ciklus (a Factbook megerősíti)
- 7. cikk: a második forduló az első után 14 nappal
- 12. cikk: a feloszlatást követő évben nincs újabb feloszlatás
- 45. cikk: a Nemzetgyűlés végső szava a Szenátussal szemben
- A Nemzetgyűlés megbízatásának pontos vége (Code électoral L.O. 121)

**Modellfeltevések**

- A rendes nemzetgyűlési választás napja az előző választás ötödik évfordulója előtti utolsó vasárnap; a két fordulót a játék egy napon számolja el.
- Az újonnan megválasztott elnök feloszlatja a Nemzetgyűlést, ha a kormány nem az ő oldalához tartozik, és a tilalmi év letelt.
- Az elnökválasztás első fordulója a megbízatás lejárta előtti harmadik vasárnap körül van.

**Hiányzik**

- A Szenátus összetétele és választása
- A 49. cikk (3) bekezdése: törvény elfogadása szavazás nélkül, a kormány felelősségvállalásával
- Az elnöki rendeleti és rendkívüli jogkörök
- Régiós és megyei választások

### Olaszország (ITA)

Parlamentáris köztársaság. A szabályok állapota: 2026-12-28.

| Terület | A játékban |
|---|---|
| Alsóház | Képviselőház, 400 hely, 5 év; 400 hely: a helyek mintegy háromnyolcada egyéni körzetben, a többi arányosan, listán; a listás küszöb 3 százalék. |
| Második kamara | Szenátus, 205 hely, választott; 200 választott és 5 kinevezett (örökös) szenátor; a Képviselőházzal egy napon, hasonló vegyes rendszerben választják. |
| Választási naptár | Legfeljebb öt év; az új házakat a megbízatás végétől számított 70 napon belül kell megválasztani. A szavazás vasárnap van. Előrehozott választás: csak kormányalakítási vagy bizalmi válság után (45–70 nappal a kiírás után). Hétnap: vasárnap. |
| A kezdőnap (2027. január 1.) utáni első választás | 2027-09-19, vasárnap (az előző, dokumentált: 2022-09-25) |
| Államfő | köztársasági elnök; választógyűlés, 7 év. A Parlament két házának együttes ülése választja hét évre, a régiók 58 küldöttével kiegészülve, titkos szavazással: az első három szavazáson kétharmad, a negyediktől abszolút többség kell. Újraválasztható. A kezdőnapon futó megbízatás vége: 2029-02-03; a következő választás napja a játékban: 2029-01-04. |
| Kormányalakítás | beiktatási szavazás, a jelenlévők többsége. A köztársasági elnök egyeztetések után kinevezi a miniszterelnököt és javaslatára a minisztereket; a kormánynak tíz napon belül mindkét házban bizalmi szavazást kell kérnie. |
| A kormány megbuktatása | Bizalmatlansági indítvány: egyszerű. Bármelyik ház megvonhatja a bizalmat; az indítványt a ház tagjainak legalább tizede írja alá. |
| Feloszlatás | A köztársasági elnök oszlathatja fel a házakat, jellemzően akkor, ha nem alakítható többség. |
| Népszavazás | Törvényt hatályon kívül helyező népszavazást 500 000 választópolgár vagy öt regionális tanács kezdeményezhet (75. cikk). |
| Területi beosztás | 20 régió (15 rendes és 5 különleges jogállású) – a területi szint nincs szimulálva |
| Nevek a hírekben | Képviselőház, miniszterelnök, köztársasági elnök, Alkotmánybíróság, euró |

**Források**

- [megnyitva] CIA World Factbook, „Government” szakasz: államforma, államfő választása és megbízatása, kamarák létszáma, megbízatása és megújulása, közigazgatási egységek – https://raw.githubusercontent.com/factbook/factbook.json/144d6977b2b01ac1cbd220de754c0a005616760b/europe/it.json
- [megerősítve] Alkotmány 83. cikk: az elnök választása együttes ülésen, kétharmad, a harmadik szavazás után abszolút többség – https://www.senato.it/istituzione/la-costituzione/parte-ii/titolo-ii/articolo-83
- [megerősítve] Alkotmány 88. cikk: a házak feloszlatása, a „fehér félév” – https://www.senato.it/istituzione/la-costituzione/parte-ii/titolo-ii/articolo-88

**Ellenőrizetlen (jogszabályhely szerint rögzítve, a szöveg megnyitása nélkül)**

- 56–57. cikk: 400 képviselő és 200 választott szenátor (a Factbook megerősíti)
- 61. cikk: választás a megbízatás vége után 70 napon belül
- 85. cikk: az elnökválasztó ülést a megbízatás lejárta előtt 30 nappal hívják össze
- 92–94. cikk: a kormány kinevezése, bizalmi szavazás tíz napon belül, bizalmatlansági indítvány a tagok tizedével
- 75. cikk: népszavazás 500 000 aláírással
- 2017. évi 165. törvény: az egyéni és listás helyek aránya, 3 százalékos küszöb

**Modellfeltevések**

- A kormány megalakulásához a játék egyetlen, az alsóházban tartott bizalmi szavazást vesz figyelembe; a szenátusi többséget a törvényhozásban érvényesíti.
- A rendes választás napja az előző választás ötödik évfordulója előtti utolsó vasárnap.
- A Szenátus kezdő összetétele az alsóházi arányokból becsült.

**Hiányzik**

- A szenátusi bizalmi szavazás külön lépésként
- Hatályon kívül helyező népszavazás (a motor a magyar szabályt használná, ezért itt ki van kapcsolva)
- Regionális választások
- Választási koalíciók listaszintű bontása

### Spanyolország (ESP)

Parlamentáris alkotmányos monarchia. A szabályok állapota: 2026-12-28.

| Terület | A játékban |
|---|---|
| Alsóház | Képviselőház, 350 hely, 4 év; 350 hely, tartományonkénti zárt listák, d’Hondt-módszer; a küszöb tartományonként 3 százalék. |
| Második kamara | Szenátus, 265 hely, választott; 208 szenátort közvetlenül választanak a Képviselőházzal egy napon, 57-et az autonóm közösségek parlamentjei küldenek. |
| Választási naptár | Legfeljebb négy év; a miniszterelnök korábban is kérhet feloszlatást. A szavazás a feloszlató rendelet utáni 54. napon, a gyakorlatban vasárnap van. Előrehozott választás: a kormányfő kezdeményezésére (54 nappal a kiírás után). Hétnap: vasárnap. |
| A kezdőnap (2027. január 1.) utáni első választás | 2030-11-24, vasárnap (az előző: 2026-11-29) |
| Államfő | király; örökletes. Örökletes uralkodó. |
| Kormányalakítás | beiktatási szavazás, a jelenlévők többsége. A király jelöltet állít; a Képviselőház első szavazásán abszolút többség, 48 órával később egyszerű többség kell (99. cikk). Ha az első szavazástól számított két hónapon belül senki sem kap bizalmat, a király feloszlatja a Cortest. |
| A kormány megbuktatása | Bizalmatlansági indítvány: konstruktív. Konstruktív bizalmatlansági indítvány (113. cikk): abszolút többség kell, és az indítványnak meg kell neveznie az új kormányfőt. |
| Feloszlatás | A miniszterelnök javaslatára a király feloszlatja a Cortest (115. cikk); bizalmatlansági indítvány idején és az előző feloszlatást követő egy évben nem lehet. |
| Népszavazás | Tanácsadó népszavazást a kormány javaslatára a király írhat ki; választópolgári kezdeményezésű kötelező népszavazás nincs. |
| Területi beosztás | 17 autonóm közösség; 2 autonóm város – a területi szint nincs szimulálva |
| Nevek a hírekben | Képviselőház, miniszterelnök, király, Alkotmánybíróság, euró |

**Források**

- [megnyitva] CIA World Factbook, „Government” szakasz: államforma, államfő választása és megbízatása, kamarák létszáma, megbízatása és megújulása, közigazgatási egységek – https://raw.githubusercontent.com/factbook/factbook.json/144d6977b2b01ac1cbd220de754c0a005616760b/europe/sp.json
- [megerősítve] Alkotmány 99. cikk: beiktatás abszolút, majd 48 óra múlva egyszerű többséggel; két hónap után feloszlatás – https://www.congreso.es/es/cem/sesiones-de-investidura
- [megerősítve] A 99. cikk (5) bekezdése szerinti feloszlatás magyarázata – https://www.garrigues.com/es_ES/noticia/cuestiones-sobre-la-investidura-presidencial
- [megerősítve] A 2026. november 29-i választás napja és előzetes eredménye – https://www.diarimes.com/es/actualidad/261130/psoe-pierde-5-escanos-elecciones-queda-116-peor-resultado-diez-anos_245058.html
- [megerősítve] Sajtóbeszámolók a 2026. november 29-i előrehozott választásról (Demócrata, Diari Més, betevé) – https://www.democrata.es/en/general-elections-spain/the-new-result-of-the-29n-after-the-cera-vote-132-seats-for-the-pp-117-for-the-psoe-and-52-for-vox/ (A választás napja megerősített, a hivatalos végeredményt azonban nem sikerült megnyitni, és a sajtóban közölt mandátumszámok eltérnek egymástól; ezért a játék a 2023-as összetétellel indul, elavultként jelölve.)

**Ellenőrizetlen (jogszabályhely szerint rögzítve, a szöveg megnyitása nélkül)**

- 68. cikk: négyéves megbízatás, választás a megbízatás vége után 30–60 nappal
- 113. cikk: konstruktív bizalmatlansági indítvány
- 115. cikk: feloszlatás a miniszterelnök javaslatára, az egyéves tilalom
- 90. cikk: a Szenátus vétójának felülbírálása
- LOREG 42. és 163. cikk: szavazás a rendelet utáni 54. napon, 3 százalékos tartományi küszöb
- A 2026. novemberi választás hivatalos végeredménye

**Modellfeltevések**

- A rendes választás napja az előző választás negyedik évfordulója előtti utolsó vasárnap.
- A kormányfő a ciklus második felében, kedvező közvélemény-kutatások mellett kér feloszlatást.
- A Szenátus közvetlenül választott helyeit a modell a képviselőházi szavazatokból, többségi torzítással osztja ki; a kezdő összetétel becslés.

**Hiányzik**

- A 2026. novemberi választás hivatalos eredménye és az azt követő kormányalakítás
- A beiktatás két szavazása külön lépésként
- Az autonóm közösségek választásai és a regionális pártok területi koncentrációja
- A Szenátus 57 delegált helye

### Lengyelország (POL)

Parlamentáris köztársaság közvetlenül választott elnökkel. A szabályok állapota: 2026-12-28.

| Terület | A játékban |
|---|---|
| Alsóház | Szejm, 460 hely, 4 év; 460 hely, többmandátumos körzetek, arányos elosztás d’Hondt-módszerrel; a küszöb 5, pártszövetségnek 8 százalék. |
| Második kamara | Szenátus, 100 hely, választott; 100 egyéni körzet, relatív többség; a Szejmmel egy napon választják, azonos megbízatásra. |
| Választási naptár | Négyéves megbízatás; a választást munkaszüneti napra, a ciklus lejárta előtti 30 napon belülre kell kitűzni. A Szejmet és a Szenátust egy napon választják. Előrehozott választás: csak kormányalakítási vagy bizalmi válság után (40–45 nappal a kiírás után). Hétnap: vasárnap. |
| A kezdőnap (2027. január 1.) utáni első választás | 2027-10-10, vasárnap (az előző, dokumentált: 2023-10-15) |
| Államfő | köztársasági elnök; közvetlen, két forduló, legfeljebb 2 megbízatás, 5 év. Közvetlen választás abszolút többséggel, szükség esetén két fordulóban; öt évre, egyszer választható újra. A kezdőnapon futó megbízatás vége: 2030-08-06; a következő választás napja a játékban: 2030-05-12. |
| Kormányalakítás | beiktatási szavazás, a jelenlévők többsége. Három lépés (154–155. cikk): az elnök kijelöli a miniszterelnököt, akinek 14 napon belül bizalmat kell kapnia a Szejmtől; ha nem sikerül, a Szejm maga választ kormányfőt; végül az elnök újra kinevez, és egyszerű többség is elég. Ha ez is kudarc, az elnök megrövidíti a Szejm megbízatását, és választást ír ki. |
| A kormány megbuktatása | Bizalmatlansági indítvány: konstruktív. Konstruktív bizalmatlansági indítvány (158. cikk): a képviselők törvényes létszámának többsége kell, és meg kell nevezni az új miniszterelnököt. |
| Feloszlatás | A Szejm kétharmaddal megrövidítheti saját megbízatását (98. cikk); az elnök csak az alkotmányban felsorolt esetekben teheti meg. |
| Népszavazás | Országos népszavazást a Szejm vagy – a Szenátus hozzájárulásával – az elnök rendelhet el; a választópolgárok csak kérhetik a Szejmtől. |
| Területi beosztás | 16 vajdaság – a területi szint nincs szimulálva |
| Nevek a hírekben | Szejm, miniszterelnök, köztársasági elnök, Alkotmánybíróság, zloty |

**Források**

- [megnyitva] CIA World Factbook, „Government” szakasz: államforma, államfő választása és megbízatása, kamarák létszáma, megbízatása és megújulása, közigazgatási egységek – https://raw.githubusercontent.com/factbook/factbook.json/144d6977b2b01ac1cbd220de754c0a005616760b/europe/pl.json
- [megerősítve] Alkotmány 98. cikk: négyéves megbízatás, a Szejm kétharmaddal megrövidítheti; 154–155. cikk: a kormány megalakítása és a bizalmi szavazás; 158. cikk: konstruktív bizalmatlanság – https://www.senat.gov.pl/gfx/senat/userfiles/_public/k10/kancelaria/wydawnictwa/pdf/konstytucja_rp_a5.pdf
- [megerősítve] A 155. cikk szerinti kötelező megbízatás-rövidítés magyarázata – https://zpe.gov.pl/a/przeczytaj/D152yTM91

**Ellenőrizetlen (jogszabályhely szerint rögzítve, a szöveg megnyitása nélkül)**

- 98. cikk (2) bekezdés: a választás napja a ciklus lejárta előtti 30 napon belüli munkaszüneti nap
- 127–128. cikk: az elnök ötéves megbízatása, a választás a megbízatás lejárta előtt 100–75 nappal
- 122. cikk: az elnöki vétó háromötödös felülírása
- 158. cikk: az indítványhoz legalább 46 képviselő kell
- 121. cikk: a Szenátus határozatának felülbírálása
- Választási Kódex: 5 és 8 százalékos küszöb, d’Hondt-módszer, 100 egyéni szenátusi körzet

**Modellfeltevések**

- Az előrehozott választás a kiírás utáni 40–45. napon van: ez modellfeltevés, a határidő jogszabályhelye nincs rögzítve.
- A motor a vétó felülírásához kétharmadot kér; a lengyel szabály háromötöd, ez közelítés.
- A három lépcsős kormányalakítást a játék egyetlen bizalmi szavazással közelíti.
- A rendes választás napja a negyedik évforduló előtti utolsó vasárnap; az elnökválasztás első fordulója a megbízatás lejárta előtt mintegy 80 nappal van.
- A Szenátus kezdő összetétele az alsóházi arányokból becsült.

**Hiányzik**

- A kormányalakítás második és harmadik lépése külön szakaszként
- A Szenátus dokumentált kezdő összetétele (az adatfájlban megvan, a pártok megfeleltetése hiányzik)
- Vajdasági (regionális) választások
- A nemzetiségi listák küszöbmentessége

### Ausztria (AUT)

Szövetségi parlamentáris köztársaság közvetlenül választott elnökkel. A szabályok állapota: 2026-12-28.

| Terület | A játékban |
|---|---|
| Alsóház | Nemzeti Tanács, 183 hely, 5 év; 183 hely arányos rendszerben, három elosztási szinten; a küszöb 4 százalék vagy egy körzeti alapmandátum. |
| Második kamara | Szövetségi Tanács, 60 hely, nem közvetlenül választott; Nem választják közvetlenül: a tartományi gyűlések küldik a tagjait, a tartományi erőviszonyok szerint. |
| Választási naptár | Ötéves törvényhozási időszak az első üléstől számítva; a választást úgy kell kitűzni, hogy az új Nemzeti Tanács az ötödik év letelte utáni napon összeülhessen. A szavazás vasárnap vagy ünnepnapon van. Előrehozott választás: a kormányfő kezdeményezésére (65–90 nappal a kiírás után). Hétnap: vasárnap. |
| A kezdőnap (2027. január 1.) utáni első választás | 2029-09-23, vasárnap (az előző, dokumentált: 2024-09-29) |
| Államfő | szövetségi elnök; közvetlen, két forduló, legfeljebb 2 megbízatás, 6 év. A szövetségi nép közvetlenül választja hat évre; közvetlenül egyszer választható újra. Abszolút többség kell, szükség esetén második fordulóval. A kezdőnapon futó megbízatás vége: 2029-01-26; a következő választás napja a játékban: 2028-10-15. |
| Kormányalakítás | nincs beiktatási szavazás, kinevezés. A kancellárt a szövetségi elnök nevezi ki; beiktatási szavazás nincs, de a kormánynak bírnia kell a Nemzeti Tanács többségének bizalmát. |
| A kormány megbuktatása | Bizalmatlansági indítvány: egyszerű. A Nemzeti Tanács egyszerű többséggel megvonhatja a bizalmat a kormánytól vagy egyes tagjaitól (74. cikk), a képviselők felének jelenlétében. |
| Feloszlatás | A Nemzeti Tanács egyszerű törvénnyel feloszlathatja önmagát; a szövetségi elnök a kormány javaslatára oszlathatja fel (29. cikk). |
| Népszavazás | Népszavazásról a Nemzeti Tanács dönt; a népi kezdeményezés (Volksbegehren) csak tárgyalási kötelezettséget keletkeztet. |
| Területi beosztás | 9 tartomány – a területi szint nincs szimulálva |
| Nevek a hírekben | Nemzeti Tanács, kancellár, szövetségi elnök, Alkotmánybíróság, euró |

**Források**

- [megnyitva] CIA World Factbook, „Government” szakasz: államforma, államfő választása és megbízatása, kamarák létszáma, megbízatása és megújulása, közigazgatási egységek – https://raw.githubusercontent.com/factbook/factbook.json/144d6977b2b01ac1cbd220de754c0a005616760b/europe/au.json
- [megerősítve] B-VG 27. cikk: ötéves törvényhozási időszak, a választás kitűzése – https://ris.bka.gv.at/eli/bgbl/1930/1/A27/NOR40087977
- [megerősítve] B-VG 60. cikk: a szövetségi elnök közvetlen választása hat évre, egyszeri újraválasztás – https://www.ris.bka.gv.at/eli/bgbl/1930/1/A60/NOR40235171

**Ellenőrizetlen (jogszabályhely szerint rögzítve, a szöveg megnyitása nélkül)**

- B-VG 70. cikk: a kancellár kinevezése
- B-VG 74. cikk: bizalmatlansági szavazás
- B-VG 29. cikk: feloszlatás az elnök által, illetve önfeloszlatás
- B-VG 26. cikk: a szavazás vasárnap vagy ünnepnapon
- NRWO: 4 százalékos küszöb, alapmandátum
- A szövetségi elnök választásának napja és a második forduló időpontja (Bundespräsidentenwahlgesetz)

**Modellfeltevések**

- Az előrehozott választás a kiírás utáni 65–90. napon van: ez modellfeltevés, a határidő jogszabályhelye nincs rögzítve.
- A rendes választás napja az előző választás ötödik évfordulója előtti utolsó vasárnap.
- Az elnökválasztás első fordulója a megbízatás lejárta előtt mintegy 100 nappal, a második négy héttel később van.
- Az önfeloszlatást a modell a kormánytöbbség döntéseként kezeli, a ciklus második felében.

**Hiányzik**

- A Szövetségi Tanács összetétele (a tartományi választásoktól függ)
- Tartományi választások
- Az elnök kormányfelmentési jogköre
- Népi kezdeményezés és népszavazás

### Románia (ROU)

Félelnöki köztársaság. A szabályok állapota: 2026-12-28.

| Terület | A játékban |
|---|---|
| Alsóház | Képviselőház, 312 hely (a Factbook szerint 331; a játék a korábban betöltött választási eredmény létszámával számol), 4 év; Megyei listás, arányos választás; a küszöb 5 százalék. A létszámban a nemzeti kisebbségek képviselői is benne vannak. |
| Második kamara | Szenátus, 136 hely, választott; 136 hely megyei listás, arányos választással; a Képviselőházzal egy napon, azonos megbízatásra. |
| Választási naptár | Négyéves megbízatás; a választást a megbízatás lejártától vagy a feloszlatástól számított három hónapon belül kell megtartani. A két házat egy napon választják, vasárnap. Előrehozott választás: csak kormányalakítási vagy bizalmi válság után (60–90 nappal a kiírás után). Hétnap: vasárnap. |
| A kezdőnap (2027. január 1.) utáni első választás | 2028-11-26, vasárnap (az előző, dokumentált: 2024-12-01) |
| Államfő | államelnök; közvetlen, két forduló, legfeljebb 2 megbízatás, 5 év. Közvetlen választás abszolút többséggel, szükség esetén két fordulóban; öt évre, legfeljebb két ciklusra. A kezdőnapon futó megbízatás vége: 2030-05-26; a következő választás napja a játékban: 2030-05-05. |
| Kormányalakítás | beiktatási szavazás, az összes képviselő többsége. Az államelnök kijelöli a miniszterelnök-jelöltet, aki a két ház együttes ülésén kér bizalmat; ehhez az összes képviselő és szenátor többsége kell. |
| A kormány megbuktatása | Bizalmatlansági indítvány: egyszerű. Bizalmatlansági (cenzúra-) indítvány a két ház együttes ülésén, az összes képviselő és szenátor többségével. |
| Feloszlatás | Csak az elnök oszlathat, és csak sikertelen kormányalakítás után (89. cikk). |
| Népszavazás | Népszavazást az államelnök (a Parlament véleményének kikérése után) kezdeményezhet; választópolgári kezdeményezésű kötelező népszavazás nincs. |
| Területi beosztás | 41 megye; 1 főváros (Bukarest) – a területi szint nincs szimulálva |
| Nevek a hírekben | Képviselőház, miniszterelnök, államelnök, Alkotmánybíróság, lej |

**Források**

- [megnyitva] CIA World Factbook, „Government” szakasz: államforma, államfő választása és megbízatása, kamarák létszáma, megbízatása és megújulása, közigazgatási egységek – https://raw.githubusercontent.com/factbook/factbook.json/144d6977b2b01ac1cbd220de754c0a005616760b/europe/ro.json
- [megerősítve] Alkotmány 89. cikk: a Parlament feloszlatásának feltételei (60 nap, két elutasított felkérés, évente egyszer, nem az elnöki megbízatás utolsó hat hónapjában) – https://legeaz.net/constitutia-romaniei/articolul-89-constitutie
- [megerősítve] Alkotmány 63. cikk: választás a feloszlatástól számított három hónapon belül – https://www.cdep.ro/ords/pls/dic/site.page?id=371
- [megerősítve] A beiktatáshoz szükséges szavazatszám (az összes képviselő és szenátor többsége) egy 2026-os szavazás példáján – https://spotmedia.ro/stiri/opinii-si-analize/in-premiera-pentru-romania-toate-criteriile-pentru-anticipate-au-fost-indeplinite-decizia-e-exclusiv-la-nicusor-dan

**Ellenőrizetlen (jogszabályhely szerint rögzítve, a szöveg megnyitása nélkül)**

- 63. cikk (1) bekezdés: négyéves megbízatás
- 81. és 83. cikk: az elnök kétfordulós választása, ötéves megbízatás, legfeljebb két ciklus (a Factbook megerősíti)
- 85. és 103. cikk: a miniszterelnök-jelölt kijelölése és a bizalmi szavazás
- 113. cikk: cenzúraindítvány
- 208/2015. törvény: 5 százalékos küszöb, megyei listák
- A Képviselőház pontos létszáma ciklusonként változhat (a Factbook 331-et ad meg)

**Modellfeltevések**

- Az előrehozott választás a kiírás utáni 60–90. napon van: ez modellfeltevés, a határidő jogszabályhelye nincs rögzítve.
- A rendes választás napja az előző választás negyedik évfordulója előtti utolsó vasárnap.
- Az elnökválasztás első fordulója a megbízatás lejárta előtti harmadik vasárnap körül, a második két héttel később van.
- A beiktatást és a cenzúraindítványt a játék az alsóházban szavaztatja meg, az összes képviselő többségével; a Szenátust a törvényhozásban veszi figyelembe.
- A Szenátus kezdő összetétele az alsóházi arányokból becsült.

**Hiányzik**

- Együttes ülés a két ház tagjaival
- A Szenátus dokumentált kezdő összetétele (az adatfájlban megvan, a pártok megfeleltetése hiányzik)
- Megyei és helyi választások
- Az elnök felfüggesztése népszavazással
- A kormányfői tisztség koalíciós megállapodás szerinti rotációja

### Szlovákia (SVK)

Parlamentáris köztársaság közvetlenül választott elnökkel. A szabályok állapota: 2026-12-28.

| Terület | A játékban |
|---|---|
| Alsóház | Nemzeti Tanács, 150 hely, 4 év; 150 hely egyetlen országos körzetben, arányosan; a küszöb 5 százalék (koalícióknak magasabb). |
| Második kamara | nincs (egykamarás) |
| Választási naptár | Négyéves megbízatás; a szavazás szombaton van. Előrehozott választás: csak kormányalakítási vagy bizalmi válság után (60–110 nappal a kiírás után). Hétnap: szombat. |
| A kezdőnap (2027. január 1.) utáni első választás | 2027-09-25, szombat (az előző, dokumentált: 2023-09-30) |
| Államfő | köztársasági elnök; közvetlen, két forduló, legfeljebb 2 megbízatás, 5 év. Az állampolgárok közvetlenül, titkos szavazással választják öt évre, szükség esetén két fordulóban; egymás után legfeljebb kétszer. A kezdőnapon futó megbízatás vége: 2029-06-15; a következő választás napja a játékban: 2029-03-17. |
| Kormányalakítás | beiktatási szavazás, a jelenlévők többsége. A köztársasági elnök kinevezi a miniszterelnököt és javaslatára a kormányt; a kormánynak a kinevezéstől számított 30 napon belül programot kell benyújtania, és bizalmat kell kérnie a Nemzeti Tanácstól. |
| A kormány megbuktatása | Bizalmatlansági indítvány: egyszerű. A Nemzeti Tanács az összes képviselő abszolút többségével megvonhatja a bizalmat a kormánytól vagy egy tagjától. |
| Feloszlatás | A Nemzeti Tanács feloszlatása csak az alkotmányban felsorolt helyzetekben lehetséges (például ha fél éven belül nem hagyja jóvá a kormányprogramot). |
| Népszavazás | Népszavazást 350 000 állampolgár petíciója vagy a Nemzeti Tanács határozata alapján a köztársasági elnök ír ki; érvényességéhez a választók több mint felének részvétele kell. |
| Területi beosztás | 8 kerület – a területi szint nincs szimulálva |
| Nevek a hírekben | Nemzeti Tanács, miniszterelnök, köztársasági elnök, Alkotmánybíróság, euró |

**Források**

- [megnyitva] CIA World Factbook, „Government” szakasz: államforma, államfő választása és megbízatása, kamarák létszáma, megbízatása és megújulása, közigazgatási egységek – https://raw.githubusercontent.com/factbook/factbook.json/144d6977b2b01ac1cbd220de754c0a005616760b/europe/lo.json
- [megerősítve] Alkotmány 73. cikk (150 képviselő, négy év), 84. cikk (határozatképesség, a jelenlévők többsége), 101. cikk (az elnök közvetlen választása öt évre) – https://www.nrsr.sk/web/Static/sk-SK/NRSR/Doc/publikacie-ine_Ustava_SR_1992_2017.pdf
- [megerősítve] Az elnöki hivatal által közzétett alkotmányszöveg – https://www.prezident.sk/upload-files/36982.pdf

**Ellenőrizetlen (jogszabályhely szerint rögzítve, a szöveg megnyitása nélkül)**

- 88. cikk: a bizalom megvonása az összes képviselő abszolút többségével
- 113. cikk: bizalmi szavazás 30 napon belül
- 102. cikk: a feloszlatás esetei; a 2023-as módosítás szerinti megbízatás-rövidítés háromötöddel
- 95. és 98. cikk: népszavazás 350 000 aláírással, érvényességi küszöb
- 180/2014. törvény: szombati szavazás, 5 százalékos küszöb, koalíciós küszöbök

**Modellfeltevések**

- Az előrehozott választás a kiírás utáni 60–110. napon van: ez modellfeltevés, a határidő jogszabályhelye nincs rögzítve.
- A rendes választás napja az előző választás negyedik évfordulója előtti utolsó szombat.
- Az elnökválasztás első fordulója a megbízatás lejárta előtt mintegy 12 héttel, a második két héttel később van.

**Hiányzik**

- Népszavazás (a motor a magyar szabályt használná, ezért itt ki van kapcsolva)
- A megbízatás háromötödös megrövidítése
- Kerületi (megyei) választások
- Koalíciós küszöbök

### Csehország (CZE)

Parlamentáris köztársaság közvetlenül választott elnökkel. A szabályok állapota: 2026-12-28.

| Terület | A játékban |
|---|---|
| Alsóház | Képviselőház, 200 hely, 4 év; 200 hely, 14 választókerület, arányos elosztás; a küszöb 5 százalék (koalícióknak magasabb). |
| Második kamara | Szenátus, 81 hely, választott; 81 egyéni körzet, kétfordulós többségi választás, hat évre; kétévente a helyek harmada újul meg. |
| Választási naptár | Négyéves megbízatás; a választást a megbízatás lejárta előtti 30 napon belül tartják, két napon (pénteken és szombaton). A Szenátus harmadát kétévente, ősszel választják. Előrehozott választás: csak kormányalakítási vagy bizalmi válság után (50–60 nappal a kiírás után). Hétnap: szombat. |
| A kezdőnap (2027. január 1.) utáni első választás | 2029-09-29, szombat (az előző, dokumentált: 2025-10-04) |
| Államfő | köztársasági elnök; közvetlen, két forduló, legfeljebb 2 megbízatás, 5 év. Közvetlen választás abszolút többséggel, szükség esetén két fordulóban; öt évre, egymás után legfeljebb kétszer. A kezdőnapon futó megbízatás vége: 2028-03-09; a következő választás napja a játékban: 2028-01-15. |
| Kormányalakítás | beiktatási szavazás, a jelenlévők többsége. A köztársasági elnök kinevezi a miniszterelnököt és javaslatára a kormány tagjait; a kormány a kinevezéstől számított 30 napon belül bizalmat kér a Képviselőháztól (68. cikk). |
| A kormány megbuktatása | Bizalmatlansági indítvány: egyszerű. Bizalmatlansági indítványt legalább 50 képviselő nyújthat be; elfogadásához az összes képviselő abszolút többsége kell (72. cikk). |
| Feloszlatás | A köztársasági elnök csak a 35. cikk eseteiben oszlathat (például ha a házelnök javaslatára kinevezett kormány sem kap bizalmat, vagy a ház három hónapnál tovább határozatképtelen). |
| Népszavazás | Általános országos népszavazásról nincs törvény; népszavazás csak külön alkotmánytörvénnyel tartható. |
| Területi beosztás | 13 kerület; 1 főváros (Prága) – a területi szint nincs szimulálva |
| Nevek a hírekben | Képviselőház, miniszterelnök, köztársasági elnök, Alkotmánybíróság, korona |

**Források**

- [megnyitva] CIA World Factbook, „Government” szakasz: államforma, államfő választása és megbízatása, kamarák létszáma, megbízatása és megújulása, közigazgatási egységek – https://raw.githubusercontent.com/factbook/factbook.json/144d6977b2b01ac1cbd220de754c0a005616760b/europe/ez.json
- [megerősítve] Alkotmány 16. cikk (200 képviselő, négy év), 68. cikk (bizalmi szavazás 30 napon belül), 72. cikk (bizalmatlanság: 50 képviselő, az összes képviselő abszolút többsége) – https://vlada.gov.cz/assets/ppov/rnm/dokumenty/vladni-dokumenty/ustava_2.pdf
- [megerősítve] Az alkotmány harmadik fejezete (végrehajtó hatalom), 68. cikk – https://www.pracepropravniky.cz/zakony/ustava-ceske-republiky-cr-online/cl-68/
- [megerősítve] A feloszlatás esetei (másodlagos forrás) – https://is.cevro.cz/el/cevro/jaro2023/k101117/Cesky_parlamentarismus.pdf

**Ellenőrizetlen (jogszabályhely szerint rögzítve, a szöveg megnyitása nélkül)**

- 16. cikk (2) bekezdés: 81 szenátor hat évre, kétévente harmaduk megújul (a Factbook megerősíti a részleges megújulást)
- 17. cikk: választás a megbízatás lejárta előtti 30 napon belül, feloszlatás után 60 napon belül
- 35. cikk pontos szövege
- 47. cikk: a Szenátus felülbírálása
- 54–56. cikk: az elnök közvetlen választása, a választás határidői
- 247/1995. törvény: kétnapos szavazás, küszöbök, a kiosztási képlet (a motor Droop-kvótával közelít)

**Modellfeltevések**

- Az elnökválasztás első fordulója a megbízatás lejárta előtt mintegy nyolc héttel, szombaton, a második két héttel később van (modell; a kétnapos szavazás második napja).
- A rendes választás napja az előző választás negyedik évfordulója előtti utolsó szombat (a kétnapos szavazás második napja).
- A szenátusi választás a páros évek októberének első szombatján van; a két fordulót a játék egy napon számolja el.
- A Szenátus kezdő összetétele az alsóházi arányokból becsült.

**Hiányzik**

- A Szenátus dokumentált kezdő összetétele
- A képviselőház önfeloszlatása háromötödös határozattal
- Kerületi (regionális) választások
- Koalíciós küszöbök

### Kanada (CAN)

Szövetségi parlamentáris demokrácia alkotmányos monarchiában. A szabályok állapota: 2026-12-28.

| Terület | A játékban |
|---|---|
| Alsóház | Alsóház, 343 hely, 4 év; 343 egyéni körzet, relatív többség. |
| Második kamara | Szenátus, 105 hely, nem közvetlenül választott; 105 kinevezett szenátor. |
| Választási naptár | Rögzített nap: az előző választás utáni negyedik naptári év októberének harmadik hétfője; az Alsóház megbízatása legfeljebb öt év. A miniszterelnök korábbi feloszlatást is kérhet. Előrehozott választás: a kormányfő kezdeményezésére (36–50 nappal a kiírás után). Hétnap: hétfő. |
| A kezdőnap (2027. január 1.) utáni első választás | 2029-10-15, hétfő (az előző, dokumentált: 2025-04-28) |
| Államfő | király; örökletes. Örökletes uralkodó; Kanadában a főkormányzó képviseli, akit a miniszterelnök tanácsára az uralkodó nevez ki. |
| Kormányalakítás | nincs beiktatási szavazás, kinevezés. A főkormányzó az Alsóház bizalmát bíró párt vezetőjét kéri fel; beiktatási szavazás nincs. Többség híján a legnagyobb párt jellemzően egyedül, kisebbségben kormányoz. |
| A kormány megbuktatása | Bizalmatlansági indítvány: egyszerű. Ha a kormány bizalmi kérdésben veszít az Alsóházban, a miniszterelnök lemond vagy feloszlatást kér. |
| Feloszlatás | A főkormányzó a miniszterelnök tanácsára bármikor feloszlathatja a Parlamentet. |
| Népszavazás | Országos népszavazást csak a szövetségi kormány kezdeményezhet; választópolgári kezdeményezés nincs. |
| Területi beosztás | 10 tartomány; 3 terület – a területi szint nincs szimulálva |
| Nevek a hírekben | Alsóház, miniszterelnök, király (az országban: főkormányzó), Legfelsőbb Bíróság, dollár |

**Források**

- [megnyitva] CIA World Factbook, „Government” szakasz: államforma, államfő választása és megbízatása, kamarák létszáma, megbízatása és megújulása, közigazgatási egységek – https://raw.githubusercontent.com/factbook/factbook.json/144d6977b2b01ac1cbd220de754c0a005616760b/north-america/ca.json
- [megerősítve] Canada Elections Act 56.1. szakasz: rögzített választási nap – https://laws-lois.justice.gc.ca/eng/acts/E-2.01/section-56.1.html
- [megerősítve] Constitution Act 1982, 4. szakasz: az Alsóház megbízatása legfeljebb öt év – https://justice.gc.ca/eng/csj-sjc/rfc-dlc/ccrf-ccdl/check/art4.html
- [megerősítve] House of Commons Procedure and Practice: a választás kitűzése – https://noscommunes.ca/Procedure/procedure-and-practice-3/ch_04_4-e.html

**Ellenőrizetlen (jogszabályhely szerint rögzítve, a szöveg megnyitása nélkül)**

- Canada Elections Act 57. szakasz: a kampány hossza 36–50 nap
- Constitution Act 1867: a szenátorok kinevezése
- A bizalmi szokások és a kisebbségi kormányzás gyakorlata (szokásjog)

**Modellfeltevések**

- Többség híján a legnagyobb párt egyedül alakít kisebbségi kormányt (szokás, nem jogszabály).
- A kormányfő a ciklus második felében, kedvező közvélemény-kutatások mellett kér feloszlatást.

**Hiányzik**

- A Szenátus összetétele
- Tartományi választások
- A főkormányzó személye és kinevezése
- Időközi választások

### Japán (JPN)

Parlamentáris alkotmányos monarchia. A szabályok állapota: 2026-12-28.

| Terület | A játékban |
|---|---|
| Alsóház | Képviselőház, 465 hely, 4 év; 465 hely: 289 egyéni körzet relatív többséggel és 176 listás hely 11 regionális körzetben. |
| Második kamara | Tanácsosok Háza, 248 hely, választott; 248 hely vegyes rendszerben, hat évre; háromévente a helyek fele újul meg. |
| Választási naptár | Legfeljebb négy év; a kormány korábban is feloszlathatja a Képviselőházat. A Tanácsosok Házának felét háromévente választják. A szavazás vasárnap van. Előrehozott választás: a kormányfő kezdeményezésére (25–40 nappal a kiírás után). Hétnap: vasárnap. |
| A kezdőnap (2027. január 1.) utáni első választás | 2030-02-03, vasárnap (az előző, dokumentált: 2026-02-08) |
| Államfő | császár; örökletes. Örökletes uralkodó. |
| Kormányalakítás | beiktatási szavazás, a jelenlévők többsége. A miniszterelnököt a Parlament jelöli ki a tagjai közül, a császár nevezi ki. |
| A kormány megbuktatása | Bizalmatlansági indítvány: egyszerű. Ha a Képviselőház bizalmatlanságot szavaz, a kormány testületileg lemond, hacsak tíz napon belül fel nem oszlatják a Képviselőházat (69. cikk). |
| Feloszlatás | A Képviselőházat a kormány tanácsára a császár oszlatja fel; a választást a feloszlatástól számított 40 napon belül kell megtartani. |
| Népszavazás | Országos népszavazás csak alkotmánymódosításról tartható; választópolgári kezdeményezés nincs. |
| Területi beosztás | 47 prefektúra – a területi szint nincs szimulálva |
| Nevek a hírekben | Képviselőház, miniszterelnök, császár, Legfelsőbb Bíróság, jen |

**Források**

- [megnyitva] CIA World Factbook, „Government” szakasz: államforma, államfő választása és megbízatása, kamarák létszáma, megbízatása és megújulása, közigazgatási egységek – https://raw.githubusercontent.com/factbook/factbook.json/144d6977b2b01ac1cbd220de754c0a005616760b/east-n-southeast-asia/ja.json
- [megerősítve] Alkotmány 45. cikk: a Képviselőház négyéves megbízatása, amely feloszlatáskor korábban véget ér; 6. cikk: a császár a Parlament által kijelölt miniszterelnököt nevezi ki – https://japan.kantei.go.jp/constitution_and_government/the_constitution_of_japan.html
- [megerősítve] Az alkotmány angol szövege a Tanácsosok Háza oldalán – https://www.sangiin.go.jp/eng/law/tcoj/index.htm

**Ellenőrizetlen (jogszabályhely szerint rögzítve, a szöveg megnyitása nélkül)**

- 46. cikk: hatéves megbízatás, háromévente a tagok fele (a Factbook megerősíti a részleges megújulást)
- 54. cikk: választás a feloszlatástól számított 40 napon belül
- 59. cikk: kétharmados felülbírálás
- 67. cikk: a miniszterelnök kijelölése
- 69. cikk: bizalmatlanság utáni lemondás vagy feloszlatás tíz napon belül
- A közhivatali választási törvény: 289 egyéni és 176 listás hely, a felsőház vegyes rendszere

**Modellfeltevések**

- A rendes választás napja az előző választás negyedik évfordulója előtti utolsó vasárnap.
- A felsőházi választás a modellben háromévente július második vasárnapján van (2028, 2031, …).
- A kormányfő a ciklus második felében, kedvező közvélemény-kutatások mellett oszlatja fel a Képviselőházat.
- A Tanácsosok Házának kezdő összetétele az alsóházi arányokból becsült.

**Hiányzik**

- A Tanácsosok Házának dokumentált kezdő összetétele
- A kormánypárt elnökválasztása mint a kormányfőcsere útja
- Prefektúrai választások
- A császár személye és a trónöröklés

### Ausztrália (AUS)

Szövetségi parlamentáris demokrácia alkotmányos monarchiában. A szabályok állapota: 2026-12-28.

| Terület | A játékban |
|---|---|
| Alsóház | Képviselőház, 150 hely, 3 év; 150 egyéni körzet, rangsoroló (preferenciális) szavazás. |
| Második kamara | Szenátus, 76 hely, választott; 76 hely arányos (átruházható szavazatos) rendszerben; az államok szenátorai hat évre szólnak, és választásonként a felük újul meg. |
| Választási naptár | Legfeljebb három év az első üléstől számítva; a miniszterelnök korábban is kérhet feloszlatást. A szenátus felét rendszerint a képviselőházi választással együtt választják. A szavazás szombaton van. Előrehozott választás: a kormányfő kezdeményezésére (33–58 nappal a kiírás után). Hétnap: szombat. |
| A kezdőnap (2027. január 1.) utáni első választás | 2028-04-29, szombat (az előző, dokumentált: 2025-05-03) |
| Államfő | király; örökletes. Örökletes uralkodó; Ausztráliában a főkormányzó képviseli, akit a miniszterelnök ajánlására az uralkodó nevez ki. |
| Kormányalakítás | nincs beiktatási szavazás, kinevezés. A főkormányzó a képviselőházi többség vezetőjét iktatja be miniszterelnökként; beiktatási szavazás nincs. |
| A kormány megbuktatása | Bizalmatlansági indítvány: egyszerű. Ha a kormány elveszti a Képviselőház bizalmát, a miniszterelnök lemond vagy feloszlatást kér. |
| Feloszlatás | A főkormányzó a miniszterelnök tanácsára feloszlathatja a Képviselőházat; a hároméves megbízatás az első üléstől számít. |
| Népszavazás | Népszavazás csak alkotmánymódosításról van, és a Parlament kezdeményezi; választópolgári kezdeményezés nincs. |
| Területi beosztás | 6 állam; 2 terület – a területi szint nincs szimulálva |
| Nevek a hírekben | Képviselőház, miniszterelnök, király (az országban: főkormányzó), Legfelsőbb Bíróság, dollár |

**Források**

- [megnyitva] CIA World Factbook, „Government” szakasz: államforma, államfő választása és megbízatása, kamarák létszáma, megbízatása és megújulása, közigazgatási egységek – https://raw.githubusercontent.com/factbook/factbook.json/144d6977b2b01ac1cbd220de754c0a005616760b/australia-oceania/as.json
- [megerősítve] Alkotmány 28. szakasz: a Képviselőház megbízatása az első üléstől számított három év – https://www.aph.gov.au/About_Parliament/House_of_Representatives/Powers_practice_and_procedure/Practice7/HTML/Chapter13/7chap13_2_4
- [megerősítve] Alkotmány 57. szakasz: a két ház egyidejű feloszlatása – https://peo.gov.au/elections-and-voting/double-dissolution

**Ellenőrizetlen (jogszabályhely szerint rögzítve, a szöveg megnyitása nélkül)**

- 7. és 13. szakasz: a szenátorok hatéves megbízatása és felenkénti megújulása (a Factbook megerősíti a részleges megújulást)
- Commonwealth Electoral Act 1918: szombati szavazás, a kampány hossza, rangsoroló szavazás
- A területek szenátorainak megbízatása a képviselőházi ciklushoz igazodik
- A bizalmi szokások (szokásjog)

**Modellfeltevések**

- A rendes választás napja az előző választás harmadik évfordulója előtti utolsó szombat.
- A szenátus felét a modell mindig a képviselőházi választás napján újítja meg; a kettős feloszlatást nem követi.
- A küszöb nélküli szenátusi rendszert a modell 4 százalékos természetes küszöbbel közelíti.
- A Szenátus kezdő összetétele az alsóházi arányokból becsült.

**Hiányzik**

- Kettős feloszlatás (57. szakasz) és együttes ülés
- A Szenátus dokumentált kezdő összetétele
- Állami választások
- A főkormányzó személye és tartalékjogkörei

## 8. Források összesítve

A szabályok forrása országonként a 7. szakaszban, a modulfájlokban (`sources`) és a játékban a Modul fülön is olvasható.
Közös források:

- CIA World Factbook, „Government” szakasz, országonkénti JSON-fájlok rögzített változatból (megnyitva):
  `https://raw.githubusercontent.com/factbook/factbook.json/144d6977b2b01ac1cbd220de754c0a005616760b/` alatt
  `north-america/us.json`, `europe/uk.json`, `europe/gm.json`, `europe/fr.json`, `europe/it.json`, `europe/sp.json`,
  `europe/pl.json`, `europe/au.json`, `europe/ro.json`, `europe/lo.json`, `europe/ez.json`, `north-america/ca.json`,
  `east-n-southeast-asia/ja.json`, `australia-oceania/as.json`.
- A német alaptörvény szövegtükre (megnyitva): `https://raw.githubusercontent.com/bundestag/gesetze/master/g/gg/index.md`.
- A hivatalos jogszabálytárak (legislation.gov.uk, gesetze-im-internet.de, senato.it, ris.bka.gv.at, laws-lois.justice.gc.ca
  és társaik) ebből a környezetből közvetlenül nem voltak megnyithatók; az ezekre mutató hivatkozások „megerősítve”
  szintűek, a fentiek szerint.
- A kezdőnapi mandátumszámok, kormánypártok és tisztségviselők a korábban betöltött, forrásolt adatokból származnak
  (`src/world/known.ts`, `data/people/world.json`; lásd `docs/ADATFORRASOK.md`). Ezekhez ez a szakasz nem nyúlt.
- A gazdasági és társadalmi mutatók változatlanul a meglévő országadatokból jönnek (`docs/ADATFORRASOK.md`).

## 9. Kipróbálás

```
npm run build        # dist/index.html
```

1. **Világ választásai magyar játékból:** új játék Magyarországgal, majd Világ / Választások. A lista a tizennégy ország
   közelgő és legutóbbi választásait mutatja; egy országra kattintva az országlapon a „Választások” szakasz az archívumot
   és a második kamara összetételét.
2. **Külföldi játék:** új játék például az Egyesült Államokkal (megfigyelő vagy karrier). Választások / Naptár: a
   következő választás a szabály szerinti kedd; Saját ország / Intézmények: „Az ország saját szabályai” és „Választások”;
   Saját ország / Modul: állapot, források, ellenőrizetlen tételek, modellfeltevések, hiányok.
3. **Parancssorból** (a teszt egyetlen országra szűkíthető):

```
ORSZAGOK=USA,GBR node --test --test-reporter=spec tests/countries.test.ts
```

## 10. Tesztek

`tests/countries.test.ts` (34 teszt):

- a nyilvántartás: mind a tizennégy modul megvan, forrásokkal, és egyik sem a magyar szabályt kapja;
- országonkénti szabálytábla: a következő választás napja és hétnapja, a ciklus, a kamarák, a beiktatás és a
  bizalmatlanság fajtája, az államfő választásának módja; a rögzített naptárak sorozata (Egyesült Államok: a november első
  hétfőjét követő kedd páros években; Kanada: október harmadik hétfője), az előrehozott választás ablaka;
- intézménynevek: a hírszöveg honosítása és annak megismételhetősége;
- országonként tizenkét éves megfigyelői játszma: a választások hétnapja és napja, az Egyesült Államokban elnökválasztás
  2028-ban, 2032-ben és 2036-ban 538 elektorral és január 20-i hivatalba lépéssel, bizalmatlansági indítvány nélkül;
  államfőválasztás ott, ahol van; beiktatási szavazás csak ott, ahol a szabály előírja; nincs kitalált helyi választás;
  nincs csak Magyarországra jellemző intézménynév; archívumsorok; a második kamara helyeinek összege;
- játékosparancsok elutasítása a szabály szerint;
- a világ választásai hétéves magyar játszmában: szabály szerinti napok, archívum, hírek, azonos magból azonos eredmény,
  az állapot JSON-ként menthető;
- korábbi kezdőnap: a naptár a szabályból indul, a nem korhű kezdősor jelölve van;
- régi mentés: a modul nélküli állapot betölthető, a szabályok az első napon pótlódnak.

Két meglévő tesztet kellett igazítani, mert a régi, hibás viselkedést rögzítették:

- `tests/calendar.test.ts`: az államfőválasztás napja már nem azonos a megbízatás utolsó napjával (a választás megelőzi a
  hivatalba lépést), és megjelent a felsőházi választás mint naptárfajta;
- `tests/modules.test.ts`: a modulországok állapotlapja több sort tartalmaz, és az „Országspecifikus intézmények” sor
  náluk részleges.

A `tools/unreal/sample/` két mintafájlja a jelenlegi motorból újragenerált kimenet (a formátum változatlan).

## 11. Teendők olyan fájlokban, amelyeket ez a szakasz nem módosíthatott

A modul a tiltott fájlok helyett a nap elején és végén avatkozik be (`dayStart`, `dayEnd`, `afterCommand` a
`src/institutions/country.ts` fájlban). Ez működik, de tisztább, ha a hívások a helyükre kerülnek:

**`src/politics/formation.ts`**

- `inaugurate`: ha `formationRule(w).investiture === 'none'`, ne legyen szavazás, hanem kinevezés. (Most a
  `country.ts` `appointing` lépése megelőzi az `inaugurate` hívását.)
- `startFormation`: kisebbségi kormány alku nélkül, ha `formationRule(w).minority` igaz; a szövegekben a kormányfő neve
  `term(w, 'pm')`.
- `snapElection`: a nap `snapDay(rulesOf(w), w.day, days)` legyen, és ne lehessen előrehozott választás, ha
  `rulesOf(w)?.cal.early === 'none'`. (Most a `fixElectionDay` utólag igazítja a napot és a hír szövegét.)
- `noConfidence`: csak ha `canNoConfidence(w)`; sikertelen bizalmi szavazás után `formationRule(w).onDefeat ===
  'dissolve_or_resign'` esetén feloszlatás. (Most a `country.ts` `defeated` lépése kezeli.)

**`src/events/kinds.ts`**

- `confidence` (258. sor körül): feltétel `canNoConfidence(w)`.
- `referendum` (304. sor körül): feltétel `canCitizenReferendum(w)`, és az ország saját népszavazási szabálya.
- `courtcase` (299. sor körül): feltétel `canJudicialReview(w)`, a testület neve `term(w, 'constitutionalCourt')`.
- `rating`, `disaster` (110. és 167. sor): a „forint” helyett `term(w, 'currency')`.
- `newparty` (296. sor): az „országgyűlési képviselő” helyett `term(w, 'mp')`; az új pártok neve országonkénti
  névkészletből.
- A lehetőségek címkéiben a személynév kisbetűvel kezdődhet („… támogatása”): a nagybetűsítést a címke elején kell
  megtartani.

Jelenleg a modul ezeket a fajtákat naponta letiltja (`blockedKinds`), a kész hírek szövegét pedig a `localize` cseréli
az ország intézményneveire.

**`src/politics/parties.ts`**

- `retire`: az államfő visszavonulásakor a megbízatás vége `w.day + 45`; a modulországokban a megüresedés utáni
  választás napját a `headVoteDay(R, until, w.day)` adja. A szerepnevek (`role`) a `term` függvényből jöjjenek.

**`src/gov/parliament.ts`**

- A felsőházi visszaküldés (136. sor körül) általános valószínűséggel dolgozik. A modulországokban az
  `upperBalance(c, kormánypártok)` adja meg, van-e a kormánynak többsége a második kamarában; a név `term(w, 'upper')`.
  (Most a `dayStart` előre megjelöli a javaslatot, ha a kormánynak többsége van.)

**`src/game/tick.ts`**

- Az 50. sor szövege („A kormányfő az Országgyűlés feloszlását kezdeményezte.”) magyar intézménynevet tartalmaz; a hírt a
  `localize` javítja, de a szöveg `term(w, 'lower')` használatával lenne helyes.
- A nem magyar országok kitalált helyi választását (39. sor) most a `localElection` elején lévő visszatérés
  semlegesíti; a hívás maga törölhető a modulországokra.

**Adatok**

- Dokumentált felsőházi összetétel (az adatfájlban Lengyelországra és Romániára megvan, a pártok megfeleltetése hiányzik).
- Forrásolt pártprogram-helyzetek a külföldi pártokhoz (enélkül a koalíciók nem valószerűek).
- A 2026. november 29-i spanyol választás hivatalos végeredménye.
- Korhű külföldi kezdőállapotok a korábbi magyar kezdőnapokhoz.
