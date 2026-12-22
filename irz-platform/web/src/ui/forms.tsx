import { type ReactNode, useRef, useState } from 'react';
import { patch, post, put, query, upload } from '../api';
import { DAY, todayDay, useT } from '../i18n';
import { useSignal, session } from '../store';
import { type Entry, type EntryIn, type Goal, type Knowledge, KINDS, type Kind, type Material, type MaterialRole, type Perspective, PERSPECTIVES, ROLE_PERSPECTIVE, ROLES, type Step, type Thread, type ThreadDraft, type Work, type World } from '../types';
import { PlaceFields } from './Bars';
import { Icon } from './Icon';
import { Check, Dialog, Field, mb, parseNumber, Pills, say, Tabs, useAct } from './kit';

export type Who = number | 'me';
interface Common { who: Who; world: World; onClose: () => void; done: () => Promise<unknown> }

function Form({ title, onClose, busy, act, children, onSubmit, wide, left }: { title: string; onClose: () => void; busy: boolean; act: string; children: ReactNode; onSubmit: () => void; wide?: boolean; left?: ReactNode }) {
  const t = useT();
  return <Dialog title={title} onClose={onClose} onSubmit={onSubmit} wide={wide} footer={<>{left}<button type="button" className="btn plain" onClick={onClose}>{t.g.cancel}</button><button className="btn main" disabled={busy}>{act}</button></>}>{children}</Dialog>;
}
const Two = ({ children }: { children: ReactNode }) => <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))' }}>{children}</div>;

// ---------------------------------------------------------------- the work

export function WorkForm({ who, work, onClose, done }: { who: Who; work?: Work; onClose: () => void; done: (id: number) => Promise<unknown> | void }) {
  const t = useT(), [busy, run, error] = useAct();
  const [f, set] = useState({ composer: work?.composer ?? '', title: work?.title ?? '', movement: work?.movement ?? '', catalogue: work?.catalogue ?? '', keyName: work?.keyName ?? '', bars: work ? String(work.totalBars) : '', tempo: String(work?.tempo ?? ''), difficulty: work?.difficulty ?? 0, era: work?.era ?? '', phase: work?.phaseChosen ? work.phase : '', note: work?.note ?? '', sourceUrl: work?.sourceUrl ?? '' });
  const [more, setMore] = useState(!!work);
  const text = (k: 'composer' | 'title' | 'movement' | 'catalogue' | 'keyName' | 'sourceUrl', p: object = {}) => <input maxLength={200} value={f[k]} onChange={e => set({ ...f, [k]: e.target.value })} {...p} />;
  const save = () => run(async () => {
    const body = { composer: f.composer, title: f.title, movement: f.movement, catalogue: f.catalogue, keyName: f.keyName, totalBars: parseNumber(f.bars), tempo: parseNumber(f.tempo) ?? 0, difficulty: f.difficulty, era: f.era, note: f.note, sourceUrl: f.sourceUrl, ...(work ? { phase: f.phase } : {}) };
    const id = work ? (await patch(`/works/${work.id}`, body), work.id) : (await post<{ id: number }>(`/world/${who}/works`, body)).id;
    await done(id); onClose();
  });
  return (
    <Form title={work ? t.workForm.edit : t.workForm.new} onClose={onClose} busy={busy} act={t.g.save} onSubmit={save}>
      <Field label={t.workForm.composer}>{text('composer', { autoFocus: !work, placeholder: 'J. S. Bach' })}</Field>
      <Field label={t.workForm.title}>{text('title', { required: true })}</Field>
      <Two><Field label={t.workForm.movement}>{text('movement')}</Field><Field label={t.workForm.bars}><input type="number" inputMode="numeric" min={1} max={5000} required value={f.bars} onChange={e => set({ ...f, bars: e.target.value })} /></Field></Two>
      {!more ? <button type="button" className="linkish small" style={{ justifySelf: 'start' }} onClick={() => setMore(true)}>{t.g.more}</button> : <>
        <Two><Field label={t.workForm.catalogue}>{text('catalogue')}</Field><Field label={t.workForm.key}>{text('keyName')}</Field></Two>
        <Two>
          <Field label={t.workForm.tempo}><input type="number" inputMode="numeric" min={20} max={320} value={f.tempo} onChange={e => set({ ...f, tempo: e.target.value })} /></Field>
          <Field label={t.workForm.era}><select value={f.era} onChange={e => set({ ...f, era: e.target.value })}><option value="" />{Object.entries(t.era).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        </Two>
        <Field label={t.workForm.difficulty} hint={t.workForm.difficultyHint}><select value={f.difficulty} onChange={e => set({ ...f, difficulty: Number(e.target.value) })}><option value={0} />{Array.from({ length: 10 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select></Field>
        {work && <Field label={t.workForm.phase} hint={f.phase ? t.phaseText[f.phase] : undefined}><select value={f.phase} onChange={e => set({ ...f, phase: e.target.value })}><option value="">{t.workForm.phaseAuto}</option>{Object.entries(t.phase).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>}
        <Field label={t.workForm.note}><textarea value={f.note} maxLength={4000} onChange={e => set({ ...f, note: e.target.value })} /></Field>
        <Field label={t.workForm.sourceUrl}>{text('sourceUrl', { type: 'url' })}</Field>
      </>}
      {error && <p className="error" role="alert">{error}</p>}
    </Form>
  );
}

// ---------------------------------------------------------------- goals

export function GoalForm({ who, world, goal, onClose, done }: Common & { goal?: Goal }) {
  const t = useT(), [busy, run, error] = useAct();
  const [span, setSpan] = useState<string>(goal?.span ?? 'WEEK'), [title, setTitle] = useState(goal?.title ?? ''), [work, setWork] = useState(goal?.workId ?? 0), [day, setDay] = useState(goal?.targetDay ? new Date(goal.targetDay * DAY).toISOString().slice(0, 10) : '');
  const save = () => run(async () => {
    const body = { span, title, workId: work || null, targetDay: day ? Math.floor(Date.parse(day) / DAY) : goal ? 0 : null };
    await (goal ? patch(`/goals/${goal.id}`, body) : post(`/world/${who}/goals`, body)); await done(); onClose();
  });
  return (
    <Form title={t.today.addGoal} onClose={onClose} busy={busy} act={t.g.save} onSubmit={save}>
      <Field label={t.goal.what}><input autoFocus required maxLength={200} value={title} onChange={e => setTitle(e.target.value)} /></Field>
      <Pills label={t.goal.when} value={span} options={Object.entries(t.goal.spans)} onChange={setSpan} />
      <Field label={t.g.work}><select value={work} onChange={e => setWork(Number(e.target.value))}><option value={0} />{world.works.filter(w => !w.archived).map(w => <option key={w.id} value={w.id}>{[w.composer, w.title].filter(Boolean).join(': ')}</option>)}</select></Field>
      {span === 'LONG' && <Field label={`${t.goal.when} (${t.g.optional})`}><input type="date" min={new Date(todayDay() * DAY).toISOString().slice(0, 10)} value={day} onChange={e => setDay(e.target.value)} /></Field>}
      {error && <p className="error" role="alert">{error}</p>}
    </Form>
  );
}

// ---------------------------------------------------------------- threads

type Draft = Omit<Partial<Step>, 'id'> & { id: number | null; key: number; perspective: Perspective; title: string; body: string; minutes: number };
let keys = 1;
const blank = (p: Perspective): Draft => ({ id: null, key: keys++, perspective: p, kind: null, title: '', body: '', levelId: null, materialId: null, startBar: null, endBar: null, minutes: 10 });

/** A thread and its steps on one page: the teacher's most important tool, and the learner's own too. */
export function ThreadForm({ who, world, work, thread, onClose, done, place }: Common & { work: Work; thread?: Thread; place?: { from: number; to: number } | null }) {
  const t = useT(), [busy, run, error] = useAct(), s = useSignal(session)!;
  const teaching = s.user!.role === 'TEACHER', library = who === 'me' && teaching;
  const [title, setTitle] = useState(thread?.title ?? ''), [idea, setIdea] = useState(thread?.idea ?? ''), [visible, setVisible] = useState(thread?.visible ?? true), [origin, setOrigin] = useState<string | null>(null);
  const [from, setFrom] = useState(thread ? thread.startBar : place?.from ?? null), [to, setTo] = useState(thread ? thread.endBar : place?.to ?? null);
  const [knowledge, setKnowledge] = useState(thread?.knowledgeId ?? 0), [wish, setWish] = useState('');
  const [steps, setSteps] = useState<Draft[]>(() => thread ? world.steps.filter(x => x.threadId === thread.id).sort((a, b) => a.position - b.position).map(x => ({ ...x, key: keys++ })) : [blank('LISTEN')]);
  const levels = world.levels.filter(l => l.workId === work.id), materials = world.materials.filter(m => m.workId === work.id);
  const change = (key: number, c: Partial<Draft>) => setSteps(l => l.map(x => x.key === key ? { ...x, ...c } : x));
  const move = (i: number, d: number) => setSteps(l => { const n = [...l]; const [x] = n.splice(i, 1); n.splice(i + d, 0, x); return n; });
  const draft = () => run(async () => {
    const d = await post<ThreadDraft>(`/works/${work.id}/draft`, { startBar: from, endBar: to, idea: idea || title, wish, minutes: 60 });
    if (!title) setTitle(d.title || (d.steps[0]?.kind ? t.kind[d.steps[0].kind] : work.title));
    if (!idea) setIdea(d.idea);
    setOrigin(d.origin === 'AI' ? 'AI' : null);
    setSteps(l => [...l.filter(x => x.id || x.title), ...d.steps.map((x): Draft => ({ ...blank(x.perspective), ...x, id: null, title: x.title || (x.kind ? t.kind[x.kind] : ''), body: x.body || (x.kind ? t.kindHow[x.kind] : '') }))]);
    say(d.origin === 'AI' ? t.thread.byAi : t.thread.byRules);
  });
  const save = () => run(async () => {
    const body = { workId: work.id, title, idea, knowledgeId: knowledge || null, startBar: from, endBar: to, visible, origin, steps: steps.filter(x => x.title.trim() || x.kind).map(x => ({ id: x.id, perspective: x.perspective, kind: x.kind ?? null, title: x.title.trim() || t.kind[x.kind!], body: x.body, levelId: x.levelId ?? null, materialId: x.materialId ?? null, startBar: x.startBar ?? null, endBar: x.endBar ?? null, minutes: x.minutes })) };
    await (thread ? put(`/world/${who}/threads/${thread.id}`, body) : post(`/world/${who}/threads`, body)); await done(); onClose();
  });
  return (
    <Form title={thread ? thread.title : teaching ? t.work.newThread : t.work.ownThread} onClose={onClose} busy={busy} act={t.g.save} onSubmit={save} wide>
      <Field label={t.thread.title}><input required maxLength={160} value={title} onChange={e => setTitle(e.target.value)} /></Field>
      <Field label={t.thread.idea} hint={t.thread.ideaHint}><textarea value={idea} maxLength={4000} onChange={e => setIdea(e.target.value)} /></Field>
      <Two>
        <div className="field"><span>{t.g.where}</span><PlaceFields total={work.totalBars} from={from} to={to} onChange={(a, b) => { setFrom(a); setTo(b); }} /></div>
        {world.knowledge.length > 0 && <Field label={t.work.ideas}><select value={knowledge} onChange={e => setKnowledge(Number(e.target.value))}><option value={0} />{world.knowledge.map(k => <option key={k.id} value={k.id}>{k.name}</option>)}</select></Field>}
      </Two>
      {teaching && <div className="stack s" style={{ borderBlock: '1px solid var(--line)', padding: '14px 0' }}>
        <Field label={t.thread.wish} hint={s.ai?.on ? `${t.set.aiOn} ${t.n.left(s.ai.left)}` : t.thread.draftHint}><input value={wish} maxLength={500} onChange={e => setWish(e.target.value)} disabled={!s.ai?.on} placeholder={s.ai?.on ? '' : t.thread.byRules} /></Field>
        <button type="button" className="btn s" style={{ justifySelf: 'start' }} disabled={busy} onClick={draft}>{t.thread.draft}</button>
        {origin === 'AI' && <p className="small strong">{t.thread.byAi}</p>}
      </div>}
      <ol className="stack l">
        {steps.map((x, i) => (
          <li key={x.key} className={'stack ' + x.perspective} style={{ borderLeft: '4px solid var(--c)', paddingLeft: 16 }}>
            <div className="row"><strong className="grow">{i + 1}. {t.thread.step}</strong>
              <button type="button" className="ib" disabled={i === 0} aria-label={t.thread.up} onClick={() => move(i, -1)}><span style={{ transform: 'rotate(180deg)' }}><Icon name="down" /></span></button>
              <button type="button" className="ib" disabled={i === steps.length - 1} aria-label={t.thread.down} onClick={() => move(i, 1)}><Icon name="down" /></button>
              <button type="button" className="ib" aria-label={t.g.remove} onClick={() => setSteps(l => l.filter(y => y.key !== x.key))}><Icon name="trash" /></button>
            </div>
            <Pills label={t.motto} hidden value={x.perspective} options={PERSPECTIVES.map(p => [p, t.p[p], p])} onChange={p => change(x.key, { perspective: p, kind: null })} />
            <Two>
              <Field label={t.thread.kind}><select value={x.kind ?? ''} onChange={e => { const k = (e.target.value || null) as Kind | null; change(x.key, { kind: k, ...(k && (!x.title || Object.values(t.kind).includes(x.title)) ? { title: t.kind[k] } : {}), ...(k && (!x.body || Object.values(t.kindHow).includes(x.body)) ? { body: t.kindHow[k] } : {}) }); }}><option value="" />{KINDS[x.perspective].map(k => <option key={k} value={k}>{t.kind[k]}</option>)}</select></Field>
              <Field label={t.g.time}><input type="number" inputMode="numeric" min={1} max={240} value={x.minutes} onChange={e => change(x.key, { minutes: Number(e.target.value) || 1 })} /></Field>
            </Two>
            <Field label={teaching ? t.thread.stepTitle : t.thread.stepOwn}><input maxLength={200} value={x.title} onChange={e => change(x.key, { title: e.target.value })} /></Field>
            <Field label={t.thread.stepBody}><textarea maxLength={8000} value={x.body} onChange={e => change(x.key, { body: e.target.value })} /></Field>
            <Two>
              <div className="field"><span>{t.g.where}</span><PlaceFields total={work.totalBars} from={x.startBar ?? null} to={x.endBar ?? null} onChange={(a, b) => change(x.key, { startBar: a, endBar: b })} /></div>
              {levels.length > 0 && <Field label={t.thread.levelOrScore}><select value={x.levelId ?? 0} onChange={e => change(x.key, { levelId: Number(e.target.value) || null })}><option value={0}>{t.work.original}</option>{levels.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></Field>}
            </Two>
            {materials.length > 0 && <Field label={t.thread.material}><select value={x.materialId ?? 0} onChange={e => change(x.key, { materialId: Number(e.target.value) || null })}><option value={0} />{materials.map(m => <option key={m.id} value={m.id}>{m.title}</option>)}</select></Field>}
          </li>
        ))}
      </ol>
      <div className="stack s"><span className="small soft">{t.thread.addStep}</span><div className="pills">{PERSPECTIVES.map(p => <button key={p} type="button" className={'pill ' + p} onClick={() => setSteps(l => [...l, blank(p)])}><i className="dot" />{t.p[p]}</button>)}</div></div>
      {teaching && !library && <Check label={t.thread.visible} hint={t.thread.visibleHint} value={visible} onChange={setVisible} />}
      {error && <p className="error" role="alert">{error}</p>}
    </Form>
  );
}

// ---------------------------------------------------------------- materials

const guess = (name: string): MaterialRole => /\.(mp3|m4a|ogg|opus|wav|flac|webm|weba|aac|mp4|mov)$/i.test(name) ? 'REFERENCE_RECORDING' : /\.(txt|md)$/i.test(name) ? 'ANALYSIS' : 'ORIGINAL_SCORE';
export const accept = '.pdf,.musicxml,.xml,.mxl,.mid,.midi,.txt,.md,audio/*,video/*,image/png,image/jpeg,image/webp';

export function MaterialForm({ who, world, work, role: given, level: givenLevel, onClose, done }: Common & { work: Work; role?: MaterialRole; level?: number }) {
  const t = useT(), [busy, run, error] = useAct(), s = useSignal(session)!, file = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<'file' | 'text' | 'link'>('file'), [files, setFiles] = useState<File[]>([]), [part, setPart] = useState(0);
  const [title, setTitle] = useState(''), [role, setRole] = useState<MaterialRole>(given ?? 'ORIGINAL_SCORE'), [level, setLevel] = useState(givenLevel ?? 0), [note, setNote] = useState(''), [source, setSource] = useState(''), [body, setBody] = useState(''), [url, setUrl] = useState('');
  const [keep, setKeep] = useState(true), [hidden, setHidden] = useState(false);
  const levels = world.levels.filter(l => l.workId === work.id), mine = who === 'me';
  const choose = (l: File[]) => { setFiles(l); if (l[0]) { if (l.length === 1 && !title) setTitle(l[0].name.replace(/\.[^.]+$/, '')); if (!given && !level) setRole(guess(l[0].name)); } };
  const save = () => run(async () => {
    const perspective = ROLE_PERSPECTIVE[role];
    if (kind === 'file') {
      if (!files.length) { file.current?.click(); return; }
      for (const [i, f] of files.entries()) {
        if (f.size > s.maxUploadMb * 1024 * 1024) { say(`${f.name}: ${t.err.file_too_large} (${s.maxUploadMb} MB)`); return; }
        await upload(`/world/${who}/files` + query({ work: work.id, name: f.name, title: files.length > 1 ? f.name.replace(/\.[^.]+$/, '') : title, note, role, perspective, level: level || null, source, private: mine ? hidden : null, keepable: keep }), f, p => setPart((i + p) / files.length));
      }
    } else await post(`/world/${who}/texts?work=${work.id}`, { title, note, role: kind === 'text' && role === 'ORIGINAL_SCORE' ? 'ANALYSIS' : role, perspective, levelId: level || null, body: kind === 'text' ? body : null, url: kind === 'link' ? url : null, source, private: mine ? hidden : null, keepable: keep });
    await done(); onClose();
  });
  return (
    <Form title={t.work.addMaterial} onClose={onClose} busy={busy} act={busy && kind === 'file' ? `${Math.round(part * 100)}%` : t.g.save} onSubmit={save}>
      <Tabs label={t.work.addMaterial} value={kind} tabs={[['file', t.mat.file], ['text', t.mat.text], ['link', t.mat.link]]} onChange={setKind} />
      {kind === 'file' && <div className="stack s">
        <input ref={file} type="file" multiple accept={accept} className="sr" id="pick" onChange={e => choose([...(e.target.files ?? [])])} />
        <label htmlFor="pick" className="btn wide" style={{ minHeight: 84, borderStyle: 'dashed', cursor: 'pointer' }} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); choose([...e.dataTransfer.files]); }}><Icon name="upload" />{files.length ? files.map(f => `${f.name} (${mb(f.size)})`).join(', ') : t.mat.file + '…'}</label>
        <span className="small soft">{t.mat.filesHint}. {s.maxUploadMb} MB</span>
        {busy && <progress max={1} value={part} aria-label={t.mat.uploading} style={{ width: '100%' }} />}
      </div>}
      {kind === 'text' && <Field label={t.mat.body}><textarea required value={body} maxLength={50_000} rows={6} onChange={e => setBody(e.target.value)} /></Field>}
      {kind === 'link' && <Field label={t.mat.url}><input type="url" required value={url} onChange={e => setUrl(e.target.value)} /></Field>}
      {files.length < 2 && <Field label={t.g.title}><input value={title} required={kind !== 'file'} maxLength={200} onChange={e => setTitle(e.target.value)} /></Field>}
      <Two>
        <Field label={t.mat.kindOf}><select value={role} onChange={e => setRole(e.target.value as MaterialRole)}>{ROLES.map(r => <option key={r} value={r}>{t.role[r]}</option>)}</select></Field>
        {levels.length > 0 && <Field label={t.mat.level}><select value={level} onChange={e => { const l = Number(e.target.value); setLevel(l); if (l && role === 'ORIGINAL_SCORE') setRole('LEVEL_SCORE'); }}><option value={0}>{t.mat.noLevel}</option>{levels.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></Field>}
      </Two>
      <Field label={t.g.note}><textarea value={note} maxLength={4000} rows={2} style={{ minHeight: 60 }} onChange={e => setNote(e.target.value)} /></Field>
      <Field label={t.mat.source}><input value={source} maxLength={300} onChange={e => setSource(e.target.value)} /></Field>
      {s.user!.role === 'TEACHER' && <Check label={t.mat.keepable} hint={t.mat.keepableHint} value={keep} onChange={setKeep} />}
      {mine && s.user!.role !== 'TEACHER' && <Check label={t.journal.private} hint={t.journal.privateHint} value={hidden} onChange={setHidden} />}
      {error && <p className="error" role="alert">{error}</p>}
    </Form>
  );
}

export function MaterialEdit({ material, world, onClose, done }: { material: Material; world: World; onClose: () => void; done: () => Promise<unknown> }) {
  const t = useT(), [busy, run, error] = useAct(), s = useSignal(session)!;
  const [f, set] = useState({ title: material.title, note: material.note, role: material.role, levelId: material.levelId ?? 0, body: material.body ?? '', source: material.source, keepable: material.keepable, private: material.private });
  const levels = world.levels.filter(l => l.workId === material.workId);
  return (
    <Form title={t.g.edit} onClose={onClose} busy={busy} act={t.g.save} onSubmit={() => run(async () => { await patch(`/materials/${material.id}`, { ...f, body: material.format === 'TEXT' ? f.body : null, perspective: ROLE_PERSPECTIVE[f.role], keepable: s.user!.role === 'TEACHER' ? f.keepable : null, private: material.createdBy === s.user!.id && s.user!.role !== 'TEACHER' ? f.private : null }); await done(); onClose(); })}>
      <Field label={t.g.title}><input required maxLength={200} value={f.title} onChange={e => set({ ...f, title: e.target.value })} /></Field>
      <Two>
        <Field label={t.mat.kindOf}><select value={f.role} onChange={e => set({ ...f, role: e.target.value as MaterialRole })}>{ROLES.map(r => <option key={r} value={r}>{t.role[r]}</option>)}</select></Field>
        {levels.length > 0 && <Field label={t.mat.level}><select value={f.levelId} onChange={e => set({ ...f, levelId: Number(e.target.value) })}><option value={0}>{t.mat.noLevel}</option>{levels.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></Field>}
      </Two>
      {material.format === 'TEXT' && <Field label={t.mat.body}><textarea rows={8} value={f.body} onChange={e => set({ ...f, body: e.target.value })} /></Field>}
      <Field label={t.g.note}><textarea value={f.note} onChange={e => set({ ...f, note: e.target.value })} /></Field>
      <Field label={t.mat.source}><input value={f.source} maxLength={300} onChange={e => set({ ...f, source: e.target.value })} /></Field>
      {s.user!.role === 'TEACHER' ? <Check label={t.mat.keepable} hint={t.mat.keepableHint} value={f.keepable} onChange={keepable => set({ ...f, keepable })} /> : material.createdBy === s.user!.id && <Check label={t.journal.private} hint={t.journal.privateHint} value={f.private} onChange={v => set({ ...f, private: v })} />}
      {error && <p className="error" role="alert">{error}</p>}
    </Form>
  );
}

// ---------------------------------------------------------------- levels, parts, ideas, one's own music

export function LevelForm({ work, level, onClose, done }: { work: Work; level?: { id: number; name: string; description: string }; onClose: () => void; done: () => Promise<unknown> }) {
  const t = useT(), [busy, run, error] = useAct(), [name, setName] = useState(level?.name ?? ''), [text, setText] = useState(level?.description ?? '');
  return (
    <Form title={level ? level.name : t.work.addLevel} onClose={onClose} busy={busy} act={t.g.save} onSubmit={() => run(async () => { await (level ? patch(`/levels/${level.id}`, { name, description: text }) : post(`/works/${work.id}/levels`, { levels: [{ name, description: text }] })); await done(); onClose(); })}>
      {!level && <div className="pills">{Object.entries(t.level).map(([k, v]) => <button key={k} type="button" className="pill" aria-pressed={name === v} onClick={() => { setName(v); setText(t.levelHow[k]); }}>{v}</button>)}</div>}
      <Field label={t.g.title}><input required maxLength={120} value={name} onChange={e => setName(e.target.value)} /></Field>
      <Field label={t.thread.stepBody}><textarea value={text} maxLength={2000} onChange={e => setText(e.target.value)} /></Field>
      {error && <p className="error" role="alert">{error}</p>}
    </Form>
  );
}

export function SectionForm({ work, place, onClose, done }: { work: Work; place: { from: number; to: number } | null; onClose: () => void; done: () => Promise<unknown> }) {
  const t = useT(), [busy, run, error] = useAct(), [name, setName] = useState(''), [from, setFrom] = useState<number | null>(place?.from ?? 0), [to, setTo] = useState<number | null>(place?.to ?? work.totalBars - 1);
  return (
    <Form title={t.work.addSection} onClose={onClose} busy={busy} act={t.g.save} onSubmit={() => run(async () => { await post(`/works/${work.id}/sections`, { name, startBar: from ?? 0, endBar: to ?? work.totalBars - 1 }); await done(); onClose(); })}>
      <Field label={t.g.title}><input autoFocus required maxLength={120} value={name} onChange={e => setName(e.target.value)} /></Field>
      <div className="field"><span>{t.g.where}</span><PlaceFields total={work.totalBars} from={from} to={to} onChange={(a, b) => { setFrom(a); setTo(b); }} /></div>
      {error && <p className="error" role="alert">{error}</p>}
    </Form>
  );
}

export function IdeaForm({ who, world, work, place, onClose, done }: Common & { work: Work; place: { from: number; to: number } | null }) {
  const t = useT(), [busy, run, error] = useAct();
  const [known, setKnown] = useState(0), [type, setType] = useState('HARMONIC_SCHEMA'), [name, setName] = useState(''), [pattern, setPattern] = useState(''), [text, setText] = useState(''), [role, setRole] = useState('MET'), [note, setNote] = useState('');
  const [from, setFrom] = useState<number | null>(place?.from ?? null), [to, setTo] = useState<number | null>(place?.to ?? null);
  return (
    <Form title={t.work.addIdea} onClose={onClose} busy={busy} act={t.g.save} onSubmit={() => run(async () => {
      const id = known || (await post<{ id: number }>(`/world/${who}/knowledge`, { type, name, pattern, description: text })).id;
      await post(`/world/${who}/links`, { knowledgeId: id, workId: work.id, role, startBar: from, endBar: to, note }); await done(); onClose();
    })}>
      {world.knowledge.length > 0 && <Field label={t.work.ideas}><select value={known} onChange={e => setKnown(Number(e.target.value))}><option value={0}>{t.work.addIdea}</option>{world.knowledge.map((k: Knowledge) => <option key={k.id} value={k.id}>{k.name}</option>)}</select></Field>}
      {!known && <>
        <Field label={t.g.title}><input required maxLength={160} value={name} onChange={e => setName(e.target.value)} /></Field>
        <Two><Field label={t.mat.kindOf}><select value={type} onChange={e => setType(e.target.value)}>{Object.entries(t.know).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field><Field label={t.work.pattern}><input maxLength={200} placeholder="I – ii⁶ – V – I" value={pattern} onChange={e => setPattern(e.target.value)} /></Field></Two>
        <Field label={t.g.note}><textarea value={text} maxLength={4000} onChange={e => setText(e.target.value)} /></Field>
      </>}
      <Pills label={work.title} value={role} options={Object.entries(t.linkRole)} onChange={setRole} />
      <div className="field"><span>{t.g.where}</span><PlaceFields total={work.totalBars} from={from} to={to} onChange={(a, b) => { setFrom(a); setTo(b); }} /></div>
      {!!known && <Field label={t.g.note}><textarea value={note} maxLength={2000} onChange={e => setNote(e.target.value)} /></Field>}
      {error && <p className="error" role="alert">{error}</p>}
    </Form>
  );
}

export function CreationForm({ world, work, onClose, done }: Common & { work: Work }) {
  const t = useT(), [busy, run, error] = useAct(), [kind, setKind] = useState('COMPOSITION'), [title, setTitle] = useState(''), [note, setNote] = useState(''), [ideas, setIdeas] = useState<number[]>([]), [file, setFile] = useState<File | null>(null);
  return (
    <Form title={t.work.addCreation} onClose={onClose} busy={busy} act={t.g.save} onSubmit={() => run(async () => {
      const m = file ? await upload<Material>('/world/me/files' + query({ work: work.id, name: file.name, title, role: kind === 'IMPROVISATION' ? 'OWN_RECORDING' : 'OTHER', perspective: kind === 'IMPROVISATION' ? 'IMPROVISE' : 'COMPOSE' }), file) : null;
      await post('/creations', { kind, title, workId: work.id, materialId: m?.id ?? null, note, knowledge: ideas }); await done(); onClose();
    })}>
      <Pills label={t.mat.kindOf} value={kind} options={Object.entries(t.creation)} onChange={setKind} />
      <Field label={t.g.title}><input required maxLength={200} value={title} onChange={e => setTitle(e.target.value)} /></Field>
      <Field label={`${t.mat.file} (${t.g.optional})`} hint={t.mat.filesHint}><input type="file" accept={accept} onChange={e => setFile(e.target.files?.[0] ?? null)} /></Field>
      <Field label={t.g.note}><textarea value={note} maxLength={4000} onChange={e => setNote(e.target.value)} /></Field>
      {world.knowledge.length > 0 && <div className="field"><span>{t.work.ideas}</span><div className="pills">{world.knowledge.map(k => <button key={k.id} type="button" className="pill" aria-pressed={ideas.includes(k.id)} onClick={() => setIdeas(l => l.includes(k.id) ? l.filter(x => x !== k.id) : [...l, k.id])}>{k.name}</button>)}</div></div>}
      {error && <p className="error" role="alert">{error}</p>}
    </Form>
  );
}

// ---------------------------------------------------------------- the journal

export function EntryForm({ world, entry, onClose, onSave }: { world: World; entry: Entry | EntryIn; onClose: () => void; onSave: (e: EntryIn) => Promise<unknown> }) {
  const t = useT(), [busy, run, error] = useAct();
  const [f, set] = useState<EntryIn>({ clientKey: entry.clientKey, workId: entry.workId ?? null, stepId: entry.stepId ?? null, kind: entry.kind ?? null, perspective: entry.perspective ?? null, at: entry.at ?? Date.now(), minutes: entry.minutes ?? 0, startBar: entry.startBar ?? null, endBar: entry.endBar ?? null, feel: entry.feel ?? null, note: entry.note ?? '', discovery: entry.discovery ?? '', correct: entry.correct ?? null, total: entry.total ?? null, private: entry.private ?? false });
  const work = world.works.find(w => w.id === f.workId), at = new Date(f.at!), local = new Date(f.at! - at.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  return (
    <Form title={'id' in entry ? t.journal.edit : t.journal.add} onClose={onClose} busy={busy} act={t.g.save} onSubmit={() => run(async () => { await onSave({ ...f, draft: false }); onClose(); })}>
      <Field label={t.bench.note} hint={t.bench.noteHint}><textarea autoFocus value={f.note} maxLength={8000} onChange={e => set({ ...f, note: e.target.value })} /></Field>
      <Field label={t.bench.discovery}><textarea value={f.discovery} maxLength={4000} style={{ minHeight: 60 }} onChange={e => set({ ...f, discovery: e.target.value })} /></Field>
      <Two>
        <Field label={t.g.work}><select value={f.workId ?? 0} onChange={e => set({ ...f, workId: Number(e.target.value) || null, stepId: null, startBar: null, endBar: null })}><option value={0} />{world.works.map(w => <option key={w.id} value={w.id}>{[w.composer, w.title].filter(Boolean).join(': ')}</option>)}</select></Field>
        <Field label={t.journal.minutes}><input type="number" inputMode="numeric" min={0} max={960} value={f.minutes || ''} onChange={e => set({ ...f, minutes: Number(e.target.value) || 0 })} /></Field>
      </Two>
      <Pills label={t.motto} value={f.perspective ?? null} options={PERSPECTIVES.map(p => [p, t.p[p], p])} onChange={p => set({ ...f, perspective: f.perspective === p ? null : p, kind: null })} />
      {work && <div className="field"><span>{t.g.where}</span><PlaceFields total={work.totalBars} from={f.startBar ?? null} to={f.endBar ?? null} onChange={(startBar, endBar) => set({ ...f, startBar, endBar })} /></div>}
      <Feels value={f.feel ?? null} onChange={feel => set({ ...f, feel })} />
      <Field label={t.journal.when}><input type="datetime-local" value={local} onChange={e => { const v = Date.parse(e.target.value); if (Number.isFinite(v)) set({ ...f, at: v }); }} /></Field>
      <Check label={t.journal.private} hint={t.journal.privateHint} value={!!f.private} onChange={v => set({ ...f, private: v })} />
      {error && <p className="error" role="alert">{error}</p>}
    </Form>
  );
}

/** Four words, never a mark. Saying nothing is an answer too. */
export function Feels({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  const t = useT();
  return <div className="field" role="group" aria-label={t.bench.feel}><span>{t.bench.feel}</span><div className="feels">{t.bench.feels.map((f, i) => <button key={f} type="button" aria-pressed={value === i + 1} onClick={() => onChange(value === i + 1 ? null : i + 1)}>{f}</button>)}</div></div>;
}
