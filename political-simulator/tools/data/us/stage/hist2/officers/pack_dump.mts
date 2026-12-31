import * as D0 from '/home/user/vox-benedicta/political-simulator/src/usa/data.ts';
import {parseDay} from '/home/user/vox-benedicta/political-simulator/src/core/calendar.ts';
import fs from 'node:fs'; const D=D0 as any;
const K=['gov.lg','gov.lg.elect','exec.ag','exec.sos','exec.treas','exec.aud','exec.comp','exec.edu'],out:any={st:[],r:{},real:[],off:[]};
for(let s=0;s<56;s++){out.st.push(D.stAll()[s].usps);for(const d of ['2001-01-21','2009-01-21','2017-01-21','2021-01-21','2025-01-21'])for(const k of K){const a=D.ruleAt(s,k,parseDay(d));out.r[`${out.st[s]}|${d}|${k}`]=a?[a.v,a.status,a.grade,a.back,a.hist,a.src,D.ruleCell(s,k)?.v]:null}}
for(let g=0;g<D.realCount();g++){const p=D.realAt(g);out.real.push([D.realKey(g),p.name,p.born,p.bioguide,p.wikidata,p.table])}
const own:any={};const add=(gi:number,c:string)=>{(own[D.realKey(gi)]??=[]).push(c)};
for(const o of D.officerRows())add(o.gi,'O:'+o.kind+':'+out.st[o.st]);for(const m of D.mayorRows())add(m.gi,'M:'+out.st[m.st??0]);for(const g of D.governorTerms())add(D.giOfState(g.person),'G:'+out.st[g.st]);
for(const c of D.stateChambers())for(const s of D.chamberSeats(c.row))if(s.person>=0)add(D.giOfState(s.person),c.kind+':'+out.st[c.st]);
out.own=own;fs.writeFileSync('pack.json',JSON.stringify(out));console.log(out.real.length,Object.keys(own).length,out.real[0]);
