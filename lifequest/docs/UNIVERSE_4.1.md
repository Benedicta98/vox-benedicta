# LifeQuest 4.1: az Életuniverzum

A 4.0 mozgást, fényt és hangot adott minden valódi lépésnek. A 4.1 a Repertoire Tracker
AAA-specifikációjának hiányzó pontját hozza át a LifeQuestbe: egy **interaktív univerzumot**,
amelyben bejárható mindaz, amit az ember eddig megélt. Ez nem díszlet: minden pontja valódi
adatból születik, és semmi sem halványul el benne.

| Áttekintés | Berepülés egy életterületbe | Egy csillag története | Jelmagyarázat (HU) |
|---|---|---|---|
| ![](screenshots/v4/universe_overview.jpg) | ![](screenshots/v4/universe_realm.jpg) | ![](screenshots/v4/universe_star.jpg) | ![](screenshots/v4/universe_hu_legend.jpg) |

Videók: [`media/v4/universe_intro.mp4`](media/v4/universe_intro.mp4) (a nyitány),
[`media/v4/universe_fly.mp4`](media/v4/universe_fly.mp4) (berepülés egy életterületbe).

## 1. Mi mit jelent

| Az univerzumban | Az életedben | Honnan jön |
|---|---|---|
| A **mag** középen | Te magad | A szinted: 0,3-ról 1-re fényesedik a 40. szintig |
| Egy **galaxis** | Egy életterület | A nem archivált életterületek, a saját sorrendjükben |
| A galaxis **ködje** | Az életterület szintje | Minél magasabb a szint, annál gazdagabb a köd és a karok fénye |
| Egy **csillag** | Egy küldetés vagy szokás | A nem archivált küldetések |
| A csillag **fénye és színe** | Hányszor teljesítetted | Ugyanazok a fokozatok, mint a küldetéskártyáké: 1 (hétköznapi), 10 (ritka), 50 (epikus), 250 (legendás), 1000 (mitikus); a még nem teljesített csillag halvány pont |
| **Gyűrű** a csillag körül | Szokás | A küldetés típusa |
| **Lüktetés** | Ma teljesítetted | A mai napló |
| **Vonalak** csillagok között | Egy fő küldetés lépései | A fő küldetéshez rendelt küldetések |
| Arany **emlékmű** forgó gyűrűvel | Teljesített fő küldetés | A fő küldetés állapota; lépések nélkül is megmarad, a galaxisa peremén |
| Szaggatott **aranyszál** | Szokáslánc („utána jön…”) | A szokás horgonya; életterületek között is |
| A spirálkarok **pora** | Minden, amit valaha megtettél | Az összes teljesítés: 260 porszem + feleannyi, mint a teljesítések, legfeljebb 1100 |

A legtöbbet teljesített csillag kerül a galaxis szívébe (napraforgó-spirál), a többi kifelé.
Az életterülethez nem tartozó küldetések a **Szabad csillagok** galaxisába kerülnek.

## 2. A geometria

A teljes elrendezés tiszta Kotlin (`ui/universe/LifeUniverse.kt`), háttérszálon épül, és
egységtesztek fedik:

- A galaxisok egy **álló ellipszisen** ülnek (függőleges nyújtás 1,45): telefonon a képernyő
  teljes magasságát kitöltik, nem egy sávban lebegnek középen. A gyűrű sugara úgy van
  méretezve, hogy két szomszédos galaxis között legalább 40 egység rés maradjon, 1 és 14
  életterület között minden méretnél (teszt). A nyújtás csak tágítja a réseket.
- Egy galaxis sugara `64 + 15·√(csillagok száma)`; minden csillaga a saját korongján belül
  van (teszt).
- Ugyanaz az élet mindig ugyanazt az univerzumot adja, akármilyen sorrendben jönnek az
  adatok (teszt).
- Legfeljebb 600 csillag: ennél több küldetésnél a legtöbbet teljesítettek maradnak (teszt).
- A szokásláncok szála a galaxisok között a gyűrű mentén ível, soha nem a magon át (teszt).
- Egy csendes nap nem vesz el semmit: a mai teljesítés csak lüktetést ad, a fény és a por a
  teljes előzményből számol (teszt).

## 3. A kezelés

- **Húzás, csippentés, lendítés**: a kamera a csippentés középpontja körül nagyít, a
  lendítés lassan fut ki. Nagyítás 0,7× és 12× között.
- **Dupla koppintás**: belemerülés a pontba (2,2×); nagyon közelről vissza az egészhez.
- **Koppintás egy galaxisra**: a kamera darukocsi-szerű ívvel (félúton enyhén hátrébb húz,
  1,1 s) odarepül, alul megjelenik az életterület panelje (szint, csillagok, fénylő
  csillagok, teljesítések, emlékművek, „Az életterület megnyitása”).
- **Koppintás egy csillagra** (közelről): a csillag arany gyűrűt kap, a hozzá tartozó fő
  küldetés lépései és a szokáslánca kiemelve maradnak, a többi elhalványul; a panel
  megmutatja, hányszor teljesítetted, milyen ritka, hány teljesítés kell a következő
  fényig, melyik fő küldetés része, és **Megnyitás** gombbal a küldetéshez visz.
- **Koppintás a magra**: a szinted és az egész univerzum összegzése.
- **Életterület-csipek** a cím alatt: egy érintéssel odarepülés bármelyik galaxishoz; „Az
  egész” visszarepít. Ha a vásznon választasz galaxist, a csipje magától a látótérbe gördül.
- **Nagyítógombok** (+ / −) jobb alul és **„Az egész univerzum”** gomb a címsorban: minden
  működik egy ujjal, csippentés nélkül is.
- **Jelmagyarázat** (i gomb): minden jel szóval is, nem csak színnel.
- Közelről a küldetések neve is kiírva; a feliratok soha nem takarják egymást (a kijelölt
  csillagé és a fényesebbeké az elsőbbség).

## 4. A nyitány

Hidegindítás után az első belépéskor 2,6 s-os nyitány: előbb a mag gyullad ki (0,43 s),
majd a galaxisok egymás után, felülről körbe a gyűrűn. Folyamatos, lágy görbe, nincs
villanás. Ugyanabban a futásban többször nem játssza le. **Eco** profilban és csökkentett
mozgásnál nincs nyitány, nincs forgás és lüktetés: az univerzum azonnal, teljes fénnyel áll
(teszt).

<img src="screenshots/v4/universe_intro.jpg" width="270" alt="A nyitány közepe: a mag és az első galaxisok már égnek">

## 5. Teljesítmény

- Az elrendezés háttérszálon készül, és csak valódi adatváltozásra épül újra.
- A kamera és a kozmikus óra csak a rajzolást érvényteleníti, az újrakomponálást soha.
- A por és a spirálkarok egy-egy `drawPoints` hívással, világkoordinátában rajzolódnak; a
  látótéren kívüli galaxisok és csillagok kimaradnak.
- A feliratok mérése gyorsítótárban; legfeljebb 600 csillag.

## 6. Belépési pontok

- Kezdőlap → „A világod” kártya → **„Repülj be az életuniverzumodba”**.
- „A világod” képernyő tetején ugyanez a gomb.

## 7. Tesztek

`app/src/test/.../v4/LifeUniverseTest.kt` – 16 teszt:

- szabályok: determinizmus; átfedésmentes galaxisok 1–14 életterületig, minden csillag a
  saját galaxisában, minden galaxis a keretben; fényesség a valódi teljesítésekből; fő
  küldetések csillagképei és emlékművei (lépések nélkül is); szokásláncok szálai
  (önhivatkozás és hiányzó horgony kizárva, életterületek között is); a szál a gyűrű mentén
  ível; növekedés és egy csendes nap; szabad csillagok és üres égbolt; 600-as csillagkeret;
  kamera oda-vissza és találatkeresés; a nyitány sorrendje;
- képernyőn: a nyitány (képkockasor), berepülés csippel (képkockasor), koppintás egy
  csillagra a kamera valódi helyén, a panelek és a jelmagyarázat, nagyítógombok csippentés
  nélkül, Eco, magyar képek.
