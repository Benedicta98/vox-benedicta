# Pártprofilok, ideológiai változás és államrendszerek

A játék minden pártjának többdimenziós, időben változó politikai profilja van, minden szuverén országnak tíz intézményi mutatója, és ezekből számolt rezsimbesorolása. A változások a szimuláció állapotából következnek, játékos nélkül is, minden országban. A képernyő neve „Ideológia és rendszer” (az „Ország és külvilág” csoportban).

Kód: `src/polity/` (`dims.ts` fogalmak és besorolás, `seed.ts` kiinduló értékek, `regime.ts` intézményi dinamika és a többi ország pártjai, `ideology.ts` a játszott ország pártjai és politikusai, `view.ts` a felület adatai), `src/ui/s-ideo.ts` (képernyő).

## Mi adat és mi modell

| Elem | Eredet |
|---|---|
| Az országok tíz intézményi mutatója a kezdőnapon, és az 1990-től a kiinduló évig tartó idősor | **dokumentált:** V-Dem Country-Year v16 (2025-ig), 175 országra. 22 országra nincs adat: ott jelölt modellbecslés áll |
| A pártok kiinduló helye a gazdasági, az értékrendi és a nemzeti tengelyen, a demokratikus és a jogállami elkötelezettségük, a populizmusuk | **dokumentált**, ahol a V-Party v2 szakértői felmérése tartalmazza a pártot (a legutóbbi felmért választás, legfeljebb 2019): a mai magyar játékban a Fidesz–KDNP és a DK, a többi országban 352 párt |
| A radikalizmus, a szabadság–rend tengely, a kompromisszumkészség | **származtatott:** a felmérés tételeiből számolt érték |
| A pragmatizmus és a kormányzati ambíció; minden érték ott, ahol a felmérés nem tartalmazza a pártot | **becslés:** pártcsalád szerint (a Tisza, a Mi Hazánk és az MKKP a mai magyar játékban; 106 külföldi párt), ennek híján középérték körüli érték az ország intézményi szintjéhez igazítva (199 külföldi párt) |
| A rezsimtípus hat fokozata | **modellbesorolás** a tíz mutatóból; a V-Dem saját négyfokú besorolása mellette olvasható |
| Minden változás a kezdőnap után | **szimuláció** |

A felület minden értéknél jelzi az eredetét („felmérés”, „származtatott”, „becslés”), a forrást névvel és évvel, a becsléseket a térképen szaggatott szegéllyel. A V-Party 2019-ig tart: a felmért érték nem a párt mai állapota, hanem a legutóbbi felmért választásé; ezt a forrásmegjelölés éve mutatja.

**Források.** Coppedge, Michael et al. (2026): *V-Dem Country-Year Dataset v16.* Varieties of Democracy (V-Dem) Project. Lindberg, Staffan I. et al. (2022): *Varieties of Party Identity and Organization (V-Party) Dataset V2.* Varieties of Democracy (V-Dem) Project. Mindkettő a `vdeminstitute/vdemdata` csomagból, CC BY-SA 4.0 licenccel. A játék adatfájljai (`data/world/vdem.json`, `data/world/vparty.json`) ezekből a `tools/data/vdem.py` programmal készülnek, és ugyanezen licenc alatt állnak.

**Valós személyek.** A program valós személyhez nem rendel sem jellemvonást, sem egyéni ideológiai álláspontot: a valós politikus a játékban a pártja hivatalos irányvonalát képviseli, pártelnökként nem húzza el a pártot, és áramlat sem szerveződik köré. A felület áramlat élén csak kitalált, a pártban ma is tevékeny szereplőt nevez meg (a kezdőnapi áramlatoknak a valós adatokból felépített pártokban nincs megnevezett vezetőjük). Személyiségprofilja és saját álláspontja csak kitalált szereplőnek van. A „politikai befolyás” a játékbeli tisztségből és ismertségből számolt érték, nem a személy értékelése. A valós személy távozásáról a krónika oka és a hír is csak a tényt közli („távozott a tisztségből”, „államfő lett”, „megbízatása lejárt”), megnevezett indok, életkor és minősítés nélkül, szimulált eseményként jelölve; ha a játékos egy valós párt élére lép, a korábbi elnökről a program csak a távozást rögzíti. Valós személy a hírekben és a döntési helyzetekben sem szólal meg: a szöveg nem tulajdonít neki idézetet, véleményt, szándékot vagy indokot, nem minősíti és nem rangsorolja a szereplését, és az életkorát sem közli. A döntése a tisztségé, nem a nevéé („A pénzügyminiszter döntése: …”, „A Tisza elnökének döntése: …”), a vita pedig a tárcák vagy a pártok között zajlik; a nevét csak semleges tény mellett írja ki (megválasztották, hivatalba lépett, tisztséget tölt be, távozott). Minden ilyen szöveg végén ott áll: „(Szimulált esemény.)”; a kitalált szereplők továbbra is név szerint döntenek és megszólalhatnak.

## A pártok profilja

Tizenegy dimenzió, mind 0 és 100 közötti modellskála:

| Dimenzió | 0 | 100 |
|---|---|---|
| Gazdaság | baloldali | jobboldali |
| Társadalmi értékrend | progresszív | konzervatív |
| Szabadság és rend | libertárius | autoriter |
| Nemzet és világ | internacionalista | nacionalista |
| Demokratikus elkötelezettség | gyenge | erős |
| Jogállami (intézményi) elkötelezettség | gyenge | erős |
| Radikalizmus | mérsékelt | radikális |
| Populizmus | alacsony | magas |
| Kompromisszumkészség | alacsony | magas |
| Pragmatizmus | elvhű | gyakorlatias |
| Kormányzati ambíció | alacsony | magas |

A profilból a program semleges modellcímkét képez (például „mérsékelt jobbközép”); ez nem a párt önmeghatározása, és a felület így is jelöli.

### A profil hatása a döntésekre

- **Koalíció** (`src/politics/formation.ts`): a közelség és az alkukészség növeli, a távolság csökkenti a hajlandóságot; a demokratikusan elkötelezett párt elutasítja a rendszerellenes partnert, amíg van más többség.
- **Kormányprogram és törvényjavaslatok** (`src/gov/agenda.ts`): a párt az irányához illő szakpolitikai lépéseket választja (baloldali vagy jobboldali, szabadelvű vagy rendpárti, nyitott vagy szuverenista); az intézményeket érintő lépéseknél a jogállami és a demokratikus elkötelezettség dönt.
- **Szavazás** (`src/gov/parliament.ts`): az alkukész ellenzéki párt könnyebben támogat kormányjavaslatot, a radikális nehezebben.
- **Intézmények** (`regime.ts`): a kormányoldal elkötelezettsége a mandátumaival súlyozva dönti el, hogy a kormány gyengíti vagy helyreállítja-e az intézményeket.
- **Választók** (`ideology.ts`, `src/society/model.ts`): a párt elmozdulása a kezdőnaphoz képest közelíti vagy távolítja a választói csoportokat; a radikalizálódás elégedett csoportban taszít, mélyen elégedetlenben vonz; a populizmus válságban erősít.

## Ideológiai változás

A játszott ország pártjainak profilja havonta mozog. A mozgás okai (`ideology.ts`, `regime.ts`):

1. **Vezetőváltás.** Az új pártelnök, ha kitalált szereplő, idővel a saját álláspontja felé húzza a pártot; a húzás ereje a befolyásától és a párt egységétől függ.
2. **Áramlatok.** Megosztott pártban a vonal az áramlatok súlyozott közepe felé csúszik. Akinek az irányába mozdul a párt, az hűségesebb lesz; akitől távolodik, az elfordul.
3. **Új áramlat.** Válságban lévő vagy vesztes pártban áramlat szerveződhet egy befolyásos, a párt vonalától eltérő álláspontú kitalált politikus körül.
4. **Kormányzás.** A kormányzás gyakorlatiasabbá és visszafogottabb hangúvá tesz. Gyenge ellensúlyok mellett a kormánypárt elkötelezettsége a fennálló rendszer szintje felé kopik (a jogállamilag elkötelezett párté lassabban); a kényelmes többségű, erősen populista kormánypárt egyre kevésbé fogadja el a korlátokat, válságban gyorsabban. Megosztott hatalom vagy szűk többség mellett a populizmus kopik.
5. **Ellenzéki lét, válság és nyugalom.** Az ellenzéki pártok stílusa (radikalizmus, populizmus) a válság *változását* követi egy lassan igazodó megszokott szinthez képest: romló helyzetben élesedik, javulóban szelídül; a gyakorlatias párt kevésbé mozdul. Működő demokráciában az ellenzéki párt elkötelezettsége visszaépül a saját korábbi szintjére; egyenlőtlen versenyben a tartósan ellenzékben lévő, nem szélsőséges párt a tisztességes verseny híve lesz; a szélsőségbe sodródó párt elkötelezettsége kopik. Nyolc évnél hosszabb ellenzéki lét után a kormányra törő, gyakorlatias párt a közép felé mozdul, az elvhű párt radikalizálódhat. Nemzetközi feszültség a nemzeti irányú pártokat tovább tolja.
6. **Választási eredmény.** Minden párt a saját eredményére válaszol. Vereség után a kormányra törő, gyakorlatias, egységes párt a közép felé mozdul; az elvhű, radikális vagy megosztott párt a saját tábora felé. Egyik irány sem kötelező, és a válasz csak egyértelmű eredménynél indul el.
7. **A választói közép követése.** A kormányra törő, gyakorlatias ellenzéki párt lassan igazodik.
8. **Szakadás, egyesülés, alapítás.** A kiváló párt a szülőpárt elkötelezettségét örökli, az irányát a kiváló áramlat, illetve az alapító adja. Szülőpárt nélküli új szerveződés elkötelezettsége az ország intézményi szintjéből és az alapító jelleméből jön; a radikális vagy erősen populista alapítás gyengébbről indul.

A többi ország pártjainak profilja ugyanezekre válaszol (választási eredmény, válság, kormányzati szerep, a verseny tisztasága), és ott is személyek állnak a pártok élén: elnökök, vezető politikusok és áramlatok, lásd a „Szereplők a többi országban” szakaszt. A választói modell ott egyszerűbb, mint a játszott országban.

Minden érdemi elmozdulás naplóba kerül az okával együtt (a párt lapján: „Változások és okaik”), a profil évenkénti állapota pedig megőrződik (a többi országban kétévente).

## Politikusok

A kitalált szereplők nyolc jellemzője: ambíció, lojalitás, karizma, szakmai kompetencia, integritás, tárgyalókészség, vezetői képesség, politikai befolyás. Saját álláspontjuk van a négy fő tengelyen, amely eltérhet a pártjukétól, és lassan követi a párt mozgását (a hűségeseké gyorsabban). A párton belüli pályájuk a játék korábbi mechanikáira épül: platformot vezethetnek, kihívhatják a pártelnököt, kiléphetnek, pártot alapíthatnak; ezekre mostantól az álláspontjuk és az áramlatuk is hat.

## Szereplők a többi országban

A játszott országon kívül is személyek vezetik a pártokat, az áramlatokat, a kormányt és az államot (`src/polity/elite.ts`). A játszott országban továbbra is a fenti, teljes modell fut.

**Kik a szereplők.**
- Valós személy csak a kezdőnapon dokumentált kormány- és államfő (név, tisztség, a hivatal kezdete, születési év a Wikidata-kivonatból). Jellemvonást, saját álláspontot és pártállást a program nem rendel hozzájuk (a forrás a pártállásukat nem tartalmazza), ezért párt nélkül szerepelnek. Velük egyetlen szimulált esemény történhet: „távozott hivatalából (szimulált esemény)”, és a távozás mellett ok csak a három megengedett mondat egyike lehet: „távozott a tisztségből”, „megbízatása lejárt”, „államfő lett” (az utóbbi csak a játszott országban fordul elő). Dokumentált nyilvános álláspontot jelenleg egyetlen valós személyhez sem tölt be a program (`stanceOfReal` üres); ha lesz ilyen forrás, ide köthető be.
- Minden más szereplő kitalált, és a szövegek így jelölik („kitalált szereplő”). Pártonként egy elnök, két–öt vezető politikus és egy–három áramlat van (a derékhad, és a nagyobb pártokban a párt legjellegzetesebb tengelyén eltérő szárnyak), az áramlatok élén a párt kitalált politikusai állnak. A kitalált szereplőnek hét jellemzője (ambíció, lojalitás, karizma, szakmai kompetencia, integritás, tárgyalókészség, vezetői képesség), saját álláspontja a négy fő tengelyen, saját hangja (radikalizmus, populizmus) és saját demokratikus, illetve jogállami elkötelezettsége van.
- A nevek az ország névkészletéből származnak, egy országon belül nem ismétlődnek, és ismert valós személy nevét nem kaphatják. Ugyanaz a véletlenmag ugyanazokat a szereplőket adja, más mag másokat. Régi mentésben a réteg betöltéskor pótlódik, ugyanazzal az eredménnyel, mintha a kezdőnapon jött volna létre.
- A gyűjtőpártoknak („Egyéb”, „Függetlenek”) és a pártrendszer adatai nélküli országok helykitöltő tömbjeinek („Kormányzó erők”, „Egyéb erők”; 35 ország) nincs elnökük és áramlatuk: ott csak a dokumentált tisztségviselők és a kormányváltáskor hivatalba lépő kitalált kormányfő szerepel.

**Gyűjtősor: ami nem párt.** A pártok listájában van olyan sor, amely nem párt, hanem maradék: az adatforrás „egyéb” sora (sok kis párt együtt), a független vagy párton kívüli képviselők sora, és a pártadat nélküli 35 országban az „Egyéb erők”. Az egész program egyetlen meghatározást használ rá (`src/world/residual.ts`); a sort az országok felépítése jelöli meg, a régi mentésekben az azonosítója és a neve alapján ismeri fel a program.
- A rá adott szavazat és a mandátuma számít, de a gyűjtősor soha nem kormányoz: nem kérhető fel kormányalakításra, nem lép koalícióba, nem nyer választást, nem ad elnököt vagy államfőt, és nincs elnöke, profilja, áramlata. Ez a játszott országban és a többi országban egyformán érvényes. Ha a gyűjtősoré a legtöbb mandátum, a legerősebb párt alakít (szükség esetén kisebbségi) kormányt.
- Ahol csak a „Kormányzó erők” és az „Egyéb erők” sora van, ott a kormányzó tömb az egyetlen kormányképes erő, amíg új párt nem születik.
- Valódi párt a meglévő folyamatokon át lesz belőle. A függetlenek és az „Egyéb erők” szavazói egyik szervezett párthoz sem tartoznak, ezért egy új párt mindannyiukat megszólíthatja; az „egyéb” sor mögött kis pártok saját tábora áll, ezért ott csak a sor méretével növekvő hányaduk számít párt nélkülinek. Minél nagyobb a párt nélküli szavazók aránya, annál nagyobb az új párt esélye (a többi országban a pártrendszer megújulása: `renewal.ts`, a játszott országban az új mozgalmak folyamata: `events/kinds.ts`), és a szavazóinak egy része innen érkezik. Ahol nincs valódi verseny (zárt rendszer, katonai vezetés, állampárt), ott a többi országban új párt csak politikai megnyitáskor alakul.

**Mi történik velük.** Minden esély az állapotból számolt érték; a véletlen csak a kimenetek között dönt, és minden esemény okai ugyanebből az állapotból származnak.
1. *Az elnök húzása.* Az elnök a saját álláspontja, hangja és elkötelezettsége felé húzza a pártját: erősebben, ha nagy a tekintélye (karizma, vezetői képesség, választási mérleg) és egységes a párt; a megbízatása első két évében többszörös erővel, és még erősebben, ha vereség vagy tartós visszaesés után kapott felhatalmazást az irányváltásra. A hang gyorsan változik az elnökkel, a program ugyanilyen ütemben, a demokratikus és jogállami elkötelezettség feleolyan gyorsan. Két év után az elnök hangja is alkalmazkodik a pártja hangulatához (az ambiciózusé gyorsabban, az elveihez ragaszkodóé lassabban). A párt naplójában az ok: „a pártelnök irányvonala”.
2. *Áramlatok.* Az áramlat hűsége attól függ, mennyire esik egybe az iránya az elnökével, mennyit esett a párt a csúcsához képest, kormányon van-e, és mennyire jó tárgyaló az elnök. Megosztott pártot (60/100 alatti egység) az áramlatok a saját súlypontjuk felé visznek. Vesztes vagy megosztott pártban a vonaltól eltérő, ambiciózus politikus körül új áramlat szerveződhet.
3. *Elnökválasztás.* Világos vereség vagy a kormány elvesztése után az elnök lemondhat, vagy kihívója akad; az esély a vereség súlyából, az ismételt vereségből, az elnök tekintélyéből és a párt egységéből adódik. Választástól függetlenül is lehet kihívás: tartós visszaesés, megosztottság, hosszú hivatali idő, hosszú ellenzéki lét és ambiciózus vetélytárs együtt adja az esélyét. A jelöltek a párt legambiciózusabb vezető politikusai (és az elnök, ha nem mondott le). A testület két szempont között súlyoz: a tagság súlypontja (az áramlatok súlyával számolt közép, a párt saját irányában valamivel kijjebb; mély elégedetlenség idején élesebb hanggal) és a választhatóság (közelség ahhoz, ahová a párt szavazói távoztak, ennek híján a választói középhez). Az elvhű pártban az első, a gyakorlatias, kormányra törő pártban a második számít többet; ehhez jön a karizma, a vezetői képesség, az ismertség és a jelölt saját áramlatának súlya. Rögzített irány nincs: hogy a párt mérséklődik vagy élesebb hangra vált, az a győztes személyéből következik. Ahol a vereség után elnököt választ a párt, a korábbi személytelen válasz (6. pont fent) helyébe ez lép; ahol nincs elnökválasztás, a személytelen válasz marad.
4. *Szakadás, átlépés, beolvadás.* A hűségét vesztett, elég nagy áramlat a vezetője mögött kiválhat: az új párt az áramlat irányát és a támogatottság egy részét viszi magával, a szülőpárt elkötelezettségét örökli, elnöke az áramlat vezetője. Kis pártból, illetve a bejutási küszöb alatti várható támogatottsággal ritkán válik ki áramlat. A sérelmet hordozó, kevéssé lojális politikus átléphet a hozzá közelebb álló pártba. A szimulációban alakult, képviselet nélkül maradt, 3% alatti párt beolvadhat a hozzá legközelebb állóba, vagy megszűnhet. A szimulációban frissen megjelenő pártnak alapítója van, és a párt az ő irányát veszi fel.
5. *Pályák.* A kitalált szereplők öregszenek; 58 év fölött növekvő eséllyel visszavonulnak, ahogy az is, aki alulmaradt a párt vezetéséért folyó versenyben. Helyükre új vezető politikusok lépnek. Valós személyről a program sem életkorra, sem egészségre utaló eseményt nem készít, és ilyet nem is állít: a dokumentált kormányfő távozásának a választáson, a pártelnökváltáson és a hatalmi fordulatokon kívüli esélye tisztségi szabály, a határidő nélküli tisztségek megüresedésének esélye pedig a dokumentált születési évből és a hivatali időből következik (mindkettő lásd alább). A szöveg mindkét esetben csak ennyi: „távozott hivatalából (szimulált esemény)”, az ok: „távozott a tisztségből”.
6. *Kormányfő és államfő.* Kormányváltáskor a kormány vezető pártjának elnöke lesz a kormányfő (nem új, véletlen név), és ugyanaz a személy marad, amíg hivatalban van; ha a kormány vezető pártja elnököt cserél, parlamentáris rendszerben az új elnök veszi át a kormányt. Az államfőválasztáson a pártok egy-egy vezető politikusukat jelölik; a közvetlen választáson a jelölt karizmája és kompetenciája korlátos mértékben számít. Az elnöki rendszer hivatalban lévő elnökének újraindulása a közhangulattól és a pártja támogatottságának alakulásától függ.
7. *A kormányfő személye számít.* A kitalált kormányfő saját elkötelezettsége és hangja beleszámít a kormányoldal mandátummal súlyozott értékébe (20–50%-os súllyal, a vezetői képességétől függően; elnöki rendszerben jobban), és innen hat az intézményi dinamikára. Ha az eltérés érdemi, a rendszerváltás okai között szövegesen megjelenik: „a kormányfő (név, kitalált szereplő) elkötelezettsége gyengébb a pártjáénál”. Valós kormányfőnél csak a pártok értékei számítanak.
8. *A pártelnök és a támogatottság.* Az elnök karizmája, kompetenciája és vezetői képessége korlátos (legfeljebb néhány százalékpontnyi), lassan érvényesülő többletet vagy hátrányt ad a pártjának; az új elnök kezdeti lendülete másfél év alatt elfogy, a hat évnél hosszabb vezetés kopik.

**A dokumentált tisztségviselők megbízatásának vége.** A kezdőnapon hivatalban lévő államfők és kormányfők nem maradhatnak korlátlan ideig.
- *Kikre vonatkozik az államfői szabály.* Minden országra, ahol az államfőt a parlament vagy a nép választja, az ország köztársaság, és a tisztségtáblában (`data/people/world.json`) szerepel a hivatalba lépés napja. A kezdőnapon ez a saját országmodullal nem rendelkező országok közül 133: 53, ahol a parlament választ (ebből 9-ben az államfő vezeti a kormányt is), és 80, ahol a nép (41-ben az elnök maga a kormányfő). Külön személyként 83 valós államfő tartozik ide; a korábbi leírás 84 országot említett, abba Irán is beleszámított, ahol a legfőbb vallási vezetőt nem választják. (A kilenc választott államfőjű országmodul a saját szabályát követi.)
- *Meddig szól.* A megbízatás a dokumentált hivatalba lépés évfordulóin újul meg, ahogy az országmoduloknál; aki több ciklusa van hivatalban, annak a most futó ciklusa a hivatalba lépésétől számítva ér véget. Ezért a lejáratok szétszóródnak: a 133-ból egy hónapra legfeljebb hét esik. A megbízatás vége és a megkezdett ciklusok száma **becslés**: a valódi választási naptár ettől eltérhet, és a korlátot újraindító alkotmánymódosításokat a számítás nem ismeri. Korábbi ciklusnak csak az államfői időszak számít: egy korábbi miniszterelnökség más elnök alatt nem (ahol az elnök maga a kormányfő, ott a forrás kormányfői sorai is az elnökséget mutatják). A dokumentált ügyvezető államfő megbízatása a hivatalba lépésétől három hónapra szól (ha ez a kezdőnapig letelt, de a forrás szerint még hivatalban van, a kezdőnaptól számított három hónapra), és versengő rendszerben nem újul meg: a végén a tisztséget rendesen betöltik (modellfeltevés).
- *A megbízatás hossza és a megbízatások megengedett száma* országonként forrásból származik: az angol Wikipédia „List of political term limits” szócikkének államfői oszlopából (másodlagos forrás, amely az egyes alkotmányokra hivatkozik; a felhasznált változat azonosítója 1390978808, kelte 2026. december 11.; `data/world/head-terms.json`, készíti a `tools/data/head-terms.mjs`, a fájl a szócikk eredeti szövegét is megőrzi). A 194 besorolt ország közül 100-ban két megbízatás a korlát, 22-ben egy (ide tartoznak azok is, ahol a hivatalban lévő nem követheti közvetlenül önmagát, például Chile, Costa Rica, Uruguay, Svájc), 2-ben három (Kiribati, Kongói Köztársaság), 70-ben nincs korlát vagy nincs megbízatási idő (örökletes és átmeneti tisztségek, illetve korlát nélküli újraválaszthatóság, például Olaszország, India, Izland). A megbízatás hosszát a játék saját táblája adja, ennek híján ez a lista (30 országban tér el az általános öt évtől: például Örményország 7, Moldova 4, a Fidzsi-szigetek 3, Svájc 1 év, San Marino fél év). Ahol a lista nem ad adatot (Andorra, Palesztina, a Vatikán), és a szimulációban létrejött új államfői tisztségnél a játék általános szabálya érvényes: öt év, két megbízatás (modellfeltevés).
- *Mi történik a végén.* A parlament, félelnöki rendszerben a nép (két forduló) új államfőt választ, vagy – a megbízatások megengedett számáig – újabb megbízatást ad a hivatalban lévőnek. Elnöki rendszerben arról, hogy melyik oldal kormányoz, továbbra is az országos választás dönt; a megbízatás végén ugyanennek az oldalnak az új jelöltje lép hivatalba. A távozó valós államfőről a szöveg ennyi: „megbízatása lejárt”; az utód mindig kitalált szereplő.
- *Határidő nélküli tisztségek.* Ahol a tisztségnek nincs megbízatási ideje, vagy az nem köt (örökletes államfők; a zárt rendszerek vezetői; ahol nincs választott ház), a tisztség megüresedésének évi esélye a betöltő életkorából és a hivatalban töltött éveiből következik: 60 éves korig évi 0,4% és a hivatalban töltött évenként további 0,2 százalékpont, 70 évesen mintegy 3,5%, 78 évesen 10%, 89 éves kor felett 26%. A szabály a kitalált és a dokumentált személyekre ugyanaz; a dokumentált személy születési éve adat (Wikidata), ismeretlen születési évnél csak a hivatali idő számít (évi legfeljebb 9%). A szöveg az életkort és az esélyt nem említi, a dokumentált személy távozásának oka a megengedett semleges mondat, az okot (visszavonulás, lemondás, halál) a modell nem állítja. Alkotmányos monarchiában ez trónváltás: az utód kitalált szereplő, az elődjénél egy nemzedékkel fiatalabb (22–38 évvel, de nagykorú: modellfeltevés, ugyanaz, mint a játszott országban); közös koronánál (a brit uralkodó 15 országa) a székhelyen dől el, és a többi ország ugyanazt az uralkodót kapja. Zárt rendszerben a hatalmi kör utódlási folyamata indul el (rendezett utódlás vagy utódlási válság). A korábbi szabály csak a hivatali idővel számolt, ezért a ma idős dokumentált uralkodók és vezetők közül világonként mintegy húsz még 30 év múlva is hivatalban volt.
- *Kivételek.* Nincs megbízatási határidő (a fenti szabály érvényes): örökletes államfőnél (45 ország, köztük az adatok szerint Barbados és Afganisztán), a teokratikus Iránban, valamint ahol a kezdőnapi adat nem nevez meg államfőt (Bissau-Guinea, Haiti, Laosz, Koszovó, Palesztina, Dél-Szudán, Svájc, Csád). A választás elmarad, és a megbízatás évente meghosszabbodik ott, ahol nincs választott ház vagy katonai vezetés kormányoz, mert ott a vezető kör dönt; a kezdőnapon ez 15 ország: Banglades, Eritrea, Észak-Korea, Guinea, Jemen, Kína, Kuba, Líbia, Mali, Mianmar, Niger, Szíria, Szomália, Szudán, Vietnám. Zárt rendszerben, ahol van választott ház (a kezdőnapon 15 ország, köztük Oroszország, Belarusz, Egyiptom, Ruanda, Üzbegisztán), a szavazásnak nincs tétje: a megbízatás folytatódik, a megbízatások száma itt nem korlát, és a hivatalban lévő sorsáról a hatalmi kör modellje dönt. A naptár tehát zárt rendszerben nem vált vezetőt: a vezetőváltás ott a rendszer állapotából következik (a vezetés szorítása, válság, tiltakozó mozgósítás, a hatalmi kör megosztottsága). A nyilvántartás sora ilyenkor a rendszerről szól („a választásnak nem volt tétje (zárt rendszer): a megbízatás folytatódik”), a személyről semmit nem állít. A dokumentált ügyvezető államfőre zárt rendszerben ugyanez érvényes.
- *Ismert korlát.* A megbízatási korlát megkerülését (a korlátot eltörlő vagy újraindító alkotmánymódosítást) a modell a versengő rendszerekben nem szimulálja: ott a korlát köt, a zárt rendszerekben pedig nem. A valóságban ez a lépés az önkényuralom kiépülésének egyik jellemző útja; a beépítése a rezsimdinamika következő szakaszának feladata.
- *Törés után.* Ha az államfőnek egy megsemmisített választás vagy rendkívüli jogrend miatt kell távoznia, az utód a saját első megbízatását tölti, a jelölő pártja a kormányoldal vezető pártja, a ciklus vége pedig marad.
- *Kormányfők.* A dokumentált kormányfő a választáson, a pártelnökváltáson és a hatalmi fordulatokon kívül is távozhat: ennek évi esélye parlamentáris rendszerben 13,7%, félelnökiben 26,7%, elnöki rendszerben (ahol az elnök mellett külön kormányfő van) 8,9%. Ez a tisztség szabálya, nem a személyé: egyetlen bemenete a kormányforma, a hivatali idő és a párt támogatottsága nem számít bele. Az értékek a tisztségtábla 2017 és 2026 közötti kilépési rátái és a szimuláció által más úton előállított kilépések különbségei (a két tábla: TESZTEREDMENYEK.md). A szabály a 2-es rezsimtípusig (hibrid rendszer) érvényes; felette a kormányfő sorsáról a hatalmi kör modellje dönt. Az utód a kormány vezető pártjának elnöke.
- *A játszott ország.* A magyar kormányfő tisztségére ugyanez az évi 13,7% érvényes, havonta mérve (itt a versengő, 3-as típusú rendszerben is, mert a játszott országban a hatalmi kör modellje nem fut). Az utód mindig kitalált politikus a kormányt vezető pártból; ha a pártnak nincs ilyen politikusa, új szereplő lép elő. A játékos karaktere csak akkor kerülhet így a kormány élére, ha ő a párt elnöke.

Minden ország szereplőinek van krónikája (a legutóbbi nyolc esemény az okokkal), és minden szereplőnek pályája (pártelnök lett, áramlatot szervezett, pártot váltott, kormányfő lett, visszavonult). A felület számára a `src/polity/view.ts` adja az adatokat: `elitesOf`, `lightFactions`, `careerOf`, `eliteLog`, `eliteStats`.

## Az országok intézményi mutatói

| Mutató | V-Dem-változó |
|---|---|
| Sajtószabadság | `v2x_freexp_altinf` |
| Bírói függetlenség | `v2x_jucon` |
| Választások tisztasága | `v2xel_frefair` |
| A parlament tényleges hatalma | `v2xlg_legcon` |
| Alkotmányos fékek és ellensúlyok | `v2x_liberal` |
| Civil társadalom | `v2xcs_ccsi` |
| Ellenzéki jogok | `v2x_frassoc_thick` |
| Polgári szabadságjogok | `v2x_civlib` |
| Korrupció (a magasabb rosszabb) | `v2x_corr` |
| Állami intézmények autonómiája | a `v2clrspct` és a `v2elembaut` változóból számolt érték |

### Rezsimtípus

A besorolás a tíz mutató együtteséből következik, nem a kormánypárt ideológiájából. Két összetett érték számít: a **verseny** (a választások tisztasága, az ellenzéki jogok és a sajtószabadság átlaga, a leggyengébb elemmel súlyozva) és a **korlátok** (bíróságok, parlament, fékek, intézményi autonómia, szabadságjogok átlaga).

| Rezsimtípus | Feltétel (0–100 skálán) |
|---|---|
| Liberális demokrácia | verseny ≥ 70, korlátok ≥ 74, fékek ≥ 80, és a választás, a sajtó, a bíróságok, az ellenzéki jogok, a szabadságjogok egyike sem 60 alatti |
| Választási demokrácia | verseny ≥ 56, választások ≥ 50, ellenzéki jogok ≥ 50 |
| Hibrid rendszer | verseny ≥ 40, választások ≥ 30 |
| Versengő autoriter rendszer | verseny ≥ 17, ellenzéki jogok ≥ 18, választások ≥ 10 |
| Totalitárius rendszer | verseny, civil társadalom, szabadságjogok és sajtó egyaránt a legalsó sávban |
| Autoriter diktatúra | minden más |

A küszöbök a V-Dem saját demokrácia–autokrácia határához illesztettek; a hat fokozat a program felosztása. A besorolás tehetetlen: a váltáshoz a határt kis ráhagyással és fél éven át át kell lépni (kétfokozatnyi ugrásnál azonnal vált). Ahol a végrehajtó hatalom nem választáson dől el (uralkodói kormányzás), a besorolás legfeljebb versengő autoriter lehet, amíg megnyitás vagy alkotmányreform nem történik.

A **demokrácia-index** a felületen ezek összesítése: a verseny 50, a korlátok 32, a civil társadalom 10, a korrupció hiánya 8 százalékos súllyal.

### Államforma, kormányforma, rezsimtípus: három külön változó

- **Államforma:** köztársaság, monarchia, teokratikus állam.
- **Kormányforma:** parlamentáris, elnöki, félelnöki, alkotmányos monarchia, abszolút uralkodói, egypártrendszer, teokratikus, átmeneti.
- **Rezsimtípus:** a fenti hat fokozat.

Egy monarchia lehet liberális demokrácia, egy köztársaság autoriter diktatúra. Az államforma is változhat:

- Ha a megnyitást **tömegmozgalom kényszeríti ki** ott, ahol addig az uralkodó vagy a vallási vezetés kormányzott, a régi államforma megszűnik, köztársaság jön létre.
- **Felülről indított megnyitásnál** az uralkodó marad, a kormányzás alkotmányos keretek közé kerül (alkotmányos monarchia).
- **Alkotmányreform:** ahol a végrehajtó hatalom nem választott, de a verseny a mutatók szerint már szabad, és a választott kormányoldal elkötelezett, a reformot nem az idő hozza el, hanem a nyomás: tiltakozó mozgósítás, tartós elégedetlenség, utódlás utáni enyhülés. Tartós nyomás mellett (erős tiltakozásnál nagyjából három év alatt) a kormány a parlamentnek kezd felelni; nyomás nélkül a kérdés lekerül a napirendről. Az államforma marad, a besorolás plafonja megszűnik. Ebben a szabályban nincs véletlen.

## Intézményi dinamika

A tíz mutató havonta mozog (`regime.ts`). A mozgatórugók:

1. **A kormányoldal és az intézmények.** Ha a kormányoldal kevesebb korlátot akar, mint amennyi van, gyengíti az intézményeket; ha többet, helyreállítja őket. A szándék két mérce szerint számít: a kiinduló állapothoz képest (mennyivel elkötelezettebb vagy kevésbé elkötelezett annál a kormányzatnál, amely alatt a szint kialakult) és önmagában (milyen szintű korlátokat fogad el egyáltalán). A játszott országban a mutatók folyamatosan követik a kormányoldalt; a többi országban a szándék vitatott átalakításokban érvényesül (lásd lent).
2. **Ellenállás.** A működő bíróságok, a parlament, a fékek, a sajtó, a civil társadalom, az uniós tagság és a tiltakozó mozgósítás lassítja a leépítést, de nem zárja ki. A kisebbségben lévő kormányoldallal szemben a törvényhozás többsége is vétószereplő: annál erősebb, minél nagyobb az ellenzéki többség, és minél több valódi hatásköre van a törvényhozásnak.
3. **Civil társadalom:** a jogok szűkítése visszaszorítja, a szabadság lassan erősíti.
4. **Korrupció:** az ellenőrző intézmények (bíróságok, sajtó, intézményi autonómia) gyengülésével és a hosszú, megszakítás nélküli kormányzással nő, az erősödésükkel csökken; a játszott országban a korrupcióellenes szakpolitika is csökkenti.
5. **A játszott ország törvényei:** a bíróságokról és a közmédiáról szóló módosítás közvetlenül is hat.
6. **Mozgósítás:** a gyors leépülés és a válság tiltakozást vált ki, ha van, aki szervezze.
7. **Egyenlőtlen feltételek:** ahol a választás nem tiszta és a sajtó nem szabad, a hivatalban lévők előnyben vannak, a kormány hibái lassabban érnek el a választókhoz, és az elégedetlenséget kevésbé írják a kormány számlájára; szabad nyilvánosságban ezek a tagok nullák.

### Vitatott átalakítások (a többi országban)

A játszott országon kívül a kormányoldal szándéka nem alakul át egyenletes, havi sodródássá: a változás vitatott, nyitott kimenetelű politikai küzdelmekben megy végbe (`src/polity/contest.ts`). A korábbi, folyamatos képlet két hibát okozott: ugyanaz az ország minden játszmában ugyanazt az utat járta be, és a változás mindenütt lassú és egyenletes volt, holott a dokumentált múltban az intézmények a legtöbb országban alig mozdulnak, néhányban viszont néhány év alatt nagyot (lásd „Mércék”).

- **Átalakítás nélkül** a mutatók csak lassan szivárognak a kormányoldal szándéka felé.
- **Átalakítás indul**, ha a kormányoldal egy területen (igazságszolgáltatás és alkotmányos ellensúlyok; sajtó és civil szervezetek; választási szabályok; a végrehajtó hatalom ellensúlyai) érdemben mást akar a fennállónál. Az esély a szándék erejével arányos; hogy melyik területen, az is esély, nem előre eldöntött sorrend.
- **A kimenetel az erőviszonyokon múlik, de nem dől el előre.** A siker esélyét a mandátumarány, a kormányzás ideje, az intézmények ellenállása (bíróságok, törvényhozás, sajtó, civil társadalom), az uniós tagság és a tiltakozó mozgósítás adja. Az elbukott kísérletnek ára van (erősödő mozgósítás, romló megítélés), és a kormány azon a területen évekig nem próbálkozik újra.
- **Siker esetén** a terület mutatói gyorsan változnak: elvi alapállásból induló átalakításnál egy–két évig, hatalomféltő leépítésnél addig, amíg az állapot hordozza (lásd „Hatókör, konszolidáció, utóhatás”), de legfeljebb a kormány bukásáig.
- **Amihez nem kell reform.** A sajtó, a civil szervezetek és az ellenzék zaklatása, a jogok tiszteletben tartása és a választások lebonyolítása a kormány magatartásán múlik: kormányváltás után ezek maguktól, gyorsan rendeződnek – kivéve azt a területet, amelyet az előző kormány maga épített le (lásd lent, utóhatás).

**Hatalomféltő átalakítás.** A hivatalban lévő kormány akkor is tágíthatja a saját mozgásterét, ha az elvi alapállása nem tér el a kiinduló szinttől. A kísérlet havi esélyét (`regime.ts: attempt, monthly`) négy tényező szorzata adja: az elkötelezettség hiánya (ez a fő mozgató: az esély végig nő vele, 92/100 elkötelezettség felett nulla), a kormányoldal ereje, az alkalom (fenyegetettség, válság, új erőfölény) és az, hogy mennyi leépíthető van az e kormány által még elfogadott szint felett. Ahol alig van mit elvenni – versengő autoriter rendszerben –, ott a kísérlet ritka. Az intézményi ellenállás az esélyben nem szerepel, mert a kísérlet sikeréről dönt; kétszer számítva a demokráciákban alig indulna átalakítás. A havi esély telítődik: a legkedvezőtlenebb állapotban sem biztos az azonnali kezdet.

**Az elfogadott szint.** Minden kormányoldalnak van saját mércéje arra, mennyi korlátot tart elfogadhatónak (az elkötelezettségéből számolt szint). Hatalmi érdekből ennél kevesebbel is beéri (`contest.ts: accepts, yieldOf`): annál kevesebbel, minél gyengébben elkötelezett; minél nagyobb az erőfölénye az ellenállással szemben (négyzetesen); és minél inkább szorítja vereség vagy válság. Az utóbbi kettő elsősorban a választásokat üríti ki, a többi területet csak negyedrészben. Erős intézmények (magas ellenállás) mellett a saját mérce alatti engedmény nagy része nem érvényesül. A leépítés soha nem megy az elfogadott szint alá, ezért ugyanaz a szabály határon belül tartja a nagyrészt elkötelezett kormányokat, és mélyre viszi a gyengén elkötelezetteket.

**Hatókör, konszolidáció, utóhatás.** A dokumentált romlások szélesek és tovább tartanak: ha egy választási demokráciában egy terület két év alatt legalább negyedével romlik, a többi ennek 0,40-szeresével mozog vele, és három évvel egy 0,05-os esés után az index további 0,027-et veszít. Ezért:

- *Hatókör.* Az átalakítás a vezető területén teljes erővel hat, a többit havonta az állapotból számolt arányban éri el: leépítésnél az erőfölényből és az elkötelezettség gyengeségéből, reformnál a többség nagyságából és a mozgósításból. Erőfölény nélkül és erős elkötelezettségnél a leépítés nem terjed tovább. A bejegyzés megnevezi az elért területeket és az arányt.
- *Konszolidációs szakasz.* Csak megnyert küzdelem nyitja meg. Nincs előre kisorsolt hossza: addig tart, amíg van erőfölény, gyenge az elkötelezettség, és van még mit leépíteni. Közben újabb területekért is indulhat küzdelem; az elvesztett küzdelem lassítja, a kormányváltás lezárja.
- *Mélység mutatónként.* A választások esnek a legnagyobbat, a jogok a legkisebbet, a dokumentált arányok szerint (`DEEP_DOWN`, `DEEP_UP`).
- *Utóhatás.* Amit egy kormány leépített, az a távozása után legfeljebb öt évig csak a szivárgás ütemében áll helyre, hacsak reform vagy megnyitás újra meg nem nyitja a területet.
- *A hivatalban lévők előnye.* A választási verseny torzítása folytonosan nő azzal, amit a hivatalban lévő kormány maga bontott le; aki semmit nem bontott le, annak nincs ilyen előnye.

**Hatalmi lépések.** Az a gyengén elkötelezett kormány, amely már leépített, és vereség vagy válság előtt áll, elhalaszthatja a választást (rendkívüli jogrend), vagy az elveszített választást megsemmisítheti. Az esély simán függ a saját leépítés mértékétől, az elkötelezettségtől és a megmaradt ellenállástól: ha a kormány semmit nem bontott le, vagy az intézmények erősek, nulla. Ha a hatalom birtokosa ekkor valós személy, semleges bejegyzéssel távozik, és a kormányoldal kitalált politikusa veszi át a tisztséget: törés utáni rend élén a program valós személyt nem hagy. Ugyanez vonatkozik a választott államfői tisztség valós betöltőjére akkor is, ha a tisztség nem a hatalomé (parlamentáris köztársaság): ő is semleges bejegyzéssel távozik, az utódja kitalált, pártsemleges személy. Az örökletes uralkodó a helyén marad: a program nem talál ki lemondást, és az uralkodóról a törés kapcsán semmit sem állít.

**Kivívott intézmények.** A dokumentált adatokban nem mindegy, honnan érkezett egy ország a mostani besorolásába: a versengő autoriter rendszerek évente 3,8, 2,0, illetve 3,3%-ban zárulnak be (a váltás utáni 0–2., 3–7. és a későbbi években), ha alulról, és 11,1, 5,1, illetve 9,7%-ban, ha felülről érkeztek; a hibrid rendszereknél 4,9 / 6,1 / 4,5% áll 9,5 / 9,7 / 4,7%-kal szemben. A modellben ezért hibrid és versengő autoriter rendszerben a legutóbbi felfelé lépés után a leépítéssel szembeni ellenállás nagyobb, és ez az évekkel elhalványul (`regime.ts: hardWon`).

**Reformlendület.** A leépítés tükörképe: az a kormányoldal, amely a fennállónál erősebb korlátokat fogad el, reformba kezdhet. Az esélyt az elkötelezettsége, a fennálló szint és az általa elfogadott szint különbsége, a reformot követelő mozgósítás, az uniós csatlakozási folyamat és a hivatalba lépés utáni évek adják. Siker esetén a terület mutatói az elfogadott szint felé zárkóznak; vétószereplők megakaszthatják. Versengő autoriter és zárt rendszerben a siker esélye a rendszer korával csökken: a régi rendben kinevezett tisztségviselők és a rá szabott szabályok az évekkel megszilárdulnak.

Minden indulás és minden bukás naplózott esemény, számszerű okokkal és következményekkel. A szöveg országszintű: személyt nem nevez meg, valós szereplőnek nem tulajdonít szándékot. A játszott országban ez a mechanizmus nem működik: ott a törvényhozás a játék része, a mutatók a folyamatos képlet szerint követik a kormányoldalt.

**Mikor nyúl a kormány a rendhez?** Az esély egyik tényezőjében, az alkalomban négy tag adódik össze: a fenyegetettség (zuhanó támogatottság), a válság (amely rendkívüli lépésekre ad hivatkozási alapot, de csak akkor, ha a válságmutató 20/100 felett van), az új erőfölény (a játszma során hatalomra jutott kormány az első nyolc évben rendezkedik be), és – csak a játszma során hatalomra jutott kormányoknál – egy kis alapérték. A kezdőnapon már hivatalban lévő kormánynak nincs alapértéke: aki alatt a fennálló rend kialakult, az fenyegetés, tényleges válság vagy folyamatban lévő leépítés nélkül nem bontja tovább (a gyenge elkötelezettség azt jelenti, hogy nem állítana helyre korlátokat, nem azt, hogy az első adandó alkalommal tovább bont). Kivétel, ha a dokumentált idősor szerint a kezdőnap előtti öt évben éppen leépítés zajlott (a kilenc intézményi mutató átlaga legalább 6 ponttal csökkent): ott a folyamat a szimulációban sem áll meg magától. Ez nem találgatás: a kezdőév előtti öt év változása a V-Dem-idősorból jön (`seed.ts: vdemTrend`). Az átalakítás mélysége az elkötelezettségtől is függ: az erősen elkötelezett kormány ritka kísérlete kevesebbet vesz el, mint a gyengén elkötelezetté (`contest.ts: will`).

**Amit a kormány maga épített le, azt nem ő állítja helyre.** Azon a területen, ahol egy kormány hatalomféltő átalakítást hajtott végre, a helyreállítás szünetel, amíg ő van hivatalban; kormányváltáskor a tilalom megszűnik.

### A hatalmi kör: a nem demokratikus rendszerek belső dinamikája

Ahol a végrehajtó hatalom nem szabad és tisztességes versenyben dől el (hibrid, versengő autoriter, zárt és totalitárius rendszer, katonai vezetés, uralkodó által kinevezett kormány), ott a vezetés sorsa nem a választókon, hanem a hatalmi tömbökön múlik (`src/polity/court.ts`). A játszott országban ez a réteg nem fut.

**Tömbök.** Országonként három–öt tömb van: biztonsági szolgálatok, hadsereg, párt- és államapparátus, gazdasági elit és technokraták, vallási vezetés, uralkodóház, helyi és törzsi előkelők. Hogy melyek, az a rendszer jellegéből következik (katonai vezetés, vallási vezetésű rendszer, uralkodói kormányzás, állampárti rendszer, személyhez kötött elnöki hatalom, egyenlőtlen versenyben kormányzó választott hatalom). Minden tömbnek súlya, a hatalom birtokosához való hűsége és iránya van (keményvonalas … reformpárti), az élén pedig kitalált szereplő áll. A tömbök súlya, hűsége és iránya modellbecslés: nem forrásadat, és a felület is így jelöli.

**A vezetés szorítása.** Egyetlen 0–100-as érték hat összetevőből: a tömbök súlyozott hűsége, a gazdasági teljesítmény és a közhangulat, az állam stabilitása, a külső nyomás (háború, szankciók), a tiltakozó mozgósítás és a hivatali idő. A tömbök hűsége a teljesítménytől, az irányvonaltól, a félelemtől és a sérelemtől, a tömb vezetőjének jellemétől, a mozgósítástól, a külső nyomástól és a nyersanyagjáradékból osztható kegyektől függ.

**Társadalmi változás.** A részvétel iránti társadalmi igény lassan változó becslés: jövedelem (a nyersanyagjáradék nélkül), képzettség, városiasodás, technológiai szint, nyitottság, a munkaképes korúak aránya és a szomszédok rendszere alakítja; a tartós válság növeli, a megtorlás emléke és a jól teljesítő vezetés csökkenti. Mindkét irányba mozoghat.

**Folyamatok.** Mindegyik esélye az állapotból számolt érték; naptárhoz kötött fordulópont nincs.

| Folyamat | Mitől függ az esélye | Következmény |
|---|---|---|
| tiltakozási hullám | válságmutató, társadalmi igény, a megtorlás emléke, a civil társadalom mozgástere | mozgósítás; a vezetés válaszolni kényszerül |
| megtorlás | hű erőszakszervezet, szilárd szorítás, keményvonalas irány | a tiltakozás letörik, a jogok szűkülnek; gyenge vezetésnél visszaüthet |
| engedmények | gyenge szorítás, erős reformpárti tömbök | szabadabb sajtó és szervezkedés; a keményvonalas tömbök sérelme nő |
| megegyezéses átmenet | tartós patthelyzet a vezetés és a tiltakozók között, reformpárti tömbök, társadalmi igény; ahol a végrehajtó hatalomról választás dönt, az esély 0,22-szeres | a vezetés és az ellenzék megállapodik a szabad választásról; a régi vezetés az alapító választásig marad |
| tüntetések kikényszerítette megnyitás | több hónapja tartó nagy mozgósítás, gyenge szorítás, bizonytalan erőszakszervezet; ahol a végrehajtó hatalomról választás dönt, az esély 0,22-szeres | a vezetés távozik; uralkodói vagy vallási vezetésnél az államforma is megváltozhat |
| legitimációs válság nyomán megnyitás | mély elégedetlenség (36/100 alatt) megingott stabilitással (50/100 alatt), gyenge szorítás; ahol a végrehajtó hatalomról választás dönt, az esély 0,22-szeres | megnyitás, megegyezés vagy a vezetés távozása, a mozgósítástól és a reformpárti tömbök súlyától függően |
| palotaforradalom | nagy súlyú, hűtlen tömb gyenge vezetéssel szemben (monarchiában csak az uralkodóházon belül) | a rendszer marad, az irányvonal a győztes tömbét követi |
| meghiúsult hatalomátvétel | ugyanaz, de a kísérlet elbukik | a tömb élére új vezető kerül, a vezetés szigorít |
| tisztogatás | erős vezetés, hűtlen tömb | most félelem, később sérelem |
| hatalomkoncentráció | kollektív vezetés, szilárd helyzetű vezető | az intézmények mozgástere szűkül, a hatalom személyhez kötötté válik |
| felülről indított reform | reformpárti irányvonal, szilárd szorítás | havonta kis lépésekben javuló mutatók; a keményvonalas tömbök visszafordíthatják, a végén megnyitás következhet |
| szigorodó irányvonal | keményvonalas irány | havonta kis lépésekben romló mutatók (hibrid rendszerben is) |
| vezetőváltás | a vezető életkora és hivatali ideje (dokumentált vezetőnél a dokumentált születési évből; a szöveg az életkort nem említi); ismeretlen születési évnél csak a hivatali idő; intézményesített rendszerben a rendes váltás gyakoribb | az utód egy tömb éléről érkezik, az irányvonal az ő tömbjét követi (enyhülés, folytonosság vagy szigorítás) |
| utódlási válság | személyhez kötött hatalom, elfogadott utód nélkül | hónapokig tart; a vége keményvonalas megszilárdulás, kollektív vezetés, reformirány vagy összeomlás (katonai hatalomátvétel, megnyitás) |
| katonai hatalomátvétel | összeomlott stabilitás, hűtlen hadsereg | katonai vezetés; később visszaadhatja a hatalmat, vagy tartósan berendezkedik (ez csak kitalált vezető alatt következhet be) |
| felfüggesztett alkotmányos rend | hatalomátvétel vagy megsemmisített választás a szimulációban; a kezdőnapon szabály szerint, a dokumentált idősorból (a választások tisztasága most 0,03 alatt van, de tizenkét éven belül még legalább 0,12 volt; állampárti, abszolút és teokratikus rendre nem vonatkozik, és ott sem, ahol a játék keltezett tisztségadatai szerint az idősor utolsó éve után új kormányfő lépett hivatalba; egyszer, a kezdőnapon dől el). A visszatérés esélye a törés után fél évvel a legnagyobb, és az évekkel fogy; az ellenzéki jogok, a mozgósítás, az elégedetlenség, a gyenge szorítás és a világirányzat növeli | a törés előtti szintek nagyrészt visszaállnak, alapító választás jön; vagy – kitalált vezető alatt – a választás nélküli kormányzás állandósul, erősen korlátozott választásokkal |
| választás nyomás alatt | zárt rendszer, ahol az ellenzék szervezkedhet (ellenzéki jogok 0,12 felett; a küszöb közelében az esély elenyésző), de nincs valódi választás; válság, mozgósítás, társadalmi igény, gyenge szorítás; a rendszer korával ritkul; megtorlás utáni évben nincs | korlátozott többpárti választás: a vezetés marad, a feltételek egyenlőtlenek; többnyire versengő autoriter rendszer lesz belőle, uralkodói és vallási vezetésnél a kormány nem a kamarától függ |
| a megnyitás folytatódása | a megnyitás utáni három év; az átmenet politikai erőinek, a választás után az új kormánynak az elkötelezettsége és a szabadabb szinttől mért távolság | a sajtó, a civil társadalom, az ellenzéki jogok, a bíróságok, a parlament, a fékek és az autonómia tovább javul, alacsony szintről gyorsabban |
| átállás az ellenzékhez | versengő rendszer, hűtlen tömb, gyenge szorítás | a tömb vezetője az ellenzék egyik pártjához csatlakozik |
| kormányátalakítás | uralkodó által kinevezett kormány, elégedetlenség, ellenzéki többség a kamarában | biztonsági szelep, amely minden újabb alkalommal kevesebbet ér |

**Uralkodó által kinevezett kormány.** Ahol a kormányt nem a parlament adja, a választás a kamara összetételét változtatja meg, a kormányt nem: ellenzéki többség esetén sincs kormányváltás, az ellenzéki többség viszont nyomást jelent (reformkövetelés, kormányátalakítás). Az intézményi rendről itt nem a kormány pártjai döntenek, ezért ők nem is indítanak saját átalakítást; az irányt a hatalmi kör adja.

**Kapcsolat az intézményi küzdelemmel.** Amíg a vezetés felülről reformot visz, a kormányoldal nem indít ezzel ellentétes, hatalomféltő átalakítást, és a folyamatban lévő ilyen átalakítás lekerül a napirendről; szigorodó irányvonal alatt a reformlendület és a helyreállítás szünetel. Ugyanaz a vezetés dönt mindkettőről.

**Valós személyek.** A hatalom tényleges birtokosa a kezdőnapon gyakran dokumentált, valós személy. Róla a program semmit sem állít: nincs jellemvonása, nincs saját iránya, a távozása mellett csak a megengedett semleges ok áll (az esély a hivatali időből adódik; a hatalomátvételnél, a megsemmisített és az elhalasztott választásnál pedig a távozás a törés része, hogy az új rend élén ne valós személy álljon), és az eseményszövegek az országról és az intézményekről szólnak, nem a személyről. A tartós berendezkedés valós vezető alatt nem következhet be. A hatalmi tömbök élén soha nem áll valós személy, és valós személy a szimulációban nem kerülhet a hatalom élére.

**Választási csatorna.** Ahol a végrehajtó hatalomról – egyenlőtlen feltételek mellett is – valódi választás dönt (versengő autoriter rendszer választott kormánnyal), ott a tiltakozás többnyire a következő választásba csatornázódik: a kormányoldal támogatottsága a mozgósítással együtt fogy, az ellenzék áttörhet; az utcán megbuktatott kormány ritkább, mint a választás nélküli rendszerekben. Hibrid rendszerben a hatalmi körnek csak a szigorodó irányvonala, az átállás az ellenzékhez, a vezetőváltás és a kormányátalakítás működik: tiltakozási hullám, megtorlás, engedmény, kikényszerített váltás, megegyezés, palotaforradalom és felülről indított reform ott nincs, a fordulatot a választás és az intézményi küzdelem hozza. Ugyanaz a szorzó (0,22; az első változatokban 0,35) érvényes a tüntetésekkel kikényszerített váltásra, a legitimációs válságból születő megnyitásra és a patthelyzetből születő megegyezésre. (Az első változatban csak az elsőre vonatkozott: a másik kettő a választást tartó rendszerekben ugyanolyan eséllyel indult, mint a zártakban.)

A dokumentált adatok ezt a különbséget mutatják. A versengő autoriter rendszerekben a választások 15%-a hoz hatalomváltást, és a hatalomváltás után három évvel a rendszerek 58%-a feljebb lépett; hatalomváltás nélkül viszont három év alatt csak 8%. A szimulációban a választási hatalomváltás gyakorisága megfelelt ennek (17%), hatalomváltás nélkül viszont három év alatt a rendszerek 21%-a lépett feljebb, és a versengő autoriter rendszerből kilépő váltások 70%-a felfelé vezetett (dokumentált: 55%); a felfelé lépések 45%-át megnyitás, megegyezés vagy tüntetés előzte meg. A javítás után négy 25 éves futásban a kilépő váltások 58%-a vezet felfelé, hatalomváltás nélkül három év alatt 14% lép feljebb, a választási hatalomváltás gyakorisága 16%. A teljes sorozat számai a méréseknél szerepelnek.

### Elnökválasztás a többi országban

Elnöki rendszerben (ahol nincs külön országmodul) a végrehajtó hatalomról elnökválasztás dönt (`regime.ts: presidentialVote`). Ha egyik párt jelöltje mögött sincs többség, a két legerősebb között a többi párt szavazói döntenek: ki-ki ahhoz húz, amelyik közelebb áll hozzá (gazdasági, kulturális és nemzeti kérdésekben, valamint a demokratikus elkötelezettségben); a profil nélküli pártok szavazói az első forduló arányában oszlanak meg. Az egyenlőtlen feltételek a hatalom jelöltjét itt is segítik. A kimenetelben nincs külön sorsolás; a krónika megnevezi, mely pártok szavazói álltak a győztes mögé. Az elnök pártja kisebbségben lehet a törvényhozásban: ilyenkor az intézményi rendet a törvényhozás ellenében jóval nehezebben írja át.

**Fordulópontok.** Az esélyüket az állapot adja, nem naptár: katonai hatalomátvétel (tartósan összeomlott stabilitás mellett) és a polgári kormányzás visszaállítása; megnyitás legitimációs válságban; tömegtüntetések kikényszerítette megnyitás; megtorlás, ha a vezetés helyzete szilárd; utódlás hosszú uralom után (enyhülés, folytonosság vagy szigorítás); rendkívüli jogrend és elhalasztott választás gyengén elkötelezett, vereség előtt álló kormánynál, ha az intézmények nem állják útját; vitatott választás; ellenzéki áttörés egyenlőtlen feltételek mellett; megsemmisített választás (egyenlőtlen feltételek mellett elvesztett választás után a gyengén elkötelezett, ellensúlyok nélküli hatalom nem mindig adja át a kormányzást; az esély a kormányoldal elkötelezettségétől, az intézményi ellensúlyoktól, a mozgósítástól és a berendezkedés idejétől függ); alapító választás a megnyitás után; alkotmányreform.

**Következmények.** A rezsimváltás hat a befektetői bizalomra és a kockázati felárra, a stabilitásra, a demokráciákkal fenntartott viszonyra; ha egy uniós tagállam a demokráciák közül kikerül, az uniós intézmények jogállamisági vitát kezdenek. Minden váltás naplóbejegyzést kap az okaival (melyik mozgatórugó, mely mutatókat, mennyivel mozdította) és a következményeivel. A kormányoldalra visszavezetett ok azt a kormányt nevezi meg, amelyik alatt a változás történt: ha a leépítés nagyobb részét egy korábbi kormány végezte, a bejegyzés „korábbi kormány” megjelöléssel annak a pártjait írja.

**Világirányzat.** A megnyitások (nyomás alatt engedett választás, a felfüggesztett rend helyreállása) esélye a szimulált világ saját közelmúltját is követi: a világ átlagos demokráciaindexének hároméves elmozdulása szerint, a dokumentált esélyhányadossal (0,0099-es emelkedés mellett 1,69-szeres). Változatlan világban a hatás semleges. A szomszédok közvetlen hatása a dokumentált adatokban gyenge, ezért külön mechanizmusa nincs.

Előre megírt végkifejlet nincs: a szabályok minden országra ugyanazok, a kimenetel a kiinduló adatokból és a játszma menetéből jön.

### Stabilizációs program a tartósan magas inflációjú országokban

A gazdasági modellben a magas infláció önfenntartó: ahol a jegybank hitele elveszett, a várakozások a tényleges áremelkedést követik. Gazdaságpolitikai válasz nélkül a 15% feletti inflációval induló 17 ország (például Törökország, Argentína, Venezuela, Irán, Nigéria) 10–15 évig ugyanabban a válságban maradt, és ez a legtöbb futásban ugyanarra a politikai pályára vitte őket. A többi ország modelljében ezért stabilizációs program indulhat (`src/world/diplomacy.ts: stabilize`); a játszott országban a gazdaságpolitika továbbra is a kormány, illetve a játékos döntése.

| Tényező | Hatása |
|---|---|
| Szükség | az infláció mennyivel haladja meg a tartósan kezelhető szintet (15%, illetve a cél + 6 pont); e nélkül nincs program |
| Felhatalmazás | a hivatalba lépés, illetve a választás utáni két évben az indulás esélye 2,2-szeres; ingatag kormányzás mellett kisebb |
| Hitel | a program a közbizalommal arányos hitelt kap: ez a jegybanki hitelesség alsó korlátja (két év alatt épül fel), és ezzel arányos az árak közvetlen fékezése is |
| Ár | az elején keresletkiesés és visszaesés |
| Feladás | havi esély; nő, ha a közhangulat a program alatt romlik, mély a visszaesés, ingatag a kormányzás, vagy rossz hangulatban választás közeleg. Két év érdemi eredmény nélkül a program véget ér |
| Kudarc után | az árak újra megugranak, a hitel elvész, és a következő kísérletig tovább kell várni (1500 nap, siker után 900) |

A program elindulása, sikere és kudarca a krónikában okokkal szerepel („Stabilizációs program…”, „Sikeres stabilizáció…”, „Megbukott a stabilizációs program…”), országszinten, személy és párt megnevezése nélkül. A politikai hatás közvetett: a letört infláció javítja a közhangulatot, a kudarc rontja – ebből lesz a kormányok eltérő sorsa az egyes futásokban. Három 14 éves próbafutásban 12–13 program indult, ebből 4–7 sikerült és 5–9 bukott el.

### A polgári kormányzás összeomlása választási demokráciában és hibrid rendszerben

**A feltárt hiány.** A 2026. december 30-i mérési sorozat ellenőrzése megmutatta, hogy a szimulációban a katonai hatalomátvétel csak autoriter rendszert ért: három 25 éves futás 25 hatalomátvétele mind versengő autoriter, zárt vagy totalitárius rendszerben történt, választási demokráciában és hibrid rendszerben egy sem. A dokumentált 1990–2025-ös idősorban (V-Dem v16, a játék saját besorolásával) viszont éppen ez a két csoport omlik össze hirtelen: évente 1,15% eséllyel romlanak egy év alatt legalább két osztályt, a szimulációban ez 0,00–0,01% volt. A hiba oka szerkezeti: a kiváltó feltétel a teljesen összeomlott stabilitás (22/100 alatt) volt, amelyet ezek az országok a hónapok 0,2–0,8%-ában érnek el, a hatalmi kör teljes modellje pedig csak az autoriter rendszerekben fut. Emiatt a szimulált világból hiányzott a demokratikus visszaesés leggyakoribb dokumentált formája, és ez is hozzájárult ahhoz, hogy a világ hosszú távon egyirányban javult.

**Mérce** (a forrás mutatóiból a játék besorolásával számolt értékek; a megelőző év állapota szerint, 1920 országév, 22 eset):

| Állapot a megelőző évben | Hirtelen romlás esélye évente |
|---|---|
| Választási demokrácia / hibrid rendszer / együtt | 0,90% / 1,49% / 1,15% |
| A végrehajtó hatalom korlátai: alsó harmad (0,60 alatt) / középső / felső harmad (0,73 felett) | 2,07% / 1,41% / 0,14% |
| A választások tisztasága: alsó harmad (0,48 alatt) / középső / felső harmad (0,66 felett) | 2,03% / 1,21% / 0,30% |
| A besorolás kora: 5 évnél fiatalabb / 5–14 év / legalább 15 év | 1,78% / 0,89% / 0,25% |
| Korábbi összeomlás vagy zárt autokráciába esés óta: 10 éven belül / 10–24 éve / 1990 óta nem volt | 4,50% / 1,51% / 0,89% |
| Az ország mai egy főre jutó (névleges) GDP-je: 1500 dollár alatt / 1500–6000 / 6000–12 000 / 12 000 dollár felett | 3,09% / 0,84% / 1,30% / 0 eset 431 országévből |
| Liberális demokrácia; versengő autoriter rendszer; zárt autokrácia | 0,06%; 0; 0 (ezek legfeljebb egy osztályt romlanak egy év alatt) |

A 22 országév, ahol a forrás mutatói szerint a besorolás egy év alatt legalább két osztályt romlott: Algéria 1992, Banglades 2007, Bolívia 2020, Burkina Faso 2015 és 2022, Bissau-Guinea 2022 és 2024, Fidzsi-szigetek 2007, Gambia 1994, Haiti 2004, Jordánia 2000, Lesotho 1995, Libéria 2004, Líbia 2014, Mali 2012 és 2021, Niger 1996 és 2010, Palesztina 2008, Peru 1992, Thaiföld 2006, Tunézia 2022. A jövedelmi bontás közelítés: a mai egy főre jutó GDP-t használja, mert a kivonatban nincs jövedelmi idősor. A lista a mutatók változását rögzíti; azt, hogy az egyes években mi történt, a program nem állítja.

A kockázat két tényező szerinti bontása (a megelőző év állapota; a jövedelem a mai egy főre jutó, névleges GDP; zárójelben az országévek száma):

| Egy főre jutó GDP | Alkotmányos fékek és ellensúlyok 0,60 alatt | 0,60–0,73 | 0,73 felett |
|---|---|---|---|
| 1500 dollár alatt | 4,00% (125) | 5,66% (106) | 0 eset (125) |
| 1500–6000 dollár | 1,75% (286) | 0 eset (152) | 0,36% (280) |
| 6000–12 000 dollár | 2,22% (135) | 1,50% (133) | 0 eset (118) |
| 12 000 dollár felett | 0 eset (82) | 0 eset (177) | 0 eset (172) |

12 000 dollár alatt gyenge vagy közepes fékek mellett a kockázat évi 2,24% (21 eset 937 országévből), erős fékek mellett 0,19% (1 eset 523-ból). A legutóbbi törés (osztályváltás vagy összeomlás) óta eltelt idő hatása e kettő mellett mérsékelt: gyenge fékeknél öt éven belül 2,5%, tizenöt év után 1,6%. Az egyes cellákban kevés az eset, ezért a tábla nagyságrendet ad, nem pontos arányt.

**Mi változik egy ilyen évben.** A 23 dokumentált országévben (a fenti 22 és egy liberális demokrácia) a kimenet: választási demokráciából versengő autoriter rendszer 7, zárt autokrácia 3 esetben; hibrid rendszerből zárt autokrácia 12; liberális demokráciából hibrid rendszer 1 esetben. A mutatók az előző évi értékük ennyiszeresére változtak (alsó kvartilis / medián / felső kvartilis):

| Mutató | Szorzó |
|---|---|
| Választások tisztasága | 0,00 / 0,04 / 0,23 |
| Alkotmányos fékek és ellensúlyok | 0,65 / 0,81 / 0,93 |
| Ellenzéki jogok | 0,77 / 0,91 / 0,99 |
| A parlament tényleges hatalma | 0,77 / 0,98 / 1,00 |
| Bírói függetlenség | 0,85 / 0,96 / 1,03 |
| Sajtószabadság | 0,92 / 0,97 / 1,01 |
| Civil társadalom | 0,85 / 0,97 / 1,00 |
| Polgári szabadságjogok | 0,93 / 0,98 / 1,00 |

Egy ilyen év tehát mindenekelőtt a választott hatalom megszűnését jelenti; a többi intézmény egy év alatt keveset változik. (A kivonat a hiányzó értéket az előző évből viszi tovább, ezért a parlament ott is változatlannak látszhat, ahol feloszlatták.)

**Az első változat hibái.** A mechanizmus első változata (az előző átadásban) öt ponton tért el a mércétől; ezeket a mérés mutatta ki, és mind a modellben javítottam:

- *A hatalomátvétel hatása nem illett a dokumentált változáshoz.* A választások mutatóját csak a negyedére vitte le, a többi intézményt viszont a dokumentáltnál sokkal mélyebbre (például a fékeket 0,4-szeresre). A hibrid rendszerek így csak egy osztályt estek: 4837 országévből egyetlen hirtelen összeomlás sem volt. A szorzók most a dokumentált középértékek (lásd lent).
- *A kiváltó ok a stabilitás abszolút szintje volt (50/100 alatt).* A világmodellben a stabilitás az intézményi bizalomból következik, az pedig a jövedelemmel együtt mozog: a legszegényebb országok a hónapok 99–100%-ában „válságban” voltak, a gazdagabbak szinte soha. A feltétel ezért nem eseményt mért, hanem a jövedelmet számolta még egyszer. Négy 25 éves futás 39 eseményéből 22 a 3000 dollár alatti (vásárlóerő-paritásos) jövedelmű országokra jutott, Haitira hat, Madagaszkárra öt.
- *Összefüggő tényezők szorzata.* A „friss besorolás” (legfeljebb 1,75) és az „előzmény” (legfeljebb 7) ugyanazt a közelmúltbeli törést kétszer számolta: közvetlenül egy hatalomátvétel után a két szorzó együtt 12 volt, és az események ugyanazokban az országokban ismétlődtek.
- *A jövedelem mértékegysége.* A mérce névleges dollárban készült, a modell vásárlóerő-paritásos értékkel számolt (Albánia a mérce szerint 12 986, a modell szerint 22 661 dollár), így a közepes jövedelmű országok egy része tévesen a védett sávba került.
- *A stabilitás kezdőértéke nem illett a havi képlethez.* A kezdőértéket külön képlet adta (0,25 + 0,8 × bizalom), amely a havi képlet saját egyensúlyánál jellemzően 9 ponttal, a magas inflációjú országokban több mint 20 ponttal magasabb volt. A stabilitás ezért az első években minden országban lecsúszott (az országok mediánja három év alatt 70-ről 62-re, Törökország 62-ről 48-ra, Malajzia 79-ről 71-re), ami megingásnak látszott, és az összeomlások a játék elejére torlódtak (az egyik futásban 16-ból 12 az első hét évben). A kezdőérték most a havi képlet kezdőnapi célértéke, ugyanúgy, mint az elégedettségé (a medián az első három évben 62-ről 60-ra változik).

**A szabály** (`src/polity/regime.ts`: `fragile`; a kiváltás a világ havi lépésében, saját véletlenfolyamon). Liberális és választási demokráciában, valamint hibrid rendszerben a katonai hatalomátvétel havi esélye:

`0,0034 × válság × jövedelem × gyenge ellensúlyok × előzmény × a hadsereg hűsége` (legfeljebb 0,012)

| Tényező | Honnan jön | Érték |
|---|---|---|
| Válság | a szimuláció állapota: a stabilitás elmarad attól a szinttől, amely az intézményi bizalomból következik (0,22 + 0,72 × bizalom). A világmodellben ezt az elégedetlenség, a 15% feletti infláció és a háború okozza | (szint − stabilitás − 0,01) / 0,05, legfeljebb 1,5. Ha a stabilitás nincs legalább egy ponttal e szint alatt, az esély nulla |
| Jövedelem | egy főre jutó GDP a kezdőnap névleges dollárján, a szimulált reálnövekedéssel továbbvezetve, a szimulált világ mediánjövedelmének növekedéséhez viszonyítva (a tábla a mai országok egymáshoz képesti helyzetét írja le) | 1200 dollár alatt 2,2; 1600 és 10 000 dollár között 1; 14 000 dollárnál 0,1; 28 000 dollár felett 0,02 |
| Gyenge ellensúlyok | az alkotmányos fékek és a választások tisztasága közül a magasabb (az erősebbik véd) | 0,695 alatt 1; 0,75-nél 0,63; 0,8-nál 0,3; onnan 0,95-ig nullára fogy |
| Előzmény | a legutóbbi törés (osztályváltás vagy hatalomátvétel) óta eltelt évek; a kezdőnap előtti a forrás idősorából | 1 + 1,2 × e^(−évek / 7): közvetlenül utána 2,2; tíz év múlva 1,3; húsz év múlva 1,07 |
| A hadsereg hűsége | a hatalmi kör modelljéből, ahol van | 0,5 és 1,5 között |

A tényezők külön-külön mérsékeltek, mert a forrás kereszttáblája is ilyen: egyik sem dönt el egy országot. A 0,0034-es alapérték a dokumentált gyakorisághoz mért állandó, nem kvóta (korábban 0,007 volt; a gazdasági visszaesések és a világhoz mért jövedelem óta több a válsághónap): az események száma attól függ, hány ország kerül válságba, és milyenek az intézményei. A havi esély felső korlátja 0,012 (évente mintegy 13%): a dokumentált kereszttábla legmagasabb cellája évi 5,7%, ennek a kétszeresénél nagyobb egyedi esélyre nincs dokumentált alap. (Az első változat korlátja 0,03 volt, évente mintegy 30%. A tartós válságban induló, szegény, gyenge ellensúlyú országokban a szorzat hónapról hónapra ezen a korláton állt: a legszegényebb, gyenge fékű cellában a szimulált arány évi 6,12% volt a dokumentált 4,00% helyett. A mostani korláttal 3,40%.)

**Következmények.** A hadsereg köréből kikerülő, kitalált szereplő áll a kormány élére. A mutatók a dokumentált középértékek szerint változnak: az alkotmányos fékek 0,73-szorosára, a parlament hatalma 0,8-szeresére, az ellenzéki jogok 0,85-szorosára, a bírói függetlenség és a civil társadalom 0,9-szeresére, a sajtószabadság 0,94-szeresére, a polgári szabadságjogok 0,95-szorosára. A választások sorsa a megelőző állapoton múlik: ahol a bíróságok, a törvényhozás, az ellensúlyok, a sajtó és a civil társadalom együtt erősek voltak, a korábbi szint legfeljebb 35%-a megmarad (versengő autoriter rendszer), ahol gyengék, gyakorlatilag nulla (zárt autokrácia). A dokumentált, demokráciából induló 11 esetből 7 versengő autoriter rendszerben végződött. Katonai vezetés alatt korlátozott keretek mellett sincs kormányt adó választás. A vezetés később visszaadhatja a hatalmat (a mutatók ekkor a hatalomátvétel előtti szint 90%-ára állnak vissza; ennél szabadabb verseny csak erős civil társadalom és mozgósítás mellett jön létre), vagy berendezkedik: ilyenkor irányított választásokat tart, és a választások mutatója a korábbi szint negyedére áll vissza.

**Okok a krónikában.** Minden esemény az állapotot nevezi meg, számokkal: a megingott stabilitást (a tényleges és a bizalomból következő szinttel), az elégedetlenséget, az elszabadult inflációt vagy a háborút, ha fennáll; a gyenge ellensúlyokat (a két mutató értékével, a felületen használt nevükön); a közeli előzményt vagy a frissen változott besorolást; az alacsony jövedelmet. Valós személyről a program semmit nem állít.

**Mérés a szabály 2026. december 30-i alakjával** (a táblázat a rezsimdinamika javítása előtt készült, akkor az alapérték 0,007 volt, és minden hatalomátvétel zárt rendszert hozott létre; a mostani motoron a hirtelen romlás gyakorisága a „Mérési eredmények” táblázatában szerepel, a jövedelem szerinti bontást nem mértem újra) (nyolc 25 éves futás, nyolc játszott országgal és maggal; 39 400 országév):

| | Szimuláció | Dokumentált |
|---|---|---|
| Hirtelen összeomlás évente: liberális demokrácia | 0,03% (3 / 11 333) | 0,06% |
| … választási demokrácia | 0,41% (42 / 10 302) | 0,90% |
| … hibrid rendszer | 1,36% (63 / 4641) | 1,49% |
| … választási demokrácia és hibrid rendszer együtt | 0,70% (105 / 14 943) | 1,16% |
| 1500 dollár alatt: gyenge / közepes / erős fékek | 3,40% / 2,17% / 0,58% | 4,00% / 5,66% / 0 |
| 1500–6000 dollár | 1,84% / 1,21% / 0,48% | 1,75% / 0 / 0,36% |
| 6000–12 000 dollár | 1,41% / 0,28% / 0,20% | 2,22% / 1,50% / 0 |
| 12 000 dollár felett | 0,18% / 0,05% / 0 | 0 / 0 / 0 |
| Esemény futásonként (25 év) | 13,1 (8–21) | 16,1 (a dokumentált arányok a szimulált világ összetételére vetítve) |
| Az események ötéves szakaszonként (nyolc futás együtt) | 22 / 26 / 20 / 19 / 21 | – |
| Érintett országok a nyolc futásban | 49 | – |

A leggyakrabban érintett országok (a nyolc futásból): Haiti és Sierra Leone 7, Libanon és Indonézia 5, Angola, Nepál, Libéria és Zimbabwe 4; hat esetben fordult elő, hogy egy országot egy futáson belül kétszer ért ilyen esemény. Ez megfelel a legszegényebb, gyenge intézményű csoport dokumentált arányának (évi 4–6%, ami 25 év alatt országonként egy-két esetet jelent). A 12 000 dollár feletti négy eset (Mexikó, Örményország, Grúzia kétszer) a 12 000–18 000 dolláros sávba esik; 20 000 dollár felett nem volt esemény. A liberális demokráciák három esete Kolumbia, Gambia és Malawi (az utóbbi kettő a szimuláció során lett liberális demokrácia; mindhárom a besorolás határán állt). Az eltérések: az események száma a dokumentált arányokból várhatónak mintegy négyötöde; a választási demokráciák a szimulációban ritkábban omlanak össze a dokumentáltnál (0,41% a 0,90% helyett), a hibrid rendszerek aránya közel van hozzá; a közepes erősségű fékek többet védenek, mint a forrásban.

**Egy ország, ahol az arány magas.** Nigéria a modell adatai szerint mindegyik tényezőben a legkedvezőtlenebb helyen indul (23%-os infláció, a bizalomból következő szint alatti stabilitás, 1200 dollár alatti névleges jövedelem, gyenge ellensúlyok), ezért a havi esélye az első években a korláton áll: a mérés nyolc futásából háromban, a 25 éves sorozat nyolc futásából négyben 2028-ig megtörtént a hatalomátvétel (a régi korláttal a sorozatban ötben 2029-ig). Ez az állapotból következik, és a futások többségében nem történik meg, de az arány magas; a modell a válságon kívül nulla esélyt ad, ezért a válságban lévő országokra jut a teljes dokumentált gyakoriság.

Amit a szabály nem modellez: a választott vezető hatalomátvételét külön eseményként (ennek enyhébb formája a „rendkívüli jogrend”), az államösszeomlást és a polgárháborút; a krónikában minden ilyen törés katonai hatalomátvételként jelenik meg. A fegyveres erőkről (létszám, költségvetés, korábbi szerep) nincs adat a modellben; a hadsereg hűsége csak ott számít, ahol a hatalmi kör modellje fut. A játszott országra a szabály nem vonatkozik.

### Gazdasági visszaesések és intézményi bizalom (a többi országban)

**Visszaesés** (`src/economy/recession.ts`). Korábban a többi ország gazdasága szinte soha nem zsugorodott (az országévek 1,2%-ában; a játék saját forrásadatában 2023–2025-ben 9,4%), ezért a rezsimeket nem érte gazdasági megrázkódtatás. Most havonta minden nem játszott országban van egy kis esélye a visszaesésnek. A sebezhetőség az állapotból jön: alacsony intézményi bizalom, nyersanyag-kivitelből élő gazdaság alacsony világpiaci ár mellett, magas infláció, a megszokottnál magasabb adósság, háború, szankciók, megingott stabilitás; a partnerek és a világ gazdasági helyzete szoroz. A mélység sok enyhe és kevés súlyos esetből áll. Naptár, kvóta és országlista nincs. A politikára a meglévő láncon hat: elégedettség, stabilitás, mozgósítás. A mérce bizonytalan (három év, világválság nélkül), ezért a sáv alsó felét céloztam.

**Bizalom** (`src/economy/trust.ts`). Az intézményi bizalom korábban csak a jövedelmet követte, így a világ gazdagodásával minden ország stabilabb lett, akárhogyan kormányozták: ez csendesítette el a hosszú futásokat. Most a jövedelem a szimulált világ mediánjához viszonyítva számít, és a bizalmat a kormányzás is mozgatja: a hasonló jövedelmű országokhoz képest magas korrupció, szűkülő jogok, megszegett játékszabályok (hatalomátvétel, megsemmisített vagy elhalasztott választás, megtorlás; három év alatt halványul) és a visszaesések emléke. A súlyok modellfeltevések: bizalmi idősor nincs az adatokban.

**Szankciók.** A hatalomátvétel miatti szankció oka akkor szűnik meg, ha valódi versennyel tartott, érvényben maradt választás volt, vagy a katonai vezetés átadta a hatalmat; a látszatválasztás nem számít. A feloldás szövege megkülönbözteti a kettőt.

## Alkotmányos réteg: az államforma és a kormányforma változása

Az államforma (köztársaság, monarchia, teokratikus állam) és a kormányforma (parlamentáris, elnöki, félelnöki) a szimuláció saját folyamataiból is megváltozhat (`src/polity/constitution.ts`). Forgatókönyv, naptári időzítés vagy célszám nincs: minden lépés esélye az ország állapotából következik, a kimenetel nyitott, és minden esemény megnevezi az okait (számokkal) és a következményeit. Minden ilyen esemény szimuláció; az új államfők, uralkodók és vezetők kitalált szereplők. Valós személyről a réteg csak azt rögzíti, hogy a tisztsége megszűnt vagy más töltötte be; az okát nem állítja.

### A korona elfogadottsága

Minden monarchiának van egy 0 és 1 közötti mutatója, a korona elfogadottsága. Felmérési adat a játék adatai között nincs, ezért a kezdőérték modellbecslés: a stabilitásból, a korrupcióból, a közhangulatból és a demokrácia megszilárdultságából számolt szint, a becslés bizonytalanságával (országonként néhány pont véletlen eltérés). Ahol az uralkodó más országban székel (közös korona: ugyanaz a dokumentált személy több ország államfője, a székhely a legnépesebb közülük), a szint 13 ponttal alacsonyabb. Havonta a mutatót ezek mozgatják:

- a stabilitás a megszokotthoz képest (a viszonyítási alap tizenöt év alatt követi a ténylegeset: a tartós állapot megszokottá válik), a korrupció, a közhangulat, a nemzetközi feszültség és a demokrácia megszilárdultsága a kezdőnapihoz képest;
- a kormányoldal irányultsága: a progresszív értékrendű, a rendszerrel szemben álló, illetve (közös koronánál) a nemzeti szuverenitást hangsúlyozó pártok köztársaságpártibbak; a kormányoldal a közbeszédet lassan a saját irányába viszi, legfeljebb néhány ponttal;
- a közvélemény lassú, saját ingadozása;
- a trónváltás: az uralkodás hosszával járó személyes kötődés (legfeljebb öt pont) elvész és az új uralkodó alatt újra felépül, az új uralkodó megítélése pedig néhány ponttal jobb vagy rosszabb lehet. Alkotmányos monarchiában a trónváltás esélye az uralkodó életkorából és az uralkodás hosszából jön (a határidő nélküli tisztségek közös szabálya, lásd: A dokumentált tisztségviselők megbízatásának vége; az okát a modell nem állítja), uralkodói kormányzásnál a meglévő utódlási esemény számít; közös koronánál a székhelyen dől el, és minden érintett országban érvényes. A játszott ország trónöröklését a saját intézményi kódja végzi, a réteg csak a hatását vezeti át.

### Folyamatok

| Folyamat | Mikor érik meg | Hogyan dől el | Siker | Kudarc |
|---|---|---|---|---|
| Köztársaság kikiáltása | alkotmányos monarchia, liberális vagy választási demokrácia; a korona elfogadottsága tartósan 56/100 alatt, a kormányoldal köztársaságpárti | népszavazás (igen-arány a korona elfogadottságából, a kormány megítéléséből, a változtatással szembeni óvatosságból és a kampányból); parlamenti út csak kétharmados köztársaságpárti parlament és 42/100 alatti elfogadottság mellett | köztársaság, parlamentáris kormányforma, a parlament által választott (kitalált) államfő | a kérdés 8–15 évre lekerül a napirendről, a kormány megítélése romlik, a korona megerősödik |
| A monarchia visszaállítása | a játszma során megszűnt, saját (nem közös) korona emléke negyven éven belül, és az utána jövő köztársaság kudarca: mély válság és megingott stabilitás | szabad versenyben népszavazás, egyébként a vezetés döntése | alkotmányos monarchia kitalált uralkodóval | a kérdés 10–20 évre lekerül a napirendről |
| Monarchia kikiáltása | zárt önkényuralom kitalált vezetővel, legalább tíz éve megszakítás nélküli, személyhez kötött, szilárd uralom; nagyon ritka | a vezető körének és a fegyveres erőknek az elfogadása | örökletes jogcímű uralkodói kormányzás, tovább gyengülő parlament | megrendülő stabilitás, erősödő tiltakozás |
| Teokratikus fordulat | népmozgalom vagy katonai hatalomátvétel után, ha a megdöntött hatalom pártján kívüli legtámogatottabb erő erősen hagyományelvű vallási párt | esély a párt támogatottságából, profiljából és a civil társadalom szervezettségéből | teokratikus államrend kitalált vallási vezetővel, szűkülő jogok | mélyülő megosztottság, az államforma marad |
| A teokratikus rend megszüntetése | választott parlamenttel működő teokratikus állam; tartós tiltakozás vagy elégedetlenség, reformpárti kormányoldal | alkotmányozás; a vallási vezetés ellenállásán és a tiltakozás erején múlik | köztársaság, szabadabb verseny, alapító választás | megtorlás, a reformpárti oldal meggyengül, tíz évre lezárt kérdés |
| Áttérés elnöki rendszerre | parlamentáris vagy félelnöki köztársaság (választási demokráciától versengő autoriter rendszerig); legalább négy éve kormányzó, meghatározó párt nagy többséggel, gyenge jogállami elkötelezettséggel, népre hivatkozó stílussal, népszerű időszakban | kétharmad fölött a parlament (független bíróságok megsemmisíthetik), különben népszavazás | közvetlenül választott elnök vezeti a végrehajtó hatalmat, nincs bizalmi szavazás, koalíció és előrehozott választás; gyengülő parlament és fékek | a kormány megítélése romlik, erősödő tiltakozás, 10–15 évre lezárt kérdés |
| Áttérés parlamentáris rendszerre | elnöki vagy félelnöki köztársaság; az egy kézben összpontosuló hatalmi rendszer vége (alapító választás, ellenzéki áttörés, javuló besorolás önkényuralmi szintről) utáni hat évben, elkötelezett új többséggel; vagy nagyon tartós társbérlet után (csak ahol az államfő pártja ismert: a félelnöki országmodulok) | kétharmad fölött a parlament, különben népszavazás | a kormány a parlamentnek felel, az államfőt a parlament választja, erősödő parlament | a kormány megítélése romlik, nyolc évre lezárt kérdés |

**Az eljárás menete.** A feltételek fennállása nyomást gyűjt; a kérdés akkor érik meg, amikor a nyomás eléri a szükséges mérték harmadát. Utána az eljárás havonta a pillanatnyi nyomással arányos eséllyel indul el: az elhatározás időpontja nem következik egyértelműen az állapotból, ezért ugyanaz az ország különböző futásokban más-más évben (vagy egyáltalán nem) jut el idáig. A kiírástól a döntésig 4–14 hónap telik el; ha közben a kezdeményező kormány megbukik, katonai hatalomátvétel történik vagy a kérdés más úton eldől, az eljárás lekerül a napirendről. A más kód által végrehajtott változásokat (népmozgalom, megnyitás, alkotmányreform) a réteg rögzíti, és pótolja, ami hiányzott: az új köztársaság államfőjét a parlament választja.

**Következmények.** A váltás átírja az intézményi leírást (kormányforma, az államfő címe és választásának módja, a kormányfő címe, a bizalmi szabályok), ezért a választások, a kormányalakítás és az államfőválasztás az új rend szerint folyik tovább: elnöki rendszerben a győztes elnök pártja alakít kormányt, a hozzá közel álló kisebb pártokkal keresve többséget (`regime.ts: lightCoalition`; vállalható partner nélkül kisebbségben kormányoz), előrehozott választás nincs; parlamentáris rendszerben koalíció alakulhat, a kormány megbuktatható, az államfőt öt évre a parlament választja (legfeljebb két megbízatás). Az országmodullal rendelkező országokban a modul szabályai (`inst.rules`) helyben igazodnak: az államfőválasztás módja (választógyűlés, közvetlen választás vagy öröklés), a kormány kinevezője, az előrehozott választás lehetősége és a társbérlet. A választási rendszer és a választási naptár nem változik. Az államfőválasztások az archívumba kerülnek; az alkotmánytörténet (`constitutionOf`), a folyamatban lévő eljárás (`pendingOf`) és a korona elfogadottsága a mozgatóival (`crownOf`) a nézetekből kérdezhető le.

**A játszott ország.** A réteg a játszott országban csak figyel: vezeti a korona elfogadottságát, rögzíti a más úton történt változást, és a trónváltás hatását átvezeti a közös korona többi országára. Eljárást (népszavazást, kormányforma-váltást) ott nem indít, mert a játszott ország államfője, kormányalakítása és államfőválasztása külön, részletes kódban él, amelyet a váltáshoz át kellene alakítani.

- **Ismert korlát: a nem pártelvű törvényhozások.** A modell a pártonkívüli politikát nem ismeri. Ahol a törvényhozásban a valóságban sincsenek pártok (több csendes-óceáni szigetállam), ott a pártadat nélküli országok szabálya érvényes: a képviselők a „Kormányzó erők” és az „Egyéb erők” sorába kerülnek, és a szimulációban néhány éven belül kitalált pártok szerveződnek. Ezek minden felületen szimulált, kitalált pártként jelennek meg; arról, hogy az adott országban valóban létrejönnének, a modell nem állít semmit.

**Trónutódlás a játszott országban.** A játszott ország uralkodója kitalált szereplő, aki ugyanúgy öregszik, mint mindenki más. Ha visszavonul vagy meghal, még aznap kitalált utód lép a helyére, a megbízatásának nincs vége. Az utód a következő nemzedék tagja: az elődjénél 22–38 évvel fiatalabb, de nagykorú (modellfeltevés: az utódlás rendjét és az uralkodóház tagjait a modell nem ismeri). A szabály minden országban ugyanaz, ahol az államfői tisztség örökletes (`inst.head.by`), akár van saját országmodulja, akár nincs, és uralkodói kormányzásban is. A hír semleges, a krónika megnevezi az okot. A többi országban az uralkodónak nincs életkorhoz kötött sorsa: alkotmányos monarchiában a trónváltás havi esélye az uralkodás hosszából jön (az okát a modell nem állítja), uralkodói kormányzásban a hatalmi kör modellje dönt róla.

### Mérés

Az alábbi táblázat a réteg bevezetésekor készült (a motor korábbi állapotán); a végleges, 2026. december 30-i sorozat alkotmányos számai a „Mérési eredmények” fejezetben vannak (például a köztársaság kikiáltására 8 × 25 év alatt 30 folyamat indult, 15 sikerült).

Hat független, 50 éves (Magyarország, Németország, Brazília, Japán, Egyesült Államok, Egyesült Királyság nézőpontjából) és két 100 éves (Franciaország, India) játékos nélküli futás, 197 szuverén ország:

| | 50 év, hat futás összesen | futásonként | 100 év (két futás) |
|---|---|---|---|
| Köztársasági eljárás indult / siker / kudarc | 41 / 17 / 24 | 4–11 / 1–7 / 1–7 | 11 / 5 / 6 és 13 / 5 / 8 |
| Áttérés elnöki rendszerre: indult / siker / kudarc | 12 / 9 / 3 | 1–4 / 0–3 / 0–2 | 4 / 2 / 2 és 1 / 1 / 0 |
| Áttérés parlamentáris rendszerre: indult / siker / kudarc | 12 / 10 / 2 | 1–3 / 1–3 / 0–1 | 4 / 3 / 1 és 5 / 4 / 1 |
| Monarchia kikiáltása: kísérlet / siker | 0 | 0 | 1 / 0 és 0 |
| Visszaállítás, teokratikus fordulat, a teokratikus rend megszüntetése | 0 | 0 | 0 |
| Más folyamat által végrehajtott kormányforma-váltás | 28 | 4–6 | 6 és 5 |
| Változatlan államformájú és kormányformájú ország | | 185–190 (94–96%) | 183 és 182 |

A váltás utáni szerkezeti ellenőrzés (friss választás, kormánypárt, az államfői tisztség következetessége, ok és következmény minden eseménynél, a játszott ország szerkezete) egyik futásban sem talált hibát. A valósággal összevetve: 1975 óta a világon évtizedenként néhány ilyen változás történt (köztársasággá vált például Mauritius 1992-ben, Nepál 2008-ban, Barbados 2021-ben; elbukott a köztársasági népszavazás Ausztráliában 1999-ben, Tuvalun 2008-ban, Saint Vincenten 2009-ben; elnöki rendszerre tért át Törökország 2017-ben, a parlament felé mozdult Örményország 2015-ben és Grúzia 2010 és 2017 között). A szimulációban 50 év alatt átlagosan három monarchia lesz köztársaság és négy ilyen kísérlet bukik el, másfél ország tér át elnöki, kettő parlamentáris rendszerre: a nagyságrend egyezik, az elnöki irányú váltás valamivel ritkább a valóságosnál.

A gyakoriságot ezek az állapotváltozók adják. A köztársasági népszavazások a közös korona országaiban sűrűsödnek (a hat futásban minden sikeres váltás ott történt, leggyakrabban Saint Kitts és Nevisben: négy futásban, 2033 és 2063 között), mert ott a korona elfogadottsága 13 ponttal alacsonyabbról indul; a saját koronájú európai és ázsiai monarchiákban ötven év alatt nem volt sikeres váltás, száz év alatt egy (Thaiföld, miután választási demokrácia lett). Az elnöki rendszerre áttérők köre szűk, mert kevés parlamentáris köztársaságban van egyszerre meghatározó párt, nagy többség és gyenge jogállami elkötelezettség: Etiópia és Kuba (a megnyitása után) három-három, India két futásban tért át, mindig más évben (2032 és 2075 között). A parlamentáris irányú váltás az alapmodell ellenzéki áttöréseit és alapító választásait követi.

### Korlátok

- **Négy folyamat a mért futásokban nem vagy alig fordult elő.** Teokratikus fordulathoz népmozgalom vagy hatalomátvétel és erős vallási párt kell: a mért futásokban sikeres népmozgalom nem volt, és a pártadatokban a vallásosság nem külön dimenzió (a kezdőnapon négy párt felel meg a feltételnek, három országban). A monarchia visszaállítása csak a játszma során megszűnt koronára vonatkozik (a korábban megszűnt uralkodóházakról nincs adat), a monarchia kikiáltása pedig csak kitalált vezetővel lehetséges, ezért az első évtizedekben kizárt. Ezeket a folyamatokat előkészített állapotból induló tesztek fedik le.
- **A közös korona hátránya modellfeltevés,** nem felmérési adat; a köztársasági váltások földrajzi megoszlása ebből következik.
- **Kevés a jelölt, ezért ugyanazok az országok térnek vissza.** Az időpont futásról futásra változik, de például Etiópia a futások felében elnöki rendszerre tér át, Venezuela három futásban 2066 és 2068 között lett parlamentáris köztársaság (az ottani választási naptár és az alapmodell eseményei nyomán).
- **A társbérlet csak három országban mérhető** (Franciaország, Lengyelország, Románia), mert másutt az államfő pártja nem ismert.
- **A játszott országban nincs alkotmányos eljárás** (lásd fent).
- **A váltás a választási rendszert és a naptárat nem érinti;** az elnöki rendszerre áttérő országban az elnököt nem külön választás, hanem a parlamenti választáson győztes párt adja.
## Okok a krónikában (a játszott ország)

A játszott ország minden krónikabejegyzése (választás, kormányalakítás, kormányfő- és minisztercsere, koalíciós változás, pártelnökváltás, pártalapítás, szakadás, egyesülés, megszűnés, kilépés a frakcióból, előrehozott választás, bizalmi szavazás, államfőváltás, időközi választás, fiatalítás) magával viszi az okait (`Chron.why`). Az okot az a kód jegyzi fel, amelyik a döntést hozza, a döntés pillanatában és a ténylegesen használt értékekkel (például a tárca mért teljesítménye és a csere mércéje, a szavazás eredménye pártonként, a párt egysége és támogatottsága, a mandátumarány): az okjegyzék (`because`, `src/game/context.ts`) kulcsonként őrzi a feljegyzést, amíg a krónika napi figyelője (`watchPolitics`) a bejegyzés írásakor át nem veszi – a megüresedett tárca okát például a betöltés napjáig. Ahol a döntés helye nem jegyzett fel semmit, a figyelő az állapotból vezeti le, amit lehet; ok nélküli sor nem készül. A játékos által előidézett esemény első oka „a játékos döntése”. Valós személyről az ok csak semleges politikai tényt közöl (választási eredmény, szavazatszám, támogatottság, tisztség); a távozása indok nélkül „távozott a tisztségből”. Kitalált ügy csak kitalált szereplő oka lehet, megjelölve.

A parlamenti választás sora okmérleget kap (`src/society/ledger.ts`, `electionCauses`): az első ok a kormányt vezető párt támogatottsága az előző választás előtt és e választás előtt, utána a választói modell tagjai százalékpontban – a kormány teljesítményének megítélése, a kormányzás kopása, a pártok saját ügye és hitelessége, a vállalások, az irányvonal, a pártverseny többi tagja, az egyenlőtlen feltételek, a visszatérés a megszokott szintre, a megszokás, a két tábor közeledése, a területi átrendeződés, a kampány, a vezetők és a szervezet, az események, a pártrendszer változása és külön a véletlen tagok (országos hullámok, csoportonkénti ingadozás) –, végül a választás napi tagok (félidős kiegyensúlyozó szavazás, választásnapi ingadozás, levélszavazatok és kerekítés). A mérleg a modell minden heti lépése és a lépések között történt minden változás után újraszámolja az összes párt arányát, és a változás logaritmusát annak a tagnak írja jóvá, amelyik éppen hatott; a felhalmozott logaritmikus változást a kezdő és a záró érték logaritmikus közepe váltja százalékpontra, ezért a tagok összege pontosan a tényleges változás. Minden tag a saját korábbi hatásának lecsengésével együtt szerepel (a változatlanul ható tag nullát ad); a „visszatérés” az előző választás előtti átmeneti kilengések lecsengése. Mindez könyvelés: a szimuláció kimenetelét nem befolyásolja (azonos véletlenmagból az új mezők nélkül bitre azonos állapot adódik), a régi mentésekben hiányzó mezőket az első lépés pótolja. A felületen az idővonal, a szereplő pályája és a párt története az „Okok:” sorban mutatja őket.

## A felületen

![Ideológiai térkép: a pártok helye két választható dimenzió mentén, a kijelölt párt profiljával](kepek/ideologiai-terkep.jpg)

![Intézmények: a demokrácia-index dokumentált múltja és a szimuláció, alatta a mozgatórugók](kepek/intezmenyek.jpg)

![Világ: a földgömb rezsimtípus szerint színezve és a rendszerváltások idővonala az okokkal](kepek/rendszervaltasok.jpg)

A képek egy 14 éves, játékos nélküli szimuláció állapotát mutatják; minden rajtuk látható változás a szimuláció eredménye.

- **Pártok.** Ideológiai térkép két választható dimenzióval (mind a tizenegy közül): a kör területe a támogatottság, a vonal a párt útja a kezdőnap óta, a szaggatott szegély becsült kiinduló profilt, a külső gyűrű kormánypártot jelöl; a kereszt a választók súlypontja. Rámutatásra részletek, kattintásra a párt lapja: a tizenegy dimenzió a kezdőnapi értékkel és az eredettel, időbeli változás diagramon és táblázatban, a párton belüli áramlatok (súly, lojalitás, vezető, irány), a változások naplója az okokkal. Bármely ország pártjai megnézhetők. Táblázatos nézet is van.
- **Intézmények.** A rezsimtípus, a demokrácia-index, az államforma és a kormányforma külön; a tíz mutató a kezdőnapi értékkel; idősor, amelyen a dokumentált múlt folytonos, a szimuláció szaggatott vonal, a rezsimváltások jelölve; „Mi mozgatja?” (a kormányoldal elkötelezettsége, mandátumaránya, hivatali ideje, mozgósítás); a fordulatok naplója okokkal és következményekkel.
- **Világ.** Az országok megoszlása rezsimtípus szerint a kezdőnapon és most; időbeli alakulás; a rendszerváltások szűrhető idővonala; országlista. A földgömb rezsimtípus és demokrácia-index szerint színezhető; egy országra kattintva az intézményi lapja nyílik meg.
- **Politikusok.** A szereplő lapján „Politikai profil”: kitalált szereplőnél a nyolc jellemző és a saját álláspont a párt vonalához képest; valós személynél csak a pártja irányvonala és a játékbeli befolyás, a magyarázattal együtt.
- A párt lapjáról, az ország lapjáról és a szereplő lapjáról hivatkozás vezet ide.

A térkép széles képernyőn a színpadon, telefonon a panelen jelenik meg. A rezsimtípusok színskálája (kék–szürke–vörös, semleges középpel) a világos és a sötét megjelenésben külön van megválasztva; a szomszédos fokozatok színtévesztők számára is megkülönböztethetők (ellenőrizve), és a fokozat neve mindig ki van írva, minden adat táblázatban is olvasható.

## Mérési eredmények

Minden szám szimuláció eredménye, nem előrejelzés. A mérés megismételhető (lásd lent); a végleges sorozat számai a 2026. december 31-i motorra vonatkoznak, ahol a szöveg mást nem mond.

### Mércék

A rezsimdinamika állandóit (milyen eséllyel és milyen mélyen hatnak a mechanizmusok) ezekhez a mércékhez hangoltam, de a modellben nincs kvóta kormányváltásra, demokratizálódásra vagy bezárulásra: az arányok az országok állapotából adódnak. A mért futásokat viszont dokumentált idősorokhoz hasonlítom, hogy látsszon, hol tér el a szimulált világ üteme attól, amit a források az elmúlt évtizedekről rögzítenek. A mércék a V-Dem v16 (1990–2025) és a V-Party v2 adataiból számolt értékek; a rezsimtípust mindenütt a játék saját besorolási szabálya adja, a dokumentált mutatókra alkalmazva (nem a V-Dem „Regimes of the World” osztályai). A mércék leíró adatok: a múlt nem írja elő a jövőt, ezért az eltérés önmagában nem hiba, de minden nagy eltérésnek okát kell tudni adni.

| Mérce (dokumentált) | Érték |
|---|---|
| Rezsimtípus-váltás országonként és évtizedenként, összesen | 0,56–0,70 |
| … kiinduló típus szerint: liberális demokrácia / választási demokrácia / hibrid / versengő autoriter / zárt autokrácia | 0,02–0,29 / 0,49–0,71 / 0,68–1,41 / 0,70–1,39 / 0,50–1,02 |
| 25–35 év alatt változatlan típusú országok aránya (ugyanebben a sorrendben) | 77–92% / 22–39% / 6–9% / 0–17% / 24–43% |
| Két éven belül visszaforduló váltások aránya | 6% |
| A váltások száma országonként 30 év alatt: 0 / 1 / 2 / 3 / 4 / 5 vagy több | 33–38% / 15–18% / 16–19% / 9–12% / 10% / 8–10% |
| A demokráciaindex változása (abszolút érték) 10 év alatt: alsó kvartilis / medián / felső kvartilis / 90. százalék | 0,009 / 0,034 / 0,101 / 0,204 |
| … 20 év alatt | 0,017 / 0,058 / 0,165 / 0,316 |
| … 30 év alatt | 0,023 / 0,081 / 0,206 / 0,351 |
| A 10 éves változás mediánja (90. százaléka) kiinduló típus szerint | lib. dem. 0,009 (0,055); vál. dem. 0,062 (0,203); hibrid 0,074 (0,211); vers. aut. 0,065 (0,219); zárt 0,042 (0,315) |
| 10 év alatt javuló és romló országok (index, 1990–2025 ablakai) | 351 és 269 |
| A végrehajtó hatalom vezetőjének cseréje évtizedenként: zárt autokrácia / választási autokrácia / választási demokrácia / liberális demokrácia | 1,1 / 1,4 / 2,4 / 2,3 |
| Zárt autokráciák, ahol az első 20 évben nem volt vezetőváltás | 15% |
| Hirtelen romlás (egy év alatt legalább két osztály) évente: választási demokrácia / hibrid rendszer | 0,90% / 1,49% |
| Hirtelen javulás (egy év alatt legalább két osztály) évente: versengő autoriter / zárt autokrácia | 1,04% / 2,35% |
| A legalább két osztályt átlépő váltások aránya az összes váltásból (legalább három osztály) | 16–18% (2,4–2,8%) |
| Versengő autoriter rendszerből kilépő váltások 1990–2025: felfelé / lefelé | 58 / 47 (55% felfelé) |
| … hibrid rendszerből | 50 / 50 |
| Hol tart 10 év múlva a versengő autoriter rendszer: demokrácia / hibrid / versengő autoriter / zárt autokrácia (25 év múlva) | 10 / 20 / 53 / 17% (20 / 30 / 30 / 19%) |
| … a hibrid rendszer | 26 / 48 / 19 / 7% (41 / 27 / 18 / 15%) |
| … a zárt autokrácia | 8 / 8 / 18 / 67% (14 / 13 / 21 / 52%) |
| Választási hatalomváltás: a választások hány százaléka után került a végrehajtó hatalom más párthoz (liberális demokrácia / választási demokrácia / hibrid / versengő autoriter / zárt autokrácia; a választás előtti év besorolása szerint; V-Dem `v2eltvrexo`, 1675 választás) | 44 / 40 / 21 / 15 / 12% (részleges váltás további 14 / 19 / 23 / 18 / 16%) |
| Versengő autoriter rendszer a választás után 3, illetve 10 évvel, ha volt hatalomváltás: demokrácia / hibrid / versengő autoriter / zárt (41, illetve 34 eset) | 29 / 29 / 37 / 5%, illetve 29 / 35 / 21 / 15% |
| … ha nem volt hatalomváltás (181, illetve 132 eset) | 4 / 4 / 78 / 13%, illetve 6 / 14 / 56 / 23% |
| A pártok elmozdulása a hat dimenzió terében 10 év alatt: alsó kvartilis / medián / felső kvartilis (V-Party) | 0,021 / 0,038 / 0,067 |
| … 20 év alatt | 0,037 / 0,061 / 0,104 |
| A kiinduló pártok együttes szavazataránya a demokráciákban 10 / 20 év múlva (V-Party) | 66% / 59% |

**A világ átlagos demokráciaindexe** (a játék képletével, a V-Dem-idősorból, 164–175 ország): 1990: 0,491; 1995: 0,565; 2000: 0,580; 2005: 0,594; 2010: 0,596; 2015: 0,598; 2020: 0,589; 2025: 0,575. Az 1990-es évek elején öt év alatt 7 pontot nőtt, azóta harminc éven át lényegében változatlan (előbb lassan nőtt, 2015 óta csökken). A hosszú távú irányra tehát a dokumentált múlt nem ad egyértelmű mércét: a szimuláció évszázados emelkedése (lásd a méréseknél) feltevés, nem előrejelzés.

### Végleges sorozat: 25, 50 és 100 év

Tizenhét független világ, mindegyik a teljes világgal (197 ország), játékos nélkül, a `tools/bench/sim-panel.ts` programmal; ugyanaz a tizenhét világ a rezsimdinamika javítása előtti („régi”: 2026. december 30-i) és a mostani („új”: 2026. december 31-i) motoron:

| Sorozat | Világok (játszott ország / véletlenmag) |
|---|---|
| 8 × 25 év | HUN a1, DEU a2, USA a3, JPN a4, BRA a5, IND a6, GBR a7, FRA a8 |
| 6 × 50 év | HUN b1, DEU b2, USA b3, JPN b4, POL b5, GBR b6 |
| 3 × 100 év | FRA c1, IND c2, BRA c3 |

A modell állandóit az a1–a8 világokon hangoltam a dokumentált sávokhoz (korábbi körökben a b1–b3 és a c1 világot is megnéztem); a b4–b6 és a c2–c3 világok csak ellenőrzésre szolgáltak. A hangolás a mechanizmusok állandóit érinti: célszám, kvóta vagy a mércéhez húzó erő nincs a modellben.

**A mércékhez mérve.** A „mérce” oszlop a dokumentált részidőszakok és csúszó ablakok sávja (V-Dem v16, 1990–2025, a játék besorolásával; 176 ország, a szimulációból is ugyanezek számítanak). A vastag számok kívül esnek rajta. Az 50 és a 100 éves futásoknál a „változatlan országok” sora nem hasonlítható a 25–35 éves mércéhez.

| Mutató | Mérce | 8 × 25, régi | 8 × 25, új | 6 × 50, régi | 6 × 50, új | 3 × 100, régi | 3 × 100, új |
|---|---|---|---|---|---|---|---|
| Besorolásváltás országonként, évtizedenként: összesen | 0,56–0,72 | **0,42** | 0,57 | **0,38** | **0,53** | **0,30** | **0,49** |
| – liberális demokrácia | 0,02–0,29 | 0,07 | 0,04 | 0,06 | 0,04 | 0,05 | 0,04 |
| – választási demokrácia | 0,49–0,71 | **0,31** | **0,46** | **0,29** | **0,41** | **0,24** | **0,42** |
| – hibrid rendszer | 0,68–1,41 | 1,10 | **1,51** | 1,04 | **1,46** | 0,90 | 1,41 |
| – versengő autoriter | 0,70–1,39 | 1,19 | 1,22 | 1,26 | 1,25 | 1,19 | 1,24 |
| – zárt autokrácia | 0,50–1,02 | **0,37** | 0,54 | **0,36** | 0,53 | **0,32** | 0,56 |
| A futás végéig változatlan országok (mérce 25–35 évre): liberális demokrácia | 77–92% | 85% | 90% | 76% | 86% | 73% | 76% |
| – választási demokrácia | 22–39% | **46%** | **42%** | 29% | 20% | 7% | 5% |
| – hibrid rendszer | 6–9% | **12%** | 7% | 4% | 1% | 0% | 0% |
| – versengő autoriter | 0–17% | 10% | 14% | 6% | 4% | 3% | 0% |
| – zárt autokrácia | 24–43% | **51%** | **46%** | 33% | 23% | 21% | 7% |
| Két éven belül visszaforduló váltás | 4,1–7,2% | 6,3% | **8,2%** | 6,3% | **8,2%** | 5,0% | **8,2%** |
| A demokráciaindex változása 10 év alatt (kvartilisek; 90%) | 0,009 / 0,034 / 0,101; 0,18–0,20 | 0,009 / 0,028 / 0,078; **0,158** | 0,008 / 0,025 / 0,085; 0,194 | 0,009 / 0,024 / 0,066; **0,140** | 0,008 / 0,022 / 0,080; 0,190 | 0,007 / 0,019 / 0,052; **0,118** | 0,007 / 0,019 / 0,068; **0,177** |
| A demokráciaindex változása 20 év alatt (kvartilisek; 90%) | 0,017 / 0,058 / 0,165; 0,27–0,35 | 0,017 / 0,049 / 0,115; **0,209** | 0,014 / 0,043 / 0,118; **0,227** | 0,014 / 0,040 / 0,099; **0,191** | 0,013 / 0,038 / 0,118; **0,238** | 0,012 / 0,030 / 0,077; **0,169** | 0,011 / 0,032 / 0,101; **0,227** |
| A demokráciaindex változása 30 év alatt (kvartilisek; 90%) | 0,023 / 0,081 / 0,206; 0,33–0,42 | – | – | 0,018 / 0,052 / 0,120; **0,223** | 0,017 / 0,051 / 0,141; **0,276** | 0,015 / 0,039 / 0,096; **0,198** | 0,015 / 0,042 / 0,127; **0,260** |
| Javuló : romló országok 10 év alatt | 57 : 43 | 61 : 39 | 61 : 39 | 61 : 39 | 63 : 37 | 61 : 39 | 62 : 38 |
| Javuló : romló országok 20 év alatt | 59 : 41 | 65 : 35 | 65 : 35 | 66 : 34 | 68 : 32 | 65 : 35 | 67 : 33 |
| Évente demokráciából hibrid rendszer | 1,25–1,51% | **0,39%** | **0,92%** | **0,39%** | **0,85%** | **0,32%** | **0,77%** |
| – demokráciából versengő autoriter (egy lépésben) | 0,18–0,26% | **0,00%** | **0,28%** | **0,00%** | 0,18% | **0,00%** | 0,25% |
| – demokráciából zárt (egy lépésben) | 0,05–0,20% | **0,24%** | 0,07% | **0,23%** | 0,07% | 0,17% | 0,12% |
| – hibridből versengő autoriter | 3,78–5,22% | **3,31%** | **6,16%** | **3,15%** | **5,70%** | **2,61%** | 5,15% |
| – versengő autoriterből zárt | 3,53–5,08% | 4,43% | **5,30%** | 4,81% | 4,55% | 3,80% | 4,03% |
| – versengő autoriterből hibrid | 4,09–6,11% | **7,07%** | 6,06% | **7,57%** | **6,87%** | **7,61%** | **6,81%** |
| Teljes átmenet 100 kiinduló országévre: demokráciából autoriter vagy zárt rendszerbe | 0,80–1,00 | **0,37** | 0,92 | **0,36** | 0,86 | **0,29** | 0,92 |
| – hibridből zárt rendszerbe | 3,10–4,30 | **2,77** | 4,24 | **3,07** | **4,45** | **2,72** | **4,66** |
| – autoriter vagy zárt rendszerből demokráciába | 1,60–2,70 | **1,29** | 1,96 | **1,32** | 2,21 | **1,24** | **2,77** |
| – zárt rendszerből demokráciába | 1,87–3,32 | **0,94** | **1,61** | **1,02** | **1,83** | **1,00** | 2,46 |
| Belépés zárt rendszerbe, nem zárt országévtizedenként | 0,10–0,13 | 0,102 | 0,127 | **0,088** | 0,106 | **0,060** | **0,089** |
| Kilépés zárt rendszerből, zárt országévtizedenként | 0,50–0,90 | **0,31** | 0,51 | **0,28** | **0,48** | **0,23** | 0,51 |
| Hirtelen romlás (legalább két osztály egy év alatt), évente: választási demokrácia | 0,6–0,9% | **0,53%** | 0,82% | **0,51%** | 0,61% | **0,38%** | **0,95%** |
| – hibrid rendszer | 1,1–1,5% | **1,87%** | **1,73%** | **1,64%** | **2,17%** | **1,54%** | **2,08%** |
| Hirtelen javulás, évente: versengő autoriter | 1,0–1,4% | **0,36%** | **0,80%** | **0,23%** | 1,03% | **0,48%** | **1,53%** |
| – zárt autokrácia | 1,9–3,2% | **1,12%** | **1,28%** | **1,00%** | **1,42%** | **0,88%** | **1,66%** |
| Öt éven belül félig visszafordult esések | 45–70% | 49% | 61% | 47% | 59% | 47% | 57% |
| – emelkedések | 18–32% | 30% | **40%** | 29% | **36%** | 25% | **36%** |

A változások száma országonként (a mérce 30 évre: egy sem 33–38%, egy 15–18%, kettő 16–19%, három 9–12%, négy 10%, öt vagy több 8–10%): 25 év alatt 49 / 17 / 11 / 8 / 6 / 9% (a régi motoron 50 / 21 / 15 / 7 / 5 / 3), 50 év alatt 36 / 15 / 11 / 8 / 7 / 24% (38 / 17 / 14 / 10 / 8 / 14), 100 év alatt 25 / 12 / 9 / 7 / 5 / 41% (29 / 15 / 13 / 10 / 9 / 25).

**Mindkét irányban, világonként.** A tizenhét világ első 25 évében (176 ország, mint a dokumentált adatokban) egy világban átlagosan 18,1 ország lett demokráciából vagy hibrid rendszerből zárt autokrácia (futásonként 12–24; a régi motoron 16,4, futásonként 10–22; dokumentált 25 éves ablakokban 19–25), 27,2 ország lett versengő autoriter vagy zárt rendszerből demokrácia (20–34; a régi motoron 18,7; dokumentált 23–40), és 17,8 ország jutott demokráciából versengő autoriter vagy zárt rendszerbe (12–24; a régi motoron 8,4; dokumentált 16–19). A zárttá válás tehát alig lett gyakoribb, és a dokumentált sáv alsó széle alatt maradt; ami érdemben megváltozott, az a demokráciák leépülése és a megnyílás. A nyolc 25 éves világban 58 különböző ország vált zárttá és 74 demokráciává; mind a nyolcban zárttá vált Nigéria, Togo és Tanzánia, mind a nyolcban demokráciává egyik sem.

**Amit a táblázat mutat.** A besorolásváltások összesített üteme 25 éves világokban elérte a dokumentált sávot, és azonos típusösszetétel mellett száz év alatt sem csökken (25 éves szakaszonként 0,47 / 0,46 / 0,50 / 0,52; a régi motoron 0,31 / 0,29 / 0,28 / 0,27). Sávon belülre került a teljes átmenetek nagyobb része, a zárt rendszerek kilépése és belépése, az esések gyakorisága, a tízéves indexváltozás felső tizede és a választási demokráciák hirtelen romlása. A sávokkal összevetett 45 mutatóból a 8 × 25 éves sorozatban 26 van belül (a régi motoron 11). A hangolásra használt világokon kívül az eredmény gyengébb: a másik kilenc világ első 25 évében 45-ből 20 (a régi motoron 11), a 25–50. években 19 (10) van a sávban, az összesített ütem pedig 0,55, illetve 0,49.

Ami kívül maradt: a választási demokráciák ritkábban váltanak típust (0,46 a 0,49–0,71 helyett), mert demokráciából hibrid rendszer ritkábban lesz (évi 0,92% az 1,25–1,51% helyett); a hibrid rendszerek viszont gyakrabban csúsznak versengő autoriter rendszerbe (évi 6,2% a legfeljebb 5,2% helyett), és többször romlanak a dokumentáltnál; a 20 és 30 éves indexváltozás felső tizede kicsi (0,23 a 0,27–0,35, illetve 0,26–0,28 a 0,33–0,42 helyett); a zárt rendszerek hirtelen javulása ritka (évi 1,3% az 1,9–3,2% helyett); az emelkedések 40%-a félig visszafordul öt éven belül (dokumentált 18–32%), és a váltások 8,2%-a két éven belül (4,1–7,2%). Az utóbbi kettő a javítás előtt a sávban volt: ez visszalépés.

**Szilárd demokráciák.** A 0,85 feletti indexű liberális demokráciák közül 25 év alatt 618-ból 3 jutott hibrid vagy annál rosszabb rendszerbe (mindhárom Jamaica; a régi motoron 618-ból 2; a dokumentált ablakokban egy sem). A tizenkét legnagyobb gazdag demokrácia (köztük az Egyesült Államok, Németország, Japán, Franciaország, az Egyesült Királyság, Dél-Korea) közül egyik sem.

**A rezsimek sorsa.** Hol tart egy ország tíz, illetve huszonöt évvel később (demokrácia / hibrid / versengő autoriter / zárt autokrácia, %), és a besorolásból kilépő váltások mekkora része vezet felfelé:

| | Dokumentált | 8 × 25, régi | 8 × 25, új | 6 × 50, régi | 6 × 50, új | 3 × 100, régi | 3 × 100, új |
|---|---|---|---|---|---|---|---|
| Versengő autoriter: a kilépő váltásokból felfelé | 55% | 63% | 56% | 62% | 63% | 68% | 67% |
| – 10 év múlva | 10 / 20 / 53 / 17 | 14 / 23 / 37 / 25 | 13 / 20 / 45 / 22 | 12 / 22 / 39 / 27 | 14 / 25 / 41 / 20 | 11 / 25 / 39 / 25 | 17 / 22 / 42 / 19 |
| – 25 év múlva | 20 / 30 / 30 / 19 | 32 / 24 / 24 / 20 | 15 / 26 / 36 / 23 | 21 / 21 / 26 / 31 | 26 / 25 / 28 / 21 | 25 / 22 / 24 / 29 | 28 / 24 / 29 / 18 |
| Hibrid: a kilépő váltásokból felfelé | 50% | 53% | 48% | 54% | 46% | 54% | 49% |
| – 10 év múlva | 26 / 48 / 19 / 7 | 31 / 49 / 9 / 10 | 34 / 39 / 19 / 9 | 31 / 50 / 10 / 10 | 28 / 40 / 22 / 10 | 28 / 54 / 9 / 9 | 25 / 48 / 17 / 10 |
| – 25 év múlva | 41 / 27 / 18 / 15 | 48 / 29 / 9 / 15 | 49 / 23 / 17 / 11 | 51 / 33 / 6 / 10 | 41 / 27 / 21 / 11 | 44 / 40 / 7 / 10 | 38 / 35 / 15 / 12 |
| Zárt autokrácia 10 év múlva | 8 / 8 / 18 / 67 | 4 / 7 / 9 / 80 | 4 / 8 / 14 / 74 | 4 / 6 / 8 / 82 | 5 / 9 / 13 / 73 | 4 / 5 / 7 / 84 | 6 / 8 / 14 / 72 |
| – 25 év múlva | 14 / 13 / 21 / 52 | 6 / 10 / 11 / 73 | 8 / 14 / 17 / 61 | 7 / 10 / 10 / 73 | 9 / 14 / 17 / 60 | 8 / 8 / 8 / 76 | 10 / 13 / 17 / 60 |

A versengő autoriter rendszerek tartósabbak lettek (tíz év múlva 45%-uk maradt a típusában, a javítás előtt 37%, dokumentált 53%), és a kilépő váltásaikból a dokumentálthoz hasonló rész (56%) vezet felfelé; hosszabb futásokban ez az arány 63–67%. A hibrid rendszerek sorsa közel van a dokumentálthoz, de többen lépnek belőlük demokráciába. A zárt autokráciák 74%-a zárt tíz év múlva (a javítás előtt 80%, dokumentált 67%).

**A világ egésze.** A rezsimtípusok megoszlása (liberális demokrácia / választási demokrácia / hibrid / versengő autoriter / zárt autokrácia / totalitárius; a kezdőnapon 53 / 49 / 23 / 23 / 45 / 3 ország) a futások átlagában: 25 év után 63 / 48 / 23 / 24 / 35 / 2, 50 év után 73 / 50 / 24 / 19 / 29 / 1, 100 év után 87 / 56 / 19 / 15 / 19 / 0. A versengő autoriter rendszer így nem tűnik el a világból (a régi motoron 100 év után 6 ilyen ország maradt), és a típusok 100 év utáni aránya (73 / 10 / 8 / 10%) a dokumentált évi átmenetekből levezetett sávokban van vagy a szélükön (45–74 / 11–14 / 8–14 / 7–27%). Az átlagos demokráciaindex viszont ugyanúgy emelkedik, mint korábban: 0,566-ról 25 év alatt 0,592-re, 50 év alatt 0,631-re, 100 év alatt 0,695-re (a régi motoron 0,597, 0,628 és 0,673). A hosszú távú emelkedést ez a javítás nem szüntette meg, a száz év végén kissé nagyobb is; ez modellkorlát, nem előrejelzés.

**Ismétlődő pályák.** A nyolc 25 éves futásban egyetlen ország járta be mindig ugyanazt a változó pályát (Bahama-szigetek: választási demokráciából liberális demokrácia, egy lépés), a hat 50 éves futásban kettő (Málta és Románia, ugyanaz az egy lépés). A nyolc 25 éves futás egyikében sem változott 38 ország (34 liberális demokrácia, egy választási demokrácia, három zárt autokrácia).

| Ország | 8 × 25 év (a futások pályái; 0 = liberális demokrácia, 1 = választási demokrácia, 2 = hibrid, 3 = versengő autoriter, 4 = zárt autokrácia, 5 = totalitárius; ahol az ország a játszott ország volt, a futás kimarad) | 6 × 50 év |
|---|---|---|
| Törökország | 3→4→3→1 · 3→2→1→0 · 3→4→3→2→1 · 3→4→2→1→0 · 3→4 · 3→2→1 · 3→4→3→1→0 · 3→4 | 3→4 · 3→4→3→2→1 · 3→2→1→0 · 3→1 · 3→2→1→2→4→2→1→0 · 3→2→1 |
| India | 2→1→3→2→1→0 · 2→3→2→1→0 · 2→3→4→3→1 · 2→3→4→3→2→1 · 2→3→4→3→4→2→1 · 2→3→2→1 · 2→4→3→2→1→2 | 2→4→3→2→1→0 · 2→3→4→3→4→3→2→1 · 2→3→2→1→2 · 2→3→4→3→2→1→0 · 2→3→4→3→2→3→4→3→2→1 · 2→3→2→1 |
| Haiti | 4→2→1 · 4→1→4→1 · 4→2→1→3→1→3→1 · 4→3→2→3→4 · 4→2→1 · 4→2→3→4 · 4→2→1→2→1 · 4→2→1→3→1 | 4→2→1 · 4→2→1→3→1 · 4→2→1 · 4→2→1 · 4→2→1→3→1 · 4→2→1→3→1 |
| Nigéria | 2→3→4 · 2→3→4→3→2 · 2→4→3→2→4 · 2→1→3→4→2→1→2→3→2→1 · 2→4→3→1→3→4→3 · 2→4→3→1→2→3→4→2→3 · 2→3→4→3→2→4→2→1 · 2→4→3→1→2→3→2→4→3→2→1 | 2→3→2→3→4→3→2→4→3→1 · 2→3→2→4→3→2 · 2→3→2→3→4→3→2→1→4 · 2→4→3→2→1→2→3→2 · 2→3→2→1→2→4→3→2→1→4→1 · 2→3→4→3→4 |
| Szingapúr | 2→3→4 · 2→3→2→1→2 · 2→1→0→1 · 2 · 2→3→4→3 · 2→3→4 · 2→1 · 2→3→4→3 | 2→3→4 · 2→3→2→1→2→3→2→3→2→4→3→2→1→0 · 2→3→2→1→2→3→2→1→2→3 · 2→3→4→5→4 · 2→3→4→3→2→1→2→3→2→1→2→3 · 2→3→4→3→4 |
| Mexikó | 1→2→3→4→3→2→1 · 1→2→3→2→1 · 1→2→3→2→1 · 1→2→3→2 · 1→2→3→2→1 · 1→2→1→2→3→2 · 1→2→3→2→3→2 · 1→2→3→2→1→2 | 1→2→3→2→1→2→3→2 · 1→2→3→2→1→3→2→3→2 · 1→2→1→2→3→4→3→2 · 1→2→3→4→3→4→3→1→2→1 · 1→2→3→2→1→2→4→3→2→1→3→1→2 · 1→2→3→1→2 |
| Indonézia | 1→2→3→4→2→1→2 · 1→2→3→2 · 1→2→3→4→3→1 · 1→2→3→4→3→1→2→3 · 1→2→3→2 · 1→2→3→4→3→2→1 · 1→2→3→2→1→2→3 · 1→2→3→4→3→2→1 | 1→2→3→4→3→2→1→3→1→0 · 1→2→3→2→1→2→3→2→1→2→3→2→1→2→3→2 · 1→2→3→2→1→2→3→2→3→2→1→2→3 · 1→2→3→4→3→2→1→2→3 · 1→2→3→2→1→2→3→2→3→2 · 1→2→3→4→3→2→1→2→3→2→1→2→3→2→1→2 |
| Tanzánia | 2→3→4 · 2→3→4→3→2→4→3→2→1→2 · 2→3→4→3 · 2→3→4→3→4→3 · 2→3→4→3 · 2→3→4→3 · 2→3→4→3→4→3 · 2→3→2→3→4→3→2 | 2→3→4→3→4→3→2→1→2→4 · 2→3→4→3→4→3→2→3→4→3→1→2→3 · 2→3→4→3→2→1→2→3→2→1→2→3 · 2→3→2→1→2→3→2→1→2→3→4 · 2→3→4→3→2→3→4→3→4 · 2→3→2→3→2→1→2→3 |
| Banglades | 4→3→2→1 · 4→3→2 · 4→3→2→3 · 4→3 · 4→2 · 4→3→2→3 · 4→3→2 · 4→3→2 | 4→3→2→4→2 · 4→3→2→1 · 4→3→2→1 · 4→3→2→1→2 · 4→3→2→3→4→3→2 · 4→3→2→3→4→3→2→1→2 |
| Tunézia | 2→3→4→3→4→2→1→2 · 2→3→2→1 · 2→3→4→3→4→3 · 2→3→2 · 2→3→4→3→2→1 · 2→3→2→1→2→3→4→2→1 · 2→3→2→1→2 · 2→1→2→3 | 2→3→4→3→1 · 2→3→2→1→2→3→2→1 · 2→3→4→3→2 · 2→3→4→3→2→4→3→2 · 2→3→2→1→2→3→4→3 · 2→3→2→3→1→2→3 |
| Venezuela | 4→3→4→3→4→3→4→3 · 4 · 4→3→4→3→2 · 4 · 4→3→4→3→2→4→2→1 · 4→3→4→2→4→2→1 · 4→3→4→3→2→1 · 4→3→2 | 4→3→4→3→2→4→2→1→2 · 4→3→4 · 4→3→4→3→2→4→2→1→2→3→2→3→2→1 · 4→3→4→3→4→2→4→3→2→1→2 · 4→3→4→3→2→4→3→4→3→2→1→2→3 · 4→3→2→1→2→3 |
| Oroszország | 4→3→4 · 4 · 4 · 4 · 4 · 4→3→2→3 · 4 · 4 | 4 · 4→3→2→1 · 4→2→1 · 4→3→2→1 · 4→3→2 · 4→2→1 |
| Kína | 4→5 · 4 · 4 · 4 · 4 · 4 · 4 · 4→2→3 | 4→3 · 4→5→3→2→3→4 · 4 · 4 · 4 · 4→5→4 |
| Irán | 4 · 4→3→2→4→3→2→3→4 · 4→3→4→3 · 4→3 · 4→3→4 · 4 · 4 · 4→3→4 | 4→3→2→4→3→2→4→2→3→4 · 4→3→2→4→3→2→3→4 · 4→3→2→3→2→3 · 4 · 4 · 4 |
| Egyiptom | 4 · 4→3 · 4→3 · 4 · 4 · 4 · 4→3→4 · 4 | 4→3→4→3 · 4→3→4→2→1 · 4 · 4 · 4→3→2→4→3→2 · 4→3→2→3→2 |
| Szaúd-Arábia | 4 · 4 · 4 · 4 · 4 · 4 · 4 · 4 | 4→5→4 · 4→5→4 · 4→5 · 4→5→4 · 4 · 4 |
| Észak-Korea | 5 · 5 · 5 · 5→4 · 5→4 · 5→4 · 5 · 5→4 | 5→3→2→3→4 · 5→4→3→4 · 5→4→3→4→3→2→3→4 · 5→4 · 5→4 · 5→4→5→3 |
| Kuba | 4 · 4 · 4 · 4 · 4 · 4 · 4→3 · 4 | 4→3→4 · 4→3→4 · 4→3→4 · 4→3→4→5→4 · 4 · 4 |
| Jordánia | 3→1→0 · 3 · 3 · 3 · 3 · 3→2 · 3→0 · 3 | 3→1 · 3→1 · 3→1→0 · 3→1 · 3→0 · 3→1→0 |
| Egyesült Államok | 1→0→1→0 · 1→0 · 1→0 · 1 · 1 · 1→0 · 1→0 | 1→0→1→0 · 1→0 · 1→0 · 1→0 · 1→0 |
| Japán | 0 · 0 · 0 · 0 · 0 · 0 · 0→1 | 0 · 0→1 · 0 · 0 · 0 |
| Dél-Korea | 0 · 0 · 0 · 0→1 · 0 · 0 · 0 · 0 | 0→1→0 · 0→1 · 0→1 · 0→1 · 0 · 0 |
| Lengyelország | 0→1 · 0→1→0 · 0 · 0 · 0 · 0 · 0→1→0 · 0→1→0 | 0→1→0 · 0 · 0 · 0 · 0→1→0 |
| Németország | 0 · 0 · 0 · 0 · 0 · 0 · 0 | 0 · 0 · 0 · 0 · 0 |
| Franciaország | 0 · 0 · 0 · 0 · 0 · 0 · 0 | 0 · 0 · 0 · 0 · 0 · 0 |

Az azonos pálya ritka, az **azonos első irány** viszont több országnál a futások nagy részében megmarad. Öt ország (Elefántcsontpart, Indonézia, Mexikó, Togo, Tanzánia) mind a nyolc 25 éves futásban romlik egy osztályt az első öt évben: mind az öt országban csökkentek a dokumentált mutatók a kezdőnap előtti öt évben (átlagosan 2–18 ponttal), és a kormányoldal jogállami elkötelezettsége a modell becslése szerint gyenge (9–37/100). A folytatás futásonként más. Ez a modell korlátja: a kezdőállapotból következő első lépés túl biztos.

**A játszott ország a motorban.** Az új mechanizmusok a játszott országban nem működnek: ott a mutatókat a régi, folyamatos képlet mozgatja. A nyolc 25 éves futásban a játszott ország típusa ugyanúgy viselkedett, mint korábban: Magyarország és India hibrid rendszerből demokrácia lett, a többi demokrácia maradt; demokráciából egyik sem esett ki. A játszott ország a világ változásait a kereskedelmen, a szankciókon és a külkapcsolatokon át érzi.

**Amit ebben a körben nem mértem újra.** A következő négy bekezdés számai a rezsimdinamika javítása előtti motoron készültek (2026. december 30.); a pártok, az államformák és a játszott ország modellje ebben a körben nem változott, de a világ, amelyben működnek, igen, ezért a mostani értékek eltérhetnek. A 8 × 25 éves sorozatot a `tools/evolve.ts` programmal is lefuttattam a mostani motoron; ebből: a vezető kormánypárt cseréje a kezdőnapi besorolás szerint liberális demokráciában a választások 49%-a, választási demokráciában 44%-a, hibrid rendszerben 33%-a, versengő autoriterben 19%-a; kormányfőváltás országonként és évtizedenként 1,66 / 1,54 (liberális / választási demokrácia; dokumentált 2,3 / 2,4); a pártok elmozdulásának mediánja 10 év alatt 0,021, 20 év alatt 0,038 (dokumentált 0,038 és 0,061); a radikalizálódó és a mérséklődő pártok száma 1830 és 1561, az erősödő és a gyengülő demokratikus elkötelezettségűeké 1307 és 1431; állam- és kormányforma-váltás futásonként 9–16.

**Választási hatalomváltás** (négy 25 éves futás, 4058 választás; a választás előtti év besorolása szerint, a vezető kormánypárt cseréje): liberális demokrácia 53%, választási demokrácia 48%, hibrid rendszer 35%, versengő autoriter 14%, zárt autokrácia 0%. A dokumentált arány (a végrehajtó hatalom más párthoz kerül; zárójelben a részleges váltás, például a koalíció átalakulása): 44% (+14%), 40% (+19%), 21% (+23%), 15% (+18%), 12% (+16%). A versengő autoriter rendszerekben a gyakoriság megfelel a dokumentáltnak; a zárt autokráciákban a szimuláció választása soha nem hoz hatalomváltást. A versengő autoriter rendszer a választás után (demokrácia / hibrid / versengő autoriter / zárt, %; zárójelben a dokumentált):

| | 3 év múlva | 10 év múlva | az index változásának mediánja 3 év alatt |
|---|---|---|---|
| hatalomváltással (46, illetve 39 eset) | 4 / 46 / 43 / 7 (29 / 29 / 37 / 5) | 13 / 41 / 33 / 13 (29 / 35 / 21 / 15) | +0,057 (+0,100) |
| hatalomváltás nélkül (273, illetve 207 eset) | 4 / 12 / 72 / 12 (4 / 4 / 78 / 13) | 14 / 19 / 37 / 30 (6 / 14 / 56 / 23) | −0,005 (−0,006) |

A hatalomváltás után három évvel a rendszerek fele lépett feljebb (dokumentált: 58%), de demokráciává ritkábban válnak, és az index nyeresége a dokumentáltnak valamivel több mint a fele – ugyanannyi, mint a javítások előtt: a dokumentált közvetlen hatás beépítése ezt a különbséget nem szüntette meg, mert a folytatás az új kormány elkötelezettségén és a vitatott reformok sikerén múlik. Hatalomváltás nélkül három év alatt 16% lép feljebb (dokumentált: 8%; a javítás előtt 21%).

**Pártok és ideológiák.** A radikalizálódó és a mérséklődő elmozdulások száma a 25 éves sorozatban 1798 : 1579 (53 : 47), az 50 évesben 1372 : 1386 (50 : 50), a 100 évesben 559 : 730 (43 : 57); a demokratikus elkötelezettség erősödése és gyengülése 1366 : 1366, 1250 : 1100, illetve 639 : 485; a populizmus erősödése és gyengülése 2025 : 1472, 1607 : 1258, illetve 692 : 596. Előírt arány nincs: rövid távon a két irány kiegyenlített, évszázados távon a mérséklődés és a demokratikus elkötelezettség erősödése kerül túlsúlyba (összhangban a rezsimek hosszú távú javulásával). A kiinduló, legalább 5%-os pártok közül 30 év után 85–86%, 50 év után 78%, 75 év után 72% működik még; a pártok tényleges száma országonként átlagosan 3,8-ról 25 év alatt 4,9-re nő, utána 5,1–5,3 körül marad. Új párt a négy megvizsgált 25 éves futásban 1670 jelent meg (futásonként mintegy 420); az induló támogatottságuk mediánja 4%, a felső negyedé 7–8%, minden hatodik indul legalább 10%-kal, a legnagyobb 25%-kal.

**Állam- és kormányforma.** Futásonként 4–15 változás 25 év, 10–23 változás 50 év, 20–29 változás 100 év alatt. Alkotmányos folyamatok (indult / sikeres / elbukott): köztársaság kikiáltása népszavazással vagy parlamenti döntéssel 37 / 16 / 21 (8 × 25 év), 44 / 27 / 16 (6 × 50 év; egy a futás végén még tartott), 36 / 19 / 17 (3 × 100 év); áttérés parlamentáris kormányformára 13 / 6 / 7, 13 / 4 / 9, 10 / 6 / 4; áttérés elnöki kormányformára 0, 0, 2 / 2; világi állam 2 / 0 / 1 (egy még tartott), 0, 1 / 0 / 1. Megnyitás, felkelés vagy megegyezéses átmenet részeként további 34, 42, illetve 29 változás történt.

**A játszott ország hosszú távon** (`tools/longrun.ts`, a végleges motoron): Japánban 50 év alatt a győztes 11, illetve 12 választásból 4-szer változott (a leghosszabb győzelmi sor mindkét játszmában 4 választás), a kezdő pártok szavazataránya a végén 76%, illetve 58%, az egyikben új párt adott kormányfőt; az Egyesült Államokban 24 választásból (elnök- és félidős választások) mindkét játszmában 8-szor (a leghosszabb sor 6); az Egyesült Királyságban 9 választásból 5-ször, illetve 3-szor (a leghosszabb sor 2, illetve 5); a mai Magyarország 100 éves játszmájában 24-ből 14-szer (a leghosszabb sor 3), 24 párttal, a kezdő pártok szavazataránya a végén 33%, új párt is adott kormányfőt. Nyolc 50 éves magyar játszmában a győztes a választások 36%-án változott (32/89), a leghosszabb győzelmi sor 4–8 választás, a pártok száma 14–19, a kezdő pártok szavazataránya a végén 40–69%; új párt ebben a nyolcban nem adott kormányfőt. Hiba egyik játszmában sem volt. A különböző hírcímek aránya 79–91% (az Egyesült Államokban 80%, a 100 éves magyar játszmában 79%). A mentés tömörítés nélküli mérete 50 év után 11,3–12,5 MB (a játszott országtól függően), 100 év után 14,9 MB; a legnagyobb tételek a többi ország pártjainak ideológiai naplója és története, az intézményi fordulatok naplója, a szereplők és a választási archívum. Minden napló felső korlátos; a böngészőben a mentés tömörítve tárolódik.

**Korábbi mérések.** A következő alfejezetek a motor korábbi állapotán készültek (a vitatott átalakítások, a hatalmi kör, a pártrendszer-megújulás és a stabilizációs program előtt); a mechanizmusok bemutatására megmaradtak, de a számaik a végleges sorozattól eltérnek.

### Nyolc független, 50 éves, játékos nélküli futás

Négy játszott ország (Magyarország, Németország, Brazília, Lengyelország), kettő-kettő véletlenmaggal; mindegyik futás a teljes világot szimulálja 2026 végétől 2076 végéig.

**A világ rendszerei.** A 197 szuverén országból futásonként 139–148 rezsimtípusa egyszer sem változott. A besorolás futásonként 44–62 alkalommal javult és 28–35 alkalommal romlott. A szuverén országok átlagos demokráciaindexe 0,567-ről 0,572–0,586-ra változott.

| Rezsimtípus | Kezdőnap | 50 év múlva (a nyolc futás szélső értékei) |
|---|---|---|
| liberális demokrácia | 54 | 50–55 |
| választási demokrácia | 49 | 55–64 |
| hibrid rendszer | 23 | 27–32 |
| versengő autoriter rendszer | 23 | 7–10 |
| autoriter diktatúra | 45 | 41–50 |
| totalitárius rendszer | 3 | 0–4 |

A versengő autoriter rendszerek száma csökken: ez a típus a modellben a legkevésbé tartós, mert egy elvesztett választás után vagy megnyílik, vagy bezárul.

**Átmenetek típus szerint (a nyolc futás együtt).** Liberálisból választási demokrácia 93, vissza 76. Választási demokráciából hibrid rendszer 15, versengő autoriter 9. Hibridből választási demokrácia 86, versengő autoriter 67. Versengő autoriterből hibrid 182, választási demokrácia 15, autoriter diktatúra 53. Autoriter diktatúrából versengő autoriter 53, hibrid 1, totalitárius 7. Totalitáriusból autoriter 18, versengő autoriter 1. Mind a két irány minden szinten előfordul.

**Fordulópontok futásonként.** Vitatott választás 151–180, ellenzéki áttörés egyenlőtlen feltételek mellett 40–54, megsemmisített választás 0–4, katonai hatalomátvétel 8–20, a polgári kormányzás visszaállítása 8–20, utódlás 19–28, enyhülés 7–20, megtorlás 5–13, megnyitás 2–7, alapító választás 11–20, rendkívüli jogrend 0–6, alkotmányreform 1–2, a tüntetések kikényszerítette megnyitás 0–1. Ok nélküli rendszerváltás: 0. Államforma-váltás: 0 (a szabály létezik és tesztelt, de ezekben a futásokban a feltételei nem álltak elő).

**Mennyire más az egyik futás, mint a másik?** 94 ország rezsimtípusa változott legalább egy futásban: 20-é csak egyben, 24-é mind a nyolcban. A mind a nyolcban változó 24 ország közül egy sem járta be mind a nyolc futásban ugyanazt az utat; 17-nél legalább hét különböző út volt. Törökország például négy futásban megnyílt és választási demokrácia lett, négyben előbb bezárult (ebből háromban később újra megnyílt, egyben a végére választási demokrácia lett). Kuba hat futásban nem változott, kettőben többlépcsős átalakuláson ment át; Venezuela háromban nem változott, ötben igen, ebből kettőben választási demokrácia lett; Kína egy futásban totalitárius irányba fordult. Oroszország, Belarusz, Irán és Szaúd-Arábia besorolása egyik futásban sem változott.

**A pártok.** A külföldi pártok közül (nagyjából 600) a radikalizmus 128–149-nél nőtt és 209–227-nél csökkent érdemben (legalább 8 ponttal), a populizmus 70–107-nél nőtt és 158–171-nél csökkent, a demokratikus elkötelezettség 29–35-nél nőtt és 50–62-nél csökkent; a többi nem mozdult érdemben. Futásonként 88–117 új párt alakult. A játszott országban a pártok nagyjából fele mozdult el érdemben; politikus szervezte áramlat futásonként 11–24 alakult.

**A játszott országok.** A 99 parlamenti választás közül 91-nek volt előzménye a játszmában: ezek közül 44-en (48%) nyert más párt, mint az előzőn. A leghosszabb győzelmi sorozat futásonként 3–6 választás. A kormány élén álló párt (a ciklus közbeni váltásokkal együtt) 62-szer változott. Magyarország mindkét futásban hibrid rendszerből választási, majd liberális demokrácia lett, az egyikben közben vissza is esett (index 0,57 → 0,83 és 0,87). Lengyelország mindkét futásban liberálisból választási demokrácia lett (index 0,86 → 0,53 és 0,68). Németország és Brazília végig liberális demokrácia maradt. Az állapot mérete a végén 4,9–5,6 MB.

### Külföldi választások (két 40 éves futás)

| A választás idején érvényes rezsimtípus | Választás (futásonként) | A vezető kormánypárt váltott | Leghosszabb sorozat |
|---|---|---|---|
| liberális demokrácia | 497 | 49–58% | 11–14 |
| választási demokrácia | 441–444 | 50–52% | 11 |
| hibrid rendszer | 215–217 | 41–45% | 8 |
| versengő autoriter rendszer | 189–190 | 28–34% | 14–15 |

### A mai Magyarország hosszabb sorozaton

Tizenkét 25 éves játszmában a győztes öt választásból 1–4 alkalommal váltott (összesen 30/60), a leghosszabb győzelmi sor 2–5 választás; a pártrendszer négy játszmában alakult át (a kezdő pártok kisebbségbe kerültek, vagy új párt adott kormányfőt). Nyolc 50 éves játszmában a győztes 11 választásból 2–8 alkalommal váltott (összesen 40/88), a leghosszabb győzelmi sor 2–8 választás. (Ezt a húsz játszmát a megsemmisített választás szabályának javítása előtt mértem; a javítás utáni teljes, 98 játszmás sorozat a TESZTEREDMENYEK.md-ben van: ott a mai Magyarország nyolc 25 éves játszmájában 22/40, nyolc 50 éves játszmájában 54/88 a győztesváltás, a leghosszabb győzelmi sor 4 választás.)

### Szereplők a többi országban (négy 30 éves futás)

Négy független, 30 éves, játékos nélküli futás (Németország, Magyarország, Franciaország, Brazília nézőpontjából, más-más véletlenmaggal), a szereplők rétegével; az összehasonlítás alapja ugyanez a négy futás a réteg nélkül. A számok a réteg első változatára vonatkoznak, a pártok hosszú távú mozgásának újrahangolása előtt.

| Mutató (a 196 nem játszott országban együtt) | Futásonként |
|---|---|
| Szereplők a kezdőnapon | 3056, közülük 317 valós tisztségviselő; 620 pártnak van elnöke, 1423 áramlat |
| Pártelnökváltás | 1935–2045 |
| Elnökválasztás (ebből a hivatalban lévő megvédte a tisztségét) | 3212–3369 (1277–1383) |
| Az új elnök iránya: mérsékeltebb / élesebb / folytonos | 699–785 / 606–644 / 585–626 |
| Személy vezette pártszakadás | 87–113 |
| Új áramlat | 617–674 |
| Átlépés másik pártba | 107–142 |
| Visszavonulás (kitalált szereplők) | 2684–2826 |
| Kormányfőváltás; ebből valós személy távozása | 814–854; 168–183 |
| A lezárult pártelnöki megbízatások átlagos hossza | 8,5–8,9 év |
| A megbízatások megoszlása (2 évnél rövidebb / 2–5 / 5–10 / 10 évnél hosszabb) | 13–15% / 24–27% / 23–26% / 35–37% |
| Okkal ellátott események aránya | 100% (7784–8086 eseményből) |

A külföldi pártok közül azok, amelyek radikalizmusa 30 év alatt legalább 8 ponttal változott (a kezdőnapon is létező pártok, 617–634 futásonként):

| | A réteg nélkül | A réteggel |
|---|---|---|
| radikalizálódott / mérséklődött | 109/166, 115/157, 142/142, 124/167 | 64/100, 57/97, 62/84, 70/85 |
| populizmusa nőtt / csökkent | 49/123, 56/109, 80/105, 62/118 | 70/69, 84/69, 77/74, 76/80 |
| demokratikus elkötelezettsége nőtt / csökkent | 22/40, 24/44, 25/41, 22/42 | 22/29, 26/26, 30/29, 32/26 |

A radikalizálódó pártoknál a leggyakoribb fő ok a pártelnök irányvonala (27–44 párt futásonként), utána a tartós kirekesztettség (10–18), a vereség utáni irányváltás (8–18) és a válság (5–7); a mérséklődőknél a pártelnök irányvonala (45–52), a vereség utáni irányváltás (26–31), a kormányképesség keresése (6–15) és a kormányzati felelősség (2–11). A pártok hat dimenzión (gazdasági, társadalmi, nemzeti, demokratikus elkötelezettség, radikalizmus, populizmus) mért elmozdulásának mediánja egy futásban 10, 20 és 30 év után 0,020, 0,039 és 0,052 (a réteg nélkül 0,009, 0,035 és 0,048); a három álláspont-tengelyen 0,017, 0,033 és 0,043 (a réteg nélkül 0,000, 0,008 és 0,022).

### Amit a mérések alapján javítottam

A hosszú futásokban talált hibák a modellben voltak, nem a tesztek elvárásaiban; a javítások ezért a mechanizmust érintik. A legutóbbi kör (a többi ország teljes szimulációja) javításai:

**A rezsimdinamika javítása (2026. december 31.).** A szimulált világ a dokumentáltnál nyugodtabb volt, és az idővel tovább csendesedett. A mérés ezeket az okokat találta, mind a modellben:

- **A leépítés egyetlen területet ért, és magától abbamaradt.** A dokumentált romlások szélesek (kilenc mutatóból átlagosan 6,4 esik), és tovább tartanak. Most a megnyert átalakítás az erőfölény arányában a többi területet is eléri, és addig tart, amíg az állapot hordozza; a mélység mutatónként eltér, a választások esnek a legnagyobbat.
- **Kétszer számított ellenállás.** Az intézményi ellenállás a kísérlet esélyét és a sikerét is csökkentette, ezért a demokráciákban alig indult leépítés. Most csak a sikerről dönt; az esély fő mozgatója az elkötelezettség hiánya.
- **A demokráciából való kilépésnek nem volt útja a katonai hatalomátvételen kívül.** Most a már leépítő kormány elhalaszthatja vagy megsemmisítheti a választást, és a saját leépítése előnyt ad neki.
- **Minden hatalomátvétel zárt rendszert hozott létre.** Most a megelőző intézmények szintjétől függ, marad-e korlátozott választás.
- **A zárt rendszerekből alig volt kiút.** Most a szervezett ellenzékkel szemben álló vezetés nyomás alatt korlátozott választást engedhet, a felfüggesztett alkotmányos rend helyreállhat, és a megnyitás a választás után folytatódik.
- **A többi ország gazdasága szinte soha nem esett vissza, a bizalom csak a jövedelmet követte.** Ezért a világ gazdagodásával minden rendszer megszilárdult. Most van visszaesés, és a bizalmat a kormányzás is mozgatja.
- **Az elnöki rendszerek kormányai fokozatosan elvesztették az erejüket,** mert választás után mindig csak az elnök pártja számított kormánypártnak. Most a győztes elnök pártja a közel álló kisebb pártokkal együtt kormányozhat.
- **Kisebb hibák:** a hatalomátvétel miatti szankciók az első látszatválasztáskor megszűntek; a világ átlaghőmérséklete egy hiányzó sortörés miatt soha nem nőtt; az alkotmányos réteg rossz mezőből olvasta a hatalom személyhez kötöttségét; a besorolásváltás oka a mostani kormánypártokat nevezte meg azért is, amit az elődjük tett.
- **A felülvizsgálat által talált, még ebben a körben javított hibák:** a gazdag, szilárd demokráciák egy része elkötelezettnek számító kormány alatt is leépült (egy korábbi változatban a 0,85 feletti indexűek 5,5%-a, köztük Japán és Dél-Korea); a leépítés esélye alig függött az elkötelezettségtől; törés után valós személy maradt a rend élén; Banglades a kezdőnapon felfüggesztett rendként szerepelt, pedig a játék saját adatai szerint 2026 februárjában új kormányfő lépett hivatalba.


- **Folyamatos sodródás helyett vitatott átalakítások.** Korábban a külföldi országok mutatói havonta, simán követték a kormányoldal szándékát: az utak futásról futásra ugyanazok voltak, és az erős intézmények csak lassítottak, megállítani semmit nem tudtak. Most a változás területenkénti átalakításokban megy végbe, amelyek el is bukhatnak (lásd „Vitatott átalakítások”).
- **Személytelen utódlási szabály helyett hatalmi kör.** A zárt rendszerekben a vezetőváltás egyetlen esélyből következett, a rendszer belseje nem létezett. Most tömbök, hűség, irányvonal, utódlási rend és társadalmi igény adja az eseményeket (lásd „A hatalmi kör”).
- **A kezdőnapi elégedettség nem illett a havi képlethez.** A kezdőérték képlete nem ismerte a megszokott inflációt, ezért 17 tartósan magas inflációjú ország a padlóról indult (Törökország 15 ponttal a saját havi célértéke alatt), és az első években mindegyik futásban ugyanúgy megbukott a kormánya. A kezdőérték most a havi képlet kezdőnapi célértéke.
- **Elnökválasztás második forduló nélkül.** Az elnöki rendszerű országokban az elnököt a legtöbb mandátumot szerző párt adta, így a régi hatalom pártja a helyek 19–27%-ával is megtarthatta az elnökséget a megosztott ellenzékkel szemben. Most többség híján a két legerősebb jelölt között második forduló dönt; a kiesők szavazói a politikai távolság szerint oszlanak meg.
- **Kisebbségi kormány is átvitte az átalakításait.** A mandátumok 19%-ával rendelkező kormány átalakításainak 56%-a sikerült. A törvényhozás most vétószereplő: minél kisebb a kormányoldal a parlamentben, és minél erősebb a parlament, annál nagyobb az ellenállás.
- **Megnyitás után minden ország parlamentáris lett.** A megnyíló elnöki és félelnöki rendszerek hat futásból hatban parlamentáris köztársasággá váltak (Szudán, Dél-Szudán, Fülöp-szigetek). A megnyitás most megőrzi a kormányformát; parlamentáris áttérést csak a bukás után hatalomra került, új, elkötelezett többség indíthat, a régi hatalom pártja nem.
- **Ugyanaz a kormány felváltva szűkített és lazított.** A váltások 12%-a két éven belül visszafordult (a dokumentált arány 6%). Amit egy kormány a saját hatalma védelmében leépített, azt most nem ő állítja helyre; a helyreállítás a következő kormányra marad.
- **A berendezkedett kormányok is azonnal szűkíteni kezdtek.** Az alkalomból fakadó leépítés esélye a kormány erejétől függött, a hivatali idejétől nem: Szingapúr hat futásból hatban 2028 és 2032 között lett versengő autoriter rendszer. Most az alkalom az új erőfölényhez kötődik (a hivatalba lépés utáni évek), a kezdőnapi kormányoknál pedig ahhoz, hogy a dokumentált idősor szerint a kezdőnap előtti öt évben zajlott-e leépítés.
- **A leépítés mélysége nem függött az elkötelezettségtől.** A korlátok iránt 90/100-ban elkötelezett kormányoldal ritka kísérlete ugyanakkorát vitt le az intézményekből, mint a korlátokat elutasítóé (egy tesztvilágban az Egyesült Királyság így került ki a liberális demokráciák közül). A mélység most az elkötelezettség hiányával arányos.
- **Felkelések a választásokat tartó rendszerekben.** A hibrid és versengő autoriter rendszerekben a tartós elégedetlenség ugyanúgy felkeléshez vezetett, mint a zárt rendszerekben, pedig ott az elégedetlenségnek van választási csatornája. Most ahol a végrehajtó hatalomról választás dönt, a nyomás nagyobb része a választáson csapódik le (hat 30 éves futásban a felkelések száma 150-ről nagyjából 100-ra csökkent).
- **Pontatlan okszövegek.** A kezdőnapi kormányoknál a modell a hivatali időt a kezdőnap előtti utolsó választástól számolja; a szöveg ezt korábban „új kormányként” vagy a kormányzás teljes hosszaként írta le. Most „legalább ennyi éve kormányoz” szerepel, és a reformok „új kormány” indoka csak a játszma során hatalomra jutott kormányoknál jelenik meg; ahol a végrehajtó hatalom dokumentált birtokosa három évnél régebben van hivatalban, a kezdőnapi kormány nem számít frissnek.
- **A lemondó kormányfő a tisztségében maradt (játszott ország).** A botrány miatt lemondó vagy a pártja által menesztett kitalált kormányfő, illetve elnök a tisztségében maradt „volt politikusként” (az Egyesült Államok egyik 12 éves tesztjátszmájában derült ki). A lemondás most ugyanazt az utódlási szabályt indítja el, mint a visszavonulás.
- **Berendezkedett kormányok lépcsőzetes leépítése.** A kezdőnapon már hivatalban lévő, gyengén elkötelezett kormányok fenyegetés és válság nélkül is „alapértéken” nyúltak a rendhez, és az első lépés lendülete láncot indított (Szingapúrban nyolc 25 éves futásból hétben ugyanaz a leépítés, majd felkelés következett). A kezdőnapi kormánynak most nincs alapértéke: aki alatt a fennálló rend kialakult, az fenyegetés, tényleges válság vagy dokumentált, folyamatban lévő leépítés nélkül nem bontja tovább. A válság csak akkor hivatkozási alap, ha a válságmutató 20/100 felett van.
- **Elavult inflációs adat a kezdőállapotban.** Ahol a legutóbbi inflációs megfigyelés évekkel régebbi az adatállomány legfrissebb événél (Kuba, Szíria, Zimbabwe, Szudán és Jemen: 2022; Kongói DK: 2017), a modell a régi, kiugró értéket a kezdőnap állapotaként kezelte: Kuba minden játszmát 76%-os inflációval és azonnali válsággal kezdett. A hiányzó évekre a modell most lecsengéssel számol (a 8% feletti rész kétévente feleződik); ez becslés, nem adat, a dokumentált érték az adatfájlban változatlan.
- **Önfenntartó magas infláció, gazdaságpolitikai válasz nélkül.** A 15% feletti inflációval induló 17 ország (köztük Törökország, Argentína, Venezuela, Irán) a modellben 10–15 évig ugyanabban a válságban maradt, mert a többi ország modelljében nem volt stabilizációs politika; Törökországban emiatt minden futás ugyanarra a pályára vezetett. Most az ilyen országokban stabilizációs program indulhat, amelynek elindulása és sorsa az állapotból következik (szükség, felhatalmazás, közbizalom, a megszorítás ára); a program sikerülhet és el is bukhat, a krónikában okokkal szerepel.
- **Egyformává váló körzetek a játszott országban.** A pártok csoportonkénti kötődése néhány év alatt nullához tért vissza, az új pártok körzetről körzetre a legerősebb párt alapszintjét másolták, a területi átrendeződés pedig csak az alapszintek szórását őrizte. A körzetek ezért egyformává váltak, és a relatív többségű párt a szavazatok 26–32%-ával is megnyerte az egyéni körzetek 90–100%-át: a mai Magyarország egyik 50 éves játszmájában ugyanaz a párt tíz választást nyert egymás után, miközben a szavazataránya 66%-ról 20–26%-ra esett. Most a pártoknak tartós társadalmi bázisuk van, a körzetek közti különbség a kezdőnapi szinten marad (a mérce a 2014., 2018. és 2022. évi hivatalos körzeti eredmények szórása), az új pártok pedig saját területi mintázatot kapnak. Ugyanabban a játszmában a leghosszabb győzelmi sor hét választás, és a fölény a szavazatokból következik (az első négy győzelem 49–63%-os szavazataránnyal). Részletek: [VALASZTOI_MODELL.md](VALASZTOI_MODELL.md), „Területi különbségek”.
- **Hiányzó összeomlások a demokráciákban és a hibrid rendszerekben.** A katonai hatalomátvétel csak autoriter rendszert ért: három 25 éves futás 25 hatalomátvételéből egy sem történt választási demokráciában vagy hibrid rendszerben, pedig a dokumentált idősorban éppen ez a két csoport omlik össze hirtelen (évente 1,16%). Most a megingott stabilitás, a jövedelem, az ellensúlyok és a közeli előzmény együtt adja az esélyt; a hatalomátvétel hatása a dokumentált változásokhoz igazodik. Az első változat öt hibáját (a hatás alakja, az abszolút stabilitás mint kiváltó ok, az összefüggő tényezők szorzata, a jövedelem mértékegysége, a kezdőérték) a mérés mutatta ki; a leírás „A polgári kormányzás összeomlása” alfejezetben van.
- **A stabilitás kezdőértéke nem illett a havi képlethez.** A többi ország stabilitása a havi képlet saját egyensúlyánál jellemzően 9 ponttal magasabbról indult, ezért az első években minden országban lecsúszott, függetlenül attól, mi történt benne: az országok mediánja három év alatt 70-ről 62-re esett. A kezdőérték most a havi képlet kezdőnapi célértéke; a medián az első három évben 62-ről 60-ra, tíz év alatt 60-ra változik. Az intézményi bizalom kezdőértékét nem változtattam meg (a 196 országból 150-ben a jövedelemből következő célérték felett indul): az a forrásadatokból becsült érték, és a lassú közeledése a célértékhez a modell része.
- **Rendszerváltás a választáson kívül ott is, ahol van választás.** A versengő autoriter rendszerek a dokumentáltnál gyakrabban léptek feljebb (a kilépő váltások 70%-a, a dokumentált 55% helyett), és kevésbé voltak tartósak (tíz év múlva 33–41%-uk volt még versengő autoriter, a dokumentált 53% helyett); ebből fakadt, hogy Törökország a nyolc 25 éves futásból nyolcban demokráciává vált. A dokumentált adatokkal összevetve a választások kimenetele rendben volt (a hatalomváltás gyakorisága 17%, dokumentált 15%), a többlet a választáson kívüli utakból jött: a legitimációs válságból és a patthelyzetből születő megnyitás és megegyezés ugyanolyan eséllyel indult, mint a választás nélküli rendszerekben. A választási csatorna szorzója most ezekre is érvényes (lásd „A hatalmi kör”, választási csatorna).
- **A havi esély korlátja túl magas volt.** A polgári kormányzás összeomlásának havi esélyét 0,03 (évente mintegy 30%) korlátozta; a tartós válságban induló, szegény, gyenge ellensúlyú országokban a szorzat végig ezen a korláton állt. A legszegényebb, gyenge fékű cellában a szimulált arány évi 6,12% volt a dokumentált 4,00% helyett, és Nigériában a nyolc 25 éves futásból ötben 2029-ig megtörtént a hatalomátvétel. A korlát most 0,012 (évente mintegy 13%), a dokumentált kereszttábla legmagasabb cellájának (évi 5,7%) nagyjából kétszerese; a cella aránya 3,40%. Nigériában az arány így is magas maradt (nyolcból négy futásban 2028-ig), lásd az összeomlási szabály mérésénél.
- **Pontatlan okszöveg az ellenzéki választási győzelemnél.** Az esemény minden esetben „a kormány népszerűtlenségét” nevezte meg az elégedettség értékével, akkor is, ha az elégedettség közepes volt (egy esetben 53/100), ráadásul a kormányváltás utáni, megemelt értékkel. Most a tényleges tényezők szerepelnek: a kormányoldal választás előtti támogatottsága, a verseny torzításának mértéke, és ha fennáll, a választás előtti elégedetlenség és a tiltakozó mozgósítás.
- **Az ellenzéki választási győzelem hatása becsült érték volt.** A versengő autoriter rendszerben megnyert választás néhány mutatót kézzel megadott értékkel emelt (ellenzék +0,06, sajtó +0,04, választások +0,06, civilek +0,03). A dokumentált adatokban a 42 ilyen hatalomváltás után egy évvel a mutatók mediánja ennél többet változott, és máshol: a választások tisztasága +0,13, a választási szervek függetlensége +0,10, az ellenzéki jogok +0,06, a sajtó, az alkotmányos fékek és a szabadságjogok +0,03, a bíróságok és a civil társadalom +0,02, a parlament +0,01. A hatás most ezeket a mediánokat követi; a folytatás továbbra is az új kormány elkötelezettségén múlik.

A korábbi körök javításai:

- **Menetrendszerű kormányváltás.** A hangolás előtti nyolc futásban a játszott országokban a győztes a választások 76%-án váltott (68/90), a kormány élén álló párt pedig 98 választásra 86-szor. Az ok: az ellenzéki pártok a saját ügyük képviseletéért folyamatos előnyt kaptak, a kormánypártok nem. Most a kormánypárt is részesül a saját ügyéből, ha a teljesítmény a megszokottnál jobb, és veszít, ha romlik; az előny a hivatali idővel halványul.
- **Egyforma utak.** Több ország (Törökország, Szingapúr, India, Kuba, Jordánia) szinte minden futásban ugyanakkor, ugyanúgy változott. Három ok volt: a külföldi kormánypártok kopása alig függött a véletlentől, a tartósan magas infláció a padlón tartotta az elégedettséget, a jordániai típusú alkotmányreform pedig az eltelt időhöz volt kötve. Most a kormányok népszerűségének van lassan változó, véletlen összetevője; a kopás ott lassabb, ahol a sajtó nem szabad; a tartós inflációt a választók részben megszokják; a reformot a nyomás hozza el.
- **Elvesztett választás következmény nélkül.** A versengő autoriter rendszerekben az ellenzék győzelme mindig hatalomváltással járt. Most a gyengén elkötelezett, ellensúlyok nélküli hatalom egy része megsemmisíti a választást. (Az első változat hibásan a győztes elkötelezettségét nézte a távozó kormányoldalé helyett, ezért sosem lépett működésbe; a hibát az derítette ki, hogy a nyolc futásban egyetlen ilyen esemény sem volt. A választási kódon átmenő teszt azóta ezt őrzi.)

### Ismert korlátok

A lista számai a rezsimdinamika javításakor (2026. december 31.) mért világokból származnak. A későbbi változások (megbízatási szabályok, parlamenti adatok) után a fenntartott magokon megismételt mérés a [TESZTEREDMENYEK.md](TESZTEREDMENYEK.md) „A mérés megismétlése” bekezdésében van: ott a váltások üteme (0,59) és a zárt rendszerekből való kilépés (0,51) a dokumentált sávba került, egy 25 éves világban 17,9 ország zárul be, a hosszú futásokban pedig a hibrid rendszerek bezáródása és a demokráciák aránya a sáv fölé került.

- **A változások szerkezete eltér a dokumentálttól.** A besorolásváltások összesített üteme 25 éves futásban a dokumentált sávban van (0,57 a 0,56–0,72-ből), 50 és 100 éves futásban kevéssel alatta (0,53, illetve 0,49), mert a világ egyre nagyobb része liberális demokrácia, és az ritkán változik. A választási demokráciák a dokumentáltnál ritkábban (0,46 / 0,41 / 0,42 a 0,49–0,71 helyett), a hibrid rendszerek kissé gyakrabban váltanak (1,51 / 1,46 / 1,41 a legfeljebb 1,41 helyett), és öt éven belül többször romlanak. A húsz- és harmincéves nagy elmozdulások ritkábbak (0,23, illetve 0,26–0,28 a legalább 0,27, illetve 0,33 helyett): a modell változásai inkább oda-vissza mozognak, mint hogy évtizedekig egy irányba tartsanak; az emelkedések 36–40%-a öt éven belül félig visszafordul (dokumentált 18–32%). A kormányfők a demokráciákban a dokumentáltnál ritkábban cserélődnek, a pártok lassabban mozdulnak el, és a pártrendszerek lassabban újulnak meg; ezen a javítás nem változtatott. A gazdasági visszaesések ritkábbak a forrásadaténál (a nulla alatti évek aránya mintegy 6,6% a 9,4% helyett; a mérce három évből áll, bizonytalan).
- **A zárttá válás gyakorisága a dokumentált sáv alatt maradt.** Egy 25 éves világban 18,1 ország lesz demokráciából vagy hibrid rendszerből zárt autokrácia (dokumentált 19–25, a régi motoron 16,4). A demokráciák leépülése nagyrészt versengő autoriter rendszerben áll meg. A nem zárt országévtizedekre jutó belépés (0,127) a sávon belül van.
- **A szilárd demokráciák nagyon szilárdak.** Az erős intézmények fékje miatt a liberális demokráciák évtizedenként 0,04-szer váltanak típust (dokumentált 0,03–0,17), és az elmúlt két évtized dokumentált adatainál ritkábban lesz belőlük választási demokrácia.
- **A kezdőnapi kormányok visszafogottak.** Az a kormányzat, amely a kezdőnapon már hivatalban van, fenyegetés, válság vagy dokumentált leépítési folyamat nélkül nem nyúl a rendhez, akkor sem, ha csak nemrég lépett hivatalba (a forrásokból a kormányzó párt hivatali ideje a legtöbb országban nem állapítható meg). Ez az első egy-két évtized nyugalmának egyik oka.
- **Hosszú távon a világ demokratizálódik.** Az átlagos demokráciaindex 0,566-ról 25 év alatt 0,592-re, 50 év alatt 0,631-re, 100 év alatt 0,695-re nő, a liberális demokráciák száma 53-ról 100 év alatt átlagosan 87-re. A dokumentált évi átmenetekből ugyanebből a kezdőállapotból 100 évre mintegy 0,657 adódna. A javítás a típusok arányát közelítette a dokumentálthoz (több hibrid és versengő autoriter rendszer), az index emelkedését nem lassította. Az okok: a liberális demokrácia a modellben szinte végállapot; a versengő autoriter rendszerekből a század második felében évente 7–8% lép feljebb (dokumentált 4–6%); a demokráciából hibrid rendszerbe vezető lépés az évtizedekkel ritkul. A modellben nincsenek világméretű hullámok, csak a világirányzat mérsékelt hatása a megnyitásokra. Az évszázados kép feltevés, nem előrejelzés.
- **A zárt autokráciák valamivel tartósabbak a dokumentáltnál, és ritkán lesz belőlük közvetlenül demokrácia.** Tíz év múlva 72–74%-uk zárt (dokumentált 67%; a javítás előtt 80–84%), a zárt rendszerek hirtelen javulása évi 1,3–1,7% (dokumentált 1,9–3,2%). A versengő autoriter rendszerek 41–45%-a marad tíz évig a típusában (dokumentált 53%; a javítás előtt 37–39%), hosszabb futásokban a kilépő váltásaik 63–67%-a vezet felfelé (dokumentált 55%).
- **Több ország első lépése a futások többségében azonos.** Azonos pályát alig jár be ország, de öt ország (Elefántcsontpart, Indonézia, Mexikó, Togo, Tanzánia) mind a nyolc 25 éves futásban romlik egy osztályt az első öt évben, India mind a tizenhárom futásban előbb versengő autoriter vagy zárt rendszer lesz, és tizenegyben demokráciaként végez. A közös ok: a kormányoldal elkötelezettsége és a kezdőnap előtti, dokumentált folyamat meghatározza az irányt; a véletlen főként az időpontot és a folytatást változtatja. A megismételt mérésben a fenntartott magok nyolc 25 éves világának mindegyikében nyolc ország (Elefántcsontpart, Grúzia, Indonézia, Mexikó, Paraguay, Togo, Tunézia, Tanzánia) besorolása romlik az első öt évben.
- **A több osztályt átlépő fordulatok megoszlása eltér a dokumentálttól.** A hirtelen romlás a hibrid rendszerekben gyakoribb (évi 1,7–2,2% az 1,1–1,5% helyett), a választási demokráciákban a sávban vagy a szélén van (0,6–0,95%), a zárt rendszerek hirtelen javulása ritkább. A mért arányok a „Végleges sorozat” táblázatában vannak.
- **A stabilizációs program egyszerű modell,** és csak a többi országban működik: nem tesz különbséget a programok fajtái között, a siker esélye a közbizalomtól, a közhangulattól és a stabilitástól függ. Argentína a 2024-es (219,9%-os) inflációs adattal, a modell felső korlátján (120%) indul, mert a forrásban ennél frissebb megfigyelés nincs.
- **A játszott ország egyéni körzeteiben a győztes jutalma nagy.** A területi különbségek javítása után is előfordul, hogy 5–8 pontos listás előny az egyéni körzetek 80–89%-át adja, nagy (15 pont feletti) előnynél pedig a vesztes kevesebb körzetet tart meg, mint a hivatalos magyar eredményekben; a kormányoldal mandátumaránya ilyenkor 7–10 ponttal magasabb a dokumentáltnál, ami a kétharmados többség gyakoriságát is növeli. A többi játszható országban a körzetek közti különbség szintje modellfeltevés, nem hivatalos körzeti adat.
- **A játszott ország intézményi mutatói a régi, folyamatos képlettel változnak,** vitatott átalakítások, konszolidáció, hatalmi lépések, hatalmi kör, felfüggesztett rend, gazdasági visszaesés-modell és alkotmányos eljárás nélkül; ott a kormány és a parlament részletes modellje (képviselők, törvényjavaslatok) adja a politikát, és a játszott ország a mért futásokban demokráciából soha nem esett ki. A többi országban viszont nincs képviselői szintű parlament.
- **A becsült pártprofilok** (a külföldi pártok 46%-a) nem forrásadatok; a belőlük következő fordulatok ennyivel bizonytalanabbak. A középértékkel becsült kormánypártok például sosem semmisítenek meg választást, mert a modell nem feltételez róluk gyenge elkötelezettséget.
- **Valós személyhez a program nem rendel jellemvonást;** saját álláspontja csak ott van, ahol nyilvános besorolás dokumentálja. A valós vezetőjű pártok ezért a kezdeti években csak a többi mozgatórugó hatására változnak, és a vezetőváltás ideológiai hatása csak kitalált vezetőknél érvényesül. Valós személy életkoráról és egészségéről a program semmit nem állít; a hivatalának a végét a tisztség szabályai adják (lásd: A dokumentált tisztségviselők megbízatásának vége). A határidő nélküli tisztségeknél a modell a dokumentált születési évvel számol, de sem az életkort, sem az esélyt nem írja ki, és a távozás okát (visszavonulás, lemondás, halál) nem állítja. A megbízatások megengedett száma és hossza másodlagos forrásból származik, a megkezdett megbízatások száma becslés; a megbízatási korlát megkerülését a modell nem szimulálja.
- **A többi ország pártelnökei a kezdőnaptól kitalált szereplők.** A forrás csak a kormány- és az államfőt dokumentálja; hat országban (Brunei, Svájc, Koszovó, Palesztina, Dél-Szudán, Csád) a kormányfő neve a forrásban hiányzik, Svájc pedig a modellben elnöki rendszerként szerepel (a kollektív államfői testület nincs modellezve).
- **A hatalmi kör tömbjei rendszerszintűek:** a tömbök vezetői kitalált szereplők, a valós vezetőkről a modell semmit nem állít; a rendszer eseményei országszinten szerepelnek.
- **Az államforma változása egyirányú:** monarchiából vagy teokratikus államból köztársaság lehet, uralkodói kormányzásból alkotmányos monarchia; köztársaságból monarchia nem. Teokratikus fordulat a mért futásokban nem volt.
- **A választási esték képernyői** (Meridián TV, Unreal-kiadás) nem használják az új okmérleget; az Unreal-oldal ebben a körben nem változott, és a felhasználó gépe nélkül nem volt kipróbálható.
- **Az állapot mérete nőtt:** a mentés tömörítés nélkül 50 év után mintegy 12,0 MB, 25 év után mintegy 9 MB. A legnagyobb tételek a többi ország pártjainak ideológiai naplója és története, az intézményi fordulatok okokkal ellátott naplója, a szereplők és a választási archívum; mindegyik felső korlátos. A rezsimdinamika javítása több eseményt hoz létre, ezért országonként a kisebb súlyú bejegyzésekből (átalakítási kísérletek, új pártok) a legutóbbi tíz marad meg.
- **A polgári kormányzás összeomlása egyetlen formában jelenik meg:** a krónikában minden ilyen törés katonai hatalomátvétel, a fegyveres erőkről nincs adat a modellben, a szabály a játszott országra nem vonatkozik, és a válságon kívül nulla esélyt ad – ezért a kezdőnapon válságban lévő, szegény, gyenge ellensúlyú országokban (Nigéria) az első évek esélye magas.
- **A mérőeszköz „vezetőpárt-váltás” mutatója** (`tools/evolve.ts`) az országokat a kezdőnapi besorolásuk szerint csoportosítja; a választás előtti besorolás szerinti arányt külön mérés adja (lásd „Választási hatalomváltás”).
- **A minta kicsi a ritka eseményekhez:** 8, 6, illetve 3 futásból az államforma-váltás, a totalitárius fordulat vagy egy-egy ország pályájának gyakorisága csak durván becsülhető.

## Megismétlés

| Parancs | Mit csinál |
|---|---|
| `npm run polity -- HUN 50 mag hu-2026-12` | 50 éves önálló futás összesítése (ország, évek, véletlenmag, forgatókönyv vagy `-`) |
| `node tools/polity.ts DEU 50 mag - --json` | ugyanez géppel olvasható alakban |
| `node --test tests/polity.test.ts tests/polity50.test.ts` | a réteg tesztjei, köztük három 50 éves futás |
| `node --test tests/elite.test.ts` | a többi ország szereplőinek tesztjei |
| `node tools/constitution.ts HUN 50 a1 hu-2026-12` | az alkotmányos réteg mérése: változások, kísérletek és szerkezeti ellenőrzés (`--json`: géppel olvasható alak). A fenti táblázat futásai: `HUN 50 a1 hu-2026-12`, `DEU 50 a2 -`, `BRA 50 a3 -`, `JPN 50 a4 -`, `USA 50 a5 -`, `GBR 50 a6 -`, `FRA 100 c1 -`, `IND 100 c2 -` |
| `node --test tests/constitution.test.ts` | az alkotmányos réteg tesztjei |
| `node tools/evolve.ts DEU 25 a2 - --json > futas.json` | egy teljes világ önálló futása: minden ország rezsimpályája, fordulópontjai, választásai, pártmozgása és alkotmányos folyamatai (ország, évek, véletlenmag, forgatókönyv vagy `-`) |
| `python3 -I tools/evolve-summary.py <mappa> 25 "TUR,SGP,IND"` | több futás (a mappa `*.json` fájljai) összesítése a mércékhez: besorolásváltások osztályonként, változatlan országok, a demokráciaindex változása, ismétlődő pályák, pártrendszerek megújulása, a megadott országok pályái |
| `python3 -I tools/evolve-constitution.py <mappa>` | az alkotmányos folyamatok száma és kimenetele ugyanezekből a futásokból |
| `node --test tests/court.test.ts tests/contest.test.ts tests/renewal.test.ts` | a hatalmi kör, a vitatott átalakítások és a pártrendszer-megújulás tesztjei |
| `node --test tests/causes.test.ts` | a krónika okai és a választási okmérleg tesztjei (két 12 éves futás) |
| `python3 -I tools/data/vdem.py <pyreadr mappa> <vdem.RData> <vparty.RData> data/world` | az adatfájlok újraépítése a letöltött V-Dem csomagból (a program fejléce leírja a lépéseket) |
| `python3 -I tools/data/vdem-elections.py <pyreadr mappa> <vdem.RData> data/world/vdem-elections.json` | a választási hatalomváltás dokumentált adatainak (1821 választási év, 1990–2025; a mérce ebből 1675-öt értékel) újraépítése ugyanabból a csomagból |
| `node tools/bench/sim-panel.ts HUN a1 25 ki/a1-HUN-25.json --focus` | egy játékos nélküli világ éves panelje (rezsimtípus, demokráciaindex, mutatók, fordulópontok, a változások okai); a végleges sorozat tizenhét világa ezzel készült |
| `node tools/bench/doc-panel.ts ki/doc.json` | ugyanez a dokumentált idősorból |
| `node tools/bench/panel-stats.ts ki/a*.json --common ki/doc.json [--each] [--json] [--from 25 --to 50]` | a panelek statisztikái, a dokumentált és a szimulált adatokra ugyanazzal a számítással |
| `node tools/bench/suspended-documented.ts` | a felfüggesztett választások utáni rendek dokumentált sorsa |
| `node tools/bench/economy.ts HUN a1 25 ki/e1.json`, majd `node tools/bench/economy.ts --table ki/e*.json` | visszaesések, bizalom, hatalomátvételek és szankciók a többi országban, a forrásadatok mellett |
| `node --test tests/consolidation.test.ts tests/openings.test.ts tests/environment.test.ts tests/dynamics.test.ts tests/turning.test.ts` | a rezsimdinamika tesztjei |
| `node tools/bench/regime-fates-documented.ts` | dokumentált mérce: a rezsimek sorsa 10 és 25 év múlva, a kilépő váltások iránya |
| `node tools/bench/turnover-documented.ts`, `node tools/bench/after-election-documented.ts` | dokumentált mérce: a választási hatalomváltás gyakorisága a választás előtti besorolás szerint, és a besorolás 3, 5, 10 évvel a választás után |
| `node tools/bench/turnover-effect-documented.ts` | dokumentált mérce: a tíz mutató változása a hatalomváltás körül (ebből származnak az ellenzéki választási győzelem hatásának állandói) |
| `python3 -I tools/bench/regime-fates.py <mappa…>` | a rezsimek sorsa a szimulációban, a `tools/evolve.ts` kimeneteiből, a dokumentált értékek mellett |
| `node tools/bench/breakdowns.ts HUN a1 25 > ki/a1.json`, majd `python3 -I tools/bench/breakdowns-summary.py ki/*.json` | a polgári kormányzás hirtelen összeomlásainak mérése a dokumentált kereszttáblához (a táblázat nyolc futása: `HUN a1`, `DEU a2`, `USA a3`, `JPN a4`, `FRA a5`, `BRA a6`, `IND a7`, `POL a8`). A kereszttábla dokumentált értékei a program állandói: a jövedelemadatok (Világbank, névleges egy főre jutó GDP) letöltött idősorából készültek, amely nincs a tárolóban |
| `node tools/bench/elections.ts HUN a1 25 > ki/v1.json`, majd `python3 -I tools/bench/elections-turnover.py ki/v*.json` és `python3 -I tools/bench/elections-after.py ki/v*.json` | a szimuláció választásai a választás előtti besorolás szerint: hatalomváltás, a verseny torzítása, a besorolás 3, 5, 10 évvel később (a fenti négy futás: `HUN a1`, `DEU a2`, `USA a3`, `JPN a4`) |
