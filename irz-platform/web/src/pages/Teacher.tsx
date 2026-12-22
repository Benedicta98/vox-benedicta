import { useEffect, useRef, useState } from 'react';
import { del, fileUrl, get, patch, post, put, query } from '../api';
import { dayName } from '../App';
import { date, dayOf, moment, useLocale, useT, when } from '../i18n';
import { A, go, usePlace } from '../route';
import { pulse, refreshSession, useSignal, useWorld } from '../store';
import type { Desk, Invite, Message, News, StudentCard, Work, World } from '../types';
import { placeText } from '../ui/Bars';
import { EntryRow } from '../ui/entry';
import { WorkForm } from '../ui/forms';
import { HandForm } from '../ui/hand';
import { Icon } from '../ui/Icon';
import { Busy, copy, Dialog, Empty, Field, LightsText, Sure, Tabs, Trouble, useAct, useLoad, WorkName } from '../ui/kit';
import { Rosette } from '../ui/Rosette';
import { type Application, Applications, Newcomers, useApplications } from './Applications';
import { JournalList } from './Journal';
import { ProfileForm } from './Settings';
import { Conversation } from './Talk';
import { Goals } from './Today';
import { WorkList, WorksMap } from './Works';

export default function Teacher({ first, id }: { first: string; id: number }) {
  const t = useT();
  if (first === '') return <Overview />;
  if (first === 'tanitvanyok') return <Students />;
  if (first === 'tanitvany' && id) return <Student key={id} id={id} />;
  if (first === 'konyvtar') return <Library />;
  return <main className="narrow"><div className="empty"><p>{t.err.not_found}</p><A href="/" className="btn">{t.g.back}</A></div></main>;
}

const useDesk = () => { const p = useSignal(pulse); return useLoad(s => get<Desk>('/desk', s), 'desk' + p.latest + ':' + p.questions); };

function Overview() {
  const t = useT(), l = useLocale(), { data, error, again } = useDesk(), [invite, setInvite] = useState(false);
  if (!data) return error ? <main><Trouble error={error} again={again} /></main> : <Busy />;
  return (
    <main>
      <div className="pagehead"><div><p className="soft">{dayName(l)}</p><h1 className="title">{t.desk.title}</h1></div><button className="btn" onClick={() => setInvite(true)}><Icon name="plus" size={18} />{t.desk.invite}</button></div>
      <Newcomers />
      {data.students.length === 0 ? <Empty title={t.desk.noStudents} lights={[.8, .4, .5, .7]}><p>{t.desk.noStudentsText}</p><button className="btn main" onClick={() => setInvite(true)}>{t.desk.invite}</button></Empty> : (
        <div className="cols">
          <div className="stack l">
            <section className="stack"><h2 className="head">{t.desk.waiting}</h2>{data.questions.length === 0 ? <p className="soft">{t.desk.noWaiting}</p> : data.questions.map(q => <Question key={q.id} q={q} name={data.students.find(s => s.learner.id === q.learnerId)?.learner.name ?? ''} />)}</section>
            <NewsList news={data.news} />
          </div>
          <section className="stack s"><h2 className="head">{t.desk.students}</h2><ul className="list">{data.students.map(s => <li key={s.learner.id}><StudentRow s={s} /></li>)}</ul></section>
        </div>)}
      {invite && <InviteForm onClose={() => setInvite(false)} done={again} />}
    </main>
  );
}

function Question({ q, name }: { q: Message; name: string }) {
  const t = useT(), l = useLocale();
  return (
    <article className="sheet stack s"><div className="row wrap base"><strong className="grow">{name}</strong><span className="small soft">{moment(l, t, q.createdAt)}</span></div>
      {q.workTitle && <p className="small soft">{q.workTitle}{q.startBar !== null && `, ${placeText(t, q.startBar, q.endBar)}`}{q.stepTitle && ` (${q.stepTitle})`}</p>}
      {q.body && <p className="prose">{q.body}</p>}{q.hasAudio && <audio controls preload="none" src={fileUrl(`/messages/${q.id}/audio`)} style={{ width: '100%', height: 40 }} />}
      <A className="btn s" style={{ justifySelf: 'start' }} href={`/tanitvany/${q.learnerId}?ful=talk&valasz=${q.id}`}>{t.talk.reply}</A>
    </article>
  );
}

function StudentRow({ s }: { s: StudentCard }) {
  const t = useT(), l = useLocale(), waiting = Math.max(s.unread, s.questions);
  return (
    <A className="item" href={`/tanitvany/${s.learner.id}`}><Rosette lights={s.lights} size={54} label={LightsText(t, s.lights)} />
      <span className="grow"><span className="strong" style={{ display: 'block' }}>{s.learner.name}{s.status === 'PAUSED' && <span className="soft"> ({t.desk.paused})</span>}</span>
        <span className="small soft num" style={{ display: 'block' }}>{[s.learner.instrument, t.n.works(s.works)].filter(Boolean).join(' · ')}</span>
        <span className="small soft num">{t.desk.week}: {t.n.min(s.minutesWeek)} · {t.desk.last}: {s.lastEntryAt ? when(l, t, dayOf(s.lastEntryAt)) : t.g.never}</span></span>
      {waiting > 0 && <span className="count" aria-label={t.n.unread(waiting)}>{waiting}</span>}<Icon name="next" size={18} /></A>
  );
}

function NewsList({ news }: { news: News[] }) {
  const t = useT(), l = useLocale(), [all, setAll] = useState(false);
  return (
    <section className="stack s"><h2 className="head">{t.desk.news}</h2>{news.length === 0 ? <p className="soft">{t.desk.noNews}</p> : <ul className="list">{news.slice(0, all ? 100 : 8).map((n, i) => (
      <li key={i}>
        <div className="row small" style={{ paddingTop: 12 }}><A className="linkish" href={`/tanitvany/${n.learnerId}`}>{n.learnerName}</A>{n.isNew && <strong style={{ color: 'var(--improvise-ink)' }}>{t.desk.isNew}</strong>}</div>
        {n.entry && <EntryRow entry={n.entry} world={null} own={false} workBase={`/tanitvany/${n.learnerId}/mu`} onAnswer={() => go(`/tanitvany/${n.learnerId}` + query({ ful: 'talk', journal: n.entry!.id, work: n.entry!.workId, from: n.entry!.startBar, to: n.entry!.endBar }))} />}
        {n.material && <div className="stack s" style={{ padding: '10px 0 14px' }}><span><strong>{n.material.title}</strong> <span className="small soft">{t.role[n.material.role]}, {moment(l, t, n.at)}</span></span>{n.material.format === 'AUDIO' && <audio controls preload="none" src={fileUrl(`/materials/${n.material.id}/file`)} style={{ width: '100%', height: 40 }} />}<A className="linkish small" style={{ justifySelf: 'start' }} href={`/tanitvany/${n.learnerId}` + query({ ful: 'talk', material: n.material.id, work: n.material.workId })}>{t.talk.reply}</A></div>}
      </li>))}</ul>}
      {news.length > 8 && !all && <button className="linkish small" style={{ justifySelf: 'start' }} onClick={() => setAll(true)}>{t.g.more}</button>}
    </section>
  );
}

function Students() {
  const t = useT(), l = useLocale(), { data, error, again } = useDesk(), invites = useLoad(s => get<Invite[]>('/invites', s), 'invites'), applied = useApplications(), [invite, setInvite] = useState<boolean | Application>(false), [busy, run] = useAct();
  if (!data) return error ? <main><Trouble error={error} again={again} /></main> : <Busy />;
  return (
    <main className="narrow">
      <div className="pagehead"><h1 className="title">{t.desk.students}</h1><button className="btn main" onClick={() => setInvite(true)}><Icon name="plus" size={19} />{t.desk.invite}</button></div>
      <div className="stack l">
        <Applications list={applied.data ?? []} again={applied.again} invite={setInvite} />
        {data.students.length === 0 ? <Empty title={t.desk.noStudents}><p>{t.desk.noStudentsText}</p></Empty> : <ul className="list">{data.students.map(s => <li key={s.learner.id}><StudentRow s={s} /></li>)}</ul>}
        {!!invites.data?.length && <section className="stack s"><h2 className="head">{t.desk.invited}</h2><ul className="list">{invites.data.map(i => <li key={i.id} className="row" style={{ padding: '10px 0' }}><span className="grow"><strong style={{ display: 'block' }}>{i.name}</strong><span className="small soft">{[i.email, `${t.desk.expires} ${date(l, dayOf(i.expiresAt))}`].filter(Boolean).join(' · ')}</span></span><button className="btn s" disabled={busy} onClick={() => run(async () => { await del(`/invites/${i.id}`); invites.again(); })}>{t.desk.withdraw}</button></li>)}</ul></section>}
      </div>
      {invite && <InviteForm from={typeof invite === 'object' ? invite : undefined} onClose={() => setInvite(false)} done={() => { invites.again(); applied.again(); }} />}
    </main>
  );
}

/** [from]: somebody who applied on the website; their name and address are already known. */
function InviteForm({ from, onClose, done }: { from?: Application; onClose: () => void; done: () => void }) {
  const t = useT(), [name, setName] = useState(from?.name ?? ''), [email, setEmail] = useState(from?.email ?? ''), [link, setLink] = useState(''), [busy, run, error] = useAct();
  if (link) return <LinkDialog title={t.invite.ready} text={t.invite.readyText} link={link} onClose={onClose} />;
  return (
    <Dialog title={t.invite.title} onClose={onClose} onSubmit={() => void run(async () => { setLink((await post<{ link: string }>('/invites', { name, email })).link); if (from) await patch(`/site/applications/${from.id}`, { status: 'invited' }); done(); })} footer={<button className="btn main" disabled={busy}>{t.invite.make}</button>}>
      <Field label={t.invite.name}><input autoFocus required maxLength={80} value={name} onChange={e => setName(e.target.value)} /></Field>
      <Field label={`${t.invite.email} (${t.g.optional})`} hint={t.invite.emailHint}><input type="email" value={email} onChange={e => setEmail(e.target.value)} /></Field>
      {error && <p className="error" role="alert">{error}</p>}
    </Dialog>
  );
}
/** The link is shown once: the server keeps only its seal. */
function LinkDialog({ title, text, link, onClose }: { title: string; text: string; link: string; onClose: () => void }) {
  const t = useT();
  return <Dialog title={title} onClose={onClose} footer={<>{'share' in navigator && <button className="btn" onClick={() => void navigator.share({ url: link }).catch(() => {})}>{t.invite.share}</button>}<button className="btn main" onClick={() => void copy(link, t.g.copied)}><Icon name="copy" size={18} />{t.g.copy}</button></>}><p>{text}</p><input readOnly value={link} aria-label={title} onFocus={e => e.target.select()} /></Dialog>;
}

// ---------------------------------------------------------------- one student

type Tab = 'all' | 'works' | 'journal' | 'talk' | 'notes';
function Student({ id }: { id: number }) {
  const t = useT(), { world, error, refresh } = useWorld(id), q = usePlace().query, tab = (q.get('ful') ?? 'all') as Tab, base = `/tanitvany/${id}`, [adding, setAdding] = useState<'work' | 'library' | null>(null);
  useEffect(() => { void post(`/students/${id}/seen`).then(() => refreshSession(), () => {}); }, [id]);
  if (!world) return error ? <main><Trouble error={error} again={refresh} /></main> : <Busy />;
  const works = world.works.filter(w => !w.archived), l = world.learner;
  return (
    <main>
      <div className="pagehead"><div><h1 className="title">{l.name}</h1><p className="soft">{l.instrument}</p></div><div className="row wrap"><button className="btn" onClick={() => setAdding('library')}>{t.student.fromLibrary}</button><button className="btn" onClick={() => setAdding('work')}><Icon name="plus" size={18} />{t.student.addWork}</button></div></div>
      <Tabs<Tab> label={l.name} value={tab} tabs={[['all', t.student.overview], ['works', t.student.works], ['journal', t.student.journal], ['talk', t.student.talk], ['notes', t.student.notes]]} onChange={v => go(base + (v === 'all' ? '' : `?ful=${v}`), true)} />
      {tab === 'all' && <div className="cols"><div className="stack l">{l.aims && <p className="prose" style={{ font: '400 1.2rem/1.45 var(--serif)' }}>{l.aims}</p>}{works.length ? <WorksMap world={world} works={works} base={`${base}/mu`} /> : <Empty title={t.works.empty}><button className="btn main" onClick={() => setAdding('library')}>{t.student.fromLibrary}</button></Empty>}</div><div className="stack l"><Goals world={world} who={id} refresh={refresh} /><details><summary className="head strong" style={{ cursor: 'pointer', minHeight: 44, display: 'list-item' }}>{t.student.profile}</summary><div style={{ paddingTop: 10 }}><ProfileForm who={id} world={world} /></div></details><Access id={id} name={l.name} /></div></div>}
      {tab === 'works' && (world.works.length ? <WorkList works={world.works} world={world} base={`${base}/mu`} /> : <Empty title={t.works.empty} />)}
      {tab === 'journal' && <JournalList who={id} world={world} own={false} onAnswer={e => go(base + query({ ful: 'talk', journal: e.id, work: e.workId, from: e.startBar, to: e.endBar }))} />}
      {tab === 'talk' && <div style={{ maxWidth: 720 }}><Conversation who={id} world={world} other={null} /></div>}
      {tab === 'notes' && <Notes id={id} />}
      {adding === 'work' && <WorkForm who={id} onClose={() => setAdding(null)} done={async w => { await refresh(); go(`${base}/mu/${w}`); }} />}
      {adding === 'library' && <FromLibrary student={id} onClose={() => setAdding(null)} />}
    </main>
  );
}

/** Kept while typing; there is no button to forget. */
function Notes({ id }: { id: number }) {
  const t = useT(), { data, error, again } = useLoad(s => get<{ text: string }>(`/students/${id}/note`, s), 'note' + id), [text, setText] = useState<string | null>(null), [state, setState] = useState(''), timer = useRef(0), latest = useRef<string | null>(null);
  const save = useRef(() => {}); save.current = () => { const v = latest.current; if (v === null) return; latest.current = null; put(`/students/${id}/note`, { text: v }).then(() => setState(t.g.saved), () => { latest.current ??= v; setState(t.err.offline); timer.current = window.setTimeout(() => save.current(), 5000); }); };
  useEffect(() => () => { clearTimeout(timer.current); save.current(); }, []);
  if (!data) return error ? <Trouble error={error} again={again} /> : <Busy />;
  return <div className="stack s" style={{ maxWidth: 760 }}><p className="small soft">{t.student.notesHint}</p><textarea rows={14} aria-label={t.student.notes} maxLength={50_000} value={text ?? data.text} onChange={e => { setText(e.target.value); latest.current = e.target.value; setState(''); clearTimeout(timer.current); timer.current = window.setTimeout(() => save.current(), 900); }} /><p className="small soft" role="status">{state}</p></div>;
}

function Access({ id, name }: { id: number; name: string }) {
  const t = useT(), { data, again } = useDesk(), card = data?.students.find(s => s.learner.id === id), [ask, setAsk] = useState<'pause' | 'end' | null>(null), [link, setLink] = useState(''), [busy, run] = useAct(), l = useLocale();
  if (!card) return null;
  return (
    <section className="stack s"><h2 className="head">{t.student.access}</h2><p className="small soft">{t.student.since} {date(l, dayOf(card.since))}</p>
      <div className="row wrap">{card.status === 'PAUSED' ? <button className="btn s" disabled={busy} onClick={() => run(async () => { await post(`/students/${id}/pause`, { paused: false }); again(); })}>{t.student.resume}</button> : <button className="btn s" onClick={() => setAsk('pause')}>{t.student.pause}</button>}
        <button className="btn s" disabled={busy} onClick={() => run(async () => setLink((await post<{ link: string }>(`/students/${id}/reset`)).link))}>{t.student.reset}</button><button className="btn s bad" onClick={() => setAsk('end')}>{t.student.end}</button></div>
      {ask === 'pause' && <Sure title={`${t.student.pause}: ${name}`} text={t.student.pauseText} act={t.student.pause} onClose={() => setAsk(null)} onYes={async () => { await post(`/students/${id}/pause`, { paused: true }); again(); }} />}
      {ask === 'end' && <Sure title={`${t.student.end}: ${name}`} text={t.student.endText} act={t.student.end} onClose={() => setAsk(null)} onYes={async () => { await post(`/students/${id}/end`); go('/tanitvanyok', true); }} />}
      {link && <LinkDialog title={t.student.reset} text={t.student.resetText} link={link} onClose={() => setLink('')} />}
    </section>
  );
}

// ---------------------------------------------------------------- the library

function Library() {
  const t = useT(), { world, error, refresh } = useWorld(), [adding, setAdding] = useState(false);
  if (!world) return error ? <main><Trouble error={error} again={refresh} /></main> : <Busy />;
  return (
    <main>
      <div className="pagehead"><div><h1 className="title">{t.library.title}</h1><p className="soft prose" style={{ marginTop: 6 }}>{t.library.text}</p></div><button className="btn main" onClick={() => setAdding(true)}><Icon name="plus" size={19} />{t.works.add}</button></div>
      {world.works.length === 0 ? <Empty title={t.library.empty}><p>{t.library.emptyText}</p></Empty> : <ul className="list">{world.works.map(w => <li key={w.id}><A className="item" href={`/mu/${w.id}`}><span className="grow"><WorkName work={w} /><span className="small soft num">{holds(t, world, w)}</span></span><Icon name="next" size={18} /></A></li>)}</ul>}
      {adding && <WorkForm who="me" onClose={() => setAdding(false)} done={async id => { await refresh(); go(`/mu/${id}`); }} />}
    </main>
  );
}
const holds = (t: ReturnType<typeof useT>, world: World, w: Work) => ([['levels', world.levels], ['threads', world.threads], ['materials', world.materials]] as const).map(([k, l]) => { const n = l.filter(x => x.workId === w.id).length; return n > 0 && `${t.hand[k]}: ${n}`; }).filter(Boolean).join(' · ');

function FromLibrary({ student, onClose }: { student: number; onClose: () => void }) {
  const t = useT(), { world, error, refresh } = useWorld(), [work, setWork] = useState(0), chosen = world?.works.find(w => w.id === work);
  if (chosen && world) return <HandForm work={chosen} world={world} student={student} onClose={onClose} />;
  return <Dialog title={t.student.fromLibrary} onClose={onClose}>{!world ? error ? <Trouble error={error} again={refresh} /> : <Busy /> : world.works.length === 0 ? <p>{t.hand.emptyLibrary}</p> : <ul className="list">{world.works.map(w => <li key={w.id}><button className="item" onClick={() => setWork(w.id)}><span className="grow"><WorkName work={w} /><span className="small soft num">{holds(t, world, w)}</span></span></button></li>)}</ul>}</Dialog>;
}
