# Repertoire Tracker 3.0 — „Astral Resonance” design system és implementációs útmutató

Ez a dokumentum a 3.0 vizuális rendszerének **működési szabálykönyve**: Claude Code (vagy bármely
fejlesztő) ebből tudja, hogyan épül fel egy képernyő, milyen primitívekből dolgozzon, és milyen
teljesítmény-, akadálymentességi és jogi szabályokat kell betartania. A kód az igazság forrása;
ez az útmutató a *miért*-et és a *hogyan*-t adja hozzá.

> Alapelv: **a díszítés keretezi a tartalmat, sosem versenyez vele.** Minden látvány a zenész
> valódi munkájából fakad (ütemek, átkötések, teljesítések), semmi sem kamu jutalom.

---

## 1. Rétegek és fájltérkép

| Réteg | Hely | Felelősség |
|---|---|---|
| Világok | `ui/cosmos/WorldThemes.kt` | 7 `WorldStyle`: paletta, égbolt, köd, jelenet, részecske, ornamentika, fém, tempó |
| Effektkeret | `ui/cosmos/Fx.kt` | `Fx` (vizuális költségvetés), `CosmicClock`, `Parallax`, akkumulátor- és rendszerfigyelés |
| Háttér | `ui/cosmos/CosmosBackdrop.kt`, `Nebula.kt` | égbolt + procedurális köd + csillagrétegek + jelenet + fénysugarak + részecskék + vignetta |
| Díszítés | `ui/cosmos/Ornaments.kt` | `RelicShape`, `CrestShape`, `ornateFrame`, `OrnateDivider`, `metalBrush`, `emblemGlyph` |
| Ikonok | `ui/cosmos/RtIcons.kt` | saját vésett ikonkészlet (24-es rács, tintázható) |
| Téma | `ui/theme/Theme.kt` | `RepertoireTheme`: világ + `Fx` feloldása, `Rt.colors/world/fx`, tipográfia |
| Komponensek | `ui/components/*` | relikviapanelek, aranyozott gombok, címek, XP-sáv, dokk |
| Kártyák | `ui/cards/*` | legendás műalkotás-kártyák, ritkasági keretek, átalakulási ceremónia |
| Univerzum | `ui/universe/*`, `feature/home`, `feature/universe` | csillagképek, galaxis, felfedező nézet |
| Zenei felfedezés | `core/domain/.../discovery`, `core/data` (IMSLP), `feature/musicdiscovery` | katalógus, ajánló, IMSLP-kliens, UI |

A domain réteg (core/domain) tiszta Kotlin, Android-függőség nélkül; a látvány soha nem számol
saját „pontokat”: a ritkaság, a csillagok fénye, az aura mind a domain függvényeiből jön
(`Collection.cardRarity`, `PieceStats`, `SessionReport`).

---

## 2. A hét világ

| Kulcs | Név (HU) | Jelenet | Atmoszféra | Ornamentika | Feloldás |
|---|---|---|---|---|---|
| `celestial_archive` | Égi Archívum | boltíves könyvtár, lebegő lapok | csillagpor | csillagfiligrán | alapértelmezett |
| `midnight_observatory` | Éjféli Csillagvizsgáló | kupola, távcső, forgó csillagívek | meteorok | sárgaréz | alap |
| `enchanted_forest` | Elvarázsolt Erdő | fa-rétegek, hold, köd | szentjánosbogarak | inda | 5. szint |
| `cosmic_symphony` | Kozmikus Szimfónia | spirálgalaxis, pályagyűrűk | ködszikrák | pálya | 10. szint |
| `arcane_manuscript` | Titkos Kézirat | kottasorok, lebegő hangjegyek | tinta | tintacirkalom | első stabil darab |
| `golden_cathedral` | Arany Katedrális | gótikus ívek, rózsaablak, fénysugarak | aranypor | gótikus | 20. szint |
| `sacred_resonance` | Szent Rezonancia | orgonasípok, lándzsaablakok | fényszemcsék | lándzsaív | első előadásra kész darab |

Szabályok:
- A **szemantikus színek** (ütemállapotok, átkötések) világtól függetlenek — a jelentés mindenhol ugyanaz.
- Új világ = új `WorldStyle` a `Worlds`-ben + `Unlockable` a domainben (feloldási szabállyal) +
  név a stringtáblában. A régi kulcsokat a `LEGACY_THEME_KEYS` alias-tábla vezeti át.
- Világos módban a `WorldStyle.light()` pergamenszerű felületet ad a világ akcentusaival;
  a köd ott halványabb (intenzitás × 0,45).

---

## 3. Vizuális költségvetés: `Fx`

Minden effekt **előbb megkérdezi** a `Rt.fx`-et. Feloldás (`Fx.resolve`):

| Szint | motion | részecske | csillagsűrűség | parallaxis | csillogás | dőlés | képkocka |
|---|---|---|---|---|---|---|---|
| CINEMATIC | ✔ | 64 | 1,0 | ✔ | ✔ | ✔ | 16 ms |
| BALANCED | ✔ | 22 | 0,7 | ✔ | – | ✔ | 33 ms |
| CALM | – | 0 | 0,45 | – | – | – | statikus |

- Akkumulátorkímélő mód + „csökkentés akkumulátorkímélőn” beállítás → CALM (`batteryReduced`).
- Rendszerszintű animációkikapcsolás (`ANIMATOR_DURATION_SCALE = 0`) vagy az app „animációk”
  kapcsolója → minden mozgás, csillogás, dőlés és parallaxis kikapcsol, a látvány statikus marad.
- **Minden intenzív animáció kikapcsolható vagy csökkenthető** — új effektet csak úgy szabad
  felvenni, hogy mindhárom szinten definiált a viselkedése.

## 4. Idő és mozgás: egyetlen kozmikus óra

- `LocalCosmicClock.current.time` (`State<Float>`, másodperc) az egész app egyetlen ambient
  időforrása. Csak `RESUMED` életciklusban és `fx.motion` mellett ketyeg, `fx.frameMs` szerint
  korlátozva.
- **Csak rajzoló lambdában olvasd** (`drawBehind`, `drawWithCache { onDrawBehind { … } }`,
  `Canvas`, `graphicsLayer { … }`) → az óra csak újrarajzolást okoz, újrakomponálást soha.
- Tilos: `rememberInfiniteTransition` ambient díszítésre, `LaunchedEffect` + `while(true)`
  állapotfrissítés. Véges, eseményhez kötött animáció (`Animatable`, `animate*AsState`) rendben van,
  de `fx.motion == false` esetén azonnal a végállapotba ugorjon.
- Parallaxis: `TrackParallax(listState | gridState | scrollState)` a görgethető tartalomban; a
  háttér rétegei 2–10%-os mélységgel követik.

## 5. Háttér: `CosmosBackdrop`

```kotlin
CosmosBackdrop(Modifier.fillMaxSize(), intensity = 1f, scene = true) { /* tartalom */ }
```
Rétegek alulról: égbolt-gradiens → procedurális köd (domain-warped fBm, háttérszálon,
negyed felbontásban, `LruCache`-ben) → három csillagréteg (`drawPoints`, csoportos villódzás)
→ hőscsillagok (`heroFlare`) → világjelenet (geometria `drawWithCache`-ben) → fénysugarak
(`BlendMode.Plus`) → részecskék → vignetta. Intenzitás < 1 csökkenti a jelenetet tartalmas
képernyőkön; `scene = false` olvasásközpontú képernyőkhöz (szerkesztő, beállítások).

## 6. Díszítő primitívek

- `RelicShape(corner)` — homorú, ékkőcsiszolású sarkok: minden panel és kártya alapformája.
- `CrestShape(point)` — megnyújtott hatszög: elsődleges gombok, szint-címer.
- `Modifier.ornateFrame(world, dark, corner, accent, emphasis, ornaments)` — dupla aranyozott
  szegély + világfüggő sarokdísz (csillagfiligrán, sárgaréz szegecs, inda, pálya, tintacirkalom,
  gótikus, lándzsaív). Emphasis: 0 = halk, 1 = normál, 2 = kiemelt (fénylő).
- `OrnateDivider`, `metalBrush(world, dark, …)` (fémes gradiens szövegre és szegélyre),
  `emblemGlyph` (kis címerjelek), `heroFlare` (csillag diffrakciós tüskékkel).

## 7. Tipográfia

- **Cinzel** (monumentális): képernyőcímek (`MonumentalStyle`), számjegyek (`NumeralStyle`),
  kártyacímek. Kiskapitális, ritkított „eyebrow” feliratok szakaszfejlécekhez.
- Törzsszöveg: az app sans betűcsaládja, kontraszt ≥ 4,5:1 minden világban, sötét és világos módban.
- Minden szöveg magyarul és angolul is elfér 360 dp szélességen 1,3× betűmérettel (`FitText`,
  tördelés, `maxLines` + ellipszis csak másodlagos szövegen).

## 8. Teljesítményszabályok

1. Geometria `drawWithCache`-ben vagy `remember(adat)`-ban; nincs allokáció a rajzolási ciklusban.
2. Sok pont → `drawPoints` csoportosítva szín/alfa szerint; csillagképeknél LOD (hosszú
   daraboknál ütemcsoportok), felső korlát a csillagszámra.
3. Drága raszterek (köd, kártyaművészet) háttérszálon, gyorsítótárban; a fő szálon csak rajzolás.
4. Ambient mozgás csak a kozmikus órából; háttérbe kerülve semmi sem ketyeg.
5. Animált előnézetből egyszerre csak egy fut (pl. világgaléria: a fókuszált).

## 9. Jogi és etikai alapelvek a Zenei felfedezésben

Részletek: [`IMSLP_NOTES.md`](IMSLP_NOTES.md). Röviden:
- Csak az IMSLP nyilvános MediaWiki API-ját (`api.php`) és a dokumentált listázó API-t használjuk;
  `Special:` oldalakat, fájlokat és kottákat **soha nem töltünk le automatikusan**. A kotta
  megnyitása = az IMSLP műoldalának megnyitása böngészőben (ott érvényes az IMSLP licenc- és
  jogi tájékoztatása).
- ≥ 2 s a kérések között, gyorsítótár, azonosító User-Agent személyes adat nélkül; csak a
  keresőkifejezés megy ki, és csak ha a felhasználó engedélyezte az online keresést.
- A közkincs-jelzés a zeneszerző halálozási évén alapuló **tájékoztató becslés** régiónként
  (EU, Kanada, USA); kiadások és átiratok saját jogvédelem alatt állhatnak.
- Minden becsült érték (nehézség, átirhatóság, népszerűség, hossz, ütemszám) egyértelműen
  jelölt; a közösségi nehézségi szint (IMSLP Difficulty Project) forrásmegjelöléssel szerepel.

---

## 10. Komponenskészlet (`ui/components`)

| Komponens | Mire való | Megjegyzés |
|---|---|---|
| `RelicPanel`, `LayeredCard` | minden tartalmi panel | `RelicShape`, üveges mélység; ≥ 6 dp kiemelésnél sarokdísz |
| `MonumentalHeader`, `ScreenTitle`, `DetailTopBar` | képernyőcímek | Cinzel + `metalBrush`, `TitleFlourish` alatta; medál vissza-gomb |
| `MetalText`, `EyebrowLine` | fémbetűs feliratok, vésett kiskapitális címkék | a világ emblémájával |
| `GlowButton`, `GhostButton`, `RtChip`, `IconCircleButton`, `MedallionIcon` | műveletek | `CrestShape` aranyozott gomb; fénysöprés csak `fx.shimmer` mellett |
| `OrnateTabRow` | szegmentált választó | ékkőcsiszolású aktív fül |
| `DifficultyGems(stars, estimate)` | nehézség 1–5 | `estimate = true` → üreges kövek („≈ becslés”) |
| `XpBar`, `LevelEmblem` | haladás | óravezérelt fényáram, rúnagyűrű; CALM-ban statikus |
| `Modifier.shimmerSweep`, `Modifier.glowPulse` | díszítő mozgás | maguktól tiszteletben tartják az `Fx`-et |
| `GameBackground` | képernyőháttér | = `CosmosBackdrop` (a régi API megmaradt) |
| Asztrális dokk (`AppNavigation`) | fő navigáció | lebegő üveg, aranyozott perem, kiválasztott elem = izzó drágakő; `testTag("astral_dock")` |

Képernyőváltás: előre „mélységi warp” (áttűnés + enyhe skála, ≤ 340 ms), vissza fordítva,
fő fülek között áttűnés; CALM-ban 140 ms-os áttűnés, kikapcsolt animációnál nincs átmenet.

## 11. Az univerzum (`ui/universe`, `feature/home`, `feature/universe`)

- **Elrendezés** – `UniverseLayoutEngine` (tiszta számítás, háttérszálon): minden darab egy
  `UConstellation`; csillag (`UStar`) = ütem vagy hosszú daraboknál ütemcsoport (LOD, csillagszám-
  korlát darabonként és összesen); `UBridge` = átkötés két szomszédos csillag között; a forma a
  zeneszerző+cím magjából determinisztikus, a méret az ütemszámból, a szín a korszakból, a hely a
  galaxisban a korszak-régióból és a frissességből jön. Archivált darab: távoli, halvány.
- **Fény = valódi állapot** – el nem kezdett ütem: halvány por; elkezdett: parázs; megtanult:
  csillag; stabil: fényes csillag; előadásra kész: sugárzó, diffrakciós tüskékkel. Stabil átkötés =
  fényhíd. Kész/előadásra kész darab: kozmikus aura. A mai gyakorlás üstököscsóvát húz.
- **Rajzolás** – `UniverseRenderer` + `UCamera`; `UniverseCanvas` (kezdőlap hősnézet, lassú
  sodródás + parallaxis), `ExplorerCamera` + `Modifier.explorerGestures` (pásztázás, csípő-zoom,
  lendület, dupla koppintás, „repülés” egy csillagképhez), `ConstellationMini` (egy darab
  csillagképe kerek „ablakban”), `ConstellationPanel` (koppintás után: cím, haladás, ritkaság,
  műveletek).
- **Nyitány** – `UniverseIntro`: hidegindításkor a csillagképek sorban kigyúlnak (≤ 1,6 s),
  koppintással átugorható, folyamatonként egyszer, CALM-ban és kikapcsolt animációnál nincs.

## 12. Legendás kártyák (`ui/cards`)

- **Szerződés** (stabil API): `CardSpec`, `Piece.cardSpec()`, `CardSize`,
  `LegendaryCard(spec, rarity, modifier, size, interactive, onClick)`,
  `CardRarityTransition(spec, from, to, …, onFinished)`.
- **Művészet** – `ArtRecipe.of(spec)` + `CardArtRenderer`: korszakonként saját képi nyelv
  (középkor: illuminált neumák; reneszánsz: polifón fonat; barokk: orgonahomlokzat, fúgaspirál;
  klasszikus: oszlopcsarnok; romantika: holdfényes katedrális; modern: üvegablak-geometria;
  kortárs: hullámmezők), három mélységi rétegben, háttérszálon festve, méret+mag szerinti
  `LruCache`-ben. A vászon mérete mindig korlátos (min. 1×1, felső korlát), sosem a korlátlan
  constraintből.
- **Ritkasági keretek** (`RarityStyles`): Common – vésett ezüst; Rare – zafírberakás;
  Epic – ametiszt, rúnák; Legendary – arany filigrán; Mythic – irizáló kozmikus perem köddel.
  Hologramos söprés (dőlés + óra), prizmatikus törés a peremen, 3D dőlés (`CardTilt`, húzásra,
  `fx.tilt` mellett finom magától ringás). El nem nyert kártya: lepecsételt, halvány sziluett.
- **Ritkaság csak valódi haladásból** – `Collection.cardRarity(piece, performed, bridging)`.

## 13. Jutalom, ceremóniák, Flow

- `SessionRewardScreen` + `RewardCeremony`: szakaszok csak valódi tartalommal (`SessionReport`):
  elsötétülés → XP-számláló részecskékkel → frissen megtanult ütemek csillagként gyúlnak →
  előtte/utána összevetés → kártya ritkasági átalakulása (`CardRarityTransition`) →
  szintlépés (`LevelCrest`) → trófeák (`TrophyPedestal`), mérföldkő (`MilestoneSeal`).
  Koppintás = következő szakasz, „Kihagyás” = összegzés. CALM: minden egyszerre, halk áttűnéssel.
- Hang és haptika (`SoundFx`, `Haptics`): procedurálisan szintetizált, csak a beállítások szerint.
- Flow: filmszerű minimalizmus — egy lassan lélegző fény, ami a megjelölt ütemekkel fényesedik;
  semmi zavaró elem.

## 14. Zenei felfedezés (UI: `feature/musicdiscovery`, `ui/discovery`)

- **Motor** (`core/domain/.../discovery`): `CatalogCodec` (beépített katalógus), `ImslpParser`
  (api.php JSON + műoldal-wikitext + zeneszerző-kategória), `DifficultyEstimator`,
  `TranscriptionEstimator`, `PopularityEstimator`, `EraGuess`, `InstrumentationClassifier`,
  `CopyrightRules`, `TasteProfiler` (repertoár + visszajelzés, időbeli lecsengéssel),
  `MusicRecommender` (polcok, indoklás, diverzitás, napi rotáció).
- **Adat** (`core/data/.../discovery`): `ImslpClient` (csak api.php, ≥ 2 s, egyhetes cache,
  személyes adat nélküli User-Agent), `DiscoveryRepository` implementálja a `MusicDiscoveryApi`-t;
  DB v3: `pieces.sourceUrl`, `discovery_feedback`; mentés v3 (a régi mentések betölthetők).
- **UI**: forgó `Astrolabe` fejléc, „A nap kincse” (`SealedTreasure`, koppintásra feltörő pecsét),
  polcok (`DiscoveryWorkCard`), részletpanel (`WorkDetailPanel`: indoklás, átírhatóság,
  nehézség forrással, közkincs-jelzés régiónként, „Kotta megnyitása az IMSLP-n”, „Hozzáadás a
  repertoárhoz”, tetszik / nem nekem), keresés szűrőkkel és opcionális élő IMSLP-kereséssel,
  „Zenei iránytű” (átlátható ízlésprofil, szint kézi beállítása, tanultak törlése),
  `SourcesNote` (forrásmegjelölés és jogi megjegyzés).

## 15. Új képernyő vagy effekt felvétele — ellenőrzőlista

1. Csak `ui/cosmos` + `ui/components` primitívekből építkezz; új primitívet ott vegyél fel, KDoc-kal.
2. Az ambient időt a kozmikus órából, rajzoló lambdában olvasd; véges animációknál
   `fx.motion == false` → azonnali végállapot.
3. Mindhárom `VisualQuality` szinten nézd meg; CALM = statikus.
4. Szövegek a `tools/strings/strings_v3_*.py` fájlokba (EN, HU), majd `bash tools/strings/update.sh`;
   ellenőrizd 360 dp-n, 1,3× betűvel, magyarul is.
5. Robolectric-képernyőkép-teszt (`app/src/test/.../v3/`), determinisztikus állókép: animáció ki,
   adatbetöltés után valós idő pumpálása (`Thread.sleep` + `shadowOf(mainLooper).idle()`).
6. Kontraszt ≥ 4,5:1 minden világban sötét és világos módban; érintési célpont ≥ 48 dp.
7. Teljesítmény: nincs allokáció rajzolás közben, drága raszter háttérszálon és gyorsítótárban.

---

## 16. 4.0 — gyakorlás és intelligencia (implementációs szabályok)

| Terület | Domain (tiszta Kotlin, tesztelt) | Adat / UI |
|---|---|---|
| Láncolás | `practice/Chaining.kt`: `ChainPlanner.plan / effect / consolidation` | `feature/chain/ChainPracticeScreen.kt`, route `chain/{id}?from=&to=` |
| Visszatérési pont | `insight/Progressions.kt`: `ReturnPoints.of` | `InsightRepository.quickStart`, `feature/home/QuickStart.kt` |
| Célok | `Goals.status` | `AppSettings.dailyGoalMinutes / weeklyGoalDays`, Beállítások → Célok |
| Rekordok, összefoglalók | `Records`, `PeriodSummaries` | `feature/chronicle/ChronicleScreen.kt`, jutalom: `AppContainer.newRecords` |
| Asszisztens | `insight/Coach.kt`: `PracticeCoach.analyze` | `feature/coach/CoachScreen.kt` |
| Megosztás | – | `util/ShareImages.kt` (`ShareFormat`: 1080×1080 / 1350 / 1920) |

Szabályok, amelyeket új funkciónál is tartani kell:
1. **Haladás csak valódi eseményből.** A láncolás kizárólag teljesített lépés után ír
   (`ProgressCommand.RaiseBarsTo / SetTransitions`, csak emel), és stabil szintet csak a
   `Consolidation` (korábbi napon elért szint) enged. Ugyanaz a nap sosem stabilizál.
2. **Minden megfigyelés bizonyítékkal.** Az `Insight.evidence` a felhasználónak megjelenített
   számokat tartalmazza; a küszöbök a `PracticeCoach` konstansai. Kevés adatnál nincs insight
   (`habits == null`, nincs `PACE_UP`), nem pedig becslés.
3. **Nincs büntetés.** Cél, rekord és összefoglaló csak gyűlik vagy javul; a nem teljesített
   cél egyszerűen nem „teljesült”. Visszaeső teljesítményt nem jelzünk negatívan.
4. **Magyar szövegben nincs névelő szám előtt** („a 73.” / „az 5.” nem dönthető el
   fordításkor) – a kulcsok úgy vannak megfogalmazva, hogy nem kell.
5. **Stringkulcs csak kisbetűs lehet** (a `tools/strings` kódszkennere `[a-z0-9_]` kulcsokat
   ismer fel).
6. **Sűrű csillagképek**: csillagméret és fény a szomszédos csillagok képernyőn mért
   távolságához igazodik (univerzum: `UniverseRenderer` LOD, megosztás: `ShareImages`).
