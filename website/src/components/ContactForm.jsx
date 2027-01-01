'use client';
import { Suspense, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowDown, ArrowUp, ArrowUpRight, Check, X } from 'lucide-react';
import { count, format, localize, pick, say, ui } from '@/i18n';
import { useDraft } from '@/lib/keep';
import { usePublicAnswer } from '@/lib/publicData';
import { cI, vp, I8, EMAIL, LONGEST, SHORTEST, enquiryText } from '../lib/programme';
import Scene from '@/motion/Scene';
import Title from '@/motion/Title';

export const ADDRESS = 'benedekkis21@gmail.com';
let l = ADDRESS;
/** What only this page says, in each language. */
let own = { hu: localize(cI, 'hu'), en: localize(cI, 'en') };
/** What can be said of a concert before it exists. Each is asked for, and becomes a line of the message, in this order. */
const BRIEF = ['occasion', 'when', 'place', 'instrument', 'wish'];
const NOTHING = { occasion: '', when: '', place: '', instrument: '', wish: '' };
/** The most the visitor's own words may take; the lines written from the fields come on top, up to what the server takes (LONGEST). */
const TYPED = 5000;
let str = (e) => (typeof e == 'string' ? e : '');
/** A day or a month as an address names it (2027-05-14, 2027-05), if the calendar has such a day; otherwise nothing. */
function dayOf(e) {
  let a = /^([1-9]\d{3})-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01]))?$/.exec(str(e));
  if (!a) {
    return '';
  }
  return !a[3] || new Date(Date.UTC(+a[1], +a[2] - 1, +a[3])).getUTCMonth() === +a[2] - 1 ? a[0] : '';
}
/** Ids of works as the repertoire gives them; whatever else an address or a draft holds is left out. */
let works = (e) => (Array.isArray(e) ? [...new Set(e.filter((e) => typeof e == 'string' && /^[a-z0-9-]{1,80}$/i.test(e)))].slice(0, 40) : null);

export function ManualCopy({ lang, subject, body }) {
  let r = ui(lang);
  let [c, d] = useState('');
  let m = useRef(null);
  let p = useRef(null);
  async function u(e) {
    try {
      await navigator.clipboard.writeText(e === 'address' ? l : body);
      d(e === 'address' ? r.status.addressCopied : r.status.messageCopied);
    } catch {
      let a = e === 'address' ? m.current : p.current;
      a?.focus();
      a?.select();
      d(r.status.textSelected);
    }
  }
  return (
    <details className="kb-mail-manual">
      <summary>{r.action.copyManually}</summary>
      <div className="kb-manual-fields">
        <label>
          {r.label.recipient}
          <input ref={m} readOnly={true} value={l} />
        </label>
        <button type="button" className="kb-copy" onClick={() => void u('address')}>
          {r.action.copyAddress}
        </button>
        <p className="kb-mail-subject">
          {r.label.subject}: {subject}
        </p>
        <label>
          {r.form.message}
          <textarea ref={p} rows={6} value={body} readOnly={true} />
        </label>
        <button type="button" className="kb-copy" onClick={() => void u('body')}>
          {r.action.copyMessage}
        </button>
        <span className="kb-copy-notice" role="status">
          {c}
        </span>
      </div>
    </details>
  );
}
/** The enquiry as a letter for the visitor's own email app: { subject, body, href }. A reference is named once the site has given one. */
function letter(lang, enquiry, reference) {
  let w = ui(lang);
  let i = +(lang !== 'hu');
  let o = vp[enquiry.topic][i];
  let c = reference ? o + ' · ' + reference.slice(0, 8).toUpperCase() : o;
  let d = [enquiry.message, '', w.form.name + ': ' + enquiry.name, w.form.email + ': ' + enquiry.email, w.form.topic + ': ' + o];
  if (enquiry.topic === 'collaboration' && Object.hasOwn(I8, enquiry.partner ?? '')) {
    d.push(w.form.discipline + ': ' + I8[enquiry.partner][i]);
  }
  if (reference) {
    d.push(w.label.reference + ': ' + reference);
  }
  let m = d.join('\n').replace(/\r\n|\r|\n/g, '\r\n');
  let p = new URLSearchParams({
    subject: c,
    body: m,
  })
    .toString()
    .replace(/\+/g, '%20');
  return {
    subject: c,
    body: m,
    href: `mailto:${l}?${p}`,
  };
}
function Receipt({ lang, receipt, arrived, onReturn }) {
  let w = ui(lang);
  let r = own[lang];
  let d = useRef(null);
  useEffect(() => {
    // A receipt that has just arrived takes the focus; one found again in the other language leaves the reader where they are.
    if (arrived) {
      d.current?.focus();
    }
  }, [arrived]);
  let m = receipt.delivery === 'email_draft' ? letter(lang, receipt.enquiry, receipt.reference) : null;
  let topic = Object.hasOwn(vp, receipt.enquiry?.topic ?? '') ? vp[receipt.enquiry.topic][+(lang !== 'hu')] : '';
  // The day is the visitor's own: the receipt is theirs to keep.
  let day = Number.isFinite(receipt.at) ? new Date(receipt.at) : null;
  let iso = day && day.getFullYear() + '-' + String(day.getMonth() + 1).padStart(2, '0') + '-' + String(day.getDate()).padStart(2, '0');
  return (
    <section className="kb-confirmation kb-ticket" aria-labelledby="contact-result" data-arrived={arrived ? '' : undefined}>
      <div className="kb-ticket-staff" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
        <i />
        <span className="kb-confirm-mark">{m ? '↗' : '✓'}</span>
      </div>
      <h2 id="contact-result" tabIndex={-1} ref={d}>
        {m ? w.status.emailDraftReady : w.status.enquirySent}
      </h2>
      <p>{m ? r.draftNote : r.acceptedNote}</p>
      <dl className="kb-ticket-facts">
        <div className="kb-receipt">
          <dt>{w.label.reference}</dt>
          <dd>
            <strong>{receipt.reference}</strong>
          </dd>
        </div>
        {topic && (
          <div>
            <dt>{w.form.topic}</dt>
            <dd>{topic}</dd>
          </div>
        )}
        {iso && (
          <div>
            <dt>{r.dated}</dt>
            <dd>
              <time dateTime={iso}>{format.date(lang, iso)}</time>
            </dd>
          </div>
        )}
      </dl>
      {m && (
        <>
          <a className="gold-button" href={m.href}>
            {w.action.openEmailDraft} <span aria-hidden="true">↗</span>
          </a>
          <ManualCopy lang={lang} subject={m.subject} body={m.body} />
        </>
      )}
      {!m && receipt.enquiry?.message && (
        <details className="kb-mail-manual">
          <summary>{r.yourMessage}</summary>
          <p className="kb-letter-text kb-sent-text">{receipt.enquiry.message}</p>
        </details>
      )}
      <button className="outline-button" type="button" onClick={onReturn}>
        {m ? w.action.backToForm : w.action.newMessage}
      </button>
    </section>
  );
}
function DownloadIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" />
    </svg>
  );
}
/** A receipt found again in the tab is shown only if it is still whole: its topic may have been renamed since. */
function whole(e) {
  return (
    !!e && typeof e.reference == 'string' && (e.delivery === 'accepted' || (e.delivery === 'email_draft' && Object.hasOwn(vp, e.enquiry?.topic)))
  );
}
/** A label, what it labels, and the word said beside it when it cannot be sent as it is. The word's place is always there, so its arrival is heard. */
function Field({ id, label, wrong, fine, hint, className = '', children }) {
  return (
    <div className={'kb-field ' + className} data-state={wrong ? 'wrong' : fine ? 'fine' : undefined}>
      <label htmlFor={id}>
        {label}
        <Check className="kb-fine" size={14} strokeWidth={2} aria-hidden="true" />
      </label>
      {children}
      {hint}
      <span className="kb-field-error" id={id + '-error'} aria-live="polite">
        {wrong && (
          <>
            <span aria-hidden="true">!</span>
            {wrong}
          </>
        )}
      </span>
    </div>
  );
}
/**
 * The works chosen in the repertoire, as a small programme: they can change places and leave, and what is left
 * goes into the message. `chosen` are ids; their names come with the repertoire (undefined while on its way, null if it did not come).
 */
function Programme({ lang, chosen, answer, again, busy, onChange }) {
  let w = ui(lang);
  let r = own[lang];
  // What was last taken out can come back to its place; and the button that should hold the focus after a change.
  let [gone, lose] = useState(null);
  let [said, tell] = useState('');
  let next = useRef('');
  let list = useRef(null);
  let undo = useRef(null);
  // While the names are on their way the list waits; if they do not come, the works stand there under their ids, so none is lost.
  let rows =
    answer === undefined ? [] : chosen.map((id) => ({ id, work: answer?.entries?.find((e) => e.id === id) })).filter((e) => e.work || !answer);
  let name = (e) => (e.work ? e.work.title[lang] : e.id);
  useEffect(() => {
    if (!next.current) {
      return;
    }
    (next.current === 'undo' ? undo.current : list.current?.querySelector(`[data-tool="${next.current}"]`))?.focus();
    next.current = '';
  });
  function move(e, by) {
    let from = chosen.indexOf(e.id);
    let at = rows.findIndex((t) => t.id === e.id);
    let other = rows[at + by];
    if (!other) {
      return;
    }
    let to = chosen.indexOf(other.id);
    let a = [...chosen];
    [a[from], a[to]] = [a[to], a[from]];
    // At the end of the list the button that was pressed is no longer there: its neighbour takes over.
    let edge = at + by === 0 ? 'down' : at + by === rows.length - 1 ? 'up' : by < 0 ? 'up' : 'down';
    next.current = edge + ':' + e.id;
    tell(say(r.moved, { name: name(e), place: say(r.count, { n: at + by + 1, total: rows.length }) }));
    onChange(a);
  }
  function remove(e) {
    lose({ id: e.id, at: chosen.indexOf(e.id), name: name(e) });
    next.current = 'undo';
    tell(say(r.removed, { name: name(e) }));
    onChange(chosen.filter((t) => t !== e.id));
  }
  function back() {
    let a = [...chosen];
    a.splice(Math.min(gone.at, a.length), 0, gone.id);
    next.current = 'remove:' + gone.id;
    lose(null);
    tell('');
    onChange(a);
  }
  if (!rows.length && !gone && answer) {
    return null;
  }
  return (
    <div className="kb-programme" role="group" aria-labelledby="programme-name">
      <p className="kb-programme-name" id="programme-name">
        {r.works}
        {rows.length > 0 && <span>{count(w.label.count.works, rows.length)}</span>}
      </p>
      {answer === undefined && <p className="kb-programme-note">{w.status.loadingRepertoire}</p>}
      {answer === null && (
        <p className="kb-programme-note">
          {w.error.repertoireLoad}{' '}
          <button type="button" className="kb-copy" onClick={again}>
            {w.action.tryAgain}
          </button>
        </p>
      )}
      {rows.length > 0 && (
        <ol ref={list}>
          {rows.map((e, t) => (
            <li key={e.id} style={{ '--i': t }}>
              <span className="kb-work">
                {e.work ? (
                  <>
                    <span>{e.work.composer[lang]}</span>
                    <strong>{e.work.title[lang]}</strong>
                  </>
                ) : (
                  <span className="kb-work-id">{e.id}</span>
                )}
              </span>
              <span className="kb-work-tools">
                <button
                  type="button"
                  data-tool={'up:' + e.id}
                  aria-label={say(w.a11y.moveUp, { name: name(e) })}
                  disabled={busy || t === 0}
                  onClick={() => move(e, -1)}
                >
                  <ArrowUp size={15} strokeWidth={1.5} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  data-tool={'down:' + e.id}
                  aria-label={say(w.a11y.moveDown, { name: name(e) })}
                  disabled={busy || t === rows.length - 1}
                  onClick={() => move(e, 1)}
                >
                  <ArrowDown size={15} strokeWidth={1.5} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  data-tool={'remove:' + e.id}
                  aria-label={say(r.remove, { name: name(e) })}
                  disabled={busy}
                  onClick={() => remove(e)}
                >
                  <X size={16} strokeWidth={1.5} aria-hidden="true" />
                </button>
              </span>
            </li>
          ))}
        </ol>
      )}
      <p className="kb-programme-said">
        <span role="status">{said}</span>
        {gone && (
          <button type="button" className="kb-copy" ref={undo} disabled={busy} onClick={back}>
            {r.undo}
          </button>
        )}
      </p>
      <Link className="kb-programme-more" href={`/${lang}/music?programme=${chosen.join(',')}#repertoire`}>
        {r.more} <ArrowUpRight size={14} strokeWidth={1.5} aria-hidden="true" />
      </Link>
    </div>
  );
}
function EnquiryForm({ lang, initialTopic = '', initialPartner = '', initialProgramme = [], initialDate = '' }) {
  let w = ui(lang);
  let r = own[lang];
  let both = pick(lang);
  let [d, p] = useState(false);
  // Why the last try did not get through: { text, letter } (the letter when the visitor's own mail can still carry it).
  let [u, h] = useState(null);
  // The fields whose word is shown beside them while they cannot be sent, and those that have been left with something in them.
  let [watched, watch] = useState({});
  let [left, leave] = useState({});
  // Without scripts the browser itself checks the form; with them, the page does, and says more.
  let [alive, wake] = useState(false);
  useEffect(() => wake(true), []);
  // What has been typed and the receipt stay in this tab, so that the other language finds them: k is
  // { name, email, topic, partner, message, brief, day, from, seen, request } until it is sent, g is
  // { reference, delivery, enquiry, request, at, from } until a newer enquiry is begun.
  let [g, b] = useDraft('contact-receipt', null);
  let [k, j] = useDraft('contact', null);
  // The programme is one thing in this tab: the list the repertoire's tray holds is the list asked for here.
  let [kept, setKept] = useDraft('programme', null);
  let f = useRef(null);
  let y = useRef(null);
  let v = useRef(false);
  let n = useRef(false);
  let posting = useRef(false);
  let x = +(lang !== 'hu');
  // A link that names a topic is newer than a draft begun under another address; under the same address the draft knows better.
  let from = [initialTopic + '/' + initialPartner, initialProgramme.join(','), initialDate].filter(Boolean).join('/');
  let same = k?.from === from;
  let topic = same ? k.topic : initialTopic || k?.topic;
  let partner = same ? k.partner : initialPartner || k?.partner;
  // The works and the day a link brings along are taken at its word once (`seen` are the links that have been). From then on
  // they are the visitor's own, to change or to keep: coming back by the same link, by another way or in the other language
  // finds them as they were left, and only a link not seen before brings something new.
  let seen = Array.isArray(k?.seen) ? k.seen.filter((e) => typeof e == 'string') : [];
  let fresh = (initialProgramme.length > 0 || !!initialDate) && !seen.includes(from);
  let keptBrief = k?.brief && typeof k.brief == 'object' ? k.brief : {};
  let ownWhen = typeof keptBrief.when == 'string' && !(fresh && initialDate);
  let day = fresh && initialDate ? initialDate : dayOf(k?.day);
  let typed = {
    name: String(k?.name ?? ''),
    email: String(k?.email ?? ''),
    topic: Object.hasOwn(vp, topic ?? '') ? topic : '',
    partner: Object.hasOwn(I8, partner ?? '') ? partner : '',
    message: String(k?.message ?? ''),
  };
  // A day that came with a link is written as this language writes it, until the visitor writes something else there.
  let brief = Object.fromEntries(BRIEF.map((e) => [e, str(keptBrief[e])]));
  if (!ownWhen) {
    brief.when = day ? format.date(lang, day) : '';
  }
  let chosen = fresh && initialProgramme.length ? initialProgramme : (works(kept) ?? []);
  let guided = typed.topic === 'concert';
  let [fetched, again] = usePublicAnswer(guided && chosen.length ? '/api/repertoire' : '');
  // An answer without the works in it is no answer.
  let answer = fetched === undefined || Array.isArray(fetched?.entries) ? fetched : null;
  // The part of the message that writes itself: a line for each thing known, and the works by name. Should it be sent
  // before the names have arrived, or without them, the works go by their ids: they are never left out.
  let named = answer?.entries ? chosen.map((e) => answer.entries.find((t) => t.id === e)).filter(Boolean) : null;
  let written = (e) =>
    guided
      ? enquiryText({
          lines: BRIEF.map((e) => [r[e], brief[e]]),
          heading: r.works,
          works: e,
        })
      : '';
  let titles = named ? named.map((e) => e.composer[lang] + ': ' + e.title[lang]) : chosen;
  let head = written(answer === undefined ? [] : titles);
  let lines = written(titles);
  let text = [lines, typed.message.trim()].filter(Boolean).join('\n\n');
  // The server takes LONGEST characters in all, the lines from the fields among them: the more they say, the less room
  // is left for the visitor's own words, and the count speaks of the whole text. A text that has come back whole into
  // the field (written out by hand, or returned from its receipt) may be as long as it was when it was made of both.
  let full = !lines && typed.message.length > TYPED;
  let limit = lines || full ? LONGEST : TYPED;
  let room = lines ? Math.max(0, Math.min(TYPED, LONGEST - lines.length - 2)) : limit;
  // What cannot be sent as it is: { field: why }.
  let wrong = {};
  if (typed.name.trim().length < 2) {
    wrong.name = 'name';
  }
  if (!EMAIL.test(typed.email.trim())) {
    wrong.email = typed.email.trim() ? 'emailWrong' : 'emailMissing';
  }
  if (!typed.topic) {
    wrong.topic = 'topic';
  }
  if (text.length < SHORTEST) {
    wrong.message = guided ? 'messageGuided' : 'message';
  } else if (text.length > LONGEST) {
    wrong.message = 'long';
  }
  let word = (e) => (watched[e] && wrong[e] ? say(r.wrong[wrong[e]], { n: format.number(lang, text.length - LONGEST) }) : '');
  let fine = (e) => !!left[e] && !wrong[e];
  let about = (e, more = '') => ({
    'aria-invalid': word(e) ? true : undefined,
    'aria-describedby': (more + ' ' + e + '-error').trim(),
    onBlur: (t) => {
      if (t.target.value.trim()) {
        leave((a) => ({ ...a, [e]: true }));
        watch((a) => ({ ...a, [e]: true }));
      }
    },
  });
  // Several fields may change before the page is drawn again (a password manager fills them at once), so the newest is held here.
  // A day that came with a link is kept as the day it is, not as words: the other language then writes it in its own way.
  let newest = useRef(null);
  newest.current = {
    ...typed,
    brief: ownWhen ? brief : { ...brief, when: undefined },
    day: day || undefined,
    from,
    seen,
  };
  // An edited text is a new message for the server, so the draft forgets which request it was.
  // And the receipt of an earlier enquiry has done its work once a new one is being written.
  let change = (e) => {
    newest.current = { ...newest.current, ...e };
    f.current = null;
    j(newest.current);
    if (g) {
      b(null);
    }
  };
  let keep = (field) => (e) => change({ [field]: e.target.value });
  let note = (field) => (e) => change({ brief: { ...newest.current.brief, [field]: e.target.value } });
  // The order set here, and a work taken out here, is the order and the choice the repertoire's tray shows afterwards.
  let programme = (e) => {
    setKept(e.length ? e : null);
    change({});
  };
  useEffect(() => {
    if (!g && v.current) {
      y.current?.focus();
      v.current = false;
    }
  }, [g]);
  // A receipt stays until a newer enquiry is begun: a link that asks for something else than the enquiry it belongs to
  // (another topic, other works, another day) shows the form, and a link without a wish, or the same one, the receipt.
  let asks = !!(initialTopic || initialPartner || initialProgramme.length || initialDate);
  let receipt = whole(g) && !(asks && typeof g.from == 'string' && g.from !== from) ? g : null;
  useEffect(() => {
    // Once the tab's drafts have been read: what a link not seen before has brought is written down. Its works become the
    // programme, its day the day asked for, and it counts as seen, so that nothing of it is brought a second time.
    if (!alive || receipt || !fresh) {
      return;
    }
    if (initialProgramme.length) {
      setKept(initialProgramme);
    }
    newest.current = { ...newest.current, seen: [...seen, from].slice(-40) };
    j(newest.current);
    if (g) {
      b(null);
    }
  });
  if (receipt) {
    return (
      <Receipt
        lang={lang}
        receipt={g}
        arrived={n.current}
        onReturn={() => {
          // An enquiry still to be sent from the visitor's own mail comes back for editing; one that has been sent leaves nothing behind.
          // Its lines and works are already written into its text, so they are not added a second time. It comes back under the
          // address it was sent from: a link that arrives later still counts as newer.
          let e = g.delivery === 'email_draft' ? g.enquiry : null;
          j(
            e
              ? {
                  ...e,
                  brief: NOTHING,
                  from: typeof g.from == 'string' ? g.from : from,
                  request: g.request ?? null,
                  seen,
                }
              : seen.length
                ? { seen }
                : null,
          );
          f.current = e ? (g.request ?? null) : null;
          v.current = true;
          n.current = false;
          watch({});
          leave({});
          b(null);
        }}
      />
    );
  } else {
    return (
      <form
        className="kb-enquiry-form kb-contact-form"
        method="post"
        action="/api/contact"
        aria-busy={d}
        noValidate={alive}
        onChange={() => {
          f.current = null;
        }}
        onSubmit={async function (a) {
          a.preventDefault();
          if (d || posting.current) {
            return;
          }
          // What is sent is what the server has always taken: name, email, topic, partner and message. The lines about
          // the concert and the works have no names of their own: they travel as the beginning of the message.
          let t = Object.fromEntries(new FormData(a.currentTarget).entries());
          t.message = text;
          let first = ['name', 'email', 'topic', 'message'].find((e) => wrong[e]);
          if (first) {
            watch({ name: true, email: true, topic: true, message: true });
            h(null);
            document.getElementById(first)?.focus();
            return;
          }
          h(null);
          p(true);
          posting.current = true;
          f.current ??= k?.request ?? globalThis.crypto?.randomUUID?.() ?? null;
          let e = {
            name: String(t.name),
            email: String(t.email),
            message: text,
            topic: t.topic,
            partner: t.topic === 'collaboration' && typeof t.partner == 'string' && Object.hasOwn(I8, t.partner) ? t.partner : '',
          };
          try {
            let a = await fetch('/api/contact', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                ...t,
                lang: lang,
                requestId: f.current,
              }),
            });
            let s = await a.json();
            if (
              a.ok &&
              s.ok &&
              typeof s.reference == 'string' &&
              (s.delivery === 'accepted' || s.delivery === 'email_draft') &&
              typeof t.topic == 'string' &&
              Object.hasOwn(vp, t.topic)
            ) {
              n.current = true;
              // What the links of this tab have brought has been used: only the memory of having seen them stays.
              j(seen.length ? { seen } : null);
              b({
                reference: s.reference,
                delivery: s.delivery,
                enquiry: e,
                request: f.current,
                at: Date.now(),
                from,
              });
              // The works have gone with the enquiry: the tray of the repertoire is empty again, and shut.
              if (guided && chosen.length) {
                setKept(null);
                try {
                  sessionStorage.removeItem('draft:programme-open');
                } catch {}
              }
            } else {
              if (a.status === 409) {
                f.current = null;
              }
              h(
                a.status === 429
                  ? { text: w.error.rateLimit, letter: e }
                  : a.status === 400
                    ? { text: w.error.form.contactInvalid }
                    : { text: w.error.form.contactNotSaved, letter: e },
              );
            }
          } catch {
            h({ text: w.error.form.contactNotSaved, letter: e });
          } finally {
            posting.current = false;
            p(false);
          }
        }}
        aria-labelledby="contact-form-heading"
      >
        <h2 id="contact-form-heading">{r.form}</h2>
        <div className="kb-fields-together">
          <Field id="name" label={w.form.name} wrong={word('name')} fine={fine('name')}>
            <input
              ref={y}
              id="name"
              name="name"
              value={typed.name}
              onChange={keep('name')}
              readOnly={d}
              autoComplete="name"
              required={true}
              minLength={2}
              maxLength={100}
              {...about('name')}
            />
          </Field>
          <Field id="email" label={w.form.email} wrong={word('email')} fine={fine('email')}>
            <input
              id="email"
              name="email"
              value={typed.email}
              onChange={keep('email')}
              readOnly={d}
              type="email"
              autoComplete="email"
              required={true}
              maxLength={254}
              {...about('email')}
            />
          </Field>
        </div>
        <Field id="topic" label={w.form.topic} wrong={word('topic')}>
          <select
            id="topic"
            name="topic"
            disabled={d}
            value={typed.topic}
            required={true}
            onChange={keep('topic')}
            aria-invalid={word('topic') ? true : undefined}
            aria-describedby="topic-error"
          >
            <option value="">{w.form.topicPlaceholder}</option>
            {Object.entries(vp).map(([e, a]) => (
              <option value={e} key={e}>
                {a[x]}
              </option>
            ))}
          </select>
        </Field>
        {typed.topic === 'collaboration' && (
          <Field id="partner" label={w.form.discipline}>
            <select id="partner" name="partner" disabled={d} value={typed.partner} onChange={keep('partner')}>
              <option value="">{w.form.disciplinePlaceholder}</option>
              {Object.entries(I8).map(([e, a]) => (
                <option value={e} key={e}>
                  {a[x]}
                </option>
              ))}
            </select>
          </Field>
        )}
        {guided && (
          <fieldset className="kb-guide" aria-describedby="guide-note">
            <legend>{r.guide}</legend>
            <p className="kb-guide-note" id="guide-note">
              {r.guideNote}
            </p>
            <div className="kb-fields-together">
              {BRIEF.slice(0, 4).map((e) => (
                <Field id={'brief-' + e} label={r[e]} key={e}>
                  <input
                    id={'brief-' + e}
                    value={brief[e]}
                    onChange={note(e)}
                    readOnly={d}
                    maxLength={160}
                    placeholder={r[e + 'Hint']}
                    autoComplete="off"
                  />
                </Field>
              ))}
            </div>
            <Programme lang={lang} chosen={chosen} answer={chosen.length ? answer : { entries: [] }} again={again} busy={d} onChange={programme} />
            <Field id="brief-wish" label={r.wish}>
              <textarea id="brief-wish" value={brief.wish} onChange={note('wish')} readOnly={d} rows={2} maxLength={400} placeholder={r.wishHint} />
            </Field>
          </fieldset>
        )}
        <Field
          id="message"
          label={w.form.message}
          wrong={word('message')}
          fine={fine('message')}
          className="kb-field-letter"
          hint={
            <span className="kb-input-hint" id="message-length">
              {lines || full ? say(lines ? r.lengthWithLines : r.lengthWhole, { total: format.number(lang, limit) }) : w.form.messageLength}
              {typed.message.length > 0 && (
                <span className="kb-length">
                  {say(r.count, {
                    n: format.number(lang, lines || full ? text.length : typed.message.length),
                    total: format.number(lang, limit),
                  })}
                </span>
              )}
            </span>
          }
        >
          <div className="kb-letter">
            {head && (
              <div className="kb-letter-head">
                <p className="kb-letter-note">
                  <span>{r.headNote}</span>
                  <button
                    type="button"
                    className="kb-copy"
                    disabled={d}
                    onClick={() => {
                      // The whole text moves into the field below, where every word of it can be rewritten; the lines it came from are
                      // emptied, and the works are from now on words of the message, no longer a programme.
                      setKept(null);
                      change({ message: text, brief: NOTHING });
                      document.getElementById('message')?.focus();
                    }}
                  >
                    {r.byHand}
                  </button>
                </p>
                <p className="kb-letter-text" id="message-head">
                  {head}
                </p>
              </div>
            )}
            <textarea
              id="message"
              name="message"
              value={typed.message}
              onChange={keep('message')}
              readOnly={d}
              rows={head ? 4 : 6}
              required={!head}
              minLength={head ? undefined : 10}
              maxLength={room}
              {...about('message', (head ? 'message-head ' : '') + 'message-length')}
            />
          </div>
        </Field>
        <div className="kb-form-trap" aria-hidden="true">
          <label htmlFor="website">{both('Honlap', 'Website')}</label>
          <input id="website" name="website" autoComplete="off" tabIndex={-1} />
        </div>
        <p className="kb-privacy-note">
          {r.privacy}{' '}
          <a href={`/${lang}/privacy/`} target="_blank">
            {w.nav.privacyNotice} {w.a11y.opensInNewTab}
          </a>
        </p>
        {u && (
          <div className="kb-form-error" role="alert">
            <p>{u.text}</p>
            {u.letter && (
              <p>
                {r.orByMail}{' '}
                <a href={letter(lang, u.letter).href}>
                  {w.action.openEmailDraft} <span aria-hidden="true">↗</span>
                </a>
              </p>
            )}
          </div>
        )}
        {/* While it is on its way the button only says so: it stays where the keyboard left it, and a second press does nothing. */}
        <button type="submit" className="gold-button" aria-disabled={d || undefined}>
          {d ? (
            <>
              <span className="kb-pipes" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              {w.status.sending}
            </>
          ) : (
            <>
              {w.action.sendMessage} <span aria-hidden="true">↗</span>
            </>
          )}
        </button>
      </form>
    );
  }
}
function PrefilledEnquiryForm({ lang }) {
  let a = useSearchParams();
  let t = a.get('topic') || '';
  let i = a.get('partner') || '';
  // The works chosen in the repertoire (?programme=id,id,…) and a day or month asked for in the calendar (?date=2027-05-14).
  let o = works(
    a
      .getAll('programme')
      .join(',')
      .split(/[^A-Za-z0-9-]+/),
  );
  let s = dayOf(a.get('date'));
  return (
    <EnquiryForm
      lang={lang}
      // Works or a day can only belong to a concert: a link that brings them needs not name the topic.
      initialTopic={Object.hasOwn(vp, t) ? t : o.length || s ? 'concert' : ''}
      initialPartner={Object.hasOwn(I8, i) ? i : ''}
      initialProgramme={o}
      initialDate={s}
      key={[t, i, o, s].join('/')}
    />
  );
}
function ContactForm({ lang, pressPhotos }) {
  let w = ui(lang);
  let t = own[lang];
  return (
    <article className="chapter kb-contact">
      <div className="mast kb-contact-mast">
        <Scene name="desk" form="unison" lift={-0.62} first />
        <div className="chapter-wrap kb-contact-layout kb-contact-long">
          <section className="kb-contact-intro">
            <p className="eyebrow">{t.kicker}</p>
            <Title className="chapter-title" text={w.pages.contact} letters />
            <p className="chapter-lead">{t.intro}</p>
            <div className="kb-contact-direct">
              <span>{w.label.directEmail}</span>
              <a href={'mailto:' + l}>{l}</a>
            </div>
          </section>
          <div className="kb-form-wrap">
            <Suspense fallback={<EnquiryForm lang={lang} />}>
              <PrefilledEnquiryForm lang={lang} />
            </Suspense>
          </div>
        </div>
        <span className="art-note">{w.label.about.organDetail}</span>
      </div>
      <section className="chapter-wrap kb-press" id="press">
        <div>
          <p className="eyebrow">{t.press}</p>
          <h2 className="section-title">{t.pack}</h2>
          <p>{t.desc}</p>
          <p className="kb-press-note">{t.future}</p>
        </div>
        <a className="kb-press-download" href="/press/kis-benedek-press-kit.pdf" download={true} data-glow="" data-reveal="rise">
          <DownloadIcon />
          <span>
            {w.action.downloadPressKit}
            <small>{w.label.press.fileInfo}</small>
          </span>
          <span className="kb-press-arrow" aria-hidden="true">
            ↗
          </span>
        </a>
      </section>
      {pressPhotos}
    </article>
  );
}

export default ContactForm;
