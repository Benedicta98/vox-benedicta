'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowUp, ArrowUpRight, Check, ChevronUp, Play, Search, X } from 'lucide-react';
import { Or, Yq, byComposer, familyName, programmeLink } from '../lib/repertoire';
import { useRepertoireAnswer } from '../lib/publicData';
import { useAddress, useDraft } from '../lib/keep';
import { count, localize, say, tr, ui } from '@/i18n';

/** What only the repertoire says: the index and the programme a visitor puts together from the works. */
const OWN = {
  invite: tr(
    'Állíts össze saját műsort: jelöld meg a műveket, amelyeket szívesen hallanál, és küldd el őket a koncertmeghívással együtt.',
    'Put together a programme of your own: mark the works you would like to hear and send them along with a concert invitation.',
  ),
  shown: tr('{total} műből {n}', '{n} of {total} works'),
  index: tr('Mutató zeneszerzők szerint', 'Index by composer'),
  indexKey: tr('Mutató', 'Index'),
  indexEntry: tr('{name}, {works}', '{name}, {works}'),
  chosen: tr('A műsoromban', 'In my programme'),
  chosenWork: tr('A műsoromban: {name}', 'In my programme: {name}'),
  programme: tr('Műsorom', 'My programme'),
  note: tr(
    'A kiválasztott művek a meghívással együtt kerülnek a kapcsolati űrlapra.',
    'The works you have chosen go to the contact form together with your invitation.',
  ),
  clear: tr('Műsor törlése', 'Clear programme'),
  remove: tr('Eltávolítás: {name}', 'Remove: {name}'),
  added: tr('Bekerült a műsorodba: {name}. {works} van benne.', 'Added to your programme: {name}. It now has {works}.'),
  removed: tr('Kikerült a műsorodból: {name}.', 'Removed from your programme: {name}.'),
  moved: tr('{name}: {n}. a sorban.', '{name} is now number {n}.'),
  cleared: tr('A műsorod üres.', 'Your programme is empty.'),
};
const NONE = [];
const words = { hu: localize(OWN, 'hu'), en: localize(OWN, 'en') };

/** One work of the programme in the tray: its place, what it is, and the three things that can be done with it. */
function TrayWork({ lang, work, place, last, move, remove }) {
  const w = ui(lang);
  const own = words[lang];
  const title = work.title[lang];
  return (
    <li data-work={work.id}>
      <span className="rep-tray-place" aria-hidden="true">
        {String(place + 1).padStart(2, '0')}
      </span>
      <p>
        <span>{work.composer[lang]}</span>
        {title}
      </p>
      <div className="rep-tray-tools">
        <button type="button" data-do="up" disabled={place === 0} aria-label={say(w.a11y.moveUp, { name: title })} onClick={() => move(work, -1)}>
          <ArrowUp size={16} aria-hidden="true" />
        </button>
        <button type="button" data-do="down" disabled={last} aria-label={say(w.a11y.moveDown, { name: title })} onClick={() => move(work, 1)}>
          <ArrowDown size={16} aria-hidden="true" />
        </button>
        <button type="button" data-do="remove" aria-label={say(own.remove, { name: title })} onClick={(e) => remove(work, e.detail === 0)}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>
    </li>
  );
}

/**
 * The programme: it stays at the lower edge of the window while the repertoire is in sight, says how many works
 * it holds, opens into their list, and leads to the contact page with the works attached.
 */
function ProgrammeTray({ lang, works, open, setOpen, move, remove, clear }) {
  const w = ui(lang);
  const own = words[lang];
  return (
    <aside
      className="rep-tray"
      aria-label={own.programme}
      data-open={open || undefined}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !open) return;
        setOpen(false);
        e.currentTarget.querySelector('.rep-tray-head')?.focus();
      }}
    >
      <div className="rep-tray-bar">
        <button type="button" className="rep-tray-head" aria-expanded={open} aria-controls="rep-tray-list" onClick={() => setOpen(!open)}>
          <span className="rep-tray-count" aria-hidden="true">
            {works.length}
          </span>
          <span>
            <strong>{own.programme}</strong>
            <small>{count(w.label.count.works, works.length)}</small>
          </span>
          <ChevronUp size={17} aria-hidden="true" />
        </button>
        <Link
          className="gold-button rep-send"
          href={programmeLink(
            lang,
            works.map((work) => work.id),
          )}
        >
          {w.action.sendConcertInvitation} <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
      </div>
      <div className="rep-tray-body" id="rep-tray-list" hidden={!open}>
        <ol className="rep-tray-list">
          {works.map((work, at) => (
            <TrayWork lang={lang} work={work} place={at} last={at === works.length - 1} move={move} remove={remove} key={work.id} />
          ))}
        </ol>
        <div className="rep-tray-foot">
          <p>{own.note}</p>
          <button type="button" className="ap-text-link" onClick={(e) => clear(e.detail === 0)}>
            {own.clear}
          </button>
        </div>
      </div>
    </aside>
  );
}

function RepertoireCatalogue({ lang, entries }) {
  const w = ui(lang);
  const own = words[lang];
  const found = useRef('');
  const section = useRef(null);
  // What the keyboard was on before the tray was redrawn, and where it belongs afterwards: { id, what }.
  const hold = useRef(null);
  useEffect(() => {
    // A link to a work or to a composer arrives before the works do: it is followed once they are there.
    const hash = window.location.hash;
    if (!/^#(work|composer)-/.test(hash) || found.current === hash) return;
    const target = document.getElementById(hash.slice(1));
    if (target) {
      found.current = hash;
      target.scrollIntoView();
    }
  }, [entries]);
  // The filters live in the address (?repertoire=…&composer=…&status=…), so a link and the other language find them.
  const [search, setSearch] = useAddress('repertoire');
  const [keptComposer, setComposer] = useAddress('composer');
  const [keptStatus, setStatus] = useAddress('status');
  // The programme stays in the tab: the other language and a visit to another page find it as it was left.
  const [keptProgramme, setProgramme] = useDraft('programme', NONE);
  const [open, setOpen] = useDraft('programme-open', false);
  useEffect(() => {
    // The contact page sends its visitor back for more works with the programme as it stands there
    // (?programme=id,id): it is taken over, and the address lets go of it, so that the tab alone keeps it from here on.
    const query = new URLSearchParams(location.search);
    if (!query.has('programme')) return;
    const brought = [
      ...new Set(
        query
          .getAll('programme')
          .join(',')
          .split(/[^A-Za-z0-9-]+/)
          .filter(Boolean),
      ),
    ];
    setProgramme(brought.length ? brought : null);
    query.delete('programme');
    const rest = query.toString();
    try {
      history.replaceState(history.state, '', location.pathname + (rest ? `?${rest}` : '') + location.hash);
    } catch {}
  }, [setProgramme]);
  const [said, announce] = useState('');
  const terms = Or(search).split(' ').filter(Boolean);
  // A composer is written differently in the two languages: the address keeps the international form.
  const composers = [...new Map(entries.map((work) => [work.composer.en, work.composer[lang]]))].sort((a, b) => a[1].localeCompare(b[1], lang));
  const statuses = Object.entries(Yq).filter(([key]) => entries.some((work) => work.status === key));
  // What the address asks for counts only while it is there among the works.
  const composer = composers.some(([key]) => key === keptComposer) ? keptComposer : '';
  const status = statuses.some(([key]) => key === keptStatus) ? keptStatus : '';
  const shown = entries.filter(
    (work) =>
      (!composer || work.composer.en === composer) &&
      (!status || work.status === status) &&
      terms.every((term) => Or([work.composer.hu, work.composer.en, work.title.hu, work.title.en].join(' ')).includes(term)),
  );
  const groups = byComposer(shown);
  const index = groups
    .map((group) => ({ ...group, family: familyName(group.composer, lang) }))
    .sort((a, b) => a.family.localeCompare(b.family, lang) || a.key.localeCompare(b.key));
  // A work that has left the repertoire since leaves the programme too.
  const ids = Array.isArray(keptProgramme) ? keptProgramme.filter((id) => typeof id === 'string') : NONE;
  const programme = ids.map((id) => entries.find((work) => work.id === id)).filter(Boolean);
  const chosen = new Set(programme.map((work) => work.id));
  const keep = (works) => setProgramme(works.length ? works.map((work) => work.id) : null);
  useEffect(() => {
    const wish = hold.current;
    if (!wish) return;
    hold.current = null;
    const root = section.current;
    const row = wish.id && root?.querySelector(`.rep-tray [data-work="${CSS.escape(wish.id)}"]`);
    const next =
      row?.querySelector(`[data-do="${wish.what}"]:not(:disabled)`) ??
      row?.querySelector('[data-do]:not(:disabled)') ??
      // The tray has gone: whoever works from the keyboard goes back to the work itself, or to the search.
      (wish.keys ? ((wish.back && document.getElementById('pick-' + wish.back)) ?? root?.querySelector('.rep-searchbox input')) : null);
    next?.focus({ preventScroll: !!row });
  });
  const toggle = (work) => {
    const name = work.title[lang];
    if (chosen.has(work.id)) {
      keep(programme.filter((other) => other.id !== work.id));
      announce(say(own.removed, { name }));
    } else {
      keep([...programme, work]);
      announce(say(own.added, { name, works: count(w.label.count.works, programme.length + 1) }));
    }
  };
  const move = (work, by) => {
    const at = programme.indexOf(work);
    const to = at + by;
    if (to < 0 || to >= programme.length) return;
    const next = [...programme];
    next.splice(at, 1);
    next.splice(to, 0, work);
    hold.current = { id: work.id, what: by < 0 ? 'up' : 'down' };
    keep(next);
    announce(say(own.moved, { name: work.title[lang], n: to + 1 }));
  };
  const remove = (work, keys) => {
    const at = programme.indexOf(work);
    const near = programme[at + 1] ?? programme[at - 1];
    hold.current = { id: near?.id, what: 'remove', back: work.id, keys };
    keep(programme.filter((other) => other !== work));
    if (!near) setOpen(false);
    announce(say(own.removed, { name: work.title[lang] }));
  };
  const clear = (keys) => {
    hold.current = { back: programme[0]?.id, keys };
    keep([]);
    setOpen(false);
    announce(own.cleared);
  };
  // The tray lies over the lower edge of the list: what the keyboard reaches underneath it is brought up into sight.
  const uncover = (e) => {
    const tray = section.current?.querySelector('.rep-tray');
    if (!tray || tray.contains(e.target) || !e.target.matches?.(':focus-visible')) return;
    const under = e.target.getBoundingClientRect().bottom - tray.getBoundingClientRect().top + 14;
    if (under > 0) scrollBy({ top: under });
  };
  return (
    <div ref={section} onFocus={uncover}>
      <div className="rep-search" data-reveal="rise">
        <label className="rep-searchbox">
          <span>{w.label.repertoire.searchWorks}</span>
          <span>
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={search}
              maxLength={200}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={w.form.searchWorksPlaceholder}
            />
          </span>
        </label>
        <label>
          {w.label.composer}
          <select value={composer} onChange={(e) => setComposer(e.target.value)}>
            <option value="">{w.label.option.allComposers}</option>
            {composers.map(([key, name]) => (
              <option value={key} key={key}>
                {name}
              </option>
            ))}
          </select>
        </label>
        {statuses.length > 0 && (
          <label>
            {w.label.status}
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">{w.label.option.allStatuses}</option>
              {statuses.map(([key, name]) => (
                <option value={key} key={key}>
                  {name[lang]}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className="rep-count">
        <p role="status">
          {shown.length === entries.length ? count(w.label.count.works, shown.length) : say(own.shown, { n: shown.length, total: entries.length })}
        </p>
        {(search || composer || status) && (
          <button
            type="button"
            className="ap-text-link"
            onClick={() => {
              setSearch('');
              setComposer('');
              setStatus('');
            }}
          >
            {w.action.clearFilters}
          </button>
        )}
      </div>
      {index.length > 1 && (
        <nav className="rep-index" aria-label={own.index}>
          <span aria-hidden="true">{own.indexKey}</span>
          <ul>
            {index.map((group) => (
              <li key={group.key}>
                <a
                  href={'#composer-' + group.key}
                  aria-label={say(own.indexEntry, { name: group.composer[lang], works: count(w.label.count.works, group.works.length) })}
                >
                  {group.family}
                  {group.works.length > 1 && <sup aria-hidden="true">{group.works.length}</sup>}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
      {shown.length ? (
        <ol className="rep-groups">
          {groups.map((group) => (
            <li className="rep-group" id={'composer-' + group.key} key={group.key}>
              <h3 className="rep-composer">{group.composer[lang]}</h3>
              <ul className="rep-works">
                {group.works.map((work) => (
                  <li className="rep-row" id={'work-' + work.id} data-chosen={chosen.has(work.id) || undefined} data-glow="open" key={work.id}>
                    <div>
                      <h4>{work.title[lang]}</h4>
                      {work.status && <p className="rep-stage">{Yq[work.status][lang]}</p>}
                      {work.recordings.map((recording) => (
                        <Link
                          className="rep-recording"
                          href={`/${lang}/videos?watch=${recording.id}`}
                          aria-label={say(w.a11y.recordingLink, { title: recording.title })}
                          key={recording.id}
                        >
                          <Play size={11} aria-hidden="true" />
                          {recording.title}
                          <ArrowUpRight size={14} aria-hidden="true" />
                        </Link>
                      ))}
                    </div>
                    <button
                      type="button"
                      className="rep-pick"
                      id={'pick-' + work.id}
                      aria-pressed={chosen.has(work.id)}
                      aria-label={say(own.chosenWork, { name: work.title[lang] })}
                      onClick={() => toggle(work)}
                    >
                      <span className="rep-pick-mark" aria-hidden="true">
                        <Check size={14} strokeWidth={2.2} />
                      </span>
                      <span className="rep-pick-word" aria-hidden="true">
                        {own.chosen}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      ) : (
        <p className="rep-none">{entries.length ? w.status.empty.noWorksMatch : w.status.empty.noWorksPublished}</p>
      )}
      <p className="rep-said" role="status">
        {said}
      </p>
      {programme.length > 0 && (
        <ProgrammeTray lang={lang} works={programme} open={open === true} setOpen={setOpen} move={move} remove={remove} clear={clear} />
      )}
    </div>
  );
}

function Repertoire({ lang }) {
  // Undefined while the works are on their way, null when they did not come: neither means that nothing is published.
  const [answer, again] = useRepertoireAnswer();
  const w = ui(lang);
  // An answer without the works in it is no answer: it is asked for again, like one that did not come.
  const arrived = Array.isArray(answer?.entries);
  return (
    <section id="repertoire" className="ap-section organ-repertoire" aria-labelledby="organ-repertoire-title">
      <p className="ap-overline">{w.label.repertoire.works}</p>
      <h2 id="organ-repertoire-title" data-reveal="words">
        {w.label.repertoire.heading}
      </h2>
      <p className="ap-prose rep-invite">{words[lang].invite}</p>
      {arrived ? (
        <RepertoireCatalogue lang={lang} entries={answer.entries} />
      ) : (
        <div className="rep-count">
          <p role="status">{answer === undefined ? w.status.loadingRepertoire : w.error.repertoireLoad}</p>
          {answer !== undefined && (
            <button type="button" className="ap-text-link" onClick={again}>
              {w.action.tryAgain}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

export default Repertoire;
