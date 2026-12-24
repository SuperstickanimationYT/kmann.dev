// ==SIM-START==
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}

class Sim{
  constructor(){
    this.W=560;this.H=360;
    this.p={T:0.18,photonRate:0.02,dayLen:4000,maxShare:3,relay:true,hydro:0.03,coul:2,screen:12,stiff:0,immisc:1,barrier:1.0,catGain:4,catDensity:0.15,heavy:false};
    this.R_BOND=9;this.REST=8;this.R_REP=6.5;this.GAMMA=0.02;
    this.PHOTON_SPEED=8;this.P_ABS=0.6;this.R_ABS=8;
    this.E_SPEED=2.6;this.R_CAP=7;
    this.RC_DPD=12;this.dpd=false;this.R_CAT=15;this.R_NB=16;this.R_COUL=30;this.cs=30;this.cols=Math.ceil(this.W/this.cs);this.rows=Math.ceil(this.H/this.cs);
    this.head=new Int32Array(this.cols*this.rows);
    this.reset(400,1,20,{});
  }
  gauss(){let u=0,v=0;while(u===0)u=this.rand();while(v===0)v=this.rand();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v)}
  resize(W,H){
    this.W=W;this.H=H;this.cols=Math.ceil(W/this.cs);this.rows=Math.ceil(H/this.cs);
    this.head=new Int32Array(this.cols*this.rows);
  }
  reset(n,seed,maxP,opts){
    opts=opts||{};
    const sc=opts.size||(opts.small?0.5:1);this.resize(560*sc,360*sc);
    this.rand=mulberry32((seed|0)||1);
    this.relax=0;this.vesInfo=null;this.vesTrack=null;this.t=0;this.atoms=[];this.bonds=[];this.photons=[];this.elec=[];
    this.recent=new Map();this.seen=new Set();this.history=[];
    this.cnt={photonsAbsorbed:0,bondsFormed:0,bondsBroken:0,recaptures:0,formCat:0};
    const cr=mulberry32(((seed|0)||1)^0x9e3779b9);
    this.catU=new Float32Array(81*81);for(let i=0;i<this.catU.length;i++)this.catU[i]=cr();
    // charge distribution, balanced to total 0
    const w=[[-3,1],[-2,2],[-1,4],[0,3],[1,4],[2,2],[3,1]];
    const tot=w.reduce((s,x)=>s+x[1],0);
    const qs=[];let sum=0;
    for(let i=0;i<n;i++){let r=this.rand()*tot,q=0;for(const [v,wt] of w){if(r<wt){q=v;break}r-=wt}qs.push(q);sum+=q}
    let guard=0;
    while(sum!==0&&guard++<100000){const i=(this.rand()*n)|0;if(sum>0&&qs[i]>-3){qs[i]--;sum--}else if(sum<0&&qs[i]<3){qs[i]++;sum++}}
    for(let i=0;i<n;i++){
      const q=qs[i];let P=1+((this.rand()*maxP)|0);if(P<q)P=q;
      const E=P-q;const m=0.5+P/8;
      this.atoms.push({id:i,x:6+this.rand()*(this.W-12),y:14+this.rand()*(this.H-20),vx:0,vy:0,P,E,m,recv:0,give:0,pass:0,bonds:[]});
    }
    const newAtom=(x,y,P,E,inert)=>{const a={id:this.atoms.length,x,y,px:x,py:y,vx:0,vy:0,P,E,m:inert?1:0.5+P/8,recv:0,give:0,pass:0,bonds:[]};if(inert)a.inert=true;this.atoms.push(a);return a};
    // inert solvent ("water"): cannot bond or be ionised, only takes part in non-bonded forces
    const ns=opts.solvent|0;this.dpd=ns>0;
    // seeded lipids: charged head (-2) + tail of +2 atoms joined by relay bonds sharing 2 electrons (stable)
    const nl=opts.lipids|0,tl=Math.max(2,(opts.tail|0)||4);
    const savedMS=this.p.maxShare;this.p.maxShare=2;
    const addLipid=(hx,hy,ang,len)=>{
      const head=newAtom(hx,hy,2,4,false);
      let prev=head;
      for(let j=1;j<=len;j++){
        const t=newAtom(hx+Math.cos(ang)*j*this.REST,hy+Math.sin(ang)*j*this.REST,3,1,false);
        this.makeBond(t,prev,j===1?1:2,this.tauOf(t,prev),0);
        prev=t;
      }
    };
    // optional pre-formed bilayer vesicle in the middle of the world (inner leaflet heads face inward, outer leaflet heads face outward)
    const v0=this.atoms.length;
    if(opts.vesicle){
      const Rhi=opts.vesicleR||70,Rho=Rhi+2*tl*this.REST+7,a0=opts.a0||6.8;
      const centers=opts.vesCenters||[[this.W/2,this.H/2]];this._vr=[];
      centers.forEach((c,ci)=>{const cx=c[0],cy=c[1];
        if(ci===0)this.vesInfo={cx,cy,Rhi,Rho};
        const r0=this.atoms.length;
        const ni=Math.round(2*Math.PI*(Rhi+tl*this.REST/2)/a0),no=Math.round(2*Math.PI*(Rho-tl*this.REST/2)/a0);
        for(let k=0;k<ni;k++){const a=2*Math.PI*(k+0.5*this.rand())/ni;addLipid(cx+Rhi*Math.cos(a),cy+Rhi*Math.sin(a),a,tl)}
        for(let k=0;k<no;k++){const a=2*Math.PI*(k+0.5*this.rand())/no;addLipid(cx+Rho*Math.cos(a),cy+Rho*Math.sin(a),a+Math.PI,tl)}
        this._vr.push([cx,cy,r0,this.atoms.length]);});
    }
    const v1=this.atoms.length;
    for(let i=0;i<nl;i++){
      let hx,hy,ang,ex,ey,tries=0;
      do{hx=10+this.rand()*(this.W-20);hy=14+this.rand()*(this.H-24);ang=this.rand()*Math.PI*2;
         ex=hx+Math.cos(ang)*tl*this.REST;ey=hy+Math.sin(ang)*tl*this.REST;tries++}
      while((ex<6||ex>this.W-6||ey<6||ey>this.H-6)&&tries<50);
      addLipid(hx,hy,ang,tl);
    }
    this.p.maxShare=savedMS;
    // solvent goes in last, avoiding overlap with everything already placed
    {
      const placed=this.atoms.map(a=>[a.x,a.y]);
      for(let i=0;i<ns;i++){
        let x=0,y=0,tries=0,ok=false;
        while(!ok&&tries++<40){
          x=4+this.rand()*(this.W-8);y=4+this.rand()*(this.H-8);ok=true;
          for(let q=0;q<placed.length;q++){const dx=placed[q][0]-x,dy=placed[q][1]-y;if(dx*dx+dy*dy<25){ok=false;break}}
        }
        newAtom(x,y,1,1,true);placed.push([x,y]);
      }
    }
    this.relax=opts.vesicle?(opts.relax||400):0;
    if(opts.vesicle&&this.vesInfo){
      const {cx,cy,Rhi,Rho}=this.vesInfo,mid=(Rhi+Rho)/2;
      const lip=this.atoms.slice(v0,v1);
      const heads=lip.filter(a=>a.P-a.E===-2);
      this.vesTrack={lip,
        inner:heads.filter(h=>Math.hypot(h.x-cx,h.y-cy)<mid),outer:heads.filter(h=>Math.hypot(h.x-cx,h.y-cy)>=mid),
        Sin:this.atoms.filter(a=>a.inert&&Math.hypot(a.x-cx,a.y-cy)<Rhi-4),Sout:this.atoms.filter(a=>a.inert&&Math.hypot(a.x-cx,a.y-cy)>Rho+8)};
      this.vesCells=this._vr.map(([cx2,cy2,r0,r1])=>{const lp=this.atoms.slice(r0,r1),hd=lp.filter(a=>a.P-a.E===-2);return {cx:cx2,cy:cy2,lip:lp,inner:hd.filter(h=>Math.hypot(h.x-cx2,h.y-cy2)<mid),outer:hd.filter(h=>Math.hypot(h.x-cx2,h.y-cy2)>=mid)}});
      // optional scaffold: springs between neighbouring heads in each leaflet (nearest and next-nearest) = lateral cohesion + bending stiffness
      this.scaf=[];this.scafK=opts.scaffold||0;
      if(this.scafK>0){
        for(const L of [this.vesTrack.inner,this.vesTrack.outer]){
          const hs=L.slice().sort((p,q)=>Math.atan2(p.y-cy,p.x-cx)-Math.atan2(q.y-cy,q.x-cx));
          for(let i=0;i<hs.length;i++)for(const j of [1,2]){const A=hs[i],B=hs[(i+j)%hs.length];this.scaf.push({a:A,b:B,r:Math.hypot(A.x-B.x,A.y-B.y)})}
        }
      }
    }
    for(const a of this.atoms){a.px=a.x;a.py=a.y}
    this.next=new Int32Array(this.atoms.length);
    this.computeStats();
  }
  qeff(a){return a.P-a.E-a.recv}
  cap(a){return Math.max(0,a.E-a.P)-a.give}
  // 0 = no bond, 1 = D donates its own excess electrons, 2 = D relays electrons it has itself received
  bondType(A,D){
    if(A.inert||D.inert)return 0;
    if(this.qeff(A)<=0)return 0;
    if(this.qeff(D)<0&&this.cap(D)>0)return 1;
    if(this.p.relay&&this.qeff(D)<=0&&D.recv-D.pass>0)return 2;
    return 0;
  }
  day(){const f=Math.sin(2*Math.PI*this.t/this.p.dayLen);return f>0?f:0}
  buildGrid(){
    this.head.fill(-1);
    const cs=this.cs,cols=this.cols,rows=this.rows;
    for(let i=0;i<this.atoms.length;i++){
      const a=this.atoms[i];
      const cx=Math.min(cols-1,Math.max(0,(a.x/cs)|0)),cy=Math.min(rows-1,Math.max(0,(a.y/cs)|0));
      const c=cy*cols+cx;this.next[i]=this.head[c];this.head[c]=i;
    }
  }
  // call fn(atom) for atoms in cells overlapping radius r around x,y
  nearby(x,y,r,fn){
    const cs=this.cs,cols=this.cols,rows=this.rows;
    const x0=Math.max(0,((x-r)/cs)|0),x1=Math.min(cols-1,((x+r)/cs)|0);
    const y0=Math.max(0,((y-r)/cs)|0),y1=Math.min(rows-1,((y+r)/cs)|0);
    for(let cy=y0;cy<=y1;cy++)for(let cx=x0;cx<=x1;cx++){
      for(let j=this.head[cy*cols+cx];j!==-1;j=this.next[j])fn(this.atoms[j]);
    }
  }
  tIdx(q){return (q<-4?-4:q>4?4:q)+4}
  tauOf(A,D){return this.tIdx(A.P-A.E)*9+this.tIdx(D.P-D.E)}
  catalytic(tau,sigma){return this.catU[tau*81+sigma]<this.p.catDensity}
  // number of nearby bonds whose type catalyses formation of a bond of type tau
  catCount(A,D,tau){
    const mx=(A.x+D.x)/2,my=(A.y+D.y)/2;let n=0;
    this.nearby(mx,my,this.R_CAT,X=>{
      if(Math.hypot(X.x-mx,X.y-my)>this.R_CAT)return;
      for(const k of X.bonds){if(k.a===X&&this.catalytic(tau,k.tau))n++}
    });
    return n;
  }
  pairKey(a,b){return a.id<b.id?a.id*100000+b.id:b.id*100000+a.id}
  hasBond(a,b){for(const k of a.bonds){if(k.a===b||k.d===b)return true}return false}
  makeBond(A,D,type,tau,nc){
    const capD=type===1?this.cap(D):D.recv-D.pass;
    const n=Math.min(this.qeff(A),capD,this.p.maxShare);
    const b={a:A,d:D,n,t:type,tau};
    if(nc>0)this.cnt.formCat++;
    A.recv+=n;if(type===1)D.give+=n;else D.pass+=n;
    A.bonds.push(b);D.bonds.push(b);this.bonds.push(b);this.cnt.bondsFormed++;
  }
  breakBond(b,kick){
    if(b.dead)return;b.dead=true;
    const A=b.a,D=b.d;
    A.recv-=b.n;if(b.t===1)D.give-=b.n;else D.pass-=b.n;
    A.bonds.splice(A.bonds.indexOf(b),1);D.bonds.splice(D.bonds.indexOf(b),1);
    this.cnt.bondsBroken++;
    this.recent.set(this.pairKey(A,D),this.t+30);
    if(kick){
      let dx=A.x-D.x,dy=A.y-D.y;const d=Math.hypot(dx,dy)||1;dx/=d;dy/=d;
      A.vx+=dx*0.8/A.m;A.vy+=dy*0.8/A.m;D.vx-=dx*0.8/D.m;D.vy-=dy*0.8/D.m;
    }
    this.settle(A);this.settle(D);
  }
  // restore invariants after an atom's electrons or received share changed; may cascade down relay chains
  settle(X){
    while(X.give>Math.max(0,X.E-X.P)){
      const db=X.bonds.filter(k=>k.d===X&&k.t===1);if(!db.length)break;
      this.breakBond(db[(this.rand()*db.length)|0],true);
    }
    while(X.pass>0&&(this.qeff(X)>0||X.pass>X.recv)){
      const db=X.bonds.filter(k=>k.d===X&&k.t===2);if(!db.length)break;
      this.breakBond(db[(this.rand()*db.length)|0],true);
    }
  }
  ionize(a){
    a.E--;
    this.settle(a);
    const ang=this.rand()*Math.PI*2;
    this.elec.push({x:a.x,y:a.y,vx:Math.cos(ang)*this.E_SPEED,vy:Math.sin(ang)*this.E_SPEED,ig:a.id,igUntil:this.t+40});
  }
  step(){
    const HC=[0.5,-0.25,0.6,-0.25,1,0,0.6,0,0.3];
    const im=this.p.immisc;
    const DP=[1,3*im,0.6,3*im,1,2.2*Math.sqrt(im),0.6,2.2*Math.sqrt(im),1];
    const atoms=this.atoms,T=this.p.T,W=this.W,H=this.H,hy=this.p.hydro,kc=this.p.coul,lam=this.p.screen;
    this.t++;
    this.buildGrid();
    // pair loop: repulsion + bond candidates
    const cand=[];
    const cs=this.cs,cols=this.cols,rows=this.rows;
    for(let i=0;i<atoms.length;i++){
      const a=atoms[i];
      const cx=Math.min(cols-1,Math.max(0,(a.x/cs)|0)),cy=Math.min(rows-1,Math.max(0,(a.y/cs)|0));
      for(let yy=Math.max(0,cy-1);yy<=Math.min(rows-1,cy+1);yy++)for(let xx=Math.max(0,cx-1);xx<=Math.min(cols-1,cx+1);xx++){
        for(let j=this.head[yy*cols+xx];j!==-1;j=this.next[j]){
          if(j<=i)continue;
          const b=atoms[j];
          const dx=b.x-a.x,dy=b.y-a.y,d2=dx*dx+dy*dy;
          if(d2>=this.R_COUL*this.R_COUL)continue;
          const d=Math.sqrt(d2)||0.01;
          const nx=dx/d,ny=dy/d;
          if(d<this.R_REP){
            const f=0.25*(this.R_REP-d)/this.R_REP;
            a.vx-=f*nx/a.m;a.vy-=f*ny/a.m;b.vx+=f*nx/b.m;b.vy+=f*ny/b.m;
          }else if(hy>0&&d<this.R_NB){
            // hydrophobic-style attraction: neutral-neutral strong, charged-charged weak, mixed none
            const ka=a.inert?0:(this.qeff(a)===0?1:2),kb=b.inert?0:(this.qeff(b)===0?1:2);
            if(this.dpd){
              // DPD-style soft repulsion; unlike pairs (oil/solvent, oil/head) repel more, so solvent fills space and oil is expelled
              if(d<this.RC_DPD&&(a.inert||b.inert||!this.hasBond(a,b))){
                const f=hy*DP[ka*3+kb]*(1-d/this.RC_DPD);
                a.vx-=f*nx/a.m;a.vy-=f*ny/a.m;b.vx+=f*nx/b.m;b.vy+=f*ny/b.m;
              }
            }else{
            const c=HC[ka*3+kb];
            if(c!==0){
              const f=hy*c*(1-(d-this.R_REP)/(this.R_NB-this.R_REP));
              a.vx+=f*nx/a.m;a.vy+=f*ny/a.m;b.vx-=f*nx/b.m;b.vy-=f*ny/b.m;
            }
            }
          }
          if(kc>0){
            // screened Coulomb on effective charge: like repels, opposite attracts (bonded pairs excluded)
            const qa=this.qeff(a),qb=this.qeff(b);
            if(qa!==0&&qb!==0&&!this.hasBond(a,b)){
              const de=d<5?5:d;
              let f=kc*qa*qb*Math.exp(-d/lam)/(de*de);
              if(f>0.4)f=0.4;else if(f<-0.4)f=-0.4;
              a.vx-=f*nx/a.m;a.vy-=f*ny/a.m;b.vx+=f*nx/b.m;b.vy+=f*ny/b.m;
            }
          }
          if(d>=this.R_BOND)continue;
          if(this.hasBond(a,b))continue;
          const rc=this.recent.get(this.pairKey(a,b));
          if(rc!==undefined&&rc>this.t)continue;
          if(this.bondType(a,b))cand.push({a:a,d:b,dist:d});
          else if(this.bondType(b,a))cand.push({a:b,d:a,dist:d});
        }
      }
    }
    cand.sort((u,v)=>u.dist-v.dist);
    for(const c of cand){
      if(this.hasBond(c.a,c.d))continue;
      const ty=this.bondType(c.a,c.d);
      if(!ty)continue;
      const tau=this.tauOf(c.a,c.d);
      let pf=1,nc=0;
      if(this.p.barrier>0){
        nc=this.catCount(c.a,c.d,tau);
        pf=Math.exp(-(this.p.barrier/(1+this.p.catGain*Math.min(nc,3)))/T);
      }
      if(this.rand()<pf)this.makeBond(c.a,c.d,ty,tau,nc);
    }
    // springs, thermal breaking
    const live=[];
    for(const b of this.bonds){
      if(b.dead)continue;
      const A=b.a,D=b.d;
      const dx=D.x-A.x,dy=D.y-A.y,d=Math.hypot(dx,dy)||0.01;
      if(d>this.REST*4){this.breakBond(b,false);continue}
      if(this.rand()<Math.exp(-b.n/T)){this.breakBond(b,true);continue}
      const f=0.12*(d-this.REST),nx=dx/d,ny=dy/d;
      A.vx+=f*nx/A.m;A.vy+=f*ny/A.m;D.vx-=f*nx/D.m;D.vy-=f*ny/D.m;
      live.push(b);
    }
    this.bonds=live.filter(b=>!b.dead);
    // chain stiffness: straighten two-bond atoms by springing their neighbours apart to 2x rest length
    const ks=this.p.stiff;
    if(ks>0){
      const L2=2*this.REST;
      for(const a of atoms){
        if(a.bonds.length!==2)continue;
        const b0=a.bonds[0],b1=a.bonds[1];
        const X=b0.a===a?b0.d:b0.a,Y=b1.a===a?b1.d:b1.a;
        const dx=Y.x-X.x,dy=Y.y-X.y,d=Math.hypot(dx,dy)||0.01;
        const f=ks*(d-L2),nx=dx/d,ny=dy/d;
        X.vx+=f*nx/X.m;X.vy+=f*ny/X.m;Y.vx-=f*nx/Y.m;Y.vy-=f*ny/Y.m;
      }
    }
    if(this.scafK>0&&this.scaf){if(this.scafBreak>0)this.scaf=this.scaf.filter(()=>this.rand()>=this.scafBreak);for(const q of this.scaf){const dx=q.b.x-q.a.x,dy=q.b.y-q.a.y,d=Math.hypot(dx,dy)||0.01,f=this.scafK*(d-q.r),nx=dx/d,ny=dy/d;
      q.a.vx+=f*nx/q.a.m;q.a.vy+=f*ny/q.a.m;q.b.vx-=f*nx/q.b.m;q.b.vy-=f*ny/q.b.m}}
    // integrate with Langevin thermal bath
    const g=this.GAMMA;
    for(const a of atoms){
      const s=Math.sqrt(2*g*T*(this.t<this.relax?0.2:1)/a.m);
      a.vx=a.vx*(1-g)+s*this.gauss();a.vy=a.vy*(1-g)+s*this.gauss();
      a.px=a.x;a.py=a.y;
      a.x+=a.vx;a.y+=a.vy;
      if(a.x<3){a.x=3;a.vx=Math.abs(a.vx)}else if(a.x>W-3){a.x=W-3;a.vx=-Math.abs(a.vx)}
      if(a.y<3){a.y=3;a.vy=Math.abs(a.vy)}else if(a.y>H-3){a.y=H-3;a.vy=-Math.abs(a.vy)}
    }
    // photons
    const rate=this.p.photonRate*this.day()*(this.W/560);
    if(this.rand()<rate){
      const ang=(this.rand()-0.5)*0.4;
      this.photons.push({x:this.rand()*W,y:0,vx:Math.sin(ang)*this.PHOTON_SPEED,vy:Math.cos(ang)*this.PHOTON_SPEED});
    }
    this.buildGrid();
    const keepP=[];
    for(const ph of this.photons){
      ph.x+=ph.vx;ph.y+=ph.vy;
      if(ph.y>H||ph.x<0||ph.x>W)continue;
      let best=null,bd=1e9;
      this.nearby(ph.x,ph.y,this.R_ABS,a=>{
        if(a.E<1||a.inert||(this.p.heavy&&a.P>=5))return;
        const d=Math.hypot(a.x-ph.x,a.y-ph.y);
        if(d<this.R_ABS&&d<bd){bd=d;best=a}
      });
      if(best&&this.rand()<this.P_ABS){this.ionize(best);this.cnt.photonsAbsorbed++;continue}
      keepP.push(ph);
    }
    this.photons=keepP;
    // free electrons
    const keepE=[];
    for(const e of this.elec){
      const ang=Math.atan2(e.vy,e.vx)+this.gauss()*0.5;
      e.vx=Math.cos(ang)*this.E_SPEED;e.vy=Math.sin(ang)*this.E_SPEED;
      e.x+=e.vx;e.y+=e.vy;
      if(e.x<1){e.x=1;e.vx=Math.abs(e.vx)}else if(e.x>W-1){e.x=W-1;e.vx=-Math.abs(e.vx)}
      if(e.y<1){e.y=1;e.vy=Math.abs(e.vy)}else if(e.y>H-1){e.y=H-1;e.vy=-Math.abs(e.vy)}
      let best=null,bd=1e9;
      this.nearby(e.x,e.y,this.R_CAP*(this.p.heavy?2:1),a=>{
        if(a.id===e.ig&&this.t<e.igUntil)return;
        if(a.inert)return;
        if(this.qeff(a)<=0&&!(this.p.heavy&&a.P>=5&&a.E<a.P+1))return;
        const hv=this.p.heavy&&a.P>=5,d=Math.hypot(a.x-e.x,a.y-e.y)*(hv?0.4:1);
        if(d<this.R_CAP&&d<bd){bd=d;best=a}
      });
      if(best){best.E++;this.cnt.recaptures++;continue}
      keepE.push(e);
    }
    this.elec=keepE;
    this.bonds=this.bonds.filter(b=>!b.dead);
    if(this.recent.size>2000){for(const [k,v] of this.recent)if(v<=this.t)this.recent.delete(k)}
    if(this.t%25===0)this.computeStats();
  }
  computeStats(){
    const atoms=this.atoms,n=atoms.length;
    const par=new Int32Array(n);for(let i=0;i<n;i++)par[i]=i;
    const find=x=>{while(par[x]!==x){par[x]=par[par[x]];x=par[x]}return x};
    for(const b of this.bonds){const ra=find(b.a.id),rd=find(b.d.id);if(ra!==rd)par[ra]=rd}
    const groups=new Map();
    for(let i=0;i<n;i++){const r=find(i);let g=groups.get(r);if(!g){g=[];groups.set(r,g)}g.push(atoms[i])}
    let mols=0,largest=1,inMol=0,big=0;
    for(const g of groups.values()){
      if(g.length<2)continue;
      mols++;inMol+=g.length;if(g.length>largest)largest=g.length;if(g.length>=4)big++;
      const key=g.map(a=>a.P-a.E).sort((a,b)=>a-b).join(',');
      this.seen.add(key);
    }
    let ions=0;for(const a of atoms)if(this.qeff(a)!==0)ions++;
    // amphiphile-like molecules: 3+ atoms with at least one charged and two neutral atoms
    let amph=0;
    for(const g of groups.values()){
      if(g.length<3)continue;let c=0,nn=0;
      for(const a of g){if(this.qeff(a)===0)nn++;else c++}
      if(c>=1&&nn>=2)amph++;
    }
    // lipid aggregates and hollow vesicles: proximity clusters of atoms in molecules of 3+ atoms
    const mem=[];for(const g of groups.values())if(g.length>=3)for(const a of g)mem.push(a);
    let aggs=0,vesicles=0,bigAgg=0;
    {
      const mp=new Int32Array(mem.length);for(let i=0;i<mem.length;i++)mp[i]=i;
      const f3=x=>{while(mp[x]!==x){mp[x]=mp[mp[x]];x=mp[x]}return x};
      const mIdx=new Int32Array(n).fill(-1);for(let i=0;i<mem.length;i++)mIdx[mem[i].id]=i;
      this.buildGrid();
      for(let i=0;i<mem.length;i++){
        const a=mem[i];
        this.nearby(a.x,a.y,13,b=>{
          const j=mIdx[b.id];if(j<=i)return;
          const dd=(a.x-b.x)**2+(a.y-b.y)**2;
          if(dd<169){const ra=f3(i),rb=f3(j);if(ra!==rb)mp[ra]=rb}
        });
      }
      const cl=new Map();for(let i=0;i<mem.length;i++){const r=f3(i);let c=cl.get(r);if(!c){c=[];cl.set(r,c)}c.push(mem[i])}
      for(const c of cl.values()){
        if(c.length<12)continue;aggs++;if(c.length>bigAgg)bigAgg=c.length;
        let cx=0,cy=0;for(const a of c){cx+=a.x;cy+=a.y}cx/=c.length;cy/=c.length;
        let mr=0;for(const a of c)mr+=Math.hypot(a.x-cx,a.y-cy);mr/=c.length;
        let inner=0;const sec=new Set();
        for(const a of c){const r=Math.hypot(a.x-cx,a.y-cy);if(r<0.45*mr)inner++;sec.add(((Math.atan2(a.y-cy,a.x-cx)+Math.PI)/(Math.PI/6))|0)}
        if(mr>=12&&inner/c.length<0.08&&sec.size>=10)vesicles++;
      }
    }
    // vesicle integrity (only when a seeded ring is being tracked)
    let ves=null;
    if(this.vesTrack){
      const V=this.vesTrack;let cx=0,cy=0;for(const a of V.lip){cx+=a.x;cy+=a.y}cx/=V.lip.length;cy/=V.lip.length;
      const rd=a=>Math.hypot(a.x-cx,a.y-cy);
      const gap=hs=>{if(hs.length<3)return 360;const an=hs.map(h=>Math.atan2(h.y-cy,h.x-cx)).sort((a,b)=>a-b);let g=0;for(let i=0;i<an.length;i++){const d=(i+1<an.length?an[i+1]:an[0]+2*Math.PI)-an[i];if(d>g)g=d}return g*180/Math.PI};
      const Rin=V.inner.reduce((t,h)=>t+rd(h),0)/Math.max(1,V.inner.length);
      const ret=V.Sin.filter(a=>rd(a)<Rin-3).length/Math.max(1,V.Sin.length);
      const intr=V.Sout.filter(a=>rd(a)<Rin-3).length/Math.max(1,V.Sin.length);
      // shell pieces: proximity clusters of the vesicle lipids
      const idx=new Map();V.lip.forEach((a,i)=>idx.set(a.id,i));
      const par=V.lip.map((_,i)=>i);const fv=x=>{while(par[x]!==x){par[x]=par[par[x]];x=par[x]}return x};
      this.buildGrid();
      V.lip.forEach((a,i)=>this.nearby(a.x,a.y,16,b=>{const j=idx.get(b.id);if(j===undefined||j<=i)return;if((a.x-b.x)**2+(a.y-b.y)**2<256){const ra=fv(i),rb=fv(j);if(ra!==rb)par[ra]=rb}}));
      const pieces=new Set(V.lip.map((_,i)=>fv(i))).size;
      const gi=gap(V.inner),go=gap(V.outer);
      ves={ret,intr,pieces,gi,go,sealed:pieces===1&&go<40&&gi<45&&ret>0.5&&intr<0.3};
    }
    // copy numbers: proxy species key = sorted (own charge : degree) tokens + bond count
    const keyCount=new Map();
    for(const g of groups.values()){
      if(g.length<4)continue;
      let nb=0;const toks=[];
      for(const a of g){nb+=a.bonds.length;toks.push((a.P-a.E)+':'+a.bonds.length)}
      toks.sort();const key=toks.join(',')+'|'+(nb/2);
      keyCount.set(key,(keyCount.get(key)||0)+1);
    }
    let maxCopies=0,multi=0;
    for(const v of keyCount.values()){if(v>maxCopies)maxCopies=v;if(v>=3)multi++}
    // oil-phase clustering: neutral atoms' neutral-neighbour fraction relative to overall neutral fraction; droplet = connected neutral atoms within 11px
    const tails=atoms.filter(a=>!a.inert&&this.qeff(a)===0);
    let tcl=1,largestDrop=0,drops=0;
    if(tails.length>5){
      const tf=tails.length/n;let nbT=0,nbAll=0;
      const tp=new Int32Array(tails.length);for(let i=0;i<tails.length;i++)tp[i]=i;
      const f2=x=>{while(tp[x]!==x){tp[x]=tp[tp[x]];x=tp[x]}return x};
      const tIdx=new Int32Array(n).fill(-1);for(let i=0;i<tails.length;i++)tIdx[tails[i].id]=i;
      this.buildGrid();
      for(let i=0;i<tails.length;i++){
        const a=tails[i];
        this.nearby(a.x,a.y,14,b=>{
          if(b===a)return;
          const dd=(a.x-b.x)**2+(a.y-b.y)**2;
          if(dd<196){nbAll++;if(tIdx[b.id]>=0)nbT++}
          if(dd<121){const j=tIdx[b.id];if(j>i){const ra=f2(i),rb=f2(j);if(ra!==rb)tp[ra]=rb}}
        });
      }
      const sz=new Map();for(let i=0;i<tails.length;i++){const r=f2(i);sz.set(r,(sz.get(r)||0)+1)}
      for(const v of sz.values()){if(v>largestDrop)largestDrop=v;if(v>=8)drops++}
      tcl=nbAll?(nbT/nbAll)/tf:1;
    }
    const tc=new Map();for(const b of this.bonds)tc.set(b.tau,(tc.get(b.tau)||0)+1);
    let dom=0;for(const v of tc.values())if(v>dom)dom=v;
    this.stats={ves,aggs,vesicles,bigAgg,btypes:tc.size,dom:this.bonds.length?dom/this.bonds.length:0,catPct:100*this.cnt.formCat/Math.max(1,this.cnt.bondsFormed),maxCopies,multi,amph,tcl,largestDrop,drops,mols,largest,inMol,big,ions,species:this.seen.size,free:this.elec.length,
      bonds:this.bonds.length,avg:mols?inMol/mols:0};
    this.history.push([this.t,this.seen.size]);
    if(this.history.length>3000){this.history=this.history.filter((_,i)=>i%2===0)}
  }
}
// ==SIM-END==
