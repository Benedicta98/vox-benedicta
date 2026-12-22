# Repertoire Tracker 6.1 – belső minőségbiztosítási jelentés

Dátum: 2026-12-22 · Verzió: 6.1.0 (versionCode 10) · Ág: `claude/repertoire-tracker-android-omusb2`

A 6.1 tárgya a látvány: [WORLDS_6.1.md](WORLDS_6.1.md). Adatmodell, migráció és mentés nem változott a
6.0-hoz képest; egyetlen új beállítás van („Térbeli világ”).

## Ellenőrzési alap

@TABLE@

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
