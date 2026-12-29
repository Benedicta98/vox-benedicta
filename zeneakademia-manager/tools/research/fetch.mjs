#!/usr/bin/env node
/**
 * Forrásoldal letöltése a kutatáshoz, pillanatképpel.
 *
 *   node tools/research/fetch.mjs <url> [--grep <minta>] [--ctx N] [--max N] [--links] [--refresh]
 *
 * Mit csinál:
 *   - letölti az oldalt (HTML, PDF vagy sima szöveg), és szöveget von ki belőle;
 *   - a nyers fájlt, a szöveget és a letöltés adatait (URL, végső URL, állapotkód, időpont, SHA-256) a pillanatkép-könyvtárba teszi;
 *   - kiírja a fejlécet és a szöveget (vagy --grep esetén csak az illeszkedő sorokat a környezetükkel).
 *
 * A pillanatkép a tools/research/check.mjs alapja: egy kutatási adat csak akkor számít ellenőrzöttnek, ha a szó szerinti idézete
 * megtalálható a hivatkozott forrás itt eltárolt szövegében. A pillanatképek nem kerülnek a tárolóba (a lapok szövege másé);
 * a tárolóba az adat, a forrás címe, a letöltés napja, a lap ujjlenyomata és a rövid idézet kerül.
 *
 * A letöltés a curl programmal megy (a munkamenet hálózati beállításait az követi megbízhatóan), általános kliensnévvel.
 */
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const CACHE = process.env.ZM_RESEARCH_CACHE ?? path.join(ROOT, '.research-cache');
const UA = 'data-research-fetch/1.0 (generic client)';
export const keyOf = (url) => crypto.createHash('sha1').update(url).digest('hex');
export const metaOf = (url) => { const f = path.join(CACHE, keyOf(url) + '.meta.json'); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null; };
export const textOf = (url) => { const f = path.join(CACHE, keyOf(url) + '.txt'); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null; };

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', laquo: '«', raquo: '»', bdquo: '„', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', shy: '', copy: '©', reg: '®', middot: '·', bull: '•',
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', ouml: 'ö', uuml: 'ü', auml: 'ä', Ouml: 'Ö', Uuml: 'Ü', Auml: 'Ä', szlig: 'ß', agrave: 'à', egrave: 'è', ugrave: 'ù',
  acirc: 'â', ecirc: 'ê', icirc: 'î', ocirc: 'ô', ucirc: 'û', ccedil: 'ç', Ccedil: 'Ç', euml: 'ë', iuml: 'ï', ntilde: 'ñ', oslash: 'ø', aring: 'å', Aring: 'Å', aelig: 'æ', oelig: 'œ', Egrave: 'È', Agrave: 'À', Ecirc: 'Ê' };
const decode = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&([a-zA-Z]+);/g, (m, n) => ENT[n] ?? m);

/** HTML-ből olvasható szöveg: a tördelő elemek sortörést adnak, a táblázatcellák közé „ | ” kerül. */
export function htmlToText(html) {
  let s = html.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|noscript|svg|template|iframe)\b[\s\S]*?<\/\1\s*>/gi, ' ');
  // egy menetben minden címke: az idézőjeles attribútumértékben álló „>” nem zárja le a címkét
  s = s.replace(/<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b(?:[^>"']|"[^"]*"|'[^']*')*>/g, (_, close, tag) => { const t = tag.toLowerCase(); return (t === 'td' || t === 'th') && close ? ' | ' : BLOCK.has(t) ? '\n' : ' '; });
  s = decode(s.replace(/<[^>]*>/g, ' '));
  const lines = s.split('\n').map((l) => l.replace(/[ \t\u00a0\u200b\ufeff]+/g, ' ').replace(/( \| ?)+$/, '').trim()).filter(Boolean), out = [];
  for (const l of lines) if (out[out.length - 1] !== l) out.push(l);
  return out.join('\n');
}
const BLOCK = new Set('br hr p div li ul ol tr table h1 h2 h3 h4 h5 h6 section article header footer nav main aside dd dt dl blockquote figure figcaption option address details summary'.split(' '));
const titleOf = (html) => decode((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? '').replace(/\s+/g, ' ').trim());
const linksOf = (html, base) => { const l = []; for (const m of html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) { let u; try { u = new URL(decode(m[1]), base).href; } catch { continue; } if (!/^https?:/.test(u)) continue; const t = decode(m[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim(); l.push([u, t]); } return l; };

const curl = (url, head, body) => execFileSync('curl', ['-sS', '-L', '--max-redirs', '8', '--max-time', '45', '--max-filesize', '12000000', '--compressed', '-A', UA, '-H', 'Accept: text/html,application/xhtml+xml,application/pdf;q=0.9,*/*;q=0.5', '-D', head, '-o', body, '-w', '%{http_code}\n%{url_effective}\n%{content_type}', '--', url], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60000 });
/** Letölt és eltárol; a visszaadott meta.ok hamis, ha a kiszolgáló nem 2xx választ adott vagy a letöltés nem sikerült. */
export function fetchUrl(url, { refresh = false } = {}) {
  fs.mkdirSync(CACHE, { recursive: true }); const k = keyOf(url), fm = path.join(CACHE, k + '.meta.json'), fb = path.join(CACHE, k + '.bin'), ft = path.join(CACHE, k + '.txt');
  if (!refresh && fs.existsSync(fm) && fs.existsSync(ft)) { const m = JSON.parse(fs.readFileSync(fm, 'utf8')); if (m.ok) return m; }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zmf-')), body = path.join(tmp, 'body'), head = path.join(tmp, 'head');
  let meta = { url, ok: false, status: 0, finalUrl: url, type: '', fetchedAt: new Date().toISOString(), error: '' };
  try {
    let w = ''; for (let n = 0; ; n++) { w = curl(url, head, body); const c = +w.split('\n')[0]; if (![429, 502, 503, 504].includes(c) || n >= 3) break; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, [8000, 25000, 50000][n]); }
    const [code, eff, ctype] = w.split('\n'); meta = { ...meta, status: +code, finalUrl: eff || url, type: (ctype || '').toLowerCase() };
    const buf = fs.existsSync(body) ? fs.readFileSync(body) : Buffer.alloc(0); meta.bytes = buf.length; meta.sha256 = crypto.createHash('sha256').update(buf).digest('hex');
    let text = '', html = '';
    if (/pdf/.test(meta.type) || buf.subarray(0, 5).toString('latin1') === '%PDF-') { meta.kind = 'pdf'; text = execFileSync('pdftotext', ['-enc', 'UTF-8', '-layout', body, '-'], { encoding: 'utf8', maxBuffer: 64e6 }).split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n'); }
    else {
      const cs = (/charset=["']?([\w-]+)/i.exec(meta.type)?.[1] ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(buf.subarray(0, 4096).toString('latin1'))?.[1] ?? 'utf-8').toLowerCase();
      let dec; try { dec = new TextDecoder(cs); } catch { dec = new TextDecoder('utf-8'); }
      html = dec.decode(buf); const isHtml = /html|xml/.test(meta.type) || /<html|<body|<div/i.test(html.slice(0, 4000));
      meta.kind = isHtml ? 'html' : 'text'; meta.title = isHtml ? titleOf(html) : ''; text = isHtml ? htmlToText(html) : html;
    }
    meta.chars = text.length; meta.ok = meta.status >= 200 && meta.status < 300 && text.length > 0;
    if (!meta.ok) meta.error = meta.status >= 200 && meta.status < 300 ? 'üres szöveg (a lap valószínűleg csak programkóddal épül fel)' : 'HTTP ' + meta.status;
    fs.copyFileSync(body, fb); fs.writeFileSync(ft, text); if (html) fs.writeFileSync(path.join(CACHE, k + '.html'), html);
  } catch (e) { meta.error = String(e.stderr || e.message || e).split('\n').filter(Boolean).slice(-2).join(' | ').slice(0, 400); }
  finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  fs.writeFileSync(fm, JSON.stringify(meta, null, 1)); return meta;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2), opt = (n, d) => { const i = a.indexOf('--' + n); return i < 0 ? d : a[i + 1]; }, url = a.find((x) => /^https?:\/\//.test(x));
  if (!url) { console.error('használat: node tools/research/fetch.mjs <url> [--grep <minta>] [--ctx N] [--max N] [--links] [--refresh]'); process.exit(64); }
  const m = fetchUrl(url, { refresh: a.includes('--refresh') });
  console.log(`URL: ${m.url}\nVÉGSŐ URL: ${m.finalUrl}\nÁLLAPOT: ${m.status}${m.ok ? '' : '  HIBA: ' + m.error}\nTÍPUS: ${m.kind ?? ''} (${m.type})\nLETÖLTVE: ${m.fetchedAt}\nSHA-256: ${m.sha256 ?? ''}\nCÍM: ${m.title ?? ''}\nKARAKTER: ${m.chars ?? 0}\n---`);
  if (!m.ok) process.exit(2);
  const text = textOf(url), max = +opt('max', 30000), g = opt('grep', null);
  if (a.includes('--links')) { const f = path.join(CACHE, keyOf(url) + '.html'), seen = new Set(); if (fs.existsSync(f)) for (const [u, t] of linksOf(fs.readFileSync(f, 'utf8'), m.finalUrl)) { if (seen.has(u) || seen.size >= 400) continue; seen.add(u); console.log(`${u}  ${t.slice(0, 90)}`); } }
  else if (g) { const re = new RegExp(g, 'i'), L = text.split('\n'), c = +opt('ctx', 2), keep = new Set(); L.forEach((l, i) => { if (re.test(l)) for (let j = Math.max(0, i - c); j <= Math.min(L.length - 1, i + c); j++) keep.add(j); }); let last = -2, out = ''; for (const i of [...keep].sort((x, y) => x - y)) { if (i !== last + 1) out += '…\n'; out += L[i] + '\n'; last = i; } console.log(out.length > max ? out.slice(0, max) + `\n… csonkítva (${out.length} karakterből ${max})` : out || '(nincs illeszkedő sor)'); }
  else console.log(text.length > max ? text.slice(0, max) + `\n… csonkítva (${text.length} karakterből ${max}); szűkíts a --grep kapcsolóval, vagy növeld a --max értékét` : text);
}
