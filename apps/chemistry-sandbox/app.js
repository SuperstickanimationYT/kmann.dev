// ===== UI =====
(function(){
  if(typeof document==='undefined')return;
  const sim=new Sim();
  const cv=document.getElementById('world'),ctx=cv.getContext('2d');
  const ch=document.getElementById('chart'),cctx=ch.getContext('2d');
  const $=id=>document.getElementById(id);
  const siteCss=getComputedStyle(document.documentElement),token=name=>siteCss.getPropertyValue(name).trim();
  const chartStyle={background:token('--surface'),grid:token('--edge'),label:token('--text-dim'),line:token('--link'),font:'22px '+token('--font')};
  let paused=false,acc=0,sel=-1;
  const sT=$('sT'),sP=$('sP'),sD=$('sD'),sS=$('sS'),sM=$('sM'),cR=$('cR'),sH=$('sH'),sC=$('sC'),sL=$('sL'),sB=$('sB'),sG=$('sG'),sN=$('sN'),cB=$('cB'),sK=$('sK'),sI=$('sI');
  function sync(){
    sim.p.T=+sT.value;sim.p.photonRate=+sP.value;sim.p.dayLen=+sD.value;sim.p.maxShare=+sM.value;sim.p.relay=cR.checked;sim.p.hydro=+sH.value;sim.p.coul=+sC.value;sim.p.screen=+sL.value;sim.p.barrier=+sB.value;sim.p.catGain=+sG.value;sim.p.catDensity=+sN.value;sim.p.stiff=+sK.value;sim.p.immisc=+sI.value;
    $('oT').textContent=(+sT.value).toFixed(2);
    $('oP').textContent=(+sP.value).toFixed(3);
    $('oD').textContent=sD.value;
    $('oS').textContent=Math.pow(10,+sS.value).toFixed(2)+'x';
    $('oM').textContent=sM.value;$('oH').textContent=(+sH.value).toFixed(3);$('oC').textContent=(+sC.value).toFixed(2);$('oL').textContent=sL.value;$('oB').textContent=(+sB.value).toFixed(2);$('oG').textContent=(+sG.value).toFixed(2);$('oN').textContent=(+sN.value).toFixed(2);$('oK').textContent=(+sK.value).toFixed(2);$('oI').textContent=(+sI.value).toFixed(2);
  }
  [sT,sP,sD,sS,sM,cR,sH,sC,sL,sB,sG,sN,sK,sI].forEach(e=>e.addEventListener('input',sync));sync();

  // ----- camera -----
  const cam={x:sim.W/2,y:sim.H/2,z:1};
  const kScale=()=>cv.width/sim.W*cam.z;
  function clampCam(){
    const vw=sim.W/cam.z,vh=sim.H/cam.z;
    cam.x=Math.min(sim.W-vw/2,Math.max(vw/2,cam.x));
    cam.y=Math.min(sim.H-vh/2,Math.max(vh/2,cam.y));
  }
  function resetView(){cam.x=sim.W/2;cam.y=sim.H/2;cam.z=1}
  function toWorld(cx,cy){
    const r=cv.getBoundingClientRect(),k=kScale();
    const px=(cx-r.left)*cv.width/r.width,py=(cy-r.top)*cv.height/r.height;
    return [(px-cv.width/2)/k+cam.x,(py-cv.height/2)/k+cam.y];
  }
  function zoomAt(cx,cy,f){
    const b=toWorld(cx,cy);cam.z=Math.min(40,Math.max(1,cam.z*f));
    const a=toWorld(cx,cy);cam.x+=b[0]-a[0];cam.y+=b[1]-a[1];clampCam();
  }
  function zoomCenter(f){const r=cv.getBoundingClientRect();zoomAt(r.left+r.width/2,r.top+r.height/2,f)}
  $('zin').onclick=()=>zoomCenter(1.6);
  $('zout').onclick=()=>zoomCenter(1/1.6);
  $('zreset').onclick=resetView;
  const ptrs=new Map();let moved=0,pinchD=0;
  cv.addEventListener('pointerdown',e=>{
    try{cv.setPointerCapture(e.pointerId)}catch(_){}
    ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});moved=0;
    if(ptrs.size===2){const [a,b]=[...ptrs.values()];pinchD=Math.hypot(a.x-b.x,a.y-b.y)}
  });
  cv.addEventListener('pointermove',e=>{
    const p=ptrs.get(e.pointerId);if(!p)return;
    const dx=e.clientX-p.x,dy=e.clientY-p.y;
    p.x=e.clientX;p.y=e.clientY;
    if(ptrs.size===1){
      const r=cv.getBoundingClientRect(),k=kScale();
      cam.x-=dx*(cv.width/r.width)/k;cam.y-=dy*(cv.height/r.height)/k;clampCam();moved+=Math.abs(dx)+Math.abs(dy);
    }else if(ptrs.size===2){
      const [a,b]=[...ptrs.values()];const d=Math.hypot(a.x-b.x,a.y-b.y);
      if(pinchD>0)zoomAt((a.x+b.x)/2,(a.y+b.y)/2,d/pinchD);
      pinchD=d;moved+=10;
    }
  });
  const up=e=>{
    const had=ptrs.delete(e.pointerId);
    if(had&&ptrs.size===0&&moved<6&&e.type==='pointerup')inspect(e.clientX,e.clientY);
    pinchD=0;
  };
  cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
  cv.addEventListener('wheel',e=>{e.preventDefault();zoomAt(e.clientX,e.clientY,Math.exp(-e.deltaY*0.0015))},{passive:false});
  cv.addEventListener('dblclick',e=>zoomAt(e.clientX,e.clientY,2));

  // ----- inspect -----
  function inspect(cx,cy){
    const w=toWorld(cx,cy),r=Math.max(5,16/kScale());let best=-1,bd=r*r;
    for(const a of sim.atoms){const d=(a.x-w[0])**2+(a.y-w[1])**2;if(d<bd){bd=d;best=a.id}}
    sel=best;
  }
  function infoText(){
    if(sel<0||sel>=sim.atoms.length)return 'Drag to pan, pinch or scroll to zoom, tap an atom to inspect it.';
    const a=sim.atoms[sel];
    if(a.inert)return 'Atom #'+a.id+': inert solvent (cannot bond or be ionised).';
    const seen=new Set([a.id]),q=[a];let comp=[];
    while(q.length){const x=q.pop();comp.push(x);for(const b of x.bonds){const o=b.a===x?b.d:b.a;if(!seen.has(o.id)){seen.add(o.id);q.push(o)}}}
    const sg=v=>(v>0?'+':'')+v;
    const roles=a.bonds.map(b=>b.a===a?'accepts '+b.n:(b.t===2?'relays '+b.n:'donates '+b.n)).join(', ')||'none';
    return 'Atom #'+a.id+': P='+a.P+', E='+a.E+', own charge '+sg(a.P-a.E)+', effective '+sg(sim.qeff(a))+'. Bonds: '+roles+'. Molecule of '+comp.length+' atom'+(comp.length>1?'s':'')+'.';
  }

  // ----- controls -----
  $('pause').onclick=()=>{paused=!paused;$('pause').textContent=paused?'Resume':'Pause'};
  $('step').onclick=()=>{sim.step();acc=0};
  $('reset').onclick=()=>{
    const n=Math.max(20,Math.min(3000,+$('nN').value||400));
    sim.reset(n,+$('nSeed').value||1,20,{solvent:+$('nS').value,lipids:+$('nL').value,tail:+$('nT').value,size:+$('sz').value,vesicle:$('cV').checked,vesicleR:90,a0:7.6,scaffold:0.15});
    resetView();sel=-1;acc=0;sync();
  };
  const set=(id,v)=>{$(id).value=v};
  function chemDefaults(){
    set('sT',0.18);set('sH',0.03);set('sC',2);set('sL',12);set('sP',0.02);set('sM',3);set('sK',0);set('sS',0.6);
    set('sB',1);set('sG',4);set('sN',0.15);set('sI',1);$('cV').checked=false;
  }
  function membraneSliders(){
    set('sT',0.10);set('sH',0.15);set('sC',0.5);set('sL',6);set('sP',0.008);set('sM',3);set('sK',0.2);set('sI',3);
  }
  $('preset').onclick=()=>{
    chemDefaults();set('nN',50);set('nS',300);set('nL',80);set('nT',3);set('sz',0.5);membraneSliders();set('sS',0.6);
    $('reset').onclick();
  };
  $('presetL').onclick=()=>{
    chemDefaults();set('nN',1200);set('nS',0);set('nL',0);set('sz',2);set('sS',0.6);
    $('reset').onclick();
  };
  $('presetLM').onclick=()=>{
    chemDefaults();set('nN',100);set('nS',2300);set('nL',190);set('nT',3);set('sz',1);membraneSliders();set('sS',0.3);
    $('reset').onclick();
  };
  $('presetV').onclick=()=>{
    chemDefaults();set('nN',100);set('nS',2100);set('nL',0);set('nT',3);set('sz',1);membraneSliders();
    set('sT',0.06);set('sH',0.25);set('sI',5);set('sP',0);set('sS',0.3);$('cV').checked=true;
    $('reset').onclick();
  };
  const statDefs=[['t','Tick'],['mols','Molecules (2+ atoms)'],['largest','Largest molecule'],['big','Molecules of 4+'],['avg','Mean molecule size'],
    ['bonds','Bonds'],['ions','Charged atoms'],['free','Free electrons'],['photons','Photons absorbed'],['species','Distinct compositions'],['amph','Amphiphile-like molecules'],['tcl','Oil clustering (1 = mixed)'],['largestDrop','Largest oil droplet'],['maxCopies','Copies of commonest 4+ molecule'],['aggs','Lipid aggregates (12+ atoms)'],['bigAgg','Largest aggregate'],['vesicles','Hollow vesicles'],['vSeal','Ring sealed?'],['vRet','Ring: solvent kept inside'],['vInt','Ring: solvent leaked in'],['vGap','Ring: biggest head gap'],['vPieces','Ring: separate pieces'],['btypes','Bond types present'],['dom','Dominant bond-type share'],['catPct','Bonds formed with catalyst %'],['multi','Kinds with 3+ copies'],['day','Time of day']];
  const statEl=$('stats');
  statEl.innerHTML=statDefs.map(d=>`<div class="stat"><b id="st_${d[0]}">–</b><span>${d[1]}</span></div>`).join('');
  function qColor(q){
    if(q>0)return `hsl(8,80%,${Math.max(35,68-q*8)}%)`;
    if(q<0)return `hsl(215,80%,${Math.max(40,72+q*7)}%)`;
    return '#7ccf8a';
  }
  function draw(){
    const al=paused?1:Math.min(1,acc);
    const k=kScale();
    ctx.setTransform(1,0,0,1,0,0);
    ctx.fillStyle='#03050c';ctx.fillRect(0,0,cv.width,cv.height);
    ctx.setTransform(k,0,0,k,cv.width/2-cam.x*k,cv.height/2-cam.y*k);
    ctx.fillStyle='#070b17';ctx.fillRect(0,0,sim.W,sim.H);
    const f=sim.day(),sky=sim.H*0.2;
    const gr=ctx.createLinearGradient(0,0,0,sky);
    gr.addColorStop(0,`rgba(255,200,90,${0.55*f})`);gr.addColorStop(1,'rgba(255,200,90,0)');
    ctx.fillStyle=gr;ctx.fillRect(0,0,sim.W,sky);
    ctx.strokeStyle='rgba(255,255,255,0.18)';ctx.lineWidth=1.5/k*(cv.width/sim.W);ctx.strokeRect(0,0,sim.W,sim.H);
    const hw=cv.width/2/k+8,hh=cv.height/2/k+8;
    const x0=cam.x-hw,x1=cam.x+hw,y0=cam.y-hh,y1=cam.y+hh;
    const ix=a=>a.px+(a.x-a.px)*al,iy=a=>a.py+(a.y-a.py)*al;
    ctx.lineCap='round';
    for(const b of sim.bonds){
      const ax=ix(b.a),ay=iy(b.a),dx=ix(b.d),dy=iy(b.d);
      if((ax<x0&&dx<x0)||(ax>x1&&dx>x1)||(ay<y0&&dy<y0)||(ay>y1&&dy>y1))continue;
      ctx.strokeStyle=cB.checked?`hsl(${(b.tau*47)%360},85%,65%)`:(b.t===2?'rgba(255,205,130,0.85)':'rgba(220,228,255,0.75)');ctx.lineWidth=0.8+b.n*0.9;
      ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(dx,dy);ctx.stroke();
    }
    for(const a of sim.atoms){
      const x=ix(a),y=iy(a);
      if(x<x0||x>x1||y<y0||y>y1)continue;
      if(a.inert){ctx.fillStyle='rgba(120,160,230,0.22)';ctx.beginPath();ctx.arc(x,y,2.2,0,6.2832);ctx.fill();continue}
      ctx.fillStyle=qColor(sim.qeff(a));
      ctx.beginPath();ctx.arc(x,y,3.6,0,6.2832);ctx.fill();
    }
    if(sel>=0&&sel<sim.atoms.length){
      const a=sim.atoms[sel];ctx.strokeStyle='#ffffff';ctx.lineWidth=1.2;
      ctx.beginPath();ctx.arc(ix(a),iy(a),6,0,6.2832);ctx.stroke();
    }
    ctx.fillStyle='#6ff0ff';
    for(const e of sim.elec){ctx.beginPath();ctx.arc(e.x,e.y,1.8,0,6.2832);ctx.fill()}
    ctx.strokeStyle='#ffd36b';ctx.lineWidth=1.4;
    for(const p of sim.photons){ctx.beginPath();ctx.moveTo(p.x-p.vx*2.5,p.y-p.vy*2.5);ctx.lineTo(p.x,p.y);ctx.stroke()}
  }
  function drawChart(){
    const w=ch.width,h=ch.height;
    cctx.setTransform(1,0,0,1,0,0);
    cctx.fillStyle=chartStyle.background;cctx.fillRect(0,0,w,h);
    const hist=sim.history;if(hist.length<2)return;
    const tMax=hist[hist.length-1][0];
    let yMax=10;for(const p of hist)if(p[1]>yMax)yMax=p[1];
    yMax=Math.ceil(yMax*1.1/5)*5;
    const L=46,B=h-26,Tp=12,R=w-12;
    cctx.strokeStyle=chartStyle.grid;cctx.fillStyle=chartStyle.label;cctx.font=chartStyle.font;cctx.lineWidth=1;
    for(let i=0;i<=4;i++){
      const y=B-(B-Tp)*i/4;
      cctx.beginPath();cctx.moveTo(L,y);cctx.lineTo(R,y);cctx.stroke();
      cctx.fillText(String(Math.round(yMax*i/4)),4,y+7);
    }
    cctx.fillText('ticks: '+tMax,L,h-4);
    cctx.fillStyle='rgba(255,211,107,0.06)';
    const dl=sim.p.dayLen;
    for(let t0=0;t0<tMax;t0+=dl){
      const x0=L+(R-L)*t0/tMax,x1=L+(R-L)*Math.min(tMax,t0+dl/2)/tMax;
      cctx.fillRect(x0,Tp,x1-x0,B-Tp);
    }
    cctx.strokeStyle=chartStyle.line;cctx.lineWidth=3;cctx.beginPath();
    hist.forEach((p,i)=>{const x=L+(R-L)*p[0]/tMax,y=B-(B-Tp)*p[1]/yMax;i?cctx.lineTo(x,y):cctx.moveTo(x,y)});
    cctx.stroke();
  }
  function setStats(){
    const s=sim.stats;
    const v={t:sim.t,mols:s.mols,largest:s.largest,big:s.big,avg:s.avg.toFixed(1),bonds:sim.bonds.length,ions:s.ions,free:sim.elec.length,
      photons:sim.cnt.photonsAbsorbed,species:s.species,amph:s.amph,tcl:s.tcl.toFixed(2),largestDrop:s.largestDrop,maxCopies:s.maxCopies,multi:s.multi,btypes:s.btypes,aggs:s.aggs,bigAgg:s.bigAgg,vesicles:s.vesicles,dom:(100*s.dom).toFixed(0)+'%',catPct:s.catPct.toFixed(0),
      day:sim.day()>0?'day '+Math.round(sim.day()*100)+'%':'night'};
    const vv=s.ves;
    v.vSeal=vv?(vv.sealed?'YES':'NO'):'-';v.vRet=vv?(100*vv.ret).toFixed(0)+'%':'-';v.vInt=vv?(100*vv.intr).toFixed(0)+'%':'-';
    v.vGap=vv?Math.max(vv.gi,vv.go).toFixed(0)+' deg':'-';v.vPieces=vv?vv.pieces:'-';
    for(const k in v)$('st_'+k).textContent=v[k];
    $('zlabel').textContent='zoom '+cam.z.toFixed(1)+'x - world '+sim.W+' x '+sim.H+' - '+sim.atoms.length+' atoms';
  }
  let frame=0;
  function loop(){
    if(!paused){
      acc+=Math.pow(10,+sS.value);
      let g=0;while(acc>=1&&g++<120){sim.step();acc-=1}
      if(acc>=1)acc=0;
    }
    draw();
    $('info').textContent=infoText();
    if(frame++%6===0){setStats();drawChart()}
    requestAnimationFrame(loop);
  }
  loop();
})();
