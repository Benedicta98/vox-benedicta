/**
 * Az amerikai választói modell kalibrációs jelentése: több magból indított hosszú futások a választói modell és a pártok lépéseivel, egyszerű kétévenkénti választásokkal (jelöltek nélkül, enyhe elnökjelölti eltéréssel).
 * Használat: node tools/usa-voters.ts <első mag> <utolsó mag + 1> [év = 48] [free: a pártok programja is változik; különben a kezdőnapi marad] [bármi: részletes sor]
 * Mércék (adatcsomag, pack-lean.ts): tagállami arány korrelációja 4/24/40 év távolságban 0,944/0,748/0,550; tagállamok közti szórás 7,7–12,7 pont, megyéké 12,3–16,4; a képviselőházi
 * kétpárti arány kétévenkénti változásának szórása 3,57 pont; félidőben a kormányzó párt −2…−6 pont.
 * Oszlopok: l4/l24/l40 korreláció ennyi évvel később; ssd/csd tagállami/megyei szórás; c4 megyei korreláció 4 év távolságban; dH a képviselőházi változás szórása; mid a félidős eltolódás; Pm/Psd az elnökválasztási
 * arány átlaga és szórása; swing az elnökválasztások közti változásé; apm/apsd a megítélés átlaga és szórása; to részvétel; flips pártot váltó tagállamok választásonként; oth a harmadik pártok legnagyobb aránya.
 */
import { newGame } from '../src/game/newgame.ts';
import * as V from '../src/usa/voters.ts';
import { initUs } from '../src/usa/index.ts';
import { labEconomy } from '../src/usa/lab.ts';
import { isolate, run, resetQueue } from '../src/usa/hooks.ts';
import { rngFor } from '../src/usa/util.ts';
import { validate } from '../src/usa/check.ts';
import { ymd, weekday } from '../src/core/calendar.ts';
// a kalibráció a választói modellt és a pártokat méri, a választásokat lebonyolító modulok nélkül (azok jelentése: node tools/usa-lab.ts valasztas)
isolate(['rules','calendar','seats','people','parties','voters','census','start','check']);
const YEARS=Number(process.argv[4]??48), FREE=process.argv[5]==='free';
const sd=(a:number[])=>{const m=a.reduce((x,y)=>x+y,0)/a.length;return Math.sqrt(a.reduce((x,y)=>x+(y-m)**2,0)/a.length)}, mean=(a:number[])=>a.reduce((x,y)=>x+y,0)/a.length;
const cor=(a:number[],b:number[])=>{const x=mean(a),y=mean(b);let s=0,p=0,q=0;for(let i=0;i<a.length;i++){s+=(a[i]-x)*(b[i]-y);p+=(a[i]-x)**2;q+=(b[i]-y)**2;}return s/Math.sqrt(p*q)};
const rows:any[]=[];
for(let s=Number(process.argv[2] ?? 0); s < Number(process.argv[3] ?? 2);s++){
 const w: any=newGame({seed:'L'+s,mode:'observer',country:'HUN'} as any); initUs(w); const us=w.us; const snap=JSON.stringify(us.par);
 const S0=[...V.baseShares(w,'st')].slice(0,51), C0=[...V.baseShares(w,'cty')]; const ST:number[][]=[S0]; const H:any[]=[[2026,.5721]],Pn:any[]=[]; const ap:number[]=[],apd:number[][]=[]; const to:number[]=[]; const flips:number[]=[]; let last=S0.map(x=>x>.5);
 const T0=performance.now(); const end=w.day+YEARS*365.25; const csd:number[]=[], ssd:number[]=[], cl4:number[]=[]; let cPrev=C0; const coef0=V.coefficients(us); const pid:number[]=[]; let min3=0;
 while(w.day<end){ w.day++; const t=ymd(w.day); resetQueue();
  if(t.d===1){ labEconomy(w,'cycle'); run('month',w); us.at.m=w.day; if(!FREE){const o=JSON.parse(snap); us.par.length=0; us.par.push(...o);} }
  if(weekday(w.day)===0){run('week',w);us.at.w=w.day; ap.push(us.env.ap); apd.push(us.env.apd.slice());}
  if(t.d===1&&t.m===1){run('year',w);us.at.y=w.day; pid.push(us.env.pid);}
  if(t.m===11&&t.d===4&&t.y%2===0){ const pres=t.y%4===0, all=us.par.filter((p:any)=>p.end===undefined&&p.only===undefined).map((p:any)=>({pa:p.id,v:0})); const T=us.env.top, ai=all.findIndex((c:any)=>c.pa===T[0]), bi=all.findIndex((c:any)=>c.pa===T[1]);
   const h=V.resolveNation(w,all,{kind:pres?'pres':'mid',sys:'plur',day:w.day,key:'H'+t.y}); const om=h.nat.s[ai]/(h.nat.s[ai]+h.nat.s[bi]); H.push([t.y,om,us.fed.pres.p===T[0]?1:-1]); to.push(h.nat.to); min3=Math.max(min3,1-h.nat.s[ai]-h.nat.s[bi]);
   if(pres){ const q=rngFor(us,'q','q',w.day).n(0,.06); const all2=all.map((c:any)=>({...c,v:c.pa===T[0]?q:0})); const n=V.resolveNation(w,all2,{kind:'pres',sys:'plur',day:w.day,key:'P'+t.y,counties:true}); const sh=n.st.slice(0,51).map((r:any)=>r.s[ai]/(r.s[ai]+r.s[bi])); ST.push(sh); ssd.push(sd(sh)); const cs=[...n.cty!].map(x=>(1+x)/2).filter((_,c)=>C0[c]===C0[c]); csd.push(sd(cs)); const c0=cPrev.filter(x=>x===x); cl4.push(cor(cs,c0)); cPrev=cs; const now=sh.map((x:number)=>x>.5); flips.push(now.filter((x:boolean,i:number)=>x!==last[i]).length); last=now;
     const win=n.nat.s[ai]>n.nat.s[bi]?T[0]:T[1]; Pn.push(n.nat.s[ai]/(n.nat.s[ai]+n.nat.s[bi])); us._w=win; } }
  if(t.y%4===1&&t.m===1&&t.d===20&&us._w){ if(us._w!==us.fed.pres.p) us.fed.pres={h:'',p:us._w,since:w.day}; delete us._w; if (us.fed.pres.p) w.countries.USA.govSince=us.x.voters.hold.d; }
 }
 const ms=performance.now()-T0; const lag=(k:number)=>{const o:number[]=[];for(let i=0;i+k<ST.length;i++)o.push(cor(ST[i],ST[i+k]));return mean(o)};
 const dh=H.slice(1).map((x,i)=>100*(x[1]-H[i][1])), mids=H.slice(1).map((x,i)=>[x,H[i]]).filter(([x])=>x[0]%4===2).map(([x,p])=>100*(x[1]-p[1])*x[2]);
 const r={l4:lag(1),l24:YEARS>=24?lag(6):0,l40:YEARS>=40?lag(10):0,l0_48:cor(ST[0],ST[ST.length-1]),ssd:100*mean(ssd),csd:100*mean(csd),csdEnd:100*csd[csd.length-1],c4:mean(cl4),dH:sd(dh),mid:mean(mids),midsd:sd(mids),Pm:mean(Pn),Psd:100*sd(Pn),swing:100*sd(Pn.slice(1).map((x,i)=>x-Pn[i])),apm:mean(ap),apsd:sd(ap),to:mean(to),flips:mean(flips),pid:pid[pid.length-1],oth:min3,ms};
 rows.push(r); console.log(s,Object.entries(r).map(([k,v])=>k+'='+(v as number).toFixed(3)).join(' ')); if(process.argv[6]) console.log(us.env.top, Pn.map(x=>x.toFixed(3)).join(' '), 'coef',V.coefficients(us).map((x:number,i:number)=>x.toFixed(2)+'/'+coef0[i].toFixed(2)).join(' '), us.par.filter((p:any)=>p.end===undefined).length, us.env.h.length, JSON.stringify(us.x.voters).length); const v=validate(w).filter((x:string)=>/voters|env/.test(x)); if(v.length) console.log(v.slice(0,3));
}
console.log('MEAN',Object.keys(rows[0]).map(k=>k+'='+mean(rows.map(r=>r[k])).toFixed(3)).join(' '));
