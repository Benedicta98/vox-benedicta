# Repertoire Tracker 6.1 – belső minőségbiztosítási jelentés

Dátum: 2026-12-22 · Verzió: 6.1.0 (versionCode 10) · Ág: `claude/repertoire-tracker-android-omusb2`

A 6.1 tárgya a látvány: [WORLDS_6.1.md](WORLDS_6.1.md). Adatmodell, migráció és mentés nem változott a
6.0-hoz képest; egyetlen új beállítás van („Térbeli világ”).

## Ellenőrzési alap

| Ellenőrzés | Eredmény |
|---|---|
| Domain egységtesztek | 169 / 169 zöld |
| Adatréteg (Robolectric) | 64 / 64 zöld |
| App: UI-, folyamat-, motor- és képernyőkép-tesztek | 326 / 326 zöld egy teljes futásban. Utána két világ (erdő, kézirat) kapott még fákat és könyvtornyokat az oldalára; ezek után a 6.1-es csomag 37 tesztje, majd a sétálható sáv szűkítése után a világokat érintő 21 teszt futott újra, mind zöld |
| 3D-motor (`SpaceEngineTest`) | vetítés, takarás, sorrend, fények, napszak, kamera, falak, a világok minden lapja |
| Galaxis (`GalaxyTest`) | az ujj alatti pont döntve is a helyén marad; a biztosabb mű magasabban áll |
| Érmek (`MedalTest`, `RelicTest`) | hét forma minden oldalról zárt; a kézbe vett érem fordul és megáll |
| Séta (`WalkTest`) | körülnézés, lépés, napszak, elrejtett gombok; kikapcsolt 3D mellett magyarázat |
| Egy világ felépítése | 15–59 ms háttérszálon (felhőgépen mérve) |
| Egy kép kiszámítása | 0,3–1,0 ms, 3 500–19 200 csúcspont (felhőgépen, rajzolás nélkül) |

## Amit csak telefon mutathat meg

- a képkockasebesség, a melegedés és az akkumulátor (a motor a processzoron számol; a fenti idők egy
  felhőgépen mért értékek, nem telefoné);
- a lapok mögötti életlenség (Android 12-től) és a mozgásérzékelő;
- a kétujjas döntés és forgatás érzete, az érmek pörgetése.

Ha a kép akadozna: Beállítások → Vizuális élmény → „Kiegyensúlyozott” minőség, vagy a „Térbeli világ (3D)” kikapcsolása.

## Talált és javított hibák

| Hiba | Hogyan derült ki | Javítás |
|---|---|---|
| Visszafordulva hat világban csak üres égbolt látszott. | „mi van a látogató körül” képek | a csarnok a bejáratánál tükörképként folytatódik, átjárható (`lookingBackShowsTheOtherHalfOfTheWorld`) |
| Délután fél négykor a fény már félig éjszakai volt, és a séta „éjszakát” írt. | képernyőkép | a nappal reggeltől késő délutánig teljes (`theLightFollowsTheHour`) |
| A képréteg nélküli lapok némán kimaradtak a rajzból. | képernyőkép | teszt őrzi minden világ minden lapján (`everyFaceOfEveryWorldCanBeDrawn`) |
| Az érem jele tömör négyzetként jelent meg, és a hátsó perem áttűnt az előlapon. | képernyőkép | a jel nagy képből kicsinyítve kerül a fémre; a takart oldal ki sem számolódik (`theOtherSideNeverShowsThrough`) |
| Egymásra futó művek nevei a galaxisban. | képernyőkép | a feliratok kitérnek egymás elől, a zsúfoltak elhalványulnak |
| Világos módban a kezdőlap címe a végén elsötétült, a folytatáskártya csillagképe nem látszott. | képernyőkép | világos fém a cím végig, éjszakai ablak a csillagkép mögött |

## Önértékelés

| Terület | Pont | Miért nem több |
|---|---|---|
| Látvány, élő világ | 9 | a testek élei nincsenek élsimítva, a fény csúcspontonként számolódik |
| Térbeli mozgás | 9 | a lapok fordulása csak a fő fülek között van |
| Olvashatóság | 9 | nagyon világos nappali jelenet fölött a kis betű kontrasztja szűkebb |
| Teljesítmény | 8 | nincs eszközös mérés |
