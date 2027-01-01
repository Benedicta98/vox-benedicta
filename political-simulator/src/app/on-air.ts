/** Mikor indulhat tévéműsor: a műsor a 3D-színpadon megy, kikapcsolt vagy hibás 3D-nézetnél láthatatlan lenne. */
import { L } from '../i18n/ui.ts';

/** Miért nem indulhat most műsor; üres, ha indulhat. Az App.air és a kabinetfőnök ugyanezt kérdezi, így a válaszuk nem térhet el. */
export function noAir(s: { failed?: string; quality?: string }): string {
  if (s.failed) return L('A tévéműsorhoz a 3D-nézet kell, amely most nem működik.', 'TV shows need the 3D view, which is not working now.');
  return s.quality === 'off' ? L('A tévéműsorhoz a 3D-nézet kell; a Beállításokban kapcsolható be.', 'TV shows need the 3D view; turn it on in Settings.') : '';
}
