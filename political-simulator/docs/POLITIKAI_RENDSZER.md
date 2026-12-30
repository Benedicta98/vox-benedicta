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

**Valós személyek.** A program valós személyhez nem rendel sem jellemvonást, sem egyéni ideológiai álláspontot: a valós politikus a játékban a pártja hivatalos irányvonalát képviseli, pártelnökként nem húzza el a pártot, és áramlat sem szerveződik köré. A felület áramlat élén csak kitalált, a pártban ma is tevékeny szereplőt nevez meg (a kezdőnapi áramlatoknak a valós adatokból felépített pártokban nincs megnevezett vezetőjük). Személyiségprofilja és saját álláspontja csak kitalált szereplőnek van. A „politikai befolyás” a játékbeli tisztségből és ismertségből számolt érték, nem a személy értékelése.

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
- Valós személy csak a kezdőnapon dokumentált kormány- és államfő (név, tisztség, a hivatal kezdete, születési év a Wikidata-kivonatból). Jellemvonást, saját álláspontot és pártállást a program nem rendel hozzájuk (a forrás a pártállásukat nem tartalmazza), ezért párt nélkül szerepelnek. Velük egyetlen szimulált esemény történhet: „távozott hivatalából (szimulált esemény)”. Dokumentált nyilvános álláspontot jelenleg egyetlen valós személyhez sem tölt be a program (`stanceOfReal` üres); ha lesz ilyen forrás, ide köthető be.
- Minden más szereplő kitalált, és a szövegek így jelölik („kitalált szereplő”). Pártonként egy elnök, két–öt vezető politikus és egy–három áramlat van (a derékhad, és a nagyobb pártokban a párt legjellegzetesebb tengelyén eltérő szárnyak), az áramlatok élén a párt kitalált politikusai állnak. A kitalált szereplőnek hét jellemzője (ambíció, lojalitás, karizma, szakmai kompetencia, integritás, tárgyalókészség, vezetői képesség), saját álláspontja a négy fő tengelyen, saját hangja (radikalizmus, populizmus) és saját demokratikus, illetve jogállami elkötelezettsége van.
- A nevek az ország névkészletéből származnak, egy országon belül nem ismétlődnek, és ismert valós személy nevét nem kaphatják. Ugyanaz a véletlenmag ugyanazokat a szereplőket adja, más mag másokat. Régi mentésben a réteg betöltéskor pótlódik, ugyanazzal az eredménnyel, mintha a kezdőnapon jött volna létre.
- A gyűjtőpártoknak („Egyéb”, „Függetlenek”) és a pártrendszer adatai nélküli országok helykitöltő tömbjeinek („Kormányzó erők”, „Egyéb erők”; 35 ország) nincs elnökük és áramlatuk: ott csak a dokumentált tisztségviselők és a kormányváltáskor hivatalba lépő kitalált kormányfő szerepel.

**Mi történik velük.** Minden esély az állapotból számolt érték; a véletlen csak a kimenetek között dönt, és minden esemény okai ugyanebből az állapotból származnak.
1. *Az elnök húzása.* Az elnök a saját álláspontja, hangja és elkötelezettsége felé húzza a pártját: erősebben, ha nagy a tekintélye (karizma, vezetői képesség, választási mérleg) és egységes a párt; a megbízatása első két évében többszörös erővel, és még erősebben, ha vereség vagy tartós visszaesés után kapott felhatalmazást az irányváltásra. A hang gyorsan változik az elnökkel, a program ugyanilyen ütemben, a demokratikus és jogállami elkötelezettség feleolyan gyorsan. Két év után az elnök hangja is alkalmazkodik a pártja hangulatához (az ambiciózusé gyorsabban, az elveihez ragaszkodóé lassabban). A párt naplójában az ok: „a pártelnök irányvonala”.
2. *Áramlatok.* Az áramlat hűsége attól függ, mennyire esik egybe az iránya az elnökével, mennyit esett a párt a csúcsához képest, kormányon van-e, és mennyire jó tárgyaló az elnök. Megosztott pártot (60/100 alatti egység) az áramlatok a saját súlypontjuk felé visznek. Vesztes vagy megosztott pártban a vonaltól eltérő, ambiciózus politikus körül új áramlat szerveződhet.
3. *Elnökválasztás.* Világos vereség vagy a kormány elvesztése után az elnök lemondhat, vagy kihívója akad; az esély a vereség súlyából, az ismételt vereségből, az elnök tekintélyéből és a párt egységéből adódik. Választástól függetlenül is lehet kihívás: tartós visszaesés, megosztottság, hosszú hivatali idő, hosszú ellenzéki lét és ambiciózus vetélytárs együtt adja az esélyét. A jelöltek a párt legambiciózusabb vezető politikusai (és az elnök, ha nem mondott le). A testület két szempont között súlyoz: a tagság súlypontja (az áramlatok súlyával számolt közép, a párt saját irányában valamivel kijjebb; mély elégedetlenség idején élesebb hanggal) és a választhatóság (közelség ahhoz, ahová a párt szavazói távoztak, ennek híján a választói középhez). Az elvhű pártban az első, a gyakorlatias, kormányra törő pártban a második számít többet; ehhez jön a karizma, a vezetői képesség, az ismertség és a jelölt saját áramlatának súlya. Rögzített irány nincs: hogy a párt mérséklődik vagy élesebb hangra vált, az a győztes személyéből következik. Ahol a vereség után elnököt választ a párt, a korábbi személytelen válasz (6. pont fent) helyébe ez lép; ahol nincs elnökválasztás, a személytelen válasz marad.
4. *Szakadás, átlépés, beolvadás.* A hűségét vesztett, elég nagy áramlat a vezetője mögött kiválhat: az új párt az áramlat irányát és a támogatottság egy részét viszi magával, a szülőpárt elkötelezettségét örökli, elnöke az áramlat vezetője. Kis pártból, illetve a bejutási küszöb alatti várható támogatottsággal ritkán válik ki áramlat. A sérelmet hordozó, kevéssé lojális politikus átléphet a hozzá közelebb álló pártba. A szimulációban alakult, képviselet nélkül maradt, 3% alatti párt beolvadhat a hozzá legközelebb állóba, vagy megszűnhet. A szimulációban frissen megjelenő pártnak alapítója van, és a párt az ő irányát veszi fel.
5. *Pályák.* A kitalált szereplők öregszenek; 58 év fölött növekvő eséllyel visszavonulnak, ahogy az is, aki alulmaradt a párt vezetéséért folyó versenyben. Helyükre új vezető politikusok lépnek. Valós személyről a program sem életkorra, sem egészségre utaló eseményt nem készít: a dokumentált kormányfő távozásának esélye a hivatali időből és a kormány vezető pártjának visszaeséséből adódik, a szöveg pedig csak ennyi: „távozott hivatalából (szimulált esemény)”.
6. *Kormányfő és államfő.* Kormányváltáskor a kormány vezető pártjának elnöke lesz a kormányfő (nem új, véletlen név), és ugyanaz a személy marad, amíg hivatalban van; ha a kormány vezető pártja elnököt cserél, parlamentáris rendszerben az új elnök veszi át a kormányt. Az államfőválasztáson a pártok egy-egy vezető politikusukat jelölik; a közvetlen választáson a jelölt karizmája és kompetenciája korlátos mértékben számít. Az elnöki rendszer hivatalban lévő elnökének újraindulása a közhangulattól és a pártja támogatottságának alakulásától függ.
7. *A kormányfő személye számít.* A kitalált kormányfő saját elkötelezettsége és hangja beleszámít a kormányoldal mandátummal súlyozott értékébe (20–50%-os súllyal, a vezetői képességétől függően; elnöki rendszerben jobban), és innen hat az intézményi dinamikára. Ha az eltérés érdemi, a rendszerváltás okai között szövegesen megjelenik: „a kormányfő (név, kitalált szereplő) elkötelezettsége gyengébb a pártjáénál”. Valós kormányfőnél csak a pártok értékei számítanak.
8. *A pártelnök és a támogatottság.* Az elnök karizmája, kompetenciája és vezetői képessége korlátos (legfeljebb néhány százalékpontnyi), lassan érvényesülő többletet vagy hátrányt ad a pártjának; az új elnök kezdeti lendülete másfél év alatt elfogy, a hat évnél hosszabb vezetés kopik.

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
- **Siker esetén** a terület mutatói egy–két év alatt gyorsan változnak, amíg az átalakítás tart, vagy amíg a kormány meg nem bukik.
- **Amihez nem kell reform.** A sajtó, a civil szervezetek és az ellenzék zaklatása, a jogok tiszteletben tartása és a választások lebonyolítása a kormány magatartásán múlik: kormányváltás után ezek maguktól, gyorsan rendeződnek.

**Hatalomféltő átalakítás.** A hivatalban lévő kormány akkor is tágíthatja a saját mozgásterét, ha az elvi alapállása nem tér el a kiinduló szinttől. Az esély annál nagyobb, minél gyengébben elkötelezett a kormányoldal a hatalmi korlátok iránt, minél nagyobb az ereje, minél gyengébb az intézményi ellenállás (ez négyzetesen számít: erős ellensúlyok mellett a kísérlet ritka), minél inkább fenyegeti a bukás vagy válság, és minél több a leépíthető. Erősen elkötelezett kormányoldalnál az esély gyakorlatilag nulla. A siker felbátorít: a következő években nagyobb eséllyel jön újabb terület; a bukás megtöri a lendületet.

**Reformlendület.** Ennek tükörképe: az a kormányoldal, amely a fennállónál erősebb korlátokat fogad el, reformba kezdhet. Az esélyt az elkötelezettsége, a fennálló szint és az általa elfogadott szint különbsége, a reformot követelő mozgósítás, az uniós csatlakozási folyamat és a hivatalba lépés utáni évek adják. Siker esetén a terület mutatói az elfogadott szint felé zárkóznak; vétószereplők megakaszthatják.

Minden indulás és minden bukás naplózott esemény, számszerű okokkal és következményekkel. A szöveg országszintű: személyt nem nevez meg, valós szereplőnek nem tulajdonít szándékot. A játszott országban ez a mechanizmus nem működik: ott a törvényhozás a játék része, a mutatók a folyamatos képlet szerint követik a kormányoldalt.

**Mikor nyúl a kormány a rendhez?** A hatalomféltő átalakítás esélyében négy tag adódik össze: a fenyegetettség (zuhanó támogatottság), a válság (amely rendkívüli lépésekre ad hivatkozási alapot), az új erőfölény (a játszma során hatalomra jutott kormány az első nyolc évben rendezkedik be), és egy kis alapérték. Az a kormányzat, amely alatt a kezdőnapi szint kialakult, fenyegetés és válság nélkül ritkán nyúl a rendhez, mert a fennálló rend neki felel meg. Kivétel, ha a dokumentált idősor szerint a kezdőnap előtti öt évben éppen leépítés zajlott (a kilenc intézményi mutató átlaga legalább 6 ponttal csökkent): ott a folyamat a szimulációban sem áll meg magától. Ez nem találgatás: a kezdőév előtti öt év változása a V-Dem-idősorból jön (`seed.ts: vdemTrend`).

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
| megegyezéses átmenet | tartós patthelyzet a vezetés és a tiltakozók között, reformpárti tömbök, társadalmi igény | a vezetés és az ellenzék megállapodik a szabad választásról; a régi vezetés az alapító választásig marad |
| tüntetések kikényszerítette megnyitás | nagy mozgósítás, gyenge szorítás, bizonytalan erőszakszervezet | a vezetés távozik; uralkodói vagy vallási vezetésnél az államforma is megváltozhat |
| palotaforradalom | nagy súlyú, hűtlen tömb gyenge vezetéssel szemben (monarchiában csak az uralkodóházon belül) | a rendszer marad, az irányvonal a győztes tömbét követi |
| meghiúsult hatalomátvétel | ugyanaz, de a kísérlet elbukik | a tömb élére új vezető kerül, a vezetés szigorít |
| tisztogatás | erős vezetés, hűtlen tömb | most félelem, később sérelem |
| hatalomkoncentráció | kollektív vezetés, szilárd helyzetű vezető | az intézmények mozgástere szűkül, a hatalom személyhez kötötté válik |
| felülről indított reform | reformpárti irányvonal, szilárd szorítás | havonta kis lépésekben javuló mutatók; a keményvonalas tömbök visszafordíthatják, a végén megnyitás következhet |
| szigorodó irányvonal | keményvonalas irány | havonta kis lépésekben romló mutatók (hibrid rendszerben is) |
| vezetőváltás | hivatali idő; kitalált vezetőnél az életkor is; intézményesített rendszerben a rendes váltás gyakoribb | az utód egy tömb éléről érkezik, az irányvonal az ő tömbjét követi (enyhülés, folytonosság vagy szigorítás) |
| utódlási válság | személyhez kötött hatalom, elfogadott utód nélkül | hónapokig tart; a vége keményvonalas megszilárdulás, kollektív vezetés, reformirány vagy összeomlás (katonai hatalomátvétel, megnyitás) |
| katonai hatalomátvétel | összeomlott stabilitás, hűtlen hadsereg | katonai vezetés; később visszaadhatja a hatalmat, vagy tartósan berendezkedik |
| átállás az ellenzékhez | versengő rendszer, hűtlen tömb, gyenge szorítás | a tömb vezetője az ellenzék egyik pártjához csatlakozik |
| kormányátalakítás | uralkodó által kinevezett kormány, elégedetlenség, ellenzéki többség a kamarában | biztonsági szelep, amely minden újabb alkalommal kevesebbet ér |

**Uralkodó által kinevezett kormány.** Ahol a kormányt nem a parlament adja, a választás a kamara összetételét változtatja meg, a kormányt nem: ellenzéki többség esetén sincs kormányváltás, az ellenzéki többség viszont nyomást jelent (reformkövetelés, kormányátalakítás). Az intézményi rendről itt nem a kormány pártjai döntenek, ezért ők nem is indítanak saját átalakítást; az irányt a hatalmi kör adja.

**Kapcsolat az intézményi küzdelemmel.** Amíg a vezetés felülről reformot visz, a kormányoldal nem indít ezzel ellentétes, hatalomféltő átalakítást, és a folyamatban lévő ilyen átalakítás lekerül a napirendről; szigorodó irányvonal alatt a reformlendület és a helyreállítás szünetel. Ugyanaz a vezetés dönt mindkettőről.

**Valós személyek.** A hatalom tényleges birtokosa a kezdőnapon gyakran dokumentált, valós személy. Róla a program semmit sem állít: nincs jellemvonása, nincs saját iránya, a távozásának nincs megnevezett oka (az esély csak a hivatali időből adódik), és az eseményszövegek az országról és az intézményekről szólnak, nem a személyről. A hatalmi tömbök élén soha nem áll valós személy, és valós személy a szimulációban nem kerülhet a hatalom élére.

**Választási csatorna.** Ahol a végrehajtó hatalomról – egyenlőtlen feltételek mellett is – valódi választás dönt (hibrid és versengő autoriter rendszer választott kormánnyal), ott a tiltakozás többnyire a következő választásba csatornázódik: a kormányoldal támogatottsága a mozgósítással együtt fogy, az ellenzék áttörhet; az utcán megbuktatott kormány ritkább, mint a választás nélküli rendszerekben.

### Elnökválasztás a többi országban

Elnöki rendszerben (ahol nincs külön országmodul) a végrehajtó hatalomról elnökválasztás dönt (`regime.ts: presidentialVote`). Ha egyik párt jelöltje mögött sincs többség, a két legerősebb között a többi párt szavazói döntenek: ki-ki ahhoz húz, amelyik közelebb áll hozzá (gazdasági, kulturális és nemzeti kérdésekben, valamint a demokratikus elkötelezettségben); a profil nélküli pártok szavazói az első forduló arányában oszlanak meg. Az egyenlőtlen feltételek a hatalom jelöltjét itt is segítik. A kimenetelben nincs külön sorsolás; a krónika megnevezi, mely pártok szavazói álltak a győztes mögé. Az elnök pártja kisebbségben lehet a törvényhozásban: ilyenkor az intézményi rendet a törvényhozás ellenében jóval nehezebben írja át.

**Fordulópontok.** Az esélyüket az állapot adja, nem naptár: katonai hatalomátvétel (tartósan összeomlott stabilitás mellett) és a polgári kormányzás visszaállítása; megnyitás legitimációs válságban; tömegtüntetések kikényszerítette megnyitás; megtorlás, ha a vezetés helyzete szilárd; utódlás hosszú uralom után (enyhülés, folytonosság vagy szigorítás); rendkívüli jogrend és elhalasztott választás gyengén elkötelezett, vereség előtt álló kormánynál, ha az intézmények nem állják útját; vitatott választás; ellenzéki áttörés egyenlőtlen feltételek mellett; megsemmisített választás (egyenlőtlen feltételek mellett elvesztett választás után a gyengén elkötelezett, ellensúlyok nélküli hatalom nem mindig adja át a kormányzást; az esély a kormányoldal elkötelezettségétől, az intézményi ellensúlyoktól, a mozgósítástól és a berendezkedés idejétől függ); alapító választás a megnyitás után; alkotmányreform.

**Következmények.** A rezsimváltás hat a befektetői bizalomra és a kockázati felárra, a stabilitásra, a demokráciákkal fenntartott viszonyra; ha egy uniós tagállam a demokráciák közül kikerül, az uniós intézmények jogállamisági vitát kezdenek. Minden váltás naplóbejegyzést kap az okaival (melyik mozgatórugó, mely mutatókat, mennyivel mozdította) és a következményeivel.

Előre megírt végkifejlet nincs: a szabályok minden országra ugyanazok, a kimenetel a kiinduló adatokból és a játszma menetéből jön.

## Alkotmányos réteg: az államforma és a kormányforma változása

Az államforma (köztársaság, monarchia, teokratikus állam) és a kormányforma (parlamentáris, elnöki, félelnöki) a szimuláció saját folyamataiból is megváltozhat (`src/polity/constitution.ts`). Forgatókönyv, naptári időzítés vagy célszám nincs: minden lépés esélye az ország állapotából következik, a kimenetel nyitott, és minden esemény megnevezi az okait (számokkal) és a következményeit. Minden ilyen esemény szimuláció; az új államfők, uralkodók és vezetők kitalált szereplők. Valós személyről a réteg csak azt rögzíti, hogy a tisztsége megszűnt vagy más töltötte be; az okát nem állítja.

### A korona elfogadottsága

Minden monarchiának van egy 0 és 1 közötti mutatója, a korona elfogadottsága. Felmérési adat a játék adatai között nincs, ezért a kezdőérték modellbecslés: a stabilitásból, a korrupcióból, a közhangulatból és a demokrácia megszilárdultságából számolt szint, a becslés bizonytalanságával (országonként néhány pont véletlen eltérés). Ahol az uralkodó más országban székel (közös korona: ugyanaz a dokumentált személy több ország államfője, a székhely a legnépesebb közülük), a szint 13 ponttal alacsonyabb. Havonta a mutatót ezek mozgatják:

- a stabilitás a megszokotthoz képest (a viszonyítási alap tizenöt év alatt követi a ténylegeset: a tartós állapot megszokottá válik), a korrupció, a közhangulat, a nemzetközi feszültség és a demokrácia megszilárdultsága a kezdőnapihoz képest;
- a kormányoldal irányultsága: a progresszív értékrendű, a rendszerrel szemben álló, illetve (közös koronánál) a nemzeti szuverenitást hangsúlyozó pártok köztársaságpártibbak; a kormányoldal a közbeszédet lassan a saját irányába viszi, legfeljebb néhány ponttal;
- a közvélemény lassú, saját ingadozása;
- a trónváltás: az uralkodás hosszával járó személyes kötődés (legfeljebb öt pont) elvész és az új uralkodó alatt újra felépül, az új uralkodó megítélése pedig néhány ponttal jobb vagy rosszabb lehet. Alkotmányos monarchiában a trónváltás esélye az uralkodás hosszából jön (az okát a modell nem állítja), uralkodói kormányzásnál a meglévő utódlási esemény számít; közös koronánál a székhelyen dől el, és minden érintett országban érvényes. A játszott ország trónöröklését a saját intézményi kódja végzi, a réteg csak a hatását vezeti át.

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

**Következmények.** A váltás átírja az intézményi leírást (kormányforma, az államfő címe és választásának módja, a kormányfő címe, a bizalmi szabályok), ezért a választások, a kormányalakítás és az államfőválasztás az új rend szerint folyik tovább: elnöki rendszerben egypárti kormány alakul, előrehozott választás nincs; parlamentáris rendszerben koalíció alakulhat, a kormány megbuktatható, az államfőt öt évre a parlament választja (legfeljebb két megbízatás). Az országmodullal rendelkező országokban a modul szabályai (`inst.rules`) helyben igazodnak: az államfőválasztás módja (választógyűlés, közvetlen választás vagy öröklés), a kormány kinevezője, az előrehozott választás lehetősége és a társbérlet. A választási rendszer és a választási naptár nem változik. Az államfőválasztások az archívumba kerülnek; az alkotmánytörténet (`constitutionOf`), a folyamatban lévő eljárás (`pendingOf`) és a korona elfogadottsága a mozgatóival (`crownOf`) a nézetekből kérdezhető le.

**A játszott ország.** A réteg a játszott országban csak figyel: vezeti a korona elfogadottságát, rögzíti a más úton történt változást, és a trónváltás hatását átvezeti a közös korona többi országára. Eljárást (népszavazást, kormányforma-váltást) ott nem indít, mert a játszott ország államfője, kormányalakítása és államfőválasztása külön, részletes kódban él, amelyet a váltáshoz át kellene alakítani.

### Mérés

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

Minden szám szimuláció eredménye, nem előrejelzés. A mérés megismételhető (lásd lent); a számok a 2026. december 29-i motorra vonatkoznak.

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

- **Menetrendszerű kormányváltás.** A hangolás előtti nyolc futásban a játszott országokban a győztes a választások 76%-án váltott (68/90), a kormány élén álló párt pedig 98 választásra 86-szor. Az ok: az ellenzéki pártok a saját ügyük képviseletéért folyamatos előnyt kaptak, a kormánypártok nem. Most a kormánypárt is részesül a saját ügyéből, ha a teljesítmény a megszokottnál jobb, és veszít, ha romlik; az előny a hivatali idővel halványul.
- **Egyforma utak.** Több ország (Törökország, Szingapúr, India, Kuba, Jordánia) szinte minden futásban ugyanakkor, ugyanúgy változott. Három ok volt: a külföldi kormánypártok kopása alig függött a véletlentől, a tartósan magas infláció a padlón tartotta az elégedettséget, a jordániai típusú alkotmányreform pedig az eltelt időhöz volt kötve. Most a kormányok népszerűségének van lassan változó, véletlen összetevője; a kopás ott lassabb, ahol a sajtó nem szabad; a tartós inflációt a választók részben megszokják; a reformot a nyomás hozza el.
- **Elvesztett választás következmény nélkül.** A versengő autoriter rendszerekben az ellenzék győzelme mindig hatalomváltással járt. Most a gyengén elkötelezett, ellensúlyok nélküli hatalom egy része megsemmisíti a választást. (Az első változat hibásan a győztes elkötelezettségét nézte a távozó kormányoldalé helyett, ezért sosem lépett működésbe; a hibát az derítette ki, hogy a nyolc futásban egyetlen ilyen esemény sem volt. A választási kódon átmenő teszt azóta ezt őrzi.)

### Ismert korlátok

- **Néhány ország első lépése a legtöbb futásban ugyanaz.** India nyolcból hét futásban hibrid rendszerből választási demokrácia lett (2038 és 2062 között, ötször 2038–2039-ben), Jordánia mind a nyolcban alkotmányreformot hajtott végre (2039 és 2047 között), Lengyelország nyolcból hétben 2029 és 2036 között került a liberálisból a választási demokráciák közé, az Egyesült Királyság mind a nyolcban (ötször 2036–2037-ben, háromszor 2067–2068-ban), Szingapúr nyolcból hétben 2037 és 2041 között lépett előre. Ezek a kiinduló állapotból következnek (a kormányoldal elkötelezettsége, a támogatottság iránya, tartós elégedetlenség), nem megírt forgatókönyvből, de a kimenetelük így is kevéssé változatos; az időzítés és a folytatás futásonként más.
- **A külföldi kormánypártok támogatottsága tartós elégedetlenség mellett gyorsan olvad** (Indiában az egyik futásban hat év alatt 37%-ról 11%-ra); ez a külföldi országok egyszerűbb pártmodelljének sajátja.
- **A mérséklődés gyakoribb, mint a radikalizálódás** (nagyjából másfélszer), és a demokratikus elkötelezettség többször csökken, mint nő. Mindkét irány minden futásban előfordul, de az arány nem kiegyenlített.
- **A zárt diktatúrák nagyon stabilak.** Oroszország, Belarusz, Irán és Szaúd-Arábia nyolc futásból egyben sem változott; Kína egyben, Egyiptom kettőben (mindkettő totalitárius irányba), Kuba kettőben.
- **Az államforma ritkán változik.** Az alkotmányos réteg óta népszavazás vagy parlamenti döntés is megváltoztathatja (lásd „Alkotmányos réteg”); uralkodói vagy vallási vezetés elleni sikeres felkelés a mért futásokban nem volt.
- **A becsült pártprofilok** (a külföldi pártok 46%-a) nem forrásadatok; a belőlük következő rendszerváltások ennyivel bizonytalanabbak. A középértékkel becsült kormánypártok például sosem semmisítenek meg választást, mert a modell nem feltételez róluk gyenge elkötelezettséget.
- **Valós személyhez a program nem rendel jellemvonást**, ezért a vezetőváltás ideológiai hatása csak kitalált pártvezetőknél érvényesül; a játszott országban a valós vezetőjű pártok a kezdeti években csak a többi mozgatórugó hatására változnak.
- **A többi ország pártelnökei a kezdőnaptól kitalált szereplők.** A forrás csak a kormány- és az államfőt dokumentálja, a pártelnököket és a pártállást nem; ezért a dokumentált kormányfő párt nélkül szerepel, és amikor távozik, a kormány vezető pártjának kitalált elnöke lép a helyére. Valós államfő csak ott távozik, ahol az országmodul államfőválasztást tart.
- **A szereplők rétege kevesebb pártot mozdít ki a radikalizmus tengelyén, mint a korábbi személytelen modell** (30 év alatt a pártok 24–26%-a mozdult legalább 8 pontot, korábban 43–46%), mert ahol a párt a vereség után elnököt választ, a személytelen irányváltás helyébe az új elnök – többnyire kisebb – húzása lép. A populizmus és a demokratikus elkötelezettség változása kiegyenlítettebb lett; a radikalizmusnál a mérséklődés továbbra is gyakoribb (1,2–1,7-szeres).
- **Az Egyesült Királyság, India, Lengyelország és Szingapúr első lépése a szereplők rétegével is minden mért futásban ugyanaz**, hasonló évben (2033–2037, 2038–2039, 2030–2032, 2037–2042): ezeket az utakat a kiinduló kormányoldal és a választói modell határozza meg, nem a személyek.
- **A zárt rendszerek uralkodó köre nincs személyekre bontva**: ott a vezetőváltás továbbra is a rendszerszintű utódlási szabályból következik, a szereplők rétege csak a nevet és a tisztséget követi. Az uralkodói kormányzású országok helykitöltő tömbjeinek („Kormány”, „Egyéb”) nincs pártvezetése.
- **A pártelnöki megbízatások harmada tíz évnél hosszabb**; a kihívás esélye a tartós visszaesésből, a megosztottságból és a hosszú hivatali időből adódik, de a stabil, egységes pártok elnökei ritkán távoznak.
- **A szereplők és a krónikák az állapot méretét növelik**: 50 év után 1,9–2,0 MB-tal (két futásban 5,3 → 7,2 és 5,6 → 7,6 MB), ebből a személyek 0,8 MB, a krónikák 0,3 MB, az áramlatok 0,2 MB, a pártok hosszabb változásnaplója 0,2 MB; a mentés tömörítve tárolódik. Egy tízéves futás ideje azonos terhelés mellett, párban mérve 5–12%-kal nőtt (a processzoridő 17–26%-kal).
- A mérések két-két véletlenmagot használnak országonként; ritka események (államforma-váltás, totalitárius fordulat) gyakoriságáról ennyiből nem lehet megbízhatóan nyilatkozni.

## Megismétlés

| Parancs | Mit csinál |
|---|---|
| `npm run polity -- HUN 50 mag hu-2026-12` | 50 éves önálló futás összesítése (ország, évek, véletlenmag, forgatókönyv vagy `-`) |
| `node tools/polity.ts DEU 50 mag - --json` | ugyanez géppel olvasható alakban |
| `node --test tests/polity.test.ts tests/polity50.test.ts` | a réteg tesztjei, köztük három 50 éves futás |
| `node --test tests/elite.test.ts` | a többi ország szereplőinek tesztjei |
| `node tools/constitution.ts HUN 50 a1 hu-2026-12` | az alkotmányos réteg mérése: változások, kísérletek és szerkezeti ellenőrzés (`--json`: géppel olvasható alak). A fenti táblázat futásai: `HUN 50 a1 hu-2026-12`, `DEU 50 a2 -`, `BRA 50 a3 -`, `JPN 50 a4 -`, `USA 50 a5 -`, `GBR 50 a6 -`, `FRA 100 c1 -`, `IND 100 c2 -` |
| `node --test tests/constitution.test.ts` | az alkotmányos réteg tesztjei |
| `node --test tests/causes.test.ts` | a krónika okai és a választási okmérleg tesztjei (két 12 éves futás) |
| `python3 -I tools/data/vdem.py <pyreadr mappa> <vdem.RData> <vparty.RData> data/world` | az adatfájlok újraépítése a letöltött V-Dem csomagból (a program fejléce leírja a lépéseket) |
