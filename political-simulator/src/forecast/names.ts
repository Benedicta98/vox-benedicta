/** A listák rövid neve és színe az elemző üzemmódban. A színek a játék meglévő pártszínei; a közös listák semleges árnyalatot kapnak. */
const NAME: Record<string, string> = { FIDESZ: 'Fidesz–KDNP', KOZOS14: 'MSZP–Együtt–DK–PM–MLP', EGYSEG: 'DK–Jobbik–Momentum–MSZP–LMP–Párbeszéd', JOBBIK: 'Jobbik', LMP: 'LMP', MSZP: 'MSZP', DK: 'DK', MOMENTUM: 'Momentum', EGYUTT: 'Együtt', MKKP: 'MKKP', MH: 'Mi Hazánk', TISZA: 'Tisza', MEMO: 'MEMO', FGTLN: 'Független jelölt' };
/** a választástól függő rövid név (a 2018-as MSZP-lista közös lista volt a Párbeszéddel) */
const NAME_AT: Record<string, string> = { 'MSZP@2018': 'MSZP–Párbeszéd' };
export const COLOR: Record<string, string> = { FIDESZ: '#f28c28', JOBBIK: '#b0a14a', LMP: '#3fae7a', MH: '#6f9140', MKKP: '#c8527a', MOMENTUM: '#8a63d2', MSZP: '#d1495b', DK: '#4a7fd6', TISZA: '#2f9fb0', KOZOS14: '#a07a8c', EGYSEG: '#7a86a8', EGYUTT: '#9a7f5c', MEMO: '#6f8f9a' };
export const OTHER_COLOR = '#8d8f96';
const EXTRA = ['#8c7fb0', '#b08a6a', '#6a9a8c', '#a8809a', '#93a070', '#b07878'];
const hash = (s: string): number => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };
/** Rövid név: ismert listánál a szokásos rövidítés, különben a hivatalos név. */
export const labelOf = (id: string, official?: string, year?: number): string => NAME_AT[`${id}@${year}`] ?? NAME[id] ?? official ?? id;
/** Szín: a lista saját színe; közös jelöltnél (A+B) az első tagé; ismeretlen listánál semleges árnyalat. */
export const colorOf = (id: string): string => COLOR[id] ?? COLOR[id.split('+')[0]] ?? (id.startsWith('~') ? OTHER_COLOR : EXTRA[hash(id) % EXTRA.length]);
