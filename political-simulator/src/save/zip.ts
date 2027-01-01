/**
 * A mentés tömörítése háttérszálon. A CompressionStream a böngészőben a hívó szálon dolgozik: egy tízéves világnál a mentés idejének kétharmada ez volt, és megállította a szimulációt.
 * A háttérszál a lap saját kódjából, Blob-címről indul (külön fájl nincs); ahol ez nem megengedett vagy hibázik, ott a tömörítés a fő szálon fut, mint addig.
 */
const SRC = "onmessage=async(e)=>{const[i,b]=e.data;try{postMessage([i,await new Response(b.stream().pipeThrough(new CompressionStream('gzip'))).blob()])}catch{postMessage([i,null])}}";
const here = (b: Blob): Promise<Blob> => new Response(b.stream().pipeThrough(new CompressionStream('gzip'))).blob();
let worker: Worker | null = null, broken = false, seq = 0;
const waiting = new Map<number, (b: Blob | null) => void>();
const fail = (): void => { broken = true; worker?.terminate(); worker = null; for (const f of waiting.values()) f(null); waiting.clear(); };
function start(): Worker | null {
  if (worker || broken || typeof Worker === 'undefined' || typeof URL.createObjectURL !== 'function') return worker;
  try { worker = new Worker(URL.createObjectURL(new Blob([SRC], { type: 'text/javascript' }))); worker.onmessage = (e: MessageEvent<[number, Blob | null]>) => { const [i, b] = e.data; waiting.get(i)?.(b); waiting.delete(i); }; worker.onerror = fail; } catch { fail(); }
  return worker;
}
export async function gzip(b: Blob): Promise<Blob> {
  const w = start(); if (!w) return here(b);
  const r = await new Promise<Blob | null>((ok) => { const i = ++seq; waiting.set(i, ok); w.postMessage([i, b]); setTimeout(() => { if (waiting.has(i)) fail(); }, 15000); });
  return r ?? here(b);
}
