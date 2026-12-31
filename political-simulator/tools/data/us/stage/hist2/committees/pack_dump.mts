// Read-only dump of the pack's committees, persons (bioguide) and seats on the start days.
import * as D from '/home/user/vox-benedicta/political-simulator/src/usa/data.ts';
import {writeFileSync} from 'node:fs';
const bio=(r:number)=>r<0?'':D.fedPerson(r).bioguide;
const ks=D.fedCommittees().map((c:any)=>({code:c.code,ch:c.ch,type:c.type,en:c.en,hu:c.hu,maj:c.maj,min:c.min,chair:bio(c.chair),ranking:bio(c.ranking),members:c.members.map((m:any)=>[bio(m.row),m.side,m.rank])}));
const seats:any={};
for(const d of ['2001-01-21','2009-01-21','2017-01-21','2021-01-21','2025-01-21']){const n=Date.parse(d)/864e5; seats[d]=D.fedSeatsOn(n).map((t:any)=>{const p=D.fedTermParty(t,n),q=D.fedPerson(t.row);return{bio:q.bioguide,name:q.name,formal:q.formal,wd:q.wikidata,ch:t.ch,st:t.st,party:p.party,caucus:p.caucus,start:new Date(t.start*864e5).toISOString().slice(0,10)}});}
writeFileSync(process.argv[2],JSON.stringify({ks,seats}));
