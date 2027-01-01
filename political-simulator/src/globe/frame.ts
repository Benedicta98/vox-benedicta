/** Egy képkocka közös adatai, amelyekből a földgömb rétegei rajzolnak. */
import type { M4, V3 } from '../render/math.ts';

export interface Frame {
  vp: M4; ivp: M4; eye: V3; /** a Nap iránya */ sun: V3; t: number; w: number; h: number;
  /** minőségi fokozat: 0 alacsony, 1 közepes, 2 magas */ tier: number;
  /** felszín feletti magasság földsugárban; képpont-egység (900 képpont magas képhez viszonyítva) */ alt: number; px: number;
  /** tematikus színezés mértéke (0 domborzat … 1 adatréteg) */ theme: number;
  /** az éjszakai sötétedés mértéke: adatréteg alatt és országközelben 0, hogy a térkép egyenletesen olvasható maradjon */ night: number;
  /** átmenet a fényképszerű képből (0) a letisztult térképstílusba (1) */ map: number;
  /** városi fények erőssége */ lamps: number;
  /** felhőzet erőssége, és a két felhőréteg hosszúsági elcsúszása (a kör törtrésze) */ cl: number; drift: [number, number];
  /** a hullámzás ideje */ wave: number;
  lod: number; det: number;
}
