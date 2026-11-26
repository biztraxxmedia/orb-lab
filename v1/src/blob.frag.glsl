#version 300 es
// AIBlob fragment shader: raymarched SDF liquid body + effects.
// HOOK POINTS (search "HOOK:"): shadeCustom() for a new surface style (style id 6 / "custom"),
// extraSDF() to add geometry. A preset may inject GLSL into these via preset.shader.{shade,sdf}.
precision highp float;
precision highp int;
out vec4 fragColor;

uniform vec4  uRect;          // viewport x,y,w,h in device pixels
uniform float uTime, uPhase;  // wall time / mood-scaled animation time
uniform int   uStyle, uSteps, uQ, uFx, uBg, uScan;
uniform vec3  uC0, uC1, uC2, uCA, uEyeCol;
uniform float uVoice, uBass, uTrans, uMood, uThink, uSplashAge, uGlow, uFxI;
uniform vec3  uSplashDir;
uniform vec4  uShape;   // radius, blobiness, wobble, ripple
uniform vec4  uShape2;  // pulse, satellites, spikeLen, spikeWidth
uniform vec4  uShape3;  // tendrils, spikeAmt, tendAmt, tint
uniform vec4  uShape4;  // spread, satSize, jitter, exposure
uniform vec4  uDrops[4];
uniform vec4  uSpk[24];
uniform int   uNSpk;
uniform vec4  uEyes;    // enabled, size, spacing, open
uniform vec2  uLook, uShake;
uniform mat3  uRot;

#define PI 3.14159265
float hash13(vec3 p){ p=fract(p*0.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float hash11(float p){ p=fract(p*0.1031); p*=p+33.33; p*=p+p; return fract(p); }
vec2  hash22(vec2 p){ vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); p3+=dot(p3,p3.yzx+33.33); return fract((p3.xx+p3.yz)*p3.zy); }
float noise(vec3 x){
  vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash13(i),hash13(i+vec3(1,0,0)),f.x),mix(hash13(i+vec3(0,1,0)),hash13(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash13(i+vec3(0,0,1)),hash13(i+vec3(1,0,1)),f.x),mix(hash13(i+vec3(0,1,1)),hash13(i+vec3(1,1,1)),f.x),f.y),f.z)*2.-1.;
}
float fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*noise(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=.5; } return s; }
float fbm2(vec3 p){ return .6*noise(p)+.3*noise(p*2.1+3.1); }
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float sdCapsule(vec3 p, vec3 a, vec3 b, float r){ vec3 pa=p-a, ba=b-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.); return length(pa-ba*h)-r; }
float sdRoundCone(vec3 p, vec3 a, vec3 b, float r1, float r2){
  vec3 ba=b-a; float l2=dot(ba,ba); float rr=r1-r2; float a2=l2-rr*rr; float il2=1./l2;
  vec3 pa=p-a; float y=dot(pa,ba); float z=y-l2; vec3 xv=pa*l2-ba*y; float x2=dot(xv,xv);
  float y2=y*y*l2; float z2=z*z*l2; float k=sign(rr)*rr*rr*x2;
  if(sign(z)*a2*z2>k) return sqrt(x2+z2)*il2-r2;
  if(sign(y)*a2*y2<k) return sqrt(x2+y2)*il2-r1;
  return (sqrt(x2*a2*il2)+y*rr)*il2-r1;
}

float gR; // current body radius
// HOOK: extraSDF — return distance of extra geometry in object space (1e9 = none)
float extraSDF(vec3 p){
  /*@SDF_HOOK@*/
  return 1e9;
}

float map(vec3 pw){
  vec3 p = uRot*pw;
  float R = gR;
  float r = length(p);
  vec3 dir = p/max(r,1e-4);
  float disp = uShape.z*.075*noise(dir*1.7+vec3(0.,0.,uPhase*.35));
  disp += uShape.w*uVoice*(.55+.6*uMood)*(.085*noise(dir*2.3+vec3(uPhase*1.1,0.,0.)) + .022*sin(dot(dir,vec3(.6,.8,0.))*9.+uPhase*7.)*sin(dot(dir,vec3(0.,.4,.9))*7.-uPhase*5.));
  if(uSplashAge<1.2){ float a=dot(dir,uSplashDir); disp += .055*(.4+uShape.w)*sin(a*12.-uSplashAge*22.)*exp(-uSplashAge*4.)*smoothstep(-.2,.6,a); }
  disp += uMood*uShape4.z*.035*noise(dir*7.+uPhase*4.);
  float d = r - R*(1.+disp);
  int ns = int(uShape2.y);
  for(int i=0;i<4;i++){ if(i>=ns) break; float fi=float(i);
    vec3 c = vec3(sin(uPhase*.7*(1.+fi*.3)+fi*2.1), sin(uPhase*.53+fi*1.3)*.8, cos(uPhase*.61*(1.+fi*.2)+fi*2.1))*R*uShape4.x*(.85+.15*sin(uPhase*.3+fi));
    d = smin(d, length(p-c)-R*uShape4.y*(1.-.12*fi), uShape.y*R);
  }
  for(int i=0;i<4;i++){ if(uDrops[i].w>0.001) d = smin(d, length(p-uDrops[i].xyz)-uDrops[i].w, .22*R); }
  float sa = uShape3.y;
  if(sa>0.002){
    float lmax = R*(1.+uShape2.z*1.25*sa);
    if(r-lmax < d){
      for(int i=0;i<24;i++){ if(i>=uNSpk) break;
        vec4 s = uSpk[i];
        float L = R*uShape2.z*sa*(.55+.6*s.w)*(.75+.25*sin(uPhase*3.+s.w*20.)) + R*.35*uVoice*sa;
        vec3 a = s.xyz*R*.55, b = s.xyz*(R+L);
        vec3 c = (a+b)*.5; float rad = length(b-a)*.5+R*.25;
        if(length(p-c)-rad > d) continue;
        float sp = sdRoundCone(p, a, b, R*uShape2.w*(.7+.5*s.w), .004);
        d = smin(d, sp, .14*R);
      }
    }
  }
  float ta = uShape3.z; int nt = int(uShape3.x);
  if(ta>0.002 && nt>0){
    float tl = R*1.5*ta;
    if(r-(R+tl*1.4) < d){
      for(int i=0;i<6;i++){ if(i>=nt) break; float fi=float(i);
        vec3 d0 = normalize(uSpk[(i*5+3)%24].xyz);
        vec3 t1 = normalize(cross(d0, vec3(.01,1.,.02))); vec3 t2 = cross(d0,t1);
        float rnd = hash11(fi*7.3+1.);
        float len = tl*(.75+.6*rnd);
        vec3 prev = d0*R*.75; float pr = R*.16;
        for(int k=1;k<=6;k++){ float s=float(k)/6.;
          float w = uPhase*(2.2+1.5*rnd)+s*3.4+rnd*6.;
          vec3 cur = d0*(R*.85+len*s) + (t1*sin(w)+t2*cos(w*1.31))*len*.45*s*s;
          float cr = R*mix(.13,.012,s);
          d = smin(d, sdRoundCone(p, prev, cur, pr, cr), .12*R);
          prev=cur; pr=cr;
        }
      }
    }
  }
  d = min(d, extraSDF(p));
  return d;
}

vec3 calcN(vec3 p){ const vec2 k=vec2(1,-1); float h=.0012;
  return normalize(k.xyy*map(p+k.xyy*h)+k.yyx*map(p+k.yyx*h)+k.yxy*map(p+k.yxy*h)+k.xxx*map(p+k.xxx*h)); }

vec3 softbox(vec3 d, vec3 L, vec2 size, vec3 col){
  vec3 X=normalize(cross(L,vec3(0,1,0))), Y=cross(X,L);
  float z=dot(d,L); if(z<=0.) return vec3(0);
  vec2 q=vec2(dot(d,X),dot(d,Y))/z;
  float m=smoothstep(size.x,size.x*.8,abs(q.x))*smoothstep(size.y,size.y*.8,abs(q.y));
  return col*m;
}
vec3 env(vec3 d){
  vec3 col = mix(uC0*.015+vec3(.004), uC1*.07+vec3(.012), smoothstep(-.7,1.,d.y));
  col += softbox(d, normalize(vec3(-.55,.65,.55)), vec2(.45,.28), vec3(3.2));
  col += softbox(d, normalize(vec3(.75,.15,.35)), vec2(.12,.7), mix(uC1,vec3(1),.45)*1.8);
  col += softbox(d, normalize(vec3(-.8,-.1,-.3)), vec2(.1,.8), mix(uC0,vec3(1),.3)*1.2);
  col += (uC0*.05+vec3(.01))*smoothstep(0.,-.8,d.y);
  col += .5*mix(uC2,vec3(1),.4)*exp(-abs(d.y+.05)*28.);
  return col;
}
vec3 pal3(float x){ x=fract(x)*3.; return x<1.?mix(uC0,uC1,x):(x<2.?mix(uC1,uC2,x-1.):mix(uC2,uC0,x-2.)); }

struct ShadeIn { vec3 p; vec3 q; vec3 n; vec3 rd; vec3 r; float ndv; float fr; float ao; float thick; };

// HOOK: shadeCustom — surface color for style 6 ("custom"). Inputs: s.p world pos, s.q object pos, s.n normal,
// s.rd ray dir, s.r reflect dir, s.ndv, s.fr fresnel, s.ao, s.thick; uniforms uC0..uC2, uVoice, uBass, uTrans, uPhase.
vec3 shadeCustom(ShadeIn s){
  /*@SHADE_HOOK@*/
  return env(s.r)*s.fr + pal3(s.q.y*.3+uPhase*.05)*(.3+uVoice);
}

vec3 shade(ShadeIn s){
  vec3 L1=normalize(vec3(-.55,.65,.55)), L2=normalize(vec3(.7,.25,-.6));
  vec3 h1=normalize(L1-s.rd);
  float spec = pow(max(dot(s.n,h1),0.),140.)*6.;
  float spec2 = pow(max(dot(s.n,normalize(L2-s.rd)),0.),60.)*1.5;
  vec3 col;
  if(uStyle==0){ // chrome / mercury
    vec3 F0 = mix(vec3(.75), uC0, .55);
    vec3 F = F0+(1.-F0)*pow(1.-s.ndv,5.);
    vec3 rr = s.r; float sky = smoothstep(-.15,.95,rr.y);
    vec3 e = env(rr) + mix(vec3(.55),uC0,.6)*sky*.75 + mix(vec3(.25),uC1,.6)*smoothstep(.1,-.6,rr.y)*.25*(.5+.5*sin(rr.x*3.+uPhase*.2));
    e *= 1.-.85*exp(-abs(rr.y+.02)*14.)*smoothstep(-.5,.2,rr.z);   // dark horizon band
    col = e*F*(.35+.65*s.ao) + spec*mix(vec3(1),uC2,.3) + uC1*spec2*.6;
    col += uC1*pow(1.-s.ndv,4.)*.5;
  } else if(uStyle==1){ // plasma
    float f = fbm(s.q*2.2+vec3(0.,uPhase*.6,uPhase*.2));
    float veins = pow(1.-smoothstep(0.,.09,abs(f)),3.);
    float f2 = fbm(s.q*4.1-vec3(uPhase*.4,0.,0.));
    float veins2 = pow(1.-smoothstep(0.,.06,abs(f2)),4.);
    col = uC0*pow(1.-s.ndv,2.2)*2.6;
    col += uC1*(veins*(.6+1.8*uVoice)+veins2*.3*(.2+uBass));
    col += mix(uC0,uC2,.35)*pow(s.ndv,7.)*(.18+.7*uVoice+.4*uBass+.3*uTrans); col += uC0*.04;
    col += env(s.r)*.12*s.fr + spec*.4;
  } else if(uStyle==2){ // ink in water
    vec3 rdIn = refract(s.rd, s.n, .75);
    vec3 icol=vec3(0); float acc=0.;
    int ns = uQ>=2?8:5; float stp = uQ>=2?.11:.17;
    for(int k=0;k<8;k++){ if(k>=ns) break;
      vec3 sp = s.p + rdIn*(.04+stp*float(k));
      vec3 q = uRot*sp;
      float w = fbm2(q*1.3+vec3(0.,uPhase*.18,0.));
      float den = smoothstep(.12,.6, fbm(q*1.9+w*1.6+vec3(0.,-uPhase*.25,uPhase*.1))+.15*uVoice);
      vec3 c = mix(uC0, uC1, smoothstep(-.3,.5,w+q.y*.3));
      float a = den*.26*(1.-acc);
      icol += c*a*(1.+1.3*uVoice); acc += a;
    }
    vec3 F = vec3(.04)+.96*pow(1.-s.ndv,5.);
    col = icol + (1.-acc)*(uC2*.3+uC0*.04) + env(s.r)*F*1.25 + spec*1.1;
  } else if(uStyle==3){ // lava lamp / wax
    float g = smoothstep(-1.,1.,s.q.y*.9+.35*noise(s.q*1.5+uPhase*.2));
    vec3 base = mix(uC0,uC1,g);
    float wrap = (dot(s.n,L1)+.6)/1.6;
    float sss = pow(1.-s.thick,2.);
    col = base*(.25+.75*max(wrap,0.))*.9 + uC2*sss*(.8+1.2*uVoice) + base*pow(1.-s.ndv,2.)*.6;
    col += env(s.r)*.18*s.fr + spec*.6;
  } else if(uStyle==4){ // holographic thin-film
    float film = .55+.35*noise(s.q*2.+uPhase*.3)+.25*uVoice;
    float x = film + (1.-s.ndv)*1.3 + uPhase*.04;
    vec3 rainbow = .5+.5*cos(6.2832*(x*1.6+vec3(0.,.33,.67)));
    vec3 iri = mix(rainbow, pal3(x), .55);
    col = env(s.r)*.45*(vec3(.6)+.4*iri) + iri*(.18+1.25*pow(1.-s.ndv,1.4)) + spec*1.5*mix(vec3(1),iri,.5);
    if(uScan>0){ float sl = .82+.18*sin((uRect.y+gl_FragCoord.y)*1.3-uTime*9.); col *= sl; }
  } else if(uStyle==5){ // spirit / aura
    float wisp = fbm(s.q*2.6+vec3(0.,-uPhase*.7,0.));
    float fr = pow(1.-s.ndv,1.8);
    col = uC0*fr*1.7 + uC1*(.2+.6*max(wisp,0.))*fr*1.4 + uC2*.05*pow(s.ndv,2.)*(1.+uVoice*2.);
    col += uC1*pow(1.-smoothstep(0.,.07,abs(wisp)),3.)*.5*(.3+uVoice);
    col += spec*.25;
  } else {
    col = shadeCustom(s);
  }
  if(uThink>0.01){ vec3 ax=normalize(vec3(sin(uTime*1.3),.4,cos(uTime*1.3)));
    col += uC2*exp(-pow(dot(normalize(s.q),ax)*5.,2.))*uThink*1.2; }
  // mood: darken, red rims/tips, angry veins
  float ang = smoothstep(.35,1.,uMood)*uShape3.w;
  float tip = smoothstep(gR*1.02, gR*1.6, length(s.q));
  float vein = pow(1.-smoothstep(0.,.035,abs(fbm(s.q*2.4+vec3(uPhase*.5)))),4.);
  vec3 angry = col*.42 + uCA*(.7*s.fr + .8*tip) + uCA*vein*(.25+.9*uBass);
  col = mix(col, angry, ang*.75);
  return col;
}

float occ(float t, float tHit){ return (tHit>0. && t>tHit) ? 0. : 1.; }

void main(){
  vec2 fc = gl_FragCoord.xy - uRect.xy;
  float md = min(uRect.z,uRect.w);
  vec2 uv = (fc - .5*uRect.zw)/(.5*md) + uShake;
  vec3 ro = vec3(0.,0.,3.4+.9*uShape3.y*uShape2.z+.5*uShape3.z);
  vec3 rd = normalize(vec3(uv*.52,-1.));
  gR = uShape.x*(1.+.11*uBass*uShape2.x+.015*sin(uPhase*1.7));
  float Rb = gR*(1.3+1.3*uShape2.z*uShape3.y+2.3*uShape3.z+.3*uShape2.x) + .35;
  // bound sphere
  float b = dot(ro,rd), c = dot(ro,ro)-Rb*Rb, h = b*b-c;
  float tHit=-1., dmin=1e9, t=0.;
  vec3 p;
  if(h>0.){
    h=sqrt(h); t=max(-b-h,0.); float tmax=-b+h;
    float stepK = uShape3.y>.01||uShape3.z>.01 ? .62 : .8;
    for(int i=0;i<200;i++){ if(i>=uSteps) break;
      p = ro+rd*t; float d = map(p);
      dmin=min(dmin,d);
      if(d<.0012*t){ tHit=t; break; }
      t += d*stepK; if(t>tmax) break;
    }
  }
  // background
  vec3 col = vec3(0); float alpha = 0.;
  if(uBg==2){ col = mix(vec3(.004), uC0*.045+uC1*.03, smoothstep(1.9,0.,length(uv))); }
  vec3 fx = vec3(0);
  float dc = length(cross(rd,-ro)); // ray distance to centre
  float edgeT = dot(-ro,rd);
  vec3 glowC = uStyle==0?uC1*.25: uStyle==1?uC0*1.1: uStyle==2?uC1*.25: uStyle==3?uC2*.45: uStyle==4?mix(uC0,uC1,.5)*.6: uC0*.9;
  float angG=smoothstep(.4,1.,uMood)*uShape3.w; glowC = mix(glowC, uCA*.55, angG*.7);
  dmin=min(dmin,max(dc-gR,0.));
  if(tHit<0.) fx += glowC*uGlow*(.5+.6*uVoice+.4*uTrans)*exp(-max(dmin,0.)*(10.+9.*angG))*(.45-.2*angG);
  // mist (behind)
  if((uFx&8)!=0){
    float tz=( -.6-ro.z)/rd.z; vec3 q=ro+rd*tz;
    vec3 mp = vec3(q.xy*1.2, uTime*.06);
    float m = fbm(mp+fbm(mp*1.3+vec3(0.,uTime*.05,0.))*1.4);
    float mist = smoothstep(-.05,.6,m)*exp(-max(length(q.xy)-gR*.6,0.)*1.1);
    fx += mix(uC0,uC1,smoothstep(-.2,.4,m))*mist*.32*(.7+.6*uVoice)*uFxI*occ(tz,tHit);
  }
  // halo / aura
  if((uFx&16)!=0){
    float an = atan(rd.y,rd.x);
    float fl = .6+.4*fbm2(vec3(cos(an)*2.,sin(an)*2.,uTime*.6+uMood*uTime*2.));
    float aura = exp(-max(dc-gR*.97,0.)*4.2)*fl;
    vec3 ac = mix(uC1, uCA, smoothstep(.5,1.,uMood)*uShape3.w);
    fx += ac*aura*(.18+.45*uVoice+.25*uBass)*uFxI*(tHit>0.?0.:1.);
  }
  // rings
  if((uFx&2)!=0){
    for(int i=0;i<3;i++){ float fi=float(i);
      float a1=uTime*(.15+.07*fi)+fi*2.1, a2=.9+fi*.55+.15*sin(uTime*.3+fi);
      vec3 n = normalize(vec3(sin(a2)*cos(a1), cos(a2), sin(a2)*sin(a1)));
      float dn = dot(rd,n); if(abs(dn)<1e-4) continue;
      float tr = -dot(ro,n)/dn; if(tr<0.) continue;
      vec3 q = ro+rd*tr;
      float rr = gR*(1.38+.2*fi)+uBass*.18*gR;
      float dist = abs(length(q)-rr);
      vec3 X=normalize(cross(n,vec3(.3,.1,1.))); float ang=atan(dot(q,cross(n,X)),dot(q,X));
      float dash = .45+.55*smoothstep(-.3,.3,sin(ang*(12.+fi*8.)+uTime*(1.5+fi)));
      float w=.006+.004*uVoice;
      fx += mix(uC1,uC2,fi*.5)*(exp(-dist*dist/(w*w))*1.4+exp(-dist*18.)*.12)*dash*occ(tr,tHit)*uFxI*(.6+.8*uVoice);
    }
  }
  // splash shockwave (always subtle, stronger with rings)
  if(uSplashAge<1.){
    float tz=-ro.z/rd.z; vec3 q=ro+rd*tz;
    float sr = gR*(1.05+uSplashAge*1.6);
    float dist=abs(length(q.xy)-sr);
    fx += glowC*exp(-dist*60.)*exp(-uSplashAge*4.)*(.08+((uFx&2)!=0?.5:0.))*occ(tz,tHit);
  }
  // particles
  if((uFx&1)!=0){
    int np = uQ>=2?36:20;
    for(int i=0;i<36;i++){ if(i>=np) break; float fi=float(i);
      float h1=hash11(fi*1.17+.3), h2=hash11(fi*2.31+.7), h3=hash11(fi*3.73+.1), h4=hash11(fi*5.19+.9);
      vec3 U = normalize(vec3(h1-.5,h2-.5,h3-.5)+vec3(0.,.001,0.)); vec3 V = normalize(cross(U, vec3(h3,.7,h1)));
      float rad = gR*(1.3+1.0*h1)*(1.+.08*uBass);
      float a = uPhase*(.25+.55*h2)*(h3>.5?1.:-1.)+h4*6.2832;
      vec3 P = (cos(a)*U+sin(a)*V)*rad;
      P.y += sin(uTime*(.5+h4)+fi)*.06;
      vec3 w = P-ro; float tp=dot(w,rd); float dd=length(w-rd*tp);
      float sz=.010*(.5+h2)*(1.+.8*uVoice);
      float tw=.6+.4*sin(uTime*(2.+h3*4.)+fi);
      vec3 pc = mix(mix(uC2,uC1,h4), uCA, smoothstep(.6,1.,uMood)*uShape3.w);
      fx += pc*(sz*sz/(dd*dd+sz*sz*.25))*.55*tw*occ(tp,tHit)*uFxI;
    }
  }
  // sparkles
  if((uFx&32)!=0){
    float tz=-ro.z/rd.z; vec3 q=ro+rd*tz;
    vec2 g = q.xy*7.; vec2 id=floor(g); vec2 f=fract(g)-.5;
    vec2 o = hash22(id)-.5; vec2 dq=f-o*.7;
    float hs = hash13(vec3(id,3.));
    float tw = pow(max(sin(uTime*(1.5+hs*4.)+hs*40.),0.),12.)*(1.+2.*uTrans);
    float star = (.0018/(dot(dq,dq)+.0018)) + .5*max(0.,.02-abs(dq.x*dq.y)*30.)*12.;
    float rq=length(q.xy);
    float mask = smoothstep(gR*.9,gR*1.2,rq)*smoothstep(gR*2.6,gR*1.6,rq)*step(.55,hs);
    fx += mix(uC2,vec3(1),.5)*star*tw*mask*.8*uFxI*occ(tz,tHit);
  }
  // lightning
  if((uFx&4)!=0){
    float tz=-ro.z/rd.z; vec3 q=ro+rd*tz;
    float inten = (.12+.88*smoothstep(.25,1.,uMood)+.3*uTrans)*uFxI;
    for(int i=0;i<5;i++){ float fi=float(i);
      float seed = floor(uTime*(9.+fi*1.3)+fi*3.7);
      float prob = .08+.6*smoothstep(.3,1.,uMood)+.35*uTrans;
      if(hash11(seed*.37+fi)>prob) continue;
      float a = hash11(seed*1.31+fi*7.)*6.2832;
      vec2 dr=vec2(cos(a),sin(a)), pr=vec2(-dr.y,dr.x);
      float along=dot(q.xy,dr), perp=dot(q.xy,pr);
      float r0=gR*.92, r1=gR*(1.6+1.1*hash11(seed+2.));
      float off=(noise(vec3(along*5.,seed,1.))*.16+noise(vec3(along*17.,seed,2.))*.05+noise(vec3(along*41.,seed,3.))*.015)*(along-r0);
      float dist=abs(perp-off);
      float m=smoothstep(r0,r0+.05,along)*smoothstep(r1,r1-.35,along);
      float bolt=.0022/(dist+.0018)*m;
      vec3 lc=mix(mix(uC1,vec3(1),.5), mix(uCA,vec3(1),.25), smoothstep(.5,1.,uMood));
      fx += lc*bolt*inten*occ(tz,tHit);
    }
  }
  if(tHit>0.){
    vec3 n = calcN(p);
    vec3 q = uRot*p;
    float ndv = clamp(dot(n,-rd),0.,1.);
    float ao=1., thick=.5;
    if(uQ>=1){ ao = clamp(.5+.5*map(p+n*.12)/.12,0.,1.); ao = clamp(ao*.6+.4*clamp(map(p+n*.3)/.3,0.,1.),0.,1.); }
    if(uQ>=1 || uStyle==3){ thick = clamp(-map(p-n*.3)/.3,0.,1.); }
    ShadeIn s = ShadeIn(p,q,n,rd,reflect(rd,n),ndv,.04+.96*pow(1.-ndv,5.),ao,thick);
    vec3 bc = shade(s);
    // eyes (view space)
    if(uEyes.x>.5 && n.z>.2){
      float ang = smoothstep(.4,1.,uMood);
      vec2 e = p.xy - uLook*.12*gR;
      for(int k=0;k<2;k++){ float sx = k==0?-1.:1.;
        vec2 cc = vec2(sx*.30*uEyes.z*gR, .10*gR);
        vec2 dq = e-cc;
        float rx=.085*uEyes.y*gR*(1.+.15*uVoice), ry=.135*uEyes.y*gR*max(uEyes.w,.06);
        float xin = -sx*dq.x;
        float top = ry*(1.-.35*ang) - xin*1.15*ang;
        float el = length(dq/vec2(rx,ry));
        float eye = smoothstep(1.,.82,el)*smoothstep(top+.004,top-.004,dq.y);
        vec3 ec = mix(uEyeCol, mix(uEyeCol,uCA,.6), ang);
        bc = mix(bc, ec*2.4, eye);
        bc += ec*exp(-max(el-1.,0.)*3.)*.35*(1.-eye);
      }
    }
    col = bc; alpha = 1.;
  }
  col += fx;
  // tonemap (ACES fit) + gamma + dither
  col *= uShape4.w;
  col = clamp((col*(2.51*col+.03))/(col*(2.43*col+.59)+.14),0.,1.);
  col = pow(col, vec3(1./2.2));
  col += (hash13(vec3(gl_FragCoord.xy,uTime))-.5)/255.;
  if(uBg==1){ fragColor = vec4(col, max(alpha, max(max(col.r,col.g),col.b))); } else { fragColor = vec4(col,1.); }
}
