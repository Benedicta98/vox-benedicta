import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { del, fileUrl, get, newKey, post, query, upload } from '../api';
import { moment, useLocale, useT } from '../i18n';
import { clock, useRecorder } from '../recorder';
import { A, go, usePlace } from '../route';
import { pulse, refreshSession, remembered, session, useSignal, useWorld } from '../store';
import type { Message, World } from '../types';
import { placeText } from '../ui/Bars';
import type { Who } from '../ui/forms';
import { Icon } from '../ui/Icon';
import { Busy, Check, Empty, Pills, Sure, Trouble, useAct, useLoad } from '../ui/kit';

export function StudentTalk() {
  const t = useT(), { world, error, refresh } = useWorld(), [to, setTo] = useState(0);
  if (!world) return error ? <main><Trouble error={error} again={refresh} /></main> : <Busy />;
  const teacher = world.teachers.find(x => x.id === to) ?? world.teachers[0];
  return (
    <main className="narrow">
      <div className="pagehead"><h1 className="title">{teacher?.name ?? t.talk.title}</h1></div>
      {world.teachers.length > 1 && <div style={{ marginBottom: 18 }}><Pills label={t.talk.title} hidden value={teacher.id} options={world.teachers.map(x => [x.id, x.name])} onChange={setTo} /></div>}
      {!teacher && <p className="soft" style={{ marginBottom: 18 }}>{t.talk.noTeacher}</p>}
      <Conversation key={teacher?.id ?? 0} who="me" world={world} other={teacher?.id ?? null} />
    </main>
  );
}

/** Words, voices and questions, each tied to the place it is about. */
export function Conversation({ who, world, other }: { who: Who; world: World; other: number | null }) {
  const t = useT(), me = useSignal(session)!.user!, p = useSignal(pulse), q = usePlace().query, teacher = me.role === 'TEACHER';
  const filter = who === 'me' && other ? other : null, path = useCallback((before?: number) => `/world/${who}/messages` + query({ teacher: filter, before }), [who, filter]);
  const { data, error, again } = useLoad(s => remembered('talk:' + path(), get<Message[]>(path(), s)), path() + p.latest), [older, setOlder] = useState<Message[]>([]), [end, setEnd] = useState(false), [reply, setReply] = useState<Message | null>(null), [busy, run] = useAct();
  const list = useMemo(() => [...new Map([...older, ...(data ?? [])].map(m => [m.id, m])).values()].sort((a, b) => a.id - b.id), [older, data]);
  const newest = list.filter(m => m.authorId !== me.id).at(-1), bottom = useRef<HTMLDivElement>(null), first = useRef(true);
  useEffect(() => { if (newest && !newest.readAt) void post(`/world/${who}/read`, { id: newest.id }).then(() => refreshSession(), () => {}); }, [newest?.id]); // eslint-disable-line
  useEffect(() => { if (data && first.current) { first.current = false; if (list.length > 3) bottom.current?.scrollIntoView({ block: 'end' }); } }, [data]); // eslint-disable-line
  if (!data && !list.length) return error ? <Trouble error={error} again={again} /> : <Busy />;
  const answer = q.get('valasz'), asked = answer ? list.find(m => m.id === Number(answer)) ?? null : null;
  return (
    <div>
      {list.length >= 60 && !end && <button className="btn s" style={{ margin: '0 auto 18px', display: 'flex' }} disabled={busy} onClick={() => run(async () => { const l = await get<Message[]>(path(list[0].id)); if (!l.length) setEnd(true); setOlder(o => [...l, ...o]); })}>{t.talk.older}</button>}
      {list.length === 0 ? <Empty title={teacher ? t.talk.emptyTeacher : t.talk.empty}>{!teacher && <p>{t.talk.emptyText}</p>}</Empty> : <div className="talk" role="log">{list.map(m => <Bubble key={m.id} m={m} list={list} who={who} world={world} onReply={() => setReply(m)} again={again} />)}</div>}
      {(other !== null || teacher) && <Composer key={q.toString()} who={who} world={world} other={other} reply={reply ?? asked} dropReply={() => { setReply(null); if (answer) go(location.pathname + (q.get('ful') ? '?ful=talk' : ''), true); }} sent={() => { setReply(null); again(); void refreshSession(); }} />}
      <div ref={bottom} />
    </div>
  );
}

function Bubble({ m, list, who, world, onReply, again }: { m: Message; list: Message[]; who: Who; world: World; onReply: () => void; again: () => void }) {
  const t = useT(), l = useLocale(), me = useSignal(session)!.user!, own = m.authorId === me.id, [gone, setGone] = useState(false), [busy, run] = useAct(), sound = useRef<HTMLAudioElement>(null);
  const to = list.find(x => x.id === m.replyTo), base = who === 'me' ? '/mu' : `/tanitvany/${who}/mu`, work = world.works.find(w => w.id === m.workId);
  return (
    <article className={'bubble' + (own ? ' me' : '')}>
      <div className="row wrap small soft" style={{ gap: '2px 10px' }}><span>{moment(l, t, m.createdAt)}</span>{m.kind === 'QUESTION' && <strong style={{ color: m.resolvedAt ? 'var(--good)' : 'var(--improvise-ink)' }}>{m.resolvedAt ? t.talk.settled : t.talk.open}</strong>}{m.kind === 'FEEDBACK' && <strong>{t.talk.feedback}</strong>}</div>
      {to && <blockquote className="small soft" style={{ margin: 0, borderLeft: '3px solid var(--line-2)', paddingLeft: 10 }}>{to.body.slice(0, 140) || t.talk.voice}</blockquote>}
      {(m.workTitle || m.stepTitle) && <span className="small">{work ? <A className="linkish" href={`${base}/${work.id}`} onClick={() => undefined}>{m.workTitle}</A> : m.workTitle}{m.startBar !== null && <strong className="num">, {work ? <A className="linkish" href={`/munka/${work.id}` + query({ from: m.startBar, to: m.endBar, who: who === 'me' ? null : who })}>{placeText(t, m.startBar, m.endBar)}</A> : placeText(t, m.startBar, m.endBar)}</strong>}{m.stepTitle && <span className="soft"> ({m.stepTitle})</span>}</span>}
      {m.body && <p style={{ whiteSpace: 'pre-wrap' }}>{m.body}</p>}
      {m.hasAudio && <audio controls preload="none" src={fileUrl(`/messages/${m.id}/audio`)} aria-label={t.talk.voice} />}
      {m.materialId && m.materialFormat === 'AUDIO' && <div className="stack s"><span className="small strong">{m.materialTitle}</span><audio ref={sound} controls preload="none" src={fileUrl(`/materials/${m.materialId}/file`)} aria-label={m.materialTitle ?? ''} />{m.atMs !== null && <button className="linkish small" style={{ justifySelf: 'start' }} onClick={() => { const a = sound.current!; const seek = () => { a.currentTime = m.atMs! / 1000; void a.play(); }; if (a.readyState >= 1) seek(); else { a.addEventListener('loadedmetadata', seek, { once: true }); a.preload = 'metadata'; a.load(); } }}>{t.talk.pinned(clock(m.atMs / 1000))}</button>}</div>}
      <div className="row wrap" style={{ gap: 14 }}>
        <button className="linkish small soft" onClick={onReply}>{t.talk.reply}</button>
        {m.kind === 'QUESTION' && <button className="linkish small soft" disabled={busy} onClick={() => run(async () => { await post(`/messages/${m.id}/resolve${m.resolvedAt ? '?open=1' : ''}`); again(); void refreshSession(); })}>{m.resolvedAt ? t.talk.reopen : t.talk.settle}</button>}
        {own && <button className="linkish small soft" onClick={() => setGone(true)}>{t.g.remove}</button>}
      </div>
      {gone && <Sure title={t.g.remove} text={t.talk.deleteAsk} act={t.g.remove} onClose={() => setGone(false)} onYes={async () => { await del(`/messages/${m.id}`); again(); }} />}
    </article>
  );
}

function Composer({ who, world, other, reply, dropReply, sent }: { who: Who; world: World; other: number | null; reply: Message | null; dropReply: () => void; sent: () => void }) {
  const t = useT(), me = useSignal(session)!.user!, q = usePlace().query, teacher = me.role === 'TEACHER', n = (k: string) => q.get(k) ? Number(q.get(k)) : null;
  const kept = `irz-draft-${who}-${other ?? ''}`, [body, setBody] = useState(() => sessionStorage.getItem(kept) ?? ''), [ask, setAsk] = useState(q.get('kerdes') === '1'), [keepOpen, setKeepOpen] = useState(false), [at, setAt] = useState<number | null>(null);
  const [ctx, setCtx] = useState({ work: n('work'), from: n('from'), to: n('to'), step: n('step'), journal: n('journal'), material: n('material') }), rec = useRecorder(), [busy, run] = useAct(), key = useRef(newKey()), text = useRef<HTMLTextAreaElement>(null), sound = useRef<HTMLAudioElement>(null), [pos, setPos] = useState(0);
  const work = world.works.find(w => w.id === ctx.work), step = world.steps.find(s => s.id === ctx.step), material = world.materials.find(m => m.id === ctx.material);
  useEffect(() => { sessionStorage.setItem(kept, body); }, [body, kept]);
  useEffect(() => { if (reply || q.size) text.current?.focus({ preventScroll: !reply }); }, [reply?.id]); // eslint-disable-line
  const send = () => run(async () => {
    const answers = reply?.kind === 'QUESTION' && reply.authorId !== me.id, kind = teacher ? (answers || ctx.work || ctx.material || ctx.journal ? 'FEEDBACK' : 'NOTE') : ask ? 'QUESTION' : 'NOTE', to = teacher ? Number(who) : other;
    const about = { workId: ctx.work ?? reply?.workId ?? null, startBar: ctx.from ?? null, endBar: ctx.to ?? ctx.from ?? null, stepId: ctx.step, journalId: ctx.journal, materialId: ctx.material };
    if (rec.take) await upload('/messages/voice' + query({ to, key: key.current, kind, body, work: about.workId, step: about.stepId, journal: about.journalId, material: about.materialId, at, from: about.startBar, until: about.endBar, reply: reply?.id, open: answers && keepOpen, name: rec.take.name }), rec.take.blob);
    else await post('/messages', { to, clientKey: key.current, kind, body, ...about, atMs: at, replyTo: reply?.id ?? null, keepOpen: answers && keepOpen });
    key.current = newKey(); setBody(''); sessionStorage.removeItem(kept); rec.clear(); setAsk(false); setCtx({ work: null, from: null, to: null, step: null, journal: null, material: null }); setAt(null); sent();
  });
  return (
    <form className="composer" onSubmit={e => { e.preventDefault(); void send(); }}>
      {reply && <div className="row small"><span className="grow cut soft">{t.talk.reply}: {reply.body || t.talk.voice}</span><button type="button" className="ib" style={{ width: 32, height: 32 }} aria-label={t.g.cancel} onClick={dropReply}><Icon name="close" size={17} /></button></div>}
      {(work || material) && <div className="row small"><span className="grow"><span className="soft">{t.talk.about} </span><strong>{[work?.title, placeText(t, ctx.from, ctx.to), step?.title, material?.title].filter(Boolean).join(', ')}</strong></span><button type="button" className="ib" style={{ width: 32, height: 32 }} aria-label={t.g.remove} onClick={() => setCtx({ work: null, from: null, to: null, step: null, journal: null, material: null })}><Icon name="close" size={17} /></button></div>}
      {material?.format === 'AUDIO' && <div className="stack s"><audio ref={sound} controls preload="metadata" src={fileUrl(`/materials/${material.id}/file`)} style={{ width: '100%', height: 40 }} onTimeUpdate={e => setPos(e.currentTarget.currentTime)} /><button type="button" className="pill" style={{ justifySelf: 'start' }} aria-pressed={at !== null} onClick={() => setAt(at === null ? Math.round(pos * 1000) : null)}>{t.talk.pin(clock((at ?? pos * 1000) / 1000))}</button></div>}
      {rec.take ? <div className="row"><audio controls src={rec.take.url} style={{ flex: 1, minWidth: 0, height: 40 }} aria-label={t.talk.voice} /><button type="button" className="ib" aria-label={t.bench.dropTake} onClick={rec.clear}><Icon name="trash" size={19} /></button></div> : rec.on && <div className="row" role="status"><span className="dot" style={{ background: 'var(--bad)' }} /><strong className="num grow">{t.talk.recording} {clock(rec.seconds)}</strong></div>}
      {rec.refused && <p className="small error">{t.err.mic}</p>}
      <textarea ref={text} rows={2} style={{ minHeight: 58, border: 0, padding: 4, background: 'none' }} placeholder={t.talk.write} aria-label={t.talk.write} maxLength={8000} value={body} onChange={e => setBody(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && (body.trim() || rec.take)) { e.preventDefault(); void send(); } }} />
      <div className="row wrap">
        {!teacher && <button type="button" className="pill" aria-pressed={ask} onClick={() => setAsk(!ask)}><Icon name="question" size={18} />{t.talk.question}</button>}
        {teacher && reply?.kind === 'QUESTION' && <Check label={t.talk.keepOpen} value={keepOpen} onChange={setKeepOpen} />}
        <span className="end row">{rec.able && !rec.take && <button type="button" className="ib" aria-pressed={rec.on} aria-label={rec.on ? t.bench.stopRecord : t.talk.voice} onClick={() => rec.on ? rec.stop() : void rec.start()}><Icon name={rec.on ? 'stop' : 'mic'} /></button>}<button className="btn main" disabled={busy || rec.on || (!body.trim() && !rec.take)}><Icon name="send" size={18} />{t.g.send}</button></span>
      </div>
    </form>
  );
}
