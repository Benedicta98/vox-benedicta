'use client';
import { useEffect, useRef } from 'react';
import { enter } from './director';
import { PORTRAIT, scenes } from './scenes';

/**
 * What a section brings to the stage: a picture (one of motion/scenes.js by `name`, or a photograph from the
 * studio) and the form the five lines take while the section is in sight. Put it first inside the section.
 * The picture is an ordinary one, there without scripts too; the canvas only takes it over when it is ready.
 */
export default function Scene({ name, photo, alt = '', form = 'staff', lift = 0, glow = 1, first = false }) {
  const ref = useRef(null);
  const scene = scenes[name];
  useEffect(() => {
    const el = ref.current;
    return enter({
      section: el.parentElement,
      img: el.querySelector('img'),
      kind: scene?.kind ?? 'plain',
      depth: scene && ((src) => `/scenes/${name}-${/-p\.webp$/.test(src) ? 'pd' : 'd'}.webp`),
      part: scene?.part,
      x: photo?.x ?? scene?.x ?? 0.5,
      px: photo?.px ?? photo?.x ?? 0.5,
      y: photo?.y ?? scene?.y ?? 0.5,
      form,
      lift,
      glow,
    });
  }, [name, scene, photo?.src, photo?.x, photo?.px, photo?.y, form, lift, glow]);
  const at = (v) => `${(v ?? 0.5) * 100}%`;
  const look = { '--x': at(photo?.x ?? scene?.x), '--px': at(photo?.px ?? photo?.x), '--y': at(photo?.y ?? scene?.y) };
  const rest = { alt, decoding: 'async', loading: first ? 'eager' : 'lazy', fetchPriority: first ? 'high' : 'auto' };
  return (
    <div className="scene" ref={ref} style={look} aria-hidden={alt ? undefined : true}>
      {photo ? (
        <img
          key={photo.src}
          {...rest}
          sizes={photo.sizes ?? '100vw'}
          srcSet={photo.srcSet}
          src={photo.src}
          width={photo.width}
          height={photo.height}
        />
      ) : (
        scene && (
          <picture key={name}>
            <source media={PORTRAIT} srcSet={`/scenes/${name}-p.webp`} />
            <img
              {...rest}
              sizes={`max(100vw, ${Math.round((scene.w / scene.h) * 100)}vh)`}
              srcSet={`/scenes/${name}-s.webp 1100w, /scenes/${name}.webp ${scene.w}w`}
              src={`/scenes/${name}.webp`}
              width={scene.w}
              height={scene.h}
            />
          </picture>
        )
      )}
    </div>
  );
}
