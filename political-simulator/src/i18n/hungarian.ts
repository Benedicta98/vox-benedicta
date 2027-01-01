/** Magyar nyelvtani segéd a generált szövegekhez: névelő, hangrend szerinti toldalékolás, számnevek. */
const BACK = 'aáoóuú', FRONT_R = 'öőüű', FRONT = 'eéií', VOWELS = BACK + FRONT_R + FRONT;

export function harmony(w: string): 'back' | 'front' | 'round' {
  const v = [...w.toLowerCase()].filter((c) => VOWELS.includes(c));
  if (!v.length) return /[ezjclnrs]$/i.test(w) ? 'front' : 'back';
  const last = v[v.length - 1];
  if (BACK.includes(last)) return 'back';
  if (FRONT_R.includes(last)) return 'round';
  // semleges magánhangzó után a korábbi mély hangzó dönt, összetételnél az utolsó tag
  if (last !== 'e' && v.some((c) => BACK.includes(c))) return 'back';
  if (last === 'e' && v.length >= 2 && BACK.includes(v[v.length - 2]) && v.length > 2 && !/(?:ettel|ezet|elem|erelem|erem|kedés|ező|etem|elnök)$/.test(w)) return 'front';
  return 'front';
}
/** Betűnként kiejtett betűszó, amelynek első betűje magánhangzóval kezdődik kimondva (az MSZP, az LMP, az MTA); a szóként ejtettek (a NATO, a MÁV) nem ilyenek. */
const SPELLED = (w: string): boolean => { const m = /^[FLMNRSXY][A-ZÁÉÍÓÖŐÚÜŰ]*(?![a-záéíóöőúüű])/.exec(w); return !!m && !/[AÁEÉIÍOÓÖŐUÚÜŰ]/.test(m[0].slice(0, -1)); };
export const the = (w: string): string => (SPELLED(w) || /^[aáeéiíoóöőuúüű15]/i.test(w) && !/^1\d(?!\d{3})/.test(w) || /^(1|5)(\s|\.|$|\d{3}\s)/.test(w) ? 'az' : 'a');
/** Rövid név egy többszavas névből: az első két szó, de kötőszóra vagy névelőre nem végződhet („Bér és Nyugdíj Mozgalom” → „Bér és Nyugdíj”, nem „Bér és”). */
export const shortName = (name: string): string => { const W = name.split(' '); let k = Math.min(2, W.length); while (k < W.length && /^(és|meg|vagy|a|az|–|-)$/i.test(W[k - 1])) k++; return W.slice(0, k).join(' '); };
export const The = (w: string): string => { const t = the(w); return t[0].toUpperCase() + t.slice(1); };
export const theW = (w: string): string => `${the(w)} ${w}`;
export const TheW = (w: string): string => `${The(w)} ${w}`;

type Case = 'ban' | 'ba' | 'bol' | 'n' | 'ra' | 'rol' | 'nal' | 'hoz' | 'tol' | 'nak' | 'val' | 'ert' | 't' | 'kent' | 'ig' | 'e';
const DIG = ['cs', 'dz', 'gy', 'ly', 'ny', 'sz', 'ty', 'zs'];
/** végső a/e nyúlás */
const stem = (w: string): string => (/a$/.test(w) ? w.slice(0, -1) + 'á' : /e$/.test(w) ? w.slice(0, -1) + 'é' : w);
export function rag(word: string, c: Case): string {
  const h = harmony(word), b = h === 'back', st = stem(word);
  const last = word.slice(-1).toLowerCase(), isV = VOWELS.includes(last);
  switch (c) {
    case 'ban': return st + (b ? 'ban' : 'ben');
    case 'ba': return st + (b ? 'ba' : 'be');
    case 'bol': return st + (b ? 'ból' : 'ből');
    case 'ra': return st + (b ? 'ra' : 're');
    case 'rol': return st + (b ? 'ról' : 'ről');
    case 'nal': return st + (b ? 'nál' : 'nél');
    case 'hoz': return st + (b ? 'hoz' : h === 'round' ? 'höz' : 'hez');
    case 'tol': return st + (b ? 'tól' : 'től');
    case 'nak': return st + (b ? 'nak' : 'nek');
    case 'ert': return st + 'ért';
    case 'ig': return st + 'ig';
    case 'kent': return word + 'ként';
    case 'n': return isV ? st + 'n' : word + (b ? 'on' : h === 'round' ? 'ön' : 'en');
    case 'e': return isV ? st + (b ? 'ja' : 'je') : word + (b ? 'a' : 'e');
    case 't': return isV ? st + 't' : /[jlnrsz]$|ly$|ny$|sz$|zs$/.test(word) && !/[bcdfghjklmnpqrstvwxz]{2}$/.test(word.replace(/(ly|ny|sz|zs)$/, 'l')) ? word + 't' : word + (b ? (/(ház|ágy|al)$/.test(word) ? 'at' : 'ot') : h === 'round' ? 'öt' : 'et');
    case 'val': {
      if (isV) return st + (b ? 'val' : 'vel');
      const lw = word.toLowerCase();
      const di = DIG.find((d) => lw.endsWith(d));
      const dbl = di ? word.slice(0, -2) + di[0] + di : lw.slice(-2) === lw.slice(-1).repeat(2) ? word : word + last;
      return dbl + (b ? 'al' : 'el');
    }
  }
}
/** -vá/-vé: kancellárrá, miniszterelnökké */
export const translative = (w: string): string => { const x = rag(w, 'val'); return x.slice(0, -2) + (x.endsWith('al') ? 'á' : 'é'); };
export const cap = (w: string): string => w.charAt(0).toUpperCase() + w.slice(1);
export function num(x: number, d = 0): string {
  const neg = x < 0 && Math.abs(x) >= 0.5 * 10 ** -d, a = Math.abs(x).toFixed(d), [i, f] = a.split('.');
  const g = i.length > 4 ? i.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') : i;
  return (neg ? '−' : '') + g + (f ? ',' + f : '');
}
export const pct = (x: number, d = 1): string => num(x * 100, d) + '%';
export const ORD = ['nulladik', 'első', 'második', 'harmadik', 'negyedik', 'ötödik', 'hatodik', 'hetedik', 'nyolcadik', 'kilencedik', 'tizedik'];
export const ord = (n: number): string => ORD[n] ?? n + '.';

/** Országnevek helyhatározóval: Magyarországon, Franciaországban, a Fülöp-szigeteken, az Egyesült Államokban. */
const ON = new Set(['Magyarország', 'Izland', 'Málta', 'Ciprus', 'Srí Lanka', 'Haiti', 'Madagaszkár', 'Tajvan', 'Szamoa', 'Tuvalu', 'Vanuatu', 'Tonga', 'Barbados', 'Grenada', 'Mauritius', 'Kelet-Timor', 'Nauru', 'Palau', 'Saint Lucia', 'Dominikai Közösség']);
const ART = /(államok|királyság|emírségek|köztársaság|szigetek|fülöp)/i;
export const inCountry = (c: string): string => { const a = ART.test(c) && !/^(cook)/i.test(c) ? theW(c) : c; return ON.has(c) || /szigetek$/.test(c) ? rag(a, 'n') : rag(a, 'ban'); };
export const withCountry = (c: string): string => rag(ART.test(c) ? theW(c) : c, 'val');
export const theCountry = (c: string): string => (ART.test(c) ? theW(c) : c);
/** Az „a(z)” helyőrző feloldása a következő szó (szám, rövidítés) kiejtése szerint; személy- vagy tisztséghelyőrző ({p0}, {o0}) előtt változatlan marad, azt a megjelenítés oldja fel. */
export const art = (t: string): string => t.replace(/([Aa])\(z\) („?)(?=([^\s{]\S*))/g, (_m, a: string, q: string, w: string) => `${the(w) === 'az' ? a + 'z' : a} ${q}`);
/** A sablonokból adódó „a” névelő igazítása magánhangzós szó előtt. */
export const fixArt = (t: string): string => art(t).replace(/(^|[\s„(–])([Aa]) („?)(?=(\S+))/g, (m, p, a, q, w) => (the(w) === 'az' ? `${p}${a}z ${q}` : m));
/** napok ragozva a sorszámnév szerint: „1-jén”, „12-én” (tizenkettedikén), „30-án” (harmincadikán) */
export const onDay = (d: number): string => (d === 1 ? '1-jén' : `${d}-${[1, 4, 5, 7, 9].includes(d % 10) || d === 10 || d === 12 || d === 22 ? 'én' : 'án'}`);
/** Számjeggyel írt évszám utolsó kimondott tagja: az egyes, a kerek tízes (100-zal nem osztható), a százas vagy az ezres helyi érték dönt a toldalékról. */
const yearTail = (y: number): { one: number; ten: number; thousand: boolean } => ({ one: y % 10, ten: Math.floor(y / 10) % 10, thousand: y % 1000 === 0 });
/** az évszám mély hangrendű toldalékot kap-e: hárommal, hattal, nyolccal, húsz-, harminc-, hatvan-, nyolcvannal és a kerek százasokkal (2100: kétezer-egyszáz); az ezresek magasak (2000: kétezer) */
const yearBack = (y: number): boolean => { const t = yearTail(y); return t.one ? [3, 6, 8].includes(t.one) : t.ten ? [2, 3, 6, 8].includes(t.ten) : !t.thousand; };
/** Évszám -ban/-ben raggal a kiejtés szerint: 2016-ban, 2017-ben, 2020-ban, 2024-ben, 2100-ban. */
export const inYear = (y: number): string => `${y}-${yearBack(y) ? 'ban' : 'ben'}`;
/** Évszám -tól/-től raggal: 2026-tól, 2040-től. */
export const sinceYear = (y: number): string => `${y}-${yearBack(y) ? 'tól' : 'től'}`;
/** Évszámból képzett jelző: 2024-es, 2023-as, 2025-ös, 2026-os, 2030-as, 2040-es, 2100-as. */
export const ofYear = (y: number): string => { const t = yearTail(y); return `${y}-${t.one === 5 ? 'ös' : t.one === 6 ? 'os' : yearBack(y) ? 'as' : 'es'}`; };
