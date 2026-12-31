// print sentences of the enacted-law summary matching a regex. args: file regex [width]
import fs from 'node:fs'; const [f, re, w = '700'] = process.argv.slice(2), j = JSON.parse(fs.readFileSync(f)); const s = j.summaries.at(-1);
console.log('##', f.split('/').at(-1), s.actionDate, s.actionDesc, s.updateDate);
const t = s.text.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
if (re === '.') console.log(t.slice(0, +w)); else for (const x of t.split(/(?<=[.:]) (?=[A-Z(])/)) if (new RegExp(re, 'i').test(x)) console.log(' -', x.slice(0, +w));
