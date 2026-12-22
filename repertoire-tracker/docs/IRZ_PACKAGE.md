# Az IRZ-csomag (1. verzió)

Nyílt, egyszerű formátum IRZ-tananyaghoz. Bármi előállíthatja: egy tetszőleges AI-rendszer, egy kottaszerkesztőből
exportált fájlcsomag vagy egy tanár szövegszerkesztője. A Repertoire Tracker egyiktől sem függ.

A csomag **JSON-szöveg**. Beadható

- beillesztve (a JSON körüli mondatok és a ` ``` ` keret nem zavarják),
- `.json` fájlként,
- vagy `.zip` archívumban, a hivatkozott fájlokkal együtt (a JSON neve tetszőleges).

Az app az importálás előtt mindig megmutatja, mit talált, és minden tétel kihagyható vagy átsorolható. Az ismeretlen mezőket figyelmen kívül hagyja.

## Példa

```json
{
  "format": "irz-package",
  "version": 1,
  "source": "ki vagy mi készítette",
  "work": { "composer": "J. S. Bach", "title": "Toccata und Fuge d-Moll", "bars": 143 },
  "sections": [
    { "name": "Toccata", "from": 1, "to": 30 }
  ],
  "levels": [
    { "id": "A", "name": "Négyszólamú váz", "description": "csak a harmóniák", "bars": 143 },
    { "id": "B", "name": "Dallam és basszus" }
  ],
  "materials": [
    { "title": "Váz", "role": "LEVEL_SCORE", "level": "A", "file": "vaz.musicxml" },
    { "title": "Harmóniai elemzés", "role": "ANALYSIS", "content": "# Elemzés\n\nAz **5–8. ütem** szekvencia." },
    { "title": "Felvétel", "role": "REFERENCE_RECORDING", "url": "https://…" }
  ],
  "knowledge": [
    { "type": "SEQUENCE", "name": "Kvintlépéses szekvencia", "pattern": "vi–ii–V–I", "bars": [5, 8] }
  ]
}
```

## Mezők

Az ütemszámok **1-től** számolnak, és a kezdő meg a záró ütem is beletartozik. Egyik felső szintű lista sem kötelező.

| Lista | Mezők |
|---|---|
| `sections` | `name`, `from`, `to` (vagy `bars`: `[5, 8]`, `"5-8"`), `note` |
| `levels` | `id` (erre hivatkozik az anyag), `name`, `description`, `bars`, `original` (igaz, ha ez maga az eredeti), `musicxml` (a teljes kotta szövegként is megadható itt) |
| `materials` | `title`, `role`, `level`, `perspective`, `format`, `note`, és **egy** a következőkből: `file` (út a ZIP-ben), `content` (szöveg vagy MusicXML), `base64`, `url` |
| `knowledge` | `type`, `name`, `pattern`, `description`, `bars` |

**A szintek száma szabad.** A lista az egyszerűbbtől halad az összetettebb felé; az eredeti művet nem kell szintként megadni.

`role`: `ORIGINAL_SCORE`, `LEVEL_SCORE`, `HARMONIC_REDUCTION`, `IMPROVISATION_MODEL`, `COMPOSITION_TASK`, `EAR_TRAINING`,
`REFERENCE_RECORDING`, `INTERPRETATION_GUIDE`, `OWN_RECORDING`, `ANALYSIS`, `OTHER` – vagy szabad szó („elemzés”, „redukció”), amelyet az app megpróbál besorolni.

`perspective`: `PLAY`, `COMPOSE`, `IMPROVISE`, `LISTEN` (elhagyható, a szerepből következik).

`type`: `HARMONIC_SCHEMA`, `CADENCE`, `SEQUENCE`, `MODULATION`, `FUGUE_SUBJECT`, `COUNTERPOINT`, `RHYTHM`, `MOTIVIC`, `FORM`, `INTERPRETATION`, `TECHNIQUE`.

A mezőnevek magyarul is olvashatók: `szintek`, `szakaszok`, `anyagok`, `feladatok`, `tudáselemek`, `név`, `cím`, `leírás`, `szerep`, `szint`, `fájl`, `tartalom`.

## Szövegek

A `content` egyszerű Markdown: címsorok, felsorolás, félkövér, dőlt. Az olyan kifejezések, mint a „12. ütem” vagy az „5–8. ütem”,
az appban koppinthatók, és a kottában arra a helyre visznek.

## Zenei hely

A szintek közti váltás az ütemszámon alapul. Ha egy szintnek más az ütemszáma, add meg a `bars` mezőt; az app ekkor
arányosan vált, és jelzi, hogy a hely közelítő.

## Kérés AI-rendszerhez

Az importáló lapon a „Kérés másolása” gomb az adott mű adataival (cím, ütemszám, szakaszok, meglévő szintek) kitöltött,
szolgáltatótól független kérést ad. Az app semmit sem küld el sehová: a szöveget te viszed át, és te hozod vissza a választ.
Az AI-válasz zenei állításait (harmóniák, ütemszámok) érdemes a kottával összevetni.
