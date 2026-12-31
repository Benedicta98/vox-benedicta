# `hist-offices.json` – tagállami tisztségviselők és polgármesterek az öt történelmi kezdőnapon

Építő: `build-hist-offices.mjs` · olvasó: `src/usa/pack-hist-offices.ts` · teszt: `tests/usa-data-hist-offices.test.ts` · méret: 217 434 bájt (keret: 330 000).
Futtatás: `node tools/data/us/build-hist-offices.mjs` (`--sizes`: oszlopok mérete), **a `people-state.json` és a `rules.json` után**: a személykulcsok és a szabálycellák azokkal egyeznek.
Bemenet: `$US_STAGE/hist2/{officers,mayors}/`; hálózatot nem használ, két futás bájtra azonos. Kezdőnapok: 2001, 2009, 2017, 2021 és 2025 január 21.

Minden sor azt mondja, ami **azon a napon dokumentált** volt. Nincs benne megbízatás vége, később hivatalba lépő személy és megbízott (ügyvivő) vezető; ami nem ismert, az `u`.

## 1. Táblák és olvasók

| tábla | olvasó | sorok | tartalom |
|---|---|---:|---|
| `off.d[nap]` | `histOfficerCells(day)` | 5 × 336 | 56 egység × `LG` `AG` `SS` `TR` `AU` `SP`: állapot, személykulcs, párt, kezdet a pontosságával, minőség, források száma, jelzők, források, szabálykulcs |
| `may.d[nap]` | `histMayorCells(day)` | 5 × 982 | a `mayorRows()` / `cityHeads()` sorai szerint ugyanígy, a tisztség magyar nevével |
| `may.ch`, `may.cr` | `mayorChosenBy(sor)`, `mayorChosenBySource(sor)` | 982 | hogyan választják **ma** a polgármestert: 140 választók, 25 testület, 15 testület évente, 802 nincs adat. Nem a kezdőnap ténye |
| `ppl` | `histOfficePeople()`, `histOfficeNames()` | 2 344 | azok a betöltők, akik a szövetségi és a tagállami személytárban nem szerepelnek; és minden névalak a valós nevek szűrőjéhez |
| `pend` | `histOfficerPendingCells(day)` | 2 | a kezdőnapon eldöntött, még nem hatályos kinevezés (2021 Kalifornia `SS`, 2025 Florida `AG`); a hivatalba lépés napja nincs tárolva, mert akkor nem volt ismert |
| `rev`, `lx`, `meta` | `histOfficesSource(id)`, `histOfficesMeta()`, `histOfficesSourcesOf(oszlop)` | 6 057 | Wikipédia-lapváltozatok számai egy URL-mintával (`wp-<változat>`), rövid jelek, fejléc |
| – | `histOfficesCoverage(day)` | | számolt lefedettség |

A megadott napra vonatkozó függvények csak a pontos kezdőnapra adnak sort. A sorok a személyt az állandó kulcsával (`key`) nevezik meg; a közös sorszámot (`gi`) az olvasófelület teszi hozzá (`histOfficers`, `histMayors`).

**Állapotok.** Tisztségek: `held` betöltött; `vacant` választott, de betöltetlen (`since` = a megüresedés napja, ha dokumentált); `appointed` nem választott (személy nélkül); `none` nincs ilyen tisztség; `u` nem dokumentált. Polgármesterek: `held`, `u`.
**Kezdet.** `since` a dokumentált pontossággal (`d` nap, `m` hónap, `y` év), `gradeSince` külön minőség; üres kezdet = nincs adat: nem egészíthető ki, és cikluskorlátba nem számít. Négy sorban nem igazolt kezdet áll (`u`, `since_unverified`), kettőben a tisztségviselőknél is.
**Párt.** Csak meglévő kód; `''` = nincs dokumentálva. Pártonkívüli tisztség: `NP`, a dokumentált kötődés az `attributed` mezőben. A Covenant pártnak nincs kódja: `O`, `lab` = `Covenant` (egy sor). A polgármester pártja a forrásban megadott kötődés, nem szavazólapos jelölés;
a `nonpartisan_office` jelzője a mai táblából való, és csak az 50 legnagyobb városnál ismert.
**Pártváltók.** Az életrajzok sokszor a mai pártot írják elöl, évszámokkal. A kezdőnapra az évszámos adat dönt, nem a mai címke, a lista vagy a Wikidata: 16 polgármesteri cella pártja ebből való (`party_dated`). Ha a váltás évszáma éppen a kezdőnap éve, a nap nem dönthető el: négy cellában a párt üres
(`party_conflict`: Las Vegas 2009; North Las Vegas, Scranton és Waukesha 2021). A tisztségviselőknél az évszámos adat sehol nem mond ellent; négy, a kezdőnap évében váltó személynél a tisztséglista pártja maradt, `party_conflict` jelzővel (2009 MA `TR`, VT `AU`; 2021 OK `SP`, MP `LG`). A tételes tábla: `party_dated.csv` (mindkét könyvtárban).
**`rule_value_not_dated`.** Az `appointed` és `none` sorok többségének módja a szabálytábla értéke; hogy a tisztséget az adott napon is így töltötték-e be, senki nem ellenőrizte.

## 2. Lefedettség

| nap | tisztségek: betöltött / betöltetlen / nem választott / nincs / ismeretlen | polgármesterek: betöltött / ismeretlen | ebből a 150 legnagyobb településen ismeretlen |
|---|---|---|---:|
| 2001 | 211 / 1 / 111 / 8 / 5 | 415 / 567 | 17 |
| 2009 | 207 / 2 / 113 / 9 / 5 | 743 / 239 | 6 |
| 2017 | 209 / 2 / 112 / 8 / 5 | 812 / 170 | 3 |
| 2021 | 209 / 1 / 113 / 8 / 5 | 817 / 165 | 6 |
| 2025 | 208 / 2 / 113 / 8 / 5 | 813 / 169 | 5 |

A kutatási összesítőtől egyetlen eltérés: tíz polgármesteri sorban (2, 1, 3 és 4 a 2009-es, 2017-es, 2021-es és 2025-ös napon) a forrás megbízott vezetőt nevez meg. A csomag megbízottat nem nevez meg, ezért ezek `u` sorok `acting_not_stored` jelzővel.

## 3. Személyek

- **Elhelyezés.** 2 344 új személy (1 283 Wikidata-azonosítóval) és 937 meglévő. Az új személyek ebben a fájlban állnak (név 34 020, azonosító 8 257, kulcs 8 490 bájt), nem a `people-state.json`-ban: így a két meglévő személytár egyetlen sora sem mozdul,
  és a mai állapot személytára nem telik meg olyanokkal, akiknek ma nincs tisztségük. A közös névsorban a meglévők után, a tábla sorrendjében következnek.
- **Kulcs.** Wikidata-azonosító; ennek hiányában a csomag szokásos képzése: `x` + a `<névkulcs>|0|<tisztség jele>@<nap>|<egység>` szöveg FNV-1a értéke, a legkorábbi dokumentált kezdettel (hiányos dátumnál az időszak első napja, dátum nélkül 0).
  Jelek: `M:<GEOID>`, `LO:` `AO:` `SO:` `TO:` `UO:`, az oktatási vezetőnél `EO:`. Születési év és nem nincs a fájlban.
- **Azonosítás** csak azonosító, szócikk vagy azonos hivatal alapján; név alapján soha. Három volt miniszter a szövetségi személytárban azonosító nélkül, saját hash-kulccsal áll; az idézett életrajzuk mindkét hivatalt felsorolja, ezért a kezdőnapi sorok a meglévő kulcsra mutatnak: `x1c3ff9f9` (Boston polgármestere; 1393325113), `x4644515f` (South Bend polgármestere; 1393918632), `x6c18e7ce` (Florida főügyésze; 1393978033).
  69 új személy névkulcsa egyezik a csomag valamely személyével: külön emberként maradnak, mert az azonosságuk nem bizonyított. Közülük négy ugyanabban a tagállamban visel hivatalt, ellentmondó adat nélkül; ezeket a `realUnresolved()` is felsorolja (`0656924`, `1760300`, `0620018`, `3610000` egy-egy betöltője).
  A mantecai (2025) és a Union City-i polgármester neve azonos, de ugyanazon a napon két városban vannak hivatalban: két külön ember.
  Egy személy a mai tábla javítása óta a csomagban van (Odessa mai polgármestere): a 2025-ös sora oda mutat.
- A `ppl.al` a betöltők más írásmódja a forrásokban (a tisztséglisták `name_in_source` alakjai és a `name_variants.csv`; a meglévő személyeké is, ha a névkulcsuk eltér); csak a valós nevek szűrőjéhez kell.

## 4. Források és minőség

| azonosító | forrás | licenc | fajta |
|---|---|---|---|
| `wikipedia`, `wp-<változat>` | Wikipedia (en): tisztséglisták, életrajzok, választási és városi szócikkek, korabeli lapváltozatok; https://en.wikipedia.org/w/index.php?oldid=<változat> | CC BY-SA 4.0 (csak tények) | harmadlagos |
| `wd-p6`, `wd-p39` | Wikidata: településvezetők, betöltött tisztségek; https://www.wikidata.org/ | CC0 1.0 | harmadlagos |
| `pack-rules` | a csomag szabálytáblája (Book of the States 2021 és javításai) | csak tények | gondozott |
| `pack-2027` | a csomag mai polgármestertáblája (második forrásnak nem számít) | CC0 1.0, CC BY-SA 4.0 | harmadlagos |

Hivatalos forrás egyik sornál sincs. `n` a források **fajtáit** számolja; a Wikipedia és a Wikidata nem független egymástól. Az `infobox_snapshot` sorok a leggyengébbek: csak a település szócikkének két korabeli változata nevezi meg a betöltőt.
Az `u` sorok forrásait a fájl nem tárolja, mert azok később hivatalba lépőket is megneveznek. Az ok a jelzőkben csak olyan mélységig áll, ameddig nem árul el kezdőnap utáni eseményt: `article_not_confirmed` gyűjti azokat a cellákat, ahol a település szócikkének változatai a napi betöltőt nem igazolják
(az előkészített tábla részletezi: más név 30 vagy 130 napon belül, egyetlen változatban szereplő név, betöltetlennek írt tisztség); az a jelző, hogy egy későbbi változat is megerősít egy betöltőt, elmarad.

## 5. Módszer és szkriptek

A kutatás szkriptjei változatlan másolatban: `stage/hist2/officers/` (`run.sh <U>`), `stage/hist2/mayors/` (`run.sh`). Gépfüggő útvonal: `mayors/net.py`, `mayors/run.sh`, `mayors/s00_cities.mts`, `officers/check_pack.mts`, `officers/pack_dump.mts`.
A cáfolt szabálycellák és az öt felülvizsgált mai polgármesteri sor: `stage/hist2/fixes/apply.mjs`, leírása a `README-fixes.md` második része. A kész csomag független ellenőrzése utáni javítások (párt, azonosság, írásmód): `stage/hist2/fixes/review.py`, harmadik rész.
Az előkészített jelzőket az építő zárt kódlistára képezi (`FLAG`); magyar szövegük a `HIST_OFFICES_FLAG_HU`.

## 6. Ellenőrzések (az építő megáll, a teszt ismétli)

- Teljes rács: 5 × 982 és 5 × 336 cella; minden betöltő feloldható; senki nem visel egy napon kettőt ezekből a hivatalokból; egy kulcs sem kap két azonosítót, új személy azonosítója nem egyezik meglévőével.
- Az idézett életrajzok 145 évszámos pártadata: a tárolt párt mindegyiknél olyan, amelyet az adat a kezdőnapra ad, vagy a cella jelölten nyitott.
- Első hívás: a `histMayorCells` egy új folyamatban, erősen terhelt gépen (terhelés 20–25 négy magon) 6,6–14,5 ms processzoridő, a középérték 11–13 ms; nagy része a frissen betöltött adat utáni szemétgyűjtés. Tétlen gépen nem mértük; a kitűzött határ 10 ms.
- Mind az 1 655 dokumentált módú tisztségi cella egyezik a `ruleAt` értékével.
- A mai tábla azon betöltői, akik a 2025-ös kezdőnap előtt léptek be: 143 tisztségviselő, mind ugyanaz a személy, 138-nál azonos kezdettel. Eltérő nap: MS `AG` (ma 2020-01-09, itt 2020-01-14), MS `SS` (2020-01-14, itt 2020-01-09), ND `AG` (2022-02-09, itt 2022-02-08), MP `AG` (2015-01-13, itt 2015-01-12), CA `SS` (2021-02-02, itt 2021-01-29).
- 359 polgármester, mind ugyanaz a személy: 240 azonos kezdet, 109 csak pontosságban tér el, tíz ellentmond (`0627000`, `4817000`, `4803000`, `0827425`, `0616532`, `0807850`, `5176432`, `2537490`, `1301696`, `5135624`).

## 7. Hiányok és kétségek

- 2001-ben a 150 legnagyobb település alatt a sorok többsége `u`; a körülbelül 60 megyerész (Illinois, Indiana) és a New York-i városok vezetőit a források ritkán sorolják fel.
- Washington a főügyész kivételével `u`: nincs róla szabálycella és forrás.
- Kezdet nélkül maradt minden csak korabeli lapváltozattal igazolt polgármester; ezeknél cikluskorlát nem számolható.
- A mai polgármestertábla sok kezdete január 1-jei vagy hónap eleji nap, amelyet a Wikidata csak évre vagy hónapra pontosan ad meg: a mai sor napra pontosnak látszik, a kezdőnapi tábla a tényleges pontosságot mutatja.
- A tíz ellentmondó kezdet közül egyik sincs eldöntve; a mai tábla sorait ez a munka nem módosította.
- Hat városban a mai polgármester `mayorRows()` szerinti kezdete után egy kezdőnapra más betöltő dokumentált: Westminster CO (2021), Edinburg TX (2021), Costa Mesa CA (2017, 2021), Boulder CO (2021), Suffolk VA (2017), Frederick MD (2009, 2017). A mai kezdet tehát nem a megszakítás nélküli szolgálaté.
  A pályaállomásuk (`realTerms`) `not` mezője sorolja fel ezeket a napokat, a `termActiveOn` ott `false`, előttük (a mai kezdet után) `null`; a kezdet maga változatlan, mert a helyes nap nincs forrásból.
- Buena Park 2009: a két idézett lapváltozat a polgármester nevét kétféleképpen írja (McKay, McCay); a kezdőnap előtti változat alakja áll a táblában, a másik csak a valós nevek szűrőjében.
- Miami 2009: az életrajz és a Wikidata D, a polgármesterek listája I; az évszámos adat döntött.
- Boston, South Bend és Florida fenti három betöltőjén kívül a többi 69 névegyezést csak a tisztségeik és azonosítóik alapján néztük át.
