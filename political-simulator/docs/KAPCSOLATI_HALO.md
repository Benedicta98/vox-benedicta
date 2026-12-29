# Kapcsolati háló

A „Kapcsolati háló” képernyő azt mutatja meg, ki kihez kötődik a játszma adott napján. Három szintje van: politikusok, pártok, országok. A háló minden eleme a játék állapotából készül (`src/net/graph.ts`), külön adatot nem tárol, ezért régi mentéssel is működik, és a szimulációt nem befolyásolja.

## Mit jelent, amit látsz

A háló címdobozában állandó „szimuláció” jelölés áll, amint a játszma túlhaladt a kezdőnapon: a kép a szimulált játszma állapotát mutatja, nem a valóságot. A panel fejlécében az állapot dátuma olvasható.

| Jel | Jelentés |
|---|---|
| folytonos vonal | a kezdőnapon is érvényes, forrásból ismert tény (dokumentált) |
| szaggatott vonal | a szimulációban keletkezett kapcsolat vagy játékparaméter |
| szürke vonal | szerkezeti kapcsolat: tagság, vezetés, kormánytagság |
| kék vonal | együttműködés, jó viszony, egyezés |
| piros vonal keresztvonással | szembenállás, rossz viszony; a keresztvonás szín nélkül is megkülönbözteti |
| nyíl | irányított kapcsolat: szankció (a célország felé), leszármazás, kivitel |
| vonalvastagság | a kapcsolat erőssége |
| folytonos keretű kör, arcképpel vagy monogrammal | valós személy |
| szaggatott keretű kör, monogrammal | kitalált szereplő |
| teli kör | párt (a mérete a mandátumok számát követi) |
| lekerekített négyzet | nemzetközi szervezet |
| az ország színe | viszony az országunkhoz: piros (rossz), szürke (semleges), kék (jó) |

A színek a sötét és a világos megjelenésben külön vannak megválasztva; a kék–piros pár színtévesztők számára is megkülönböztethető (ellenőrizve a kétféle háttéren), a szembenállást a keresztvonás, a kapcsolat eredetét a vonal mintája is jelöli. Minden adat táblázatként is olvasható („Táblázat” a panelen).

## Politikusok

Csomópontok: a kormányfő, az államfő, a miniszterek, a pártelnökök, a platformvezetők, az intézményvezetők, az ismertebb szereplők és a pártjaik. Nézetek: „A politika csúcsa” (nagyjából negyven szereplő), „Minden szereplő”, saját karakterrel „Az én kapcsolataim”.

| Kapcsolat | Honnan jön | Eredet |
|---|---|---|
| párttagság, pártvezetés | a szereplő pártja a játékban | dokumentált, ha valós személy, a pártja a kezdőnap óta ugyanaz a szervezet, és azóta nem lépett át, illetve nem váltották le; különben szimuláció |
| kormánytagság | a kormányfő és a kabinet tagjai | dokumentált, ha a kormány és a miniszter kinevezése a kezdőnap előtti, és mindketten valós személyek; a játékban alakult kormányé szimuláció |
| dokumentált kormányzati kapcsolat | a személyi adatbázis tisztségei a kezdőnapig: valaki a másik miniszterelnöksége idején volt miniszter | mindig dokumentált |
| személyes viszony | a játék eseményeiből kialakult, tárolt viszonyérték | mindig szimuláció |
| viszony hozzád | a szereplő viszonya a saját karakteredhez (az adatlapján is ez áll) | mindig szimuláció |

### Valós személyek védelme

- **Két valós személy között a háló csak szerkezeti kapcsolatot mutat**: pártot, kormánytagságot és forrásból ismert korábbi tisztséget. Személyes viszonyt nem, akkor sem, ha a játék motorja tárol köztük értéket. Az ilyen érték részben a játék véletlen sodródásából származik; megjelenítve kitalált állítás volna két létező ember kapcsolatáról.
- Személyes viszony csak akkor él, ha legalább az egyik fél kitalált szereplő vagy a saját karaktered, és csak akkor, ha a játékban tényleg történt köztük valami (van tárolt érték). A jellemvonásokból számolt alapértékből nem lesz él.
- Valós személyt érintő élnél az indoklás csak a viszony szavát és számát adja meg, játékbeli emléket nem idéz. Két kitalált szereplőnél a legutóbbi közös emlék is látszik.
- A platformvezetés (a játék kitalált belső csoportjai) valós személy élén nem jelenik meg.
- A „dokumentált kormányzati kapcsolat” csak legalább 60 napos átfedésből lesz. Enélkül az előző kormány minisztere, aki az átadásig még néhány napig hivatalban volt, hamisan az új kormányfő miniszterének látszana. Történelmi kezdőponton csak a kezdőnapig ismert tisztségek számítanak.
- Az egyesüléssel vagy szakadással létrejött párt és a tagsága szimuláció, akkor is, ha a politikus valós személy.

## Pártok

Csomópontok: a működő pártok; a megszűntek közül azok, amelyeket leszármazási szál köt egy működőhöz (a „Megszűnt pártokkal” nézetben mind).

| Kapcsolat | Honnan jön |
|---|---|
| koalíció | a kormányt alkotó pártok; dokumentált, ha a kormány a kezdőnap előtt alakult |
| pártközi viszony | a két párt egymásról tárolt értékének átlaga; játékparaméter, a szimuláció alakítja |
| szavazási egyezés | az elmúlt négy év parlamenti szavazásain a két párt többségi álláspontja hányszor egyezett (legalább öt közös szavazás kell); alapból kikapcsolva |
| leszármazás | szakadás („kivált belőle”) és egyesülés („beolvadt”), nyíllal |

## Országok

Nézetek: „Az országunk környezete” (a fő kereskedelmi partnerek, a legjobb és a legrosszabb viszonyú országok, a Biztonsági Tanács állandó tagjai, és akivel szankció, vita vagy háború köt össze), „Az Európai Unió és a jelöltek”, „A húsz legnagyobb gazdaság”, „Feszültséggócok” (háborúk, szankciók, viták érintettjei).

| Kapcsolat | Honnan jön | Eredet |
|---|---|---|
| szervezeti tagság | EU, NATO, BRICS, G7, Mercosur, ASEAN és társaik; a szervezet csomópont, a tagság egy él | dokumentált; a játék során csatlakozott tagé szimuláció |
| uniós csatlakozási folyamat | a kérelmező, a tagjelölt és a tárgyaló országok az Unió csomópontjához kötődnek, nyíllal; a lépcső az indoklásban áll | a bővítési állapot jelölése szerint; a bizonytalan adat nem számít dokumentáltnak |
| szabadkereskedelmi és együttműködési megállapodás | a hatályos megállapodások (az együttműködési alapból kikapcsolva) | a megállapodás jelölése szerint |
| szankció | az érvényben lévő rendszerek, a szint a vastagság | a rendszer jelölése szerint |
| diplomáciai vita | a nyitott kétoldalú viták | szimuláció |
| fegyveres konfliktus | a folyamatban lévő háborúk | dokumentált, ha a kezdőnap előtt kezdődött |
| kétoldalú viszony | a viszonyszám; az országunk viszonyai a „jó” és a „rossz” szinttől, a többi pár közül a rossz viszonyok, a jók közül csak azok, amelyeket közös szervezeti tagság nem magyaráz | szimuláció |
| fő kereskedelmi partner | a kivitel két legnagyobb célpiaca a hálón belül (kiinduló adat); alapból kikapcsolva | dokumentált |

## Kezelés

- Rámutatás: a csomópont vagy a vonal adatai. Kattintás csomópontra: a kapcsolatai a panelen, a háló többi része elhalványul. Kattintás vonalra: a másik végpont.
- Névkereső az áttekintés tetején: a háló csomópontjai között keres (ékezet nélkül is), a találat kattintásra kijelölődik.
- „Kapcsolatfajták”: fajtánként ki- és bekapcsolható; a szám a teljes hálóban lévő kapcsolatokat mutatja. A kapcsolat nélkül maradó szereplők alapból nem látszanak (kapcsolóval megjeleníthetők).
- Nagyítás görgővel, csippentéssel vagy a gombokkal; nagyítva a háló húzással mozgatható. A nagyítás a távolságokat növeli, a csomópontok mérete nem változik, így több felirat fér ki.
- Az adatlapokról (politikus, párt, ország) „a hálóban” hivatkozás vezet ide, a kijelölt csomópontról pedig vissza az adatlapra.
- Telefonon a háló a képernyő felső részén, a panel alul látszik; a jelmagyarázat a címdoboz gombjával nyitható.
- A háló a 3D-nézet kikapcsolt állapotában is működik.

## Elrendezés

Erővezérelt elrendezés rögzített lépésszámmal, véletlen nélkül: azonos hálóból mindig azonos kép lesz. A szerkezeti és a jó viszonyt jelző élek húznak, a szembenállást jelzők taszítanak; a sok kapcsolatú csomópont (párt, szervezet, kormányfő) élei gyengébben húznak, hogy a tagok ne zsúfolódjanak rá. Ha a háló szerkezete megváltozik (például a játék közben új kormány alakul), az új elrendezés a korábbi helyekről indul, ezért a kép nem ugrik szét. A feliratok mohó eljárással kerülnek fel: a fontosabb csomópont választ előbb helyet, és felirat csak oda kerül, ahol nem takar csomópontot, másik feliratot, a címdobozt, a gombokat vagy a jelmagyarázatot; a kimaradók neve rámutatásra látszik. A kijelölt csomópont és a szomszédai mindig kapnak feliratot; ha ehhez nincs szabad hely (zsúfolt, kis képernyőn), a felirat hátteret kap, hogy olvasható maradjon.

## Korlátok

- A pártközi viszony és az országok viszonyszáma a játék paramétere, nem valós mérés; a háló ezeket mindig szimulációként jelöli.
- A szavazási egyezés pártonkénti többségi álláspontból készül, képviselőnkénti szavazatból nem.
- A politikusok hálója a játék szereplőit tartalmazza (nagyjából száz fő), nem az összes képviselőt.
- A dokumentált kormányzati kapcsolat csak a magyar személyi adatbázis miniszterelnöki és miniszteri tisztségeiből készül; államtitkári, frakcióbeli vagy pártbeli tisztségekből nem.
- Külföldi ország általános moduljában a szereplők kitaláltak, ezért ott minden kapcsolat szimuláció.
- Az országok hálója legfeljebb néhány tucat országot mutat egyszerre; az egész világ egyetlen képen nem jeleníthető meg olvashatóan.
- Az Unreal Engine-es megjelenítés nem része ennek a lépésnek.
