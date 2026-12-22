'use client';
import { Suspense, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { cI, vp, I8 } from '../lib/programme';
import Scene from '@/motion/Scene';
import Title from '@/motion/Title';

export const ADDRESS = 'benedekkis21@gmail.com';
let l = ADDRESS;
export function ManualCopy({ lang, subject, body }) {
  let r = cI[lang];
  let [c, d] = useState('');
  let m = useRef(null);
  let p = useRef(null);
  async function u(e) {
    try {
      await navigator.clipboard.writeText(e === 'address' ? l : body);
      d(e === 'address' ? r.addressCopied : r.bodyCopied);
    } catch {
      let a = e === 'address' ? m.current : p.current;
      a?.focus();
      a?.select();
      d(r.selectCopy);
    }
  }
  return (
    <details className="kb-mail-manual">
      <summary>{r.manual}</summary>
      <div className="kb-manual-fields">
        <label>
          {r.recipient}
          <input ref={m} readOnly={true} value={l} />
        </label>
        <button type="button" className="kb-copy" onClick={() => void u('address')}>
          {r.copyAddress}
        </button>
        <p className="kb-mail-subject">
          {r.subject} · {subject}
        </p>
        <label>
          {r.message}
          <textarea ref={p} rows={6} value={body} readOnly={true} />
        </label>
        <button type="button" className="kb-copy" onClick={() => void u('body')}>
          {r.copyBody}
        </button>
        <span className="kb-copy-notice" role="status">
          {c}
        </span>
      </div>
    </details>
  );
}
function Receipt({ lang, receipt, onReturn }) {
  let r = cI[lang];
  let d = useRef(null);
  useEffect(() => {
    d.current?.focus();
  }, []);
  let m =
    receipt.delivery === 'email_draft'
      ? (function (e, a) {
          let { enquiry, reference } = e;
          let r = cI[a];
          let i = +(a !== 'hu');
          let o = vp[enquiry.topic][i];
          let c = o + ' · ' + reference.slice(0, 8).toUpperCase();
          let d = [enquiry.message, '', r.name + ': ' + enquiry.name, r.email + ': ' + enquiry.email, r.topic + ': ' + o];
          if (enquiry.topic === 'collaboration' && enquiry.partner) {
            d.push(r.partner + ': ' + I8[enquiry.partner][i]);
          }
          d.push(r.ref + ': ' + reference);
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
        {m ? r.draft : r.accepted}
      </h2>
      <p>{m ? r.draftNote : r.acceptedNote}</p>
      <p className="kb-receipt">
        {r.ref} <strong>{receipt.reference}</strong>
      </p>
      {m && (
        <>
          <a className="gold-button" href={m.href}>
            {r.compose} <span aria-hidden="true">↗</span>
          </a>
          <ManualCopy lang={lang} subject={m.subject} body={m.body} />
        </>
      )}
      <button className="outline-button" type="button" onClick={onReturn}>
        {m ? r.edit : r.again}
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
function EnquiryForm({ lang, initialTopic = '', initialPartner = '' }) {
  let r = cI[lang];
  let [l, o] = useState(initialTopic);
  let [d, p] = useState(false);
  let [u, h] = useState('');
  let [g, b] = useState(null);
  let [k, j] = useState(null);
  let f = useRef(null);
  let y = useRef(null);
  let v = useRef(false);
  let x = +(lang !== 'hu');
  useEffect(() => {
    if (!g && v.current) {
      y.current?.focus();
      v.current = false;
    }
  }, [g]);
  if (g) {
    return (
      <Receipt
        lang={lang}
        receipt={g}
        onReturn={() => {
          let e = g.delivery === 'email_draft' ? g.enquiry : null;
          j(e);
          o(e?.topic ?? initialTopic);
          if (!e) {
            f.current = null;
          }
          v.current = true;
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
            h(r.invalid);
            return;
          }
          h('');
          p(true);
          f.current ??= globalThis.crypto?.randomUUID?.() ?? null;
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
              b({
                reference: s.reference,
                delivery: s.delivery,
                enquiry: e,
              });
            } else {
              if (a.status === 409) {
                f.current = null;
              }
              h(a.status === 429 ? r.busy : a.status === 400 ? r.invalid : r.fail);
            }
          } catch {
            h(r.fail);
          } finally {
            p(false);
          }
        }}
        aria-labelledby="contact-form-heading"
      >
        <h2 id="contact-form-heading">{r.form}</h2>
        <div className="kb-fields-together">
          <label htmlFor="name">
            {r.name}
            <input
              ref={y}
              id="name"
              name="name"
              defaultValue={k?.name ?? ''}
              readOnly={d}
              autoComplete="name"
              required={true}
              minLength={2}
              maxLength={100}
            />
          </label>
          <label htmlFor="email">
            {r.email}
            <input
              id="email"
              name="email"
              defaultValue={k?.email ?? ''}
              readOnly={d}
              type="email"
              autoComplete="email"
              required={true}
              maxLength={254}
            />
          </label>
        </div>
        <label htmlFor="topic">
          {r.topic}
          <select id="topic" name="topic" disabled={d} value={l} required={true} onChange={(e) => o(e.target.value)}>
            <option value="">{r.pick}</option>
            {Object.entries(vp).map(([e, a]) => (
              <option value={e} key={e}>
                {a[x]}
              </option>
            ))}
          </select>
        </label>
        {l === 'collaboration' && (
          <label htmlFor="partner">
            {r.partner}
            <select id="partner" name="partner" disabled={d} defaultValue={k?.partner ?? initialPartner}>
              <option value="">{r.optional}</option>
              {Object.entries(I8).map(([e, a]) => (
                <option value={e} key={e}>
                  {a[x]}
                </option>
              ))}
            </select>
          </label>
        )}
        <label htmlFor="message">
          {r.message}
          <textarea
            id="message"
            name="message"
            defaultValue={k?.message ?? ''}
            readOnly={d}
            rows={6}
            required={true}
            minLength={10}
            maxLength={5000}
            aria-describedby="message-length"
          />
          <span className="kb-input-hint" id="message-length">
            {lang === 'hu' ? '10–5000 karakter' : '10–5000 characters'}
          </span>
        </label>
        <div className="kb-form-trap" aria-hidden="true">
          <label htmlFor="website">Website</label>
          <input id="website" name="website" autoComplete="off" tabIndex={-1} />
        </div>
        <p className="kb-privacy-note">
          {r.privacy}{' '}
          <a href={`/${lang}/privacy/`} target="_blank">
            {lang === 'hu' ? 'Adatkezelési tájékoztató' : 'Privacy notice'}
          </a>
        </p>
        {u && (
          <p className="kb-form-error" role="alert">
            {u}
          </p>
        )}
        <button type="submit" className="gold-button" disabled={d}>
          {d ? r.sending : r.submit} <span aria-hidden="true">↗</span>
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
  let t = cI[lang];
  return (
    <article className="chapter kb-contact">
      <div className="mast kb-contact-mast">
        <Scene name="desk" form="unison" lift={-0.62} first />
        <div className="chapter-wrap kb-contact-layout">
          <section className="kb-contact-intro">
            <p className="eyebrow">{t.kicker}</p>
            <Title className="chapter-title" text={t.title} letters />
            <p className="chapter-lead">{t.intro}</p>
            <div className="kb-contact-direct">
              <span>{t.direct}</span>
              <a href={'mailto:' + l}>{l}</a>
            </div>
          </section>
          <div className="kb-form-wrap">
            <Suspense fallback={<EnquiryForm lang={lang} />}>
              <PrefilledEnquiryForm lang={lang} />
            </Suspense>
          </div>
        </div>
        <span className="art-note">{t.photoCredit}</span>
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
            {t.download}
            <small>{t.file}</small>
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
