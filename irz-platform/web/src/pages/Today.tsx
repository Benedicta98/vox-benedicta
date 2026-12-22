import { useEffect, useMemo, useState } from 'react';
import { ApiError, get, patch, post, query } from '../api';
import { dayName } from '../App';
import { date, type Dict, todayDay, useLocale, useT, when, dayOf } from '../i18n';
import { A, go } from '../route';
import { pulse, session, today as loadToday, useSignal, useWorld, worldNow, type Seen } from '../store';
import { type Goal, type Message, PERSPECTIVES, type Perspective, type Plan, type PlanStep, type World } from '../types';
import { placeText } from '../ui/Bars';
import { GoalForm, WorkForm } from '../ui/forms';
import { Icon } from '../ui/Icon';
import { Busy, Dot, Empty, Pills, say, Trouble, useAct, useLoad, WorkName } from '../ui/kit';
import { Rosette } from '../ui/Rosette';

export const stepName = (t: Dict, s: { title: string; kind: string | null; perspective: Perspective }) => s.title || (s.kind ? t.kind[s.kind] : t.p[s.perspective]);
export const benchPath = (work: number, s: Partial<PlanStep> & { stepId?: number | null }) =>
  `/munka/${work}` + (s.stepId ? `?step=${s.stepId}` : query({ kind: s.kind, p: s.perspective, from: s.startBar, to: s.endBar, level: s.levelId, material: s.materialId }));

/** The usual choices, the nearest one replaced by the person's own. */
export function times(own: number, list: number[]): number[] {
  if (list.includes(own)) return list;
  const near = list.reduce((a, b) => Math.abs(b - own) < Math.abs(a - own) ? b : a);
  return list.map(m => m === near ? own : m).sort((a, b) => a - b);
}

/** Takes the app's offer up as the learner's own thread, so tomorrow it can go on from there. */
async function takeUp(t: Dict, world: World, plan: Plan, refresh: Seen & { refresh: () => Promise<void> }) {
  const first = plan.steps[0], idea = world.knowledge.find(k => k.id === plan.knowledgeId), bars = plan.steps.find(s => s.startBar !== null);
  const title = idea?.name ?? [stepName(t, first), bars ? placeText(t, bars.startBar, bars.endBar) : ''].filter(Boolean).join(', ');
  try {
    const { id } = await post<{ id: number }>('/world/me/threads', { workId: plan.workId, title, idea: idea?.description ?? '', knowledgeId: plan.knowledgeId, origin: 'SUGGESTED', steps: plan.steps.map(s => ({ ...s, title: stepName(t, s), body: s.kind ? t.kindHow[s.kind] : '' })) });
    await refresh.refresh();
    const steps = (worldNow()?.steps ?? []).filter(s => s.threadId === id).sort((a, b) => a.position - b.position);
    go(benchPath(plan.workId, { stepId: steps[0]?.id }));
  } catch (e) {
    if (!(e instanceof ApiError) || !e.offline) throw e;
    go(benchPath(plan.workId, first));
  }
}

export function Today() {
  const t = useT(), l = useLocale(), s = useSignal(session)!, seen = useWorld(), { world } = seen;
  const [minutes, setMinutes] = useState(s.user!.prefs.dailyMinutes), [leaning, setLeaning] = useState<Perspective | null>(null), [energy, setEnergy] = useState<string | null>(null), [round, setRound] = useState(0), [tune, setTune] = useState(false);
  const [adding, setAdding] = useState(false), [busy, run] = useAct();
  const stamp = world ? world.steps.reduce((m, x) => Math.max(m, x.updatedAt), 0) + ':' + world.works.length + ':' + world.threads.length + ':' + (world.days.at(-1)?.entries ?? 0) : '';
  const { data: plan, error, again } = useLoad(() => loadToday('/world/me/today' + query({ minutes, leaning, energy, round: round || null })), [minutes, leaning, energy, round, stamp].join());
  const [last, setLast] = useState(plan);
  useEffect(() => { if (plan) setLast(plan); }, [plan]);
  const shown = plan ?? last;
  if (!world) return seen.error ? <main><Trouble error={seen.error} again={seen.refresh} /></main> : <Busy />;
  const main = shown?.plans[0], played = world.days.some(d => d.day === todayDay() && d.minutes > 0);
  return (
    <main>
      <div className="pagehead"><div><p className="soft">{dayName(l)}</p><h1 className="title">{t.today.how}</h1></div></div>
      {world.works.some(w => !w.archived) ? (
        <div className="cols">
          <div className="stack l">
            <div className="stack">
              <div className="row wrap" style={{ gap: 8 }}>
                <div className="pills" role="group" aria-label={t.today.how}>{times(s.user!.prefs.dailyMinutes, [15, 30, 45, 60, 90]).map(m => <button key={m} className="pill num" aria-pressed={m === minutes} onClick={() => setMinutes(m)}>{t.n.min(m)}</button>)}</div>
                <button className="btn plain s" aria-expanded={tune} onClick={() => setTune(!tune)}><Icon name="settings" size={18} />{t.today.tune}</button>
              </div>
              {tune && <div className="stack">
                <Pills label={t.today.mood} value={leaning ?? ''} options={[['', t.today.moodAny], ...PERSPECTIVES.map((p): [string, string, string] => [p, t.p[p], p])]} onChange={v => setLeaning((v || null) as Perspective | null)} />
                <Pills label={t.today.energy} value={energy} options={Object.entries(t.today.energies)} onChange={v => setEnergy(energy === v ? null : v)} />
              </div>}
            </div>
            {!shown ? error ? <Trouble error={error} again={again} /> : <Busy /> : !main ? <Empty title={t.today.free}><p>{t.today.freeText}</p></Empty> : (
              <section className="sheet stack" style={{ opacity: plan ? 1 : 0.6 }} aria-label={t.today.main}>
                {played && <p className="small soft">{t.today.allDone}</p>}
                <PlanHead plan={main} world={world} />
                <PlanThread plan={main} world={world} />
                <div className="row wrap">
                  <button className="btn main" disabled={busy} onClick={() => run(async () => { if (main.source === 'THREAD') go(benchPath(main.workId, main.steps[0])); else await takeUp(t, world, main, seen); })}>{main.reasons.includes('UNDER_WAY') ? t.today.goOn : t.today.begin}<span className="num" style={{ opacity: .75, fontWeight: 500 }}>{t.n.min(main.minutes)}</span></button>
                  <button className="btn plain" onClick={() => setRound(round + 1)}>{t.today.another}</button>
                </div>
              </section>
            )}
            {shown?.adjust && <p className="prose">{shown.adjust === 'EASIER' ? t.today.easier : t.today.further}</p>}
            {shown && shown.plans.length > 1 && <section className="stack s"><h2 className="head">{t.today.others}</h2>
              <ul className="list">{shown.plans.slice(1).map((p, i) => {
                const w = world.works.find(x => x.id === p.workId), th = world.threads.find(x => x.id === p.threadId);
                return w && <li key={i}><button className="item" disabled={busy} onClick={() => run(async () => { if (p.source === 'THREAD') go(benchPath(p.workId, p.steps[0])); else await takeUp(t, world, p, seen); })}>
                  <Rosette lights={w.lights} size={38} /><span className="grow"><WorkName work={w} by={false} /><span className="small soft">{th ? th.title : p.steps.map(x => t.p[x.perspective]).filter((x, j, a) => a.indexOf(x) === j).join(', ')}</span></span><span className="small soft num">{t.n.min(p.minutes)}</span></button></li>;
              })}
                <li><A href="/munka/0" className="item"><span style={{ width: 38, display: 'grid', placeItems: 'center' }}><Icon name="clock" /></span><span className="grow"><span className="strong" style={{ display: 'block' }}>{t.today.free}</span><span className="small soft">{t.today.freeText}</span></span></A></li>
              </ul></section>}
          </div>
          <aside className="stack l"><Letter /><Goals world={world} who="me" refresh={seen.refresh} /><Milestones world={world} /></aside>
        </div>
      ) : <div className="stack l"><Empty title={t.today.emptyTitle} lights={[.7, .5, .4, .9]}><p>{t.today.empty}</p><button className="btn main" onClick={() => setAdding(true)}>{t.today.addWork}</button></Empty><Letter /></div>}
      {adding && <WorkForm who="me" onClose={() => setAdding(false)} done={async id => { await seen.refresh(); go(`/mu/${id}`); }} />}
    </main>
  );
}

function PlanHead({ plan, world }: { plan: Plan; world: World }) {
  const t = useT(), work = world.works.find(w => w.id === plan.workId), thread = world.threads.find(x => x.id === plan.threadId), idea = world.knowledge.find(k => k.id === plan.knowledgeId);
  if (!work) return null;
  const why = [...new Set(plan.reasons)].map(r => t.why[r]).filter(Boolean).slice(0, 3);
  return (
    <div className="stack s">
      <div className="row top" style={{ gap: 16 }}><Rosette lights={work.lights} size={58} /><A href={`/mu/${work.id}`} style={{ textDecoration: 'none' }}><WorkName work={work} big /></A></div>
      {(thread || idea) && <p><strong style={{ display: 'block' }}>{thread?.title ?? idea?.name}</strong>{(thread?.idea || idea?.description) && <span className="soft">{(thread?.idea || idea?.description || '').slice(0, 220)}</span>}</p>}
      <p className="small soft">{plan.source === 'WEAVE' && <>{t.today.woven}. </>}{why.length > 0 && <>{t.today.because}: {why.join(', ')}.</>}</p>
    </div>
  );
}

const NEXT: Record<Perspective, string> = { PLAY: 'var(--play)', COMPOSE: 'var(--compose)', IMPROVISE: 'var(--improvise)', LISTEN: 'var(--listen)' };
export const threadColour = (next?: { perspective: Perspective }) => ({ ['--next' as string]: next ? NEXT[next.perspective] : 'transparent' });

function PlanThread({ plan, world }: { plan: Plan; world: World }) {
  const t = useT();
  return (
    <ol className="thread" style={{ marginTop: 6 }}>
      {plan.steps.map((s, i) => {
        const full = world.steps.find(x => x.id === s.stepId), level = world.levels.find(x => x.id === s.levelId);
        return (
          <li key={i} className={s.perspective} style={threadColour(plan.steps[i + 1])}>
            <span className="knot"><Icon name={s.perspective} size={18} /></span>
            <span><A className="step-title" href={benchPath(plan.workId, s)}>{stepName(t, s)}</A>
              <span className="small soft num" style={{ display: 'block' }}>{[t.p[s.perspective], placeText(t, s.startBar, s.endBar), level?.name, t.n.min(s.minutes)].filter(Boolean).join(' · ')}</span>
              {(full?.body || (!full && s.kind)) && <span className="small soft" style={{ display: 'block', marginTop: 3 }}>{full ? full.body.slice(0, 200) : t.kindHow[s.kind!]}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** The teacher's latest word, on the desk like a letter. */
function Letter() {
  const t = useT(), l = useLocale(), me = useSignal(session)!.user!, p = useSignal(pulse);
  const { data } = useLoad(sig => get<Message[]>('/world/me/messages', sig), 'letter' + p.latest);
  const m = data?.filter(x => x.authorId !== me.id).sort((a, b) => b.createdAt - a.createdAt)[0];
  if (!m) return null;
  return (
    <section className="stack s"><h2 className="head">{t.today.letter}</h2>
      <A href="/tanarom" className="bubble" style={{ textDecoration: 'none', maxWidth: 'none' }}>
        <span className="small soft">{when(l, t, dayOf(m.createdAt))}{m.workTitle && `, ${m.workTitle}`}{m.startBar !== null && `, ${placeText(t, m.startBar, m.endBar)}`}</span>
        {m.body && <span>{m.body.length > 240 ? m.body.slice(0, 240) + '…' : m.body}</span>}{m.hasAudio && <span className="tag"><Icon name="mic" size={16} />{t.talk.voice}</span>}
      </A>
    </section>
  );
}

export function Goals({ world, who, refresh }: { world: World; who: number | 'me'; refresh: () => Promise<unknown> }) {
  const t = useT(), l = useLocale(), [form, setForm] = useState<Goal | true | null>(null), [busy, run] = useAct(), [old, setOld] = useState(false), me = useSignal(session)!.user!;
  const open = world.goals.filter(g => g.status === 'OPEN'), closed = world.goals.filter(g => g.status !== 'OPEN');
  const close = (g: Goal, status: string) => run(async () => { await patch(`/goals/${g.id}`, { status }); await refresh(); if (status !== 'OPEN') say(status === 'DONE' ? t.goal.reached : t.goal.letGo, { label: t.g.undo, run: () => void close(g, 'OPEN') }); });
  return (
    <section className="stack s">
      <div className="row"><h2 className="head grow">{who === 'me' ? t.today.goals : t.goal.theirs}</h2><button className="btn plain s" onClick={() => setForm(true)}><Icon name="plus" size={18} />{t.today.addGoal}</button></div>
      {open.length === 0 && <p className="soft small">{t.goal.empty}</p>}
      {(['DAY', 'WEEK', 'LONG'] as const).map(span => { const list = open.filter(g => g.span === span); return list.length > 0 && (
        <div key={span}><h3 className="small soft">{t.goal.spans[span]}</h3>
          <ul>{list.map(g => { const w = world.works.find(x => x.id === g.workId); return (
            <li key={g.id} className="row top" style={{ padding: '4px 0' }}>
              <button className="ib" disabled={busy} aria-label={`${t.goal.reached}: ${g.title}`} onClick={() => close(g, 'DONE')}><span style={{ width: 22, height: 22, borderRadius: 6, border: '2px solid var(--line-2)' }} /></button>
              <button className="grow" style={{ paddingTop: 9 }} onClick={() => setForm(g)}><span style={{ display: 'block' }}>{g.title}</span><span className="small soft">{[w?.title, g.targetDay && date(l, g.targetDay), g.createdBy !== me.id && who === 'me' && t.goal.from].filter(Boolean).join(', ')}</span></button>
              <button className="btn plain s" disabled={busy} onClick={() => close(g, 'LET_GO')}>{t.goal.letGo}</button>
            </li>); })}</ul></div>); })}
      {closed.length > 0 && <><button className="linkish small" style={{ justifySelf: 'start' }} aria-expanded={old} onClick={() => setOld(!old)}>{t.goal.closed} ({closed.length})</button>{old && <ul className="small stack s">{closed.map(g => <li key={g.id} className="row"><Icon name={g.status === 'DONE' ? 'check' : 'minus'} size={16} /><span className="soft">{g.title}</span></li>)}</ul>}</>}
      {form && <GoalForm who={who} world={world} goal={form === true ? undefined : form} onClose={() => setForm(null)} done={refresh} />}
    </section>
  );
}

/** Only for those who asked for it; nothing here can be lost, broken or compared. */
export function Milestones({ world }: { world: World }) {
  const t = useT(), on = useSignal(session)!.user!.prefs.game;
  const list = useMemo(() => world.milestones.filter(m => m.count > 0), [world]);
  if (!on || !list.length) return null;
  return <section className="stack s"><h2 className="head">{t.set.game}</h2><ul className="stack s">{list.map(m => <li key={m.key} className="row base"><strong className="num" style={{ minWidth: 26, font: '400 1.35rem/1 var(--serif)' }}>{m.count}</strong><span>{t.mile[m.key]}</span></li>)}</ul></section>;
}
export { Dot };
