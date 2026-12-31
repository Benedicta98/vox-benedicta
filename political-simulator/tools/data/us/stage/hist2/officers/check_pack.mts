import * as D0 from '/home/user/vox-benedicta/political-simulator/src/usa/data.ts';
import {parseDay,iso} from '/home/user/vox-benedicta/political-simulator/src/core/calendar.ts';
import fs from 'node:fs'; const D=D0 as any;
const R=JSON.parse(fs.readFileSync('rows.json','utf8')); const K:any={L:'LG',A:'AG',S:'SS',T:'TR',U:'AU'};
let n=0,ok=0,sd=0;const d25=parseDay('2025-01-21');
for(const o of D.officerRows()){ if(o.startPrecision===3||o.start>d25)continue; const u=D.stAll()[o.st].usps,r=R.find((x:any)=>x.day==='2025-01-21'&&x.usps===u&&x.office===K[o.kind]); if(!r||r.status!=='held')continue; n++; const k='r'+D.realKey(o.gi); if(k===r.person_key)ok++; else console.log('PACK',u,o.kind,D.realAt(o.gi).name,k,'|',r.name,r.person_key,iso(o.start)); if(iso(o.start).slice(0,r.since.length)===r.since)sd++; else if(k===r.person_key) console.log('  since',u,o.kind,r.name,'pack',iso(o.start),o.startPrecision,'staged',r.since)}
console.log('pack officers serving since before 2025-01-21:',n,'same key',ok,'same start',sd);
let g=0,c=0;
for(const y of ['2001','2009','2017','2021','2025']){const day=y+'-01-21',d=parseDay(day),rows=R.filter((r:any)=>r.day===day&&r.status==='held');
 for(const r of rows){const b=r.person_key.slice(1); for(const t of D.governorTerms()){if('r'+D.realKey(D.giOfState(t.person))===r.person_key&&t.start<=d&&(t.end<0||t.end>d)){g++;console.log('GOV same day',day,r.usps,r.office,r.name,D.stAll()[t.st].usps)}}}
 const s=D.fedSeatsOn(d); const set=new Map<string,any>(); const walk=(v:any)=>{if(Array.isArray(v))v.forEach(walk);else if(v&&typeof v==='object'){if('row' in v&&v.row>=0)set.set('r'+D.realKey(v.row),v);else Object.values(v).forEach(walk)}};walk(s);
 for(const r of rows)if(set.has(r.person_key)){c++;console.log('CONG same day',day,r.usps,r.office,r.name)}
 console.log(day,'congress persons',set.size)}
console.log('gov',g,'cong',c, 'keys not in pack but format r:',R.filter((r:any)=>r.key_kind.startsWith('pack')&&D.realByKey(r.person_key.slice(1))<0).length);
