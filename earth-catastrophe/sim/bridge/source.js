// Provenance block and message header of every bridge message.
//
// The conventions are those of the Global Political Simulator's Unreal bridge, so that one
// Unreal project can read both: `format`, `version`, `kind`, and a `source` whose `label`
// must stay on screen for as long as anything made from the message is visible.

export const PROTOCOL = 'earth-catastrophe-bridge';
export const PROTOCOL_VERSION = 1;

/** Long form of the permanent label (broadcast overlay, maps, rendered films). */
export const DISCLAIMER = { hu: 'Fiktív szimuláció', en: 'Fictional simulation' };

/** True for the small invented world of the tests: its data must not pass for the real map. */
export function isTestWorld(world) {
  return world.cities.length < 100;
}

/**
 * Where the numbers come from.
 * @returns {{ engine, scenario, seed, status: 'simulated'|'test', label, labelEn, note, noteEn }}
 */
export function sourceOf(sim) {
  const test = isTestWorld(sim.world);
  const sc = sim.scenario;
  return {
    engine: 'earth-catastrophe',
    scenario: sc && sc.id ? sc.id + (sc.variantId ? `/${sc.variantId}` : '') : 'sandbox',
    seed: String(sim.state.seed),
    status: test ? 'test' : 'simulated',
    label: test ? 'TESZTADAT' : 'SZIMULÁCIÓ',
    labelEn: test ? 'TEST DATA' : 'SIMULATION',
    note: test
      ? 'Kitalált tesztvilág a képernyők ellenőrzéséhez. Fiktív szimuláció.'
      : 'Fiktív szimuláció. Nem előrejelzés és nem valós esemény.',
    noteEn: test
      ? 'An invented test world for checking the screens. Fictional simulation.'
      : 'Fictional simulation. Neither a forecast nor a real event.',
  };
}

/** Header shared by all messages. */
export function head(sim, kind) {
  return { format: PROTOCOL, version: PROTOCOL_VERSION, kind, source: sourceOf(sim), tick: sim.tick };
}
