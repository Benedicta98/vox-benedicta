// Text for the ear: numbers, units and signs written out, so that a speech engine or a
// newsreader can say the line. Hungarian numbers in digits (also with endings: "7,2-es",
// "14-én") become words; English keeps plain integers, which every engine reads well, and
// only spells out signs and units.

const U = ['nulla', 'egy', 'kettő', 'három', 'négy', 'öt', 'hat', 'hét', 'nyolc', 'kilenc'];
const TENS = ['', 'tíz', 'húsz', 'harminc', 'negyven', 'ötven', 'hatvan', 'hetven', 'nyolcvan', 'kilencven'];
const SCALES = [[1e12, 'billió'], [1e9, 'milliárd'], [1e6, 'millió']];
const MONTHS = 'január|február|március|április|május|június|július|augusztus|szeptember|október|november|december';
const ORDINAL_OF = ['', 'elsej', 'második', 'harmadik', 'negyedik', 'ötödik', 'hatodik', 'hetedik', 'nyolcadik', 'kilencedik', 'tizedik'];

function below1000(n, compound) {
  const h = Math.floor(n / 100), t = Math.floor((n % 100) / 10), u = n % 10;
  let s = h ? `${h === 1 ? '' : h === 2 ? 'két' : U[h]}száz` : '';
  if (t && u) s += t === 1 ? 'tizen' : t === 2 ? 'huszon' : TENS[t];
  else if (t) s += TENS[t];
  if (u) s += compound && u === 2 ? 'két' : U[u];
  return s;
}

/** Whole number in Hungarian words, hyphenated above two thousand as the spelling rules ask. */
export function huWords(n) {
  n = Math.round(Math.abs(n));
  if (n === 0) return U[0];
  const parts = [];
  let rest = n;
  for (const [v, name] of SCALES) {
    const k = Math.floor(rest / v);
    if (k) { parts.push(`${huWords(k).replace(/kettő$/, 'két')}${name}`); rest -= k * v; }
  }
  const th = Math.floor(rest / 1000);
  if (th) parts.push(`${th === 1 && !parts.length ? '' : below1000(th, true)}ezer`);
  if (rest % 1000) parts.push(below1000(rest % 1000, false));
  return parts.join(n > 2000 ? '-' : '');
}

const ADJ = { nulla: 'nullás', egy: 'egyes', kettő: 'kettes', három: 'hármas', négy: 'négyes', öt: 'ötös', hat: 'hatos', hét: 'hetes', nyolc: 'nyolcas', kilenc: 'kilences', tíz: 'tízes', húsz: 'húszas', ezer: 'ezres' };
function withSuffix(words, suf) {
  if (/^(es|as|os|ös|s)$/.test(suf)) for (const k of Object.keys(ADJ)) if (words.endsWith(k)) return words.slice(0, -k.length) + ADJ[k];
  if (/^(ra|re|ról|ről|tól|től|ba|be|ban|ben|nál|nél)$/.test(suf)) return words.replace(/a$/, 'á') + suf;
  return words + suf;
}
/** "tizennegyedik" from 14 */
function ordinal(d) {
  if (d <= 10) return ORDINAL_OF[d];
  if (d === 20) return 'huszadik';
  if (d === 30) return 'harmincadik';
  const t = Math.floor(d / 10), u = d % 10;
  const pre = t === 1 ? 'tizen' : t === 2 ? 'huszon' : 'harminc';
  return pre + (u === 1 ? 'egyedik' : u === 2 ? 'kettedik' : ORDINAL_OF[u]);
}
/** Back-vowel day ordinals (másodika, harmadika, huszadika …); the rest take front endings. */
const back = (d) => d === 2 || d === 20 || d === 30 || (d !== 10 && [3, 6, 8].includes(d % 10));
const dayIs = (d) => (d === 1 ? 'elseje' : `${ordinal(d)}${back(d) ? 'a' : 'e'}`);
const dayOn = (d) => (d === 1 ? 'elsején' : `${ordinal(d)}${back(d) ? 'án' : 'én'}`);

function speakHu(text) {
  let s = text.replace(/[\u00a0\u202f]/g, ' ');
  s = s.replace(new RegExp(`(\\d{4})\\. (${MONTHS}) (\\d{1,2})\\.(?=\\s*[a-zA-ZÁÉÍÓÖŐÚÜŰáéíóöőúüű]|\\s*$|,)`, 'g'), (m, y, mo, d) => `${huWords(+y)} ${mo} ${dayIs(+d)}`);
  s = s.replace(new RegExp(`(${MONTHS}) (\\d{1,2})-j?(án|én)`, 'g'), (m, mo, d) => `${mo} ${dayOn(+d)}`);
  s = s.replace(new RegExp(`(${MONTHS}) (\\d{1,2})\\.`, 'g'), (m, mo, d) => `${mo} ${dayIs(+d)}`);
  s = s.replace(/(\d{1,2}):00(?= óra)/g, (m, h) => huWords(+h)).replace(/(\d{1,2}):(\d{2})(?= óra)/g, (m, h, mi) => `${huWords(+h)} óra ${huWords(+mi)} perc, azaz ${huWords(+h)}`);
  s = s.replace(/\s*\(VEI\)/g, ' a kitörési skálán').replace(/\bEF(\d)\b/g, (m, d) => `E F ${huWords(+d)}`).replace(/\bX(\d)/g, 'X $1').replace(/\bKp-index/g, 'K P index').replace(/\bTNT\b/g, 'té-en-té');
  s = s.replace(/\b(\d{1,3})\. (hét|hullám|hely|szélességi)/g, (m, d, w) => `${+d === 1 ? 'első' : ordinalLong(+d)} ${w}`);
  s = s.replace(/(\d+(?: \d{3})*)(?:,(\d+))?(?:-([a-záéíóöőúüű]+))?/g, (m, int, frac, suf) => {
    let w = huWords(Number(int.replace(/ /g, '')));
    if (frac) w = `${w} egész ${huWords(Number(frac))}${suf ? '' : ` ${['', 'tized', 'század', 'ezred'][Math.min(3, frac.length)]}`}`;
    return suf ? withSuffix(w, suf) : w;
  });
  s = s.replace(/(^|[\s(])\+(?=\S)/g, '$1plusz ').replace(/\u2212(?=\S)/g, 'mínusz ').replace(/%/g, ' százalék').replace(/ °C/g, ' Celsius-fok').replace(/ · /g, ', ').replace(/ – /g, ', ');
  s = s.replace(/kettő (ezer|millió|milliárd|billió|száz|ember|kilométer|méter|fok|nap|óra|ország|város|esemény|halál|új|sérült|aktív|egész)/g, 'két $1');
  for (const [r, n] of [['VIII', 8], ['VII', 7], ['XII', 12], ['XI', 11], ['IX', 9], ['X', 10], ['VI', 6], ['V', 5]]) s = s.replace(new RegExp(`(Mercalli-skálán: )${r}\\b`), `$1${huWords(n)}`);
  return s.replace(/\s{2,}/g, ' ').trim();
}
function ordinalLong(n) {
  if (n <= 30) return ordinal(n);
  return `${huWords(n)}. sorszámú`.replace('. ', ' ');
}

function speakEn(text) {
  let s = text.replace(/[\u00a0\u202f]/g, ' ');
  s = s.replace(/\$([\d.,]*\d)( (?:million|billion|trillion))?/g, (m, n, sc) => `${n}${sc || ''} dollars`);
  s = s.replace(/\b(\d{1,2}):00 UTC/g, "$1 o'clock universal time").replace(/\bUTC\b/g, 'universal time').replace(/\bVEI (\d)/g, 'explosivity index $1').replace(/\bEF(\d)/g, 'E F $1').replace(/\bKp\b/g, 'K P').replace(/\bTNT\b/g, 'T N T');
  s = s.replace(/%/g, ' percent').replace(/ °C/g, ' degrees Celsius').replace(/\u2212(?=\S)/g, 'minus ').replace(/(^|[\s(])\+(?=\S)/g, '$1plus ').replace(/ [·–] /g, ', ');
  return s.replace(/\s{2,}/g, ' ').trim();
}

/** The spoken form of a line. */
export function speakable(text, lang = 'hu') {
  const s = lang === 'en' ? speakEn(String(text)) : speakHu(String(text));
  return s.replace(/(^|[.!?] )(\p{Ll})/gu, (m, a, b) => a + b.toUpperCase());
}
