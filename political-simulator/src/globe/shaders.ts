/** A földgömb árnyalói. Közös darabok: zaj, légköri fény; a rétegek árnyalói ezekből épülnek. */
export const DW = 128, DH = 32; // régiónkénti színek textúrája

const NOISE = `float h3(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
const mat3 RT=mat3(0.,.8,.6,-.8,.36,-.48,-.6,-.48,.64);
float fb(vec3 p,int k){ float a=.5,s=0.; for(int i=0;i<k;i++){ s+=a*n3(p); p=RT*p*2.07+vec3(3.1,1.7,9.2); a*=.52; } return s; }
`;
const MAPPING = `vec2 eq(vec3 n){ return vec2(atan(n.x,n.z)/6.2831853+.5,.5-asin(clamp(n.y,-1.,1.))/3.14159265); }
vec3 dirOf(vec2 uv){ float lo=(uv.x-.5)*6.2831853,la=(uv.y-.5)*3.14159265; return vec3(cos(la)*sin(lo),sin(la),cos(la)*cos(lo)); }
`;
/** A légkör: a napfény átengedése alacsony napállásnál (vörösödés), és a szórt égfény színe. mu: a Nap magasságának szinusza. */
const AIR = `vec3 sunT(float mu){ return exp(-vec3(.012,.030,.068)/(max(mu,-.01)+.055)); }
float dayK(float mu){ return smoothstep(-.10,.17,mu); }
vec3 skyC(float mu){ float w=exp(-pow((mu-.01)/.13,2.)); return mix(vec3(.17,.37,.78),vec3(.88,.43,.22),w*.50)*smoothstep(-.20,.22,mu); }
`;
/** a hosszúsági varraton (±180°) is helyes, szűrt mintavétel; alacsony minőségnél rögzített részletszint */
const SAMPLE = `vec2 gX,gY; void grad(vec2 u){ gX=dFdx(u); gY=dFdy(u); gX.x-=round(gX.x); gY.x-=round(gY.x); }
vec4 smp(sampler2D s,vec2 u){ return textureGrad(s,u,gX,gY); }
`;

export const SURF_VS = `layout(location=0) in vec4 aP; uniform mat4 uVP; uniform float uR; out vec3 vP; flat out float vId; void main(){ vP=aP.xyz; vId=aP.w; gl_Position=uVP*vec4(aP.xyz*uR,1.); }`;

export const SURF_FS = NOISE + MAPPING + AIR + `
in vec3 vP; flat in float vId; out vec4 o; uniform vec3 uEye,uSun; uniform sampler2D uCol,uGeo,uCloud,uData,uLamp; uniform vec2 uHov,uSel,uDr;
uniform float uLod,uTheme,uTime,uDet,uCl,uKind,uNight,uMap,uOff,uDim,uAlt,uImg,uLampK;
#ifdef LOW
#define smp(s,u) textureLod(s,u,uLod)
#else
${SAMPLE}
#endif
/* közelről a domborzat texelei kirajzolódnának: simább, 4 mintás harmadfokú szűrés */
vec4 soft(sampler2D s,vec2 u){ vec2 S=vec2(textureSize(s,0)),p=u*S-.5,f=fract(p); p-=f; vec2 f2=f*f,f3=f2*f,w0=(1.-3.*f+3.*f2-f3)/6.,w3=f3/6.,w1=(4.-6.*f2+3.*f3)/6.,w2=1.-w0-w1-w3,a=w0+w1; vec4 c=vec4(p-.5+w1/a,p+1.5+w3/(w2+w3))/S.xyxy; return mix(mix(textureLod(s,c.zw,0.),textureLod(s,c.xw,0.),a.x),mix(textureLod(s,c.zy,0.),textureLod(s,c.xy,0.),a.x),a.y); }
float ridge(float n){ return 1.-abs(2.*n-1.); }
void main(){
 vec3 N=normalize(vP); vec2 u=eq(N); vec3 V=normalize(uEye-vP),E=normalize(vec3(N.z,0.,-N.x)),T=cross(N,E); float mu=dot(N,uSun),vn=max(0.,dot(N,V)); vec3 c; float spec=0.,cs=0.;
#ifndef LOW
 grad(u);
 if(uCl>.01&&uNight>.01){ vec3 q=normalize(N+(uSun-N*mu)*.011/max(.3,mu+.1)); vec2 w=eq(q); cs=textureLod(uCloud,w+vec2(uDr.x,0.),max(1.,uLod)).r*uCl; }
#endif
 bool data=uTheme>.995; vec4 t=data?vec4(0.):smp(uCol,u),g=smp(uGeo,u); /* adatréteg alatt a felszínkép és a hullámzás nem látszik: nem is számoljuk */
 if(uKind<.5){
  float sh=g.a*2.; if(data) c=vec3(.007,.035,.062); else { c=mix(vec3(.0055,.0230,.050),vec3(.009,.056,.088),smoothstep(.01,.80,sh)); c=mix(c,vec3(.026,.125,.145),smoothstep(.35,1.05,t.a*2.)*.75*smoothstep(.45,.9,sh)); c=mix(c,t.rgb,uImg);
#ifdef LOW
  float w=n3(N*90.); c*=.92+.16*w; vec3 nn=N;
#else
  float w=n3(N*64.+uTime*.05)*.5+n3(N*210.-uTime*.09)*.5,w2=n3(N*120.+7.+uTime*.06); c*=.93+.14*w; vec3 nn=normalize(N+((w-.5)*E+(w2-.5)*T)*mix(.11,.012,smoothstep(.3,1.3,uAlt)));
#endif
  vec3 H=normalize(uSun+V); float nh=max(0.,dot(nn,H)); spec=(pow(nh,16.)*.07+pow(nh,70.)*.11+pow(nh,420.)*.12)*smoothstep(0.,.14,mu)*uNight*(1.-uMap)*(1.-uImg*smoothstep(.06,.2,t.r));
  c=mix(c,vec3(.0125,.027,.042)+vec3(.010,.026,.033)*smoothstep(.10,.95,t.a*2.),uMap); }
  c=mix(c,vec3(.035,.045,.058)*(.9+.35*sh),uTheme*.85);
 } else {
  if(uMap>.01) g=mix(g,soft(uGeo,u),min(1.,uMap*2.)); vec2 s=(g.gb-.50196)*2.; s*=abs(s)*.4; vec3 rgb=t.rgb;
#ifndef LOW
  if(uDet>.01){ float rough=clamp(length(s)*9.+g.r*.7,0.,1.); vec3 q=N*190.; float a=.5,k=0.; vec2 d=vec2(0.); for(int i=0;i<OCT;i++){ float n0=ridge(n3(q)),nx=ridge(n3(q+E*.3)),ny=ridge(n3(q+T*.3)); d+=vec2(nx-n0,ny-n0)*a; k+=a*n0; q=q*2.17+11.; a*=.62; } s+=d*(.006+.22*rough)*uDet; rgb*=1.+(k-.50)*(.16+.10*uImg+.55*rough)*uDet; }
#endif
  vec3 n=normalize(N-(E*s.x+T*s.y)*mix(mix(5.5,9.,uNight),mix(5.,8.,uMap),max(uTheme,uMap))),L0=normalize(N-E*.60+T*.60),L=normalize(mix(L0,normalize(uSun+N*.35-E*.22+T*.22),uNight)); float d=max(.18,dot(n,L))/max(.35,dot(N,L));
  c=mix(vec3(dot(rgb,vec3(.3,.55,.15))),rgb,1.06)*(.30+.84*d);
  if(uMap>.001){ vec3 b=textureLod(uCol,u,4.).rgb; float l=dot(b,vec3(.3,.55,.15)); vec3 m=mix(vec3(.100,.132,.108),vec3(.225,.198,.146),smoothstep(.0,.20,g.r)); m=mix(m,vec3(.34,.36,.37),smoothstep(.40,.75,g.r)); m=mix(m,m*b/(l+.015),.30)*mix(1.,d,.60); c=mix(c,m,uMap); }
  ivec2 q=ivec2(int(vId+uOff)%${DW},int(vId+uOff)/${DW}); vec4 m=texelFetch(uData,q,0); vec3 th=pow(m.rgb,vec3(2.2))*mix(1.,.60+.42*d,.62); if(m.a<.5) th=vec3(.060,.062,.066)*(.6+.4*d); c=mix(c,th,uTheme);
  float inS=step(uSel.x,vId)*step(vId,uSel.y),inH=step(uHov.x,vId)*step(vId,uHov.y); c*=mix(1.,mix(uDim,1.,inS),step(0.,uSel.x)); c=mix(c,c*1.25+vec3(.035),inH);
 }
 float dk=dayK(mu); vec3 Ls=sunT(mu)*dk*mix(.66,1.24,smoothstep(0.,.55,mu))*(1.-.50*cs)+vec3(.046,.068,.112); c=c*mix(vec3(1.),Ls,uNight)+sunT(mu)*spec*(1.-.8*cs)*(1.-uTheme);
 if(uLampK>.001) c+=vec3(1.,.66,.34)*pow(smp(uLamp,u).r,1.6)*uLampK*smoothstep(.06,-.14,mu);
 float far=length(uEye-vP)/uAlt,f=1.-exp(.066-.080/(vn+.07)); f=max(max(f,0.),.26*smoothstep(1.25,2.6,far)*(1.-smoothstep(.5,1.4,uAlt)));
 vec3 air=mix(vec3(.16,.34,.62),skyC(mu)+vec3(.006,.010,.020),uNight); c=mix(c,air,f*mix(1.,.55,max(uTheme*1.25,uMap*1.5))); o=vec4(c,1.); }`;

export const LINE_VS = `layout(location=0) in vec3 aA; layout(location=1) in vec3 aB; layout(location=2) in float aT; uniform mat4 uVP; uniform vec2 uPx; uniform float uW[6],uNight; out float vS; flat out int vT; out float vF; uniform vec3 uEye,uSun;
void main(){ vec4 a=uVP*vec4(aA,1.),b=uVP*vec4(aB,1.); int t=int(aT+.5); float w=uW[t]; vec2 p=a.xy/a.w,q=b.xy/b.w,d=(q-p)/uPx; float l=length(d); d=l>1e-5?d/l:vec2(1.,0.); vec2 n=vec2(-d.y,d.x); float s=float(gl_VertexID&1)*2.-1.,e=float(gl_VertexID>>1); vec4 c=e<.5?a:b; float W=w+1.; c.xy+=(n*s*W*.5+d*(e*2.-1.)*W*.25)*uPx*c.w; vec3 P=e<.5?aA:aB; vF=smoothstep(.02,.22,dot(P,normalize(uEye-P))); if(w<=0.||vF<=0.) c=vec4(2.,2.,2.,1.); gl_Position=c; vS=s*W; vT=t; if(t<4) vF*=mix(1.,mix(.50,1.,smoothstep(-.10,.12,dot(P,uSun))),uNight); }`;
export const LINE_FS = `in float vS,vF; flat in int vT; out vec4 o; uniform vec4 uC[6]; uniform float uW[6]; void main(){ float w=uW[vT]; float a=clamp((w+1.-abs(vS))*.5,0.,1.)*min(1.,w)*uC[vT].a*vF; o=vec4(uC[vT].rgb*a,a); }`;

/** pontszerű jelek: 1 = városjel, 2 = gyűrű */
export const DOT_VS = `layout(location=0) in vec3 aP; layout(location=1) in vec4 aC; layout(location=2) in float aS; uniform mat4 uVP; uniform vec2 uPx; uniform vec3 uEye; uniform float uK,uR; out vec2 vQ; out vec4 vC; void main(){ vec2 q=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.; vec4 c=uVP*vec4(aP*uR,1.); c.xy+=q*aS*uK*uPx*c.w; float v=smoothstep(.02,.2,dot(normalize(aP),normalize(uEye-aP))); if(v<=0.) c=vec4(2.,2.,2.,1.); gl_Position=c; vQ=q; vC=aC*v; }`;
export const DOT_FS = `in vec2 vQ; in vec4 vC; out vec4 o; uniform float uMode; void main(){ float r=length(vQ); if(uMode<1.5){ float a=smoothstep(1.,.78,r),k=smoothstep(.62,.5,r); vec3 c=mix(vec3(.02),vC.rgb,k); o=vec4(c*a,a)*vC.a; } else { float a=smoothstep(1.,.93,r)*smoothstep(.80,.90,r); o=vec4(vC.rgb*a,a*.5)*vC.a; } }`;

/** Éjszakai városi fény. aS: a település fényudvarának sugara kilométerben (a népességből), uKm: képpont/km, uMin: a legkisebb rajzolt sugár képpontban. */
export const LAMP_VS = MAPPING + `layout(location=0) in vec3 aP; layout(location=1) in vec4 aC; layout(location=2) in float aS; uniform mat4 uVP; uniform vec2 uPx,uDr; uniform vec3 uEye,uSun; uniform float uK,uKm,uMin,uCl; uniform sampler2D uCloud; out vec2 vQ; out vec3 vC; out float vG; flat out float vSd;
void main(){ vec2 q=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.; vec4 c=uVP*vec4(aP,1.); float r0=aS*uKm,r=max(uMin,r0),v=smoothstep(.02,.2,dot(aP,normalize(uEye-aP)))*smoothstep(.05,-.13,dot(aP,uSun))*min(1.,r0/uMin*1.6)*smoothstep(aS<4.5?.55:.10,aS<4.5?1.3:.30,r0/uMin)*uK; if(uCl>.01&&v>0.) v*=1.-.8*uCl*textureLod(uCloud,eq(aP)+vec2(uDr.x,0.),1.).r; c.xy+=q*r*uPx*c.w; if(v<=.004) c=vec4(2.,2.,2.,1.); gl_Position=c; vQ=q; vC=aC.rgb*aC.a*v; vG=smoothstep(5.,16.,r); vSd=aP.x*91.7+aP.z*37.3; }`;
export const LAMP_FS = NOISE + `in vec2 vQ; in vec3 vC; in float vG; flat in float vSd; out vec4 o; void main(){ float r=dot(vQ,vQ); float a=exp(-r*5.)*.55+exp(-r*26.)*.9-.0037; if(a<=0.) discard; if(vG>.01){ vec3 p=vec3(vQ*7.,vSd); float n=n3(p)*.6+n3(p*2.7)*.6; a*=mix(1.,.25+1.5*n*n,vG); } o=vec4(vC*a,0.); }`;

/** Égbolt a földgömb mögött (a távoli síkon): légköri perem, csillagok, napkorong */
export const FAR_VS = `out vec2 vUv; void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1., gl_VertexID==2?3.:-1.); vUv=p*.5+.5; gl_Position=vec4(p,1,1); }`;
export const AIR_FS = NOISE + AIR + `in vec2 vUv; out vec4 o; uniform mat4 uIVP; uniform vec3 uEye,uSun; uniform float uTheme,uH,uNight; void main(){ vec4 a=uIVP*vec4(vUv*2.-1.,1.,1.); vec3 d=normalize(a.xyz/a.w-uEye); float b=dot(uEye,d); vec3 p=uEye-d*b; float r=length(p); vec3 c=vec3(0.);
 vec3 q=d*190.; vec3 i=floor(q); float s=h3(i); if(s>.9965){ vec3 f=fract(q)-.5; float m=pow(fract(s*913.),4.); c+=mix(vec3(1.,.90,.78),vec3(.80,.90,1.),fract(s*371.))*(.08+.9*m)*smoothstep(.16,.0,length(f)); }
 float ds=dot(d,uSun); c+=vec3(1.,.93,.80)*(smoothstep(.99990,.99996,ds)*6.+pow(max(0.,ds),900.)*.30+pow(max(0.,ds),60.)*.05)*uNight;
 if(b<0.){ vec3 n=p/r; float h=max(0.,r-.9992),mu=dot(n,uSun),x=h/uH; float lo=exp(-x),hi=exp(-x*.30); vec3 day=mix(vec3(.16,.34,.72),skyC(mu-.05*min(x,2.)),uNight);
  float w=exp(-pow((mu+.02)/.17,2.))*uNight; vec3 g=day*lo*.95+mix(vec3(.10,.25,.66),vec3(.30,.20,.42),w*.6)*hi*.20*mix(1.,smoothstep(-.30,.30,mu),uNight)+vec3(1.,.50,.20)*pow(max(0.,ds),12.)*lo*w*.9+vec3(.010,.022,.030)*hi*uNight;
  c=c*(1.-hi)+g*mix(1.,.5,uTheme); } o=vec4(c,1.); }`;

/** Felhőzet: két réteg egy héjon (r: gomolyos, g: fátyolfelhő), külön sodródással és önárnyékkal */
export const CLOUD_FS = NOISE + MAPPING + AIR + SAMPLE + `in vec3 vP; out vec4 o; uniform sampler2D uCloud; uniform vec3 uSun,uEye; uniform float uCl,uNight; uniform vec2 uDr;
void main(){ vec3 N=normalize(vP); vec2 u=eq(N); grad(u); float a=smp(uCloud,u+vec2(uDr.x,0.)).r,h=smp(uCloud,vec2(u.x+uDr.y,u.y)).g,mu=dot(N,uSun); vec3 S=uSun-N*mu; float b=smp(uCloud,eq(normalize(N+S*.010))+vec2(uDr.x,0.)).r;

#ifdef HIGH
 a-=a*(1.-a)*(n3(N*150.)*.6+n3(N*390.)*.4)*.62;
#endif
 a=min(1.,a*1.08); float sh=clamp(1.02+(a-b)*.85-.16*b,.50,1.12),f=dot(N,normalize(uEye-vP)),A=1.-(1.-a*.90)*(1.-h*.42); A*=uCl*smoothstep(.0,.16,f);
 vec3 lit=sunT(mu+.04)*dayK(mu+.03)*mix(.70,1.,smoothstep(0.,.5,mu))*sh*vec3(.90,.92,.95)+skyC(mu)*.10+vec3(.010,.014,.022); o=vec4(mix(vec3(.55),lit,uNight)*A,A); }`;
export const CLOUD_BAKE = NOISE + MAPPING + `in vec2 vUv; out vec4 o; void main(){ vec3 n=dirOf(vec2(vUv.x,1.-vUv.y)); float la=asin(n.y),L=abs(la)*57.3; vec3 w=vec3(fb(n*2.2+1.3,6),fb(n*2.2+7.7,6),fb(n*2.2+13.1,6))-.5; vec3 q=n; q.y*=1.7; float f=fb(q*3.4+w*2.6+4.,6); float bands=.045*cos(la*8.)+.07*smoothstep(38.,60.,L)-.085*exp(-pow((L-25.)/10.,2.))+.05*exp(-pow(L/8.,2.)); float d=smoothstep(.53,.80,f+bands); d*=.60+.6*fb(n*16.+w*4.,5);
 vec3 r=n; r.y*=3.2; float c=fb(r*2.6+w*3.4+21.,5),st=fb(vec3(r.x*5.,r.y*13.,r.z*5.)+w*9.,5); float h=smoothstep(.46,.72,c+.06*smoothstep(25.,55.,L))*smoothstep(.28,.72,st); o=vec4(clamp(d,0.,1.),clamp(h,0.,1.),0.,1.); }`;

// ---------- egyszer lefutó sütések ----------
/** parttávolság: a szárazföldmaszk elmosása két sugárral (r: széles sáv, g: keskeny partsáv); uDir: irány */
export const COAST_FS = `in vec2 vUv; out vec4 o; uniform sampler2D uA; uniform vec2 uDir; void main(){ float cl=max(.12,cos((vUv.y-.5)*3.14159)); vec2 k=uDir/vec2(360.*cl,180.); vec2 s=vec2(0.); float w1=0.,w2=0.; for(int i=-10;i<=10;i++){ float x=float(i)/3.4,g=exp(-.5*x*x); s.r+=textureLod(uA,vUv+k*x*1.35,1.).r*g; w1+=g; if(i>=-6&&i<=6){ float y=float(i)/2.2,h=exp(-.5*y*y); s.g+=textureLod(uA,vUv+k*y*.34,0.).g*h; w2+=h; } } o=vec4(s.r/w1,s.g/w2,0.,1.); }`;
/** a magasság és a két irányú lejtése (Catmull–Rom-közelítés 16 mintából, az adatpontokon pontos) */
const HEIGHT = `vec3 hgt(vec2 u){ ivec2 S=textureSize(uH,0); vec2 p=u*vec2(S)-.5,f=fract(p); ivec2 b=ivec2(floor(p)); vec2 f2=f*f,f3=f2*f; vec2 w[4],d[4];
 w[0]=(-f+2.*f2-f3)*.5; w[1]=(2.-5.*f2+3.*f3)*.5; w[2]=(f+4.*f2-3.*f3)*.5; w[3]=(f3-f2)*.5; d[0]=(-1.+4.*f-3.*f2)*.5; d[1]=(-10.*f+9.*f2)*.5; d[2]=(1.+8.*f-9.*f2)*.5; d[3]=(3.*f2-2.*f)*.5;
 vec3 r=vec3(0.); for(int j=0;j<4;j++) for(int i=0;i<4;i++){ float h=texelFetch(uH,ivec2((b.x+i-1+S.x)%S.x,clamp(b.y+j-1,0,S.y-1)),0).r; r+=h*vec3(w[i].x*w[j].y,d[i].x*w[j].y,w[i].x*d[j].y); } r.yz*=vec2(S)/vec2(1440.,720.); r.x=clamp(r.x,0.,1.); return r; }
`;
/** domborzat: r magasság, gb lejtő (előjeles négyzetgyökkel tárolva), a széles parttávolság */
export const GEO_BAKE = `in vec2 vUv; out vec4 o; uniform sampler2D uH,uCoast; ` + HEIGHT + `void main(){ float cl=max(.15,sin(vUv.y*3.14159)); vec3 q=hgt(vUv); vec2 g=vec2(q.y,-q.z)*2.; g.x/=cl; g=clamp(g*2.5,-1.,1.); g=sign(g)*sqrt(abs(g)); o=vec4(q.x,g*.5+.50196,texture(uCoast,vUv).r); }`;
/** Felszínszín éghajlati közelítésből, vagy (uImg=1) a beágyazott felvételből; az alfa a keskeny partsáv */
export const COLOR_BAKE = NOISE + MAPPING + `in vec2 vUv; out vec4 o; uniform sampler2D uH,uCoast,uDry,uDay; uniform float uImg; ` + HEIGHT + `
vec3 S(float r,float g,float b){ return pow(vec3(r,g,b)/255.,vec3(2.2)); }
/* a felvétel partvonala néhány képponttal eltér a térképétől: a szárazföld és a tenger külön képet kap, és a part menti, idegen képpontok helyére a legközelebbi saját kerül */
float snowy(vec3 c){ return smoothstep(.72,.88,min(c.r,c.b)/max(.001,max(c.r,max(c.g,c.b))))*smoothstep(.22,.45,c.r); }
bool own(vec3 c,bool sea,float cold){ if(c.r>.15&&c.b>.55*c.r) return cold>.5&&snowy(c)>.5; return sea?c.b>1.6*c.r+.004&&c.b>.9*c.g:c.b<.8*max(c.r,c.g); }
vec4 photo(vec2 u,bool sea,bool any){ vec3 c=texture(uDay,u).rgb; float al=abs(u.y-.5)*180.;
 if(sea&&min(u.x,1.-u.x)<.05){ float w=(fb(vec3(u.y*130.,u.x<.5?u.x*60.:(1.-u.x)*60.,3.),4)-.5)*16.+10.,d=min(u.x,1.-u.x)*360./max(2.,w); if(d<1.) c=mix(c,texture(uDay,vec2(1.-u.x,u.y)).rgb,.5*(1.-d)); } /* a forrásképen a tengeri jég széle a ±180°-os varraton lépcsősen elugrik: itt egymásba simul */
 if(any||own(c,sea,smoothstep(28.,46.,al))) return vec4(c,1.); vec2 e=1./vec2(textureSize(uDay,0)); for(int k=1;k<=7;k++){ vec4 s=vec4(0.); for(int i=0;i<12;i++){ float a=(float(i)+.5*float(k&1))*.5236; vec2 q=vec2(u.x+cos(a)*float(k)*e.x,clamp(u.y+sin(a)*float(k)*e.y,.5*e.y,1.-.5*e.y)); vec3 d=textureLod(uDay,q,0.).rgb; if(own(d,sea,smoothstep(28.,46.,al))) s+=vec4(d,1.); } if(s.a>1.5) return vec4(s.rgb/s.a,1.); } return vec4(0.); }
/* a felvétel erdői nagyon sötétek, sivatagai majdnem fehérek: a fényesség közelebb kerül a középhez, a hó és a jég fehér marad */
vec3 landTone(vec3 c,float cold){ float l=max(.001,dot(c,vec3(.3,.55,.15))),w=snowy(c)*cold; vec3 q=mix(vec3(l),c,.80); q=mix(q,l*vec3(1.22,.98,.66),.55*smoothstep(.12,.45,l)); q*=.47*(1.-exp(-1.9*pow(l,.88)))/l; return mix(q,c*.80,w); }
vec3 seaTone(vec3 c,vec2 cf){ float ice=snowy(c),k=1.-exp(-c.g*7.); vec3 s=mix(vec3(.0058,.0225,.049),vec3(.022,.118,.145),k); s=mix(s,vec3(.016,.078,.102),smoothstep(.55,1.05,cf.g*2.)*.45); return mix(s,c*.80,ice); }
void main(){ vec2 cf=texture(uCoast,vUv).rg; float co=cf.g;
 if(uImg>.5){ bool sea=uImg>1.5; /* nyílt tenger a szárazföld képén, illetve szárazföld belseje a tenger képén: nem látszik, nem keresünk bele mintát */ if(sea?co>.985&&!own(texture(uDay,vUv).rgb,true,1.):co<.015){ o=vec4(sea?seaTone(vec3(0.,0.,.03),cf):vec3(.075,.085,.045),co); return; } vec4 p=photo(vUv,sea,!sea&&co>.97); if(p.a>.5){ o=vec4(sea?seaTone(p.rgb,cf):landTone(p.rgb,max(smoothstep(28.,36.,abs(vUv.y-.5)*180.),smoothstep(.40,.58,hgt(vUv).x))),co); return; } if(sea){ o=vec4(seaTone(vec3(0.,0.,.03),cf),co); return; } }
 vec3 n=dirOf(vec2(vUv.x,1.-vUv.y)); float lat=(.5-vUv.y)*180.,lon=(vUv.x-.5)*360.,al=abs(lat),h=hgt(vUv).x,E=h*6250.,n1=fb(n*9.,6),n2=fb(n*38.+5.,5); float a=texture(uDry,vUv).r*3.-1.2+(n1-.48)*.55+(n2-.48)*.22;
 vec3 q=mix(S(36.,62.,26.),S(58.,78.,36.),smoothstep(12.,32.,al)); q=mix(q,S(44.,58.,42.),smoothstep(47.,60.,al)); q=mix(q,S(104.,108.,64.),smoothstep(.0,.40,a+.14)); q=mix(q,S(150.,134.,92.),smoothstep(.25,.60,a));
 float red=exp(-pow((lon-133.)/15.,2.)-pow((lat+25.)/9.,2.)); vec3 des=mix(S(208.,182.,136.),S(190.,160.,112.),smoothstep(.40,.60,n1)); des=mix(des,S(176.,112.,72.),red*.85); q=mix(q,des,smoothstep(.45,.95,a));
 q=mix(q,S(116.,112.,92.),smoothstep(61.,71.,al+(n1-.48)*14.)); float rock=smoothstep(900.,3000.,E+(n2-.48)*900.); q=mix(q,mix(S(112.,102.,84.),S(146.,130.,106.),smoothstep(0.,.6,a+.2)),rock*.72); q=mix(q,S(158.,142.,116.),smoothstep(3200.,4300.,E)*.8);
 float sl=al<30.?5400.:al<46.?5400.-(al-30.)*156.:al<62.?2900.-(al-46.)*100.:max(0.,1300.-(al-62.)*72.); sl=sl*.88*(1.+.36*clamp(a,0.,1.)); float ice=smoothstep(-420.,420.,E-sl+(n2-.48)*1500.+(n1-.48)*500.);
 float gr=smoothstep(-76.,-70.,lon+(80.-lat)*.4)*smoothstep(-9.,-14.,lon)*smoothstep(59.,61.,lat); ice=max(ice,gr*smoothstep(120.,620.,E+(n2-.48)*700.)); if(lat<-60.) ice=1.;
 q*=.80+.42*n2; q=mix(q,S(236.,241.,246.)*(.90+.14*n2),clamp(ice,0.,1.)); o=vec4(q,co); }`;

/** Ív: aC szín és erő, aU: [hossz a szakasz elején, a végén, a végpont helye 0…1, megjelenés ideje], aW vastagság. A szaggatás képpontban állandó; uK: szaggatási egység / földsugár. */
export const ARC_VS = `layout(location=0) in vec3 aA; layout(location=1) in vec3 aB; layout(location=2) in vec4 aC; layout(location=3) in vec4 aU; layout(location=4) in float aW; uniform mat4 uVP; uniform vec2 uPx; uniform float uS,uT,uD; out vec4 vC; out float vS,vL; flat out float vW;
void main(){ vec4 a=uVP*vec4(aA,1.),b=uVP*vec4(aB,1.); vec2 d=(b.xy/b.w-a.xy/a.w)/uPx; float l=length(d); d=l>1e-5?d/l:vec2(1.,0.); float s=float(gl_VertexID&1)*2.-1.,e=float(gl_VertexID>>1),W=aW*uS+1.; vec4 c=e<.5?a:b; c.xy+=vec2(-d.y,d.x)*s*W*uPx*c.w*.5; if(a.w<=0.||b.w<=0.||aU.z>(uT-aU.w)/uD) c=vec4(2.,2.,2.,1.); gl_Position=c; vC=aC; vS=s*W; vL=e<.5?aU.x:aU.y; vW=W; }`;
export const ARC_FS = `in vec4 vC; in float vS,vL; flat in float vW; out vec4 o; uniform float uK; void main(){ float f=fract(vL*uK),w=fwidth(vL*uK)+.04,a=clamp((vW-abs(vS))*.5+.25,0.,1.)*smoothstep(0.,w,f)*smoothstep(.66+w,.66,f)*vC.a; if(a<.01) discard; o=vec4(vC.rgb*a,a); }`;
