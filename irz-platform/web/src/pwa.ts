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

export function startWorker() {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;
  let asked = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (asked) location.reload(); });
  navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js').then(r => {
    const ready = (w: ServiceWorker | null) => { if (w && navigator.serviceWorker.controller) update.set(w); };
    ready(r.waiting);
    r.addEventListener('updatefound', () => { const w = r.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed') ready(w); }); });
    setInterval(() => void r.update().catch(() => {}), 3_600_000);
  }, () => { /* works without it, only not offline */ });
  applyUpdate = () => { asked = true; update.value?.postMessage('now'); };
}
export let applyUpdate = () => {};
