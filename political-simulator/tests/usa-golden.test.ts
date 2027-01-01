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
// Ha egy szándékos motorváltozás miatt módosulnak, a változást indokolni kell, és a tárolt mintákat (Unreal-minták, mérések) is újra kell készíteni.
const GOLD: Record<string, string[]> = {
  'obs:HUN:arany-1': ['656dd40aad6d5cf9', 'd9f0ad41ee5be1d1', '5a37b75dad2cd88a'],
  'obs:HUN:arany-2': ['9638939179ef339c', '0f4da4ebf028bba3'],
  'obs:USA:arany-1': ['24a49426dffea9ac', '09378c931a977dc4', 'c7605a8d672dc1f9'],
  'obs:USA:arany-2': ['ab48e3c869cdd98e', 'a77bc9d97a67d486'],
  'obs:DEU:arany-1': ['f663965b9fed0044', '828652f89555563e', 'd7783ae24c665c5f'],
  'obs:DEU:arany-2': ['c3d6173ce5833a08', 'd6f3a3aceed8b72e'],
  'real:HUN:arany-3': ['aeb4da09164a5d0d', 'bdf9c220b0cabfc0'],
  'real:USA:arany-4': ['6cf863c5a69bd2e9', 'f0a29d1aeeb2de3a'],
  'obs:HUN:hu-2018-05:arany-5': ['c8fe1663a1d2c108', '5ba4758cac1b6de0'],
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
