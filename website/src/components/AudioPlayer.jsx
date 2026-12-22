'use client';
import { useEffect, useRef, useState } from 'react';

function PlayerIcon({ kind }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {kind === 'play' && <path d="m8 5 11 7-11 7z" fill="currentColor" stroke="none" />}
      {kind === 'pause' && (
        <>
          <path d="M8 5v14M16 5v14" strokeWidth="3" />
        </>
      )}
      {(kind === 'volume' || kind === 'mute') && <path d="M3 9h4l5-4v14l-5-4H3z" />}
      {kind === 'volume' && (
        <>
          <path d="M16 8a6 6 0 0 1 0 8M18.5 5a10 10 0 0 1 0 14" />
        </>
      )}
      {kind === 'mute' && <path d="m16 9 5 6m0-6-5 6" />}
    </svg>
  );
}
function clock(e) {
  let a = Math.max(0, Math.floor(e || 0));
  return Math.floor(a / 60) + ':' + String(a % 60).padStart(2, '0');
}
function AudioPlayer({ recording, lang }) {
  let r = lang === 'hu';
  let o = useRef(null);
  let [c, u] = useState(false);
  let [d, h] = useState(0);
  let [p, m] = useState(recording.duration);
  let [g, j] = useState(0.65);
  let [v, x] = useState(false);
  let [b, k] = useState(false);
  useEffect(() => {
    if (o.current) {
      o.current.volume = g;
      o.current.muted = v;
    }
  }, [g, v]);
  return (
    <section className={'ap-player' + (c ? ' is-playing' : '')} aria-label={r ? 'Zenelejátszó' : 'Audio player'}>
      <audio
        ref={o}
        src={recording.audio}
        preload="metadata"
        onLoadedMetadata={(e) => {
          if (Number.isFinite(e.currentTarget.duration)) {
            m(e.currentTarget.duration);
          }
        }}
        onTimeUpdate={(e) => h(e.currentTarget.currentTime)}
        onPlay={() => u(true)}
        onPause={() => u(false)}
        onEnded={() => u(false)}
        onError={() => k(true)}
      />
      <div className="ap-disc-art">
        <img src={recording.image} alt="" loading="lazy" />
      </div>
      <div className="ap-player-body">
        <div className="ap-overline">{r ? 'Hangfelvétel' : 'Recording'}</div>
        <h3>{recording.title[lang]}</h3>
        <p>{recording.description[lang]}</p>
        <div className="ap-player-controls">
          <button
            className="ap-play"
            onClick={async function () {
              if (o.current) {
                if (c) {
                  o.current.pause();
                  return;
                }
                try {
                  k(false);
                  await o.current.play();
                } catch {
                  k(true);
                }
              }
            }}
            type="button"
            aria-label={c ? (r ? 'Szünet' : 'Pause') : r ? 'Lejátszás' : 'Play'}
          >
            <PlayerIcon kind={c ? 'pause' : 'play'} />
          </button>
          <div className="ap-wave-wrap">
            <div className="ap-wave-bars" aria-hidden="true">
              {recording.waveform.map((a, r) => (
                <span
                  style={{
                    height: a + '%',
                    '--bar-index': r % 9,
                  }}
                  className={r / recording.waveform.length <= d / p ? 'elapsed' : ''}
                  key={r}
                />
              ))}
            </div>
            <input
              className="ap-wave-seek"
              type="range"
              min={0}
              step={0.1}
              max={p}
              value={d}
              aria-label={r ? 'Lejátszási pozíció' : 'Playback position'}
              aria-valuetext={clock(d) + ' / ' + clock(p)}
              onChange={(e) => {
                let a = Number(e.target.value);
                if (o.current) {
                  o.current.currentTime = a;
                  h(a);
                }
              }}
            />
            <div className="ap-wave-time" aria-hidden="true">
              <span>{clock(d)}</span>
              <span>{clock(p)}</span>
            </div>
          </div>
          <div className="ap-volume">
            <button
              type="button"
              className="ap-audio-icon"
              aria-label={v ? (r ? 'Hang visszakapcsolása' : 'Unmute') : r ? 'Némítás' : 'Mute'}
              onClick={() => x(!v)}
            >
              <PlayerIcon kind={v || !g ? 'mute' : 'volume'} />
            </button>
            <input
              aria-label={r ? 'Hangerő' : 'Volume'}
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={v ? 0 : g}
              onChange={(e) => {
                j(Number(e.target.value));
                x(false);
              }}
            />
          </div>
        </div>
        {b && (
          <p role="status">
            {r ? 'A hangfájl betöltése sikertelen. Próbáld újra a lejátszást.' : 'The audio could not be loaded. Press play to try again.'}
          </p>
        )}
      </div>
    </section>
  );
}

export default AudioPlayer;
