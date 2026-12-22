import { useRef, useState } from 'react';
import { del, fileUrl, get, patch, post, query, upload } from '../api';
import { useT } from '../i18n';
import { A, back, go, usePlace } from '../route';
import { useWorld } from '../store';
import { type Advice, DIMENSIONS, type Dimension, type Entry, KINDS, type Level, type PackageInfo, type Perspective, PERSPECTIVES, type Work, type World } from '../types';
import { Bars, BarsLegend, keepPlace, type Place, placeOf, placeText } from '../ui/Bars';
import { EntryRow } from '../ui/entry';
import { CreationForm, IdeaForm, LevelForm, MaterialForm, SectionForm, ThreadForm, WorkForm, type Who } from '../ui/forms';
import { HandForm } from '../ui/hand';
import { Icon } from '../ui/Icon';
import { Busy, Dialog, LightsText, say, Sure, Tabs, Trouble, useAct, useLoad, WorkName } from '../ui/kit';
import { isScore, MaterialRow } from '../ui/materials';
import { Rosette } from '../ui/Rosette';
import { ThreadCard } from '../ui/threads';

type Open = 'edit' | 'delete' | 'thread' | 'material' | 'level' | 'section' | 'idea' | 'creation' | 'advice' | 'hand' | 'package' | null;

export function WorkPage({ who, id, teacher }: { who: Who; id: number; teacher: boolean }) {
  const seen = useWorld(who), work = seen.world?.works.find(w => w.id === id);
  const home = who !== 'me' ? `/tanitvany/${who}` : teacher ? '/konyvtar' : '/muvek';
  if (!seen.world || (!work && seen.stale && !seen.error)) return seen.error ? <main><Trouble error={seen.error} again={seen.refresh} /></main> : <Busy />;
  if (!work) return <Missing home={home} />;
  return <Inner key={id} who={who} work={work} world={seen.world} teacher={teacher} home={home} refresh={seen.refresh} />;
}
function Missing({ home }: { home: string }) { const t = useT(); return <main className="narrow"><div className="empty"><p>{t.err.not_found}</p><A href={home} className="btn">{t.g.back}</A></div></main>; }

interface Ctx { who: Who; work: Work; world: World; teacher: boolean; refresh: () => Promise<void>; place: Place | null; open: (o: Open) => void }

function Inner({ who, work, world, teacher, home, refresh }: { who: Who; work: Work; world: World; teacher: boolean; home: string; refresh: () => Promise<void> }) {
  const t = useT(), q = usePlace().query, [place, setPlaceState] = useState<Place | null>(placeOf(work.id)), [open, setOpen] = useState<Open>(null), [busy, run] = useAct(), [menu, setMenu] = useState(false);
  const tab = (q.get('nezet') ?? 'all') as Perspective | 'all', setTab = (v: string) => go(`${home === '/konyvtar' || home === '/muvek' ? '' : home}/mu/${work.id}` + (v === 'all' ? '' : `?nezet=${v}`), true);
  const setPlace = (p: Place | null) => { keepPlace(work.id, p); setPlaceState(p); };
  const sections = world.sections.filter(s => s.workId === work.id), library = teacher && who === 'me';
  const ctx: Ctx = { who, work, world, teacher, refresh, place, open: setOpen }, close = () => setOpen(null), common = { who, world, work, onClose: close, done: refresh, place };
  const bench = `/munka/${work.id}` + query({ from: place?.from, to: place?.to, who: who === 'me' ? null : who });
  const mark = (state: number) => run(async () => { await post(`/works/${work.id}/bars`, { from: place?.from ?? 0, to: place?.to ?? work.totalBars - 1, state }); await refresh(); });
  const act = (f: () => void) => () => { setMenu(false); f(); };
  return (
    <main>
      <button className="btn plain s" style={{ marginLeft: -10, marginBottom: 8 }} onClick={() => back(home)}><Icon name="back" size={18} />{t.g.back}</button>
      <header className="row wrap" style={{ gap: 22, marginBottom: 26 }}>
        <Rosette lights={work.lights} size={112} active={tab === 'all' ? null : tab} onPick={p => setTab(tab === p ? 'all' : p)} names={t.p} label={LightsText(t, work.lights)} />
        <div className="grow stack s" style={{ flexBasis: 260 }}>
          <h1><WorkName work={work} big /></h1>
          <p className="small soft">{[work.catalogue, work.keyName, t.n.bars(work.totalBars), work.era && t.era[work.era], !library && t.phase[work.phase]].filter(Boolean).join(' · ')}</p>
          <div className="row wrap">
            <A href={bench} className="btn main"><Icon name="play" size={18} />{t.work.practise}</A>
            {library ? <button className="btn" onClick={() => setOpen('hand')}>{t.work.fromLibrary}</button> : !teacher && <A className="btn" href={'/tanarom' + query({ work: work.id, from: place?.from, to: place?.to, kerdes: 1 })}>{t.work.askHere}</A>}
            {teacher && who !== 'me' && <A className="btn" href={`/tanitvany/${who}` + query({ ful: 'talk', work: work.id, from: place?.from, to: place?.to })}>{t.talk.write.replace('…', '')}</A>}
            <button className="ib" aria-pressed={work.favorite} aria-label={t.workForm.favorite} disabled={busy} onClick={() => run(async () => { await patch(`/works/${work.id}`, { favorite: !work.favorite }); await refresh(); })}><Icon name="star" /></button>
            <span style={{ position: 'relative' }}><button className="ib" aria-expanded={menu} aria-label={t.g.more} onClick={() => setMenu(!menu)}><Icon name="more" /></button>
              {menu && <span className="sheet" style={{ position: 'absolute', zIndex: 9, right: 0, top: 48, padding: 6, display: 'grid', width: 230 }} onKeyDown={e => { if (e.key === 'Escape') setMenu(false); }}>
                <button className="btn plain" autoFocus style={{ justifyContent: 'start' }} onClick={act(() => setOpen('edit'))}>{t.workForm.edit}</button>
                <button className="btn plain" style={{ justifyContent: 'start' }} onClick={act(() => run(async () => { await patch(`/works/${work.id}`, { archived: !work.archived }); await refresh(); say(t.g.saved); }))}>{work.archived ? t.workForm.unarchive : t.workForm.archive}</button>
                {teacher && <button className="btn plain" style={{ justifyContent: 'start' }} onClick={act(() => setOpen('package'))}>{t.mat.package}</button>}
                <button className="btn plain bad" style={{ justifyContent: 'start' }} onClick={act(() => setOpen('delete'))}>{t.g.remove}</button>
              </span>}</span>
          </div>
          {work.sourceUrl && <a className="linkish small" style={{ justifySelf: 'start' }} href={work.sourceUrl} target="_blank" rel="noreferrer noopener">{new URL(work.sourceUrl).hostname}</a>}
        </div>
      </header>

      <section className="stack" style={{ marginBottom: 30 }} aria-label={(who === 'me' ? t.work.place : t.work.placeTheirs)}>
        <div className="row wrap base"><h2 className="head">{who === 'me' ? t.work.place : t.work.placeTheirs}</h2><span className="num c strong" aria-live="polite">{place ? placeText(t, place.from, place.to) : t.work.whole}</span>{place && <button className="linkish small" onClick={() => setPlace(null)}>{t.work.whole}</button>}</div>
        <Bars work={work} sections={sections} place={place} onPlace={setPlace} plain={library} />
        {!library && (place ? <div className="stack s"><span className="small soft">{t.work.mark}</span><div className="pills">{t.barState.map((s, i) => <button key={s} className="pill" disabled={busy} onClick={() => mark(i)}><i className="dot" style={{ background: i ? `color-mix(in srgb, var(--play) ${[0, 28, 52, 78, 100][i]}%, var(--well))` : 'var(--well)', border: i ? 0 : '1px solid var(--line-2)' }} />{s}</button>)}</div></div> : <BarsLegend />)}
        <div className="row wrap"><p className="small soft grow">{t.work.placeHelp}</p><button className="btn plain s" onClick={() => setOpen('section')}><Icon name="plus" size={17} />{t.work.addSection}</button></div>
        {sections.length > 0 && place && sections.some(s => s.startBar === place.from && s.endBar === place.to) && <button className="linkish small" style={{ justifySelf: 'start' }} disabled={busy} onClick={() => run(async () => { await del(`/sections/${sections.find(s => s.startBar === place.from && s.endBar === place.to)!.id}`); await refresh(); })}>{t.g.remove}: {sections.find(s => s.startBar === place.from && s.endBar === place.to)!.name}</button>}
      </section>

      <Tabs label={t.motto} value={tab} tabs={[['all', t.work.overview], ...PERSPECTIVES.map((p): [Perspective, React.ReactNode, string] => [p, <><i className="dot" />{t.p[p]}</>, p])]} onChange={setTab} />
      {tab === 'all' ? <Overview {...ctx} /> : <View key={tab} p={tab} {...ctx} />}

      {open === 'edit' && <WorkForm who={who} work={work} onClose={close} done={refresh} />}
      {open === 'delete' && <Sure title={work.title} text={t.workForm.deleteAsk} act={t.g.remove} onClose={close} onYes={async () => { await del(`/works/${work.id}`); go(home, true); await refresh(); }} />}
      {open === 'thread' && <ThreadForm {...common} />}{open === 'material' && <MaterialForm {...common} />}{open === 'level' && <LevelForm {...common} />}{open === 'section' && <SectionForm {...common} />}
      {open === 'idea' && <IdeaForm {...common} />}{open === 'creation' && <CreationForm {...common} />}{open === 'advice' && <AdviceDialog {...ctx} onClose={close} />}
      {open === 'hand' && <HandForm work={work} world={world} onClose={close} />}{open === 'package' && <PackageForm work={work} onClose={close} done={refresh} />}
    </main>
  );
}

const Head = ({ title, add, onAdd, text }: { title: string; add?: string; onAdd?: () => void; text?: string }) => <div className="stack s" style={{ gap: 2 }}><div className="row wrap"><h2 className="head grow">{title}</h2>{add && <button className="btn plain s" onClick={onAdd}><Icon name="plus" size={17} />{add}</button>}</div>{text && <p className="small soft prose">{text}</p>}</div>;

function Overview(c: Ctx) {
  const t = useT(), { world, work, teacher, who, open } = c, threads = world.threads.filter(x => x.workId === work.id).sort((a, b) => a.position - b.position);
  const [old, setOld] = useState(false), active = threads.filter(x => x.status === 'OPEN'), other = threads.filter(x => x.status !== 'OPEN');
  return (
    <div className="cols">
      <div className="stack l">
        <section className="stack"><Head title={t.work.threads} add={teacher ? t.work.newThread : t.work.ownThread} onAdd={() => open('thread')} />
          {active.length === 0 && <p className="soft prose">{t.work.noThreads}</p>}
          {active.map(x => <ThreadCard key={x.id} thread={x} {...c} />)}
          {other.length > 0 && <><button className="linkish small" style={{ justifySelf: 'start' }} aria-expanded={old} onClick={() => setOld(!old)}>{[other.some(x => x.status === 'DONE') && t.work.doneThreads, other.some(x => x.status === 'RESTING') && t.work.resting].filter(Boolean).join(', ')} ({other.length})</button>{old && other.map(x => <ThreadCard key={x.id} thread={x} {...c} />)}</>}
        </section>
        <Path {...c} />
        {!(teacher && who === 'me') && <History {...c} />}
      </div>
      <div className="stack l">{work.note && <p className="prose" style={{ fontFamily: 'var(--serif)', fontSize: '1.1rem' }}>{work.note}</p>}<Materials {...c} list={world.materials.filter(m => m.workId === work.id)} /><Ideas {...c} />{!teacher && <Creations {...c} />}</div>
    </div>
  );
}

/** From the bare frame to the original: as many stations as this person needs with this work. */
function Path(c: Ctx) {
  const t = useT(), { world, work, who, place, refresh, open } = c, levels = world.levels.filter(l => l.workId === work.id).sort((a, b) => a.position - b.position);
  const [edit, setEdit] = useState<Level | null>(null), [gone, setGone] = useState<Level | null>(null);
  const score = (level: number | null) => world.materials.find(m => m.workId === work.id && m.levelId === level && isScore(m) && (level !== null || m.role === 'ORIGINAL_SCORE'));
  const to = (level: number | null) => `/munka/${work.id}` + query({ level, from: place?.from, to: place?.to, material: score(level)?.id, who: who === 'me' ? null : who });
  return (
    <section className="stack">
      <div className="stack s" style={{ gap: 2 }}><div className="row wrap"><h2 className="head grow">{t.work.path}</h2><button className="btn plain s" onClick={() => open('advice')}>{t.work.suggest}</button><button className="btn plain s" onClick={() => open('level')}><Icon name="plus" size={17} />{t.work.addLevel}</button></div><p className="small soft prose">{t.work.pathText}</p></div>
      <ol className="list">
        {levels.map((l, i) => <li key={l.id} className="row" style={{ gap: 0 }}><A href={to(l.id)} className="item grow"><Steps n={i + 1} of={levels.length + 1} /><span className="grow"><span className="strong" style={{ display: 'block' }}>{l.name}</span><span className="small soft">{l.description}</span></span>{score(l.id) && <Icon name="file" size={18} />}</A><button className="ib" aria-label={`${t.g.edit}: ${l.name}`} onClick={() => setEdit(l)}><Icon name="edit" size={18} /></button><button className="ib" aria-label={`${t.g.remove}: ${l.name}`} onClick={() => setGone(l)}><Icon name="trash" size={18} /></button></li>)}
        <li><A href={to(null)} className="item"><Steps n={levels.length + 1} of={levels.length + 1} /><span className="grow strong">{t.work.original}</span>{score(null) && <Icon name="file" size={18} />}</A></li>
      </ol>
      {edit && <LevelForm work={work} level={edit} onClose={() => setEdit(null)} done={refresh} />}
      {gone && <Sure title={gone.name} text={t.mat.deleteAsk} act={t.g.remove} onClose={() => setGone(null)} onYes={async () => { await del(`/levels/${gone.id}`); await refresh(); }} />}
    </section>
  );
}
/** Staves filling up: how much of the original's text a level holds. */
const Steps = ({ n, of }: { n: number; of: number }) => <svg width="34" height="30" viewBox="0 0 34 30" aria-hidden="true">{[5, 10, 15, 20, 25].map((y, i) => <line key={y} x1="1" x2="33" y1={y} y2={y} stroke={i < Math.max(1, Math.round((n / of) * 5)) ? 'var(--ink)' : 'var(--line)'} strokeWidth="1.8" />)}</svg>;

function AdviceDialog({ work, world, refresh, onClose }: Ctx & { onClose: () => void }) {
  const t = useT(), { data, error, again } = useLoad(s => get<Advice>(`/works/${work.id}/advice`, s), 'advice' + work.id), [busy, run] = useAct(), [off, setOff] = useState<string[]>([]);
  const have = new Set(world.levels.filter(l => l.workId === work.id).map(l => l.name)), fresh = data?.levels.filter(l => !have.has(t.level[l.kind])) ?? [];
  const source = data?.measured ? t.work.measured : data?.guessed ? t.work.guessed : t.work.byHand;
  return (
    <Dialog title={t.work.suggestTitle} onClose={onClose} footer={fresh.length > 0 && <button className="btn main" disabled={busy || off.length === fresh.length} onClick={async () => { if (await run(async () => { await post(`/works/${work.id}/levels`, { levels: fresh.filter(l => !off.includes(l.kind)).map(l => ({ name: t.level[l.kind], description: t.levelHow[l.kind] })) }); await refresh(); })) onClose(); }}>{t.work.useSuggest}</button>}>
      {error ? <Trouble error={error} again={again} /> : !data ? <Busy /> : <>
        <dl style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 18px' }}>
          <dt className="soft">{t.work.complexity}</dt><dd><strong className="num">{data.complexity.toFixed(1)}</strong> / 10 <span className="soft small">({source})</span></dd>
          <dt className="soft">{t.work.standing}</dt><dd><strong className="num">{data.standing.toFixed(1)}</strong> / 10</dd>
          <dt className="soft">{t.work.bite}</dt><dd><strong className="num">{t.n.bars(data.bars)}</strong></dd>
        </dl>
        {fresh.length === 0 ? <p>{t.work.suggestNone}</p> : <ul className="stack s">{fresh.map(l => <li key={l.kind}><label className="check"><input type="checkbox" checked={!off.includes(l.kind)} onChange={() => setOff(o => o.includes(l.kind) ? o.filter(x => x !== l.kind) : [...o, l.kind])} /><span><span className="strong">{t.level[l.kind]}</span><small>{t.levelHow[l.kind]} ({t.levelWhy[l.reason]})</small></span></label></li>)}</ul>}
      </>}
    </Dialog>
  );
}

function Materials({ world, work, who, place, refresh, open, list }: Ctx & { list: World['materials'] }) {
  const t = useT();
  return <section className="stack s"><Head title={t.work.materials} add={t.work.addMaterial} onAdd={() => open('material')} />{list.length ? <ul className="list">{list.map(m => <MaterialRow key={m.id} m={m} world={world} who={who} place={place} refresh={refresh} />)}</ul> : <p className="soft small">{t.work.noMaterials}</p>}<span className="sr">{work.title}</span></section>;
}

function Ideas({ world, work, who, teacher, refresh, open }: Ctx) {
  const t = useT(), base = who === 'me' ? '/mu' : `/tanitvany/${who}/mu`, [busy, run] = useAct();
  const links = world.links.filter(l => l.workId === work.id), ids = [...new Set(links.map(l => l.knowledgeId))];
  return (
    <section className="stack s"><Head title={t.work.ideas} add={t.work.addIdea} onAdd={() => open('idea')} />
      {ids.length === 0 ? <p className="soft small prose">{t.work.noIdeas}</p> : <ul className="list">{ids.map(id => {
        const k = world.knowledge.find(x => x.id === id), here = links.filter(l => l.knowledgeId === id), also = [...new Set(world.links.filter(l => l.knowledgeId === id && l.workId && l.workId !== work.id).map(l => l.workId!))];
        return k && <li key={id} className="row top" style={{ padding: '12px 0' }}><div className="grow stack s" style={{ gap: 3 }}>
          <span className="strong">{k.name}</span>{k.pattern && <span style={{ fontFamily: 'var(--serif)' }}>{k.pattern}</span>}
          <span className="small soft">{[t.know[k.type], !teacher || who !== 'me' ? t.knowState[k.state] : '', ...here.map(l => [placeText(t, l.startBar, l.endBar), l.note].filter(Boolean).join(': '))].filter(Boolean).join(' · ')}</span>
          {k.description && <span className="small">{k.description}</span>}
          {also.length > 0 && <span className="small">{t.work.alsoIn} {also.map((w, i) => <span key={w}>{i > 0 && ', '}<A className="linkish" href={`${base}/${w}`}>{world.works.find(x => x.id === w)?.title}</A></span>)}</span>}
        </div><button className="ib" disabled={busy} aria-label={`${t.g.remove}: ${k.name}`} onClick={() => run(async () => { for (const l of here) await del(`/links/${l.id}`); if (!also.length && here.length === world.links.filter(l => l.knowledgeId === id).length) await del(`/knowledge/${id}`); await refresh(); })}><Icon name="trash" size={18} /></button></li>;
      })}</ul>}
    </section>
  );
}

function Creations({ world, work, open, refresh }: Ctx) {
  const t = useT(), list = world.creations.filter(c => c.workId === work.id), [busy, run] = useAct();
  return <section className="stack s"><Head title={t.work.creations} add={t.g.add} onAdd={() => open('creation')} />{list.length > 0 && <ul className="list">{list.map(c => { const m = world.materials.find(x => x.id === c.materialId); return <li key={c.id} className="row" style={{ padding: '10px 0' }}><div className="grow"><span className="work-name">{c.title}</span><span className="small soft" style={{ display: 'block' }}>{t.creation[c.kind]}</span>{c.note && <p className="small">{c.note}</p>}{m?.format === 'AUDIO' && <audio controls preload="none" src={fileUrl(`/materials/${m.id}/file`)} style={{ width: '100%', height: 38, marginTop: 6 }} />}</div><button className="ib" disabled={busy} aria-label={`${t.g.remove}: ${c.title}`} onClick={() => run(async () => { await del(`/creations/${c.id}`); await refresh(); })}><Icon name="trash" size={18} /></button></li>; })}</ul>}</section>;
}

function History({ who, work, world, teacher }: Ctx) {
  const t = useT(), stamp = world.days.at(-1)?.entries ?? 0, { data, again } = useLoad(s => get<Entry[]>(`/world/${who}/journal?work=${work.id}`, s), `history${who}/${work.id}/${stamp}`), [all, setAll] = useState(false);
  if (!data?.length) return null;
  return <section className="stack s"><h2 className="head">{t.work.history}</h2><ul className="list">{data.slice(0, all ? 100 : 4).map(e => <li key={e.id}><EntryRow entry={e} world={world} own={!teacher} workBase="/mu" hideWork onChange={again} /></li>)}</ul>{data.length > 4 && !all && <button className="linkish small" style={{ justifySelf: 'start' }} onClick={() => setAll(true)}>{t.g.more}</button>}</section>;
}

// ---------------------------------------------------------------- one view of the work

function View({ p, ...c }: Ctx & { p: Perspective }) {
  const t = useT(), { world, work, teacher, who, place } = c, library = teacher && who === 'me';
  const threads = world.threads.filter(x => x.workId === work.id && x.status === 'OPEN' && world.steps.some(s => s.threadId === x.id && s.perspective === p));
  return (
    <div className={'cols ' + p}>
      <div className="stack l">
        <p className="prose" style={{ font: '400 1.2rem/1.4 var(--serif)' }}>{t.pLong[p]}</p>
        {threads.length > 0 && <section className="stack"><h2 className="head">{t.work.threads}</h2>{threads.map(x => <ThreadCard key={x.id} thread={x} {...c} only={p} />)}</section>}
        {!teacher && <section className="stack s"><h2 className="head">{t.work.start} <span className="soft num" style={{ fontWeight: 500 }}>{place ? placeText(t, place.from, place.to) : t.work.whole}</span></h2>
          <ul className="list">{KINDS[p].map(k => <li key={k}><A className="item" href={`/munka/${work.id}` + query({ kind: k, p, from: place?.from, to: place?.to })}><span className="grow"><span className="strong" style={{ display: 'block' }}>{t.kind[k]}</span><span className="small soft">{t.kindHow[k]}</span></span><Icon name="next" size={18} /></A></li>)}</ul></section>}
        {p === 'PLAY' && <Path {...c} />}{p === 'LISTEN' && <Ideas {...c} />}{p === 'COMPOSE' && !teacher && <Creations {...c} />}
      </div>
      <div className="stack l">{!library && <Views p={p} {...c} />}<Materials {...c} list={world.materials.filter(m => m.workId === work.id && m.perspective === p)} /></div>
    </div>
  );
}

/** Where someone stands, said by themselves, heard by the teacher, measured by the app; side by side, never averaged into a mark. */
function Views({ p, work, teacher, refresh }: Ctx & { p: Perspective }) {
  const t = useT(), [busy, run] = useAct();
  const say1 = (dimension: string, stage: number) => run(async () => { await post(`/works/${work.id}/evidence`, { dimension, stage }); await refresh(); });
  return (
    <section className={'stack ' + p}><div><h2 className="head">{teacher ? t.work.teacherViews : t.work.views}</h2><p className="small soft">{t.work.viewsHelp}</p></div>
      {(DIMENSIONS[p] as readonly string[]).map(d => {
        const x: Dimension | undefined = work.dimensions.find(y => y.dimension === d), own = teacher ? x?.teacher : x?.self;
        const rows: [string, number | null | undefined, boolean][] = [[teacher ? t.source.SELF : t.source.TEACHER, teacher ? x?.self : x?.teacher, false], [t.source.RECORDED, x?.recorded, false], ...(own || x?.teacher || x?.recorded || x?.self ? [] : [[t.source.ESTIMATE, x?.estimate, true] as [string, number | null | undefined, boolean]])];
        return (
          <div key={d} className="stack s" style={{ gap: 6 }}>
            <div><strong>{t.dim[d]}</strong><span className="small soft" style={{ display: 'block' }}>{t.dimQ[d]}</span></div>
            <div className="stages" role="group" aria-label={t.dim[d]}>{[1, 2, 3, 4].map(n => <button key={n} disabled={busy} aria-pressed={own === n} onClick={() => say1(d, n)}>{t.stage[n]}</button>)}</div>
            {rows.filter(r => r[1]).map(([name, n, est]) => <div key={name} className="row small soft"><span className={'meter' + (est ? ' est' : '')}>{[1, 2, 3, 4].map(i => <i key={i} className={i <= n! ? 'on' : ''} />)}</span>{t.stage[n!]}, {name}</div>)}
            {x?.differs && <p className="small">{t.work.differs}</p>}
          </div>);
      })}
    </section>
  );
}

// ---------------------------------------------------------------- the teacher's IRZ package

function PackageForm({ work, onClose, done }: { work: Work; onClose: () => void; done: () => Promise<unknown> }) {
  const t = useT(), [file, setFile] = useState<File | null>(null), [info, setInfo] = useState<PackageInfo | null>(null), [busy, run, error] = useAct(), input = useRef<HTMLInputElement>(null);
  const path = (commit: boolean) => `/works/${work.id}/package` + query({ name: file?.name ?? 'csomag.zip', commit });
  const row = (name: string, l: string[]) => l.length > 0 && <div><strong>{name} ({l.length})</strong><p className="small soft">{l.join(', ')}</p></div>;
  return (
    <Dialog title={t.mat.package} onClose={onClose} footer={info && <button className="btn main" disabled={busy} onClick={async () => { if (await run(async () => { await upload(path(true), file!); await done(); say(t.g.saved); })) onClose(); }}>{t.mat.packageIn}</button>}>
      <p>{t.mat.packageText}</p>
      <input ref={input} type="file" accept=".zip,.json,.irz" onChange={e => { const f = e.target.files?.[0] ?? null; setFile(f); setInfo(null); if (f) void run(async () => setInfo(await upload<PackageInfo>(`/works/${work.id}/package` + query({ name: f.name }), f))); }} />
      {busy && !info && <Busy />}{error && <p className="error" role="alert">{error}</p>}
      {info && <div className="stack">{(info.title || info.composer) && <p className="work-name">{[info.composer, info.title].filter(Boolean).join(': ')}</p>}{row(t.work.sections, info.sections)}{row(t.hand.levels, info.levels)}{row(t.hand.materials, info.materials)}{row(t.work.ideas, info.knowledge)}</div>}
    </Dialog>
  );
}
