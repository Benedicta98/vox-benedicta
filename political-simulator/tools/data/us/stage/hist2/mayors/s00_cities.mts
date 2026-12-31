// The pack's mayor offices -> U/tmp/hist2/mayors/cities.csv (read-only import of the facade)
import fs from 'node:fs';
const A='/home/user/vox-benedicta/political-simulator/src/usa/';
const D:any=await import(A+'data.ts'), SP:any=await import(A+'pack-people-state.ts'), PL:any=await import(A+'pack-places.ts');
const U=process.argv[2]; const q=(x:any)=>{const s=String(x??'');return /[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
const pn=PL.placeNames(), H=SP.cityHeads(), T=SP.top50Mayors(); const iso=(d:number)=>d===-1?'':new Date(d*864e5).toISOString().slice(0,10);
const out=[['city_row','geoid','place','st','usps','name','title','form','nonpartisan','gi','key','name2027','party2027','start2027','conf']];
D.mayorRows().forEach((m:any,i:number)=>out.push([i,H[i].geoid,m.place,m.st,D.stInfo(m.st).usps,pn[m.place],m.title,m.form,m.nonpartisan,m.gi,m.gi<0?'':D.realKey(m.gi),m.gi<0?'':D.realAt(m.gi).name,m.party,iso(m.start),m.confidence]as any));
fs.writeFileSync(U+'/tmp/hist2/mayors/cities.csv',out.map(r=>r.map(q).join(',')).join('\n')+'\n');
// every person of the pack, for identity resolution
const p=[['key','gi','name','born','qid','codes']];
for(let g=0;g<D.realCount();g++){const r=D.realAt(g);p.push([D.realKey(g),g,r.name,r.born??'',r.wikidata??'',D.realTerms(g).map((t:any)=>t.code+'@'+(t.start===null?'':iso(t.start))).join(' ')]as any)}
fs.writeFileSync(U+'/tmp/hist2/mayors/persons.csv',p.map(r=>r.map(q).join(',')).join('\n')+'\n');
console.log(D.realAt(0),out.length,p.length,SP.stateParties());
