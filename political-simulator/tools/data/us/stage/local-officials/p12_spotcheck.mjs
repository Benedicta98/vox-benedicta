// Spot check: for a dozen large cities where the Wikipedia infobox and Wikidata name different mayors, read the lead section of the
// infobox-named person's own Wikipedia article (one batched API request, cached) and print the sentences that mention 'mayor'.
// usage: NODE_USE_ENV_PROXY=1 node p12_spotcheck.mjs "Title A|Title B|..."   -> stage/spotcheck_wp_person_leads.tsv
import fs from 'node:fs'; import { wp, STAGE } from './wd.mjs';
const d = await wp('spotcheck_persons', { action: 'query', prop: 'revisions', rvprop: 'content|timestamp|ids', rvslots: 'main', rvsection: '0', redirects: '1', titles: process.argv[2] });
const out = [];
for (const p of d.query.pages) {
  const t = p.revisions?.[0]?.slots.main.content ?? ''; const plain = t.replace(/<ref[^>]*\/>/g, '').replace(/<ref[\s\S]*?<\/ref>/g, '').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/'''?/g, '');
  const lead = plain.slice(plain.lastIndexOf('\n}}') + 3).replace(/\s+/g, ' ');
  const sents = lead.split(/(?<=\.)\s/).filter((s) => /mayor/i.test(s)).slice(0, 2).join(' ');
  const ts = [...t.matchAll(/\|\s*(office\d*|term_start\d*|term_end\d*|succeeding\d*|predecessor\d*)\s*=\s*([^\n|]*)/g)].slice(0, 6).map((m) => `${m[1]}=${m[2].replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').trim()}`).join('; ');
  out.push([p.title, p.missing ? 'MISSING' : p.revisions[0].timestamp.slice(0, 10), ts, sents.slice(0, 330)].join('\t')); console.log(out.at(-1), '\n');
}
fs.writeFileSync(STAGE + '/spotcheck_wp_person_leads.tsv', 'title\trev_date\tinfobox_office_fields\tlead_sentences_mentioning_mayor\n' + out.join('\n') + '\n');
