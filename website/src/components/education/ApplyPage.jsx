'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { pick, ui } from '@/i18n';
import { APPLICATION_CONSENT, experiences, instruments } from '@/lib/application';
import { useDraft } from '@/lib/keep';
import { ADDRESS, ManualCopy } from '@/components/ContactForm';
import Scene from '@/motion/Scene';
import Title from '@/motion/Title';
import { models } from './Models';

/** What is typed into the form. It is kept in this tab, so a change of language does not empty a half-written application. */
const EMPTY = { name: '', email: '', experience: '', organ: '', message: '' };

function Received({ t, lang, reference }) {
  const w = ui(lang);
  const head = useRef(null);
  useEffect(() => head.current?.focus(), []);
  return (
    <section className="kb-confirmation" aria-labelledby="apply-result">
      <span className="kb-confirm-mark" aria-hidden="true">
        ✓
      </span>
      <h2 id="apply-result" tabIndex={-1} ref={head}>
        {t('Megérkezett a jelentkezésed', 'Your application has been received')}
      </h2>
      <p>
        {t(
          'Köszönöm, hogy írtál. Elolvasom, és a megadott e-mail-címen válaszolok. Ha közösen elindulunk, egy személyes meghívóval nyílik meg az IRZ-ben a tanulási tered.',
          'Thank you for writing. I will read your application and reply to the email address you gave. If we begin working together, a personal invitation will open your learning space in IRZ.',
        )}
      </p>
      <p className="kb-receipt">
        {w.label.reference} <strong>{reference}</strong>
      </p>
      <Link prefetch={false} className="outline-button" href={`/${lang}/education/irz`}>
        {w.action.tryIrzMeanwhile}
      </Link>
    </section>
  );
}

/** When the site cannot keep the application itself, the visitor sends it from their own email app. */
function Draft({ t, lang, reference, form, onEdit }) {
  const w = ui(lang);
  const head = useRef(null);
  useEffect(() => head.current?.focus(), []);
  const subject = `${t('Jelentkezés a személyes mentorprogramra', 'Application for personal mentorship')} · ${reference}`;
  const body = [
    form.message,
    '',
    `${w.form.name}: ${form.name}`,
    `${w.form.email}: ${form.email}`,
    `${t('Tapasztalat', 'Experience')}: ${t(...experiences[form.experience])}`,
    `${t('Hangszer', 'Instrument')}: ${t(...instruments[form.organ])}`,
    `${w.label.reference}: ${reference}`,
  ]
    .join('\n')
    .replace(/\r?\n/g, '\r\n');
  return (
    <section className="kb-confirmation" aria-labelledby="apply-result">
      <span className="kb-confirm-mark" aria-hidden="true">
        ↗
      </span>
      <h2 id="apply-result" tabIndex={-1} ref={head}>
        {t('Már csak el kell küldened', 'One step left: send it')}
      </h2>
      <p>
        {t(
          'A jelentkezésedből levelet készítettem. Nyisd meg, nézd át, és küldd el a saját levelezőprogramodból.',
          'Your application is ready as an email. Open it, look it over and send it from your own email app.',
        )}
      </p>
      <a className="gold-button" href={`mailto:${ADDRESS}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`}>
        {w.action.openEmailDraft} <span aria-hidden="true">↗</span>
      </a>
      <ManualCopy lang={lang} subject={subject} body={body} />
      <button className="outline-button" type="button" onClick={onEdit}>
        {w.action.backToForm}
      </button>
    </section>
  );
}

export default function ApplyPage({ lang }) {
  const t = pick(lang);
  const w = ui(lang);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reference, setReference] = useState('');
  const [draft, setDraft] = useState(null);
  const [kept, keep] = useDraft('apply', EMPTY);
  const typed = { ...EMPTY, ...kept };
  // Several fields may change before the page is drawn again (a password manager fills them at once), so the newest is held here.
  const newest = useRef(typed);
  newest.current = typed;
  const field = (id) => ({
    id,
    name: id,
    value: typed[id],
    onChange: (e) => {
      newest.current = { ...newest.current, [id]: e.target.value };
      keep(newest.current);
    },
  });
  // The same number goes with every attempt at sending the same form, so a second try cannot arrive twice.
  const request = useRef(null);
  const texts = { invalid: w.error.form.applicationInvalid, busy: w.error.rateLimit, fail: w.error.form.applicationNotSent };
  async function send(e) {
    e.preventDefault();
    if (busy) return;
    const f = Object.fromEntries(new FormData(e.currentTarget).entries());
    if (f.name.trim().length < 2 || f.message.trim().length < 10) return setError(texts.invalid);
    setError('');
    setBusy(true);
    request.current ??= globalThis.crypto?.randomUUID?.() ?? null;
    try {
      const r = await fetch('/api/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...f, consent: f.consent ? APPLICATION_CONSENT : 0, lang, requestId: request.current }),
      });
      const answer = await r.json();
      if (r.ok && answer.delivery === 'email_draft') return setDraft({ ...f, reference: answer.reference });
      if (r.ok && answer.ok) {
        // It has arrived: nothing is left in the tab to be sent a second time.
        keep(null);
        return setReference(answer.reference);
      }
      if (r.status === 409) request.current = null;
      setError(r.status === 429 ? texts.busy : r.status === 400 ? texts.invalid : texts.fail);
    } catch {
      setError(texts.fail);
    } finally {
      setBusy(false);
    }
  }
  const select = (id, label, options) => (
    <label htmlFor={id}>
      {label}
      <select {...field(id)} required disabled={busy}>
        <option value="" disabled>
          {w.form.choose}
        </option>
        {Object.entries(options).map(([k, name]) => (
          <option value={k} key={k}>
            {t(...name)}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <article className="chapter ed-chapter edu kb-contact">
      <div className="mast kb-contact-mast">
        <Scene name="console" form="voices" lift={-0.6} first />
        <div className="chapter-wrap kb-contact-layout">
          <section className="kb-contact-intro">
            <Link prefetch={false} className="ed-back" href={`/${lang}/education/learning`}>
              ← {w.nav.education.learning}
            </Link>
            <p className="eyebrow">{models.mentorship.name[lang]}</p>
            <Title className="chapter-title" text={t('Jelentkezés', 'Apply')} letters />
            <p className="chapter-lead">
              {t(
                'Írj magadról néhány mondatot. Nem kell bizonyítanod semmit: az érdekel, milyen zene vonz, hol tartasz most, és mit szeretnél megtanulni.',
                'Write a few sentences about yourself. There is nothing to prove: I would like to know what music draws you, where you are in your playing and what you would like to learn.',
              )}
            </p>
            <ol className="edu-way">
              <li>{t('Elolvasom a jelentkezésedet, és e-mailben válaszolok.', 'I read your application and reply by email.')}</li>
              <li>
                {t('Beszélgetünk a céljaidról, az időbeosztásról és a feltételekről.', 'We talk about your goals, the schedule and the terms.')}
              </li>
              <li>{t('Ha közösen elindulunk, meghívót küldök az IRZ-be.', 'If we begin working together, I send you an invitation to IRZ.')}</li>
            </ol>
          </section>
          <div className="kb-form-wrap">
            {reference ? (
              <Received t={t} lang={lang} reference={reference} />
            ) : (
              <>
                {draft && <Draft t={t} lang={lang} reference={draft.reference} form={draft} onEdit={() => setDraft(null)} />}
                <form
                  hidden={!!draft}
                  className="kb-enquiry-form"
                  method="post"
                  action="/api/apply"
                  aria-labelledby="apply-heading"
                  aria-busy={busy}
                  onSubmit={send}
                  onChange={() => {
                    request.current = null;
                  }}
                >
                  <h2 id="apply-heading">{t('Mesélj magadról', 'Tell me about yourself')}</h2>
                  <div className="kb-fields-together">
                    <label htmlFor="name">
                      {w.form.name}
                      <input {...field('name')} autoComplete="name" required minLength={2} maxLength={100} readOnly={busy} />
                    </label>
                    <label htmlFor="email">
                      {w.form.email}
                      <input {...field('email')} type="email" autoComplete="email" required maxLength={254} readOnly={busy} />
                    </label>
                  </div>
                  {select('experience', t('Hol tartasz most?', 'Where are you in your playing?'), experiences)}
                  {select('organ', t('Min tudsz gyakorolni?', 'What can you practise on?'), instruments)}
                  <label htmlFor="message">
                    {t('Mit szeretnél tanulni?', 'What would you like to learn?')}
                    <textarea
                      {...field('message')}
                      rows={7}
                      required
                      minLength={10}
                      maxLength={5000}
                      readOnly={busy}
                      aria-describedby="message-hint"
                    />
                    <span className="kb-input-hint" id="message-hint">
                      {t(
                        'Egy-két mű, amely foglalkoztat, már sokat elárul.',
                        'One or two pieces that are on your mind will already tell me a great deal.',
                      )}
                    </span>
                  </label>
                  <div className="kb-form-trap" aria-hidden="true">
                    <label htmlFor="website">{t('Honlap', 'Website')}</label>
                    <input id="website" name="website" autoComplete="off" tabIndex={-1} />
                  </div>
                  <label className="edu-consent">
                    <input type="checkbox" name="consent" value="1" required disabled={busy} />
                    <span>
                      {t(
                        'Hozzájárulok, hogy a megadott adataimat a jelentkezésem elbírálásához kezeld. ',
                        'I agree that you may use the details I have given to consider my application. ',
                      )}
                      <Link prefetch={false} href={`/${lang}/privacy`} target="_blank">
                        {w.nav.privacyNotice} {w.a11y.opensInNewTab}
                      </Link>
                    </span>
                  </label>
                  <p className="kb-privacy-note">
                    {t(
                      '16 év alatti tanuló nevében szülő vagy gondviselő jelentkezhet.',
                      'An application for a student under 16 must be made by a parent or guardian.',
                    )}
                  </p>
                  {error && (
                    <p className="kb-form-error" role="alert">
                      {error}
                    </p>
                  )}
                  <button type="submit" className="gold-button" disabled={busy}>
                    {busy ? w.status.sending : w.action.sendApplication} <span aria-hidden="true">↗</span>
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
