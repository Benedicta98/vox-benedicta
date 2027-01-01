'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Organ } from '@/lib/organ';
import { sound } from '@/motion/state';

let speaking = null;

/*
 * While an organ of this page sounds, the five lines of the stage listen to it (motion/sound.js does the same for
 * the soundscape of the home page): its level, 0–1, stands where the stage reads how loud the music is, and what
 * stood there before comes back as soon as the organ is silent again.
 */
const ears = new WeakMap();
let heard = null;
function listen(organ) {
  if (heard?.organ === organ) return;
  hush();
  try {
    let ear = ears.get(organ);
    if (!ear) {
      const node = organ.audio.createAnalyser();
      node.fftSize = 512;
      // A branch beside the way to the loudspeaker: the sound itself is not touched.
      organ.out.connect(node);
      const wave = new Uint8Array(node.fftSize);
      ear = () => {
        node.getByteTimeDomainData(wave);
        let sum = 0;
        for (let i = 0; i < wave.length; i++) sum += (wave[i] - 128) ** 2;
        // One pipe reads about 0.05, a full chord with its melody about 0.13: the lines answer to both.
        return Math.min(1, (Math.sqrt(sum / wave.length) / 128) * 5.5);
      };
      ears.set(organ, ear);
    }
    heard = { organ, read: ear, before: sound.read };
    sound.read = ear;
  } catch {}
}
function hush(organ) {
  if (!heard || (organ && heard.organ !== organ)) return;
  if (sound.read === heard.read) sound.read = heard.before;
  heard = null;
}

/**
 * Plays notes written as [start in beats, length, midi, staff], and tells which beat is sounding.
 * Only one example on the page plays at a time.
 */
export function usePlayer() {
  const organ = useRef(null);
  const frame = useRef(0);
  const timer = useRef(0);
  const busy = useRef({ playing: false, keys: 0, notes: [] });
  const [beat, setBeat] = useState(null);
  const [pace, setPace] = useState(0.75);

  const rest = useCallback(() => {
    if (organ.current && !busy.current.playing && !busy.current.keys) hush(organ.current);
  }, []);

  const stop = useCallback(() => {
    cancelAnimationFrame(frame.current);
    clearTimeout(timer.current);
    organ.current?.silence();
    setBeat(null);
    busy.current.playing = false;
    rest();
    if (speaking === stop) speaking = null;
  }, [rest]);

  const play = useCallback(
    (notes, { bpm = 92, from = 0, to = 24, loop = false, onEnd } = {}) => {
      if (speaking && speaking !== stop) speaking();
      stop();
      speaking = stop;
      organ.current ??= new Organ();
      const second = 60 / bpm;
      let begin = organ.current.start() + 0.08;
      busy.current.playing = true;
      busy.current.notes = notes.filter((n) => n[0] >= from - 0.001 && n[0] < to - 0.001);
      listen(organ.current);
      setPace(second);
      const lay = () => {
        for (const [at, length, midi, staff] of notes) {
          if (at < from - 0.001 || at >= to - 0.001) continue;
          organ.current.pipe(midi, begin + (at - from) * second, Math.min(length, to - at) * second, staff ? 0.17 : 0.2);
        }
      };
      lay();
      const whole = (to - from) * second;
      const next = () => {
        if (loop) {
          begin += whole;
          lay();
          timer.current = setTimeout(next, whole * 1000);
        } else {
          stop();
          onEnd?.();
        }
      };
      // A timer decides when it is over, so it also ends in a tab that is not drawn.
      timer.current = setTimeout(next, whole * 1000 + (loop ? -120 : 160));
      const tick = () => {
        const now = (organ.current.audio.currentTime - begin) / second + from;
        const here = Math.max(from, Math.min(now < from && loop ? to + (now - from) : now, to - 0.001));
        // Nothing on the page changes between two quarters of a beat: the page is drawn again only when one begins.
        setBeat(Math.min(Math.max(from, Math.floor(here * 4 + 0.08) / 4), to - 0.25));
        frame.current = requestAnimationFrame(tick);
      };
      frame.current = requestAnimationFrame(tick);
    },
    [stop],
  );

  /** A key held down by the visitor. Gives back what lets it go. */
  const press = useCallback(
    (midi) => {
      organ.current ??= new Organ();
      const let_go = organ.current.pipe(midi, organ.current.start(), 0, 0.24);
      busy.current.keys++;
      listen(organ.current);
      let held = true;
      return () => {
        if (!held) return;
        held = false;
        // A key still down when the page is left: its organ is gone already, and so is its sound.
        try {
          let_go();
        } catch {}
        busy.current.keys--;
        rest();
      };
    },
    [rest],
  );

  useEffect(
    () => () => {
      stop();
      if (organ.current) hush(organ.current);
      organ.current?.close();
      organ.current = null;
    },
    [stop],
  );
  useEffect(() => {
    // A page put away (another tab, a locked phone) falls silent, like the other organ of the site (LabDemos.jsx).
    const hide = () => document.hidden && stop();
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, [stop]);
  /** The notes that sound at this moment. */
  const sounding = beat === null ? NONE : busy.current.notes.filter((n) => n[0] <= beat + 0.02 && beat < n[0] + n[1] - 0.02);
  return { beat, pace, sounding, playing: beat !== null, play, stop, press };
}
const NONE = [];
