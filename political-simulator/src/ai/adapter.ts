/** Szolgáltatófüggetlen, elhagyható nyelvi csatoló. A játék nélküle is teljes: a modell csak meglévő szöveget
 *  fogalmaz át vagy egy mondatot fordít le parancsra. Adatot, döntést, választási eredményt soha nem ad.
 *  Új szolgáltató: egy újabb bejegyzés a PROVIDERS táblában. */
export interface AiConfig { kind: 'none' | 'openai' | 'anthropic'; url: string; model: string; key: string; keep: boolean }
interface Provider { name: string; url: string; model: string; request(c: AiConfig, system: string, user: string): RequestInit; read(j: unknown): string }
type J = Record<string, unknown>;
export const PROVIDERS: Record<Exclude<AiConfig['kind'], 'none'>, Provider> = {
  // Messages API: a kérés böngészőből, a játékos saját kulcsával megy
  anthropic: { name: 'Anthropic Messages API', url: 'https://api.anthropic.com/v1/messages', model: 'claude-opus-5-6', request: (c, system, user) => ({ method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': c.key, 'anthropic-version': '2026-10-21', 'anthropic-dangerous-direct-browser-access': 'true' }, body: JSON.stringify({ model: c.model, max_tokens: 4000, output_config: { effort: 'low' }, system, messages: [{ role: 'user', content: user }] }) }), read: (j) => { const x = j as J; if (x.stop_reason !== 'end_turn') return ''; return ((x.content as J[]) ?? []).filter((b) => b.type === 'text').map((b) => String(b.text)).join('').trim(); } },
  // chat/completions formátum: helyi futtatók és számos szolgáltató is ezt beszéli
  openai: { name: 'chat/completions formátumú szolgáltató (helyi modell is)', url: 'http://localhost:11434/v1/chat/completions', model: '', request: (c, system, user) => ({ method: 'POST', headers: { 'content-type': 'application/json', ...(c.key ? { authorization: `Bearer ${c.key}` } : {}) }, body: JSON.stringify({ model: c.model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }) }), read: (j) => String((((j as J).choices as J[])?.[0]?.message as J)?.content ?? '').trim() },
};
export const ready = (c: AiConfig): boolean => c.kind !== 'none' && !!c.url && !!c.model;
export type Fetcher = (url: string, o: RequestInit) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;
export async function ask(c: AiConfig, system: string, user: string, f: Fetcher = fetch, ms = 20000): Promise<string> {
  if (c.kind === 'none') throw new Error('Nincs beállítva nyelvi modell.'); const p = PROVIDERS[c.kind], ab = new AbortController(), t = setTimeout(() => ab.abort(), ms);
  try { const r = await f(c.url, { ...p.request(c, system, user), signal: ab.signal }); if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'A kulcsot a szolgáltató elutasította.' : r.status === 429 ? 'A szolgáltató túlterhelt, vagy elfogyott a keret.' : `A szolgáltató hibát jelzett (${r.status}).`); return p.read(await r.json()); }
  catch (e) { if ((e as Error).name === 'AbortError') throw new Error('A szolgáltató nem válaszolt időben.'); if (e instanceof TypeError) throw new Error('A szolgáltató innen nem érhető el.'); throw e; }
  finally { clearTimeout(t); }
}
const nums = (s: string): string[] => (s.replace(/(\d)[\s\u00a0.](?=\d{3}(\D|$))/g, '$1').match(/\d+(?:[.,]\d+)?/g) ?? []).map((x) => x.replace(',', '.'));
/** Az átfogalmazás csak akkor fogadható el, ha nem hoz be új számot, és nem hagyja el a meglévőket. */
export function faithful(src: string, out: string): boolean { if (!out || out.length > src.length * 2.2 + 120) return false; const a = new Set(nums(src)), b = nums(out); return b.every((x) => a.has(x)) && [...a].every((x) => b.includes(x)); }
export async function rephrase(c: AiConfig, text: string, who: string, f?: Fetcher): Promise<string> {
  if (!ready(c)) return text;
  try { const o = await ask(c, `Egy politikai szimulációs játék kitalált szereplőjének mondatait fogalmazod át magyarul, élőbeszédben. ${who} Csak a megadott tartalmat mondd el: új adatot, számot, nevet, ígéretet vagy eseményt ne tegyél hozzá. Legfeljebb három mondat. Csak a kész szöveget add vissza.`, text, f); return faithful(text, o) ? o : text; } catch { return text; }
}
/** Mondat → a játék saját parancsnyelve. A visszaadott mondatot ugyanaz a szabályalapú értelmező hajtja végre. */
export async function translateCommand(c: AiConfig, text: string, examples: string[], f?: Fetcher): Promise<string> {
  if (!ready(c)) return ''; try { const o = await ask(c, `Egy játék parancsértelmezőjének segítesz. A játékos mondatát írd át pontosan egyetlen, a példákhoz hasonló rövid magyar utasítássá. Ha egyik sem illik rá, add vissza ezt: NEM. Példák:\n${examples.join('\n')}`, text, f); return /^nem\.?$/i.test(o) || o.length > 160 ? '' : o; } catch { return ''; }
}
