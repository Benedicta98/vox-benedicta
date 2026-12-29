/** Belépési pont – összekapcsolt változat: a Global Political Simulator 2.0 világával közös naptárban is indítható. */
import { boot } from './boot.ts';
import { isLinked, LINK_SCENARIOS, linkedTick, linkWorlds } from '../link/gps.ts';
boot({ create: linkWorlds, tick: linkedTick, is: isLinked, scenarios: LINK_SCENARIOS });
