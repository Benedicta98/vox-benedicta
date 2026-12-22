import { useState } from 'react';
import { get, post } from '../api';
import { useT } from '../i18n';
import { go } from '../route';
import { refreshWorld } from '../store';
import type { Desk, Work, World } from '../types';
import { Busy, Check, Dialog, Pills, say, Trouble, useAct, useLoad } from './kit';

/** Hands a library work to a learner as their own copy. */
export function HandForm({ work, world, student, onClose }: { work: Work; world: World; student?: number; onClose: () => void }) {
  const t = useT(), { data, error, again } = useLoad(s => get<Desk>('/desk', s), 'desk-hand'), [who, setWho] = useState(student ?? 0), [busy, run, problem] = useAct();
  const mine = world.materials.filter(m => m.workId === work.id), [materials, setMaterials] = useState(() => mine.map(m => m.id)), [f, set] = useState({ levels: true, sections: true, knowledge: true, threads: true });
  const n = { levels: world.levels.filter(x => x.workId === work.id).length, sections: world.sections.filter(x => x.workId === work.id).length, knowledge: new Set(world.links.filter(x => x.workId === work.id).map(x => x.knowledgeId)).size, threads: world.threads.filter(x => x.workId === work.id).length };
  return (
    <Dialog title={`${t.hand.title}: ${work.title}`} onClose={onClose} footer={<button className="btn main" disabled={busy || !who} onClick={async () => { if (await run(async () => { const { id } = await post<{ id: number }>(`/works/${work.id}/hand`, { studentId: who, ...f, materials }); await refreshWorld(who); say(t.hand.done, { label: t.g.open, run: () => go(`/tanitvany/${who}/mu/${id}`) }); })) onClose(); }}>{t.hand.go}</button>}>
      <p>{t.hand.text}</p>
      {!student && (error ? <Trouble error={error} again={again} /> : !data ? <Busy /> : data.students.length ? <Pills label={t.hand.who} value={who} options={data.students.map(s => [s.learner.id, s.learner.name])} onChange={setWho} /> : <p className="strong">{t.desk.noStudents}</p>)}
      <fieldset className="stack s" style={{ gap: 0 }}><legend className="strong">{t.hand.what}</legend>
        {(['levels', 'sections', 'knowledge', 'threads'] as const).map(k => n[k] > 0 && <Check key={k} label={`${t.hand[k]} (${n[k]})`} value={f[k]} onChange={v => set({ ...f, [k]: v })} />)}
        {mine.map(m => <Check key={m.id} label={m.title} hint={t.role[m.role]} value={materials.includes(m.id)} onChange={v => setMaterials(l => v ? [...l, m.id] : l.filter(x => x !== m.id))} />)}
      </fieldset>
      {problem && <p className="error" role="alert">{problem}</p>}
    </Dialog>
  );
}
