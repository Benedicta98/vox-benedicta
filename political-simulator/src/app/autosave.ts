/**
 * Mikor készüljön automatikus mentés. A beállított gyakoriság játékidőben értendő; gyors futásnál viszont valós időben is ritkítjuk, mert egy mentés a teljes világot sorosítja.
 * Az elmaradt mentés adósság: a következő alkalomkor vagy a megálláskor készül el. Tiszta logika, böngésző nélkül is futtatható.
 */
/** két időszakos mentés között legalább ennyi valós idő telik el (ms) */
export const SAVE_GAP = 30000;
/** országos választás után azonnal (400 ms), más szavazás után csak ekkora valós szünettel; az elmaradt kisebb mentés nem adósság (ms) */
export const VOTE_GAP = 400, MINOR_GAP = 5000;
const VOTE = 'választás után';
/** ennyi mentés nélküli játéknap után a megállás is ment */
export const STOP_DAYS = 60;
export class AutoSave {
  /** a legutóbbi mentés játéknapja és valós ideje */
  day = 0; at = -1e9; /** elmaradt mentés oka; '' = nincs adósság */ owed = ''; /** a legutóbbi mentés ennyi ideig foglalta a fő szálat (ms): lassú gépen ritkábban fér bele */ cost = 0;
  open(day: number): void { this.day = day; this.at = -1e9; this.owed = ''; }
  done(day: number, now: number): void { this.day = day; this.at = now; this.owed = ''; }
  /** egy szimulált nap után; `vote`: 2 = országos, 1 = más szavazás zárult le; `every`: a beállított gyakoriság hónapban (0 = kikapcsolva); visszaadja a mentés okát vagy üres szöveget */
  step(day: number, first: boolean, vote: 0 | 1 | 2, every: number, now: number): string {
    if (!every) return ''; if (vote === 2 || (vote && now - this.at >= Math.max(MINOR_GAP, this.cost * 100))) this.owed = VOTE; else if (!this.owed && first && day - this.day >= Math.max(30, every * 30 - 5)) this.owed = 'időszakos';
    if (!this.owed || now - this.at < (this.owed === VOTE ? VOTE_GAP : Math.max(SAVE_GAP, this.cost * 100))) return ''; return this.owed;
  }
  /** a futás megállt: az elmaradt mentés most elkészül, és hosszabb mentés nélküli idő után a megállás maga is biztos pont */
  stop(every: number, day: number): string { return !every ? '' : this.owed || (day - this.day >= STOP_DAYS ? 'megállás' : ''); }
}
