# Repertoire Tracker 6.1: a világok térben

A 6.1 a látványról szól: a hét világ, a galaxis, a tudásháló, a mű csillagképe és az érmek valódi
térbeli testek lettek. Új engedély, új külső könyvtár és internet nem kell hozzá.

## 1. A motor

Saját, kis 3D-motor (`ui/space/`). Nem használ OpenGL-t: a testeket a processzor fordítja a
kamera felé, és a kész háromszögeket egyetlen hívással kapja meg a grafikus chip
(`Canvas.drawVertices`). Így a világ ugyanabban a rajzban él, mint a felület, és nem kell hozzá külön ablak.

| Rész | Feladata |
|---|---|
| `Mesh.kt` | testek építése: doboz, esztergált forma, cső, gömb, gyűrű, csúcsíves fal |
| `Atlas.kt` | minden felület egyetlen festett képen (kő, fa, könyvgerincek, kotta, üveg, bolygók) |
| `Frame.kt` | kamera, fények, köd, takarás, sorrend, rajzolás; minden memóriát egyszer foglal le |
| `Space.kt` | egy világ alapja: fényei, sétálható területe, a túlsó fele |
| `SpaceLayer.kt` | a kamera repülése, a világok elkészítése háttérszálon, a három legutóbbi megőrzése |
| `Medal.kt` | érmek: préselt fémtest zománccal, tükröződő fénnyel |

Android 10-től működik. Régebbi telefonon, Eco profilban vagy a kapcsoló kikapcsolásával az
5.0–6.0-s festett képek látszanak; az érmek is a korábbi rajzok.

## 2. A hét világ

| Világ | Amiben állsz | Ami él benne |
|---|---|---|
| Égi Archívum | kétszintes könyvtárcsarnok, rózsaablak | forgó armilláris gömb, szárnyaló könyvek, lapok |
| Éjféli Csillagvizsgáló | nyitott kupola távcsővel | mozgó bolygómodell, csillagok a kupola résében |
| Elvarázsolt Erdő | ösvény óriásfák között, kapu a tisztáson | szélben mozgó lomb, lepkék, szentjánosbogarak |
| Kozmikus Szimfónia | gyűrűs óriásbolygó mellett | keringő bolygók, kisbolygóöv, úszó kottasor |
| Arkán Kézirat | nyitott könyv lapjain | író toll, papírmadarak, lebegő iniciálék |
| Arany Katedrális | főhajó padokkal, oltárral | galambok, lengő mécses, színes fénysávok |
| Szent Rezonancia | orgona a karzat alatt | megszólaló sípok, hanggyűrűk |

- **A napszak valódi.** Hajnalban rózsás, nappal tiszta, alkonyatkor arany, éjjel holdfényes a fény.
- **Amit elértél, az világít.** A gyertyák, lámpásvirágok, mécsesek száma ugyanabból a valódi
  haladásból jön, mint eddig (`WorldLife`); minden befejezett mű csillagként lebeg a térben.
- **A fülek helyek.** Fülváltáskor a kamera a világ egy másik pontjára repül (1,7 mp), és közben a
  lapok úgy fordulnak el, mint egy szoba falai.
- **Séta a világban.** Világok → az aktív világ → „Séta”: húzással körülnézel, csippentéssel vagy
  dupla koppintással lépkedsz, a csúszkával átállítod a napszakot, vagy végigvezet a séta. Hátrafelé is
  van világ: hat csarnok a bejáratánál tükörképként folytatódik, és át lehet sétálni a túlsó felébe.

## 3. Galaxis, tudásháló, mű

- **A galaxis megdőlt.** Minél biztosabb egy mű, annál magasabban lebeg a korong fölött; az archivált
  művek alá süllyednek. Egy ujjal mozgatod, két ujjal döntöd és forgatod; egy gomb visz felülnézetbe.
- **Tudásháló:** a gondolatok a művek síkja fölött lebegnek, a szálak a térben futnak.
- **Egy mű csillagképe:** a komplexitási szintek egymás fölötti üvegkorongok, amelyek lassan forognak,
  és ujjal is körbeforgathatók.

## 4. Érmek

A megszerzett kitüntetés valódi test: hét különböző forma, a ritkaság féméből való perem, zománc,
kiemelkedő jel. A fém a saját dőlésétől függően tükrözi a fényt. A Trófeák → Kitüntetések lapon egy
érmet megérintve kézbe veheted: ujjal körbeforgatod, a hátán a rangja (csillagok) és a megszerzés napja áll.
Új éremnél pörögve emelkedik a talapzatra. A befejezett művek kártyái is ujjal fordíthatók.

## 5. Beállítások

| Beállítás | Hatása |
|---|---|
| Térbeli világ (3D) | kikapcsolva a festett képek és a rajzolt érmek látszanak |
| Látványminőség | Kiegyensúlyozott: kevesebb test, 30 fps; Magas: 60 fps; Ultra / Filmszerű: minden részlet, 120 fps-ig |
| Csökkentett mozgás | a kamera nem repül, a lapok nem fordulnak el, az érmek állnak |
| Mozgásérzékelő-parallaxis | a telefon döntésére a kamera kissé kihajol |

## 6. Olvashatóság

A szöveg mögött a világ visszahúzódik (`veilOf`): a kezdőlapon és a sétán teljes, listák mögött
halk, gyakorlás közben csak jelenlét. Android 12-től a lapok mögött finoman életlen is.
