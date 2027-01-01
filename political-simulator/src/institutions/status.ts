/**
 * Az országmodulok állapota: területenként megmondja, mi dokumentált, mi kézzel rögzített, mi levezetett és mi hiányzik.
 * A játék ezt az ország lapján és a Világ menüben megmutatja, hogy a hiányos modul ne tűnjön késznek.
 * Minden állítás a programban ténylegesen meglévő adatokból következik (RULES, KNOWN, GOVERNING, a személyadatbázis), nem kézi címke.
 */
import { RULES } from './derive.ts';
import { GOVERNING, GOV_NOTE, KNOWN, NOT_HELD } from '../world/known.ts';
import { newerVote } from '../world/official.ts';
import { ROW } from '../world/data.ts';
import { overdueVote } from '../world/build.ts';
import { HU_MONTHS, parseDay, ymd } from '../core/calendar.ts';
import { leadersAt } from '../people/db.ts';
import { MODULES } from './modules/index.ts';
import { the } from '../i18n/hungarian.ts';

/** Az első hullám országai (a 2.0 terv sorrendjében). */
export const FIRST_WAVE = ['USA', 'GBR', 'FRA', 'DEU', 'ITA', 'AUT', 'POL', 'SVK', 'CZE', 'ROU', 'ESP', 'CAN', 'JPN', 'KOR', 'AUS', 'IND', 'BRA', 'CHN', 'RUS', 'UKR'];
export type Level = 'ok' | 'part' | 'none';
export type Grade = 'detailed' | 'basic' | 'derived';
export interface ModuleItem { k: string; name: string; level: Level; text: string }
export interface ModuleStatus { id: string; wave: boolean; grade: Grade; items: ModuleItem[]; ok: number; part: number; none: number }
export const GRADE_HU: Record<Grade, string> = { detailed: 'részletes modul', basic: 'alapmodul, hiányos', derived: 'levezetett modul, hiányos' };
export const GRADE_NOTE: Record<Grade, string> = {
  detailed: 'Hivatalos adatokból épített, több kezdőnapról indítható modul. A hiányait a funkciójegyzék sorolja fel.',
  basic: 'A választási rendszer alapszabályai és a legutóbbi választás eredménye kézzel rögzített; a részletszabályok, a korábbi kezdőnapok, a miniszterek és a képviselők, valamint a területi szint hiányzik.',
  derived: 'Az intézmények és a pártok a nyilvános országadatokból levezetett közelítések. Az ország játszható, de a modul nem ellenőrzött.',
};
export const LEVEL_HU: Record<Level, string> = { ok: 'kész', part: 'részben', none: 'hiányzik' };
const KIND_HU: Record<string, string> = { hu: 'vegyes rendszer', hu89: 'vegyes rendszer (1989. évi XXXIV. törvény)', fptp: 'egyéni kerületek, relatív többség', tworound: 'kétfordulós egyéni kerületek', irv: 'rangsoroló szavazás', pr: 'arányos listás', pr_regional: 'arányos, területi listákkal', mmp: 'vegyes arányos', parallel: 'vegyes, két külön ágon', none: 'nincs versengő választás' };

const HEAD_BY: Record<string, string> = { direct: 'közvetlen választás, szükség esetén második fordulóval', college: 'elektori testület, államonként a legtöbb szavazatot kapó jelölt viszi az elektorokat', assembly: 'választógyűlés', hereditary: 'örökletes tisztség, választás nincs' };
/**
 * Az országmodullal rendelkező ország saját szabályai területenként: mit vezérel már a kézzel rögzített szabály, és mi maradt közelítés vagy hiány.
 * „Kész” csak az a terület, ahol a szabályt a játék pontosan követi, és ezt teszt ellenőrzi; minden más „részben” vagy „hiányzik”.
 */
function moduleItems(M: (typeof MODULES)[string], add: (k: string, name: string, level: Level, text: string) => void): void {
  const R = M.rules, open = M.sources.filter((x) => x.proof === 'megnyitva').length, seen = M.sources.filter((x) => x.proof === 'megerősítve').length;
  add('rules2', 'Országspecifikus intézmények', 'part', `Országmodul (${M.form}; állapot: ${M.asOf}): a naptár, az államfő választása, a kormány kinevezése és megbuktatása, valamint a második kamara az ország saját, jogszabályhely szerint rögzített szabályát követi. ${M.sources.length} hivatkozás: ${open} megnyitott, ${seen} keresésből megerősített forrás; ${M.unverified.length} tétel ellenőrizetlen, ${M.model.length} modellfeltevés, ${M.missing.length} hiány. A felsorolás a lap alján olvasható.`);
  add('cal', 'Választási naptár', R.cal.rule === 'fixed_date' ? 'ok' : 'part', `${M.calendar} ${R.cal.rule === 'fixed_date' ? 'A játék a rögzített napon tartja a választást; ezt teszt ellenőrzi.' : 'A játék a megbízatást az előző választás napjától számítja, és a szabály szerinti hétnapra teszi a szavazást (modell: a törvény az új ház első ülésétől számol, a napot pedig az arra jogosult szerv tűzi ki).'}${R.cal.early === 'none' ? ' Előrehozott választás nincs.' : ` Előrehozott választás: ${{ pm: 'a kormányfő kezdeményezésére', head: 'az államfő döntésével', deadlock: 'csak kormányalakítási vagy bizalmi válság után' }[R.cal.early]}, ${R.cal.snap[0]}–${R.cal.snap[1]} napon belül.`}`);
  add('head', 'Államfő', 'part', `${M.head.how} A játékban: ${HEAD_BY[R.head.by]}${R.head.maxTerms ? `, legfeljebb ${R.head.maxTerms} megbízatás` : ''}. ${R.head.by === 'hereditary' ? 'Az uralkodó a játszott országban kitalált szereplő; ha a tisztség megüresedik, kitalált utód lép trónra (az utódlás jogi részletei nincsenek modellezve).' : 'A jelöltek a játék szereplői, a pártok támogatottságából számolt eredménnyel; a jelöltállítás szabályai (ajánlások, előválasztás) hiányoznak.'}`);
  add('form', 'Kormányalakítás és -buktatás', 'part', `${M.gov.formation} ${M.gov.removal} A játékban: ${{ none: 'beiktatási szavazás nincs, a kormányfőt kinevezik', present: 'beiktatási szavazás a jelenlévők többségével', all: 'beiktatási szavazás az összes képviselő többségével' }[M.gov.investiture]}; ${{ none: 'bizalmatlansági indítvány nincs', simple: 'egyszerű bizalmatlansági indítvány', constructive: 'konstruktív bizalmatlansági indítvány (csak utód megnevezésével)' }[M.gov.noConfidence]}. A koalíciós tárgyalás menete általános, a pártok programbeli távolsága nem forrásolt.`);
  if (M.upper) add('upper', 'Második kamara', M.upper.elected ? 'part' : 'none', M.upper.elected ? `${M.upper.name}: ${M.upper.how} A játék a szabály szerinti napon megújítja, és számon tartja a kormányoldal többségét; a kezdő összetétel az alsóházi arányokból becsült, dokumentált összetétel nincs betöltve, a tagok nem szereplők.` : `${M.upper.name}: ${M.upper.how} A játék megnevezi, de az összetétele és a törvényhozási szerepe nincs modellezve.`);
  add('ref', 'Népszavazás és alkotmánybíráskodás', 'part', `${M.referendum} A játékban a magyar szabályú, választópolgári aláírásgyűjtéssel induló népszavazás itt nem fordul elő${R.review ? `; a törvények megtámadása ${the(R.t.court)} ${R.t.court} előtt általános szabály szerint zajlik.` : ', és bíróság nem semmisíthet meg törvényt.'}`);
}
/** A modul besorolása a részletek nélkül (listákhoz). */
export const gradeOf = (id: string): Grade => (id === 'HUN' ? 'detailed' : RULES[id] && KNOWN[id] ? 'basic' : 'derived');

/** startIso: a játék kezdőnapja (éééé-hh-nn); a valós állam- és kormányfő ehhez a naphoz tartozik. */
export function moduleStatus(id: string, startIso: string): ModuleStatus {
  const hu = id === 'HUN', rule = RULES[id], kn = KNOWN[id], L = leadersAt(id, startIso), row = ROW.get(id), items: ModuleItem[] = [];
  const add = (k: string, name: string, level: Level, text: string): void => { items.push({ k, name, level, text }); };
  if (hu) add('rules', 'Választási szabályok', 'ok', 'A hatályos törvény szerinti vegyes rendszer töredékszavazatokkal; a 2022-es és a 2026-os hivatalos eredmény a szavazatokból újraszámolva egyezik.');
  else if (rule) add('rules', 'Választási szabályok', 'part', `Kézzel rögzített alapszabály: ${KIND_HU[rule[0]] ?? rule[0]}${rule[1] ? `, ${String(+(rule[1] * 100).toFixed(2)).replace('.', ',')}%-os küszöb` : ''}${rule[3] ? `, ${rule[3]} egyéni kerület` : ''}. A részletszabályok (kerületi beosztás, kiegyenlítő mandátumok, többlépcsős kiosztás) nincsenek modellezve, és hivatalos eredményen nincs visszamérve.`);
  else add('rules', 'Választási szabályok', 'none', 'A World Factbook leírásából levezetett közelítés.');
  const newer = hu ? null : newerVote(id, startIso);
  if (newer) add('result', 'Legutóbbi választási eredmény', 'none', `${kn && !kn.doc ? 'Becslés' : kn || row?.lower?.parties.length ? 'Elavult' : 'Nincs betöltve'}: ${newer.note}`);
  else if (hu) add('result', 'Legutóbbi választási eredmény', 'ok', 'A Nemzeti Választási Iroda hivatalos eredménye választókerületenként (2018, 2022, 2026).');
  else if (kn?.doc && kn.url) add('result', 'Legutóbbi választási eredmény', 'part', `Országos mandátumszámok forrással (${kn.src}${kn.date ? `, ${kn.date}` : ''}); választókerületi eredmény nincs betöltve${kn.rows.some((r) => r[3] !== undefined) ? '' : ', a szavazatarány a mandátumokból becsült'}.`);
  else if (kn?.doc) add('result', 'Legutóbbi választási eredmény', 'part', `Kézi rögzítés hivatkozás nélkül, ellenőrizendő (${kn.src}).`);
  else if (kn?.unconfirmed) add('result', 'Legutóbbi választási eredmény', 'part', `Meg nem erősített mandátumszámok: ${kn.unconfirmed}. Forrás: ${kn.src}${kn.date ? `, ${kn.date}` : ''}.`);
  else if (kn) add('result', 'Legutóbbi választási eredmény', 'part', `Nincs versengő választás; a megoszlás becslés (${kn.src}).`);
  else add('result', 'Legutóbbi választási eredmény', 'none', 'A World Factbook 2026. februári kiadásából; elavult lehet, a szavazatarány becsült.');
  /* a betöltött adat saját menetrendje szerint a kezdőnap előtt újabb választás volt esedékes: az eredmény elavult lehet (azt nem állítja, hogy a választást megtartották); a tétel szintje marad, mert az adat megvan, csak a kora bizonytalan */
  if (!hu && !newer) { const d = overdueVote(id, parseDay(startIso)), it = items.find((x) => x.k === 'result'); const nh = NOT_HELD[id]; if (d !== null && it && nh && nh.date <= startIso) it.text = `A legutóbbi megtartott választás eredménye; ${nh.note} (eredeti esedékesség: ${nh.due}). ${it.text}`; else if (d !== null && it) { const q = ymd(d); it.text = `Elavult lehet: a betöltött adat szerint ${q.y}. ${HU_MONTHS[q.m - 1]} táján újabb választás volt esedékes; annak megtartásáról és eredményéről nincs betöltött adat. ${it.text}`; } }
  add('history', 'Korábbi kezdőnapok', hu ? 'ok' : 'none', hu ? 'Négy kezdőnap (2018, 2022, 2026 januárja és 2026 vége), mindegyik a saját napjának dokumentált állapotával.' : 'Csak a jelenlegi állapotból indítható; korábbi, időhű kezdőállapot nincs.');
  // elnöki rendszerben az elnök egyben kormányfő: ott egyetlen betöltött tisztség is teljes adat
  const pres = row?.sys === 'presidential', one = !!L.hos || !!L.hog, both = (!!L.hos && !!L.hog) || (pres && one && !(L.hos && L.hog));
  add('leaders', 'Állam- és kormányfő', both ? 'ok' : one ? 'part' : 'none', both && !(L.hos && L.hog) ? `Valós személy a kezdőnapon: ${(L.hos ?? L.hog)!.n} (elnöki rendszer: az elnök egyben a végrehajtó hatalom vezetője). Forrás: Wikidata.` : both ? (L.hos === L.hog ? `Valós személy a kezdőnapon: ${L.hos!.n}. Forrás: Wikidata.` : `Valós személyek a kezdőnapon: ${L.hos!.n} (államfő), ${L.hog!.n} (kormányfő). Forrás: Wikidata.`) : one ? `Csak az egyik tisztség betöltője ismert a kezdőnapon: ${(L.hos ?? L.hog)!.n}. Forrás: Wikidata.` : 'A kezdőnapra nincs betöltött személy; a vezetők kitalált szereplők.');
  add('people', 'Miniszterek, képviselők, pártvezetők', hu ? 'ok' : 'none', hu ? 'Az Országgyűlés képviselői, a kormánytagok és a pártelnökök 2014-től, időben változó tisztségekkel.' : 'Nincs betöltve; a kormány tagjai és a képviselők kitalált szereplők.');
  add('gov', 'Kormánypártok', hu ? 'ok' : GOVERNING[id] ? 'part' : 'none', hu ? 'A kezdőnapon hivatalban lévő kormány összetétele dokumentált.' : GOVERNING[id] ? `Kézzel rögzített lista a jelenlegi kormánypártokról; a tárcák elosztása nincs betöltve.${GOV_NOTE[id] ? ` Megjegyzés: ${GOV_NOTE[id]}.` : ''}` : 'Nincs rögzítve; a kormányt a legnagyobb párt köré a program állítja össze.');
  add('local', 'Területi és helyi szint', hu ? 'ok' : 'none', hu ? '3177 település, 19 vármegye és a főváros a 2014-es, a 2019-es és a 2024-es hivatalos eredménnyel.' : MODULES[id] ? `A területi beosztás rögzített (${MODULES[id].territory.map((x) => `${x.units} ${x.name}`).join(', ')}), de a területi kormányok, törvényhozások és a helyi választások hiányoznak; kitalált naptár szerint a játék nem tart helyi választást.` : row?.federal ? 'Nincs: a szövetségi tagállamok, tartományok kormányai és választásai hiányoznak.' : 'Nincs: a régiók és a helyi önkormányzatok választásai hiányoznak.');
  const M = hu ? undefined : MODULES[id];
  if (M) moduleItems(M, add);
  else add('rules2', 'Országspecifikus intézmények', hu ? 'ok' : 'none', hu ? 'Köztársasági elnök választása, kétharmados törvények, bizalmi szavazás, népszavazás.' : 'Az országra jellemző intézmények (például elektori kollégium, előválasztás, második kamara szerepe, alkotmánybíróság) csak általános formában szerepelnek.');
  const ok = items.filter((x) => x.level === 'ok').length, part = items.filter((x) => x.level === 'part').length, none = items.length - ok - part;
  const grade = gradeOf(id);
  return { id, wave: FIRST_WAVE.includes(id), grade, items, ok, part, none };
}
