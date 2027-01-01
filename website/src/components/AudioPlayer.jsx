'use client';
import { useEffect, useRef, useState } from 'react';
import { hear } from '@/motion/sound';
import { count, localize, name, say, tr, ui } from '@/i18n';

/** Time said in full, for whoever hears the player instead of seeing it. The words of the player itself are in i18n/ui.js. */
const OWN = {
  minutes: { one: tr('{n} perc', '{n} minute'), other: tr('{n} perc', '{n} minutes') },
  seconds: { one: tr('{n} másodperc', '{n} second'), other: tr('{n} másodperc', '{n} seconds') },
  hours: { one: tr('{n} óra', '{n} hour'), other: tr('{n} óra', '{n} hours') },
};
const words = { hu: localize(OWN, 'hu'), en: localize(OWN, 'en') };

function PlayerIcon({ kind }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {kind === 'play' && <path d="m8 5 11 7-11 7z" fill="currentColor" stroke="none" />}
      {kind === 'pause' && <path d="M8 5v14M16 5v14" strokeWidth="3" />}
      {(kind === 'volume' || kind === 'mute') && <path d="M3 9h4l5-4v14l-5-4H3z" />}
      {kind === 'volume' && <path d="M16 8a6 6 0 0 1 0 8M18.5 5a10 10 0 0 1 0 14" />}
      {kind === 'mute' && <path d="m16 9 5 6m0-6-5 6" />}
    </svg>
  );
}

const whole = (seconds) => Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
/** 4:07, and 1:04:07 from an hour on. */
function clock(seconds) {
  const s = whole(seconds);
  const rest = String(s % 60).padStart(2, '0');
  return s < 3600 ? `${Math.floor(s / 60)}:${rest}` : `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${rest}`;
}
/** The same for a machine: PT4M7S. */
const period = (seconds) => `PT${whole(seconds)}S`;
/** The same as a person would say it: 4 minutes 7 seconds. */
function spoken(seconds, lang) {
  const s = whole(seconds);
  const own = words[lang];
  const parts = [
    [Math.floor(s / 3600), own.hours],
    [Math.floor(s / 60) % 60, own.minutes],
    [s % 60, own.seconds],
  ].filter(([n], i) => n > 0 || (i === 2 && s < 60));
  return parts.map(([n, forms]) => count(forms, n)).join(' ');
}

// Only one recording sounds at a time: whichever starts asks the one before it to rest.
let sounding = null;
/** The lines can only hear what comes from this site: a recording from elsewhere would fall silent on its way through them. */
const ownSound = (audio) => {
  try {
    return new URL(audio.currentSrc || audio.src, location.href).origin === location.origin;
  } catch {
    return false;
  }
};

function AudioPlayer({ recording, lang }) {
  const w = ui(lang).media.audio;
  const audio = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [at, setAt] = useState(0);
  const [length, setLength] = useState(recording.duration || 0);
  const [volume, setVolume] = useState(0.65);
  const [muted, setMuted] = useState(false);
  const [failed, setFailed] = useState(false);
  // The time under the pointer, shown above the wave. Written straight into the page: the player need not be drawn again for it.
  const aim = useRef(null);
  const title = recording.title[lang];
  const wave = Array.isArray(recording.waveform) ? recording.waveform : [];
  const share = length > 0 ? Math.min(1, at / length) : 0;
  useEffect(() => {
    if (audio.current) {
      audio.current.volume = volume;
      audio.current.muted = muted;
    }
  }, [volume, muted]);
  useEffect(() => {
    const el = audio.current;
    // The recording may have told its length before this page could listen.
    if (el && Number.isFinite(el.duration) && el.duration > 0) setLength(el.duration);
    return () => {
      // Leaving the page ends the music, and with it what the lines hear.
      el?.pause();
      if (sounding === el) sounding = null;
    };
  }, []);
  const seek = (to) => {
    const el = audio.current;
    if (!el) return;
    const next = Math.min(length || 0, Math.max(0, to));
    el.currentTime = next;
    setAt(next);
  };
  const toggle = async () => {
    const el = audio.current;
    if (!el) return;
    if (playing) {
      el.pause();
      return;
    }
    try {
      setFailed(false);
      if (sounding && sounding !== el) sounding.pause();
      sounding = el;
      // From the click itself, as browsers want it: from now on the five lines move with this recording.
      if (ownSound(el)) hear(el, volume);
      await el.play();
      if ('mediaSession' in navigator && typeof MediaMetadata === 'function')
        navigator.mediaSession.metadata = new MediaMetadata({
          title,
          artist: name(lang),
          artwork: recording.image ? [{ src: recording.image }] : [],
        });
    } catch {
      setFailed(true);
    }
  };
  // Arrows step five seconds, Page Up and Page Down half a minute; Home and End are the slider's own.
  const keys = (e) => {
    const step = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5, PageUp: 30, PageDown: -30 }[e.key];
    if (!step) return;
    e.preventDefault();
    seek(at + step);
  };
  const point = (e) => {
    if (e.pointerType !== 'mouse' || !length || !aim.current) return;
    const wave = e.currentTarget;
    const box = wave.getBoundingClientRect();
    const share = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
    wave.style.setProperty('--aim', share.toFixed(4));
    wave.setAttribute('data-aim', '');
    aim.current.textContent = clock(share * length);
  };
  return (
    <section
      className={'ap-player' + (playing ? ' is-playing' : '')}
      aria-label={say(w.player, { title })}
      aria-busy={waiting || undefined}
      data-glow="open"
      data-reveal="rise"
      style={{ '--at': share }}
    >
      <audio
        ref={audio}
        src={recording.audio}
        preload="metadata"
        onDurationChange={(e) => {
          if (Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0) setLength(e.currentTarget.duration);
        }}
        onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)}
        onPlay={() => setPlaying(true)}
        onPlaying={() => setWaiting(false)}
        onWaiting={() => setWaiting(true)}
        onPause={() => {
          setPlaying(false);
          setWaiting(false);
        }}
        onEnded={() => setPlaying(false)}
        onError={() => {
          setFailed(true);
          setWaiting(false);
        }}
      />
      <div className="ap-disc-art" data-reveal="zoom">
        <img src={recording.image} alt="" loading="lazy" decoding="async" />
      </div>
      <div className="ap-player-body">
        <div className="ap-overline ap-player-state">
          {playing && (
            <span className="ap-player-live" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          )}
          {playing ? ui(lang).status.nowPlaying : w.recording}
        </div>
        <h3>{title}</h3>
        <p>{recording.description[lang]}</p>
        <div className="ap-player-controls">
          <button className="ap-play" onClick={toggle} type="button" aria-label={playing ? w.pause : w.play} data-busy={waiting || undefined}>
            <PlayerIcon kind={playing ? 'pause' : 'play'} />
          </button>
          <div className="ap-wave-wrap" onPointerMove={point} onPointerLeave={(e) => e.currentTarget.removeAttribute('data-aim')}>
            {wave.length ? (
              <div className="ap-wave-bars" aria-hidden="true">
                {wave.map((height, i) => (
                  <span style={{ height: height + '%', '--bar-index': i % 9 }} className={i / wave.length <= share ? 'elapsed' : ''} key={i} />
                ))}
              </div>
            ) : (
              <div className="ap-wave-bars ap-wave-plain" aria-hidden="true">
                <span />
              </div>
            )}
            <span className="ap-wave-head" aria-hidden="true" />
            <span className="ap-wave-aim" aria-hidden="true">
              <b ref={aim} />
            </span>
            <input
              className="ap-wave-seek"
              type="range"
              min={0}
              step="any"
              max={length || 0}
              value={Math.min(at, length || 0)}
              aria-label={w.position}
              aria-valuetext={say(w.positionValue, { time: spoken(at, lang), length: spoken(length, lang) })}
              onKeyDown={keys}
              onChange={(e) => seek(Number(e.target.value))}
            />
            <div className="ap-wave-time">
              <time dateTime={period(at)} aria-hidden="true">
                {clock(at)}
              </time>
              <time dateTime={period(length)}>
                <span aria-hidden="true">{clock(length)}</span>
                <span className="ap-said">{spoken(length, lang)}</span>
              </time>
            </div>
          </div>
          <div className="ap-volume">
            <button type="button" className="ap-audio-icon" aria-label={muted ? w.unmute : w.mute} onClick={() => setMuted(!muted)}>
              <PlayerIcon kind={muted || !volume ? 'mute' : 'volume'} />
            </button>
            <input
              aria-label={w.volume}
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={muted ? 0 : volume}
              onChange={(e) => {
                setVolume(Number(e.target.value));
                setMuted(false);
              }}
            />
          </div>
        </div>
        {failed && <p role="status">{ui(lang).error.audioLoad}</p>}
      </div>
    </section>
  );
}

export default AudioPlayer;
