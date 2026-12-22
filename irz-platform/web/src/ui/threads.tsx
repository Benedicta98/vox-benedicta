import { useState } from 'react';
import { del, post } from '../api';
import { useT } from '../i18n';
import { benchPath, stepName, threadColour } from '../pages/Today';
import { A } from '../route';
import { session, useSignal } from '../store';
import type { Perspective, Step, Thread, Work, World } from '../types';
import { placeText } from './Bars';
import { ThreadForm, type Who } from './forms';
import { Icon } from './Icon';
import { say, Sure, useAct } from './kit';

/** One idea and its steps through the views; the line runs from colour to colour. */
export function ThreadCard({ thread: th, world, work, who, teacher, refresh, only }: { thread: Thread; world: World; work: Work; who: Who; teacher: boolean; refresh: () => Promise<unknown>; only?: Perspective }) {
  const t = useT(), me = useSignal(session)!.user!, [busy, run] = useAct(), [edit, setEdit] = useState(false), [gone, setGone] = useState(false);
  const steps = world.steps.filter(s => s.threadId === th.id && (!only || s.perspective === only)).sort((a, b) => a.position - b.position);
  const all = world.steps.filter(s => s.threadId === th.id), done = all.filter(s => s.status === 'DONE').length, mine = teacher || th.createdBy === me.id;
  const set = (s: Step, status: string) => run(async () => { await post(`/steps/${s.id}/status`, { status }); await refresh(); if (status === 'ASIDE' || status === 'DONE') say(status === 'DONE' ? t.g.done : t.thread.aside, { label: t.g.undo, run: () => void set(s, s.status) }); });
  if (only && !steps.length) return null;
  return (
    <article className="sheet stack">
      <header className="row top">
        <div className="grow stack s" style={{ gap: 4 }}>
          <h3 className="head" style={{ fontSize: '1.08rem' }}>{th.title}</h3>
          <p className="small soft">{[placeText(t, th.startBar, th.endBar), !teacher && t.thread.from[th.origin], all.length > 0 && t.n.steps(done, all.length)].filter(Boolean).join(' · ')}{!th.visible && <strong style={{ color: 'var(--ink)' }}> · {t.thread.draftTag}</strong>}</p>
          {th.idea && <p className="prose">{th.idea}</p>}
        </div>
        {mine && <button className="ib" aria-label={`${t.g.edit}: ${th.title}`} onClick={() => setEdit(true)}><Icon name="edit" size={19} /></button>}
        {mine && <button className="ib" aria-label={`${t.g.remove}: ${th.title}`} onClick={() => setGone(true)}><Icon name="trash" size={19} /></button>}
      </header>
      <ol className="thread">{steps.map((s, i) => {
        const level = world.levels.find(l => l.id === s.levelId), m = world.materials.find(x => x.id === s.materialId), finished = s.status === 'DONE';
        return (
          <li key={s.id} className={s.perspective} style={threadColour(steps[i + 1])}>
            <button className={'knot' + (finished ? ' done' : s.status === 'ASIDE' ? ' aside' : '')} disabled={busy} aria-pressed={finished} aria-label={`${finished ? t.thread.reopen : t.g.done}: ${stepName(t, s)}`} onClick={() => set(s, finished ? 'OPEN' : 'DONE')}><Icon name={finished ? 'check' : s.perspective} size={18} /></button>
            <div style={{ opacity: s.status === 'ASIDE' ? .65 : 1 }}>
              <A className="step-title" href={benchPath(work.id, { stepId: s.id }) + (who === 'me' ? '' : `&who=${who}`)}>{stepName(t, s)}</A>
              <span className="small soft num" style={{ display: 'block' }}>{[t.p[s.perspective], placeText(t, s.startBar, s.endBar), level?.name, m?.title, t.n.min(s.minutes)].filter(Boolean).join(' · ')}</span>
              {s.body && !finished && <p className="small prose" style={{ marginTop: 4 }}>{s.body}</p>}
              {!finished && !teacher && <button className="linkish small soft" style={{ marginTop: 5, fontWeight: 500 }} disabled={busy} onClick={() => set(s, s.status === 'ASIDE' ? 'OPEN' : 'ASIDE')}>{s.status === 'ASIDE' ? t.thread.reopen : t.thread.aside}</button>}
            </div>
          </li>);
      })}</ol>
      {!only && !(teacher && who === 'me') && <button className="linkish small soft" style={{ justifySelf: 'start', fontWeight: 500 }} disabled={busy} onClick={() => run(async () => { await post(`/threads/${th.id}/status`, { status: th.status === 'OPEN' ? 'RESTING' : 'OPEN' }); await refresh(); })}>{th.status === 'OPEN' ? t.thread.pause : t.thread.resume}</button>}
      {edit && <ThreadForm who={who} world={world} work={work} thread={th} onClose={() => setEdit(false)} done={refresh} />}
      {gone && <Sure title={th.title} text={t.thread.deleteAsk} act={t.g.remove} onClose={() => setGone(false)} onYes={async () => { await del(`/threads/${th.id}`); await refresh(); }} />}
    </article>
  );
}
