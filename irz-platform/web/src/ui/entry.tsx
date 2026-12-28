import { useState } from 'react';
import { del, query } from '../api';
import { dayOf, moment, useLocale, useT } from '../i18n';
import { A, go } from '../route';
import { refreshWorld, writeEntry } from '../store';
import type { Entry, EntryIn, World } from '../types';
import { placeText } from './Bars';
import { EntryForm } from './forms';
import { Icon } from './Icon';
import { Sure } from './kit';

/** Back to the desk with what an entry was about. On its own day the entry itself goes on; later a new one begins with the same work. */
export function GoOn({ entry: e }: { entry: EntryIn }) {
  const t = useT(), same = dayOf(e.at ?? 0) === dayOf(Date.now());
  const path = (e.workId ? `/munka/${e.workId}` : '/munka') + query({ go: same ? e.clientKey : null, step: e.stepId, kind: e.kind, p: e.perspective, from: e.startBar, to: e.endBar });
  return <button className="linkish small" style={{ justifySelf: 'start' }} onClick={() => go(path)}>{same ? t.journal.goOn : t.journal.goOnToday}</button>;
}

/** One thing that happened. The learner can rewrite it; a teacher can answer it. */
export function EntryRow({ entry: e, world, own, workBase, onChange, onAnswer, hideWork, timeOnly }: { timeOnly?: boolean; entry: Entry; world: World | null; own: boolean; workBase: string; onChange?: () => void; onAnswer?: () => void; hideWork?: boolean }) {
  const t = useT(), l = useLocale(), [edit, setEdit] = useState(false), [gone, setGone] = useState(false);
  const head = [e.stepTitle || (e.kind ? t.kind[e.kind] : ''), placeText(t, e.startBar, e.endBar), e.minutes > 0 && t.n.min(e.minutes), e.feel && t.bench.feels[e.feel - 1]].filter(Boolean).join(' · ');
  return (
    <article className={'row top ' + (e.perspective ?? '')} style={{ gap: 14, padding: '14px 0' }}>
      <span style={{ width: 34, height: 34, borderRadius: '50%', display: 'grid', placeItems: 'center', flex: 'none', color: 'var(--ci, var(--ink-2))', background: 'color-mix(in srgb, var(--c, var(--line-2)) 20%, var(--paper))' }}><Icon name={e.perspective ?? 'journal'} size={18} /></span>
      <div className="grow stack s" style={{ gap: 4 }}>
        <div className="small soft">{timeOnly ? new Intl.DateTimeFormat(l, { hour: '2-digit', minute: '2-digit' }).format(e.at) : moment(l, t, e.at)}{e.draft && <strong> · {t.journal.draft}</strong>}{e.private && <> · <span title={t.journal.privateHint}>{t.journal.private}</span></>}</div>
        {!hideWork && (e.workTitle || e.workId) && (e.workId ? <A className="work-name" style={{ textDecoration: 'none' }} href={`${workBase}/${e.workId}`}>{e.workTitle}</A> : <span className="work-name">{e.workTitle}</span>)}
        {head && <div className="small strong num">{head}</div>}
        {e.total ? <div className="small">{t.journal.result}: <strong className="num">{t.bench.earResult(e.correct ?? 0, e.total)}</strong></div> : null}
        {e.note && <p className="prose">{e.note}</p>}
        {e.discovery && <p className="prose"><span className="soft">{t.bench.discovery} </span>{e.discovery}</p>}
        {own && world && <GoOn entry={e} />}
        {onAnswer && <button className="linkish small" style={{ justifySelf: 'start' }} onClick={onAnswer}>{t.talk.reply}</button>}
      </div>
      {own && world && <><button className="ib" aria-label={t.g.edit} onClick={() => setEdit(true)}><Icon name="edit" size={19} /></button><button className="ib" aria-label={t.g.remove} onClick={() => setGone(true)}><Icon name="trash" size={19} /></button></>}
      {edit && world && <EntryForm world={world} entry={e} onClose={() => setEdit(false)} onSave={async x => { await writeEntry(x); onChange?.(); }} />}
      {gone && <Sure title={t.g.remove} text={t.journal.deleteAsk} act={t.g.remove} onClose={() => setGone(false)} onYes={async () => { await del(`/journal/${e.id}`); await refreshWorld('me'); onChange?.(); }} />}
    </article>
  );
}
