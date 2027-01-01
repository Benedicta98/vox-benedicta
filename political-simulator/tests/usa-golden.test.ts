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
// Ha egy szándékos motorváltozás miatt módosulnak, a változást indokolni kell, és a tárolt mintákat (Unreal-minták, mérések) is újra kell készíteni.
const GOLD: Record<string, string[]> = {
  'obs:HUN:arany-1': ['0c9098e932dd3046', '8d9756a9cdf519e9', '553216eb74e10c72'],
  'obs:HUN:arany-2': ['1a5d782af3e462b1', 'f08e87814a6cc8c8'],
  'obs:USA:arany-1': ['88891627f97e585e', '9820429edaa34f35', '7016b9a4f0ee1b78'],
  'obs:USA:arany-2': ['0c53d1fba3f8f9db', 'ea7c5a876c9231a4'],
  'obs:DEU:arany-1': ['4d94db6e738b4c08', '9fbfa6956f854b70', '62b0bf6b58e4b1c2'],
  'obs:DEU:arany-2': ['c329228153f85241', 'f81ab8b5ddee1212'],
  'real:HUN:arany-3': ['20a4398189cf29bb', '46879ad5be06117a'],
  'real:USA:arany-4': ['39b03fd514e7de9e', '4182a42a0e1fd504'],
  'obs:HUN:hu-2018-05:arany-5': ['88972eace7cae930', '0ec06ef64bc364f0'],
};
type Play = (w: World, d: number) => void;
const run = (cfg: NewGame, marks: number[], play?: Play): string[] => { const w = newGame(cfg), h: string[] = []; let d = 0; for (const m of marks) { for (; d < m; d++) { tick(w); if (play) play(w, d); } h.push(stateHash(w)); } return h; };
const play: Play = (w, d) => { if (d % 9 === 0) exec(w, { k: 'act', id: 'speech', issue: 'health', region: 'HU-PE' }); if (d % 31 === 5) exec(w, { k: 'act', id: 'fundraise' }); const s = w.nation.situations.find((x) => x.mine); if (s) exec(w, { k: 'decide', id: s.id, opt: s.options[d % s.options.length].id }); };

for (const c of ['HUN', 'USA', 'DEU']) {
  test(`aranyminta: megfigyelő mód, ${c}, 1200 nap`, () => { assert.deepEqual(run({ seed: 'arany-1', mode: 'observer', country: c }, [0, 400, 1200]), GOLD[`obs:${c}:arany-1`]); });
  test(`aranyminta: megfigyelő mód, ${c}, második mag, 400 nap`, () => { assert.deepEqual(run({ seed: 'arany-2', mode: 'observer', country: c }, [0, 400]), GOLD[`obs:${c}:arany-2`]); });
}
test('aranyminta: karriermód játékosparancsokkal, HUN, 600 nap', () => { assert.deepEqual(run({ seed: 'arany-3', mode: 'real', country: 'HUN', character: { name: 'Teszt Elemér', sex: 0, age: 44, focus: 'orator', issue: 'health' }, party: { id: 'FIDESZ' } }, [0, 600], play), GOLD['real:HUN:arany-3']); });
test('aranyminta: karriermód a régi, általános USA-modellel, 400 nap', () => { assert.deepEqual(run({ seed: 'arany-4', mode: 'real', country: 'USA', character: { name: 'Test Person', sex: 1, age: 50, focus: 'expert', issue: 'health' } }, [0, 400]), GOLD['real:USA:arany-4']); });
test('aranyminta: történelmi kezdőpont (2018), 300 nap', () => { assert.deepEqual(run({ seed: 'arany-5', mode: 'observer', country: 'HUN', scenario: 'hu-2018-05' }, [0, 300]), GOLD['obs:HUN:hu-2018-05:arany-5']); });
