import { type ReactNode, useState } from 'react';
import { del, fileUrl, query } from '../api';
import { useT } from '../i18n';
import { A } from '../route';
import { session, useSignal } from '../store';
import type { Material, World } from '../types';
import type { Place } from './Bars';
import { MaterialEdit, type Who } from './forms';
import { Icon } from './Icon';
import { Dialog, mb, Sure } from './kit';

export const isScore = (m: Material) => ['PDF', 'MUSICXML', 'MXL', 'MIDI'].includes(m.format);
const ICON: Record<string, string> = { AUDIO: 'play', VIDEO: 'play', IMAGE: 'file', LINK: 'link', TEXT: 'journal' };

/** One score, recording or text; opens where it belongs. */
export function MaterialRow({ m, world, who, place, refresh }: { m: Material; world: World; who: Who; place: Place | null; refresh: () => Promise<unknown> }) {
  const t = useT(), me = useSignal(session)!.user!, [open, setOpen] = useState(false), [edit, setEdit] = useState(false), [gone, setGone] = useState(false);
  const level = world.levels.find(l => l.id === m.levelId), mine = m.createdBy === me.id || me.role === 'TEACHER', file = fileUrl(`/materials/${m.id}/file`);
  const about = [t.role[m.role], level?.name, m.format !== 'TEXT' && m.format !== 'LINK' && m.format, m.size > 0 && mb(m.size), m.private && t.journal.private].filter(Boolean).join(' · ');
  const body: ReactNode = <><Icon name={ICON[m.format] ?? 'score'} /><span className="grow"><span className="strong" style={{ display: 'block' }}>{m.title}</span><span className="small soft">{about}</span>{m.note && <span className="small" style={{ display: 'block' }}>{m.note}</span>}</span></>;
  return (
    <li className="row" style={{ gap: 0 }}>
      {isScore(m) && m.workId ? <A className="item grow" href={`/munka/${m.workId}` + query({ material: m.id, who: who === 'me' ? null : who, from: place?.from, to: place?.to })}>{body}</A>
        : m.format === 'LINK' && m.url ? <a className="item grow" href={m.url} target="_blank" rel="noreferrer noopener">{body}</a>
          : m.format === 'AUDIO' ? <div className="grow" style={{ padding: '10px 4px' }}><div className="row" style={{ gap: 14 }}>{body}</div><audio controls preload="none" controlsList={m.keepable ? undefined : 'nodownload'} src={file} style={{ width: '100%', height: 40, marginTop: 8 }} /></div>
            : <button className="item grow" onClick={() => setOpen(true)}>{body}</button>}
      {m.hasFile && (m.keepable || m.createdBy === me.id) && <a className="ib" href={file} download={m.fileName || m.title} aria-label={`${t.mat.download}: ${m.title}`}><Icon name="download" size={19} /></a>}
      {mine && <button className="ib" aria-label={`${t.g.edit}: ${m.title}`} onClick={() => setEdit(true)}><Icon name="edit" size={19} /></button>}
      {mine && <button className="ib" aria-label={`${t.g.remove}: ${m.title}`} onClick={() => setGone(true)}><Icon name="trash" size={19} /></button>}
      {open && <Dialog wide title={m.title} onClose={() => setOpen(false)}>{m.format === 'TEXT' ? <p className="prose">{m.body}</p> : m.format === 'VIDEO' ? <video controls src={file} style={{ width: '100%' }} /> : m.format === 'IMAGE' ? <img src={file} alt={m.title} /> : <a className="btn" href={file} download>{t.mat.download}</a>}{m.source && <p className="small soft">{m.source}</p>}</Dialog>}
      {edit && <MaterialEdit material={m} world={world} onClose={() => setEdit(false)} done={refresh} />}
      {gone && <Sure title={m.title} text={t.mat.deleteAsk} act={t.g.remove} onClose={() => setGone(false)} onYes={async () => { await del(`/materials/${m.id}`); await refresh(); }} />}
    </li>
  );
}
