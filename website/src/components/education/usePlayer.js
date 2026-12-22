'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Organ } from '@/lib/organ';

let speaking = null;

/**
 * Plays notes written as [start in beats, length, midi, staff], and tells which beat is sounding.
 * Only one example on the page plays at a time.
 */
export function usePlayer() {
  const organ = useRef(null);
  const frame = useRef(0);
  const timer = useRef(0);
  const [beat, setBeat] = useState(null);

  const stop = useCallback(() => {
    cancelAnimationFrame(frame.current);
    clearTimeout(timer.current);
    organ.current?.silence();
    setBeat(null);
    if (speaking === stop) speaking = null;
  }, []);

  const play = useCallback(
    (notes, { bpm = 92, from = 0, to = 24, loop = false, onEnd } = {}) => {
      if (speaking && speaking !== stop) speaking();
      stop();
      speaking = stop;
      organ.current ??= new Organ();
      const second = 60 / bpm;
      let begin = organ.current.start() + 0.08;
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
        setBeat(Math.max(from, Math.min(now < from && loop ? to + (now - from) : now, to - 0.001)));
        frame.current = requestAnimationFrame(tick);
      };
      frame.current = requestAnimationFrame(tick);
    },
    [stop],
  );

  /** A key held down by the visitor. Gives back what lets it go. */
  const press = useCallback((midi) => {
    organ.current ??= new Organ();
    return organ.current.pipe(midi, organ.current.start(), 0, 0.24);
  }, []);

  useEffect(
    () => () => {
      stop();
      organ.current?.close();
      organ.current = null;
    },
    [stop],
  );
  return { beat, playing: beat !== null, play, stop, press };
}
