import { useRef, useState } from 'react';
import { savePrefs } from '../App';
import { del, fileUrl, get, patch, post, query, upload } from '../api';
import { moment, useLocale, useT } from '../i18n';
import { apple, install, installed } from '../pwa';
import { A, go } from '../route';
import { flush, forget, refreshSession, refreshWorld, session, useSignal, useWorld, waiting } from '../store';
import { PERSPECTIVES, type User, type World } from '../types';
import { Check, Dialog, Field, Pills, say, useAct, useLoad } from '../ui/kit';
import { Password } from './Doors';
import { times } from './Today';

interface Device { id: string; device: string; createdAt: number; lastUsedAt: number; current: boolean }

/** "Chrome, Android" says more than a browser's full signature. */
function deviceName(s: string): string {
  const b = [['Edg/', 'Edge'], ['OPR/', 'Opera'], ['SamsungBrowser', 'Samsung Internet'], ['Firefox/', 'Firefox'], ['FxiOS', 'Firefox'], ['CriOS', 'Chrome'], ['Chrome/', 'Chrome'], ['Safari/', 'Safari']].find(([k]) => s.includes(k))?.[1];
  const o = [['iPhone', 'iPhone'], ['iPad', 'iPad'], ['Android', 'Android'], ['Windows', 'Windows'], ['Mac OS', 'Mac'], ['CrOS', 'ChromeOS'], ['Linux', 'Linux']].find(([k]) => s.includes(k))?.[1];
  return b || o ? [b, o].filter(Boolean).join(', ') : s.slice(0, 60);
}

export function Settings({ user }: { user: User }) {
  const t = useT(), l = useLocale(), s = useSignal(session)!, p = user.prefs, [busy, run] = useAct(), offer = useSignal(install), learner = user.role !== 'TEACHER';
  const [dialog, setDialog] = useState<'password' | 'erase' | null>(null), devices = useLoad(x => get<Device[]>('/me/devices', x), 'devices');
  const set = (c: Partial<typeof p>) => void run(() => savePrefs(c));
  const out = () => run(async () => { await flush(); if (waiting.value.length && !confirm(t.n.waiting(waiting.value.length))) return; await post('/logout'); await forget(); go('/', true); await refreshSession(); });
  const close = (id: string) => run(async () => { await del(`/me/devices/${id}`); devices.again(); });
  return (
    <main className="narrow">
      <div className="pagehead"><h1 className="title">{t.set.title}</h1></div>
      <div className="stack l">
        <section className="sheet stack"><h2 className="head">{t.set.look}</h2>
          <Pills label={t.set.language} value={p.locale} options={[['hu', 'Magyar'], ['en', 'English']]} onChange={locale => set({ locale })} />
          <Pills label={t.set.theme} value={p.theme} options={(['auto', 'light', 'dark'] as const).map(x => [x, t.set.themes[x]])} onChange={theme => set({ theme })} />
          <div><Check label={t.set.large} value={p.largeText} onChange={largeText => set({ largeText })} /><Check label={t.set.still} value={p.still} onChange={still => set({ still })} /></div>
        </section>
        {learner && <section className="sheet stack"><h2 className="head">{t.set.practice}</h2>
          <Pills label={t.set.daily} value={p.dailyMinutes} options={times(p.dailyMinutes, [15, 30, 45, 60, 90, 120]).map(m => [m, t.n.min(m)])} onChange={dailyMinutes => set({ dailyMinutes })} />
          <Check label={t.set.game} hint={t.set.gameHint} value={p.game} onChange={game => set({ game })} />
        </section>}
        <Me user={user} learner={learner} />
        {!installed() && <section className="sheet stack s"><h2 className="head">{t.set.install}</h2><p className="soft">{t.set.installHint}</p>{offer ? <button className="btn main" style={{ justifySelf: 'start' }} onClick={() => void offer.prompt()}>{t.set.install}</button> : <p>{apple() ? t.set.installIos : t.set.installMenu}</p>}</section>}
        <section className="sheet stack"><h2 className="head">{t.set.account}</h2><p className="soft">{user.email}</p>
          <button className="btn" style={{ justifySelf: 'start' }} onClick={() => setDialog('password')}>{t.set.password}</button>
          <div><h3 className="small strong">{t.set.devices}</h3><ul className="list">{devices.data?.map(d => <li key={d.id} className="row" style={{ padding: '8px 0' }}><span className="grow"><span style={{ display: 'block' }}>{deviceName(d.device)}</span><span className="small soft">{d.current ? t.set.thisDevice : moment(l, t, d.lastUsedAt)}</span></span>{!d.current && <button className="btn s" disabled={busy} onClick={() => close(d.id)}>{t.set.signOut}</button>}</li>)}</ul>
            {(devices.data?.length ?? 0) > 1 && <button className="linkish small" style={{ marginTop: 10 }} disabled={busy} onClick={() => close('others')}>{t.set.closeOthers}</button>}</div>
          <button className="btn" style={{ justifySelf: 'start' }} disabled={busy} onClick={out}>{t.set.signOut}</button>
        </section>
        <section className="sheet stack"><h2 className="head">{t.set.data}</h2>
          <Import />
          <div className="stack s"><a className="btn" style={{ justifySelf: 'start' }} href={fileUrl('/me/export')} download>{t.set.export}</a><p className="small soft">{t.set.exportHint}</p></div>
          <p className="small"><A href="/adatvedelem" className="linkish">{t.set.privacy}</A></p>
          <button className="btn bad" style={{ justifySelf: 'start' }} onClick={() => setDialog('erase')}>{t.set.erase}</button>
        </section>
        {!learner && <section className="sheet stack s"><h2 className="head">{t.set.ai}</h2><p>{s.ai?.on ? t.set.aiOn : t.set.aiOff}</p>{s.ai?.on && <p className="small soft num">{t.n.left(s.ai.left)}{user.admin && s.ai.monthLimitMicros > 0 && ` · $${(s.ai.monthMicros / 1e6).toFixed(2)} / $${(s.ai.monthLimitMicros / 1e6).toFixed(0)}`}</p>}</section>}
        <p className="small soft num" style={{ textAlign: 'center' }}>{t.set.version} {__VERSION__}</p>
      </div>
      {dialog === 'password' && <ChangePassword onClose={() => { setDialog(null); devices.again(); }} />}
      {dialog === 'erase' && <Erase onClose={() => setDialog(null)} />}
    </main>
  );
}

function Me({ user, learner }: { user: User; learner: boolean }) {
  const t = useT(), { world } = useWorld(), [name, setName] = useState(user.name), [busy, run] = useAct();
  return (
    <section className="sheet stack"><h2 className="head">{t.set.profile}</h2>
      <form className="stack" onSubmit={e => { e.preventDefault(); void run(async () => { const u = await patch<User>('/me', { name }); session.set({ ...session.value!, user: u }); say(t.g.saved); }); }}>
        <Field label={t.set.name}><input required maxLength={80} autoComplete="name" value={name} onChange={e => setName(e.target.value)} /></Field>
        {name.trim() !== user.name && <button className="btn main" style={{ justifySelf: 'start' }} disabled={busy}>{t.g.save}</button>}
      </form>
      {learner && world && <ProfileForm key={world.learner.id} who="me" world={world} />}
    </section>
  );
}

/** The starting point of the path: instrument, wishes, time, and how far someone is in the four fields. */
export function ProfileForm({ who, world }: { who: number | 'me'; world: World }) {
  const t = useT(), l = world.learner, [f, set] = useState({ instrument: l.instrument, aims: l.aims, weeklyMinutes: l.weeklyMinutes, standing: l.standing }), [busy, run] = useAct();
  const changed = JSON.stringify(f) !== JSON.stringify({ instrument: l.instrument, aims: l.aims, weeklyMinutes: l.weeklyMinutes, standing: l.standing });
  return (
    <form className="stack" onSubmit={e => { e.preventDefault(); void run(async () => { await patch(`/world/${who}`, f); await refreshWorld(who); say(t.g.saved); }); }}>
      <Field label={t.student.instrument}><input maxLength={80} value={f.instrument} onChange={e => set({ ...f, instrument: e.target.value })} /></Field>
      <Field label={who === 'me' ? t.student.aimsOwn : t.student.aims}><textarea maxLength={2000} value={f.aims} onChange={e => set({ ...f, aims: e.target.value })} /></Field>
      <Field label={t.student.weekly}><input type="number" inputMode="numeric" min={0} max={3000} step={5} value={f.weeklyMinutes || ''} onChange={e => set({ ...f, weeklyMinutes: Number(e.target.value) || 0 })} /></Field>
      <fieldset className="stack s"><legend className="strong small" style={{ padding: 0 }}>{who === 'me' ? t.student.standingOwn : t.student.standing}</legend><p className="small soft">{t.student.standingHint}</p>
        {PERSPECTIVES.map((p, i) => <label key={p} className={'row ' + p}><span className="tag" style={{ width: 108 }}>{t.p[p]}</span><input type="range" min={1} max={10} style={{ flex: 1, ['--at' as string]: `${((f.standing[i] || 1) - 1) / 9 * 100}%` }} value={f.standing[i] || 1} onChange={e => set({ ...f, standing: f.standing.map((x, j) => j === i ? Number(e.target.value) : x) })} /><output className="num strong" style={{ width: 24, textAlign: 'right' }}>{f.standing[i]}</output></label>)}
      </fieldset>
      {changed && <button className="btn main" style={{ justifySelf: 'start' }} disabled={busy}>{t.g.save}</button>}
    </form>
  );
}

interface Imported { works: number; updated: number; materials: number; journal: number; knowledge: number; skipped: string[] }
function Import() {
  const t = useT(), input = useRef<HTMLInputElement>(null), [part, setPart] = useState<number | null>(null), [done, setDone] = useState<Imported | null>(null), [busy, run, error] = useAct();
  return (
    <div className="stack s">
      <input ref={input} type="file" accept=".json,.zip,application/json,application/zip" className="sr" tabIndex={-1} aria-hidden="true" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void run(async () => { setPart(0); try { setDone(await upload<Imported>('/me/import' + query({ name: f.name }), f, setPart)); await refreshWorld('me'); } finally { setPart(null); } }); }} />
      <button className="btn" style={{ justifySelf: 'start' }} disabled={busy} onClick={() => input.current?.click()}>{part !== null ? `${t.mat.uploading} ${Math.round(part * 100)}%` : t.set.import}</button>
      <p className="small soft">{t.set.importHint}</p>
      {done && <div role="status"><p className="strong">{t.set.imported(done.works, done.updated, done.journal, done.materials)}</p>{done.skipped.length > 0 && <p className="small">{t.set.skipped} {done.skipped.join(', ')}</p>}</div>}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}

function ChangePassword({ onClose }: { onClose: () => void }) {
  const t = useT(), [old, setOld] = useState(''), [fresh, setFresh] = useState(''), [busy, run, error] = useAct();
  return <Dialog title={t.set.password} onClose={onClose} onSubmit={async () => { if (await run(() => post('/me/password', { old, new: fresh }))) { say(t.g.saved); onClose(); } }} footer={<button className="btn main" disabled={busy}>{t.g.save}</button>}><Password label={t.set.oldPassword} value={old} onChange={setOld} /><Password label={t.door.newPassword} value={fresh} onChange={setFresh} fresh hint={t.door.passwordHint} />{error && <p className="error" role="alert">{error}</p>}</Dialog>;
}
function Erase({ onClose }: { onClose: () => void }) {
  const t = useT(), [password, setPassword] = useState(''), [busy, run, error] = useAct();
  return <Dialog title={t.set.erase} onClose={onClose} onSubmit={() => void run(async () => { await post('/me/erase', { password }); await forget(); go('/', true); await refreshSession(); })} footer={<><button type="button" className="btn plain" onClick={onClose}>{t.g.cancel}</button><button className="btn bad" disabled={busy || !password}>{t.set.erase}</button></>}><p>{t.set.eraseText}</p><Password label={t.set.erasePassword} value={password} onChange={setPassword} />{error && <p className="error" role="alert">{error}</p>}</Dialog>;
}
