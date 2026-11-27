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

<!-- A 10+ szakaszok (komponensek, univerzum, kártyák, jutalom, Flow, felfedezés UI, tesztelés)
     az integráció után kerülnek ide az egyes területek végleges API-jából. -->
