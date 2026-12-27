/** Kitalált, egyértelműen megjelölt tesztadat: a képernyők szélső eseteihez (hosszú nevek, sok párt, 0%). Nincs köze a szimulációhoz. */
import { FORMAT, VERSION, type Call, type Cue, type Frame, type Row, type Show } from './contract.ts';
export function testShow(): Show {
  const P = [['T1', 'Alfa Tesztpárt', 'Alfa', '#c94f3d'], ['T2', 'Béta Tesztpárt nagyon hosszú hivatalos névvel', 'Béta Szövetség', '#3d7fc9'], ['T3', 'Gamma Tesztpárt', 'Gamma', '#4f9d5b'], ['T4', 'Delta Tesztpárt', 'Delta', '#c9a23d'], ['T5', 'Epszilon Tesztpárt', 'Epszilon', '#8a63c9'], ['T6', 'Zéta Tesztpárt', 'Zéta', '#7c8794']].map(([id, name, short, color]) => ({ id, name, short, color }));
  const end = [0.312, 0.298, 0.187, 0.121, 0.0499, 0.0321], S = [66, 61, 45, 27, 0, 0], dur = 40, frames: Frame[] = [], calls: Call[] = [];
  const cons = Array.from({ length: 106 }, (_, i) => ({ id: `TK${String(i + 1).padStart(3, '0')}`, name: `Teszt ${i + 1}.`, region: 'Tesztvármegye', town: 'Tesztváros', lon: 19, lat: 47, previous: P[i % 4].id }));
  cons.forEach((c, i) => calls.push({ t: 4 + (i * 30) / 106, seatId: c.id, partyId: P[(i * 7) % 4].id, margin: 0.01 + (i % 13) / 40, flip: P[(i * 7) % 4].id !== c.previous }));
  for (let t = 0; t <= dur + 1e-6; t += 0.25) { const k = Math.min(1, Math.max(0, (t - 3) / 32)), rows: Row[] = P.map((p, i) => ({ partyId: p.id, share: k ? end[i] + (1 - k) * 0.05 * Math.sin(i * 2.1 + 1) : 0, seats: Math.floor(S[i] * k + 1e-9), delta: 0.02 * (i % 3) - 0.02 })); frames.push({ t, counted: k, calledSeats: calls.filter((c) => c.t <= t).length, leader: k ? 'T1' : '', majority: '', rows }); }
  const cue = (t: number, dur: number, screen: Cue['screen'], camera: string, text: string, title = ''): Cue => ({ t, dur, speaker: 0, text, lowerName: 'Teszt Műsorvezető', lowerRole: 'tesztszereplő', screen, title, sub: 'TESZTADAT', cards: screen === 'cards' ? [{ label: 'Részvétel', value: '61,3%', note: 'kitalált érték' }, { label: 'Hosszú feliratú kártya', value: '1 234 567', note: 'kitalált érték' }] : [], fullscreen: false, camera, place: 'studio' });
  return {
    format: FORMAT, version: VERSION, kind: 'election-night', source: { engine: 'testdata', scenario: 'teszt', seed: '-', status: 'test', label: 'TESZTADAT', note: 'Kitalált tesztadat a képernyők ellenőrzéséhez.' },
    channel: 'Meridián', title: 'Tesztadás', date: '2099-01-01', duration: dur, electorate: 7_900_000, turnout: 0.613, threshold: 0.05, seatsTotal: 199, seatsMajority: 100, seatsTwoThirds: 133, parties: P, constituencies: cons,
    previous: { date: '2095-01-01', status: 'test', turnout: 0.6, rows: [] }, cast: [{ name: 'Teszt Műsorvezető', role: 'tesztszereplő', sex: 'f', age: 40, host: true, partyId: '' }], frames, calls,
    cues: [cue(1, 6, 'title', 'CAM_CRANE', 'Ez egy tesztadás, minden szám kitalált.', 'Tesztadás'), cue(8, 6, 'cards', 'CAM_ANCHOR', 'Kártyák tesztje.', 'Kártyák'), cue(15, 6, 'map', 'CAM_WALL', 'Térkép tesztje.'), cue(22, 6, 'bars', 'CAM_JIB', 'Oszlopok tesztje.'), cue(29, 9, 'seats', 'CAM_WIDE', 'Mandátumok tesztje.')],
    ticker: ['Tesztsor: ez a szöveg kitalált', 'Második tesztsor ékezetekkel: árvíztűrő tükörfúrógép'], result: frames[frames.length - 1].rows,
  };
}
