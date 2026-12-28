import { Signal } from './store';

interface InstallEvent extends Event { prompt(): Promise<void> }
/** The browser's offer to install, kept until the person asks for it in the settings. */
export const install = new Signal<InstallEvent | null>(null);
/** A newer version waits; pages never swap under someone's hands. */
export const update = new Signal<ServiceWorker | null>(null);

window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); install.set(e as InstallEvent); });
window.addEventListener('appinstalled', () => install.set(null));
export const installed = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
export const apple = () => /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** How long after opening a page still counts as just opened. */
const FRESH = 15_000;
/** Not twice within a minute, whatever a host in the middle of a release may hand out. */
function firstLately(): boolean {
  try { const now = Date.now(), last = Number(sessionStorage.getItem('irz-updated')); sessionStorage.setItem('irz-updated', String(now)); return now - last > 60_000; } catch { return true; }
}

export function startWorker() {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;
  let asked = false, touched = false;
  for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => { touched = true; }, { once: true, capture: true });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (asked) location.reload(); });
  navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js').then(r => {
    // A page that has only just opened and that nobody has touched yet is in no one's hands: there the newer version comes in by itself.
    const ready = (w: ServiceWorker | null) => { if (!w || !navigator.serviceWorker.controller) return; update.set(w); if (!touched && performance.now() < FRESH && firstLately()) applyUpdate(); };
    ready(r.waiting);
    r.addEventListener('updatefound', () => { const w = r.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed') ready(w); }); });
    setInterval(() => void r.update().catch(() => {}), 3_600_000);
  }, () => { /* works without it, only not offline */ });
  applyUpdate = () => { asked = true; update.value?.postMessage('now'); };
}
export let applyUpdate = () => {};
