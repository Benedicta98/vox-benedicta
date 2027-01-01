'use client';
import { Suspense, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { localize, pick, ui } from '@/i18n';
import { useDraft } from '@/lib/keep';
import { cI, vp, I8 } from '../lib/programme';
import Scene from '@/motion/Scene';
import Title from '@/motion/Title';

export const ADDRESS = 'benedekkis21@gmail.com';
let l = ADDRESS;
/** What only this page says, in each language. */
let own = { hu: localize(cI, 'hu'), en: localize(cI, 'en') };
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
  let m =
    receipt.delivery === 'email_draft'
      ? (function (e, a) {
          let { enquiry, reference } = e;
          let i = +(a !== 'hu');
          let o = vp[enquiry.topic][i];
          let c = o + ' · ' + reference.slice(0, 8).toUpperCase();
          let d = [enquiry.message, '', w.form.name + ': ' + enquiry.name, w.form.email + ': ' + enquiry.email, w.form.topic + ': ' + o];
          if (enquiry.topic === 'collaboration' && Object.hasOwn(I8, enquiry.partner ?? '')) {
            d.push(w.form.discipline + ': ' + I8[enquiry.partner][i]);
          }
          d.push(w.label.reference + ': ' + reference);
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
        })(receipt, lang)
      : null;
  return (
    <section className="kb-confirmation" aria-labelledby="contact-result">
      <span className="kb-confirm-mark" aria-hidden="true">
        {m ? '↗' : '✓'}
      </span>
      <h2 id="contact-result" tabIndex={-1} ref={d}>
        {m ? w.status.emailDraftReady : w.status.enquirySent}
      </h2>
      <p>{m ? r.draftNote : r.acceptedNote}</p>
      <p className="kb-receipt">
        {w.label.reference} <strong>{receipt.reference}</strong>
      </p>
      {m && (
        <>
          <a className="gold-button" href={m.href}>
            {w.action.openEmailDraft} <span aria-hidden="true">↗</span>
          </a>
          <ManualCopy lang={lang} subject={m.subject} body={m.body} />
        </>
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
function EnquiryForm({ lang, initialTopic = '', initialPartner = '' }) {
  let w = ui(lang);
  let r = own[lang];
  let both = pick(lang);
  let [d, p] = useState(false);
  let [u, h] = useState('');
  // What has been typed and the receipt stay in this tab, so that the other language finds them: k is
  // { name, email, topic, partner, message, from, request } until it is sent, g is { reference, delivery, enquiry, request }
  // until it is dismissed.
  let [g, b] = useDraft('contact-receipt', null);
  let [k, j] = useDraft('contact', null);
  let f = useRef(null);
  let y = useRef(null);
  let v = useRef(false);
  let n = useRef(false);
  let x = +(lang !== 'hu');
  // A link that names a topic is newer than a draft begun under another address; under the same address the draft knows better.
  let from = initialTopic + '/' + initialPartner;
  let same = k?.from === from;
  let topic = same ? k.topic : initialTopic || k?.topic;
  let partner = same ? k.partner : initialPartner || k?.partner;
  let typed = {
    name: String(k?.name ?? ''),
    email: String(k?.email ?? ''),
    topic: Object.hasOwn(vp, topic ?? '') ? topic : '',
    partner: Object.hasOwn(I8, partner ?? '') ? partner : '',
    message: String(k?.message ?? ''),
  };
  // An edited text is a new message for the server, so the draft forgets which request it was.
  let keep = (field) => (e) =>
    j({
      ...typed,
      [field]: e.target.value,
      from,
    });
  useEffect(() => {
    if (!g && v.current) {
      y.current?.focus();
      v.current = false;
    }
  }, [g]);
  if (whole(g)) {
    return (
      <Receipt
        lang={lang}
        receipt={g}
        arrived={n.current}
        onReturn={() => {
          // An enquiry still to be sent from the visitor's own mail comes back for editing; one that has been sent leaves nothing behind.
          let e = g.delivery === 'email_draft' ? g.enquiry : null;
          j(
            e
              ? {
                  ...e,
                  from,
                  request: g.request ?? null,
                }
              : null,
          );
          f.current = e ? (g.request ?? null) : null;
          v.current = true;
          n.current = false;
          b(null);
        }}
      />
    );
  } else {
    return (
      <form
        className="kb-enquiry-form"
        method="post"
        action="/api/contact"
        aria-busy={d}
        onChange={() => {
          f.current = null;
        }}
        onSubmit={async function (a) {
          a.preventDefault();
          if (d) {
            return;
          }
          let t = Object.fromEntries(new FormData(a.currentTarget).entries());
          if (String(t.name || '').trim().length < 2 || String(t.message || '').trim().length < 10) {
            h(w.error.form.contactInvalid);
            return;
          }
          h('');
          p(true);
          f.current ??= k?.request ?? globalThis.crypto?.randomUUID?.() ?? null;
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
              let e = {
                name: String(t.name),
                email: String(t.email),
                message: String(t.message),
                topic: t.topic,
                partner: t.topic === 'collaboration' && typeof t.partner == 'string' && Object.hasOwn(I8, t.partner) ? t.partner : '',
              };
              n.current = true;
              j(null);
              b({
                reference: s.reference,
                delivery: s.delivery,
                enquiry: e,
                request: f.current,
              });
            } else {
              if (a.status === 409) {
                f.current = null;
              }
              h(a.status === 429 ? w.error.rateLimit : a.status === 400 ? w.error.form.contactInvalid : w.error.form.contactNotSaved);
            }
          } catch {
            h(w.error.form.contactNotSaved);
          } finally {
            p(false);
          }
        }}
        aria-labelledby="contact-form-heading"
      >
        <h2 id="contact-form-heading">{r.form}</h2>
        <div className="kb-fields-together">
          <label htmlFor="name">
            {w.form.name}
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
            />
          </label>
          <label htmlFor="email">
            {w.form.email}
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
            />
          </label>
        </div>
        <label htmlFor="topic">
          {w.form.topic}
          <select id="topic" name="topic" disabled={d} value={typed.topic} required={true} onChange={keep('topic')}>
            <option value="">{w.form.topicPlaceholder}</option>
            {Object.entries(vp).map(([e, a]) => (
              <option value={e} key={e}>
                {a[x]}
              </option>
            ))}
          </select>
        </label>
        {typed.topic === 'collaboration' && (
          <label htmlFor="partner">
            {w.form.discipline}
            <select id="partner" name="partner" disabled={d} value={typed.partner} onChange={keep('partner')}>
              <option value="">{w.form.disciplinePlaceholder}</option>
              {Object.entries(I8).map(([e, a]) => (
                <option value={e} key={e}>
                  {a[x]}
                </option>
              ))}
            </select>
          </label>
        )}
        <label htmlFor="message">
          {w.form.message}
          <textarea
            id="message"
            name="message"
            value={typed.message}
            onChange={keep('message')}
            readOnly={d}
            rows={6}
            required={true}
            minLength={10}
            maxLength={5000}
            aria-describedby="message-length"
          />
          <span className="kb-input-hint" id="message-length">
            {w.form.messageLength}
          </span>
        </label>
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
          <p className="kb-form-error" role="alert">
            {u}
          </p>
        )}
        <button type="submit" className="gold-button" disabled={d}>
          {d ? w.status.sending : w.action.sendMessage} <span aria-hidden="true">↗</span>
        </button>
      </form>
    );
  }
}
function PrefilledEnquiryForm({ lang }) {
  let a = useSearchParams();
  let t = a.get('topic') || '';
  let i = a.get('partner') || '';
  return <EnquiryForm lang={lang} initialTopic={Object.hasOwn(vp, t) ? t : ''} initialPartner={Object.hasOwn(I8, i) ? i : ''} key={t + '/' + i} />;
}
function ContactForm({ lang, pressPhotos }) {
  let w = ui(lang);
  let t = own[lang];
  return (
    <article className="chapter kb-contact">
      <div className="mast kb-contact-mast">
        <Scene name="desk" form="unison" lift={-0.62} first />
        <div className="chapter-wrap kb-contact-layout">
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
        <a className="kb-press-download" href="/press/kis-benedek-press-kit.pdf" download={true}>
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
