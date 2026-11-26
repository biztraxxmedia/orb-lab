(function(){
'use strict';
const C=window.AIBlobCore, PRESETS=(window.AIBLOB_PRESETS||[]).map(C.normalizePreset);
const canvas=document.getElementById('gl'), grid=document.getElementById('grid'), hdr=document.querySelector('header');
let R; try{ R=new C.BlobRenderer(canvas); }catch(e){ const el=document.getElementById('err'); el.style.display='block'; el.textContent='WebGL2 is not available here: '+e.message; }
const QS={low:{scale:.5,steps:44,q:0},medium:{scale:.7,steps:64,q:1},high:{scale:1,steps:90,q:2}};
let mode='cycle', quality='medium', scale=QS.medium.scale, micOn=false;
const audio=new C.AudioIn(), feat=new C.Features();
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const cards=PRESETS.map((p,i)=>{
  const el=document.createElement('div'); el.className='card';
  const url='AIBlob_v1.html?preset='+encodeURIComponent(p.id);
  el.innerHTML=`<div class="pv" title="Open ${esc(p.name)}"><span class="cat">${esc(p.category)}</span></div>
   <div class="info"><div class="name">${esc(p.name)}</div><div class="desc">${esc(p.description)}</div>
   <div class="chips"><span class="chip">${['primary','secondary','accent','anger'].map(k=>`<i class="sw" style="background:${p.colors[k]}"></i>`).join('')}</span><span class="chip">${esc(C.STYLE_NAMES[p.style])}</span>${p.eyes.enabled?'<span class="chip">eyes</span>':''}${p.effects.map(f=>`<span class="chip">${f}</span>`).join('')}</div>
   <div class="acts"><button data-m="calm">Calm</button><button data-m="talk">Talk</button><button data-m="angry" class="ang">Angry</button><a href="${url}">Open ▸</a></div></div>`;
  grid.appendChild(el);
  const c={el,pv:el.querySelector('.pv'),sim:new C.BlobSim(p,i+1),own:null,hover:false,off:i*1.7};
  el.querySelector('.pv').onclick=()=>location.href=url;
  el.querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>{ c.own=c.own===b.dataset.m?null:b.dataset.m; el.querySelectorAll('[data-m]').forEach(x=>x.classList.toggle('on',x.dataset.m===c.own)); });
  c.pv.onmouseenter=()=>c.hover=true; c.pv.onmouseleave=()=>c.hover=false;
  return c;
});
function setMode(m){ mode=m; document.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('on',b.dataset.mode===m)); }
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.mode)); setMode('cycle');
document.getElementById('mic').onclick=async e=>{ try{ if(micOn){ audio.stop(); micOn=false; } else { await audio.useMic(); micOn=true; } e.target.classList.toggle('on',micOn); }catch(err){ alert('Mic failed: '+err.message); } };
document.getElementById('q').onchange=e=>{ quality=e.target.value; scale=QS[quality].scale; };
function resize(){ const dpr=Math.min(devicePixelRatio||1,2); canvas.width=Math.round(innerWidth*dpr*scale); canvas.height=Math.round(innerHeight*dpr*scale); }
let last=performance.now(), acc=0, n=0, curScale=0;
function loop(now){
  const dt=Math.min(.1,(now-last)/1000); last=now;
  if(curScale!==scale){ curScale=scale; resize(); }
  const raw=micOn?audio.raw():null; if(raw) feat.update(raw,dt,1.2);
  if(R){ R.clear(); const k=canvas.width/innerWidth, H=innerHeight, q=QS[quality];
    for(const c of cards){ const r=c.pv.getBoundingClientRect();
      // per-card behaviour
      let m=c.own||(c.hover?'talk':mode);
      if(m==='cycle'){ const ph=((c.sim.time+c.off)%12); m=ph<4?'calm':ph<8?'talk':'angry'; }
      c.sim.speak(m==='talk'||m==='angry'); c.sim.setMood(m==='angry'?1:m==='talk'?'speaking':'calm');
      const U=c.sim.update(dt,micOn?feat:null);
      if(r.bottom<0||r.top>H||r.width<2) continue;
      U.uSteps=q.steps; U.uQ=q.q;
      const hb=hdr.getBoundingClientRect().bottom-8, top=Math.max(r.top,hb), bot=Math.min(r.bottom,H); if(bot<=top) continue;
      const rect=[Math.round(r.left*k),Math.round((H-r.bottom)*k),Math.round(r.width*k),Math.round(r.height*k)];
      R.draw(rect,U,c.sim.preset,[rect[0],Math.round((H-bot)*k),rect[2],Math.round((bot-top)*k)]);
    } }
  acc+=dt; n++; if(acc>1.5){ const fps=n/acc; acc=0; n=0; document.getElementById('fps').textContent=fps.toFixed(0)+' fps';
    if(fps<38&&scale>.5){ scale=Math.max(.5,scale*.85); } }
  requestAnimationFrame(loop);
}
addEventListener('resize',()=>{curScale=0;});
requestAnimationFrame(t=>{ last=t; loop(t); });
window.AIBlobGallery={cards,setMode};
})();
