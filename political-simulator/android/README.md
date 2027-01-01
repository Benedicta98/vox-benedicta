# Android-csomag (APK)

A kész, egyfájlos oldalt (`dist/index.html`) egy kis Android-alkalmazás csomagolja be: teljes képernyős WebView, amely a játékot az eszközről szolgálja ki, hálózat nélkül. A csomag közvetlen telepítésre való (nem áruházi kiadás).

## Mit tud

- A játék ugyanaz, mint a böngészőben; a mentések és a beállítások az alkalmazás saját tárolójában maradnak meg (IndexedDB, localStorage).
- Hálózati engedélyt nem kér, és minden külső címet elutasít. A játék egyetlen hálózati kérése (a népességadatok nem kötelező frissítése) ezért itt sem fut le, ugyanúgy, mint a beágyazott oldalon.
- A Vissza gomb nem zárja be azonnal a futó játszmát: kétszer kell megnyomni.
- Legalább Android 8.0 kell hozzá (API 26); a megjelenítést a rendszer WebView-ja adja, ezért érdemes azt naprakészen tartani.

## Elkészítés

```
npm run build
APK_KEYSTORE=/biztos/hely/gps-sideload.jks npm run apk
```

Az eredmény: `dist/GlobalPoliticalSimulator-2.0.apk`. Gradle és hálózat nem kell hozzá, csak az Android SDK parancssori eszközei (`ANDROID_SDK_ROOT`, alapból `/opt/android-sdk`: egy `build-tools` és egy `platforms` mappa) és JDK 11 vagy újabb. A lépések: `aapt2` (erőforrások és csomag), `javac`, `d8`, `zipalign`, `apksigner`.

**Az aláírókulcs.** A megadott kulcstár, ha még nem létezik, az első építéskor jön létre (saját aláírású kulcs, jelszava `android`). Ugyanazzal a kulcstárral készült újabb csomag a telepítettet frissíti, a mentések megmaradnak. Más kulccsal aláírt csomag csak a régi eltávolítása után telepíthető, és az eltávolítás az alkalmazásban tárolt mentéseket is törli (előtte a Mentések képernyőn szövegként kivihetők). A kulcstárat ezért érdemes megőrizni; a tárolóba nem kerül be (`.gitignore`).

## Fájlok

| Fájl | Szerep |
|---|---|
| `AndroidManifest.xml` | az alkalmazás leírása: egy tevékenység, engedélyek nélkül |
| `src/app/gps/simulator/MainActivity.java` | a WebView beállítása; a játék betöltése közvetlenül a csomagból (`file:///android_asset/index.html`); minden más cím elutasítása; a Vissza gomb kezelése |
| `res/` | név, színek, ikon (saját rajz: `mkicon.cjs` készíti) |
| `build-apk.sh` | a csomag felépítése és aláírása |

## Amit nem tud

- Fájl letöltése az alkalmazásból (a stúdió műsorexportja) nem működik; a másolás gombja igen.
- Eszközön vagy emulátoron ebben a fejlesztőkörnyezetben nem volt kipróbálható (nincs emulátor); a csomag szerkezete és aláírása ellenőrzött, a betöltés módja (közvetlenül fájlból, telefonméretben, mentés és visszatöltés) Chromiumban kipróbált.
