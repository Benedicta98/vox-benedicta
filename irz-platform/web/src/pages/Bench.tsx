import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, fileUrl, get, newKey, post, query, upload } from '../api';
import { dayOf, useT } from '../i18n';
import { clock, useRecorder, useStopwatch } from '../recorder';
import { back, go, usePlace } from '../route';
import { Notation } from '../score/Notation';
import { Pdf } from '../score/Pdf';
import { Player } from '../score/player';
import { entryNow, session, useSignal, useWorld, writeEntry } from '../store';
import type { Ear, EntryIn, Kind, Material, Perspective, Playable, Step, Work, World } from '../types';
import { PERSPECTIVES } from '../types';
import { Bars, keepPlace, pick, type Place, placeOf, placeText } from '../ui/Bars';
import { Feels, type Who } from '../ui/forms';
import { Icon } from '../ui/Icon';
import { Busy, Check, Field, Pills, say, Trouble, useAct, useLoad, WorkName } from '../ui/kit';
import { Rosette } from '../ui/Rosette';
import { isScore } from '../ui/materials';
import { benchPath, stepName } from './Today';

/** The place where the work is done: score, sound, clock, recorder and a few words afterwards. */
export default function Bench({ workId }: { workId: number | null }) {
  const q = usePlace().query, who: Who = Number(q.get('who')) || 'me', seen = useWorld(who), t = useT(), key = who === 'me' ? q.get('go') : null;
  // An entry that is taken up again is read afresh: the list it was picked from may be older than what was written since.
  const taken = useLoad(async () => ({ entry: key ? await entryNow(key) : null }), 'go:' + (key ?? ''));
  if (!seen.world) return seen.error ? <main><Trouble error={seen.error} again={seen.refresh} /></main> : <Busy />;
  if (key && !taken.data && !taken.error) return <Busy />;
  // Only on its own day does an entry go on; later the same work begins a new one, so that every day keeps its own minutes.
  const entry = key ? taken.data?.entry ?? null : null, resumed = entry && dayOf(entry.at ?? 0) === dayOf(Date.now()) ? entry : null;
  const work = seen.world.works.find(w => w.id === workId) ?? null;
  if (workId && !work) return <main className="narrow"><div className="empty"><p>{t.err.not_found}</p><button className="btn" onClick={() => go('/')}>{t.g.back}</button></div></main>;
  return <Desk key={(q.get('step') ?? '') + (resumed?.clientKey ?? '')} who={who} world={seen.world} work={work} resumed={resumed} refresh={seen.refresh} />;
}

const EARS: Kind[] = ['RECOGNISE'];
const phone = () => matchMedia('(max-width: 899px)').matches;

function Desk({ who, world, work, resumed, refresh }: { who: Who; world: World; work: Work | null; resumed: EntryIn | null; refresh: () => Promise<void> }) {
  const t = useT(), q = usePlace().query, me = useSignal(session)!.user!, teacher = me.role === 'TEACHER', n = (k: string) => q.get(k) !== null ? Number(q.get(k)) : null;
  const step = world.steps.find(s => s.id === (resumed ? resumed.stepId ?? null : n('step'))) ?? null, thread = world.threads.find(x => x.id === step?.threadId);
  const kind = (step?.kind ?? (resumed ? resumed.kind ?? null : q.get('kind'))) as Kind | null;
  const [perspective, setPerspective] = useState<Perspective | null>((resumed?.perspective ?? step?.perspective ?? q.get('p')) as Perspective | null);
  const [place, setPlaceState] = useState<Place | null>(() => {
    const f = resumed ? resumed.startBar ?? null : step ? step.startBar : n('from'), to = resumed ? resumed.endBar ?? null : step ? step.endBar : n('to');
    return f !== null ? { from: f, to: to ?? f } : step || resumed || !work ? null : placeOf(work.id);
  });
  const setPlace = (p: Place | null) => { setPlaceState(p); if (work) keepPlace(work.id, p); };

  // Which score lies on the desk: the one asked for, else that of the level, else the original.
  const levels = work ? world.levels.filter(l => l.workId === work.id).sort((a, b) => a.position - b.position) : [];
  const scores = useMemo(() => work ? world.materials.filter(m => m.workId === work.id && isScore(m)) : [], [world.materials, work]);
  const wanted = step?.materialId ?? n('material'), rank = (m: Material) => ['MUSICXML', 'MXL', 'PDF', 'MIDI'].indexOf(m.format);
  const best = (level: number | null) => scores.filter(m => m.levelId === level).sort((a, b) => Number(b.role === 'ORIGINAL_SCORE') - Number(a.role === 'ORIGINAL_SCORE') || rank(a) - rank(b))[0];
  const [score, setScore] = useState<Material | null>(() => scores.find(m => m.id === wanted) ?? best(step?.levelId ?? n('level')) ?? best(null) ?? scores[0] ?? null);
  const level = levels.find(l => l.id === (score?.levelId ?? step?.levelId ?? n('level')));
  const playable = score && score.format !== 'PDF' ? score : scores.find(m => m.levelId === (score?.levelId ?? null) && m.format !== 'PDF') ?? null;
  const notated = score?.format === 'MUSICXML' || score?.format === 'MXL';

  const [zoom, setZoom] = useState(() => Number(localStorage.getItem('irz-zoom')) || (phone() ? .72 : 1)), [here, setHere] = useState<number | null>(null), [open, setOpen] = useState(!phone() || !score), [foot, setFoot] = useState<HTMLElement | null>(null);
  useEffect(() => localStorage.setItem('irz-zoom', String(zoom)), [zoom]);
  const dark = document.documentElement.dataset.theme === 'dark';
  const home = who !== 'me' ? `/tanitvany/${who}/mu/${work?.id}` : work ? `/mu/${work.id}` : '/';
  const tap = useCallback((bar: number) => setPlace(pick(place, bar)), [place]); // eslint-disable-line
  return (
    <div className={'bench ' + (perspective ?? '')}>
      <header>
        <button className="ib" aria-label={t.g.back} onClick={() => back(home)}><Icon name="back" /></button>
        <span className="grow">{work ? <span className="cut" style={{ display: 'block' }}><WorkName work={work} by={!phone()} /></span> : <strong>{t.bench.free}</strong>}</span>
        {scores.length > 1 && <select aria-label={t.bench.pickScore} value={score?.id ?? 0} onChange={e => setScore(scores.find(m => m.id === Number(e.target.value)) ?? null)} style={{ width: 'auto', maxWidth: phone() ? 150 : 280 }}>{scores.map(m => <option key={m.id} value={m.id}>{levels.find(l => l.id === m.levelId)?.name ?? m.title}</option>)}</select>}
        {score && score.format !== 'MIDI' && <><button className="ib" aria-label={`${t.bench.zoom} −`} onClick={() => setZoom(z => Math.max(.4, z / 1.15))}><Icon name="minus" /></button><button className="ib" aria-label={`${t.bench.zoom} +`} onClick={() => setZoom(z => Math.min(2.6, z * 1.15))}><Icon name="plus" /></button></>}
      </header>
      <div className="desk" role="main">
        {score && work ? notated ? <Notation key={score.id} id={score.id} zoom={zoom} dark={dark} place={place} here={here} onTap={tap} /> : score.format === 'PDF' ? <Pdf key={score.id} id={score.id} zoom={zoom} place={place} mine={teacher || score.createdBy === me.id} foot={foot} /> : null : null}
        {work && (!score || score.format === 'MIDI') && <div className="stack l" style={{ padding: 24, maxWidth: 760, margin: '0 auto' }}><p className="soft">{score ? t.bench.midi : t.bench.noScore}</p><Bars work={work} sections={world.sections.filter(s => s.workId === work.id)} place={place} onPlace={setPlace} /></div>}
        {!work && <div className="empty" style={{ minHeight: '60%', alignContent: 'center' }}><Rosette lights={[1, .9, .8, 1]} size={130} /><p>{t.today.freeText}</p></div>}
        {score && score.createdBy !== me.id && !teacher && <p className="soft" style={{ textAlign: 'center', fontSize: 11, padding: '4px 0 10px' }}>{t.mat.stamp(me.name)}</p>}
        <div className="foot"><div ref={setFoot} />{playable && work && <Sound key={playable.id} material={playable} work={work} place={place} onBar={setHere} />}</div>
      </div>
      <div className={'side' + (open ? '' : ' shut')} role="complementary" aria-label={step?.title ?? t.work.practise}>
        {teacher ? <TeacherSide {...{ who, work, world, place, step, level: level?.name }} /> : <StudentSide {...{ world, work, step, thread: thread?.title, kind, perspective, setPerspective, place, setPlace, level: level?.name, open, setOpen, refresh, home, resumed }} />}
      </div>
    </div>
  );
}

function TeacherSide({ who, work, world, place, step, level }: { who: Who; work: Work | null; world: World; place: Place | null; step: Step | null; level?: string }) {
  const t = useT();
  return <div className="stack"><p className="small soft">{[level ?? t.work.original, place ? placeText(t, place.from, place.to) : t.work.placeHelp].join(' · ')}</p>{step && <><h2 className="head">{step.title}</h2><p className="prose">{step.body}</p></>}{who !== 'me' && work && <button className="btn main" onClick={() => go(`/tanitvany/${who}` + query({ ful: 'talk', work: work.id, from: place?.from, to: place?.to, step: step?.id }))}>{t.bench.forStudent}</button>}<References world={world} work={work} /></div>;
}

function References({ world, work }: { world: World; work: Work | null }) {
  const t = useT(), list = world.materials.filter(m => work && m.workId === work.id && m.format === 'AUDIO' && m.role === 'REFERENCE_RECORDING');
  return list.length > 0 && <div className="stack s"><h3 className="small strong">{t.role.REFERENCE_RECORDING}</h3>{list.map(m => <div key={m.id}><span className="small soft">{m.title}</span><audio controls preload="none" src={fileUrl(`/materials/${m.id}/file`)} style={{ width: '100%', height: 40 }} /></div>)}</div>;
}

// ---------------------------------------------------------------- the learner's side

function StudentSide({ world, work, step, thread, kind, perspective, setPerspective, place, setPlace, level, open, setOpen, refresh, home, resumed: r }: {
  world: World; work: Work | null; step: Step | null; thread?: string; kind: Kind | null; perspective: Perspective | null; setPerspective: (p: Perspective) => void; place: Place | null; setPlace: (p: Place | null) => void; level?: string; open: boolean; setOpen: (o: boolean) => void; refresh: () => Promise<void>; home: string;
  /** The entry that goes on here: its key, its minutes and its words, instead of a new one. */
  resumed: EntryIn | null;
}) {
  const t = useT(), [key] = useState(() => r?.clientKey ?? newKey()), [began] = useState(() => r?.at ?? Date.now()), [going, setGoing] = useState(true), [finish, setFinish] = useState(true);
  const [f, set] = useState({ feel: r?.feel ?? null, note: r?.note ?? '', discovery: r?.discovery ?? '', private: r?.private ?? false });
  const [quiz, setQuiz] = useState({ correct: r?.correct ?? 0, total: r?.total ?? 0 }), [ended, setEnded] = useState<'sent' | 'kept' | null>(null), [busy, run] = useAct(), done = useRef(false);
  const seconds = useStopwatch(going && !ended, (r?.minutes ?? 0) * 60), minutes = Math.max(seconds > 20 ? 1 : 0, Math.round(seconds / 60));
  const entry = (draft: boolean): EntryIn => ({ clientKey: key, workId: work?.id ?? null, stepId: step?.id ?? null, kind, perspective, at: began, minutes, startBar: place?.from ?? null, endBar: place?.to ?? null, ...f, correct: quiz.total ? quiz.correct : null, total: quiz.total || null, draft, finishStep: !draft && finish && !!step });
  // Whatever happens (a dead battery, a closed page), what was written stays, as a private draft.
  const latest = useRef(entry); latest.current = entry;
  const worth = useRef(false); worth.current = !ended && (seconds > 90 || !!f.note || !!f.discovery || quiz.total > 0);
  const keep = useCallback(() => { if (worth.current && !done.current) void writeEntry(latest.current(true)).catch(() => {}); }, []);
  useEffect(() => { const id = setInterval(keep, 60_000), hide = () => { if (document.visibilityState === 'hidden') keep(); }; document.addEventListener('visibilitychange', hide); return () => { clearInterval(id); document.removeEventListener('visibilitychange', hide); keep(); }; }, [keep]);

  const save = () => run(async () => { done.current = true; try { const r = await writeEntry(latest.current(false)); setEnded(r); } catch (e) { done.current = false; throw e; } });
  const next = step && world.steps.filter(s => s.threadId === step.threadId && s.position > step.position && (s.status === 'OPEN' || s.status === 'DOING')).sort((a, b) => a.position - b.position)[0];
  if (ended) return (
    <div className="stack" style={{ justifyItems: 'start' }}>
      <h2 className="head">{ended === 'sent' ? t.bench.saved : t.bench.kept}</h2>
      {next && work ? <div className={'stack s ' + next.perspective}><span className="tag"><Icon name={next.perspective} size={17} />{t.bench.nextStep}</span><strong>{stepName(t, next)}</strong><button className="btn main" onClick={() => go(benchPath(work.id, { stepId: next.id }), true)}>{t.g.next}</button></div> : null}
      <button className={'btn' + (next ? '' : ' main')} onClick={() => go(home, true)}>{t.bench.enough}</button>
      <button className="btn plain" onClick={() => { done.current = false; setEnded(null); }}>{t.bench.goOn}</button>
    </div>
  );
  const name = step ? stepName(t, step) : kind ? t.kind[kind] : work ? t.work.practise : t.bench.free, how = step?.body || (kind ? t.kindHow[kind] : '');
  return (
    <>
      <div className="row"><button className="clock" aria-label={`${clock(seconds)}, ${t.bench.timer}`} aria-pressed={!going} onClick={() => setGoing(!going)} style={{ opacity: going ? 1 : .5, minHeight: 44, display: 'inline-flex', alignItems: 'center', gap: 8 }}><Icon name={going ? 'pause' : 'play'} size={18} />{clock(seconds)}</button>
        <span className="grow cut small strong only-phone">{!open && name}</span>
        <button className="ib only-phone end" aria-expanded={open} aria-label={open ? t.bench.hide : t.bench.show} onClick={() => setOpen(!open)}><span style={{ transform: open ? undefined : 'rotate(180deg)' }}><Icon name="down" /></span></button></div>
      <div className="stack s" style={{ gap: 4 }}>
        {perspective && <span className="tag"><Icon name={perspective} size={17} />{t.p[perspective]}</span>}
        <h2 className="head" style={{ fontSize: '1.2rem' }}>{name}</h2>
        {thread && <p className="small soft">{thread}</p>}
        {work && <p className="small num"><strong>{place ? placeText(t, place.from, place.to) : t.work.whole}</strong>{level && <span className="soft">, {level}</span>}{place && !step && <> <button className="linkish small" onClick={() => setPlace(null)}>{t.work.whole}</button></>}</p>}
        {how && <p className="prose">{how}</p>}
      </div>
      {!step && !kind && <Pills label={t.today.mood} value={perspective} options={PERSPECTIVES.map(p => [p, t.p[p], p])} onChange={setPerspective} />}
      {work && kind && EARS.includes(kind) && <EarGame work={work} place={place} onAnswer={ok => setQuiz(x => ({ correct: x.correct + Number(ok), total: x.total + 1 }))} />}
      <References world={world} work={work} />
      <Recorder world={world} work={work} step={step} perspective={perspective} place={place} refresh={refresh} />
      <Feels value={f.feel} onChange={feel => set({ ...f, feel })} />
      <Field label={t.bench.note}><textarea style={{ minHeight: 62 }} placeholder={t.bench.noteHint} maxLength={8000} value={f.note} onChange={e => set({ ...f, note: e.target.value })} /></Field>
      <Field label={t.bench.discovery}><textarea style={{ minHeight: 48 }} rows={1} maxLength={4000} value={f.discovery} onChange={e => set({ ...f, discovery: e.target.value })} /></Field>
      <div>{step && <Check label={t.bench.finishStep} value={finish} onChange={setFinish} />}<Check label={t.journal.private} hint={t.journal.privateHint} value={f.private} onChange={v => set({ ...f, private: v })} /></div>
      <button className="btn main wide" disabled={busy} onClick={save}>{t.bench.finish}</button>
      {world.teachers.length > 0 && <Ask work={work} step={step} place={place} />}
    </>
  );
}

function Ask({ work, step, place }: { work: Work | null; step: Step | null; place: Place | null }) {
  const t = useT(), [open, setOpen] = useState(false), [body, setBody] = useState(''), [busy, run] = useAct(), key = useRef(newKey());
  if (!open) return <button className="btn plain" style={{ justifySelf: 'start' }} onClick={() => setOpen(true)}><Icon name="question" size={19} />{t.bench.ask}</button>;
  return <form className="stack s" onSubmit={e => { e.preventDefault(); void run(async () => { await post('/messages', { clientKey: key.current, kind: 'QUESTION', body, workId: work?.id ?? null, stepId: step?.id ?? null, startBar: place?.from ?? null, endBar: place?.to ?? null }); key.current = newKey(); setBody(''); setOpen(false); say(t.net.sent); }); }}><Field label={t.bench.ask}><textarea autoFocus required value={body} maxLength={8000} style={{ minHeight: 62 }} onChange={e => setBody(e.target.value)} /></Field><button className="btn" style={{ justifySelf: 'start' }} disabled={busy}>{t.g.send}</button></form>;
}

function Recorder({ world, work, step, perspective, place, refresh }: { world: World; work: Work | null; step: Step | null; perspective: Perspective | null; place: Place | null; refresh: () => Promise<void> }) {
  const t = useT(), rec = useRecorder(), [busy, run] = useAct(), [part, setPart] = useState(0);
  if (!rec.able) return null;
  const store = (share: boolean) => run(async () => {
    const take = rec.take!, day = new Intl.DateTimeFormat(document.documentElement.lang, { month: 'short', day: 'numeric' }).format(Date.now());
    const title = [day, placeText(t, place?.from ?? null, place?.to ?? null)].filter(Boolean).join(', ');
    const m = await upload<Material>('/world/me/files' + query({ work: work?.id, name: take.name, title, role: 'OWN_RECORDING', perspective: perspective ?? 'PLAY', private: !share && world.teachers.length > 0 }), take.blob, setPart);
    if (share) await post('/messages', { clientKey: newKey(), kind: 'NOTE', body: '', workId: work?.id ?? null, stepId: step?.id ?? null, materialId: m.id, startBar: place?.from ?? null, endBar: place?.to ?? null });
    rec.clear(); say(share ? t.bench.sentTake : t.bench.keptTake); await refresh();
  });
  return (
    <div className="stack s">
      {rec.take ? <><audio controls src={rec.take.url} style={{ width: '100%', height: 40 }} aria-label={t.bench.recorded} />{busy && <progress max={1} value={part} style={{ width: '100%' }} aria-label={t.mat.uploading} />}
        <div className="row wrap">{world.teachers.length > 0 && <button className="btn s" disabled={busy} onClick={() => store(true)}>{t.bench.sendTake}</button>}<button className="btn s" disabled={busy} onClick={() => store(false)}>{t.bench.keepTake}</button><button className="btn plain s" disabled={busy} onClick={rec.clear}>{t.bench.dropTake}</button></div></>
        : <button className="btn" style={{ justifySelf: 'start' }} onClick={() => rec.on ? rec.stop() : void rec.start()}><Icon name={rec.on ? 'stop' : 'mic'} size={19} />{rec.on ? <span className="num">{t.bench.stopRecord} {clock(rec.seconds)}</span> : t.bench.record}</button>}
      {rec.refused && <p className="small error" role="alert">{t.err.mic}</p>}
    </div>
  );
}

// ---------------------------------------------------------------- sound

function Sound({ material, work, place, onBar }: { material: Material; work: Work; place: Place | null; onBar: (bar: number | null) => void }) {
  const t = useT(), player = useRef<Player | null>(null), [on, setOn] = useState(false), [speed, setSpeed] = useState(.8), [loop, setLoop] = useState(false), [busy, run] = useAct(), kept = useRef<{ key: string; data: Playable } | null>(null), bar = useRef(-1);
  useEffect(() => () => { player.current?.close(); player.current = null; }, []);
  const stop = useCallback(() => { player.current?.stop(); setOn(false); bar.current = -1; onBar(null); }, [onBar]);
  const from = place && place.to > place.from ? place.from : place?.from ?? 0, to = place && place.to > place.from ? place.to : Math.min(work.totalBars - 1, from + 399), key = from + '-' + to;
  useEffect(() => { if (on) stop(); }, [key]); // eslint-disable-line
  const start = () => run(async () => {
    const p = player.current ??= new Player();
    if (kept.current?.key !== key) kept.current = { key, data: await get<Playable>(`/materials/${material.id}/play` + query({ from, to })) };
    const d = kept.current.data;
    setOn(true);
    p.play(d.notes, { end: d.starts.at(-1) ?? 0, speed, loop, onTick: ms => { let i = d.starts.findIndex(s => s > ms) - 1; if (i < 0) i = d.starts.length - 2; if (d.from + i !== bar.current) { bar.current = d.from + i; onBar(bar.current); } }, onEnd: () => { setOn(false); bar.current = -1; onBar(null); } });
  });
  return (
    <div className="player" onClick={e => e.stopPropagation()}>
      <button className="btn s" disabled={busy} onClick={on ? stop : start}><Icon name={on ? 'stop' : 'play'} size={18} />{on ? t.bench.stopRecord : t.bench.listen}</button>
      <label className="row small"><span className="sr">{t.bench.tempo}</span><input type="range" min={.3} max={1.3} step={.05} style={{ ['--at' as string]: `${(speed - .3) * 100}%` }} value={speed} onChange={e => { const s = Number(e.target.value); setSpeed(s); player.current?.setSpeed(s); }} /><span className="num" style={{ width: 44 }}>{Math.round(speed * 100)}%</span></label>
      <button className="ib" aria-pressed={loop} aria-label={t.bench.loop} onClick={() => { setLoop(!loop); player.current?.setLoop(!loop); }}><Icon name="loop" /></button>
      <span className="small soft num where">{place ? placeText(t, from, place.to > place.from ? to : null) : t.work.whole}</span>
    </div>
  );
}

/** Short places of the work itself, and the question where they are from. Wrong answers only mean: listen once more. */
function EarGame({ work, place, onAnswer }: { work: Work; place: Place | null; onAnswer: (ok: boolean) => void }) {
  const t = useT(), [kind, setKind] = useState<string | null>(null), [round, setRound] = useState(0), wide = place && place.to - place.from >= 3 ? place : null;
  const { data, error, again } = useLoad(s => get<Ear>(`/works/${work.id}/ear` + query({ kinds: kind, from: wide?.from, to: wide?.to, count: 6, seed: Date.now() % 1e9 }), s), [kind, round, wide?.from, wide?.to].join());
  const [i, setI] = useState(0), [given, setGiven] = useState<number | null>(null), [right, setRight] = useState(0), player = useRef<Player | null>(null);
  useEffect(() => { setI(0); setGiven(null); setRight(0); }, [data]);
  useEffect(() => () => { player.current?.close(); player.current = null; }, []);
  if (error) return error instanceof ApiError && error.offline ? <Trouble error={error} again={again} /> : <p className="small soft">{t.bench.earNone}</p>;
  if (!data) return <Busy />;
  if (!data.kinds.length) return <p className="small soft">{t.bench.earNone}</p>;
  const q = data.questions[i], sound = () => { const p = player.current ??= new Player(); p.play(q.notes, { end: Math.max(...q.notes.map(x => x.t + x.d)) + 400, speed: .85 }); };
  const label = (o: { number: number; label: string }) => q.kind === 'WHICH_BAR' ? t.n.place(o.number + 1, o.number + 1) : q.kind === 'WHICH_INTERVAL' ? t.bench.intervals[o.number] ?? String(o.number) : o.label || t.work.original;
  return (
    <section className="stack s" style={{ borderBlock: '1px solid var(--line)', padding: '14px 0' }} aria-live="polite">
      {data.kinds.length > 1 && <select aria-label={t.kind.RECOGNISE} value={kind ?? ''} onChange={e => setKind(e.target.value || null)}><option value="">{t.g.all}</option>{data.kinds.map(k => <option key={k} value={k}>{t.bench.earKinds[k]}</option>)}</select>}
      {!q ? <div className="row wrap"><strong className="grow">{t.bench.earResult(right, data.questions.length)}</strong><button className="btn s" onClick={() => setRound(round + 1)}>{t.bench.earStart}</button></div> : <>
        <div className="row"><strong className="grow">{t.bench.earKinds[q.kind]}</strong><span className="small soft num">{i + 1}/{data.questions.length}</span></div>
        <button className="btn main" onClick={sound}><Icon name="play" size={18} />{given === null ? t.bench.listen : t.bench.earAgain}</button>
        <div className="pills">{q.options.map((o, k) => <button key={o.key + k} className="pill" aria-pressed={given === k} disabled={given !== null} style={given !== null && k === q.answer ? { borderColor: 'var(--good)', boxShadow: 'inset 0 0 0 1px var(--good)' } : undefined} onClick={() => { setGiven(k); const ok = k === q.answer; if (ok) setRight(r => r + 1); onAnswer(ok); }}>{given !== null && k === q.answer && <Icon name="check" size={16} />}{label(o)}</button>)}</div>
        {given !== null && <div className="row wrap"><span className="grow">{given === q.answer ? t.bench.earRight : t.bench.earWrong(label(q.options[q.answer]))}</span><button className="btn s" onClick={() => { player.current?.stop(); setGiven(null); setI(i + 1); }}>{t.g.next}</button></div>}
      </>}
    </section>
  );
}
