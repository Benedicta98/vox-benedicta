import { useState } from 'react';
import { del, get, patch } from '../api';
import { moment, useLocale, useT } from '../i18n';
import { A, SITE } from '../route';
import { Sure, useAct, useLoad } from '../ui/kit';

type Words = Record<'hu' | 'en', string>;
/** Someone who asked for lessons on the website. Kept by the site, shown only to the teacher. */
export interface Application { id: string; reference: string; at: number; lang: string; name: string; email: string; experience: Words; organ: Words; message: string; status: 'new' | 'invited' | 'closed' }

const load = (s: AbortSignal) => SITE ? get<Application[]>('/site/applications', s) : Promise.resolve([]);
export const useApplications = () => useLoad(load, 'applications');

/** On the overview: only when somebody new is waiting. */
export function Newcomers() {
  const t = useT(), n = useApplications().data?.filter(a => a.status === 'new').length ?? 0;
  return n > 0 ? <A href="/tanitvanyok" className="sheet row"><strong className="grow">{t.desk.applied}</strong><span className="count" aria-label={`${n} ${t.desk.applyNew}`}>{n}</span></A> : null;
}

export function Applications({ list, again, invite }: { list: Application[]; again: () => void; invite: (a: Application) => void }) {
  const t = useT(), open = list.filter(a => a.status === 'new'), rest = list.filter(a => a.status !== 'new');
  if (!list.length) return null;
  const row = (a: Application) => <One key={a.id} a={a} again={again} invite={invite} />;
  return (
    <section className="stack s"><h2 className="head">{t.desk.applied}</h2>
      {open.length > 0 && <ul className="list">{open.map(row)}</ul>}
      {rest.length > 0 && <details><summary className="small" style={{ cursor: 'pointer', minHeight: 44, display: 'list-item' }}>{t.desk.applyMore} ({rest.length})</summary><ul className="list">{rest.map(row)}</ul></details>}
    </section>
  );
}

function One({ a, again, invite }: { a: Application; again: () => void; invite: (a: Application) => void }) {
  const t = useT(), l = useLocale(), [busy, run] = useAct(), [sure, setSure] = useState(false);
  const mark = (status: Application['status']) => run(async () => { await patch(`/site/applications/${a.id}`, { status }); again(); });
  return (
    <li className="stack s" style={{ padding: '14px 0' }}>
      <div className="row wrap base"><strong className="grow">{a.name}{a.status !== 'new' && <span className="soft"> ({a.status === 'invited' ? t.desk.applyInvited : t.desk.applyClosed})</span>}</strong><span className="small soft">{moment(l, t, a.at)}</span></div>
      <p className="small soft"><a className="linkish" href={`mailto:${a.email}`}>{a.email}</a>{` · ${a.reference}`}</p>
      <p className="small">{a.experience[l]} · {a.organ[l]}</p>
      <p className="prose" style={{ whiteSpace: 'pre-wrap' }}>{a.message}</p>
      <div className="row wrap">{a.status === 'new' && <button className="btn s main" disabled={busy} onClick={() => invite(a)}>{t.desk.applyInvite}</button>}<button className="btn s" disabled={busy} onClick={() => mark(a.status === 'new' ? 'closed' : 'new')}>{a.status === 'new' ? t.desk.applyDone : t.desk.applyReopen}</button><button className="btn s bad" disabled={busy} onClick={() => setSure(true)}>{t.desk.applyDelete}</button></div>
      {sure && <Sure title={`${t.desk.applyDelete}: ${a.name}`} text={t.desk.applyDeleteText} act={t.desk.applyDelete} onClose={() => setSure(false)} onYes={async () => { await del(`/site/applications/${a.id}`); again(); }} />}
    </li>
  );
}
