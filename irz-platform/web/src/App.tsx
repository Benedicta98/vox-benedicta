import { Component, lazy, type ReactNode, Suspense, useEffect, useState } from 'react';
import { ApiError, patch } from './api';
import { todayDay, useT } from './i18n';
import { Join, Login, Privacy, Setup } from './pages/Doors';
import { Welcome } from './pages/Welcome';
import { applyUpdate, update } from './pwa';
import { A, go, usePlace } from './route';
import { online, pulse, refreshSession, session, startUpkeep, useSignal, waiting } from './store';
import type { Prefs, User } from './types';
import { Icon } from './ui/Icon';
import { Busy, say, Toasts, Trouble } from './ui/kit';
import { Rosette } from './ui/Rosette';
import { Journal } from './pages/Journal';
import { Settings } from './pages/Settings';
import { StudentTalk } from './pages/Talk';
import { Today } from './pages/Today';
import { WorkPage } from './pages/Work';
import { Works } from './pages/Works';

const Bench = lazy(() => import('./pages/Bench'));
const Teacher = lazy(() => import('./pages/Teacher'));

/** What the person chose about the look belongs to the whole page. */
function applyLook(p: Prefs | undefined) {
  const dark = p?.theme === 'dark' || ((p?.theme ?? 'auto') === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  const h = document.documentElement;
  h.dataset.theme = dark ? 'dark' : 'light';
  h.classList.toggle('large', !!p?.largeText); h.classList.toggle('still', !!p?.still);
  if (p) h.lang = p.locale;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#0d1521' : '#eef1f5');
}

export async function savePrefs(change: Partial<Prefs>) {
  const s = session.value!, before = s.user!;
  const show = (user: User) => session.set({ ...session.value!, user });
  show({ ...before, prefs: { ...before.prefs, ...change } });
  try { show(await patch<User>('/me', { prefs: { ...before.prefs, ...change } })); } catch (e) { show(before); throw e; }
}

class Guard extends Component<{ children: ReactNode; trouble: (again: () => void) => ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  componentDidCatch(e: unknown) { console.error(e); }
  render() { return this.state.broken ? this.props.trouble(() => location.reload()) : this.props.children; }
}

export function App() {
  const s = useSignal(session), place = usePlace();
  const [error, setError] = useState<ApiError | null>(null);
  const start = () => { setError(null); refreshSession().catch(e => setError(e instanceof ApiError ? e : new ApiError(0, 'server_error'))); };
  useEffect(start, []);
  const prefs = s?.user?.prefs;
  useEffect(() => {
    applyLook(prefs);
    const m = matchMedia('(prefers-color-scheme: dark)'), f = () => applyLook(prefs);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, [prefs]);
  const id = s?.user?.id;
  useEffect(() => id ? startUpkeep() : undefined, [id]);

  let page: ReactNode;
  const first = place.path[0] ?? '';
  if (error) page = <main className="narrow"><Trouble error={error} again={start} /></main>;
  else if (!s) page = <Busy patient />;
  else if (first === 'adatvedelem') page = <Privacy session={s} />;
  else if (first === 'csatlakozas') page = <Join session={s} />;
  else if (!s.user) page = s.setup ? <Setup /> : <Login />;
  else if (first === 'belepes') page = <Home />;
  else if (!s.user.prefs.welcomed) page = <Welcome user={s.user} />;
  else page = <Inside user={s.user} />;
  return <><Guard key={place.full} trouble={again => <main className="narrow"><Trouble error={new ApiError(0, 'unknown')} again={again} /></main>}>{page}</Guard><Toasts /></>;
}

/** The address for signing in has nothing to say to those already inside. */
function Home() { useEffect(() => go('/', true), []); return <Busy />; }

function Inside({ user }: { user: User }) {
  const place = usePlace(), [first = '', second, third, fourth] = place.path;
  const teacher = user.role === 'TEACHER';
  let page: ReactNode, tab = first;
  if (first === 'munka') return <Suspense fallback={<Busy />}><Bench key={second ?? 'free'} workId={Number(second) || null} /></Suspense>;
  if (first === 'beallitasok') page = <Settings user={user} />;
  else if (teacher) {
    const Shown = Teacher;
    if (first === 'tanitvany' && third === 'mu') page = <WorkPage key={second + '/' + fourth} who={Number(second)} id={Number(fourth)} teacher />;
    else if (first === 'mu') { page = <WorkPage key={second} who="me" id={Number(second)} teacher />; tab = 'konyvtar'; }
    else page = <Shown first={first} id={Number(second)} />;
    if (tab === 'tanitvany') tab = 'tanitvanyok';
  } else {
    if (first === 'muvek') page = <Works />;
    else if (first === 'mu') { page = <WorkPage key={second} who="me" id={Number(second)} teacher={false} />; tab = 'muvek'; }
    else if (first === 'naplo') page = <Journal />;
    else if (first === 'tanarom') page = <StudentTalk />;
    else if (first === '') page = <Today />;
    else page = <main className="narrow"><Trouble error={new ApiError(404, 'not_found')} again={() => go('/')} /></main>;
  }
  return <div className="app"><Nav tab={tab} teacher={teacher} /><div><Notices /><Suspense fallback={<Busy />}>{page}</Suspense></div></div>;
}

function Nav({ tab, teacher }: { tab: string; teacher: boolean }) {
  const t = useT(), p = useSignal(pulse);
  const items: [string, string, string, number?][] = teacher
    ? [['', 'desk', t.nav.desk, p.questions || p.unread], ['tanitvanyok', 'people', t.nav.students], ['konyvtar', 'library', t.nav.library], ['beallitasok', 'settings', t.nav.settings]]
    : [['', 'today', t.nav.today], ['muvek', 'works', t.nav.works], ['naplo', 'journal', t.nav.journal], ['tanarom', 'talk', t.nav.talk, p.unread], ['beallitasok', 'settings', t.nav.settings]];
  return (
    <nav className="nav" aria-label={t.app}>
      <A href="/" className="logo" tabIndex={-1} aria-hidden="true"><Rosette lights={[1, .92, .82, 1]} size={34} />{t.app}</A>
      {items.map(([path, icon, name, n]) => (
        <A key={path} href={'/' + path} className={path === 'beallitasok' ? 'last' : ''} aria-current={tab === path ? 'page' : undefined}><Icon name={icon} />{name}{!!n && <span className="count" aria-label={t.n.unread(n)}>{n}</span>}</A>
      ))}
    </nav>
  );
}

function Notices() {
  const t = useT(), on = useSignal(online), wait = useSignal(waiting), fresh = useSignal(update);
  return (
    <div role="status">
      {!on && <div className="notice"><Icon name="cloud" size={18} /><span>{t.net.offline}{wait.length > 0 && ' ' + t.n.waiting(wait.length) + '.'}</span></div>}
      {fresh && <div className="notice"><span className="grow">{t.set.update}</span><button className="linkish" onClick={() => applyUpdate()}>{t.set.updateNow}</button></div>}
    </div>
  );
}

/** The name of the day, for greetings and headings. */
export const dayName = (l: string) => { const s = new Intl.DateTimeFormat(l, { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(todayDay() * 86_400_000); return s[0].toUpperCase() + s.slice(1); };
export { say };
