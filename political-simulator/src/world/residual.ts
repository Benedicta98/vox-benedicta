/**
 * Gyűjtősor: a pártok listájának az a sora, amely nem párt, hanem maradék. Három fajtája van: az adatforrás „egyéb” sora (kis pártok együtt), a független vagy párton kívüli képviselők sora, és a
 * pártadat nélküli országokban a kormányzó tömb mellé felvett „Egyéb erők”. A sorra leadott szavazat és a mandátum számít, de a sor nem szervezet: nem alakít kormányt, nem lép koalícióba,
 * nem adhat elnököt vagy államfőt, nincs elnöke, profilja és áramlata, nem egyesül és nem szakad. Ha nagyra nő, az azt jelenti, hogy sok a párt nélküli szavazó: ebből a pártrendszer
 * megújulása (polity/renewal.ts), a játszott országban az új mozgalmak folyamata (events/kinds.ts: newparty) alapít valódi pártot.
 *
 * Az egész programban ez az egyetlen meghatározás. A sort a létrehozás helye jelöli meg (`rest`); a jelölés előtti mentésekben az azonosító és a név mintája dönt.
 */
export interface Row { id: string; name: string; rest?: 1 }

/** az adatforrás gyűjtősorainak nevei. A név eleje önmagában nem elég: az „Independent Democratic Alliance” vagy az „Independent Patriots of Change” valódi párt */
const SOURCE = /^(Others?(?![A-Za-z])|Independents(?![A-Za-z])|Independent Deputies|Non-partisans|Groups of citizens)/;
/** az adatforrás sorának neve gyűjtősort jelöl-e (az országok felépítésekor, amíg nincs kész sor) */
export const residualName = (name: string): boolean => SOURCE.test(name);
/** a pártadat nélküli országok két sora: a kormányzó tömb (helykitöltő, de kormányoz) és a gyűjtősor */
export const RULING_BLOC = 'Kormányzó erők', REST_BLOC = 'Egyéb erők';
/** gyűjtősor-e a sor: a jelölése, régi mentésben az azonosítója (EGYEB, NEMZ), illetve az országkód-sorszám alakú azonosító és a gyűjtősorokra jellemző név együtt */
export const isResidual = (p: Row): boolean => p.rest === 1
  || ((p.id === 'EGYEB' || p.id === 'NEMZ') && !(/^Independent /.test(p.name) && !SOURCE.test(p.name)))
  || (/^[A-Z]{3}-\d+$/.test(p.id) && (p.name === REST_BLOC || SOURCE.test(p.name)));
/** helykitöltő kormányzó tömb ott, ahol a pártrendszerről nincs adat: kormányoz és választáson indul, de nem ismert párt, ezért nincs elnöke és áramlata */
export const isRulingBloc = (p: Row): boolean => p.name === RULING_BLOC && /^[A-Z]{3}-\d+$/.test(p.id);
/** ugyanez azonosító szerint egy pártlistában (jegyzőkönyvek, felmérések sorai); ismeretlen azonosítónál a két közös gyűjtősor neve dönt */
export const residualId = (ps: Row[], id: string): boolean => { const p = ps.find((q) => q.id === id); return p ? isResidual(p) : id === 'EGYEB' || id === 'NEMZ'; };
/**
 * Szétszórt szavazatok: az adatforrás „egyéb” és „független” sora sok kis párt és egyéni induló együtt, ezért egyetlen egyéni körzetben sem egy jelöltre esik, és körzetet nem nyer. A pártadat nélküli országok
 * gyűjtősora viszont a ház összes, nem a kormányzó tömbhöz tartozó képviselőjét jelenti: nekik van helyi jelöltjük.
 */
export const isScattered = (p: Row): boolean => isResidual(p) && p.name !== REST_BLOC;
/**
 * A gyűjtősor szavazóinak mekkora része nem tartozik egyik párthoz sem (0…1); `share`: a sor támogatottsága. A függetlenek és a pártadat nélküli országok gyűjtősorának szavazói mögött nincs párt: 1. Az „egyéb” sor
 * néhány létező kis párt együtt, amelyeknek saját táboruk van; minél nagyobb a sor, annál kevésbé magyarázza ezt néhány kis párt, ezért a hányad a sor arányával nő (modellfeltevés, mérték: maga az arány).
 */
export const partyless = (p: Row, share: number): number => (!isResidual(p) ? 0 : p.name === REST_BLOC || /^(Independents|Independent Deputies|Non-partisans|Groups of citizens)/.test(p.name) ? 1 : Math.min(1, share));
