/**
 * Valós nevek szűrője (alapfájl, nem modul): az adatcsomag minden valós személynevének összehasonlító kulcsa (namekey.ts), a 2026-os
 * jelöltek és az ismert anyakönyvi névalakok kulcsaival kiegészítve.
 * A kitalált nevek sorsolása (people.ts: usName) elveti azt a nevet, amelynek kulcsa itt szerepel. A kulcs a becenevek osztályát és a vezetéknevet tartalmazza,
 * így a „Mike” és a „Michael” alak, a középső név, a kezdőbetű és az utótag nem jelent kibúvót. A halmaz napoktól független: a kezdőnap után hivatalba lépő
 * dokumentált személy nevét sem kaphatja kitalált szereplő.
 * A csomag neveihez a motor saját névkészlete is társul (`alsoReal`): más ország vezetőinek és a magyar közszereplőknek a neve ugyanígy kizárt.
 * A készlet az első kérdéskor épül fel a csomagból (egyszer folyamatonként); az állapotba semmi nem kerül belőle.
 */
import { realNames } from './data.ts';
import { nameFull, nameKey } from './namekey.ts';

/**
 * A 2026-os szövetségi és kormányzóválasztás jelöltjeinek kulcsai a dokumentált eredménylistákból (a kutatási anyag körzetenkénti és tagállami táblái), akiket az adatcsomag nem tartalmaz.
 * Csak a szűrőhöz kellenek: a program ezeket a személyeket sehol nem nevezi meg.
 */
const CANDIDATES_2026 = (
  'aaron flint;aaron gies;abe hamadeh;ace parsi;adam austill;adam bauman;adam heimerman;adam ortiz;adam rueda;adam withrow;adlah donastorg;adonis hooslyn;adriel lam;' +
  'ahsen malik;alaha ahrar;alan aversa;alan bond;alan bradstock;alani bankhead;alexander cooke;alexander hale;alexander kent;alexander mcmenemy;alexander mealer;' +
  'alissa ellman;amanda green;amanda hollowell;amanda janoo;amanda pusczek;ammie akin;amy chai;andre easton;andrea kirby;andrea townsend;andres jinete;andrew beck;' +
  'andrew cox;andrew cranmer;andrew gerena;andrew koontz;andrew maidment;andrew parrott;andrew sneed;andrew williams;angel oakley;angela nixon;angela prilliman;' +
  'angelica duenas;angus purdy;anil kumar;anne golladay;anthony darrigo;anthony dilorenzo;anthony guy;anthony kozycki;anthony sabio;antonio futch;april verlato;' +
  'aristotle eliopoulos;armen kurdian;arnett satterla;arthur burks;arthur purves;ashley bell;aurora stuski;austin nieves;ayden scott;bale dalton;barbara kahl;' +
  'barbara regnitz;belinda foxspencer;benjamin ambrose;benjamin mendoza;benjamin wesley;bennie foster;bernadette greeneplacentia;bernadette wilson;berney flowers;' +
  'bethany mann;blake gendebien;blake huber;blake ut;blas attao;blay tarnoff;bo whitehead;brad meyer;brad smith;branden scrivener;brandon daugherty;brandon herrera;' +
  'brandon wade;brenda sanders;brendan gomez;brennan barrington;brent andersen;brian bengs;brian burley;brian corriea;brian lambert;brian shaver;brinker harding;bruce fine;' +
  'caitlin rourk;caitlyn gegen;caleb walker;callie barr;carey coleman;carl boyanton;carl lambrecht;carlos cruz;carlton bowen;carmela conroy;carmen bucco;caroline shinkle;' +
  'casey askar;casey shepard;cassie easley;celeste ut;ceretta smith;chad humphrey;chad koppie;charles booker;charles conboy;charles hoelter;charles tuttle;charlotte magoon;' +
  'chauna banks;chelsey hockett;cheryl riley;christian maxwell;christian vukasovich;christina peterson;christine hook;christopher backemeyer;christopher baum;' +
  'christopher beck;christopher chaffee;christopher chung;christopher dardzinski;christopher dennison;christopher gallant;christopher harden;christopher henry;' +
  'christopher jones;christopher lancia;christopher mitchell;christopher monday;christopher reichard;christopher royal;christopher shea;chuong vo;cinde warmington;' +
  'cinde wirth;claire reynolds;clay faircloth;cleophus dulaney;cliff johnson;clifton brown;clyde jones;clyde shabazz;cody whipple;colby watson;connie chan;conrad cable;' +
  'cooke harvey;cory robertson;courtney mcclain;craig honts;cristian morales;critter milton;curtis gibson;curtis goodwin;curtis stinnett;cyndi munson;da\'shone hughey;' +
  'damon galdo;dani sterbinsky;daniel ahlers;daniel barrios;daniel butierez;daniel cavender;daniel cottam;daniel cox;daniel green;daniel hartong;daniel minton;daniel osborn;' +
  'daniel sallis;daniel schwartz;darden copeland;darren bailey;david beckwith;david bushaw;david dawson;david else;david flippo;david graham;david pan;david redkey;' +
  'david russ;david sutman;dayna smith;dean arnold;deborah adeimy;deborah hosey;denise rosado;dennis clark;dennis conlon;dennis hannon;dennis mahoney;derek merrin;' +
  'destiny clayton;deva simmons;develle jackson;diamant hysenaj;dianne blais;didi okpareke;dillan vancil;dione sims;doc kovaly;donald coover;donald ownby;donald tracy;' +
  'douglas basler;douglas chapin;douglas mangeris;douglas marsh;douglas ollivant;dwayne romero;eddy rojas;edgardo baez;edmond laplante;edward espinoza;edward hershey;' +
  'edward pillersdorf;edward roland;edwin feller;edwin rivera;eleanor gilbreath;elias montgomery;eliott rodriguez;elizabeth farnham;elizabeth fitzgibbon;elizabeth hakola;' +
  'elizabeth kinney;elizabeth kirtley;elizabeth macy;emre houser;eric ching;eric conroy;eric flores;eric foreman;eric jenkins;eric yonce;erik kiehle;erik osberg;' +
  'espoir ngabo;eugene douglass;eunice lehmacher;evan hunt;everett jackson;everett wess;farid ishac;frederick clark;fredrick love;fualaau lancaster;galvin guerrero;' +
  'gary cordery;gary dye;gary grossi;gary swing;gary walkowicz;gay valimont;gaylon kent;genevieve angel;george austin;george marsh;george mcdermott;geral staten;' +
  'gerald heikes;gerald malloy;gerardo serrano;gonzalo duran;gregg hull;gregg mele;gregory cunningham;gregory levy;gregory stoker;guy meilleur;hallie shoffner;' +
  'heather smiley;heidi kuhn;helene neville;henry ward;hillary herzig;horace taylor;houston brignano;instant runoff;jackie auringer;jacob anders;jamee decio;james bronke;' +
  'james byrd;james casha;james desmond;james duffie;james higgins;james hooper;james johnson;james joyce;james macon;james marter;james pericola;james russell;' +
  'james sceniak;james walkowicz;jared fl;jasmine tx;jason clark;jason gibbs;jason pearce;jay bowman;jay feely;jean howardhill;jeanine driscoll;jeffrey belle;jeffrey frese;' +
  'jeffrey haggit;jeffrey wadlin;jeffrey walter;jena nelson;jennifer davis;jennifer honeycutt;jennifer jenkins;jennifer mazzuckelli;jennifer moore;jennifer roux;' +
  'jennifer todd;jereme peters;jeremy hearn;jeremy todd;jermaine johnson;jerrad christian;jerri green;jesse west;jessica arriaga;jessica ethridge;joan bell;joanne kuniansky;' +
  'joel azumah;john baucom;john codiga;john croisant;john day;john deaton;john duresky;john elleson;john hauer;john kamerath;john mcbride;john nagel;john salvesen;' +
  'john vincent;john vlahos;jomo williams;jonathan chavez;jonathan nez;jonny larsen;jordan conley;jordan herrera;jose vega;joseph arminio;joseph chou;joseph cinquemani;' +
  'joseph hathaway;joseph jock;joseph krzeczkowski;joseph males;joseph mitchell;joseph tache;joshua ashburn;joshua ertle;joshua kolasinski;joshua smead;joy powers;' +
  'julie fortier;justin early;justin filip;justin murphy;justin wagner;kailee buller;karen ortiz;kasie whitener;katherine cotten;katherine goodwin;katherine whitson;' +
  'katy tyndell;kaylee peterson;kedner maxime;kelley dennison;kellie keenan;kelly esti;kelly kirschner;kelly thompson;kenneth block;kent udell;kevin burge;kevin ca;' +
  'kevin craig;kevin lincoln;kevin martin;kevin vayko;kimberly hardy;kimberly overman;kristi burke;kwabena nkromo;kyle austin;kyle kirkland;kyle rable;kymone freeman;' +
  'lashonda holloway;laura jones;lauren jewett;lauren pena;lauren reinhold;laurie buckhout;laveta davenport;lawrence clark;lawrence marker;lawrence thompson;lee mcinnis;' +
  'leela gray;lily williams;linda ca;linda chapman;linda rayburn;lois fl;loran ayles;louis mizrahi;lowell reynolds;lupe castillo;lydia christensen;lynne walz;' +
  'maad abughazalah;macey budke;mai vang;makiba gaines;mallory dittmer;marc sosnowski;maria jukic;maria rodriquez;marisa simonetti;mark cohen;mark davis;mark elworth;' +
  'mark hackett;mark nair;marlon duran;marquette greenescott;marquita bradshaw;marshall wilson;martha fierro;martin odonnell;martin young;mary allen;mary sanders;mary silva;' +
  'matthew arndt;matthew baker;matthew day;matthew dunlap;matthew gromlich;matthew laszacs;matthew loesby;matthew montavon;maura keller;maurice mercer;max ganorkar;' +
  'megan wingfield;meleagi suitonuchapman;melissa hernandez;melissa mcdonough;melissa strange;melvin rivera;meredith ryan;mia pettus;micah jones;michael bahry;' +
  'michael beltran;michael bouchard;michael bridgford;michael cargile;michael chiaradio;michael croley;michael decillis;michael dublin;michael eisenhauer;michael goldstein;' +
  'michael katz;michael kirchner;michael klein;michael lipetri;michael marvin;michael masuda;michael mickevicius;michael minogue;michael noack;michael quirk;michael saliba;' +
  'michael sell;michael stoddard;michael thurow;michael veloff;michael whatley;michaela barnett;micheal oleary;michele tafoya;michelle head;mikel wein;missi hesketh;' +
  'mitchell clemmons;mitchell jacob;monica alponte;monique despain;moshe landman;n\'kiyla thomas;nadia milleron;nancy mannion;nancy wallace;natalie fleming;nathan berning;' +
  'nathan weise;nbsp nykoriak;neil gillespie;nicholas manganaro;nicholas sheedy;nicole locklin;nik sandman;niki conforti;nikki gronli;nirav sheth;p nykoriak;pamela delancy;' +
  'pamela moses;patricia mcmahon;patricia moore;patrick gillespie;patrick halpin;patrick mcauley;patrick mccracken;patti adair;paul berry;paul nolley;paul wikstrom;' +
  'pedro casas;pedro desouza;peter crosby;peter jassenoff;peter lynch;peter soule;peter verbica;peter williams;philip ehr;philip gray;phoenix altair;priscilla ghaznavi;' +
  'priscilla gonzalez;rachel anderson;rachel grage;rachel peace;rachel wallace;raelyn light;ralph alvarado;ralph ambrosio;ralph groves;ramon mora;randall terry;' +
  'randy langkraehr;rasheed walters;raymond bilger;raymond mckay;raymond pooley;rebecca bextel;rebecca lombard;rebecca stille;rebecca whiting;rhett marques;rhonda hamilton;' +
  'rhonda hart;ricardo cabrera;richard crosson;richard jackson;richard sills;richard stewart;riley owen;ritesh tandon;robb ryerse;robb tucker;robert burke;robert charles;' +
  'robert chew;robert henri;robert jones;robert khan;robert luffman;robert mahrou;robert mizusawa;robert moesinger;robert murray;robert people;robert wilson;robin ficker;' +
  'robin littau;robin richards;rocco bonacci;rodney king;ronald eller;ronald hopkins;ronald meinhardt;ronald muszynski;ronald russell;ronald whitfield;rosie pino;' +
  'rudy recile;russell best;rustin provance;ryan kelly;ryan teasdale;ryan walton;samantha mota;samir witta;samuel gallucci;samuel husseini;sandeep dixit;sandra kingyoung;' +
  'sandra scotter;sarah zabel;scott collier;scott meyers;scott singer;seamus otoole;sean kirrane;seth bodnar;seth harp;seth haskin;sevier white;shafina barnett;' +
  'shane dedrick;shane lewis;shannon bray;sharon renier;shaun finnie;shawn harris;shawn johnson;shelley moorhead;shelly arnoldi;shimon blau;shiva ayyadurai;simone coleman;' +
  'spencer meline;stacy garrity;stephanie vargas;steven burt;steven feldman;steven hilton;steven hohe;steven john;steven manos;steven parsons;steven shook;steven swinton;' +
  'steven welzer;steven woll;stylo sapaskis;susan hall;suz seymour;suzie byrd;taner lopez;tano tijerina;tanya lloyd;taylor wright;te brown;terrisa bukovinac;tessa hodge;' +
  'tharon chandler;theresa deboer;theresa fox;theresa green;theresa pickens;therese terlaje;thomas bailey;thomas egan;thomas hanson;thomas holbrook;thomas laehn;' +
  'thomas loecken;thomas mcmasters;thomas schmitz;thomas stalcup;tia lebrun;timothy bennett;timothy long;timothy rogers;timothy sharman;timothy tegan;tisha benoit;' +
  'todd achilles;todd schaefer;tonya hudson;tracey tackett;travis groo;trina swanson;tripp hutchinson;trygve hammer;tuifagaloa lefaoseu;ty pinkins;tyler bass;tyler davis;' +
  'tyler macallister;tyler mcclain;vanessa enoch;veronica fernandez;vic mellor;victor arias;victor marx;vincent george;virginia mcintyre;vivek ramaswamy;walter kristy;' +
  'wendell blankenship;whitfield harrington;william cody;william henry;william hill;william johanson;william redpath;william reeside;wilneida negron;winston jordan;' +
  'yolanda prince;yoshi matthews;zachary lahn;zebulon featherly;zuhdi jasser;zyon khalifa;'
).split(';');
/** Ismert politikusok anyakönyvi (a közéletben nem használt) keresztnevével képzett kulcsok; közismert adat, a csomag ezeket az alakokat nem közli. */
const LEGAL_NAMES = ['James Vance', 'Rafael Cruz', 'Addison McConnell', 'Bernard Sanders', 'Dustin Johnson', 'Earl Carter', 'Charles Roy', 'Joseph Arrington', 'James Hill', 'Harold Rogers',
  'Nimarata Haley', 'Robert O\'Rourke', 'Jay Pritzker', 'Glenn Thompson', 'Kashyap Patel', 'Willard Romney', 'Piyush Jindal', 'Richard DeWine', 'John Bush', 'John Ossoff', 'Christopher Sununu'];

/** A motor saját valós névkészlete: a világ vezetői (név szerint, névkulccsal hasonlítva) és a magyar közszereplők (magyar névsorrend: csak a teljes név egyezése számít, mindkét sorrendben). */
export interface EngineNames { world: Iterable<string>; hu: Iterable<string> }
let set: Set<string> | null = null, all: Set<string> | null = null, full: Set<string> = new Set(), more: (() => EngineNames) | null = null;
/**
 * A motor névkészletének bekötése (link.ts a betöltésekor hívja): kitalált amerikai szereplő más ország valós politikusának nevét sem viselheti. Alapfájl a motor más moduljait nem importálhatja, ezért a készlet függvényként érkezik,
 * és az első kérdéskor olvassuk ki.
 */
export function alsoReal(f: () => EngineNames): void { more = f; all = null; }
/** Az adatcsomag neveinek, a 2026-os jelölteknek és az anyakönyvi alakoknak a kulcsai. */
function pack(): Set<string> {
  if (!set) { set = new Set(); for (const n of realNames()) { const k = nameKey(n); if (k) set.add(k); } for (const k of CANDIDATES_2026) if (k) set.add(k); for (const n of LEGAL_NAMES) set.add(nameKey(n)); }
  return set;
}
function real(): Set<string> {
  if (!all) {
    all = new Set(pack()); full = new Set(); const E = more?.(); for (const n of E?.world ?? []) { const k = nameKey(n); if (k) all.add(k); }
    for (const n of E?.hu ?? []) { const f = nameFull(n), i = f.indexOf(' '); if (i > 0) { full.add(f); full.add(f.slice(i + 1) + ' ' + f.slice(0, i)); } }
  }
  return all;
}
/** Egyezik-e a név (kulcs szerint) az adatcsomag valamelyik valós személyének vagy jelöltjének nevével (a motor általános szereplőinek szűrője: link.ts). */
export function isPackName(name: string): boolean { const k = nameKey(name); return k !== '' && pack().has(k); }
/** Egyezik-e a név kulcs szerint az adatcsomag vagy a világ vezetőinek nevével: a szövegrészletek és a szavankénti összevetés (beírt név, naplószöveg) próbája; a gyakori magyar névpárok itt nem számítanak. */
export function isKeyedName(name: string): boolean { const k = nameKey(name); return k !== '' && real().has(k); }
/** Egyezik-e a név (kulcs szerint) valós személy nevével: az adatcsomagé, a világ vezetőié vagy a magyar közszereplőké. Kulcs nélküli (üres, egyetlen szóból álló) névre hamis. */
export function isRealName(name: string): boolean { const k = nameKey(name); return k !== '' && (real().has(k) || full.has(nameFull(name))); }
/** A szűrő különböző névkulcsainak száma. */
export function realNameCount(): number { return real().size; }
const WORD = "[A-ZÀ-ÖØ-ÞŐŰ][\\p{L}'’]*(?:-[A-ZÀ-ÖØ-ÞŐŰ][\\p{L}'’]*)*\\.?";
const RUN = new RegExp(`${WORD}(?:\\s+${WORD})+(?:-\\p{Ll}+)?`, 'gu');
/** Ennyi betűig vágjuk vissza az utolsó szót a magyar ragok miatt („Kovács Jánosnak”). */
const SUFFIX_MAX = 4;
/**
 * Szabad szövegben szereplő valós személynév, vagy null: a nagybetűvel kezdődő, egymás utáni szavak minden 2–4 szavas részletét összeveti a szűrővel, a ragozott alakokat is.
 * A naplóbejegyzések szövege nevet csak helyőrzővel tartalmazhat (log.ts).
 */
export function realNameIn(text: string): string | null {
  for (const m of text.matchAll(RUN)) {
    const t = m[0].replace(/-\p{Ll}+$/u, '').split(/\s+/);
    for (let i = 0; i < t.length - 1; i++) for (let j = i + 1; j < Math.min(t.length, i + 4); j++) {
      const head = t.slice(i, j).join(' ') + ' ', last = t[j].replace(/\.$/, '');
      for (let k = 0; k <= SUFFIX_MAX && last.length - k >= 3; k++) { const n = head + last.slice(0, last.length - k); if (isKeyedName(n)) return n; }
    }
  }
  return null;
}
