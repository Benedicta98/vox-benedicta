import { test } from 'node:test'; import assert from 'node:assert/strict';
import { newGame, type NewGame } from '../src/game/newgame.ts'; import { tick } from '../src/game/tick.ts'; import { exec } from '../src/game/commands.ts'; import { stateHash } from '../src/core/hash.ts'; import type { World } from '../src/world/types.ts';

// Aranyminták: a mély USA-modell NÉLKÜLI világok állapotlenyomatai a megadott napszámoknál.
// A mély modell hozzáadása ezeket bitre változatlanul hagyja: aki `w.us` nélkül játszik (régi mentések, más országok, a régi általános USA), annak a szimulációja
// a mély modelltől semmiben sem változhat. A lenyomatok eredetileg a 0dcf19a állapotú (a mély modell előtti) motoron készültek; a 2026. december 31-i rezsimdinamika-javítás
// (demokratizálódás és diktatúrává válás a többi országban: src/polity, src/economy/recession.ts, trust.ts) szándékosan megváltoztatta a világ menetét, ezért a mintákat
// azon a motoron újraszámoltuk. Az újraszámolt értékek a mély modell fájljai nélküli fán (a javítás munkapéldányán) és a teljes fán azonosak.
// A magyar világok mintái ezután még egyszer változtak: a valós személyek távozásáról szóló hírszövegek semlegesek lettek (indok, életkor, „lemondott”, „menesztették” nélkül);
// ez csak szöveget érint, a világ menete (támogatottság, mandátumok, kormány, választások, a többi ország) bitre azonos maradt, a többi minta nem változott.
// Ugyanez történt, amikor a szabály minden hírre és helyzetre kiterjedt (valós személyről nincs idézet, kijelentés, szándék, minősítés; a döntés a tisztségé), és amikor a valós pártelnök
// helyére lépő játékos mandátumáról lekerült az előd azonosítója: a magyar világok mintái változtak, a többi országéi nem.
// A nem magyar világok mintái 2027. január 1-jén változtak: Magyarország sora, amikor nem az a játszott ország, a kezdőnapon hivatalban lévő kormányt leíró magyar kezdőpontból épül
// (addig a 2022-es parlament és kormány állt a kezdőnapra dokumentált kormányfő mellett). Ez a világ egy országának kezdőállapotát érinti; a magyar világok mintái nem változtak.
// Ugyanaznap a kezdőnap utáni minták még egyszer változtak, szöveg miatt: a választási archívum kezdő sora 30 országban „elavult lehet” megjegyzést és becslésjelzőt kapott
// (a betöltött adat saját menetrendje szerint a kezdőnap előtt újabb választás volt esedékes). A kezdő sor az állapot része, de a modell nem olvassa: a világ állapota e két mező nélkül
// három világban (DEU és HUN 500 nap, CHL 400 nap) bitre azonos a változtatás előtt és után. A kezdőnapi minták és a 2018-as világé nem változtak.
// Ugyanígy, szöveg miatt változtak a kezdőnap utáni minták, amikor a kezdő sor jelzőt kapott arról, hogy a kormányoldal a mandátumokból levezetett becslés (145 ország: nincs kézzel
// rögzített vagy keltezett kormányösszetétel); a világ állapota a jelző nélkül ugyanabban a három világban bitre azonos maradt. Ez a 2018-as világ kezdő sorait is érinti.
// Végül a nem magyar világok mintái változtak egy név miatt: a magyar törvényhozás az általános országsorban „Nemzetgyűlés” helyett „Országgyűlés” (institutions/derive.ts). A világ állapota a név
// egységesítése után három világban (DEU 500, HUN 400, AUT 400 nap) bitre azonos a változtatás előtt és után.
// Szándékos motorváltozás, minden minta változott: a gyűjtősor („egyéb”, függetlenek, a pártadat nélküli országok „Egyéb erők” sora) egyetlen meghatározást kapott (world/residual.ts),
// és egyik modellben sem kormányozhat, nem nyerhet választást, nincs elnöke; a nagyra nőtt gyűjtősorból a meglévő megújulási folyamat alapít valódi pártot (35 pártadat nélküli országban
// ez addig soha nem történhetett meg). A játszott monarchiákban a távozó uralkodót országmodul nélkül is kitalált utód követi; ez az itteni világokat nem érinti.
// Szándékos motorváltozás, minden minta változott: a dokumentált tisztségviselők megbízatásának vége. A modul nélküli országok választott államfőinek megbízatási határideje és ciklusszáma van
// (a megbízatás hossza és a megengedett ciklusszám országonként forrásból: data/world/head-terms.json), a dokumentált kormányfői tisztség rendszertípusonként mért rátával forog, a határidő nélküli
// tisztségek (uralkodók, zárt rendszerek vezetői) megüresedése az életkorból és a hivatali időből következik. A kezdőnapi minták is változtak: a határidők a kezdőnapon kerülnek az állapotba.
// Adatváltozás, minden minta változott: a parlamentek összetétele és a választások napja az IPU Parline hivatalos nyilvántartásából (data/world/parline.json), az országadatok forrásolt javításai
// (data/world/corrections.json: felcserélt kamaradátumok, megváltozott kamarák, hivatalosan várható következő választás), frissített kormányoldalak és tisztségviselők.
// Szövegváltozás, egyetlen minta változott (USA, második mag, 400. nap): a betűvel jelölt nevek névelője a betű neve szerint áll (i18n/hungarian.ts: „megjelent az R7-légúti vírus”, korábban „a R7-légúti
// vírus”). A két világ minden 12 betűnél hosszabb szövegét összevetve ez az egyetlen eltérés; a fő ágon a névelő egysoros módosítása önmagában ugyanezt az új mintát adja.
// Ha egy szándékos motorváltozás miatt módosulnak, a változást indokolni kell, és a tárolt mintákat (Unreal-minták, mérések) is újra kell készíteni.
const GOLD: Record<string, string[]> = {
  'obs:HUN:arany-1': ['ddfa17427363a86e', '17b7514178b44732', '808d7f77a6984424'],
  'obs:HUN:arany-2': ['53f46aa5d0596cf4', '4cb65685101825d9'],
  'obs:USA:arany-1': ['87c40acf08cd64b5', 'fea3c32cd56b06a8', '5700e5989d5da60e'],
  'obs:USA:arany-2': ['3c3ba8b87e3dc68b', '8ae5252294ce00d8'],
  'obs:DEU:arany-1': ['bded999e757a9d51', 'dc9229847e3a223c', 'd666f452ad6c69da'],
  'obs:DEU:arany-2': ['7bdef0aa5aef1855', '75faa34cba713659'],
  'real:HUN:arany-3': ['4b95919dd84848f5', '8958d059e35c8c06'],
  'real:USA:arany-4': ['d5c72980a43c2c72', 'bfd58d6381efd6e4'],
  'obs:HUN:hu-2018-05:arany-5': ['4bf1a4373c0c0f57', 'e3760f88f5665db3'],
};
type Play = (w: World, d: number) => void;
/**
 * A világévkönyv (`World.yb`, world/yearbook.ts) passzív archívum: csak olvas, véletlent nem húz, és a szimuláció egyetlen része sem olvassa.
 * A rögzített minták ezért nélküle készülnek: így a bevezetése előtti minták változatlanul érvényesek, és azt is bizonyítják, hogy az évkönyv a
 * világ többi részén semmit nem változtatott. Magát az évkönyvet a tests/chronicle.test.ts ellenőrzi.
 */
const noYearbook = (w: World): World => { const { yb: _yb, ...rest } = w; return rest as World; };
const run = (cfg: NewGame, marks: number[], play?: Play): string[] => { const w = newGame(cfg), h: string[] = []; let d = 0; for (const m of marks) { for (; d < m; d++) { tick(w); if (play) play(w, d); } h.push(stateHash(noYearbook(w))); } return h; };
const play: Play = (w, d) => { if (d % 9 === 0) exec(w, { k: 'act', id: 'speech', issue: 'health', region: 'HU-PE' }); if (d % 31 === 5) exec(w, { k: 'act', id: 'fundraise' }); const s = w.nation.situations.find((x) => x.mine); if (s) exec(w, { k: 'decide', id: s.id, opt: s.options[d % s.options.length].id }); };

for (const c of ['HUN', 'USA', 'DEU']) {
  test(`aranyminta: megfigyelő mód, ${c}, 1200 nap`, () => { assert.deepEqual(run({ seed: 'arany-1', mode: 'observer', country: c }, [0, 400, 1200]), GOLD[`obs:${c}:arany-1`]); });
  test(`aranyminta: megfigyelő mód, ${c}, második mag, 400 nap`, () => { assert.deepEqual(run({ seed: 'arany-2', mode: 'observer', country: c }, [0, 400]), GOLD[`obs:${c}:arany-2`]); });
}
test('aranyminta: karriermód játékosparancsokkal, HUN, 600 nap', () => { assert.deepEqual(run({ seed: 'arany-3', mode: 'real', country: 'HUN', character: { name: 'Teszt Elemér', sex: 0, age: 44, focus: 'orator', issue: 'health' }, party: { id: 'FIDESZ' } }, [0, 600], play), GOLD['real:HUN:arany-3']); });
test('aranyminta: karriermód a régi, általános USA-modellel, 400 nap', () => { assert.deepEqual(run({ seed: 'arany-4', mode: 'real', country: 'USA', character: { name: 'Test Person', sex: 1, age: 50, focus: 'expert', issue: 'health' } }, [0, 400]), GOLD['real:USA:arany-4']); });
test('aranyminta: történelmi kezdőpont (2018), 300 nap', () => { assert.deepEqual(run({ seed: 'arany-5', mode: 'observer', country: 'HUN', scenario: 'hu-2018-05' }, [0, 300]), GOLD['obs:HUN:hu-2018-05:arany-5']); });
