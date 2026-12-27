/**
 * A híd és az Unreal közötti szerződés, 1-es változat.
 * Csak tömböket és egyszerű mezőket használ, hogy Unreal-oldalon egy az egyben USTRUCT-ra vagy Python-szótárra képezhető legyen.
 * Arányok 0..1 között, idők másodpercben, színek #rrggbb alakban.
 */
export const FORMAT = 'gps-studio', VERSION = 1;

/** honnan származnak a számok – a képernyőn is ki kell írni */
export type DataStatus = 'simulated' | 'documented' | 'test';
export interface Source { engine: string; scenario: string; seed: string; status: DataStatus; label: string; note: string }
export interface PartyInfo { id: string; name: string; short: string; color: string }
export interface SeatInfo { id: string; name: string; region: string; town: string; lon: number; lat: number; previous: string }
export interface Person { name: string; role: string; sex: 'f' | 'm'; age: number; host: boolean; partyId: string }
export interface Row { partyId: string; share: number; seats: number; delta: number }
export interface Call { t: number; seatId: string; partyId: string; margin: number; flip: boolean }
/** pillanatkép a feldolgozás állásáról */
export interface Frame { t: number; counted: number; calledSeats: number; leader: string; majority: string; rows: Row[] }
export type Screen = 'title' | 'cards' | 'bars' | 'seats' | 'map' | 'watch' | 'quote' | 'line';
export interface Card { label: string; value: string; note: string }
/** egy megszólalás; a kamera csak ajánlás, a rendező felülbírálhatja */
export interface Cue { t: number; dur: number; speaker: number; text: string; lowerName: string; lowerRole: string; screen: Screen; title: string; sub: string; cards: Card[]; fullscreen: boolean; camera: string; place: 'studio' | 'hq' }
export interface Show {
  format: typeof FORMAT; version: number; kind: 'election-night'; source: Source;
  channel: string; title: string; date: string; duration: number;
  electorate: number; turnout: number; threshold: number; seatsTotal: number; seatsMajority: number; seatsTwoThirds: number;
  parties: PartyInfo[]; constituencies: SeatInfo[]; previous: { date: string; status: DataStatus; turnout: number; rows: Row[] };
  cast: Person[]; frames: Frame[]; calls: Call[]; cues: Cue[]; ticker: string[]; result: Row[];
}
/** a parlament pillanatnyi állása: a későbbi parlamenti helyszínhez és a stúdió hírfalához */
export interface State {
  format: typeof FORMAT; version: number; kind: 'state'; source: Source; date: string;
  parties: PartyInfo[]; chamber: { name: string; total: number; members: { seat: number; name: string; partyId: string; constituency: string }[] };
  government: { pm: string; partyIds: string[]; ministers: { post: string; name: string; partyId: string }[] } | null;
  polls: Row[]; news: { date: string; title: string; body: string; topic: string; weight: number }[]; campaign: boolean; ticker: string[];
}
