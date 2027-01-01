'use client';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { pick, tr, ui } from '@/i18n';
import { APPLICATION_CONSENT, experiences, instruments } from '@/lib/application';
import { useDraft } from '@/lib/keep';
import { ADDRESS, ManualCopy } from '@/components/ContactForm';
import Scene from '@/motion/Scene';
import Title from '@/motion/Title';
import { models } from './Models';
import { Rail } from './Way';

/** What is typed into the form. It is kept in this tab, so a change of language does not empty a half-written application. */
const EMPTY = { name: '', email: '', experience: '', organ: '', message: '', consent: false };
/** The same rule as the server's (server/messages.js): what passes here is not sent back from there. */
const EMAIL = /^[^\s@<>"',;:]+@[^\s@<>"',;:]+\.[^\s@<>"',;:]{2,}$/;
const FIELDS = ['name', 'email', 'experience', 'organ', 'message', 'consent'];
const wrong = (f) => {
  const is = {
    name: f.name.trim().length < 2,
    email: !EMAIL.test(f.email.trim()),
    experience: !Object.hasOwn(experiences, f.experience),
    organ: !Object.hasOwn(instruments, f.organ),
    message: f.message.trim().length < 10,
    consent: !f.consent,
  };
  return FIELDS.filter((id) => is[id]);
};
/** What is missing, said beside the field it belongs to. */
const MISSING = {
  name: tr('Írd be a neved, legalább két betűvel.', 'Please enter your name, at least two letters.'),
  email: tr(
    'Ez nem tűnik teljes e-mail-címnek. Erre a címre fogok válaszolni.',
    'This does not look like a complete email address. It is where I will reply.',
  ),
  experience: tr('Válaszd ki, hol tartasz most.', 'Please choose where you are in your playing.'),
  organ: tr('Válaszd ki, min tudsz gyakorolni.', 'Please choose what you can practise on.'),
  message: tr(
    'Írj legalább egy-két mondatot arról, mit szeretnél tanulni.',
    'Please write at least a sentence or two about what you would like to learn.',
  ),
  consent: tr('A jelentkezésedet csak a hozzájárulásoddal tudom fogadni.', 'I can only accept your application with your agreement.'),
};
/*
 * An application on its way belongs to the tab, not to the page in one language: whoever changes language while
 * the answer is awaited finds the form still sending there, and the answer goes to the page that is open when it
 * comes. The number of the attempt is kept with the draft (useDraft), so a second try in either language, or after
 * a reload, carries the same number and the server knows it for the same application.
 */
const flight = { on: false, pages: new Set(), heard: new Set(), missed: null };
const watch = (f) => {
  flight.pages.add(f);
  return () => flight.pages.delete(f);
};
const fly = (on) => {
  flight.on = on;
  flight.pages.forEach((f) => f());
};
/** How long an answer is waited for before the form can be sent again. */
const PATIENCE = 30_000;

/** A receipt that has just arrived takes the focus; one found again in the other language leaves the reader where they are. */
function useArrival(arrived) {
  const head = useRef(null);
  useEffect(() => {
    if (arrived) head.current?.focus();
  }, [arrived]);
  return head;
}

function Received({ t, lang, reference, arrived, onAgain }) {
  const w = ui(lang);
  const head = useArrival(arrived);
  return (
    <section className="kb-confirmation edu-receipt" aria-labelledby="apply-result">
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
      <div className="edu-receipt-ways">
        <Link prefetch={false} className="outline-button" href={`/${lang}/education/irz`}>
          {w.action.tryIrzMeanwhile}
        </Link>
        <button type="button" className="lab-text-button" onClick={onAgain}>
          {t('Másik jelentkezés írása', 'Write another application')}
        </button>
      </div>
    </section>
  );
}

/** When the site cannot keep the application itself, the visitor sends it from their own email app. */
function Draft({ t, lang, reference, form, arrived, onEdit }) {
  const w = ui(lang);
  const head = useArrival(arrived);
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
    <section className="kb-confirmation edu-receipt" aria-labelledby="apply-result">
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

/** A receipt found again in the tab is shown only if it is still whole: the choices of the form may have been renamed since. */
const whole = (r) =>
  !!r &&
  typeof r.reference === 'string' &&
  (r.delivery === 'accepted' ||
    (r.delivery === 'email_draft' && Object.hasOwn(experiences, r.form?.experience) && Object.hasOwn(instruments, r.form?.organ)));

export default function ApplyPage({ lang }) {
  const t = pick(lang);
  const w = ui(lang);
  const busy = useSyncExternalStore(
    watch,
    () => flight.on,
    () => false,
  );
  // Which of the three things that can go wrong has happened: it is said in the language of the page that shows it.
  const [error, setError] = useState('');
  // Which fields have been left, and whether sending has been tried: only then does a field say what it misses.
  const [left, setLeft] = useState([]);
  const [tried, setTried] = useState(false);
  const [arrived, setArrived] = useState(false);
  // The answer stays in this tab like the draft: the other language finds the same receipt, not an empty form.
  const [keptReceipt, keepReceipt] = useDraft('apply-receipt', null);
  const receipt = whole(keptReceipt) ? keptReceipt : null;
  const [kept, keep] = useDraft('apply', EMPTY);
  const typed = { ...EMPTY, ...kept };
  // Several fields may change before the page is drawn again (a password manager fills them at once), so the newest is held here.
  const newest = useRef(typed);
  newest.current = typed;
  const form = useRef(null);
  // Until the page answers to what is typed, the browser's own checks stand in for it.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const missing = wrong(typed);
  const says = (id) => ((tried || left.includes(id)) && missing.includes(id) ? MISSING[id][lang] : '');
  const change = (id, value) => {
    newest.current = { ...newest.current, [id]: value };
    keep(newest.current);
  };
  const field = (id, hint) => ({
    id,
    name: id,
    value: typed[id],
    onChange: (e) => change(id, e.target.value),
    onBlur: () => setLeft((seen) => (seen.includes(id) ? seen : [...seen, id])),
    'aria-invalid': says(id) ? true : undefined,
    'aria-describedby': [says(id) && `${id}-error`, hint].filter(Boolean).join(' ') || undefined,
  });
  /** Always there, so that what appears in it is read out; empty while the field is in order. */
  const problem = (id) => (
    <span className="edu-field-error" id={`${id}-error`} aria-live="polite">
      {says(id)}
    </span>
  );
  // The same number goes with every attempt at sending the same form, so a second try cannot arrive twice.
  const [request, keepRequest] = useDraft('apply-request', null);
  const texts = { busy: w.error.rateLimit, invalid: w.error.form.applicationInvalid, fail: w.error.form.applicationNotSent };
  // What a send has brought, taken by whichever page is open at that moment (this one, or the other language's).
  const settle = useRef(null);
  settle.current = (outcome) => {
    if (outcome.receipt) {
      // It has arrived: nothing is left in the tab to be sent a second time.
      if (outcome.receipt.delivery === 'accepted') {
        keep(null);
        keepRequest(null);
        setTried(false);
        setLeft([]);
      }
      setArrived(true);
      return keepReceipt(outcome.receipt);
    }
    if (outcome.again) keepRequest(null);
    setError(outcome.error);
  };
  useEffect(() => {
    const hear = (outcome) => settle.current(outcome);
    flight.heard.add(hear);
    // An answer that came while no page of the form was open has waited here.
    if (flight.missed) hear(flight.missed);
    flight.missed = null;
    return () => flight.heard.delete(hear);
  }, []);
  async function send(e) {
    e.preventDefault();
    if (flight.on) return;
    const f = Object.fromEntries(new FormData(e.currentTarget).entries());
    const open = wrong({ ...EMPTY, ...f, consent: !!f.consent });
    setTried(true);
    setError('');
    // The first field that misses something takes the focus: its own words say what.
    if (open.length) return e.currentTarget.elements[open[0]]?.focus();
    fly(true);
    const id = request ?? globalThis.crypto?.randomUUID?.() ?? null;
    if (id !== request) keepRequest(id);
    let outcome = { error: 'fail' };
    try {
      const r = await fetch('/api/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...f, consent: f.consent ? APPLICATION_CONSENT : 0, lang, requestId: id }),
        signal: AbortSignal.timeout?.(PATIENCE),
      });
      const answer = await r.json();
      if (r.ok && answer.delivery === 'email_draft') outcome = { receipt: { reference: answer.reference, delivery: 'email_draft', form: f } };
      else if (r.ok && answer.ok) outcome = { receipt: { reference: answer.reference, delivery: 'accepted' } };
      // 409: this number has already carried another text, so the next try gets a new one.
      else outcome = { error: r.status === 429 ? 'busy' : r.status === 400 ? 'invalid' : 'fail', again: r.status === 409 };
    } catch {
      // No connection, no answer in time, or an answer that cannot be read: the form stays as it is.
    }
    fly(false);
    if (flight.heard.size) flight.heard.forEach((hear) => hear(outcome));
    else flight.missed = outcome;
  }
  const back = () => {
    keepReceipt(null);
    // Back at the form the reader stands at its beginning again.
    requestAnimationFrame(() => form.current?.elements.name?.focus());
  };
  const select = (id, label, options) => (
    <div className="edu-field">
      <label htmlFor={id}>{label}</label>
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
      {problem(id)}
    </div>
  );
  const sent = receipt?.delivery === 'accepted';
  return (
    <article className="chapter ed-chapter edu kb-contact edu-apply">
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
            {/* Once the application has arrived, the first step is the one that is happening. */}
            <ol className="edu-way">
              <li aria-current={sent ? 'step' : undefined}>
                {t('Elolvasom a jelentkezésedet, és e-mailben válaszolok.', 'I read your application and reply by email.')}
              </li>
              <li>
                {t('Beszélgetünk a céljaidról, az időbeosztásról és a feltételekről.', 'We talk about your goals, the schedule and the terms.')}
              </li>
              <li>{t('Ha közösen elindulunk, meghívót küldök az IRZ-be.', 'If we begin working together, I send you an invitation to IRZ.')}</li>
            </ol>
          </section>
          <div className="kb-form-wrap" data-glow="open">
            {sent ? (
              <Received t={t} lang={lang} reference={receipt.reference} arrived={arrived} onAgain={back} />
            ) : (
              <>
                {receipt && <Draft t={t} lang={lang} reference={receipt.reference} form={receipt.form} arrived={arrived} onEdit={back} />}
                <form
                  hidden={!!receipt}
                  ref={form}
                  className="kb-enquiry-form"
                  method="post"
                  action="/api/apply"
                  aria-labelledby="apply-heading"
                  aria-busy={busy}
                  noValidate={ready}
                  onSubmit={send}
                  onChange={() => {
                    // A form that has changed is another application: it gets a number of its own.
                    if (request) keepRequest(null);
                  }}
                >
                  <h2 id="apply-heading">{t('Mesélj magadról', 'Tell me about yourself')}</h2>
                  <div className="kb-fields-together">
                    <div className="edu-field">
                      <label htmlFor="name">{w.form.name}</label>
                      <input {...field('name')} autoComplete="name" required minLength={2} maxLength={100} readOnly={busy} />
                      {problem('name')}
                    </div>
                    <div className="edu-field">
                      <label htmlFor="email">{w.form.email}</label>
                      <input
                        {...field('email')}
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        autoCapitalize="none"
                        spellCheck={false}
                        required
                        maxLength={254}
                        readOnly={busy}
                      />
                      {problem('email')}
                    </div>
                  </div>
                  {select('experience', t('Hol tartasz most?', 'Where are you in your playing?'), experiences)}
                  {select('organ', t('Min tudsz gyakorolni?', 'What can you practise on?'), instruments)}
                  <div className="edu-field">
                    <label htmlFor="message">{t('Mit szeretnél tanulni?', 'What would you like to learn?')}</label>
                    <textarea {...field('message', 'message-hint')} rows={7} required minLength={10} maxLength={5000} readOnly={busy} />
                    {problem('message')}
                    <span className="kb-input-hint" id="message-hint">
                      {t(
                        'Egy-két mű, amely foglalkoztat, már sokat elárul.',
                        'Even one or two pieces that are on your mind will tell me a great deal.',
                      )}
                    </span>
                  </div>
                  <div className="kb-form-trap" aria-hidden="true">
                    <label htmlFor="website">{t('Honlap', 'Website')}</label>
                    <input id="website" name="website" autoComplete="off" tabIndex={-1} />
                  </div>
                  <div className="edu-field">
                    <label className="edu-consent">
                      <input
                        type="checkbox"
                        name="consent"
                        value="1"
                        required
                        disabled={busy}
                        checked={!!typed.consent}
                        onChange={(e) => change('consent', e.target.checked)}
                        aria-invalid={says('consent') ? true : undefined}
                        aria-describedby={says('consent') ? 'consent-error' : undefined}
                      />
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
                    {problem('consent')}
                  </div>
                  <p className="kb-privacy-note">
                    {t(
                      '16 év alatti tanuló nevében szülő vagy gondviselő jelentkezhet.',
                      'An application for a student under 16 must be made by a parent or guardian.',
                    )}
                  </p>
                  {(error || (tried && missing.length > 0)) && (
                    <p className="kb-form-error" role="alert">
                      {texts[error] ?? w.error.invalid}
                    </p>
                  )}
                  <div className="edu-send">
                    <button type="submit" className="gold-button" disabled={busy} data-busy={busy || undefined}>
                      {busy && <i className="edu-wait" aria-hidden="true" />}
                      {busy ? w.status.sending : w.action.sendApplication}
                      {!busy && <span aria-hidden="true">↗</span>}
                    </button>
                    <p className="kb-privacy-note">
                      {t(
                        'Amit ide írsz, ebben a böngészőlapban megmarad, amíg el nem küldöd, akkor is, ha közben nyelvet váltasz.',
                        'What you write here stays in this browser tab until you send it, even if you change language on the way.',
                      )}
                    </p>
                  </div>
                </form>
              </>
            )}
          </div>
          <Rail lang={lang} here="apply" />
        </div>
      </div>
    </article>
  );
}
