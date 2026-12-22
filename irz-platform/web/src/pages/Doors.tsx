import { type ReactNode, useEffect, useState } from 'react';
import { ApiError, post } from '../api';
import { doorLocale, keepLocale, type Locale, problem, useLocale, useT } from '../i18n';
import { A, back, go, ROOT, SITE } from '../route';
import { forget, refreshSession } from '../store';
import type { Session } from '../types';
import { Busy, Check, Field, useAct } from '../ui/kit';
import { Rosette } from '../ui/Rosette';
import { privacyText } from './privacy';

function Door({ children }: { children: ReactNode }) {
  const t = useT(), l = useLocale();
  const swap = () => { keepLocale(l === 'hu' ? 'en' : 'hu'); document.documentElement.lang = doorLocale(); void refreshSession(); };
  return (
    <div className="door" role="main">
      <div className="panel">
        <div className="in">
          <div className="row"><Rosette lights={[1, .92, .82, 1]} size={52} /><span style={{ font: '400 1.9rem/1 var(--serif)' }}>{t.app}</span><button type="button" className="btn plain s end" lang={l === 'hu' ? 'en' : 'hu'} onClick={swap}>{l === 'hu' ? 'English' : 'Magyar'}</button></div>
          {children}
        </div>
      </div>
      <div className="view" aria-hidden="true"><Garden /></div>
    </div>
  );
}

/** The four views of one work, as they open one after the other. */
function Garden() {
  const t = useT();
  const P: [string, number, number, string][] = [['LISTEN', 0, -1, t.p.LISTEN], ['IMPROVISE', 1, 0, t.p.IMPROVISE], ['COMPOSE', 0, 1, t.p.COMPOSE], ['PLAY', -1, 0, t.p.PLAY]];
  return (
    <svg viewBox="-300 -260 600 520" width="86%" style={{ maxWidth: 560 }}>
      <g transform="scale(3.3)"><g style={{ ['--ink' as string]: '#fff' }}>{P.map(([p, x, y], i) => <path key={p} className={p} transform={`rotate(${[0, 90, 180, 270][i]}) scale(${x || y ? [1, .8, .9, 1][i] : 1})`} d="M0 0C15 -11 19 -31 0 -47C-19 -31 -15 -11 0 0Z" fill={['#25a797', '#ee7046', '#8b67dd', '#e0a526'][i]} />)}<circle r="4.5" fill="#fff" /></g></g>
      {P.map(([p, x, y, name]) => <text key={p} x={x * 178} y={y * 186 + 7} textAnchor={x > 0 ? 'start' : x < 0 ? 'end' : 'middle'} fill="#e8edf5" style={{ font: '400 21px var(--serif)' }}>{name}</text>)}
    </svg>
  );
}

function Password({ label, value, onChange, fresh, hint }: { label: string; value: string; onChange: (v: string) => void; fresh?: boolean; hint?: string }) {
  const t = useT(), [open, setOpen] = useState(false);
  return (
    <div style={{ position: 'relative' }}>
      <Field label={label} hint={hint}><input type={open ? 'text' : 'password'} required autoComplete={fresh ? 'new-password' : 'current-password'} minLength={fresh ? 10 : undefined} maxLength={200} value={value} onChange={e => onChange(e.target.value)} style={{ paddingRight: 90 }} /></Field>
      <button type="button" className="btn plain s" style={{ position: 'absolute', right: 5, top: 33 }} aria-pressed={open} onClick={() => setOpen(!open)}>{open ? t.door.hide : t.door.show}</button>
    </div>
  );
}
export { Password };

const inside = async () => { await forget(); await refreshSession(); go('/', true); };
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export function Login() {
  const t = useT(), [email, setEmail] = useState(''), [password, setPassword] = useState(''), [busy, run, error] = useAct();
  return (
    <Door>
      <form onSubmit={e => { e.preventDefault(); void run(async () => { await post('/login', { email, password }); await forget(); await refreshSession(); }); }}>
        <h1 className="title">{t.motto}</h1>
        <Field label={t.door.email}><input type="email" required autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} /></Field>
        <Password label={t.door.password} value={password} onChange={setPassword} />
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn main wide" disabled={busy}>{t.door.signIn}</button>
        <p className="small soft">{t.door.noPublic} {t.door.forgot}</p>
        <p className="small row wrap" style={{ gap: '6px 18px' }}><A href="/csatlakozas" className="linkish">{t.door.activate}</A><A href="/adatvedelem" className="linkish">{t.door.privacy}</A></p>
        <Outside />
      </form>
    </Door>
  );
}

function Consent({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  const t = useT();
  return <Check value={value} onChange={onChange} label={t.door.consent} hint={t.door.consentAge} />;
}
const PrivacyLink = () => { const t = useT(); return <p className="small"><a href={ROOT + '/adatvedelem'} target="_blank" className="linkish">{t.door.privacy}</a></p>; };

/** The secret from a whole link or from its end alone. */
const tokenIn = (text: string) => text.trim().split('#').pop()!.trim();

/** For those who come from the website and have the link, not the page it opens. */
function Activate() {
  const t = useT(), [link, setLink] = useState('');
  return (
    <Door>
      <form onSubmit={e => { e.preventDefault(); location.hash = tokenIn(link); location.reload(); }}>
        <h1 className="title">{t.door.activateTitle}</h1><p>{t.door.activateText}</p>
        <Field label={t.door.activateLink}><input required autoComplete="off" spellCheck={false} maxLength={400} value={link} onChange={e => setLink(e.target.value)} /></Field>
        <button className="btn main wide">{t.g.next}</button>
        <Outside />
        <p className="small"><A href="/" className="linkish">{t.door.signIn}</A></p>
      </form>
    </Door>
  );
}

/** Ways back to the website, when there is one around the app. */
function Outside() {
  const t = useT(), l = useLocale();
  return SITE ? <p className="small row wrap" style={{ gap: '6px 18px' }}><a className="linkish" href={`${SITE}${l}/education/apply/`}>{t.door.apply}</a><a className="linkish" href={`${SITE}${l}/education/`}>{t.door.site}</a></p> : null;
}

interface Look { kind: string; name: string; email: string; teacher: string }
/** The single-use link. Its secret stands behind the #, so it never reaches a server's log. */
export function Join({ session }: { session: Session }) {
  const t = useT(), l = useLocale(), [token] = useState(() => tokenIn(location.hash));
  const [look, setLook] = useState<Look | null>(null), [dead, setDead] = useState<string | null>(null);
  const [name, setName] = useState(''), [email, setEmail] = useState(''), [password, setPassword] = useState(''), [consent, setConsent] = useState(false), [busy, run, error] = useAct();
  useEffect(() => {
    if (token) post<Look>('/invite/look', { token }).then(k => { setLook(k); setName(k.name); setEmail(k.email); }, e => setDead(e instanceof ApiError ? problem(t, e) : t.err.unknown));
  }, [token]); // eslint-disable-line
  if (!token) return <Activate />;
  if (dead) return <Door><h1 className="title">{t.door.deadTitle}</h1><p>{dead}</p><A href="/" className="btn main">{t.g.next}</A></Door>;
  if (!look) return <Door><Busy /></Door>;
  const reset = look.kind === 'RESET';
  return (
    <Door>
      <form onSubmit={e => { e.preventDefault(); void run(async () => { await post('/invite/accept', { token, name, email, password, consent: consent || reset, locale: l satisfies Locale, timeZone: zone() }); await inside(); }); }}>
        <h1 className="title">{reset ? t.door.resetTitle : t.door.joinTitle(look.name)}</h1>
        <p>{reset ? t.door.resetText : t.door.joinText(look.teacher)}</p>
        {session.user && <p className="small soft">{session.user.name} ({session.user.email})</p>}
        {!reset && <Field label={t.door.name}><input required autoComplete="name" maxLength={80} value={name} onChange={e => setName(e.target.value)} /></Field>}
        <Field label={t.door.email}><input type="email" required autoComplete="username" readOnly={!!look.email} value={email} onChange={e => setEmail(e.target.value)} /></Field>
        <Password label={reset ? t.door.newPassword : t.door.password} value={password} onChange={setPassword} fresh hint={t.door.passwordHint} />
        {!reset && <><Consent value={consent} onChange={setConsent} /><PrivacyLink /></>}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn main wide" disabled={busy}>{t.door.join}</button>
      </form>
    </Door>
  );
}

/** Only on an empty server: whoever holds the server's own code becomes its owner. */
export function Setup() {
  const t = useT(), l = useLocale();
  const [setupCode, setCode] = useState(() => location.hash.slice(1)), [name, setName] = useState(''), [email, setEmail] = useState(''), [password, setPassword] = useState(''), [consent, setConsent] = useState(false), [busy, run, error] = useAct();
  return (
    <Door>
      <form onSubmit={e => { e.preventDefault(); void run(async () => { await post('/setup', { setupCode: setupCode.trim(), name, email, password, consent, locale: l, timeZone: zone() }); await inside(); }); }}>
        <h1 className="title">{t.door.setupTitle}</h1><p>{t.door.setupText}</p>
        <Field label={t.door.setupCode}><input required autoComplete="off" value={setupCode} onChange={e => setCode(e.target.value)} /></Field>
        <Field label={t.door.name}><input required autoComplete="name" maxLength={80} value={name} onChange={e => setName(e.target.value)} /></Field>
        <Field label={t.door.email}><input type="email" required autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} /></Field>
        <Password label={t.door.password} value={password} onChange={setPassword} fresh hint={t.door.passwordHint} />
        <Consent value={consent} onChange={setConsent} /><PrivacyLink />
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn main wide" disabled={busy}>{t.door.setup}</button>
      </form>
    </Door>
  );
}

export function Privacy({ session }: { session: Session }) {
  const t = useT(), l = useLocale();
  return (
    <main className="narrow stack l">
      <div className="stack"><button className="btn plain s" style={{ justifySelf: 'start' }} onClick={() => back('/')}>{t.g.back}</button><h1 className="title">{t.door.privacy}</h1><p className="soft small">{session.consentVersion}</p></div>
      {privacyText(l, session.controller, session.contact).map(([head, ...body]) => <section key={head} className="stack s"><h2 className="head">{head}</h2>{body.map(p => <p key={p} className="prose">{p}</p>)}</section>)}
    </main>
  );
}
