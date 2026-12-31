// List rows of the "acts of the N-th Congress" pages whose text mentions appropriations, debt or budget: PL | date | title | purpose
import fs from 'node:fs';
const dir = process.argv[2], pat = /appropriat|debt|Balanced Budget|Budget Act|Fiscal Responsib|Emergency Economic|Housing and Economic Recovery|One Big|Public Law 119-21/i;
for (const c of process.argv.slice(3)) {
  const t = JSON.parse(fs.readFileSync(`${dir}/List_of_acts_of_the_${c}th_United_States_Congress.json`)).text;
  console.log('#### ' + c);
  for (const r of t.split(/\n\|-+/)) if (pat.test(r)) console.log(r.replace(/<ref[\s\S]*?(<\/ref>|\/>)/g, '').replace(/\n/g, ' ').replace(/\s+/g, ' ').slice(0, 330));
}
