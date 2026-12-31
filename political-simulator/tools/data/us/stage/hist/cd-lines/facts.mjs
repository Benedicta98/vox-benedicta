// Facts from the pack's facade (read-only): face table check, House apportionment, House members on the start days.
// usage: node --experimental-strip-types facts.mjs <faces_blocks.csv> <out.json>
import fs from 'node:fs';
const D = await import('/home/user/vox-benedicta/political-simulator/src/usa/data.ts');
const rows=fs.readFileSync(process.argv[2],'utf8').trim().split('\n').slice(1).map(l=>l.split(','));
const pop=D.facePop20(), fc=D.faceCols(); console.log(Object.keys(fc), pop.length, rows.length);
const g=D.unitGeoids('cty'), c120=D.unitGeoids('cd'); 
let bad=0,b2=0,b3=0; for(let i=0;i<rows.length;i++){ if(+rows[i][5]!==pop[i])bad++; if(g[fc.cty[i]]!==rows[i][0])b2++; if(c120[fc.cd[i]]!==rows[i][0].slice(0,2)+rows[i][1])b3++; }
console.log('face mismatches pop',bad,'county',b2,'cd120',b3,c120.slice(0,3), 'sum', pop.reduce((a,b)=>a+b,0));
console.log(D.stAll().map((s,i)=>i+':'+s.usps+':'+s.fips).join(' '));
const day=(iso)=>Math.round(Date.parse(iso+'T00:00:00Z')/864e5);
const out={apport:{},seats:{},st:D.stAll().map((s,i)=>({i,usps:s.usps,fips:s.fips,name:s.name,pop20:s.pop20}))};
for(const c of [1990,2000,2010,2020]){const v=D.seatsByCensus(c); out.apport[c]=Array.from(v); console.log(c,v.length,Array.from(v).reduce((a,b)=>a+(b>0?b:0),0));}
for(const [c,d] of [[107,'2001-01-21'],[111,'2009-01-21'],[115,'2017-01-21'],[117,'2021-01-21'],[119,'2025-01-21']]){ const s=D.fedSeatsOn(day(d)); console.log(c,Object.keys(s),JSON.stringify(Array.isArray(s)?s.slice(0,2):Object.entries(s).map(([k,v])=>[k,Array.isArray(v)||ArrayBuffer.isView(v)?Array.from(v).slice(0,3):v])).slice(0,600)); out.seats[c]=s;}
fs.writeFileSync(process.argv[3],JSON.stringify(out,(k,v)=>ArrayBuffer.isView(v)?Array.from(v):v));
