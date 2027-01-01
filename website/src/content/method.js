/**
 * The pedagogical introduction. Written in the first person: this is how Benedek Kis thinks and works.
 * It describes a method that is still taking shape; it must not claim results that nobody has examined.
 * A block is a paragraph, or a list of [title, text] pairs.
 */
const method = [
  {
    id: 'view',
    title: { hu: 'Zenepedagógiai szemléletem', en: 'How I think about teaching music' },
    lead: {
      hu: 'A tanítás nálam egy emberrel kezdődik, és egy művel, amelyhez köze van.',
      en: 'For me, teaching begins with a person and a piece of music that means something to them.',
    },
    body: {
      hu: [
        'A legtöbben egy-egy darab miatt kezdünk hangszeren tanulni. Hallunk valamit, ami megérint, és szeretnénk, ha egyszer a mi kezünk alatt szólalna meg. A tanítás egyik legfontosabb feladatának azt tartom, hogy ez az első vonzódás ne vesszen el a gyakorlatok, a szabályok és a kötelező darabok között.',
        'Ezért a repertoár nálam a kiindulópont, és nem jutalom a tanulás végén. A műből nőnek ki a technikai feladatok, rajta keresztül értjük meg a harmóniát, az anyagából kezdünk rögtönözni és írni, és rajta tanulunk meg figyelmesebben hallani. Így minden gyakorlatnak van helye és oka: a tanítvány tudja, melyik zenéért dolgozik vele.',
        'A tanárt útitársnak látom. Ismeri a terepet, pontosan megnevezi, amit hall, és szól, ha egy út kerülő. Arról, hogy merre és milyen tempóban megyünk tovább, továbbra is közösen döntünk.',
        'A fejlődést zenei kérdésekkel mérem. Mit hall meg a tanítvány abból, ami fölött korábban elsiklott? Meg tudja-e mondani, miért feszül meg egy hang? Végig tudja-e vinni a művet megállás nélkül? Hozzá mer-e nyúlni ahhoz, amit megtanult? Az órák száma ezek közül egyikre sem felel.',
      ],
      en: [
        'Most of us take up an instrument because of a particular piece. Something we hear moves us, and we want it to sound one day under our own hands. I regard it as one of the central tasks of teaching to keep that first attraction alive among the exercises, the rules and the set works.',
        'That is why repertoire is my starting point and not a reward at the end of learning. The technical tasks grow out of the piece. Through it we come to understand harmony, from its material we begin to improvise and write, and with it we learn to listen more closely. Every exercise then has a place and a reason: the student knows which music it serves.',
        'I see the teacher as a companion on the way: someone who knows the terrain, names precisely what they hear, and says so when a path is a detour. Where we go next, and how fast, remains a shared decision.',
        'I measure progress with musical questions. What does the student now hear that used to pass them by? Can they say why a certain note creates tension? Can they get through the piece without stopping? Do they dare to play around with what they have learnt? The number of hours spent answers none of these.',
      ],
    },
  },
  {
    id: 'irz',
    title: { hu: 'Az Integrált Repertoáralapú Zenetanulás (IRZ) módszere', en: 'Integrated Repertoire-Based Music Learning (IRZ)' },
    lead: {
      hu: 'Az IRZ egyetlen tanulási folyamatban kapcsolja össze a játékot, a zeneszerzői gondolkodást, a rögtönzést és a hallást. A folyamat tárgya mindig egy konkrét mű.',
      en: 'IRZ brings playing, compositional thinking, improvisation and listening together in a single learning process, and that process is always about one particular piece.',
    },
    body: {
      hu: [
        'A név két fogalomra épül. Integrált, mert a zenei területek egymást erősítve, egyszerre fejlődnek. Repertoáralapú, mert mindegyik ugyanahhoz a valódi zeneműhöz kapcsolódik. A gyakorlatban ez így működik:',
        [
          ['Választunk egy művet.', 'Olyat, amelyre a tanítvány kíváncsi, és amelyben a következő időszak feladatai is benne vannak.'],
          ['Megkeressük a vázát.', 'A darabot visszabontjuk arra, ami összetartja: a basszusra, a harmóniákra, a dallam gerincére.'],
          [
            'Szintenként építjük vissza.',
            'Minden szint a teljes mű egy-egy játszható alakja, a harmóniaváztól az eredeti kottáig. A szintek számát a mű és a tanítvány dönti el.',
          ],
          [
            'Közben mind a négy irányban dolgozunk.',
            'A nehéz helyekből gyakorlat lesz, a harmóniákból rögtönzés és saját zene, a formából hallási feladat.',
          ],
          ['Továbbvisszük, amit találtunk.', 'Egy zárlat, egy szekvencia vagy egy kísérőfigura a következő műben már ismerősként köszön vissza.'],
        ],
        'Az egyszerűbb szint ugyanaz a mű, kevesebb hanggal. A szintek között bármikor szabad előre és visszafelé is lépni: kötelező sorrend nincs, és lezárt szint sincs. Aki már az eredetit játssza, az is visszatérhet a vázhoz, ha a memóriáját szeretné megerősíteni, vagy tisztábban akarja hallani, mi történik.',
        'A gondolat rokon azzal, ahogyan a barokk mesterek műhelyében a hangszerjáték, a számozott basszus, a rögtönzés és a zeneszerzés egyetlen mesterségnek számított. Ezt a szemléletet igyekszem mai eszközökkel, mai tanulók számára használhatóvá tenni.',
        'Az IRZ általam kidolgozott, ma is formálódó módszer. A hatásosságát kutatás még nem vizsgálta. Ezen az oldalon ezért azt írom le, hogyan dolgozom, és mit remélek tőle; igazolt eredményként nem hivatkozom rá.',
      ],
      en: [
        'The name rests on two ideas. Integrated, because the areas of musicianship develop at the same time and strengthen one another. Repertoire-based, because each of them stays connected to the same real piece. In practice it works like this:',
        [
          ['We choose a piece.', 'One the student is curious about, and one that already holds the tasks of the next stage.'],
          ['We look for its outline.', 'The piece is reduced to what holds it together: the bass, the harmonies, the backbone of the melody.'],
          [
            'We build it up again, level by level.',
            'Every level is a playable form of the whole piece, from the harmonic outline to the original score. The piece and the student decide how many levels there are.',
          ],
          [
            'Meanwhile we work from all four angles.',
            'Difficult passages become exercises, harmonies become improvisations and music of our own, form becomes a listening task.',
          ],
          [
            'We carry forward what we have found.',
            'A cadence, a sequence or an accompaniment figure greets us as an old acquaintance in the next piece.',
          ],
        ],
        'A simpler level is the same piece with fewer notes. You may move between levels at any time, forwards or backwards: there is no fixed order and no locked level. Even someone who already plays the original can go back to the outline to strengthen their memory or to hear more clearly what is happening.',
        'The idea is akin to the practice of the Baroque masters’ workshops, where playing, figured bass, improvisation and composition counted as a single craft. I try to make that outlook usable for today’s learners, with today’s tools.',
        'IRZ is a method of my own that is still taking shape. No study has yet examined how effective it is. This page therefore describes how I work and what I hope for; it does not present proven results.',
      ],
    },
  },
  {
    id: 'four',
    title: { hu: 'Egy mű – négy nézőpont', en: 'One work, four perspectives' },
    lead: {
      hu: 'Ugyanazt a zenét négy oldalról járjuk körül. Mind a négy oldalról más látszik belőle.',
      en: 'We walk around the same music and look at it from four sides. Each side shows something different.',
    },
    body: {
      hu: [
        [
          [
            'Hangszeres előadás és technika',
            'Hogyan szólaljon meg? Ide tartozik az ujjrend és a pedálozás, az artikuláció, a regisztrálás, a tempó és a formálás. A technikai feladat a mű egy adott helyéből születik, és oda is tér vissza.',
          ],
          [
            'Zeneszerzés, harmonizálás, ellenpont',
            'Hogyan készült? Megkeressük, milyen döntések vannak a hangok mögött, aztán mi is döntünk: más harmóniát teszünk a dallam alá, új szólamot írunk, befejezünk egy félbehagyott gondolatot.',
          ],
          [
            'Improvizáció és kreatív alkalmazás',
            'Mit tudok kezdeni vele? A mű akkordmenetéből, motívumából vagy figurájából rögtönzés, átmenet, előjáték lesz. Ami a kottában kész, az a kéz alatt újra anyaggá válik.',
          ],
          [
            'Hallásfejlesztés és zenei elemzés',
            'Mit hallok benne? Funkciókat, zárlatokat, belépő szólamokat, formai határokat keresünk füllel, a saját darabunkban, és csak utána a kottában.',
          ],
        ],
        'Vegyünk egyetlen zárlatot. Eljátszom, és keresem hozzá a jó ujjrendet. Megértem, melyik hang feszül meg benne, és hová oldódik. Átteszem más hangnembe, leírom másképp. Rögtönzök egy négyütemes gondolatot, amely ugyanígy ér véget. Végül egy másik műben, hallás után, felismerem. Ugyanaz a néhány hang négyszer tanított valamit, és negyedszerre már az enyém.',
        'A négy nézőpont aránya művenként és időszakonként változik. Van hét, amikor egy fellépés miatt a játék kerül előre, és van, amikor a rögtönzés viszi az órát. Egyensúlyra hosszabb távon törekszem; egy-egy napon elég egyetlen jó kérdés.',
      ],
      en: [
        [
          [
            'Performance and technique',
            'How should it sound? Fingering and pedalling, articulation, registration, tempo and shaping belong here. A technical exercise arises from a particular passage in the piece, and returns to it.',
          ],
          [
            'Composition, harmonisation, counterpoint',
            'How is it made? We look for the decisions behind the notes, and then make decisions of our own: we put another harmony under the melody, write a new part, finish a thought that was left open.',
          ],
          [
            'Improvisation and creative use',
            'What can I do with it? The chord progression, a motif or a figure of the piece turns into an improvisation, a transition, a prelude. What is finished on the page becomes raw material again under the hands.',
          ],
          [
            'Ear training and musical analysis',
            'What do I hear in it? We listen for harmonic functions, cadences, voice entries and formal boundaries, first in the piece we are playing and only then in the score.',
          ],
        ],
        'Take a single cadence. I play it and look for a good fingering. I understand which note creates the tension and where it resolves. I transpose it to another key and write it out differently. I improvise a four-bar idea that ends in the same way. In the end I recognise it by ear in another piece. The same few notes have taught me something four times, and by the fourth they are mine.',
        'The balance of the four perspectives changes from piece to piece and from one period to the next. In some weeks a performance puts playing first; in others improvisation carries the lesson. I aim for balance over the longer term. On any given day, one good question is enough.',
      ],
    },
  },
  {
    id: 'freedom',
    title: { hu: 'Alkotói szabadság a zenetanulásban', en: 'Creative freedom in learning music' },
    lead: {
      hu: 'Az alkotás szerintem a zenetanulás első hónapjaiban is helyet kaphat. Nem kell hozzá kiérdemelni a jogot.',
      en: 'I believe creative work can have a place even in the first months of learning music. Nobody has to earn the right to it.',
    },
    body: {
      hu: [
        'Aki beszélni tanul, a második szavával már mondatot próbál. A zenében sokszor évekig csak mások mondatait ismételjük. Szeretném, ha a tanítvány minél korábban mondana valami sajátot azokkal a hangokkal, amelyeket éppen ismer, akkor is, ha ez csak két ütem.',
        'A szabadság nálam kereteken belül kezd el működni. Egy üres lap ritkán segít; egy akkordmenet, egy ritmus vagy egy megkötés annál inkább. Ezért a rögtönzési feladatok a tanult műből indulnak: ugyanaz a basszus más dallammal, ugyanaz a téma mollban, ugyanaz a kezdés más befejezéssel.',
        'Szabadság van az előadásban is. Egy tempót, egy regisztrációt vagy egy tagolást akkor érzünk a magunkénak, ha legalább két másikat is kipróbáltunk. Az órán ezért gyakran kérem ugyanazt a frázist többféleképpen, és utána beszéljük meg, melyik mit mondott.',
        'A vázlat, a félkész ötlet és a tévedés a munka része. A rögtönzést felvesszük és megtartjuk, osztályzat nélkül. Az a fontos, hogy vissza lehessen térni hozzá.',
      ],
      en: [
        'Someone learning to speak tries to make a sentence with their second word. In music we often spend years repeating the sentences of others. I would like students to say something of their own as early as possible, with whatever notes they happen to know, even if it is only two bars long.',
        'For me, freedom begins to work within limits. A blank page seldom helps; a chord progression, a rhythm or a constraint helps a great deal. Improvisation tasks therefore set out from the piece at hand: the same bass with another melody, the same theme in the minor, the same opening with a different ending.',
        'There is freedom in performance too. A tempo, a registration or a phrasing becomes our own once we have tried at least two others. In lessons I often ask for the same phrase in several ways, and afterwards we talk about what each of them said.',
        'Sketches, half-finished ideas and mistakes are part of the work. We record improvisations and keep them, without marks. What matters is being able to return to them.',
      ],
    },
  },
  {
    id: 'adaptive',
    title: { hu: 'Személyre szabott, adaptív oktatás', en: 'Personalised, adaptive teaching' },
    lead: {
      hu: 'Az út a tanítványhoz és a naphoz igazodik. A cél közben ugyanaz a mű marad.',
      en: 'The path adapts to the student and to the day, while the goal remains the same piece.',
    },
    body: {
      hu: [
        'Két ember ugyanazt a fúgát egészen másképp tanulja meg. Az egyik a kezében érzi először, a másik a fülével vagy a szerkezet felől talál bele. A személyre szabás ezért nálam a belépési ponttal kezdődik: hol nyílik ki ez a mű éppen ennek az embernek?',
        'A második kérdés a nap. Mennyi idő van, mennyi az energia, mi foglalkoztat most? Tíz fáradt percre más feladat való, mint egy kipihent szombat délelőttre. Mindkettőből lehet értelmes zenei találkozás, ha a feladat hozzájuk igazodik.',
        'Az IRZ-platform ebben azzal segít, hogy a megadott idő, energia és kedv, valamint a művek állapota alapján néhány lépést ajánl. Mindegyik mellett ott áll, miért éppen azt javasolja. Az ajánlás elfogadható, kicserélhető vagy figyelmen kívül hagyható: a rendszer egyiket sem rója fel, és nem számolja a kihagyott napokat.',
        'A haladást több irányban nézzük: technikai biztonság, folyamatosság, interpretáció, harmóniai megértés, hallási felismerés, felhasználhatóság a rögtönzésben és a zeneszerzésben, memória, hosszú távú stabilitás. Külön látszik, mi a tanítvány saját értékelése, mit mutat egy felvétel, és mi csupán a rendszer becslése. Egyetlen összesített pontszám eltakarná azt, amiről beszélni érdemes.',
      ],
      en: [
        'Two people learn the same fugue in entirely different ways. One feels it in the hands first; another finds the way in by ear or through the structure. For me, making learning personal therefore begins with the point of entry: where does this piece open up for this particular person?',
        'The second question is the day. How much time is there, how much energy, what is on your mind? Ten tired minutes call for a different task from a well-rested Saturday morning. Both can become a meaningful encounter with music if the task fits.',
        'The IRZ platform helps by suggesting a few steps, based on the time, energy and mood you tell it you have and on the state of your pieces. Next to each suggestion it says why. You can accept it, swap it or ignore it: the system holds none of these against you and does not count the days you missed.',
        'We look at progress along several dimensions: technical security, fluency, interpretation, harmonic understanding, aural recognition, use in improvisation and composition, memory, and long-term stability. You can always see what is the student’s own assessment, what a recording shows, and what is merely the system’s estimate. A single overall mark would hide exactly what is worth talking about.',
      ],
    },
  },
  {
    id: 'ai',
    title: { hu: 'A mesterséges intelligencia szerepe a zenepedagógiában', en: 'The role of artificial intelligence in music teaching' },
    lead: {
      hu: 'A mesterséges intelligenciát segédeszköznek tekintem a tanulás körül. A zenei ítélet az embereké marad.',
      en: 'I regard artificial intelligence as an aid to learning. Musical judgement stays with people.',
    },
    body: {
      hu: [
        'Egy jó segédeszköz sok apró munkát levehet a vállunkról: kérdéseket javasolhat egy részlethez, más szavakkal elmagyarázhat egy fogalmat, összefoglalhatja a naplót az óra előtt, variációs ötletet adhat egy rögtönzéshez. Ezekben látom a helyét.',
        'Van, amit nem bíznék rá. Nem hallja, mitől élő egy frázis abban a térben, ahol éppen megszólal. Nem ismeri azt, aki játszik. Tévedhet, és a tévedését is magabiztosan mondja. Amit javasol, azt ezért a hangszernél, füllel és a kottával ellenőrizzük.',
        'Az IRZ-platformban a mesterséges intelligencia kiegészítő, alapértelmezés szerint kikapcsolt lehetőség. Minden fontos funkció nélküle is működik. Ha be van kapcsolva, a tanítvány dönt arról, használja-e, és látható, hogy melyik szöveg származik tőle.',
        'Hosszabb távon az önálló tanulásban lehet nagyobb szerepe, ahol nincs minden héten tanár a közelben. Akkor bővítem, ha meggyőződtem róla, hogy valóban a zenei megértést szolgálja.',
      ],
      en: [
        'A good aid can take many small tasks off our shoulders: it can suggest questions about a passage, explain a concept in other words, summarise the journal before a lesson, or offer an idea for varying an improvisation. That is where I see its place.',
        'There are things I would not entrust to it. It does not hear what makes a phrase come alive in the room where it is sounding. It does not know the person who is playing. It can be wrong, and it is wrong with confidence. We therefore check what it suggests at the instrument, by ear and against the score.',
        'On the IRZ platform, artificial intelligence is an optional addition that is switched off by default. Everything important works without it. When it is on, the student decides whether to use it, and text that comes from it is marked as such.',
        'In the longer term it may play a larger part in self-directed learning, where there is no teacher at hand every week. I will extend it only once I am convinced that it truly serves musical understanding.',
      ],
    },
  },
  {
    id: 'lifequest',
    title: { hu: 'A LifeQuest-elv', en: 'The LifeQuest principle' },
    quote: { hu: 'Ne a motivációt erőltesd, alakítsd át a környezetet!', en: 'Don’t force motivation. Reshape the environment.' },
    lead: {
      hu: 'Ha nehéz elkezdeni a gyakorlást, először a körülményeket nézem meg, és csak azután a szorgalmat.',
      en: 'When it is hard to begin practising, I look at the circumstances first and at diligence only afterwards.',
    },
    body: {
      hu: [
        'A „nem volt kedvem gyakorolni” mögött gyakran egyszerű akadályok állnak. Nem világos, mivel kezdjem. A kotta a másik szobában van. A feladat túl nagy ahhoz az időhöz képest, amim van. Ezeken lelkesítéssel nehéz segíteni, átrendezéssel viszont sokszor könnyű.',
        'A LifeQuest nevű saját projektemből hozom ezt az elvet. A zenetanulásban azt jelenti, hogy a következő lépés legyen kicsi, látható és kéznél lévő: nyitott kotta, megjelölt ütem, egyetlen kérdés. A platform is ott folytatja, ahol a tanítvány legutóbb abbahagyta.',
        'Ide tartozik az is, ami hiányzik. Nincs büntetés a kihagyott napért, nincs elveszíthető sorozat, nincs ranglista. Mérföldkövek vannak, de csendesek, valódi zenei eseményhez kötődnek, és ki is kapcsolhatók. Aki két hét után tér vissza, annak azt mutatjuk meg, honnan érdemes folytatni.',
        'Azt remélem ettől, hogy a hangszerhez leülni könnyű döntés marad hosszú éveken át is.',
      ],
      en: [
        'Behind “I didn’t feel like practising” there are often simple obstacles. I am not sure where to start. The score is in the other room. The task is too large for the time I have. Encouragement does little for these; rearranging things often helps at once.',
        'This principle comes from a project of my own called LifeQuest. In music learning it means that the next step should be small, visible and within reach: an open score, a marked bar, a single question. The platform, too, picks up where the student left off.',
        'What has been left out is part of the principle too. There is no penalty for a missed day, no streak to lose, no leaderboard. There are milestones, but they are quiet, they are tied to real musical events, and they can be switched off. If you come back after two weeks, you are shown a good place to continue.',
        'What I hope for is that sitting down at the instrument remains an easy decision for many years.',
      ],
    },
  },
  {
    id: 'access',
    title: { hu: 'Kognitív akadálymentesítés a zenetanulásban', en: 'Cognitive accessibility in learning music' },
    lead: {
      hu: 'A nehézség legyen a zenében. A tanulás megszervezése, a felület és az utasítás legyen könnyű.',
      en: 'Let the difficulty be in the music. The organisation, the interface and the instructions should be easy.',
    },
    body: {
      hu: [
        'A zenetanulás sokat kér a figyelemtől és a munkamemóriától: egyszerre kell olvasni, mozogni, hallgatni és előre gondolkodni. Aki könnyebben fárad, nehezebben kezd bele valamibe, vagy másképp osztja be a figyelmét, annak ehhez még a szervezés terhe is hozzáadódik. Szeretném, ha a tehetségét erre kellene a legkevésbé elhasználnia.',
        [
          ['Egyszerre egy dolog', 'Egy lépés, egy kérdés, egy rövid részlet. A többi megvár.'],
          ['Látható folytatás', 'Mindig kiderül, hol tartunk, és mi a következő ésszerű lépés. Nem kell fejben tartani.'],
          [
            'Több út ugyanoda',
            'Egy harmóniát meg lehet nézni a kottában vagy színnel jelölve, meg lehet hallgatni, és ki lehet tapintani a billentyűkön.',
          ],
          ['Változtatható terhelés', 'Kevesebb hang, lassabb tempó, rövidebb szakasz: a mű ettől még ugyanaz marad.'],
          ['Nyugodt felület', 'Nagyobb betűk, csökkentett mozgás, sötét és világos téma, sürgető jelzések nélkül.'],
        ],
        'Ezek a megoldások szinte mindenkinek jók, van viszont, akinek nélkülük nem nyílik ki az ajtó. Az ajánlat pedagógiai: gyógypedagógiai ellátást vagy terápiát nem helyettesít, és diagnózist sem kérek hozzá. Annyit kérdezek, mi segít, és mi zavar.',
      ],
      en: [
        'Learning music asks a great deal of attention and working memory: you have to read, move, listen and think ahead at once. For people who tire more easily, who find it harder to get started, or whose attention works differently, the burden of organising it all comes on top. I would like that to use up as little of their talent as possible.',
        [
          ['One thing at a time', 'One step, one question, one short passage. The rest can wait.'],
          ['A visible way forward', 'It is always clear where we are and what the next sensible step is. Nobody has to keep it in their head.'],
          ['Several ways to the same thing', 'You can see a harmony in the score, see it in colour, listen to it, or feel it on the keys.'],
          ['Adjustable load', 'Fewer notes, a slower tempo, a shorter section: it is still the same piece.'],
          ['A calm interface', 'Larger type, reduced motion, dark and light themes, and nothing that hurries you.'],
        ],
        'These choices help almost everyone, and for some they are what opens the door. What I offer is teaching: it does not replace special educational needs support or therapy, and I do not ask for a diagnosis. I only ask what helps and what gets in the way.',
      ],
    },
  },
  {
    id: 'whole',
    title: { hu: 'Tantárgyak helyett integrált zenei gondolkodás', en: 'Integrated musical thinking instead of separate subjects' },
    lead: {
      hu: 'Hangszer, szolfézs, összhangzattan, zeneszerzés, zeneirodalom: az órarend szétválasztja őket, a zenében együtt vannak.',
      en: 'Instrument, aural training, harmony, composition, music history: the timetable separates them; the music holds them together.',
    },
    body: {
      hu: [
        'A tantárgyi felosztásnak megvan az értelme. Rendszert ad, és egy-egy terület elmélyült, külön tanulmányozását teszi lehetővé. A nehézség ott kezdődik, ahol a tanítványra marad, hogy összerakja a részeket. Ismeri a nápolyi szextakkord szabályát, de nem veszi észre a saját darabjában. Szépen játszik egy fúgát, de még soha nem próbált két szólamot egymás mellé írni.',
        'Az integrált gondolkodás a kérdés helyét változtatja meg. A fogalom akkor kerül elő, amikor a mű megmutatja, és azonnal kipróbáljuk a hangszeren, füllel és tollal. A rendszerezés ezután jön: ami három műben is előfordult, annak nevet és helyet adunk.',
        'Így lassan kialakul a tanítvány saját térképe. Látja, hogy egy Bach-korál zárlata, egy romantikus toccata középrésze és a saját rögtönzése ugyanabból az építőkőből épül. Számomra ez a zenei műveltség egyik legszebb formája: a tudás, amely összeköt.',
        'Ez a munka jól megfér az iskolai tanulmányokkal. Aki zeneiskolába vagy konzervatóriumba jár, annak a külön tanult ismereteit segíthet egy művön belül egymáshoz kapcsolni.',
      ],
      en: [
        'Dividing music into subjects makes sense. It creates order and allows each area to be studied in depth. The difficulty begins where students are left to put the parts together by themselves. They know the rule for the Neapolitan sixth but do not notice it in their own piece. They play a fugue beautifully but have never tried to write two voices side by side.',
        'Integrated thinking changes where the question arises. A concept comes up when the piece shows it, and we try it at once: at the instrument, by ear and on paper. Systematic order comes afterwards: what has appeared in three pieces is given a name and a place.',
        'In this way students slowly draw a map of their own. They see that the cadence of a Bach chorale, the middle section of a Romantic toccata and their own improvisation are built from the same building block. To me this is one of the finest forms of musical culture: knowledge that connects.',
        'This work sits comfortably alongside formal studies. For those who attend a music school or conservatoire, it can help to bring together, within a single piece, what they learn in separate subjects.',
      ],
    },
  },
];

export default method;
