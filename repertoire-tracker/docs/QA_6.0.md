# Repertoire Tracker 6.0 – belső minőségbiztosítási jelentés

Dátum: 2026-12-22 · Verzió: 6.0.0 (versionCode 9) · Ág: `claude/repertoire-tracker-android-omusb2`

A 6.0 tárgya: „Egy mű – négy nézőpont”. A koncepció: [IRZ_6.0.md](IRZ_6.0.md), a csomagformátum:
[IRZ_PACKAGE.md](IRZ_PACKAGE.md). Ez a jelentés csak azt állítja késznek, amit teszt, mérés vagy képernyőkép alátámaszt.

## Ellenőrzési alap

| Ellenőrzés | Eredmény |
|---|---|
| Domain egységtesztek | 169 / 169 zöld (köztük a nagy repertoár sebessége) |
| Adatréteg (Robolectric) | 64 / 64 zöld |
| App: UI-, folyamat- és képernyőkép-tesztek | 289 teszt. A teljes futásban 287 zöld, 2 piros; a két hiba javítása után az érintett osztályok 20 tesztje mind zöld, terhelt gépen is |
| Migráció 4 → 5 | egy valódi v4-es adatbázis minden sora változatlanul megmarad; a Room sémaellenőrzése átmegy (`MigrationV5Test`) |
| Mentés és visszaállítás | az új táblák is visszajönnek; a régi (v1–v4) mentések továbbra is betölthetők |
| Kottaolvasó | valódi MusicXML-, MXL- és MIDI-fájlokon (`CorpusTest`, ha a korpusz jelen van) és sérült fájlokon is |
| Kottakép (OpenSheetMusicDisplay) | asztali Chromiumban, az app saját oldalával: 31 ütemes dal 1,1 mp, 400 ütemes, sűrű orgonaletét 3,0 mp; minden ütem koppintható |
| Nagy repertoár (300 mű × 400 ütem, 1000 gondolat, 4000 kapcsolat) | tudásháló 25 ms, hidak 42 ms, atlasz elrendezése 0,8 mp (háttérszálon), fejlődéstérképek 33 ms, mai szál 30 ms, meghívások 84 ms |
| Megjelenés | sötét és világos mód, magyar és angol, 360–960 dp, 160%-os betű, kikapcsolt animáció (`LooksTest`) |

## Ami ebben a környezetben nem ellenőrizhető

- valódi telefon: képkockaidő, akkumulátor, hang, mikrofon;
- a kottakép a telefon saját WebView-jában. A tesztkörnyezetben nincs WebView, ezért ott a kotta
  helyett a tartalék hangjegyrács látszik (a képernyőképeken is);
- PDF-oldalak kirajzolása: a rendszer PDF-motorja csak eszközön fut;
- TalkBack-végigjárás.

## Talált és javított hibák

| Hiba | Hogyan derült ki | Javítás |
|---|---|---|
| **Régi hiba (5.x is):** Flow vagy Láncolás befejezésekor a képernyő visszaléphetett, mielőtt az összegzés elkészült; ilyenkor a jutalomképernyő elmaradt. A gyakorlás adatai ekkor is megmaradtak. | egy gyorsabb gépen a Flow-teszt következetesen elbukott | az összegzés a képernyőtől függetlenül végigfut, a képernyő megvárja (`theSummaryArrivesEvenIfTheScreenThatAskedForItCloses`) |
| A hallásgyakorlat egyetlen kérdés után véget ért, ha a mű valamelyik kérdésfajtára nem adott egyértelmű választ. | teszt | a kör a következő kérdésfajtával folytatódik |
| Mű, projekt vagy gondolat törlése után az app két szintet léphetett volna vissza. | átnézés | csak az éppen látható képernyő lép vissza |
| A mai szál saját elrendezése elveszett, ha közben a kezdőlapra léptél. | átnézés | az utolsó nyolc szál megmarad |
| Egy kész felvétel elveszett, ha a lapot mentés nélkül zártad be, vagy felvétel közben léptél vissza. | átnézés | a két másodpercnél hosszabb felvétel magától megmarad a mű felvételei között; törölni külön gombbal lehet (`aTakeIsKeptUnlessItIsThrownAway`) |
| Lassított felvétel szünet után lassú maradhatott, akkor is, ha közben visszaállítottad a teljes tempót. | átnézés | a lejátszó minden indításkor a kijelzett tempót kapja meg; **csak telefonon ellenőrizhető** |
| Nagy betűnél levágott feliratok (szintek neve, nézőpontok, tudásháló). | képernyőkép-átnézés | közös betűméret, kétsoros címkék |

A teljes futás két pirosa: egy `?: 0` időbélyeg-tartalék (`0L` lett belőle; a szabályt teszt őrzi), és a
Rest-Pause üres elemzésének tesztje, amely nem várta meg a háttérszálon érkező adatot (a teszt javult, az app nem változott).

## Önértékelés

| Terület | Pont | Miért nem több |
|---|---|---|
| Koncepció megvalósulása (12 pont) | 9 | az akkordfelismerő kérdéshez a kottában akkordjelnek kell lennie |
| Adatbiztonság | 9,5 | minden migrációt teszt véd; eszközös próba hiányzik |
| Kottakezelés | 8,5 | a WebView-t és a PDF-et csak telefon igazolhatja |
| Vizuális világ | 9 | széles képernyőn a tartalom nem kéthasábos |
| Teljesítmény | 8,5 | nincs eszközös mérés |
