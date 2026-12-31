// Source tables of the module's cast file. node cast.mjs <out.json>   Original town and people; every profile is written by hand, then centred by one rule for all (lead's decision L7.5).
import { writeFileSync } from 'node:fs';
const A='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
// each value minus the mean of the profile plus 0.5, clipped to 0.10-0.90; the same step for every person
const centre=s=>{const v=s.trim().split(/\s+/).map(Number),m=v.reduce((a,b)=>a+b,0)/v.length;return v.map(x=>Math.min(90,Math.max(10,x-m+50))/100)};
const sg=v=>v.map(x=>A[Math.round(x*63)]).join('');
// key|name|sex 0 M 1 F|born|family|amb loy cha com int neg lea  soc risk dil fam civ biz cre|wealth band|edu|neighbourhood 0 Upper Locks 1 Glassworks|loc ''=town or city|job|parents
const R=`
o1|Walter Ostrander|0|1948|fO|42 78 40 66 74 38 58 35 22 80 66 48 52 44|4|3|0||r|
o2|Nora Ostrander|1|1951|fO|30 70 62 68 82 72 44 66 26 64 70 78 30 60|4|3|0||r|
o3|Felix Ostrander|0|1974|fO|58 52 48 60 56 44 50 46 62 58 48 34 60 68|4|3|0||w1|o1,o2
o4|Ines Ostrander|1|1976|fO|50 56 44 82 72 52 46 40 44 78 56 42 46 74|4|4|0||w1|
o5|Judith Ostrander|1|1979|fO|64 36 58 66 60 58 54 62 70 54 30 52 44 56|3|3|0|New York|x3|o1,o2
o6|Ada Ostrander|1|2003|fO|54 60 50 62 66 48 52 54 40 70 50 58 38 46|4|0|0||s0|o3,o4
o7|Tobias Ostrander|0|2006|fO|36 58 60 48 58 54 34 72 56 38 60 40 34 76|4|0|0||s0|o3,o4
t1|Hugo Tran|0|1950|fT|38 74 46 58 70 50 48 52 34 84 78 44 58 40|3|1|1||w2|
t2|Minh Tran|0|1973|fT|62 62 38 64 62 56 54 38 48 76 64 40 74 42|3|2|1||w2|t1
t3|Vera Tran|1|1975|fT|56 58 66 62 64 74 60 70 42 66 58 70 56 48|3|3|1||w2|
t4|Lena Tran|1|2001|fT|66 48 56 60 58 50 58 56 64 60 42 54 58 62|3|0|1||s0|t2,t3
t5|Milo Tran|0|2009|fT|44 60 52 50 60 46 40 58 46 52 62 46 44 64|3|0|1||s0|t2,t3
b1|Edith Bellamy|1|1946|fB|60 66 54 74 70 48 72 44 30 72 60 74 42 34|4|4|0||r|
b2|Simon Bellamy|0|1970|fB|48 64 42 80 76 46 50 36 28 78 54 58 40 38|4|4|0||w3|b1
b3|Ruth Bellamy|1|1971|fB|68 54 50 70 54 66 68 52 46 74 46 50 72 36|4|3|0||w3|
b4|Owen Bellamy|0|2000|fB|40 46 64 46 56 42 44 74 66 34 40 38 48 58|4|0|0||s0|b2,b3
b5|Clara Bellamy|1|2004|fB|58 62 46 68 72 58 56 42 32 76 54 66 34 50|4|0|0||s0|b2,b3
m1|Dario Marchetti|0|1952|fM|46 76 68 50 60 64 56 78 44 62 80 52 54 36|3|1|1||r|
m2|Renata Marchetti|1|1954|fM|40 72 56 60 74 60 50 64 24 74 82 56 48 42|3|1|1||r|
m3|Paula Marchetti|1|1978|fM|64 58 52 66 58 68 66 50 58 72 62 46 70 40|3|2|1||w4|m1,m2
m4|Leo Marchetti|0|2002|fM|50 64 58 54 56 48 52 62 60 48 58 36 50 44|3|0|1||s1|m3
m5|Sofia Marchetti|1|2005|fM|62 56 60 58 64 62 58 60 48 58 52 62 46 60|3|0|1||s0|m3
q1|Martin Quill|0|1972|fQ|34 60 60 62 78 56 42 58 36 60 62 76 26 72|2|4|1||p|
q2|Iris Quill|1|1977|fQ|60 50 48 78 70 50 62 44 52 74 50 60 42 58|2|3|1||p|
q3|Conrad Quill|0|1969|fQ|44 48 54 48 52 60 40 60 50 56 44 42 62 38|2|1|1||w10|q0
q4|Amara Quill|1|2001|fQ|70 54 62 60 60 54 64 58 58 62 44 68 48 52|2|0|1||s0|q1,q2
q5|Jonas Quill|0|2007|fQ|38 58 44 56 68 40 36 40 30 64 60 48 32 70|2|0|1||s1|q1,q2
g1|Harriet Lindqvist|1|1962||66 56 58 64 60 70 66 60 40 68 40 72 44 34|3|3|0||p|
g2|Samuel Oduya|0|1965||48 66 60 72 78 62 68 56 34 74 56 78 32 50|3|4|0||p|
g3|Greta Pell|1|1968||46 70 42 66 74 48 64 40 42 76 50 64 28 30|3|2|1||p|
g4|Victor Sandoval|0|1971|fS|62 58 50 58 54 58 58 52 66 70 60 38 66 46|3|1|1||w5|
g5|Lucia Sandoval|1|1973|fS|52 54 54 72 66 60 48 58 44 66 56 58 48 80|3|4|1||w5|
g6|Noel Sandoval|0|2001|fS|52 50 48 54 60 52 46 50 54 50 52 44 54 56|3|0|1||s1|g4,g5
g7|Joan Whitlock|1|1959||44 52 40 76 82 64 52 34 24 72 44 70 34 32|4|4|0||p|
g8|Desmond Achterberg|0|1957||36 62 72 48 66 66 40 82 38 60 54 60 50 48|2|1|1||w6|
g9|Mina Thorsby|1|1980||58 42 50 70 68 46 48 56 62 66 32 74 36 72|2|3|1||w7|
g10|Caleb Rusk|0|1983||72 50 62 52 46 56 60 66 64 50 38 54 60 40|2|2|1||x2|
g11|Priya Menon|1|1984||56 58 52 70 70 58 54 54 40 74 58 66 58 44|3|3|0||x3|`;
const P=[];
const res=R.trim().split('\n').map(l=>{const [k,n,sx,b,f,t,w,e,h,loc,j,pa]=l.split('|');if(t.trim().split(/\s+/).length!==14)throw Error(k);P.push([k,centre(t)]);return [k,n,+sx,+b,f,sg(centre(t)),+w,+e,+h,loc,j,pa?pa.split(','):[]]});
const out={v:1,id:'kestrel',lang:'hu',
 town:{n:'Kestrel Ford',anchor:'2016-09-01',pop:12000,off:0,hosts:['36087','36019','25009'],quarters:[['Upper Locks',.46,1.14,.72],['Glassworks',.54,.88,.55]]},// share of people, income, owner-occupied share
 fam:[['fO','Ostrander'],['fT','Tran'],['fB','Bellamy'],['fM','Marchetti'],['fQ','Quill'],['fS','Sandoval']],
 anc:[['q0','fQ']],                              // unnamed common ancestors, for kinship only
 res:[...res.map(r=>r[0]==='q1'?[...r.slice(0,11),['q0']]:r)],
 pair:[['o1','o2',2],['o3','o4',2],['t2','t3',2],['b2','b3',2],['m1','m2',2],['q1','q2',2],['g4','g5',2]],
 tie:[['o2','g9',35],['t3','g1',40],['b3','o3',-30],['m3','g4',40],['q1','g2',55],['q2','g1',-20],['g8','m1',60],['g3','g7',35],['g10','m3',30],['t4','q4',60],['m4','g6',45],['b1','o1',25]],
 firm:[['w1','Ostrander Glass','export',[['o3',100]],62],['w2','Tran Nursery','export',[['t1',50],['t2',50]],21],['w3','Bellamy Clinic','services',[['b2',50],['b3',50]],34],['w4','Marchetti Coaches','services',[['m3',100]],27],['w5','Sandoval Building','building',[['g4',70],['g5',30]],19],['w6','Lockkeeper Café','shops',[['g8',100]],8],['w7','Kestrel Ford Ledger','media',[['x',100]],7],['w8','Towpath Homes','property',[['x',100]],6],['w9','Ford Street Market','shops',[['x',100]],24],['w10','Quill Hardware','shops',[['q3',100]],5]],
 office:{FM:'g1',FH:'g2',FP:'g3',FJ:'g7','FC-0':'g10','FC-1':'g11'},
 school:[['Kestrel Ford High School',.78],['Canal Street Technical School',.22]],
 near:[['Alder Mills',9000,14],['Stony Reach',6000,22]]};
const s=JSON.stringify(out);writeFileSync(process.argv[2],s);
const T=res.map(r=>r[5]);const m=[...Array(14)].map((_,i)=>(T.reduce((a,g)=>a+A.indexOf(g[i])/63,0)/T.length).toFixed(2));
console.log('bytes',Buffer.byteLength(s),'people',res.length,'under 18 at anchor',res.filter(r=>r[3]>=1999).length,'trait means',m.join(' '));
// balance checks of L2.2, reported only: no single person is adjusted
const out2=P.flatMap(([k,v])=>{const hi=v.filter(x=>x>0.55+1e-9).length,lo=v.filter(x=>x<0.45-1e-9).length,mean=v.reduce((a,b)=>a+b,0)/14;return hi>9||lo>9||mean<0.4||mean>0.62?[`${k}: ${hi} above 0.55, ${lo} below 0.45, mean ${mean.toFixed(3)}`]:[]});
const M=[...Array(14)].map((_,i)=>P.reduce((a,p)=>a+p[1][i],0)/P.length);
console.log('profiles outside the balance limits:',out2.length?out2.join(' | '):'none','; trait means outside 0.42-0.60:',M.map((x,i)=>[i,x]).filter(([,x])=>x<0.42||x>0.6).map(([i,x])=>`trait ${i} ${x.toFixed(3)}`).join(', ')||'none');
