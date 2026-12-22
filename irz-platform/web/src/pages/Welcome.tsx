import { useState } from 'react';
import { savePrefs } from '../App';
import { useT } from '../i18n';
import { PERSPECTIVES, type User } from '../types';
import { Check, Pills, PTag, useAct } from '../ui/kit';
import { Rosette } from '../ui/Rosette';

/** One page at the very beginning. Everything on it can be changed later. */
export function Welcome({ user }: { user: User }) {
  const t = useT(), [minutes, setMinutes] = useState(user.prefs.dailyMinutes), [game, setGame] = useState(user.prefs.game), [busy, run] = useAct();
  const teacher = user.role === 'TEACHER';
  return (
    <main className="narrow stack l" style={{ paddingTop: 'max(8vh, 30px)' }}>
      <div className="stack"><Rosette lights={[1, .92, .82, 1]} size={84} /><h1 className="title">{t.welcome.hello(user.name.split(' ').at(user.prefs.locale === 'hu' ? -1 : 0) ?? user.name)}</h1><p className="prose">{teacher ? t.library.text : t.welcome.text}</p></div>
      <ul className="stack">{PERSPECTIVES.map(p => <li key={p} className="stack" style={{ gap: 2 }}><PTag p={p} name={t.p[p]} /><span className="soft">{t.pLong[p]}</span></li>)}</ul>
      <Pills label={t.set.language} value={user.prefs.locale} options={[['hu', 'Magyar'], ['en', 'English']]} onChange={locale => void run(() => savePrefs({ locale }))} />
      <Pills label={t.set.theme} value={user.prefs.theme} options={(['auto', 'light', 'dark'] as const).map(x => [x, t.set.themes[x]])} onChange={theme => void run(() => savePrefs({ theme }))} />
      {!teacher && <>
        <div className="stack s"><Pills label={t.welcome.time} value={minutes} options={[15, 30, 45, 60, 90, 120].map(m => [m, t.n.min(m)])} onChange={setMinutes} /><p className="small soft">{t.welcome.timeHint}</p></div>
        <Check label={t.welcome.game} hint={t.welcome.gameHint} value={game} onChange={setGame} />
      </>}
      <button className="btn main" style={{ justifySelf: 'start' }} disabled={busy} onClick={() => void run(() => savePrefs({ welcomed: true, dailyMinutes: minutes, game }))}>{t.welcome.start}</button>
    </main>
  );
}
