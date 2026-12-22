/** A small organ made of sine waves: enough to hear the examples, with nothing to download. */
const PIPES = [
  [1, 0.55],
  [2, 0.3],
  [3, 0.09],
  [4, 0.1],
  [8, 0.03],
];
const frequency = (midi) => 440 * 2 ** ((midi - 69) / 12);

export class Organ {
  start() {
    if (!this.audio) {
      this.audio = new (window.AudioContext || window.webkitAudioContext)();
      const soft = this.audio.createDynamicsCompressor();
      this.out = this.audio.createGain();
      this.out.gain.value = 0.5;
      this.out.connect(soft).connect(this.audio.destination);
      const n = 12;
      const real = new Float32Array(n);
      const imag = new Float32Array(n);
      for (const [harmonic, level] of PIPES) imag[harmonic] = level;
      this.wave = this.audio.createPeriodicWave(real, imag);
      this.sounding = new Set();
    }
    void this.audio.resume();
    return this.audio.currentTime;
  }

  /** One pipe from [at] for [length] seconds; without a length it sounds until the returned function is called. */
  pipe(midi, at, length, level = 0.2) {
    const wind = this.audio.createGain();
    const pipe = this.audio.createOscillator();
    pipe.setPeriodicWave(this.wave);
    pipe.frequency.value = frequency(midi);
    wind.gain.setValueAtTime(0, at);
    wind.gain.linearRampToValueAtTime(level, at + 0.025);
    pipe.connect(wind).connect(this.out);
    pipe.start(at);
    const entry = { wind, pipe };
    this.sounding.add(entry);
    pipe.onended = () => this.sounding.delete(entry);
    const close = (when) => {
      wind.gain.cancelScheduledValues(when);
      wind.gain.setTargetAtTime(0, when, 0.03);
      pipe.stop(when + 0.25);
    };
    if (length) close(at + Math.max(0.05, length - 0.035));
    return () => close(this.audio.currentTime);
  }

  silence() {
    if (!this.audio) return;
    const now = this.audio.currentTime;
    for (const { wind, pipe } of this.sounding) {
      wind.gain.cancelScheduledValues(now);
      wind.gain.setTargetAtTime(0, now, 0.02);
      try {
        pipe.stop(now + 0.15);
      } catch {}
    }
    this.sounding.clear();
  }

  close() {
    this.silence();
    void this.audio?.close();
    this.audio = null;
  }
}
