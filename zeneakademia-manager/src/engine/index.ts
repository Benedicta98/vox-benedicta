/**
 * A közös motor homlokzata: a Global Political Simulator 2.0 azon részei, amelyeket a Zeneakadémia Manager változtatás nélkül használ.
 * A szimuláció és a felület a GPS-ből kizárólag ezen a fájlon keresztül importál; így egy helyen látszik, mi közös a két játékban.
 * Ami itt nincs (léptető, mentés, kapcsolati háló, eseményszálak), annak a GPS-beli megfelelője a politikai világállapothoz kötött:
 * azokat a Zeneakadémia Manager a GPS mintájára, saját állapotára írja meg (lásd docs/INTEGRACIO.md).
 */
export { Rng, seedState, hashString, next, type RngState } from '../../../political-simulator/src/core/rng.ts';
export { dexp, dlog, dpow, dsqrt, sigmoid, dtanh, logit, clamp, clamp01, lerp, approach, sum, round } from '../../../political-simulator/src/core/dmath.ts';
export { dayOf, ymd, iso, parseDay, weekday, fmtDate, HU_MONTHS, type Ymd } from '../../../political-simulator/src/core/calendar.ts';
export { stateHash } from '../../../political-simulator/src/core/hash.ts';
export { the, The, theW, TheW, rag, cap, num, pct, fixArt } from '../../../political-simulator/src/i18n/hungarian.ts';
