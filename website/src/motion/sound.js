import { sound } from './state';

let context = null;
const known = new WeakMap();
/** Lets the lines hear an <audio> element. Called from a click, as browsers want it; without Web Audio it simply plays. */
export function hear(audio, volume = 1) {
  audio.volume = volume;
  try {
    context ??= new (window.AudioContext || window.webkitAudioContext)();
    void context.resume();
    let ear = known.get(audio);
    if (!ear) {
      ear = context.createAnalyser();
      ear.fftSize = 512;
      context.createMediaElementSource(audio).connect(ear);
      ear.connect(context.destination);
      known.set(audio, ear);
    }
    const wave = new Uint8Array(ear.fftSize);
    sound.read = () => {
      if (audio.paused) return 0;
      ear.getByteTimeDomainData(wave);
      let sum = 0;
      for (const v of wave) sum += (v - 128) ** 2;
      return Math.min(1, (Math.sqrt(sum / wave.length) / 128 / Math.max(audio.volume, 0.05)) * 2.2);
    };
  } catch {}
}
