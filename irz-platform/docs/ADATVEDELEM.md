# Adatvédelem: teendők a működtetőnek

Ez a leírás segítség a felkészüléshez, nem jogi tanács. Éles indulás előtt érdemes adatvédelemben jártas szakemberrel átnézetni.

## Mit tud a program magától

- **Tájékoztatás**: a `/adatvedelem` oldal belépés nélkül is olvasható, magyarul és angolul, és azt írja le, amit a program ténylegesen tesz. A nevedet és az elérhetőségedet az `IRZ_CONTROLLER_NAME` és `IRZ_CONTROLLER_CONTACT` adja.
- **Elfogadás rögzítése**: csatlakozáskor a változat száma és az időpont mentődik.
- **Hozzáférés és hordozhatóság**: Beállítások › Minden adatom letöltése. ZIP-fájl, benne minden szöveg gépileg olvashatóan, minden kotta és felvétel.
- **Törlés**: Beállítások › Fiókom törlése, jelszóval megerősítve. Az adat azonnal törlődik, a mentésekből legkésőbb 14 nap múlva.
- **Helyesbítés**: a tanuló a saját adatait maga javítja.
- **Takarékosság**: nincs követés, hirdetés, külső betűkészlet vagy statisztika. Egyetlen süti van, a belépéshez.
- **Megőrzés**: a biztonsági napló egy év után törlődik.

## Amit neked kell megtenned

1. **Töltsd ki az adatkezelő nevét és elérhetőségét** a `.env` fájlban.
2. **Kösd meg az adatfeldolgozói szerződést** a tárhelyszolgáltatóval; ezt a legtöbb helyen a fiókodban lehet elfogadni. Válassz EU-s adatközpontot.
   Ha az IRZ a honlap részeként, az ingyenes csomagokon fut, három adatfeldolgozód van, és mindhármat meg kell nevezned:
   - **Cloudflare**: a honlap, a jelentkezések és üzenetek, a feltöltött fájlok és a napi mentések. A tár a világ több adatközpontjában tart másolatot, tehát nem csak az EU-ban.
   - **Render**: az IRZ szervere (a `render.yaml` Frankfurtot választ). Adatot nem tárol tartósan, de minden kérés áthalad rajta.
   - **Neon**: az IRZ adatbázisa. A projekt létrehozásakor válassz európai régiót, később nem módosítható.

   Mindhárom amerikai cég, ezért az EU-n kívüli adattovábbításról is szólj a tájékoztatóban.
3. **Vezess rövid adatkezelési nyilvántartást**: milyen adat, miért, meddig, ki fér hozzá. A tájékoztató szövege jó kiindulás.
4. **Kiskorú tanítványnál** 16 év alatt a szülő hozzájárulása kell. A csatlakozáskor ezt a jelölőnégyzet mondja ki, a szülő írásos nyilatkozatát te őrizd meg.
5. **Felvételek**: a hang- és videófelvétel személyes adat. Ha valahol be akarod mutatni, ahhoz külön hozzájárulás kell.
6. **A saját jegyzeteid** a tanítványról szintén az ő személyes adatai. A felületen nem látja őket, **de a „Minden adatom letöltése” fájlban megkapja**, mert a hozzáférési jog erre is kiterjed. Olyat írj, amit vállalsz.
7. **AI bekapcsolásakor** nézd meg a szolgáltató adatfeldolgozási feltételeit. A program a tanuló nevét, naplóját, felvételeit és üzeneteit nem küldi el, **de amit te a kérésbe beleírsz, az elmegy**. Ne írj bele nevet.
8. **Adatvédelmi incidens** (elveszett szerverhozzáférés, kiszivárgott mentés) esetén 72 órán belül a NAIH felé kell jelezni, ha kockázattal jár az érintettekre.

## Szerzői jog

A tananyagként feltöltött kotta és felvétel jogszerűsége a feltöltő felelőssége. Közkincs kiadást, saját átiratot vagy olyan anyagot használj, amelyre engedélyed van. Az anyagnál a „Forrás, kiadás” mező erre való, a „Menthető az eszközre” jelölést pedig csak ott kapcsold be, ahol szabad.
