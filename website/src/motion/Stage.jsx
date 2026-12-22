'use client';
import { useEffect, useRef } from 'react';
import { direct } from './director';
import { start } from './state';

/** The one canvas behind everything. It belongs to the frame of the site, so it lives on while the pages change. */
export default function Stage() {
  const canvas = useRef(null);
  useEffect(() => {
    start();
    const director = direct(canvas.current);
    return () => director?.stop();
  }, []);
  return <canvas className="stage" ref={canvas} aria-hidden="true" />;
}
