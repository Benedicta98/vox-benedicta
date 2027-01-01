/**
 * A concert as a calendar file (iCalendar, RFC 5545) that every calendar app opens. It is made in the browser from
 * what the page already shows: nothing is asked of any server, and nothing is said that the page does not say.
 */
const compact = (iso) => iso.replaceAll('-', '');
/** The day after: an entry for a whole day ends with the first day it no longer covers. */
function dayAfter(iso) {
  const d = new Date(iso + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
/** Text as the format wants it: its own marks escaped, a line break written out. */
const text = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
/** No line longer than 75 bytes; what is left goes on in the next one after a space. A letter is never cut in two. */
function fold(line) {
  const bytes = new TextEncoder();
  let out = '';
  let run = '';
  let size = 0;
  for (const letter of line) {
    const n = bytes.encode(letter).length;
    if (size + n > 75) {
      out += run + '\r\n ';
      run = '';
      size = 1;
    }
    run += letter;
    size += n;
  }
  return out + run;
}
/** Budapest time, written out, so that a visitor in another part of the world gets the right hour. */
const BUDAPEST = [
  'BEGIN:VTIMEZONE',
  'TZID:Europe/Budapest',
  'BEGIN:STANDARD',
  'DTSTART:19701025T030000',
  'TZOFFSETFROM:+0200',
  'TZOFFSETTO:+0100',
  'TZNAME:CET',
  'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
  'END:STANDARD',
  'BEGIN:DAYLIGHT',
  'DTSTART:19700329T020000',
  'TZOFFSETFROM:+0100',
  'TZOFFSETTO:+0200',
  'TZNAME:CEST',
  'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
  'END:DAYLIGHT',
  'END:VTIMEZONE',
];

/**
 * { id, date: 'YYYY-MM-DD', time?: 'HH:MM', tentative, title, place, notes, url, host, now } → the text of the file.
 * Without an hour it is an entry for the whole day; with one it begins then, and no length is made up for it.
 */
export function calendarFile({ id, date, time, tentative, title, place, notes, url, host, now = new Date() }) {
  const timed = /^\d{2}:\d{2}$/.test(time ?? '');
  const stamp =
    now
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d+Z$/, '') + 'Z';
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Kis Benedek//Concert calendar//HU',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...(timed ? BUDAPEST : []),
    'BEGIN:VEVENT',
    `UID:${id}@${host}`,
    `DTSTAMP:${stamp}`,
    ...(timed
      ? [`DTSTART;TZID=Europe/Budapest:${compact(date)}T${time.replace(':', '')}00`]
      : [`DTSTART;VALUE=DATE:${compact(date)}`, `DTEND;VALUE=DATE:${compact(dayAfter(date))}`]),
    `SUMMARY:${text(title)}`,
    ...(place ? [`LOCATION:${text(place)}`] : []),
    ...(notes ? [`DESCRIPTION:${text(notes)}`] : []),
    ...(url ? [`URL:${url}`] : []),
    `STATUS:${tentative ? 'TENTATIVE' : 'CONFIRMED'}`,
    // A whole day in the calendar should not make its owner look busy from morning to night.
    ...(timed ? [] : ['TRANSP:TRANSPARENT']),
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(fold).join('\r\n') + '\r\n';
}

/** Hands the text over as a file to keep. The address made for it is given back a moment later. */
export function saveFile(name, content, type = 'text/calendar;charset=utf-8') {
  const address = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = address;
  link.download = name;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(address), 4000);
}
