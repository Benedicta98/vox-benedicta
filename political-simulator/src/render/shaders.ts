/** Árnyalók: fizikai alapú anyagmodell, árnyékok, besugárzás-rács, utófeldolgozás. */
export const NOISE = `
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec2 h22(vec2 p){ float n=h21(p); return vec2(n,h21(p+n+17.17)); }
float vn(vec2 p,float per){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); vec2 a=mod(i,per),b=mod(i+1.,per); return mix(mix(h21(a),h21(vec2(b.x,a.y)),f.x),mix(h21(vec2(a.x,b.y)),h21(b),f.x),f.y); }
float fbm(vec2 p,float per,int o){ float s=0.,a=.5,t=0.; for(int i=0;i<o;i++){ s+=a*vn(p+float(i)*7.3*0.,per); t+=a; p*=2.; per*=2.; a*=.5; } return s/t; }
vec2 vor(vec2 p,float per){ vec2 i=floor(p),f=fract(p); float a=9.,b=9.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),o=h22(mod(i+g,per)); float d=length(g+o-f); if(d<a){b=a;a=d;}else if(d<b)b=d; } return vec2(a,b); }`;

/** Anyagminták egyszeri „sütése” textúratömbbe: magasság, albedó- és érdességváltozás; a normálist a magasságból számoljuk. */
export const BAKE_FS = `in vec2 vUv; out vec4 o; uniform int uLayer; ${NOISE}
vec3 S(vec2 u){ // x: magasság, y: albedó (0..1, .5 semleges), z: érdesség (.5 semleges)
  if(uLayer==0){ float n=fbm(u*32.,32.,4); return vec3(n*.35, .5+.10*(fbm(u*4.,4.,4)-.5), .5+.35*(n-.5)); }
  if(uLayer==1){ float w=fbm(vec2(u.x*6.,u.y*1.),0.+6.,3); float r=u.x*22.+w*5.; float ring=.5+.5*sin(r*6.2831/1.); ring=pow(ring,1.6); float fib=vn(vec2(u.x*240.,u.y*6.),240.); float pore=smoothstep(.80,.97,vn(vec2(u.x*200.,u.y*14.),200.)); float broad=fbm(vec2(u.x*3.,u.y*1.),3.,3); return vec3(.6-pore*.6+.12*fib, .5+.24*(ring-.5)*.8+.20*(fib-.5)-.30*pore+.26*(broad-.5), .5+.2*(fib-.5)+.35*pore); }
  if(uLayer==2){ vec2 v=vor(u*46.,46.),w=vor(u*92.+3.,92.); float c=smoothstep(.0,.22,v.y-v.x), d=smoothstep(.0,.3,w.y-w.x); return vec3(c*.7+d*.25+.05*fbm(u*64.,64.,2), .5+.10*(c-.6)+.12*(fbm(u*6.,6.,3)-.5), .5-.16*(c-.5)); }
  if(uLayer==3){ vec2 q=u*96.; float a=abs(sin(q.x*3.14159)),b=abs(sin(q.y*3.14159)); float ch=mod(floor(q.x)+floor(q.y),2.); float t=mix(a*sqrt(1.-b*b*.4),b*sqrt(1.-a*a*.4),ch); float n=vn(q*3.,288.); return vec3(t*.85+n*.15, .5+.26*(t-.6)+.18*(n-.5)+.06*(fbm(u*5.,5.,3)-.5), .5+.1*(n-.5)); }
  if(uLayer==4){ float a=vn(u*150.,150.),b=vn(u*300.+9.,300.); vec2 v=vor(u*110.,110.); float t=(1.-v.x)*.7+.3*b; return vec3(t, .5+.34*(t-.55)+.20*(a-.5)+.14*(fbm(u*5.,5.,3)-.5), .5+.1*(a-.5)); }
  if(uLayer==5){ vec2 q=u*3.; float w=fbm(q,3.,5); float w2=fbm(q*2.+w*2.,6.,5); float v=abs(sin(6.2831*(u.x*1.+u.y*2.)+7.*w)); float vein=pow(1.-v,9.)*(.4+.9*w2); float v2=pow(1.-abs(sin(6.2831*(u.x*3.-u.y*2.)+9.*w2)),16.)*.6; float cloud=fbm(q*1.+4.,3.,4); return vec3(.5+.02*w2, .5+.30*(cloud-.5)-.40*vein-.22*v2, .5+.18*vein); }
  if(uLayer==6){ float a=fbm(u*8.,8.,6),b=fbm(u*64.,64.,3); float p=smoothstep(.76,.9,vn(u*70.,70.)); return vec3(a*.3+b*.35-p*.35, .5+.26*(a-.5)+.14*(b-.5)-.12*p, .5+.2*(b-.5)); }
  if(uLayer==7){ float a=vn(vec2(u.x*4.,u.y*420.),420.),b=vn(vec2(u.x*9.+3.,u.y*210.),210.); float t=.6*a+.4*b; return vec3(t*.5, .5+.10*(t-.5), .5+.34*(t-.5)); }
  if(uLayer==8){ vec2 v=vor(u*60.,60.),w=vor(u*120.+5.,120.); float c=smoothstep(0.,.35,v.y-v.x); float pore=smoothstep(.13,.02,w.x); float bl=fbm(u*5.,5.,4); return vec3(.55*c-.5*pore+.2*vn(u*180.,180.), .5+.26*(bl-.5)+.05*(c-.6)-.12*pore, .5+.34*(fbm(u*16.,16.,3)-.5)+.1*(1.-c)); }
  if(uLayer==9){ float cl=vn(vec2(u.x*22.,u.y*2.),22.); float a=vn(vec2(u.x*220.+cl*8.*0.,u.y*3.),220.),b=vn(vec2(u.x*90.,u.y*2.),90.); float t=.5*a+.3*b+.2*cl; return vec3(t, .5+.55*(t-.5), .5+.2*(a-.5)); }
  if(uLayer==10){ vec2 q=u*vec2(4.,8.); q.x+=.5*mod(floor(q.y),2.); vec2 f=fract(q),id=vec2(mod(floor(q.x),4.),mod(floor(q.y),8.)); vec2 e=min(f,1.-f)*vec2(2.,1.); float j=smoothstep(0.,.045,min(e.x,e.y)); float n=fbm(u*24.,24.,5); return vec3(j*.8+n*.25, .5+.16*(h21(id+3.)-.5)+.22*(n-.5)-.22*(1.-j), .5+.2*(n-.5)); }
  if(uLayer==11){ vec2 v=vor(u*14.,14.); float j=smoothstep(.02,.16,v.y-v.x); float n=fbm(u*48.,48.,4); return vec3(j*(.8-.5*v.x)+n*.2, .5+.25*(n-.5)-.3*(1.-j), .5+.3*(n-.5)-.1*j); }
  return vec3(.5);
}
void main(){ float e=1./512.; vec3 s=S(vUv); float hx=S(vUv+vec2(e,0)).x,hy=S(vUv+vec2(0,e)).x; vec2 n=clamp(vec2(s.x-hx,s.x-hy)*2.2,-1.,1.); o=vec4(n*.5+.5,clamp(s.yz,0.,1.)); }`;

export const SCENE_VS = `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aUv; layout(location=3) in vec4 aC;
layout(location=8) in vec4 iA; layout(location=9) in vec4 iB; layout(location=10) in vec4 iC; layout(location=11) in vec4 iT; layout(location=12) in vec4 iX;
#ifdef SKIN
layout(location=4) in vec4 aJ; layout(location=5) in vec4 aW; layout(location=6) in vec4 aMa; layout(location=7) in vec4 aMb;
uniform highp sampler2D uBones; uniform vec4 uF0,uF1; uniform vec3 uEye; uniform vec3 uMouth;
mat4 bone(int j,int r){ int x=j*3; vec4 a=texelFetch(uBones,ivec2(x,r),0),b=texelFetch(uBones,ivec2(x+1,r),0),c=texelFetch(uBones,ivec2(x+2,r),0); return mat4(a.x,b.x,c.x,0., a.y,b.y,c.y,0., a.z,b.z,c.z,0., a.w,b.w,c.w,1.); }
#endif
uniform mat4 uModel,uVP; uniform int uInst;
out vec3 vW,vN; out vec2 vUv; out vec4 vC; out vec4 vT; out vec4 vX; out vec3 vL;
void main(){
  vec3 p=aP,n=aN;
#ifdef SKIN
  // arcmozgás: az állkapocs, az ajkak, a szemhéj és a szemöldök analitikus alakváltozása súlyokkal
  { float jw=aMa.x*2.-1.; // −1..0: felső ajak, 0..1: alsó állkapocs
    float jaw=uF0.x; float low=max(jw,0.); float a=-jaw*.30*low; vec3 q=p-vec3(0.,uMouth.y+.030,uMouth.z-.085); float ca=cos(a),sa=sin(a); vec3 q2=vec3(q.x,ca*q.y+sa*q.z,-sa*q.y+ca*q.z); p=mix(p,p+q2-q,step(1e-4,low));
    p.y+=uF0.w*max(-jw,0.)*.006; // felső ajak emelése
    float lip=aMa.y; p.x+= (p.x-uMouth.x)*lip*(uF0.y*.24-uF0.z*.34); p.z+=lip*uF0.z*.0075-lip*uF0.y*.003;
    float cor=aMa.z; p.y+=cor*uF1.z*.0055; p.x+=sign(p.x)*cor*uF1.z*.0022; p.z-=cor*uF1.z*.002;
    float br=aMa.w; p.y+=br*uF1.x*.0065; p.y-=br*uF1.y*.004; p.x-=sign(p.x)*br*uF1.y*.0018;
    float lu=aMb.x,ll=aMb.y; if(lu+ll>.001){ vec3 e=vec3(sign(p.x)*uEye.x,uEye.yz); float bl=lu*uF1.w*.95-ll*uF1.w*.16; float c2=cos(bl),s2=sin(bl); vec3 r=p-e; p=e+vec3(r.x,c2*r.y-s2*r.z,s2*r.y+c2*r.z); }
  }
  int row=int(iX.w+.5); mat4 M=bone(int(aJ.x),row)*aW.x+bone(int(aJ.y),row)*aW.y+bone(int(aJ.z),row)*aW.z+bone(int(aJ.w),row)*aW.w;
  p=(M*vec4(p,1.)).xyz; n=mat3(M)*n;
#endif
  vL=aP;
  if(uInst==1){ mat3 R=mat3(iA.xyz,iB.xyz,iC.xyz); p=vec3(dot(iA,vec4(p,1.)),dot(iB,vec4(p,1.)),dot(iC,vec4(p,1.))); n=vec3(dot(iA.xyz,n),dot(iB.xyz,n),dot(iC.xyz,n)); }
  vec4 w=uModel*vec4(p,1.); vW=w.xyz; vN=mat3(uModel)*n; vUv=aUv; vC=aC; vT=iT; vX=iX; gl_Position=uVP*w;
}`;

export const LIGHTS = `
#define NL 12
uniform int uNL; uniform vec4 uL0[NL],uL1[NL],uL2[NL],uL3[NL]; uniform mat4 uLM[4]; uniform sampler2DArrayShadow uShadow; uniform float uShadowPx;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float shadow(int k,vec3 w,vec3 n,float rad){ vec4 q=uLM[k]*vec4(w+n*.012,1.); if(q.w<=0.) return 1.; vec3 c=q.xyz/q.w*.5+.5; if(any(lessThan(c.xy,vec2(0.)))||any(greaterThan(c.xy,vec2(1.)))||c.z>1.) return 1.;
#ifdef CHEAP
  return texture(uShadow,vec4(c.xy,float(k),c.z-.0006));
#else
  float s=0.,a=ign(gl_FragCoord.xy)*6.2831; float r=rad*uShadowPx; for(int i=0;i<TAPS;i++){ float t=sqrt((float(i)+.5)/float(TAPS)); float b=a+float(i)*2.399963; s+=texture(uShadow,vec4(c.xy+vec2(cos(b),sin(b))*t*r,float(k),c.z-.0004-.0004*t*rad)); } return s/float(TAPS);
#endif
}
vec3 light(int i,vec3 w,vec3 n,out vec3 L){ vec4 a=uL0[i],b=uL1[i],c=uL2[i],d=uL3[i]; float at=1.; if(a.w>.5&&a.w<1.5){ L=-c.xyz; } else { vec3 t=a.xyz-w; float l2=dot(t,t); L=t/sqrt(l2); at=1./(l2+.06); float f=l2/(b.w*b.w); f=clamp(1.-f*f,0.,1.); at*=f*f; if(a.w<.5) { float s=clamp((dot(-L,c.xyz)-c.w)/max(1e-4,d.x-c.w),0.,1.); at*=s*s; } } if(at<=0.) return vec3(0.); if(d.y>=0.&&dot(n,L)>-.5) at*=shadow(int(d.y),w,n,d.z); return b.rgb*at; }`;

export const SCENE_FS = (`
in vec3 vW,vN; in vec2 vUv; in vec4 vC; in vec4 vT; in vec4 vX; in vec3 vL; out vec4 o;
uniform vec3 uCam; uniform vec3 uBase,uEmis; uniform vec4 uPbr; uniform vec4 uDet; uniform int uKind,uTint; uniform float uAlpha,uClip; uniform sampler2DArray uDetail; uniform sampler2D uTex; uniform vec4 uTexR;
uniform samplerCube uEnv; uniform vec3 uEnvPos,uEnvMin,uEnvMax; uniform float uEnvK; uniform sampler3D uPr0,uPr1,uPr2; uniform vec3 uPrMin,uPrSize; uniform vec3 uAmb;
uniform sampler2D uAO; uniform vec2 uPx; uniform int uHasAO; uniform sampler2D uMirror; uniform int uHasMirror; uniform float uMirrorY; uniform float uTime; uniform vec4 uFog;
` + LIGHTS + `
vec3 irr(vec3 w,vec3 n){ vec3 t=clamp((w+n*.12-uPrMin)/uPrSize,0.,1.); vec4 a=texture(uPr0,t),b=texture(uPr1,t),c=texture(uPr2,t); vec3 c0=a.rgb,cx=vec3(a.a,b.rg),cy=vec3(b.ba,c.r),cz=c.gba; return max(vec3(0.),c0+(cx*n.x+cy*n.y+cz*n.z)); }
vec3 boxed(vec3 w,vec3 r){ vec3 a=(uEnvMax-w)/r,b=(uEnvMin-w)/r; vec3 m=max(a,b); float d=min(min(m.x,m.y),m.z); return w+r*max(d,0.)-uEnvPos; }
vec2 brdfE(float r,float v){ vec4 c0=vec4(-1.,-.0275,-.572,.022),c1=vec4(1.,.0425,1.04,-.04); vec4 q=r*c0+c1; float a=min(q.x*q.x,exp2(-9.28*v))*q.x+q.y; return vec2(-1.04,1.04)*a+q.zw; }
float D(float a,float h){ float a2=a*a,d=h*h*(a2-1.)+1.; return a2/(3.14159*d*d); }
float V_(float a,float v,float l){ float k=a*.5+.0; return .25/((v*(1.-k)+k)*(l*(1.-k)+k)); }
mat3 frame(vec3 n,vec3 p,vec2 u){ vec3 a=dFdx(p),b=dFdy(p); vec2 c=dFdx(u),d=dFdy(u); vec3 e=cross(b,n),f=cross(n,a); vec3 t=e*c.x+f*d.x,s=e*c.y+f*d.y; float m=inversesqrt(max(max(dot(t,t),dot(s,s)),1e-20)); return mat3(t*m,s*m,n); }
void main(){
  if(uClip>-90.&&vW.y<uClip) discard;
  vec3 N=normalize(vN),V=normalize(uCam-vW),G=N; float nv=dot(N,V); if(uKind==5||uKind==2){ if(nv<0.) { N=-N; G=N; } }
  vec3 alb=uBase*vC.rgb; float rough=uPbr.x,metal=uPbr.y; if(uTint==1) alb*=vT.rgb; else if(uTint==2) alb*=vX.rgb; else if(uTint==3) alb*=mix(vec3(1.),vec3(.34,.24,.19),vT.a);
  vec3 em=uEmis;
#ifndef CHEAP
  if(uDet.x>=0.){ vec2 u=vUv*uDet.y; vec4 d=texture(uDetail,vec3(u,uDet.x)); vec2 q=(d.xy*2.-1.)*uDet.z; mat3 T=frame(N,vW,u); vec3 nn=normalize(T*vec3(q,1.)); if(all(greaterThan(abs(nn),vec3(-1.)))) N=nn; alb*=max(vec3(0.),vec3(1.)+(d.z-.5)*2.*uDet.w); rough=clamp(rough+(d.w-.5)*.5*min(1.,uDet.z+uDet.w),.03,1.); }
#endif
  if(uKind==4||uKind==7){ vec2 u=uTexR.xy+vUv*uTexR.zw; vec3 t=texture(uTex,u).rgb; if(uKind==4){ vec2 px=vUv*vec2(420.,240.)*3.; float led=1.; em=uEmis*t*led; alb=vec3(.01); } else { alb=t*uBase; } }
  // egyedi anyagok
  vec3 sss=vec3(0.); float sheen=0.; float clear=uPbr.w;
  if(uKind==1){ // bőr: ajak-, arcpír- és szemkörnyéki színezés a fej saját koordinátáiban
    float lips=vC.a; alb=mix(alb,alb*vec3(.80,.42,.40),lips*.85); rough=mix(rough,.36,lips*.7);
  }
  if(uKind==6){ // szem: szaruhártya, írisz, pupilla a szemgolyó helyi irányából
    vec2 q=vUv; float r=length(q); float ir=.46,pu=.17; vec3 iris=uTint==0?uEmis:uEmis; float a=atan(q.y,q.x); float st=.75+.35*sin(a*37.)*sin(a*23.+1.)+.25*sin(a*61.); vec3 I=iris*(.55+.9*smoothstep(pu,ir,r)*st)*smoothstep(ir+.03,ir-.05,r); vec3 sc=vec3(.80,.76,.73)*(1.-.12*smoothstep(.6,1.4,r)); alb=mix(I,sc,smoothstep(ir-.03,ir+.04,r)); alb*=mix(.012,1.,smoothstep(pu-.02,pu+.03,r)); em=vec3(0.); rough=.05; 
    float up=vC.r; alb*=up; }
  float a=max(rough*rough,.0025); vec3 F0=mix(vec3(.04),alb,metal),dif=alb*(1.-metal); nv=clamp(dot(N,V),.02,1.);
  vec3 col=vec3(0.),spec=vec3(0.);
  for(int i=0;i<uNL;i++){ if(uKind==4) break; vec3 L; vec3 c=light(i,vW,G,L); if(c.r+c.g+c.b<=0.) continue; float nl=dot(N,L);
    if(uKind==1){ // előintegrált jellegű felszín alatti szóródás csatornánként eltérő lágyítással
      vec3 w=vec3(.25,.12,.08); vec3 d=clamp((vec3(nl)+w)/(1.+w),0.,1.); d*=d/(d+.08)*1.08; col+=dif*c*d/3.14159; }
    else if(uKind==2){ float d=clamp((nl+.18)/1.18,0.,1.); col+=dif*c*d/3.14159; }
    else col+=dif*c*max(nl,0.)/3.14159;
    if(uKind==5){ // haj: két eltolt anizotróp fénysáv a szálirány mentén
      vec3 T=normalize(cross(G,normalize(cross(vec3(0.,1.,.25),G)))); vec3 H=normalize(L+V); float sh=(texture(uDetail,vec3(vUv*uDet.y,uDet.x)).z-.5)*.5; vec3 t1=normalize(T+G*(-.05+sh)),t2=normalize(T+G*(.12+sh)); float a1=dot(t1,H),a2=dot(t2,H); float s1=pow(max(0.,sqrt(max(0.,1.-a1*a1))),90.),s2=pow(max(0.,sqrt(max(0.,1.-a2*a2))),26.); col+=c*clamp(nl*.7+.3,0.,1.)*(s1*.022+s2*alb*.7); continue; }
    if(nl>0.){ vec3 H=normalize(L+V); float nh=max(dot(N,H),0.),vh=max(dot(V,H),0.); float ar=clamp(a+uL3[i].w*.06,0.,1.); vec3 F=F0+(1.-F0)*pow(1.-vh,5.); vec3 s=F*D(ar,nh)*V_(ar,nv,nl); if(uKind==1){ float a2=.62; s=.75*s+.25*F*D(a2,nh)*V_(a2,nv,nl); } if(uKind==2){ float sn=sqrt(max(0.,1.-nh*nh)); s+=alb*.55*pow(sn,3.5)/(4.*(nl+nv-nl*nv)+.001); } if(clear>0.){ float cf=(.04+.96*pow(1.-vh,5.))*clear; s+=vec3(cf)*D(.006,nh)*V_(.006,nv,nl); } spec+=c*nl*min(s,vec3(24.)); }
  }
  float ao=1.; if(uHasAO==1) ao=texture(uAO,gl_FragCoord.xy*uPx).r;
  vec3 E=irr(vW,uKind==1?normalize(mix(N,G,.5)):N)+uAmb; if(uKind==1) E*=mix(vec3(ao),vec3(1.),vec3(.35,.12,.1)); else E*=ao; col+=dif*E;
  if(uKind==5) col+=alb*E*.35;
  // tükröződés: parallaxis-javított környezet, sík padlón valódi tükörkép
  vec3 R=reflect(-V,N); vec2 bE=brdfE(rough,nv); vec3 envS=textureLod(uEnv,boxed(vW,R),rough*(1.7-.7*rough)*6.).rgb*uEnvK;
  if(uHasMirror==1&&uPbr.z>0.&&G.y>.9){ vec2 u=gl_FragCoord.xy*uPx; vec2 dn=(N.xz-G.xz)*.05; envS=mix(envS,textureLod(uMirror,u+dn,rough*(1.7-.7*rough)*7.5).rgb,uPbr.z); }
  float so=clamp(pow(nv+ao,exp2(-16.*rough-1.))-1.+ao,0.,1.); vec3 is=envS*(F0*bE.x+bE.y)*so; if(uKind==1) is*=.55; if(uKind==5) is=envS*alb*.12*ao; if(uKind==2) is*=.5; if(uKind==4) is*=.35; spec+=is;
  if(clear>0.){ vec3 cr=textureLod(uEnv,boxed(vW,reflect(-V,G)),.6).rgb*uEnvK; spec+=cr*(.04+.96*pow(1.-max(dot(G,V),0.),5.))*clear*so; }
  vec3 c=col+spec+(uKind==6?vec3(0.):em); float al=uAlpha; if(uKind==3){ float f=.04+.96*pow(1.-nv,5.); al=clamp(uAlpha+f,0.,1.); c=col*uAlpha+spec*1.; }
  if(uFog.w>0.){ float d=length(uCam-vW); c=mix(uFog.rgb,c,exp(-d*uFog.w)); }
  o=vec4(min(c,vec3(60.)),al);
}`);
export const DEPTH_FS = `in vec3 vN,vW; uniform float uClip; out vec4 o; void main(){ o=vec4(normalize(vN)*.5+.5,1.); }`;
export const SHADOW_FS = `void main(){}`;
export const PREFILTER_FS = `in vec2 vUv; out vec4 o; uniform samplerCube uSrc; uniform int uFace; uniform float uR; uniform float uRes;
vec3 fd(vec2 u,int f){ u=u*2.-1.; if(f==0) return vec3(1.,-u.y,-u.x); if(f==1) return vec3(-1.,-u.y,u.x); if(f==2) return vec3(u.x,1.,u.y); if(f==3) return vec3(u.x,-1.,-u.y); if(f==4) return vec3(u.x,-u.y,1.); return vec3(-u.x,-u.y,-1.); }
void main(){ vec3 N=normalize(fd(vUv,uFace)); if(uR<.01){ o=vec4(textureLod(uSrc,N,0.).rgb,1.); return; } vec3 up=abs(N.y)<.99?vec3(0,1,0):vec3(1,0,0),T=normalize(cross(up,N)),B=cross(N,T); float a=uR*uR; vec3 s=vec3(0.); float t=0.; const int K=48;
 for(int i=0;i<K;i++){ float e1=(float(i)+.5)/float(K),e2=fract(float(i)*.61803398875); float c=sqrt((1.-e1)/(1.+(a*a-1.)*e1)),q=sqrt(1.-c*c),p=6.28318*e2; vec3 H=normalize(T*q*cos(p)+B*q*sin(p)+N*c); vec3 L=reflect(-N,H); float nl=dot(N,L); if(nl>0.){ float d=c*c*(a*a-1.)+1.; float pdf=a*a/(3.14159*d*d)*.25; float lod=.5*log2(max(1.,(uRes*uRes*6./(4.*3.14159))/(float(K)*pdf*4.)))+.5; s+=min(textureLod(uSrc,L,lod).rgb,vec3(40.))*nl; t+=nl; } } o=vec4(s/max(t,1e-4),1.); }`;
export const SSAO_FS = `in vec2 vUv; out vec4 o; uniform sampler2D uD,uN; uniform mat4 uIP,uP,uV; uniform vec2 uPx; uniform float uRad;
vec3 vp(vec2 u){ float d=texture(uD,u).r; vec4 q=uIP*vec4(vec3(u,d)*2.-1.,1.); return q.xyz/q.w; }
void main(){ float d0=texture(uD,vUv).r; if(d0>=1.){ o=vec4(1.); return; } vec3 P=vp(vUv),N=normalize(mat3(uV)*(texture(uN,vUv).xyz*2.-1.)); if(dot(N,P)>0.) N=-N; float a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831; float R=uRad*uP[1][1]/-P.z*.5; float occ=0.; const int K=14;
 for(int i=0;i<K;i++){ float t=(float(i)+.5)/float(K); float b=a+float(i)*2.399963; vec2 u=vUv+vec2(cos(b)*uPx.x/uPx.y,sin(b))*t*R; vec3 Q=vp(u)-P; float l2=dot(Q,Q); float w=max(0.,1.-l2/(uRad*uRad)); occ+=w*max(0.,dot(Q,N)-.012*-P.z*.12)/sqrt(l2+1e-5); }
 o=vec4(vec3(clamp(1.-1.9*occ/float(K),0.,1.)),1.); }`;
export const AOBLUR_FS = `in vec2 vUv; out vec4 o; uniform sampler2D uA,uD; uniform vec2 uPx,uDir; uniform vec2 uNF; float z(vec2 u){ float d=texture(uD,u).r*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-d*(uNF.y-uNF.x)); }
void main(){ float c=z(vUv),s=0.,t=0.; for(int i=-3;i<=3;i++){ vec2 u=vUv+uDir*uPx*float(i); float w=exp(-float(i*i)*.14)*max(0.,1.-abs(z(u)-c)/(c*.04+.02)); s+=texture(uA,u).r*w; t+=w; } o=vec4(vec3(s/max(t,1e-3)),1.); }`;
export const DOWN_FS = `in vec2 vUv; out vec4 o; uniform sampler2D uA; uniform vec2 uPx; uniform int uFirst;
vec3 s(float x,float y){ vec3 c=texture(uA,vUv+vec2(x,y)*uPx).rgb; return c; }
void main(){ vec3 a=s(-1.,-1.),b=s(1.,-1.),c=s(-1.,1.),d=s(1.,1.); if(uFirst==1){ float wa=1./(1.+max(a.r,max(a.g,a.b))),wb=1./(1.+max(b.r,max(b.g,b.b))),wc=1./(1.+max(c.r,max(c.g,c.b))),wd=1./(1.+max(d.r,max(d.g,d.b))); vec3 m=(a*wa+b*wb+c*wc+d*wd)/(wa+wb+wc+wd); float l=max(m.r,max(m.g,m.b)); o=vec4(m*smoothstep(.55,2.4,l)*.8+m*.025,1.); } else { vec3 e=s(0.,0.)*4.+a+b+c+d+(s(-2.,0.)+s(2.,0.)+s(0.,-2.)+s(0.,2.)); o=vec4(e/12.,1.); } }`;
export const UP_FS = `in vec2 vUv; out vec4 o; uniform sampler2D uA; uniform vec2 uPx; uniform float uK; void main(){ vec3 s=vec3(0.); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++) s+=texture(uA,vUv+vec2(x,y)*uPx*1.2).rgb*float((2-abs(x))*(2-abs(y))); o=vec4(s/16.*uK,1.); }`;
export const DOF_FS = `in vec2 vUv; out vec4 o; uniform sampler2D uA,uD; uniform vec2 uPx,uNF; uniform float uFocus,uAp,uMax; float z(vec2 u){ float d=texture(uD,u).r*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-d*(uNF.y-uNF.x)); } float coc(float d){ return clamp(uAp*(d-uFocus)/d,-uMax,uMax); }
void main(){ float zc=z(vUv),c=abs(coc(zc)); vec3 s=texture(uA,vUv).rgb; float t=1.; float a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831; const int K=34;
 for(int i=0;i<K;i++){ float r=sqrt((float(i)+.5)/float(K))*uMax,b=a+float(i)*2.399963; vec2 u=vUv+vec2(cos(b),sin(b))*r*uPx; float zs=z(u); float cs=abs(coc(zs)); if(zs>zc) cs=min(cs,c*2.); float w=smoothstep(r-1.5,r+1.,cs); vec3 q=texture(uA,u).rgb; w*=1./(1.+.08*max(q.r,max(q.g,q.b))); s+=q*w; t+=w; } o=vec4(s/t,1.); }`;
export const FINAL_FS = `in vec2 vUv; out vec4 o; uniform sampler2D uA,uB; uniform float uExp,uBloom,uTime,uGrain,uVig,uFade,uFx,uTone; uniform vec2 uPx;
vec3 aces(vec3 v){ v=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*v; vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.4329510)+.238081; v=a/b; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.); }
vec3 src(vec2 u){ return texture(uA,u).rgb; }
void main(){ vec3 c;
 if(uFx>.5){ // gyors élsimítás, ha nincs többmintás puffer
  vec3 m=src(vUv); vec3 L=vec3(.299,.587,.114); float lm=dot(m,L)/(1.+dot(m,L)); vec3 a=src(vUv+vec2(-1,-1)*uPx),b=src(vUv+vec2(1,-1)*uPx),d=src(vUv+vec2(-1,1)*uPx),e=src(vUv+vec2(1,1)*uPx); float la=dot(a,L)/(1.+dot(a,L)),lb=dot(b,L)/(1.+dot(b,L)),ld=dot(d,L)/(1.+dot(d,L)),le=dot(e,L)/(1.+dot(e,L)); float mn=min(lm,min(min(la,lb),min(ld,le))),mx=max(lm,max(max(la,lb),max(ld,le))); vec2 dr=vec2(-((la+lb)-(ld+le)),((la+ld)-(lb+le))); float rd=max((la+lb+ld+le)*.03125,.0078); dr=clamp(dr/(min(abs(dr.x),abs(dr.y))+rd),-8.,8.)*uPx; if(mx-mn<max(.03,mx*.12)) c=m; else { vec3 q=.5*(src(vUv+dr*(-1./6.))+src(vUv+dr*(1./6.))); vec3 w=q*.5+.25*(src(vUv-dr*.5)+src(vUv+dr*.5)); float lw=dot(w,L)/(1.+dot(w,L)); c=(lw<mn||lw>mx)?q:w; } }
 else c=src(vUv);
 c+=texture(uB,vUv).rgb*uBloom; vec2 q=vUv-.5; c*=1.-uVig*dot(q,q)*1.6; c*=uExp; c=uTone>.5?aces(c):mix(c,vec3(1.)-exp(-(c-.7)/.3)*.3,step(vec3(.7),c)); c=mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c)); float g=fract(sin(dot(gl_FragCoord.xy+fract(uTime)*97.,vec2(12.9898,78.233)))*43758.5453)-.5; c+=g*(uGrain*(1.-.6*dot(c,vec3(.333)))+1./255.); o=vec4(c*uFade,1.); }`;
