import { useMemo, useState } from 'react';
import { get, newKey, query } from '../api';
import { date, dayOf, useLocale, useT, when } from '../i18n';
import { remembered, useSignal, useWorld, waiting, writeEntry } from '../store';
import type { Entry, World } from '../types';
import { EntryRow, GoOn } from '../ui/entry';
import { EntryForm, type Who } from '../ui/forms';
import { Icon } from '../ui/Icon';
import { Busy, Empty, say, Trouble, useAct, useLoad } from '../ui/kit';
import { Weeks } from '../ui/Weeks';

export function Journal() {
  const t = useT(), { world, error, refresh } = useWorld(), [add, setAdd] = useState<string | null>(null), [round, again] = useState(0), wait = useSignal(waiting);
  if (!world) return error ? <main><Trouble error={error} again={refresh} /></main> : <Busy />;
  return (
    <main>
      <div className="pagehead"><h1 className="title">{t.journal.title}</h1><button className="btn main" onClick={() => setAdd(newKey())}><Icon name="plus" size={19} />{t.journal.add}</button></div>
      {wait.length > 0 && <section className="card stack s" role="status" style={{ marginBottom: 22 }}><h2 className="small strong">{t.n.waiting(wait.length)}</h2>{wait.map(e => <p key={e.clientKey} className="small">{[world.works.find(w => w.id === e.workId)?.title, e.kind && t.kind[e.kind], e.minutes ? t.n.min(e.minutes) : null, e.note || e.discovery].filter(Boolean).join(' · ')} <GoOn entry={e} /></p>)}</section>}
      <JournalList who="me" world={world} own round={round} />
      {add && <EntryForm world={world} entry={{ clientKey: add }} onClose={() => setAdd(null)} onSave={async e => { const r = await writeEntry(e); say(r === 'sent' ? t.bench.saved : t.bench.kept); again(n => n + 1); }} />}
    </main>
  );
}

/** The journal by days, newest first, with the last weeks beside it. */
export function JournalList({ who, world, own, round = 0, onAnswer }: { who: Who; world: World; own: boolean; round?: number; onAnswer?: (e: Entry) => void }) {
  const t = useT(), l = useLocale(), [more, setMore] = useState<Entry[]>([]), [end, setEnd] = useState(false), [work, setWork] = useState(0), [busy, run] = useAct();
  const path = (before?: number) => `/world/${who}/journal` + query({ work: work || null, before });
  const { data, error, again } = useLoad(s => remembered('journal:' + who + ':' + work, get<Entry[]>(path(), s)), path() + ':' + round + ':' + world.days.reduce((a, d) => a + d.entries * 7 + d.minutes, 0));
  const list = useMemo(() => [...new Map([...(data ?? []), ...more].map(e => [e.id, e])).values()].sort((a, b) => b.at - a.at), [data, more]);
  const days = useMemo(() => { const m = new Map<number, Entry[]>(); list.forEach(e => { const d = dayOf(e.at); m.set(d, [...(m.get(d) ?? []), e]); }); return [...m]; }, [list]);
  if (!data) return error ? <Trouble error={error} again={again} /> : <Busy />;
  const reload = () => { setMore([]); again(); };
  return (
    <div className="cols">
      <div className="stack l">
        {world.works.length > 1 && <select aria-label={t.g.work} value={work} onChange={e => { setMore([]); setEnd(false); setWork(Number(e.target.value)); }} style={{ maxWidth: 380 }}><option value={0}>{t.g.all}</option>{world.works.map(w => <option key={w.id} value={w.id}>{[w.composer, w.title].filter(Boolean).join(': ')}</option>)}</select>}
        {list.length === 0 ? own ? <Empty title={t.journal.empty}><p>{t.journal.emptyText}</p></Empty> : <Empty title={t.journal.studentEmpty} /> : days.map(([d, l2]) => (
          <section key={d}><h2 className="head">{((s: string) => s[0].toUpperCase() + s.slice(1))(when(l, t, d) === date(l, d) ? date(l, d, true) : when(l, t, d))}</h2><ul className="list" style={{ marginTop: 8 }}>{l2.map(e => <li key={e.id}><EntryRow timeOnly entry={e} world={world} own={own} workBase={own ? '/mu' : `/tanitvany/${who}/mu`} onChange={reload} onAnswer={onAnswer && (() => onAnswer(e))} /></li>)}</ul></section>
        ))}
        {list.length >= 40 && !end && <button className="btn" disabled={busy} style={{ justifySelf: 'center' }} onClick={() => run(async () => { const o = await get<Entry[]>(path(Math.min(...list.map(e => e.at)))); if (!o.length) setEnd(true); setMore(m => [...m, ...o]); })}>{t.journal.older}</button>}
      </div>
      {world.days.length > 0 && <aside><Weeks days={world.days} /></aside>}
    </div>
  );
}
