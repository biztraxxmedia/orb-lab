/* AIBlob player: full-screen blob + panel + agent API. */
(function(){
'use strict';
const C=window.AIBlobCore, PRESETS=(window.AIBLOB_PRESETS||[]).map(C.normalizePreset);
const Q=new URLSearchParams(location.search+(location.hash?'&'+location.hash.slice(1):''));
const RENDER=Q.get('render')==='1';
const canvas=document.getElementById('c'), ui=document.getElementById('ui'), tip=document.getElementById('tip');
let renderer;
try{ renderer=new C.BlobRenderer(canvas,{preserve:RENDER}); }
catch(e){ const el=document.getElementById('err'); el.style.display='flex'; el.textContent='This device/browser could not start WebGL2: '+e.message; console.error(e); return; }
const findPreset=id=>PRESETS.find(p=>p.id===id);
let preset=C.clone(findPreset(Q.get('preset'))||PRESETS[0]||C.normalizePreset({}));
const sim=new C.BlobSim(preset,3), feat=new C.Features(), audio=new C.AudioIn();
const ORDER=['low','medium','high','ultra'];
let quality=Q.get('quality')||'auto', tier=quality==='auto'?'high':quality, sens=+(Q.get('sens')||preset.mood.sensitivity||1);
let clean=Q.get('clean')==='1', recorder=null, fps=60;
if(Q.get('mood')) sim.setMood(Q.get('mood'));
if(Q.get('bg')) sim.preset.background=Q.get('bg');
if(Q.get('style')) sim.preset.style=Q.get('style');
const SILENT={rmsDb:-120,voiceDb:-120,bassDb:-120,highDb:-120};

function resize(){
  if(RENDER){ const w=+(Q.get('w')||1920), h=+(Q.get('h')||1080); canvas.width=w; canvas.height=h; canvas.style.width=w+'px'; canvas.style.height=h+'px'; return; }
  const dpr=Math.min(window.devicePixelRatio||1,2), s=C.QUALITY[tier].scale;
  canvas.width=Math.max(2,Math.round(innerWidth*dpr*s)); canvas.height=Math.max(2,Math.round(innerHeight*dpr*s));
}
addEventListener('resize',resize); resize();
function frame(dt,raw,draw=true){
  if(raw) feat.update(raw,dt,sens); else feat.update(SILENT,dt,1);
  const U=sim.update(dt,feat), q=C.QUALITY[tier]; U.uSteps=q.steps; U.uQ=q.q;
  document.body.classList.toggle('tbg',sim.preset.background==='transparent');
  if(draw) renderer.draw([0,0,canvas.width,canvas.height],U,sim.preset);
  return U;
}
// ---------- main loop + adaptive quality ----------
let last=performance.now(), acc=0, nfr=0, slow=0, good=0;
function loop(now){
  const dt=Math.min(.1,(now-last)/1000); last=now;
  frame(dt,audio.raw());
  acc+=dt; nfr++;
  if(acc>1.2){ fps=nfr/acc; acc=0; nfr=0; const el=document.getElementById('fps'); if(el) el.textContent=`${fps.toFixed(0)} fps · ${tier} · ${canvas.width}×${canvas.height} · mood ${sim.mood.toFixed(2)}${sim.auto?' (auto)':''}`;
    if(quality==='auto'){ const i=ORDER.indexOf(tier);
      if(fps<45&&i>0){ if(++slow>=2){ tier=ORDER[i-1]; slow=0; resize(); syncUI(); } } else slow=0;
      if(fps>58&&i<2){ if(++good>=4){ tier=ORDER[i+1]; good=0; resize(); syncUI(); } } else good=0; } }
  requestAnimationFrame(loop);
}
// ---------- API ----------
function applyPreset(p){ const keepAuto=sim.auto; sim.setPreset(typeof p==='string'?(findPreset(p)||sim.preset):C.normalizePreset(p)); sens=sim.preset.mood.sensitivity||sens; buildUI(); }
const API={
  version:'1.0',
  setMood(m){ sim.setMood(m); syncUI(); },
  setAutoMood(on){ if(on) sim.setMood('auto'); else sim.setMood(sim.mood); syncUI(); },
  setStyle(s){ if(C.STYLES.includes(s)){ sim.preset.style=s; syncUI(); } },
  setPreset(p){ applyPreset(p); },
  setLevel(v){ sim.setLevel(v); },
  setColors(c){ const m={}; for(const k in c){ const kk={color1:'primary',color2:'secondary',color3:'accent'}[k]||k; m[kk]=c[k]; } sim.setColors(m); syncUI(); },
  setEffects(list){ sim.preset.effects=(Array.isArray(list)?list:String(list).split(/[ ,]+/)).filter(e=>e in C.FX); syncUI(); },
  setEyes(on){ sim.preset.eyes.enabled=!!on; syncUI(); },
  speak(on){ if(on==='start') on=true; if(on==='stop') on=false; sim.speak(on); },
  setQuality(q){ quality=q; tier=q==='auto'?'high':q; resize(); syncUI(); },
  setSensitivity(s){ sens=+s; syncUI(); },
  setBackground(b){ sim.preset.background=b; syncUI(); },
  async useMic(){ await audio.useMic(); syncUI(); }, async useFile(f){ await audio.useFile(f); syncUI(); },
  async useDemo(m){ await audio.useDemo(m||'talk'); syncUI(); }, stopAudio(){ audio.stop(); syncUI(); },
  record(on){ if(on===undefined) on=!recorder; on?startRec():stopRec(); },
  setClean(on){ clean=!!on; document.body.classList.toggle('clean',clean); },
  getPreset(){ return C.clone(sim.preset); }, presets(){ return PRESETS.map(p=>p.id); },
  getState(){ return {preset:sim.preset.id,style:sim.preset.style,mood:sim.mood,auto:sim.auto,voice:feat.voice,bass:feat.bass,gate:feat.gate,autoMood:feat.autoMood,loud:feat.loud,harsh:feat.harsh,shortDb:feat.shortDb,longDb:feat.longDb,fps,tier,input:audio.kind}; },
  // offline deterministic render: AIBlob.renderFrame({dt, raw, ...setters})
  renderFrame(o={}){ for(const k of ['preset','style','colors','effects','eyes','background']) if(o[k]!==undefined) API['set'+k[0].toUpperCase()+k.slice(1)](o[k]);
    if(o.mood!==undefined) sim.setMood(o.mood); if(o.exposure!==undefined) sim.preset.exposure=o.exposure; if(o.level!==undefined) sim.setLevel(o.level); if(o.tier) tier=o.tier;
    const U=frame(o.dt||1/30,o.raw||null,o.draw!==false); if(o.sync){ const px=new Uint8Array(4); renderer.gl.readPixels(0,0,1,1,renderer.gl.RGBA,renderer.gl.UNSIGNED_BYTE,px); } return U.uMood; }
};
window.AIBlob=API;
function handle(msg){ if(!msg) return; if(typeof msg==='string'){ try{ msg=JSON.parse(msg); }catch(e){ return; } }
  let m=msg.aiblob!==undefined?msg.aiblob:msg;
  if(typeof m==='string'){ if(API[m]) API[m](msg.value); return; }
  if(m&&m.cmd){ if(API[m.cmd]) API[m.cmd](m.value); return; }
  if(m&&typeof m==='object'){ const ks=Object.keys(m).sort((a,b)=>(b==='setPreset')-(a==='setPreset')); for(const k of ks) if(typeof API[k]==='function') API[k](m[k]); } }
addEventListener('message',e=>handle(e.data));
if(Q.get('ws')){ const url=Q.get('ws'); const conn=()=>{ try{ const ws=new WebSocket(url); ws.onmessage=e=>handle(e.data); ws.onclose=()=>setTimeout(conn,3000); }catch(e){ setTimeout(conn,3000); } }; conn(); }
// ---------- recording ----------
async function startRec(){ if(recorder) return; try{ await audio.ensure(); }catch(e){}
  const tracks=[...canvas.captureStream(60).getVideoTracks()]; if(audio.rec) tracks.push(...audio.rec.stream.getAudioTracks());
  const mime=['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm','video/mp4'].find(m=>window.MediaRecorder&&MediaRecorder.isTypeSupported(m));
  if(!mime){ alert('Recording is not supported in this browser.'); return; }
  const chunks=[]; recorder=new MediaRecorder(new MediaStream(tracks),{mimeType:mime,videoBitsPerSecond:16e6});
  recorder.ondataavailable=e=>{ if(e.data.size) chunks.push(e.data); };
  recorder.onstop=()=>{ const b=new Blob(chunks,{type:mime}); const a=document.createElement('a'); a.href=URL.createObjectURL(b); a.download=`aiblob-${sim.preset.id}-${Date.now()}.${mime.includes('mp4')?'mp4':'webm'}`; document.body.appendChild(a); a.click(); a.remove(); };
  recorder.start(250); syncUI(); }
function stopRec(){ if(!recorder) return; recorder.stop(); recorder=null; syncUI(); }
// ---------- UI ----------
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function buildUI(){
  const P=sim.preset, cats={}; PRESETS.forEach(p=>(cats[p.category]=cats[p.category]||[]).push(p));
  const opts=Object.keys(cats).map(c=>`<optgroup label="${esc(c)}">${cats[c].map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join('')}</optgroup>`).join('')+(findPreset(P.id)?'':`<option value="${esc(P.id)}">${esc(P.name)} (loaded)</option>`);
  ui.innerHTML=`<h1 id="pname">${esc(P.name)}</h1><div class="sub">${esc(P.description||'')}</div>
  <div class="row"><label>Preset</label><div class="inl"><button data-a="prev">‹</button><select id="preset">${opts}</select><button data-a="next">›</button></div></div>
  <div class="row"><label>Style</label><select id="style">${C.STYLES.map(s=>`<option value="${s}">${C.STYLE_NAMES[s]}</option>`).join('')}</select></div>
  <div class="row"><label>Mood</label><div class="seg" id="moods">${Object.keys(C.MOODS).map(m=>`<button data-m="${m}" class="${m==='angry'?'ang':''}">${m}</button>`).join('')}<button data-m="auto">auto</button></div>
    <input type="range" id="moodv" min="0" max="1" step="0.01"></div>
  <div class="row"><label>Input</label><div class="seg" id="inputs"><button data-i="mic">🎙 Mic</button><button data-i="file">File…</button><button data-i="talk">Demo talk</button><button data-i="shout">Demo shout</button><button data-i="speak">Speak</button><button data-i="none">Off</button></div><input type="file" id="file" accept="audio/*,video/*,.json" hidden></div>
  <div class="row"><label>Sensitivity <span id="sensv"></span></label><input type="range" id="sens" min="0.3" max="3" step="0.05"></div>
  <div class="row"><label>Colors</label><div class="cols">${['primary','secondary','accent','anger','eyes'].map(k=>`<div><input type="color" data-c="${k}">${k}</div>`).join('')}</div></div>
  <div class="row"><label>Effects</label><div class="seg" id="fx">${Object.keys(C.FX).map(f=>`<button data-f="${f}">${f}</button>`).join('')}</div></div>
  <div class="row"><div class="inl"><button id="eyes">Eyes</button><button id="scan">Scanlines</button></div></div>
  <div class="row"><div class="inl"><div><label>Quality</label><select id="quality">${['auto',...ORDER].map(q=>`<option>${q}</option>`).join('')}</select></div><div><label>Background</label><select id="bg"><option>black</option><option>gradient</option><option>transparent</option></select></div></div></div>
  <div class="row seg"><button data-a="fs">⛶ Fullscreen</button><button id="rec" data-a="rec">● Record</button><button data-a="clean">Clean mode</button><button data-a="export">Export preset</button><button data-a="gallery">Gallery</button></div>
  <div id="fps">…</div>`;
  const $=s=>ui.querySelector(s);
  $('#preset').onchange=e=>applyPreset(e.target.value);
  $('#style').onchange=e=>API.setStyle(e.target.value);
  ui.querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>API.setMood(b.dataset.m));
  $('#moodv').oninput=e=>API.setMood(+e.target.value);
  ui.querySelectorAll('[data-i]').forEach(b=>b.onclick=async()=>{ const i=b.dataset.i; try{
    if(i==='mic') await API.useMic(); else if(i==='file') $('#file').click(); else if(i==='talk'||i==='shout') await API.useDemo(i); else if(i==='speak'){ sim.speak(!sim.speaking); syncUI(); } else API.stopAudio(); }catch(err){ alert('Audio input failed: '+err.message); } });
  $('#file').onchange=e=>{ const f=e.target.files[0]; if(f) loadFile(f); e.target.value=''; };
  $('#sens').oninput=e=>API.setSensitivity(e.target.value);
  ui.querySelectorAll('[data-c]').forEach(inp=>inp.oninput=()=>API.setColors({[inp.dataset.c]:inp.value}));
  ui.querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>{ const s=new Set(sim.preset.effects); s.has(b.dataset.f)?s.delete(b.dataset.f):s.add(b.dataset.f); API.setEffects([...s]); });
  $('#eyes').onclick=()=>API.setEyes(!sim.preset.eyes.enabled);
  $('#scan').onclick=()=>{ sim.preset.scanlines=!sim.preset.scanlines; syncUI(); };
  $('#quality').onchange=e=>API.setQuality(e.target.value);
  $('#bg').onchange=e=>API.setBackground(e.target.value);
  ui.querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>action(b.dataset.a));
  syncUI();
}
function syncUI(){ const P=sim.preset, $=s=>ui.querySelector(s); if(!$('#style')) return;
  $('#preset').value=P.id; $('#style').value=P.style; $('#pname').textContent=P.name;
  ui.querySelectorAll('[data-m]').forEach(b=>b.classList.toggle('on',b.dataset.m==='auto'?sim.auto:(!sim.auto&&Math.abs(C.MOODS[b.dataset.m]-sim.manualMood)<.01)));
  $('#moodv').value=sim.auto?sim.mood:sim.manualMood;
  ui.querySelectorAll('[data-i]').forEach(b=>{ const i=b.dataset.i; b.classList.toggle('on', i==='speak'?sim.speaking: (i==='mic'&&audio.kind==='mic')||(i==='file'&&audio.kind==='file')||audio.kind==='demo-'+i); });
  $('#sens').value=sens; $('#sensv').textContent=(+sens).toFixed(2);
  ui.querySelectorAll('[data-c]').forEach(inp=>inp.value=P.colors[inp.dataset.c]||'#ffffff');
  ui.querySelectorAll('[data-f]').forEach(b=>b.classList.toggle('on',P.effects.includes(b.dataset.f)));
  $('#eyes').classList.toggle('on',!!P.eyes.enabled); $('#scan').classList.toggle('on',!!P.scanlines);
  $('#quality').value=quality; $('#bg').value=P.background; $('#rec').classList.toggle('on',!!recorder); $('#rec').textContent=recorder?'■ Stop rec':'● Record'; }
function step(d){ const i=PRESETS.findIndex(p=>p.id===sim.preset.id); applyPreset(PRESETS[(i+d+PRESETS.length)%PRESETS.length].id); }
function action(a){
  if(a==='prev') step(-1); else if(a==='next') step(1);
  else if(a==='fs'){ const d=document.documentElement; if(!document.fullscreenElement&&!document.webkitFullscreenElement){ (d.requestFullscreen||d.webkitRequestFullscreen||(()=>{})).call(d); } else (document.exitFullscreen||document.webkitExitFullscreen).call(document); }
  else if(a==='rec') API.record(); else if(a==='clean') API.setClean(true);
  else if(a==='export'){ const b=new Blob([JSON.stringify(sim.preset,null,2)],{type:'application/json'}); const el=document.createElement('a'); el.href=URL.createObjectURL(b); el.download=sim.preset.id+'.json'; el.click(); }
  else if(a==='gallery') location.href='index.html';
}
async function loadFile(f){ if(/\.json$/i.test(f.name)||f.type==='application/json'){ try{ applyPreset(JSON.parse(await f.text())); }catch(e){ alert('Not a valid preset: '+e.message); } } else { try{ await API.useFile(f); }catch(e){ alert('Could not play file: '+e.message); } } }
// auto-hide
let idle; function poke(){ if(clean) return; ui.classList.remove('hid'); tip.classList.remove('hid'); clearTimeout(idle); idle=setTimeout(()=>{ if(!ui.matches(':hover')){ ui.classList.add('hid'); tip.classList.add('hid'); } },3500); }
['mousemove','pointerdown','keydown'].forEach(e=>addEventListener(e,poke,{passive:true}));
let lastTap=0; canvas.addEventListener('pointerdown',()=>{ const n=Date.now(); if(clean&&n-lastTap<350) API.setClean(false); lastTap=n; });
addEventListener('keydown',e=>{ if(e.target.tagName==='INPUT'&&e.target.type!=='range') return; const k=e.key.toLowerCase();
  if(e.shiftKey&&/^Digit[1-5]$/.test(e.code)){ API.setMood(Object.keys(C.MOODS)[+e.code.slice(5)-1]); return; }
  if(/^[1-7]$/.test(e.key)){ API.setStyle(C.STYLES[+e.key-1]); return; }
  const map={h:()=>ui.classList.toggle('hid'),c:()=>API.setClean(!clean),f:()=>action('fs'),r:()=>API.record(),a:()=>API.setAutoMood(!sim.auto),e:()=>API.setEyes(!sim.preset.eyes.enabled),
    m:()=>API.useMic().catch(err=>alert(err.message)),t:()=>API.useDemo('talk'),y:()=>API.useDemo('shout'),o:()=>ui.querySelector('#file').click(),g:()=>action('gallery'),
    q:()=>API.setQuality(['auto',...ORDER][((['auto',...ORDER]).indexOf(quality)+1)%5]),' ':()=>{ if(audio.kind==='file') audio.pause(); else { sim.speak(!sim.speaking); syncUI(); } },
    arrowleft:()=>step(-1),arrowright:()=>step(1),arrowup:()=>API.setMood(Math.min(1,(sim.auto?sim.mood:sim.manualMood)+.1)),arrowdown:()=>API.setMood(Math.max(0,(sim.auto?sim.mood:sim.manualMood)-.1)),escape:()=>API.setClean(false)};
  if(map[k]){ e.preventDefault(); map[k](); } });
addEventListener('dragover',e=>{ e.preventDefault(); document.getElementById('drop').style.display='flex'; });
addEventListener('dragleave',e=>{ if(e.target===document.getElementById('drop')) e.target.style.display='none'; });
addEventListener('drop',e=>{ e.preventDefault(); document.getElementById('drop').style.display='none'; const f=e.dataTransfer.files[0]; if(f) loadFile(f); });
if(RENDER){ ui.remove(); tip.remove(); document.body.classList.add('clean'); }
else { buildUI(); API.setClean(clean); poke(); if(Q.get('audio')) API.useFile(Q.get('audio')).catch(e=>console.warn('autoplay blocked',e.message)); requestAnimationFrame(t=>{ last=t; loop(t); }); }
})();
