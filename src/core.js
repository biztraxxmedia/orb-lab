/* AIBlob core: renderer + simulation + audio features. No dependencies. */
(function(G){
'use strict';
const STYLES=['chrome','plasma','ink','lava','holo','spirit','custom'];
const STYLE_NAMES={chrome:'Chrome mercury',plasma:'Plasma energy',ink:'Ink in water',lava:'Lava lamp',holo:'Holographic',spirit:'Spirit aura',custom:'Custom shader'};
const FX={particles:1,rings:2,lightning:4,mist:8,halo:16,sparkles:32};
const MOODS={calm:0,thinking:0.14,speaking:0.32,excited:0.62,angry:1};
const QUALITY={low:{scale:.45,steps:48,q:0},medium:{scale:.65,steps:72,q:1},high:{scale:.85,steps:100,q:2},ultra:{scale:1,steps:140,q:3}};
const DEFAULT={
  schema:'aiblob-preset/1', id:'untitled', name:'Untitled', category:'liquid', style:'chrome', description:'',
  colors:{primary:'#c9d2e0',secondary:'#6aa7ff',accent:'#ffffff',anger:'#ff2030',eyes:'#ffffff'},
  shape:{radius:.9,blobiness:.45,wobble:.5,ripple:1,pulse:1,satellites:3,spread:.72,satSize:.36,spikes:20,spikeLength:.9,spikeWidth:.2,tendrils:4,speed:1},
  eyes:{enabled:false,size:1,spacing:1},
  effects:['halo'], fxIntensity:1, glow:1, exposure:1, scanlines:false,
  mood:{default:'calm',auto:true,spikeBias:0,tint:1,jitter:1,attack:.5,release:1.6,spikeStart:.5,tendrilStart:.72,sensitivity:1},
  background:'black', shader:null
};
function clone(o){return JSON.parse(JSON.stringify(o));}
function merge(base,over){ if(!over||typeof over!=='object') return base; for(const k in over){ const v=over[k]; if(v&&typeof v==='object'&&!Array.isArray(v)&&base[k]&&typeof base[k]==='object'&&!Array.isArray(base[k])) merge(base[k],v); else base[k]=v; } return base; }
function normalizePreset(p){ const o=merge(clone(DEFAULT),clone(p||{})); if(!STYLES.includes(o.style)) o.style='chrome'; return o; }
function hexToLin(h){ h=(h||'#000').replace('#',''); if(h.length===3) h=h.split('').map(c=>c+c).join(''); const n=parseInt(h,16)||0; return [(n>>16&255)/255,(n>>8&255)/255,(n&255)/255].map(c=>Math.pow(c,2.2)); }
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const sstep=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
function moodValue(m){ if(typeof m==='number') return clamp(m,0,1); if(m in MOODS) return MOODS[m]; const f=parseFloat(m); return isNaN(f)?0:clamp(f,0,1); }
function mulberry(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}

/* ---------------- Renderer ---------------- */
const VS=`#version 300 es
void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(p*2.-1.,0.,1.); }`;
class BlobRenderer{
  constructor(canvas,opt={}){
    this.canvas=canvas;
    const gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:!!opt.preserve,powerPreference:'high-performance'});
    if(!gl) throw new Error('WebGL2 not available');
    this.gl=gl; this.progs=new Map(); this.vao=gl.createVertexArray(); this.errors=[];
    this.base=this._build('','');
    if(!this.base) throw new Error('Shader compile failed: '+this.errors.join('\n'));
  }
  _sh(type,src){ const gl=this.gl,s=gl.createShader(type); gl.shaderSource(s,src); gl.compileShader(s); if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){ this.errors.push(gl.getShaderInfoLog(s)); gl.deleteShader(s); return null;} return s; }
  _build(shade,sdf){
    const gl=this.gl; let fs=G.AIBLOB_FRAG;
    if(shade) fs=fs.replace('/*@SHADE_HOOK@*/',shade);
    if(sdf) fs=fs.replace('/*@SDF_HOOK@*/',sdf);
    const v=this._sh(gl.VERTEX_SHADER,VS), f=this._sh(gl.FRAGMENT_SHADER,fs); if(!v||!f) return null;
    const p=gl.createProgram(); gl.attachShader(p,v); gl.attachShader(p,f); gl.linkProgram(p);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS)){ this.errors.push(gl.getProgramInfoLog(p)); return null; }
    const loc={}; const n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);
    for(let i=0;i<n;i++){ const u=gl.getActiveUniform(p,i); const nm=u.name.replace('[0]',''); loc[nm]=gl.getUniformLocation(p,u.name); }
    return {p,loc};
  }
  program(preset){
    const sh=preset&&preset.shader; if(!sh||(!sh.shade&&!sh.sdf)) return this.base;
    const key=(sh.shade||'')+'\u0000'+(sh.sdf||'');
    if(!this.progs.has(key)){ const pr=this._build(sh.shade||'',sh.sdf||''); if(!pr) console.warn('AIBlob: custom shader failed, using base.',this.errors.slice(-1)[0]); this.progs.set(key,pr||this.base); }
    return this.progs.get(key);
  }
  clear(){ const gl=this.gl; gl.disable(gl.SCISSOR_TEST); gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight); gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT); }
  draw(rect,U,preset,sc){
    const gl=this.gl, pr=this.program(preset), L=pr.loc; sc=sc||rect;
    gl.enable(gl.SCISSOR_TEST); gl.viewport(rect[0],rect[1],rect[2],rect[3]); gl.scissor(Math.max(0,sc[0]),Math.max(0,sc[1]),Math.max(0,sc[2]),Math.max(0,sc[3]));
    gl.useProgram(pr.p); gl.bindVertexArray(this.vao);
    const f1=(n,v)=>{ if(L[n]) gl.uniform1f(L[n],v); }, i1=(n,v)=>{ if(L[n]) gl.uniform1i(L[n],v); };
    const f2=(n,v)=>{ if(L[n]) gl.uniform2fv(L[n],v); }, f3=(n,v)=>{ if(L[n]) gl.uniform3fv(L[n],v); }, f4=(n,v)=>{ if(L[n]) gl.uniform4fv(L[n],v); };
    f4('uRect',rect);
    for(const k in U){ const v=U[k]; if(!L[k]) continue;
      if(k==='uRot') gl.uniformMatrix3fv(L[k],false,v);
      else if(k==='uStyle'||k==='uSteps'||k==='uQ'||k==='uFx'||k==='uBg'||k==='uScan'||k==='uNSpk') i1(k,v);
      else if(typeof v==='number') f1(k,v);
      else if(v.length===2) f2(k,v); else if(v.length===3) f3(k,v); else f4(k,v);
    }
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
}

/* ---------------- Audio features (shared by live + offline render) ----------------
   raw = {rmsDb, voiceDb (200-4000Hz), bassDb (30-160Hz), highDb (4-11kHz)}  */
class Features{
  constructor(){ this.reset(); }
  reset(){ Object.assign(this,{gate:0,voice:0,bass:0,trans:0,vPk:-40,bPk:-40,prevV:-120,shortDb:-60,longDb:null,loud:0,harsh:0,sinceOnset:9,autoMood:0,onset:false,level:0}); }
  update(raw,dt,sens=1){
    dt=Math.max(dt,1e-3); const tc=ms=>1-Math.exp(-dt*1000/ms); const fol=(c,x,a,r)=>c+(x-c)*tc(x>c?a:r);
    const sdb=20*Math.log10(Math.max(sens,0.05));
    const rms=raw.rmsDb+sdb, vdb=raw.voiceDb+sdb, bdb=raw.bassDb+sdb, hdb=raw.highDb+sdb;
    const g=sstep(-60,-44,rms); this.gate=fol(this.gate,g,15,150);
    this.vPk=Math.max(vdb,this.vPk-dt*4,-46); this.bPk=Math.max(bdb,this.bPk-dt*4,-46);
    const vn=Math.pow(clamp((vdb-(this.vPk-28))/28,0,1),1.4), bn=Math.pow(clamp((bdb-(this.bPk-22))/22,0,1),1.6);
    const slope=(vdb-this.prevV)/dt; this.prevV=vdb; const tr=clamp((slope-40)/260,0,1);
    const gt=this.gate;
    this.voice=fol(this.voice,vn*gt,20,110); this.bass=fol(this.bass,bn*gt,15,120); this.trans=fol(this.trans,tr*gt,10,80);
    this.sinceOnset+=dt; this.onset=false;
    if(tr*gt>.35&&this.sinceOnset>.13&&vn>.25){ this.onset=true; this.sinceOnset=0; }
    if(gt>.5){ this.active=(this.active||0)+dt; if(this.longDb===null) this.shortDb=rms; this.shortDb=fol(this.shortDb,rms,250,700); if(this.active<.6) this.longDb=this.shortDb; else this.longDb=fol(this.longDb,this.shortDb,8000,8000); }
    const loudAbs=sstep(-9,-3,this.shortDb), loudRel=this.longDb===null?0:sstep(5,12,this.shortDb-this.longDb);
    const harsh=sstep(-24,-9,hdb-vdb)*gt;
    this.loud=fol(this.loud,Math.max(loudAbs,loudRel)*gt,500,1800); this.harsh=fol(this.harsh,harsh,400,1500);
    this.autoMood=clamp(.28*this.gate+.1*this.voice+.8*sstep(.22,.85,this.loud*(.5+.7*this.harsh)),0,1);
    this.level=this.voice;
    return this;
  }
}

/* ---------------- Simulation: preset + features -> uniforms ---------------- */
class BlobSim{
  constructor(preset,seed=1){ this.rnd=mulberry(seed*9301+17); this.time=0; this.phase=this.rnd()*50; this.drops=[0,1,2,3].map(()=>({p:[0,0,0],v:[0,0,0],r:0,life:9}));
    this.splashAge=9; this.splashDir=[0,0,1]; this.blink=0; this.nextBlink=2; this.look=[0,0]; this.lookT=[0,0]; this.nextLook=1;
    this.levelOverride=null; this.levelAge=9; this.speaking=false; this.spkEnv=0; this.spkNext=0; this.spkTarget=0; this.prevLevel=0;
    this.f={voice:0,bass:0,trans:0,onset:false,gate:0,autoMood:0};
    this.setPreset(preset); this.mood=this.moodTarget; }
  setPreset(p){ this.preset=normalizePreset(p); this._colors(); this.auto=!!this.preset.mood.auto; this.manualMood=moodValue(this.preset.mood.default); this.moodTarget=this.manualMood; this.think=this.preset.mood.default==='thinking'?1:0; this._spikes(); }
  _colors(){ const c=this.preset.colors; this.C=[hexToLin(c.primary),hexToLin(c.secondary),hexToLin(c.accent),hexToLin(c.anger),hexToLin(c.eyes||'#ffffff')]; }
  setColors(c){ Object.assign(this.preset.colors,c); this._colors(); }
  _spikes(){ const n=clamp(Math.round(this.preset.shape.spikes),0,24); const r=mulberry(777); const a=new Float32Array(96);
    for(let i=0;i<24;i++){ const y=1-2*(i+.5)/24, rr=Math.sqrt(1-y*y), th=i*2.39996+.3; a.set([Math.cos(th)*rr+(r()-.5)*.25,y+(r()-.5)*.25,Math.sin(th)*rr+(r()-.5)*.25,r()],i*4);
      const L=Math.hypot(a[i*4],a[i*4+1],a[i*4+2]); a[i*4]/=L;a[i*4+1]/=L;a[i*4+2]/=L; }
    this.spk=a; this.nSpk=n; }
  setMood(m){ if(m==='auto'){ this.auto=true; return; } this.auto=false; this.manualMood=moodValue(m); this.think=(m==='thinking')?1:0; }
  setLevel(v){ this.levelOverride=clamp(+v||0,0,1); this.levelAge=0; }
  speak(on){ this.speaking=!!on; }
  update(dt,feat){
    const P=this.preset, S=P.shape, M=P.mood; this.time+=dt;
    let f=feat?{voice:feat.voice,bass:feat.bass,trans:feat.trans,onset:feat.onset,gate:feat.gate,autoMood:feat.autoMood}:{voice:0,bass:0,trans:0,onset:false,gate:0,autoMood:0};
    // agent level override (TTS amplitude)
    this.levelAge+=dt;
    if(this.levelOverride!==null&&this.levelAge<.35){ const v=this.levelOverride; const tr=clamp((v-this.prevLevel)/dt/6,0,1); this.prevLevel=v;
      f.voice=Math.max(f.voice,v); f.bass=Math.max(f.bass,v*.7); f.trans=Math.max(f.trans,tr); f.gate=Math.max(f.gate,v>.03?1:0); if(tr>.5&&this.f.sinceOn>.15) f.onset=true; f.autoMood=Math.max(f.autoMood,.3*f.gate+.5*sstep(.75,1,v)); }
    // procedural speech when speak(true) with no audio
    if(this.speaking&&f.gate<.2){ if(this.time>this.spkNext){ const pause=this.rnd()<.15; this.spkTarget=pause?0:.45+.55*this.rnd(); this.spkNext=this.time+(pause?.25:.09+.16*this.rnd()); if(!pause&&this.rnd()<.4) f.onset=true; }
      this.spkEnv+=(this.spkTarget-this.spkEnv)*(1-Math.exp(-dt/(this.spkTarget>this.spkEnv?.03:.08)));
      f.voice=Math.max(f.voice,this.spkEnv); f.bass=Math.max(f.bass,this.spkEnv*.5); f.trans=Math.max(f.trans,f.onset?.8:0); f.gate=1; f.autoMood=Math.max(f.autoMood,.32); }
    this.f.sinceOn=(this.f.sinceOn||0)+dt; if(f.onset) this.f.sinceOn=0;
    // smooth combined
    const s=this.f; const k=(a,b,x)=>a+(x-a)*(1-Math.exp(-dt/b));
    s.voice=f.voice; s.bass=f.bass; s.trans=f.trans; s.gate=f.gate;
    this.moodTarget=this.auto?Math.max(f.autoMood, this.manualMood*0): this.manualMood;
    if(this.auto&&this.speaking) this.moodTarget=Math.max(this.moodTarget,.3);
    const tau=this.moodTarget>this.mood?M.attack:M.release; this.mood=k(this.mood,tau,this.moodTarget);
    this.thinkS=k(this.thinkS||0,.4,this.think&&!this.auto?1:0);
    const mood=this.mood;
    this.phase+=dt*S.speed*(1+1.9*Math.pow(mood,1.5)+.35*f.voice);
    // droplets
    const R=S.radius;
    if(f.onset){ this.splashAge=0; const th=this.rnd()*6.283, y=this.rnd()*1.6-.8, rr=Math.sqrt(1-y*y); this.splashDir=[Math.cos(th)*rr,y,Math.sin(th)*rr];
      const d=this.drops.reduce((a,b)=>a.life>b.life?a:b); if(d.life>.45){ const sp=(1.5+1.4*f.trans)*R; d.p=this.splashDir.map(x=>x*R*.9); d.v=this.splashDir.map(x=>x*sp); d.r=R*(.09+.07*this.rnd()); d.life=0; } }
    this.splashAge+=dt;
    const drops=new Float32Array(16);
    this.drops.forEach((d,i)=>{ d.life+=dt; for(let j=0;j<3;j++){ d.v[j]+=(-d.p[j]*10-d.v[j]*1.2)*dt; d.p[j]+=d.v[j]*dt; } const w=d.life<.9?d.r*(1-d.life/.9):0; drops.set([d.p[0],d.p[1],d.p[2],w],i*4); });
    // eyes
    if(this.time>this.nextBlink){ this.blink=.14; this.nextBlink=this.time+2+this.rnd()*4; }
    this.blink=Math.max(0,this.blink-dt); const open=this.blink>0?Math.abs(this.blink-.07)/.07:1;
    if(this.time>this.nextLook){ this.lookT=[(this.rnd()-.5)*1.2,(this.rnd()-.5)*.6]; this.nextLook=this.time+1+this.rnd()*2.5; }
    this.look=this.look.map((v,i)=>k(v,.15,this.lookT[i]));
    // rotation
    const a=this.phase*.22, b=Math.sin(this.phase*.13)*.35, ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
    const rot=new Float32Array([ca,sa*sb,-sa*cb, 0,cb,sb, sa,-ca*sb,ca*cb]);
    const ang=sstep(.55,1,mood)*M.jitter;
    const shake=[(this.rnd()-.5)*.014*ang*(.4+f.voice),(this.rnd()-.5)*.014*ang*(.4+f.voice)];
    const spikeAmt=clamp(sstep(M.spikeStart,1,mood)+M.spikeBias,0,1)*(this.nSpk>0?1:0);
    const tendAmt=sstep(M.tendrilStart,1,mood)*(S.tendrils>0?1:0);
    let fx=0; (P.effects||[]).forEach(e=>{ if(FX[e]) fx|=FX[e]; });
    return { uTime:this.time, uPhase:this.phase, uStyle:Math.max(0,STYLES.indexOf(P.style)), uFx:fx, uFxI:P.fxIntensity, uGlow:P.glow, uScan:P.scanlines?1:0,
      uBg:P.background==='transparent'?1:(P.background==='gradient'?2:0),
      uC0:this.C[0],uC1:this.C[1],uC2:this.C[2],uCA:this.C[3],uEyeCol:this.C[4],
      uVoice:f.voice,uBass:f.bass,uTrans:f.trans,uMood:mood,uThink:this.thinkS,uSplashAge:this.splashAge,uSplashDir:this.splashDir,
      uShape:[R,S.blobiness,S.wobble,S.ripple], uShape2:[S.pulse,S.satellites,S.spikeLength,S.spikeWidth], uShape3:[S.tendrils,spikeAmt,tendAmt,M.tint],
      uShape4:[S.spread,S.satSize,M.jitter,P.exposure], uDrops:drops, uSpk:this.spk, uNSpk:this.nSpk,
      uEyes:[P.eyes.enabled?1:0,P.eyes.size,P.eyes.spacing,open], uLook:this.look, uShake:shake, uRot:rot };
  }
}

/* ---------------- Live audio input ---------------- */
class AudioIn{
  constructor(){ this.ctx=null; this.kind='none'; this.el=null; this.src=null; this.stream=null; this.demo=null; }
  async ensure(){ if(this.ctx){ if(this.ctx.state==='suspended') await this.ctx.resume(); return; }
    const AC=window.AudioContext||window.webkitAudioContext; this.ctx=new AC();
    this.an=this.ctx.createAnalyser(); this.an.fftSize=2048; this.an.smoothingTimeConstant=0;
    this.out=this.ctx.createGain(); this.out.connect(this.ctx.destination);
    this.rec=this.ctx.createMediaStreamDestination ? this.ctx.createMediaStreamDestination() : null;
    this.fq=new Float32Array(this.an.frequencyBinCount); this.td=new Float32Array(this.an.fftSize);
    if(this.ctx.state==='suspended') await this.ctx.resume(); }
  _disconnect(){ try{ if(this.src) this.src.disconnect(); }catch(e){} if(this.el){ this.el.pause(); } if(this.stream){ this.stream.getTracks().forEach(t=>t.stop()); this.stream=null; } if(this.demo){ this.demo.stop(); this.demo=null; } this.src=null; }
  _route(node,audible){ this.src=node; node.connect(this.an); if(audible){ node.connect(this.out); } if(this.rec) node.connect(this.rec); }
  async useMic(){ await this.ensure(); this._disconnect(); this.stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}}); this._route(this.ctx.createMediaStreamSource(this.stream),false); this.kind='mic'; }
  async useFile(fileOrUrl,loop=true){ await this.ensure(); this._disconnect();
    if(!this.el){ this.el=new Audio(); if(typeof fileOrUrl==='string'&&/^https?:/.test(fileOrUrl)&&new URL(fileOrUrl,location.href).origin!==location.origin) this.el.crossOrigin='anonymous'; this.elNode=this.ctx.createMediaElementSource(this.el); }
    this.el.src=typeof fileOrUrl==='string'?fileOrUrl:URL.createObjectURL(fileOrUrl); this.el.loop=loop;
    this._route(this.elNode,true); await this.el.play(); this.kind='file'; }
  async useDemo(mode='talk'){ await this.ensure(); this._disconnect(); this.demo=new DemoVoice(this.ctx,mode); this._route(this.demo.out,true); this.kind='demo-'+mode; }
  stop(){ this._disconnect(); this.kind='none'; }
  pause(){ if(this.el&&this.kind==='file'){ if(this.el.paused) this.el.play(); else this.el.pause(); } }
  raw(){ if(!this.ctx||this.kind==='none') return null;
    const an=this.an; an.getFloatFrequencyData(this.fq); an.getFloatTimeDomainData(this.td);
    let s=0; for(let i=0;i<this.td.length;i++) s+=this.td[i]*this.td[i]; const rmsDb=10*Math.log10(s/this.td.length+1e-12);
    const hz=this.ctx.sampleRate/an.fftSize; const band=(lo,hi)=>{ let p=0; for(let i=Math.max(1,Math.floor(lo/hz));i<=Math.min(this.fq.length-1,Math.ceil(hi/hz));i++){ const d=this.fq[i]; if(d>-200) p+=Math.pow(10,d/10);} return 10*Math.log10(p+1e-12); };
    return {rmsDb,voiceDb:band(200,4000),bassDb:band(30,160),highDb:band(4000,11000)}; }
}
/* Speech-like synth for testing without a mic: buzz source -> formant filters -> syllable envelope. */
class DemoVoice{
  constructor(ctx,mode){ this.ctx=ctx; this.mode=mode; const shout=mode==='shout';
    this.out=ctx.createGain(); this.out.gain.value=shout?.9:.35;
    this.osc=ctx.createOscillator(); this.osc.type='sawtooth'; this.osc.frequency.value=shout?230:125;
    this.lfo=ctx.createOscillator(); this.lfo.frequency.value=5.5; const lg=ctx.createGain(); lg.gain.value=shout?9:4; this.lfo.connect(lg); lg.connect(this.osc.frequency);
    this.env=ctx.createGain(); this.env.gain.value=0;
    const pre=ctx.createGain(); this.osc.connect(pre);
    this.f=[0,1,2].map(i=>{ const b=ctx.createBiquadFilter(); b.type='bandpass'; b.Q.value=shout?6:9; const g=ctx.createGain(); g.gain.value=[1,.6,.35][i]*(shout?1.4:1); pre.connect(b); b.connect(g); g.connect(this.env); return b; });
    if(shout){ const ws=ctx.createWaveShaper(); const c=new Float32Array(1024); for(let i=0;i<1024;i++){ const x=i/512-1; c[i]=Math.tanh(x*6);} ws.curve=c; this.env.disconnect(); this.env.connect(ws); ws.connect(this.out); } else this.env.connect(this.out);
    const nb=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate); const d=nb.getChannelData(0); for(let i=0;i<d.length;i++) d[i]=Math.random()*2-1;
    this.noise=ctx.createBufferSource(); this.noise.buffer=nb; this.noise.loop=true; const hp=ctx.createBiquadFilter(); hp.type='highpass'; hp.frequency.value=3500; this.nenv=ctx.createGain(); this.nenv.gain.value=0; this.noise.connect(hp); hp.connect(this.nenv); this.nenv.connect(this.out);
    this.osc.start(); this.lfo.start(); this.noise.start(); this.t=ctx.currentTime+.05; this._sched(); this.iv=setInterval(()=>this._sched(),500); }
  _sched(){ const ctx=this.ctx, shout=this.mode==='shout'; const V=[[730,1090,2440],[270,2290,3010],[300,870,2240],[530,1840,2480],[570,840,2410],[440,1020,2240]];
    while(this.t<ctx.currentTime+2){ const t=this.t;
      if(Math.random()<(shout?.06:.14)){ this.t+=.18+Math.random()*.35; continue; }
      const len=(shout?.16:.11)+Math.random()*.14, amp=(shout?.9:.5)+Math.random()*.4, v=V[Math.floor(Math.random()*V.length)], sc=shout?1.15:1;
      if(Math.random()<.35){ this.nenv.gain.setTargetAtTime(shout?.25:.12,t,.005); this.nenv.gain.setTargetAtTime(0,t+.04,.01); }
      this.env.gain.setTargetAtTime(amp,t+.02,.018); this.env.gain.setTargetAtTime(.0,t+len,.035);
      this.f.forEach((b,i)=>b.frequency.setTargetAtTime(v[i]*sc,t,.03));
      this.osc.frequency.setTargetAtTime((shout?230:125)*(.9+Math.random()*.25),t,.05);
      this.t+=len+.03+Math.random()*.06; } }
  stop(){ clearInterval(this.iv); try{ this.osc.stop(); this.lfo.stop(); this.noise.stop(); this.out.disconnect(); }catch(e){} }
}

G.AIBlobCore={STYLES,STYLE_NAMES,FX,MOODS,QUALITY,DEFAULT,normalizePreset,moodValue,hexToLin,BlobRenderer,BlobSim,Features,AudioIn,clamp,sstep,clone};
})(window);
