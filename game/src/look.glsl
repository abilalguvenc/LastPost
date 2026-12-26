//@@ head
#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;
float hash12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float noise2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x),mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),f.x),f.y); }
float fbm2(vec2 p){ return noise2(p)*.55+noise2(p*2.03+7.1)*.28+noise2(p*4.1+3.7)*.17; }

//@@ light
uniform vec3 uEye; uniform float uTime;
uniform vec3 uSunDir, uSunCol, uAmbHigh, uAmbLow, uRim;
uniform vec3 uFogCol, uSkyTop, uGlowCol, uGlowDir; uniform vec4 uFogP;
uniform mat4 uSunMat; uniform sampler2DShadow uSunMap; uniform float uSunTexel;
uniform mat4 uTorchMat; uniform sampler2DShadow uTorchMap; uniform vec4 uTorchPos; uniform vec3 uTorchDir, uTorchCol;
uniform int uLightN; uniform vec4 uLPos[14]; uniform vec4 uLCol[14]; uniform vec4 uLDir[14];
float tone(float x){ return .44*smoothstep(.01,.09,x)+.56*smoothstep(.36,.50,x); }
float band(float f){ float n=7.; return mix(f,(floor(f*n)+smoothstep(.28,.72,fract(f*n)))/n,uFogP.z); }
vec3 fogColor(vec3 d){ float h=clamp(d.y*2.0,0.,1.); vec2 a=normalize(d.xz+1e-5); float s=max(dot(a,normalize(uGlowDir.xz+1e-5)),0.); return mix(uFogCol,uSkyTop,h*h*(3.-2.*h))+uGlowCol*(pow(s,5.)*.75+.25*s)*exp(-max(d.y,0.)*7.); }
vec3 applyFog(vec3 c, vec3 P){ vec3 v=P-uEye; float d=length(v); float f=1.-exp(-pow(d*uFogP.x,1.45)); f*=exp(-max(P.y-1.,0.)*uFogP.y);
  if(uFogP.w>0.) f=max(f,uFogP.w*smoothstep(116.,176.,length(P.xz-128.)+(noise2(P.xz*.07)-.5)*30.));   // seen from above the town lies on unprinted paper
  return mix(c,fogColor(vec3(v.x,max(v.y,0.)*.3,v.z)/d),band(f)); }
float sunShadow(vec3 P, vec3 N){ vec4 q=uSunMat*vec4(P+N*.06,1.); vec3 c=q.xyz*.5+.5; if(any(lessThan(c,vec3(.003)))||any(greaterThan(c,vec3(.997)))) return 1.; c.z-=.0011; float t=uSunTexel*.75,s=0.;
  s+=texture(uSunMap,vec3(c.xy+vec2(-t,-t),c.z)); s+=texture(uSunMap,vec3(c.xy+vec2(t,-t),c.z)); s+=texture(uSunMap,vec3(c.xy+vec2(-t,t),c.z)); s+=texture(uSunMap,vec3(c.xy+vec2(t,t),c.z)); return s*.25; }
float lampAt(int i, vec3 P, out vec3 d){ d=uLPos[i].xyz-P; float r=uLPos[i].w,q=dot(d,d); if(q>r*r) return 0.; float l=sqrt(q); d/=max(l,.001); float a=1.-q/(r*r); a*=a; a/=1.+q*6./(r*r); if(uLCol[i].w>-1.5) a*=smoothstep(uLCol[i].w,uLDir[i].w,dot(-d,uLDir[i].xyz)); return a; }
vec3 lamps(vec3 P, vec3 N){ vec3 L=vec3(0.); for(int i=0;i<14;i++){ if(i>=uLightN) break; vec3 d; float a=lampAt(i,P,d); if(a>0.) L+=uLCol[i].rgb*a*(.10+.90*tone(dot(N,d))); } return L; }
float torchCone(vec3 P, vec3 N, out vec3 d){ d=uTorchPos.xyz-P; float l=length(d); d/=l; if(uTorchPos.w<.01) return 0.; float c=dot(-d,uTorchDir); float k=smoothstep(.825,.90,c)*.5+smoothstep(.915,.98,c)*.8; if(k<=0.) return 0.; vec4 q=uTorchMat*vec4(P+N*.03,1.); vec3 s=q.xyz/q.w*.5+.5; s.z-=.0006; float t=.0007;
  float h=texture(uTorchMap,vec3(s.xy+vec2(-t,-t),s.z))+texture(uTorchMap,vec3(s.xy+vec2(t,-t),s.z))+texture(uTorchMap,vec3(s.xy+vec2(-t,t),s.z))+texture(uTorchMap,vec3(s.xy+vec2(t,t),s.z)); return k*h*.25*uTorchPos.w*(.22+.78*smoothstep(.2,5.,l))/(1.+l*l*.0042); }
vec3 shade(vec3 alb, vec3 N, float ao, vec3 P, float rimK){
  vec3 V=normalize(uEye-P); alb*=mix(.58,1.,ao);
  vec3 L=mix(uAmbLow,uAmbHigh,N.y*.5+.5)*mix(.45,1.,ao);
  float nl=dot(N,uSunDir); if(nl>0.) L+=uSunCol*tone(nl)*sunShadow(P,N);
  L+=lamps(P,N); vec3 d; float k=torchCone(P,N,d); if(k>0.) L+=uTorchCol*k*(.08+.92*tone(dot(N,d)));
  float rim=smoothstep(.55,.88,1.-max(dot(N,V),0.));
  vec3 c=alb*L; c/=1.+1.1*max(max(c.r,max(c.g,c.b))-.45,0.); return c+uRim*rim*rimK*(.35+.65*max(N.y,0.));
}

//@@ char.vert
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aNor; layout(location=2) in uvec4 aBone;
layout(location=3) in vec4 iA; layout(location=4) in vec4 iB; layout(location=5) in vec4 iC; layout(location=6) in vec4 iD;
uniform mat4 uVP; uniform sampler2D uAnim, uPal; uniform int uPivotRow; uniform float uFar;
out vec3 vP; out vec3 vN; out vec4 vCol; out vec4 vFx; out vec3 vLocal;
void bone(int b, float row, out vec4 x, out vec4 y, out vec4 z){ int r=int(row); float f=row-float(r); int c=b*3; x=texelFetch(uAnim,ivec2(c,r),0); y=texelFetch(uAnim,ivec2(c+1,r),0); z=texelFetch(uAnim,ivec2(c+2,r),0);
  if(uFar<.5&&f>.004){ x=mix(x,texelFetch(uAnim,ivec2(c,r+1),0),f); y=mix(y,texelFetch(uAnim,ivec2(c+1,r+1),0),f); z=mix(z,texelFetch(uAnim,ivec2(c+2,r+1),0),f); } }
void full(int b, out vec4 x, out vec4 y, out vec4 z){ bone(b,iC.x,x,y,z); if(uFar<.5&&iC.z>.01){ vec4 a,c,d; bone(b,iC.y,a,c,d); x=mix(x,a,iC.z); y=mix(y,c,iC.z); z=mix(z,d,iC.z); } }
void main(){
  int hide=int(iD.x+.5), a=int(aBone.y), b=int(aBone.z); float w=float(aBone.w)/255.; vec4 p=vec4(aPos,1.); uint mat=aBone.x; bool gone=false;
  if(hide>0){ if(((hide>>a)&1)==1){ gone=true; } else if(w>.02&&((hide>>b)&1)==1){ w=0.; } }
  vec4 x,y,z; full(a,x,y,z);
  if(gone){ p=vec4(texelFetch(uAnim,ivec2(a*3,uPivotRow),0).xyz,1.); mat=5u; w=0.; }
  if(w>.004){ vec4 x2,y2,z2; full(b,x2,y2,z2); x=mix(x,x2,w); y=mix(y,y2,w); z=mix(z,z2,w); }
  vec3 q=vec3(dot(x,p),dot(y,p),dot(z,p)), n=normalize(vec3(dot(x.xyz,aNor.xyz),dot(y.xyz,aNor.xyz),dot(z.xyz,aNor.xyz)));
  q*=iA.w; q.x+=iB.z*q.y; q.z+=iB.w*q.y;
  vP=vec3(q.x*iB.y+q.z*iB.x,q.y,q.z*iB.y-q.x*iB.x)+iA.xyz; vN=vec3(n.x*iB.y+n.z*iB.x,n.y,n.z*iB.y-n.x*iB.x);
  vec4 c=texelFetch(uPal,ivec2(int(mat),int(iC.w)),0); vCol=vec4(c.rgb*c.rgb,c.a); vFx=vec4(iD.yzw,max(aNor.w,0.)); vLocal=aPos;
  gl_Position=uVP*vec4(vP,1.);
}

//@@ char.frag
in vec3 vP; in vec3 vN; in vec4 vCol; in vec4 vFx; in vec3 vLocal; out vec4 o;
void main(){
  if(vFx.z<.999){ vec2 c=mod(gl_FragCoord.xy,4.); float t=mod(c.x*5.+c.y*7.+floor(c.y*.5)*3.,16.)/16.; if(t>=vFx.z) discard; }
  vec3 N=normalize(vN); vec3 a=vCol.rgb;
  if(vFx.y>0.){ float n=noise2(vLocal.xy*17.+vLocal.z*9.); a=mix(a,vec3(.012,.012,.014),clamp(vFx.y*1.3-n*.3,0.,1.)); }
  vec3 c=shade(a,N,vFx.w,vP,1.);
  if(vFx.y>.02&&vFx.y<1.5){ float n=noise2(vLocal.xy*14.+vec2(0.,-uTime*3.)); c+=vec3(2.6,.75,.10)*smoothstep(.62,.80,n)*min(vFx.y*2.,1.)*step(vFx.y,.98); }
  c+=vCol.rgb*vCol.a*5.*step(vFx.y,.5); c=mix(c,vec3(.80,.72,.55),vFx.x*.55*(1.-min(vFx.y*4.,1.)));
  o=vec4(applyFog(c,vP)+vCol.rgb*vCol.a*1.4*step(vFx.y,.5),1.);
}

//@@ prop.vert
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aNor; layout(location=2) in vec4 aCol;
#ifdef SINGLE
uniform mat4 uModel; uniform vec4 uTint;
#else
layout(location=3) in vec4 iA; layout(location=4) in vec4 iB; layout(location=5) in vec4 iC;
#endif
uniform mat4 uVP; out vec3 vP; out vec3 vN; out vec4 vCol; out vec4 vFx; out vec3 vLocal;
void main(){
#ifdef SINGLE
  vP=(uModel*vec4(aPos,1.)).xyz; vN=mat3(uModel)*aNor.xyz; vCol=vec4(aCol.rgb*aCol.rgb*uTint.rgb,aCol.a*uTint.a); vFx=vec4(0.,1.,0.,max(aNor.w,0.));
#else
  vec3 q=aPos*iB.z; vP=vec3(q.x*iB.y+q.z*iB.x,q.y,q.z*iB.y-q.x*iB.x)+iA.xyz; if(iB.w>2.5) vP.y/=1.+vP.y*.9; vec3 n=aNor.xyz; vN=vec3(n.x*iB.y+n.z*iB.x,n.y,n.z*iB.y-n.x*iB.x);
  vCol=vec4(aCol.rgb*aCol.rgb*iC.rgb,aCol.a*iC.a); vFx=vec4(iB.w,iA.w,0.,max(aNor.w,0.));
#endif
  vLocal=aPos; gl_Position=uVP*vec4(vP,1.);
}

//@@ prop.frag
in vec3 vP; in vec3 vN; in vec4 vCol; in vec4 vFx; in vec3 vLocal; out vec4 o;
void main(){
  if(vFx.y<.999){ vec2 c=mod(gl_FragCoord.xy,4.); float t=mod(c.x*5.+c.y*7.+floor(c.y*.5)*3.,16.)/16.; if(t>=vFx.y) discard; }
  vec3 N=normalize(vN);
  if(vFx.x>.5){ float s=fract((gl_FragCoord.x+gl_FragCoord.y)/11.); vec3 g=vFx.x<1.5?vec3(.90,.38,.024):vFx.x<2.5?vec3(.67,.045,.02):vec3(.62,.56,.42); if(s<(vFx.x<2.5?.42:.80)) discard; o=vec4(g*(.55+.45*max(N.y,0.)),1.); return; }
  float grime=noise2(vP.xz*1.7+vP.y*2.3)*.5+noise2(vP.xy*5.1+vP.z*3.)*.5; vec3 a=vCol.rgb*(.90+.20*smoothstep(.40,.60,grime));
  vec3 c=shade(a,N,vFx.w,vP,.35); c+=vCol.rgb*vCol.a*4.;
  o=vec4(applyFog(c,vP)+vCol.rgb*vCol.a*1.1,1.);
}

//@@ depth.frag
in vec4 vFx; void main(){}

//@@ ground.vert
layout(location=0) in vec2 aPos; uniform mat4 uVP; uniform vec3 uCentre; out vec3 vP;
void main(){ vP=vec3(aPos.x*uCentre.y+uCentre.x,0.,aPos.y*uCentre.y+uCentre.z); gl_Position=uVP*vec4(vP,1.); }

//@@ ground.frag
in vec3 vP; out vec4 o;
uniform sampler2D uGround, uBlood; uniform vec4 uMapP; uniform vec4 uGrid, uArea; uniform float uWet, uArea2; uniform vec4 uSpot[6];
void main(){
  vec2 p=vP.xz, uv=(p-uMapP.xy)*uMapP.zw; vec4 g=texture(uGround,uv); float dist=length(vP-uEye), fine=clamp(1.-dist/55.,0.,1.);
  float n1=fbm2(p*.23), n2=noise2(p*2.3), n3=noise2(p*9.);
  float road=smoothstep(.47,.53,g.r+(n2-.5)*.08), pave=smoothstep(.47,.53,g.b), grass=smoothstep(.44,.56,g.g+(n2-.5)*.45+(n3-.5)*.25*fine);
  vec3 earth=mix(vec3(.105,.072,.046),vec3(.150,.106,.068),smoothstep(.46,.54,n1)); earth=mix(earth,earth*.80,smoothstep(.60,.66,n3)*fine);
  vec3 turf=mix(vec3(.066,.078,.032),vec3(.104,.112,.046),smoothstep(.44,.56,fbm2(p*.6))); turf=mix(turf,vec3(.118,.112,.050),smoothstep(.70,.75,noise2(p*vec2(5.,7.)))*fine*.8); turf=mix(turf,vec3(.13,.080,.036),smoothstep(.90,.93,noise2(p*6.3+3.))*fine);
  vec3 tar=mix(vec3(.040,.047,.053),vec3(.055,.063,.069),smoothstep(.47,.53,fbm2(p*.31+9.))); float crack=smoothstep(.010,.004,abs(fbm2(p*.8)-.5))*smoothstep(.50,.62,noise2(p*.45+7.))*fine; tar=mix(tar,vec3(.018,.021,.026),crack*.7); tar=mix(tar,tar*1.35,smoothstep(.72,.78,n3)*fine*.6);
  vec2 sl=abs(fract(p*.5)-.5); float seam=smoothstep(.482,.492,max(sl.x,sl.y)); vec3 stone=mix(vec3(.225,.215,.170),vec3(.275,.262,.205),step(.5,hash12(floor(p*.5)))); stone=mix(stone,vec3(.09,.09,.08),seam*.8*fine); stone*=.92+.16*smoothstep(.4,.6,n2);
  vec3 a=mix(earth,turf,grass); a=mix(a,stone,pave); a=mix(a,tar,road);
  float b=texture(uBlood,uv).r; float bl=smoothstep(.36,.42,b+(n2-.5)*.22+(n3-.5)*.20*fine); a=mix(a,mix(vec3(.17,.012,.008),vec3(.09,.007,.006),smoothstep(.5,.9,b)),bl*.92);
  float ao=1.-g.a*.75; vec3 N=vec3(0.,1.,0.); vec3 c=shade(a,N,ao,vP,0.);
  float pud=smoothstep(.565,.60,fbm2(p*.17+31.))*max(road,pave*.6)*uWet, damp=max(pud,uWet*.28*max(road,pave));
  if(damp>.01){ vec3 V=normalize(uEye-vP), R=reflect(-V,normalize(vec3((n3-.5)*.05*(1.-pud*.7),1.,(n2-.5)*.05*(1.-pud*.7)))); float fr=.05+.95*pow(1.-max(V.y,0.),4.); vec3 s=fogColor(R)*.8;
    for(int i=0;i<14;i++){ if(i>=uLightN) break; vec3 d; float at=lampAt(i,vP,d); if(at>0.) s+=uLCol[i].rgb*pow(max(dot(R,d),0.),mix(26.,120.,pud))*at*3.; }
    vec3 d; float k=torchCone(vP,N,d); if(k>0.) s+=uTorchCol*k*pow(max(dot(R,d),0.),40.)*2.; c=mix(c,s,damp*fr); c*=1.-pud*.25; }
  if(uGrid.x>0.){ vec2 q=p-uGrid.zw; float in1=step(max(abs(q.x),abs(q.y)),uGrid.y); vec2 f=abs(fract(p)-.5); float px=fwidth(p.x)+fwidth(p.y); float ln=smoothstep(.5-px*.9,.5-px*.25,max(f.x,f.y)); c=mix(c,vec3(.012,.015,.02),ln*in1*.30*uGrid.x); float ed=abs(max(abs(q.x),abs(q.y))-uGrid.y); c=mix(c,vec3(.90,.38,.024),step(ed,.09)*step(.45,fract((p.x+p.y)*.5))*uGrid.x); }
  if(uArea.z>uArea.x){ vec2 m=(uArea.xy+uArea.zw)*.5, h=(uArea.zw-uArea.xy)*.5, q=abs(p-m)-h; float k=max(q.x,q.y); c=mix(c,vec3(.90,.38,.024),max(step(k,0.)*.16*uArea2,step(abs(k),max(.07,fwidth(p.x)+fwidth(p.y)))*.95)); }   // the frame somebody drags around several pieces
  for(int i=0;i<6;i++){ vec4 s=uSpot[i]; if(s.z<=0.) continue; float d=length(p-s.xy), px=max(.05,fwidth(d)); c=mix(c,vec3(.90,.38,.024),s.w*max(step(abs(d-s.z),px)*.95,max(step(d,.16),step(d,s.z)*.14))); }   // the markers of the orders at night
  o=vec4(applyFog(c,vP),1.);
}

//@@ sky.vert
out vec2 vQ; void main(){ vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2)); vQ=p*2.-1.; gl_Position=vec4(vQ,.99999,1.); }

//@@ sky.frag
in vec2 vQ; out vec4 o; uniform mat4 uInvVP; uniform float uStars; uniform vec4 uDisc; uniform vec3 uDiscCol;
void main(){
  vec4 w=uInvVP*vec4(vQ,1.,1.); vec3 d=normalize(w.xyz/w.w-uEye); vec3 c=fogColor(d); float az=atan(d.x,d.z);
  vec2 ca=normalize(d.xz+1e-5), cp=d.xz/(max(d.y,0.)+.16); float cl=noise2(cp*vec2(.55,1.15)+uTime*.006)*.6+noise2(cp*vec2(1.3,2.7)-uTime*.008+4.)*.4; float cm=smoothstep(.52,.56,cl)*smoothstep(.02,.10,d.y)*smoothstep(.75,.35,d.y); c=mix(c,c*1.16+uGlowCol*.05,cm*.65);
  float m=dot(d,uDisc.xyz); c=mix(c,uDiscCol,smoothstep(uDisc.w,uDisc.w+.00035,m)); c+=uDiscCol*.10*smoothstep(.93,1.,m);
  if(uStars>0.&&d.y>.06){ vec2 g=vec2(az*62.,asin(d.y)*62.); vec2 i=floor(g); float h=hash12(i); vec2 f=fract(g)-.5-(vec2(hash12(i+7.),hash12(i+13.))-.5)*.6; c+=vec3(.75,.72,.62)*step(.965,h)*smoothstep(.10,.05,length(f))*uStars*(1.-cm)*smoothstep(.06,.3,d.y); }
  float h1=.050+.040*noise2(ca*2.999+12.)+.012*noise2(ca*16.99+30.); float h2=.020+.030*noise2(ca*4.999+29.)+.010*step(.62,noise2(vec2(floor(az*60.)*.7,8.)))+.006*noise2(ca*69.99+90.);   // not 3, 17, 5 and 70: a whole number where ca is 1 makes the chip round to both sides, and a dotted line hangs in the hills straight ahead
  vec3 fg=fogColor(vec3(d.x,0.,d.z)); c=mix(c,mix(fg*.80,uSkyTop,.25),smoothstep(h1+.002,h1-.001,d.y)*.55); c=mix(c,fg*.86,smoothstep(h2+.0015,h2-.001,d.y)*.8); c=mix(fg,c,smoothstep(-.002,.016,d.y));
  o=vec4(c,1.);
}

//@@ part.vert
layout(location=0) in vec2 aPos; layout(location=3) in vec4 iA; layout(location=4) in vec4 iB; layout(location=5) in vec4 iC;
uniform mat4 uVP; uniform vec3 uRight, uUp; out vec2 vQ; out vec4 vCol; out vec4 vK; out vec3 vP;
void main(){ float c=cos(iC.x),s=sin(iC.x); vec2 q=vec2(aPos.x*iC.z,aPos.y); q=vec2(q.x*c-q.y*s,q.x*s+q.y*c)*iA.w; vP=iA.xyz+uRight*q.x+uUp*q.y; vQ=aPos; vCol=vec4(iB.rgb,iC.y); vK=vec4(iB.w,iC.w,iA.w,0.); gl_Position=uVP*vec4(vP,1.); }

//@@ part.frag
in vec2 vQ; in vec4 vCol; in vec4 vK; in vec3 vP; out vec4 o; uniform vec3 uPartLight;
void main(){
  float r=length(vQ), a=atan(vQ.y,vQ.x), n=noise2(vec2(a*2.+vK.y*37.,vK.y*91.)), k=vK.x, al=vCol.a; vec3 c=vCol.rgb; bool lit=true;
  if(k<.5){ if(r>.72+.28*n) discard; al=1.; }
  else if(k<1.5){ float e=.62+.38*noise2(vQ*1.7+vK.y*53.); if(r>e) discard; al*=smoothstep(e,e*.45,r)*smoothstep(0.,.5,vP.y); c*=.78+.34*smoothstep(-.35,.45,vQ.y+vQ.x*.4+(n-.5)*.5); }
  else if(k<2.5){ lit=false; if(abs(vQ.x)>1.-vQ.y*vQ.y*.0||abs(vQ.y)>1.) discard; al*=1.-abs(vQ.x); al*=smoothstep(-1.,.2,vQ.y); }
  else if(k<3.5){ lit=false; float st=.34+.66*pow(abs(cos(a*2.5+vK.y*9.)),5.)*(.6+.4*n); if(r>st) discard; c=mix(c,vec3(6.,5.,3.4),smoothstep(.55,.0,r)); }
  else if(k<4.5){ lit=false; float e=abs(r-.86); if(e>.10) discard; al*=1.-e*10.; }
  else if(k<5.5){ lit=false; vec2 q=vec2(vQ.x,vQ.y*.8+.2); float w=(.62-.60*max(q.y,0.))*(.80+.4*noise2(vec2(vQ.y*2.-uTime*5.+vK.y*40.,vK.y*9.))); w*=smoothstep(-.74,-.30,q.y); if(abs(q.x)>w||q.y<-.72) discard; c=mix(c*vec3(.8,.42,.3),vec3(2.6,.62,.07),step(abs(q.x)+max(q.y,0.)*.5,w*.48)); }
  else if(k<6.5){ if(max(abs(vQ.x)*2.2,abs(vQ.y))>1.) discard; al=1.; }
  else { float e=.55+.45*noise2(vQ*1.5+vK.y*53.+uTime*.25); if(r>e) discard; al*=smoothstep(e,e*.45,r)*smoothstep(0.,.5,vP.y); }
  if(lit){ vec3 L=uPartLight; for(int i=0;i<14;i++){ if(i>=uLightN) break; vec3 d; L+=uLCol[i].rgb*lampAt(i,vP,d)*.55; } vec3 d; L+=uTorchCol*torchCone(vP,vec3(0.,1.,0.),d)*.6; c*=L; c=applyFog(c,vP); }
  al*=vK.z>.11?smoothstep(.3,1.5,distance(vP,uEye)):1.;   // nothing big right before the eye
  o=vec4(c*al,(k>1.5&&k<2.5||k>4.5&&k<5.5)?al*.25:al);
}

//@@ beam.vert
layout(location=0) in vec3 aPos; uniform mat4 uVP, uModel; out vec3 vL; out vec3 vP; void main(){ vL=aPos; vP=(uModel*vec4(aPos.xy*aPos.z,aPos.z,1.)).xyz; gl_Position=uVP*vec4(vP,1.); }

//@@ beam.frag
in vec3 vL; in vec3 vP; out vec4 o; uniform vec3 uBeamCol, uAxis; uniform vec3 uEye; uniform float uTime;
void main(){ float t=vL.z; vec3 V=normalize(uEye-vP); vec3 r=normalize(vP-(uAxis*dot(vP,uAxis))-0.*V); float n=.75+.25*noise2(vP.xz*.35+uTime*vec2(.25,.1)); float a=pow(max(1.-t,0.),1.7)*smoothstep(0.,.03,t)*n; vec3 fc=cross(dFdx(vP),dFdy(vP)); float g=abs(dot(fc/max(length(fc),1e-9),V)); a*=smoothstep(.02,.65,g); o=vec4(uBeamCol*a,0.); }

//@@ blood.vert
layout(location=0) in vec2 aPos; layout(location=3) in vec4 iA; uniform vec4 uMapP; out vec2 vQ; out float vS; void main(){ vec2 p=iA.xy+aPos*iA.z; vQ=aPos; vS=iA.w; gl_Position=vec4((p-uMapP.xy)*uMapP.zw*2.-1.,0.,1.); }

//@@ blood.frag
in vec2 vQ; in float vS; out vec4 o; void main(){ float r=length(vQ); float a=max(1.-r,0.); o=vec4(a*vS,0.,0.,1.); }

//@@ full.vert
out vec2 vUv; void main(){ vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2)); vUv=p; gl_Position=vec4(p*2.-1.,0.,1.); }

//@@ down.frag
in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec2 uPx; uniform float uFirst;
void main(){ vec3 c=texture(uTex,vUv+uPx*vec2(-1.,-1.)).rgb+texture(uTex,vUv+uPx*vec2(1.,-1.)).rgb+texture(uTex,vUv+uPx*vec2(-1.,1.)).rgb+texture(uTex,vUv+uPx*vec2(1.,1.)).rgb; c*=.25; if(uFirst>.5){ c=min(c,vec3(12.)); float l=max(c.r,max(c.g,c.b)); c*=smoothstep(1.35,2.6,l); } o=vec4(c,1.); }

//@@ up.frag
in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec2 uPx; uniform float uGain;
void main(){ vec3 c=texture(uTex,vUv).rgb*4.; c+=(texture(uTex,vUv+uPx*vec2(-1.,0.)).rgb+texture(uTex,vUv+uPx*vec2(1.,0.)).rgb+texture(uTex,vUv+uPx*vec2(0.,1.)).rgb+texture(uTex,vUv+uPx*vec2(0.,-1.)).rgb)*2.; c+=texture(uTex,vUv+uPx*vec2(-1.,-1.)).rgb+texture(uTex,vUv+uPx*vec2(1.,-1.)).rgb+texture(uTex,vUv+uPx*vec2(-1.,1.)).rgb+texture(uTex,vUv+uPx*vec2(1.,1.)).rgb; o=vec4(c/16.*uGain,1.); }

//@@ post.frag
in vec2 vUv; out vec4 o; uniform sampler2D uScene, uBloom, uDepth; uniform vec2 uPx; uniform vec4 uZ; uniform vec4 uFx; uniform vec4 uGrade; uniform float uTime; uniform vec3 uLift;
float dz(vec2 uv){ float d=texture(uDepth,uv).r; return uZ.x/(uZ.y-d*uZ.z); }
void main(){
  vec2 uv=vUv; vec3 c=texture(uScene,uv).rgb; float z=dz(uv);
  float zl=dz(uv-vec2(uPx.x,0.)),zr=dz(uv+vec2(uPx.x,0.)),zu=dz(uv+vec2(0.,uPx.y)),zd=dz(uv-vec2(0.,uPx.y));
  float e=max(abs(zl+zr-2.*z),abs(zu+zd-2.*z))/z; float mn=min(z,min(min(zl,zr),min(zu,zd))); e*=1.+uZ.w;
  float ink=smoothstep(.035,.09,e)*smoothstep(uGrade.z,uGrade.z*.25,mn)*uGrade.y; c=mix(c,vec3(.006,.008,.011),ink);
  c+=texture(uBloom,uv).rgb*uGrade.w; c*=uGrade.x;
  vec2 v=uv-.5; float vg=dot(v,v); c*=1.-vg*uFx.w; c=mix(c,vec3(.45,.02,.012),clamp(uFx.x*smoothstep(.10,.42,vg+.06*noise2(uv*9.)),0.,1.)); c=mix(c,vec3(dot(c,vec3(.3,.6,.1)))*vec3(1.05,.98,.88),uFx.y);
  c=mix(c,.82+.18*(1.-exp(-(c-.82)/.18)),step(.82,c)); c=uLift+c*(1.-uLift); c=pow(max(c,0.),vec3(.4545));
  float gr=noise2(gl_FragCoord.xy*.9+floor(uTime*9.)*17.)-.5, pa=fbm2(gl_FragCoord.xy*vec2(.021,.33))-.5; c*=1.+gr*.055+pa*.035; c=mix(c,vec3(0.),uFx.z);
  o=vec4(c,1.);
}
