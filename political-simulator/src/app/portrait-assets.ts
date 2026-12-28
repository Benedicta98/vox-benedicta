/** A portréatlaszok beágyazása: csak a böngészős belépési pont tölti be, a képek címe CSS-változóba kerül. */
import hu from '../../data/people/portraits-hu.webp';
import world from '../../data/people/portraits-world.webp';
export function installPortraits(): void { const s = document.documentElement.style; s.setProperty('--pa-hu', `url(${hu})`); s.setProperty('--pa-w', `url(${world})`); }
