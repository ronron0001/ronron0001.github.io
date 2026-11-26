/* Conceptual Kondo lattice: an electron's journey through a square spin lattice.
 * This is an illustration, not a solution of the Kondo-lattice Hamiltonian.
 */
(async function () {
  'use strict';
  let canvas = document.getElementById('kondo-lattice');
  if (!canvas) return;
  const viewport = canvas.closest('.lattice-viewport');
  const button = document.querySelector('.lattice-toggle');
  const en = document.documentElement.lang === 'en';
  let renderer, renderScene, resizeScene;
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  let paused=false, visible=true, frame=0, last=0, time=10;

  function journeyPosition(t) {
    return [2.5*Math.sin(t*.28)+1.6*Math.sin(t*.51+.9),.95+.06*Math.sin(t*.82),-t*.95+1.3*Math.sin(t*.23)];
  }

  const trafficCount=7;
  const swarmAt=createElectronSwarm();

  // A small, shared steering simulation drives both renderers. The camera rides
  // with the focal electron, including its own evasive turns, so it stays centered.
  function createElectronSwarm() {
    const dt=1/60,historyLength=400,agents=[];
    const headings=[0,.85,-.95,1.5,-1.55,2.5,-2.55];
    let elapsed=0,cachedTime=-1,cached;
    const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
    function target(agent,t) {
      if(agent.id<0) return {p:journeyPosition(t),v:[.7*Math.cos(t*.28)+.816*Math.cos(t*.51+.9),.0492*Math.cos(t*.82),-.95+.299*Math.cos(t*.23)]};
      const a=t-agent.crossing,phase=agent.id*1.7+agent.generation*.9;
      const wave=agent.amplitude*Math.sin(a*.8+phase)+.3*Math.sin(a*1.45+phase*1.7);
      const waveV=agent.amplitude*.8*Math.cos(a*.8+phase)+.435*Math.cos(a*1.45+phase*1.7);
      const [dx,dz]=agent.direction,[cx,cy,cz]=agent.center;
      return {
        p:[cx+dx*agent.speed*a+dz*wave,cy+.1*Math.sin(a*.65+phase),cz+dz*agent.speed*a-dx*wave],
        v:[dx*agent.speed+dz*waveV,.065*Math.cos(a*.65+phase),dz*agent.speed-dx*waveV]
      };
    }
    function remember(agent,reset=false) {
      if(reset) {agent.cursor=0;agent.count=1;}
      else {agent.cursor=(agent.cursor+1)%historyLength;agent.count=Math.min(historyLength,agent.count+1);}
      agent.history.set(agent.p,agent.cursor*3);
    }
    function respawn(agent,birth,generation,t) {
      agent.birth=birth;agent.generation=generation;
      agent.life=16+1.4*Math.sin(agent.id*1.9+generation*.6);
      agent.crossing=birth+7.5;
      const angle=headings[agent.id]+.18*Math.sin(agent.id+generation*1.4);
      agent.direction=[Math.sin(angle),Math.cos(angle)];
      agent.speed=2.15+.25*Math.sin(agent.id*2.1+generation);
      agent.amplitude=.9+.3*Math.pow(Math.sin(agent.id*2.3),2);
      agent.center=journeyPosition(agent.crossing);
      agent.center[0]+=(agent.id===0?.3:2.6*Math.sin(agent.id*2.2+generation*.8));
      agent.center[2]-=agent.id===0?.5:1+(agent.id%4)*2.6;
      const initial=target(agent,t);agent.p=initial.p;agent.v=initial.v;remember(agent,true);
    }
    function opacity(agent,t) {
      if(agent.id<0) return 1;
      return smooth((t-agent.birth)/1.4)*smooth((agent.birth+agent.life-t)/1.4);
    }
    function initialize() {
      agents.length=0;elapsed=0;cachedTime=-1;
      for(let id=-1;id<trafficCount;id++) {
        const agent={id,history:new Float64Array(historyLength*3),cursor:0,count:0};
        if(id<0) {const initial=target(agent,0);agent.p=initial.p;agent.v=initial.v;remember(agent,true);}
        else respawn(agent,-id*2.2,0,0);
        agents.push(agent);
      }
    }
    function advance() {
      elapsed+=dt;
      const forces=[];
      for(const agent of agents) {
        if(agent.id>=0&&elapsed>=agent.birth+agent.life) respawn(agent,agent.birth+agent.life,agent.generation+1,elapsed);
        const aim=target(agent,elapsed);
        forces.push(aim.v.map((v,k)=>2.6*(v-agent.v[k])+.55*(aim.p[k]-agent.p[k])));
      }
      for(let i=0;i<agents.length;i++) for(let j=i+1;j<agents.length;j++) {
        const a=agents[i],b=agents[j];
        if(Math.min(opacity(a,elapsed),opacity(b,elapsed))<.15) continue;
        let x=a.p[0]-b.p[0],z=a.p[2]-b.p[2],distance=Math.hypot(x,z);
        if(distance>6) continue;
        if(distance<.0001) {x=.001;z=.001;distance=Math.hypot(x,z);}
        let fx=0,fz=0;
        if(distance<2.2) {
          const push=11*Math.pow(1-distance/2.2,2);
          fx+=x/distance*push;fz+=z/distance*push;
        }
        const vx=a.v[0]-b.v[0],vz=a.v[2]-b.v[2],speed2=vx*vx+vz*vz;
        if(speed2>.01) {
          const ahead=-(x*vx+z*vz)/speed2;
          const miss=Math.hypot(x+vx*ahead,z+vz*ahead);
          if(ahead>0&&ahead<1.5&&miss<1.5) {
            // Anticipate a crossing and steer both particles sideways before
            // they meet. A consistent handedness avoids left/right flicker.
            const turn=5*(1-miss/1.5)*(1-ahead/1.5),speed=Math.sqrt(speed2);
            fx+=vz/speed*turn;fz-=vx/speed*turn;
          }
        }
        forces[i][0]+=fx;forces[i][2]+=fz;
        forces[j][0]-=fx;forces[j][2]-=fz;
      }
      agents.forEach((agent,i)=>{
        const acceleration=Math.hypot(...forces[i]),scale=Math.min(1,7/Math.max(acceleration,.001));
        for(let k=0;k<3;k++) agent.v[k]+=forces[i][k]*scale*dt;
        const speed=Math.hypot(...agent.v),limit=agent.id<0?2.5:4.5;
        if(speed>limit) agent.v=agent.v.map(v=>v*limit/speed);
        for(let k=0;k<3;k++) agent.p[k]+=agent.v[k]*dt;
      });
      // A short-range constraint prevents overlap during a crowded crossing.
      // At the fixed small timestep, corrections stay tiny and move both agents.
      for(let iteration=0;iteration<3;iteration++) {
        for(let i=0;i<agents.length;i++) for(let j=i+1;j<agents.length;j++) {
          const a=agents[i],b=agents[j];
          if(Math.min(opacity(a,elapsed),opacity(b,elapsed))<.15) continue;
          let x=a.p[0]-b.p[0],z=a.p[2]-b.p[2],distance=Math.hypot(x,z);
          if(distance>=1) continue;
          if(distance<.0001) {x=.001;z=.001;distance=Math.hypot(x,z);}
          const nx=x/distance,nz=z/distance,correction=(1-distance)*.5;
          a.p[0]+=nx*correction;a.p[2]+=nz*correction;b.p[0]-=nx*correction;b.p[2]-=nz*correction;
          const closing=(a.v[0]-b.v[0])*nx+(a.v[2]-b.v[2])*nz;
          if(closing<0) {
            a.v[0]-=nx*closing*.5;a.v[2]-=nz*closing*.5;
            b.v[0]+=nx*closing*.5;b.v[2]+=nz*closing*.5;
          }
        }
      }
      agents.forEach(agent=>remember(agent));
    }
    function historyPoint(agent,ago,remainder) {
      const steps=(ago-remainder)/dt;
      if(steps<0) return agent.p.map((p,k)=>p+agent.v[k]*-steps*dt);
      const newer=Math.min(Math.floor(steps),agent.count-1),older=Math.min(newer+1,agent.count-1),blend=steps-Math.floor(steps);
      const a=((agent.cursor-newer+historyLength)%historyLength)*3,b=((agent.cursor-older+historyLength)%historyLength)*3;
      return [0,1,2].map(k=>agent.history[a+k]*(1-blend)+agent.history[b+k]*blend);
    }
    initialize();
    return t=>{
      if(t===cachedTime) return cached;
      if(t<elapsed) initialize();
      while(elapsed+dt<=t) advance();
      const remainder=t-elapsed,focus=historyPoint(agents[0],0,remainder);
      cached={
        focus,
        trail:Array.from({length:90},(_,i)=>historyPoint(agents[0],i*.065,remainder)),
        particles:agents.slice(1).map(agent=>({
          id:agent.id,opacity:opacity(agent,t),
          points:Array.from({length:20},(_,i)=>historyPoint(agent,i*.045,remainder).map((p,k)=>p-focus[k]))
        }))
      };
      cachedTime=t;return cached;
    };
  }

  try {
    const THREE = await import('./vendor/three.module.min.js');
    renderer = new THREE.WebGLRenderer({canvas, antialias:true, alpha:false, powerPreference:'low-power'});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setClearColor(0x040910);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x040910, .041);
    const camera = new THREE.PerspectiveCamera(61, 1, .1, 85);
    scene.add(new THREE.HemisphereLight(0xc4deff, 0x0a1635, 2.1));
    const key = new THREE.DirectionalLight(0xc9e0ff, 3.8);
    key.position.set(-5,10,8); scene.add(key);
    const rim = new THREE.DirectionalLight(0x456cff, 2.3);
    rim.position.set(7,3,-15); scene.add(rim);
    const warm = new THREE.DirectionalLight(0xd6a4ff, 1.3);
    warm.position.set(6,5,2); scene.add(warm);

    const spacing = 2.5, columns = 15, rows = 25, count = columns*rows;
    const sphere = new THREE.SphereGeometry(.24, 18, 12);
    const atoms = new THREE.InstancedMesh(sphere, new THREE.MeshPhongMaterial({color:0x2360d8,specular:0xb2d8ff,shininess:85}), count);
    // A narrow equator makes rotation of a spherical site visible. It shares
    // the exact orientation of the ball and its embedded spin arrow.
    const bandGeometry = new THREE.TorusGeometry(.243,.006,5,24);
    bandGeometry.rotateX(Math.PI/2);
    const bands = new THREE.InstancedMesh(bandGeometry,new THREE.MeshPhongMaterial({color:0x75a2f5,specular:0xc5dcff,shininess:70}),count);
    const shafts = new THREE.InstancedMesh(new THREE.CylinderGeometry(.025,.025,.49,8), new THREE.MeshPhongMaterial({color:0xc4382e,emissive:0x290502,specular:0xffc4b4,shininess:65}), count);
    const tips = new THREE.InstancedMesh(new THREE.ConeGeometry(.095,.23,10), shafts.material, count);
    const rodMaterial = new THREE.MeshPhongMaterial({color:0x667b9a,specular:0x9eafcb,shininess:60});
    const rods = new THREE.InstancedMesh(new THREE.CylinderGeometry(.024,.024,spacing,7),rodMaterial,count*2);
    for (const mesh of [atoms,bands,shafts,tips,rods]) {
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      scene.add(mesh);
    }
    const dummy = new THREE.Object3D();
    const spin = new THREE.Object3D();
    const offset = new THREE.Vector3();
    const rotation = new THREE.Quaternion();
    const up = new THREE.Vector3(0,1,0);
    const direction = new THREE.Vector3();
    const xRotation = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),Math.PI/2);
    const zRotation = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),Math.PI/2);
    function put(mesh,index,x,y,z,q) {
      dummy.position.set(x,y,z);
      dummy.quaternion.copy(q || rotation.identity());
      dummy.updateMatrix(); mesh.setMatrixAt(index,dummy.matrix);
    }

    // Procedural light texture; no image or video downloads in the animation.
    const glowCanvas = document.createElement('canvas');glowCanvas.width=64;glowCanvas.height=64;
    const glowCtx=glowCanvas.getContext('2d');
    const gradient=glowCtx.createRadialGradient(32,32,0,32,32,32);
    gradient.addColorStop(0,'rgba(155,255,197,1)');
    gradient.addColorStop(.16,'rgba(72,224,147,.6)');
    gradient.addColorStop(.45,'rgba(40,176,117,.16)');
    gradient.addColorStop(1,'rgba(40,176,117,0)');
    glowCtx.fillStyle=gradient;glowCtx.fillRect(0,0,64,64);
    const glowMap=new THREE.CanvasTexture(glowCanvas);
    // One focal electron stays at the origin of a moving reference frame.
    // The camera follows it exactly, so it always projects to the screen center.
    const electron=new THREE.Mesh(new THREE.SphereGeometry(.21,20,14),new THREE.MeshPhongMaterial({color:0x36bd7c,emissive:0x116c3d,specular:0xd9ffeb,shininess:85}));
    electron.name='focal-electron';
    const glow=new THREE.Sprite(new THREE.SpriteMaterial({map:glowMap,transparent:true,opacity:.52,depthWrite:false,blending:THREE.AdditiveBlending}));
    glow.scale.set(1.35,1.35,1);electron.add(glow);scene.add(electron);
    const trailCount=90;
    const trailGeometry=new THREE.BufferGeometry();
    trailGeometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(trailCount*3),3));
    const colors=new Float32Array(trailCount*3);
    for(let j=0;j<trailCount;j++) {const fade=(1-j/trailCount)*.75;colors.set([.23*fade,.92*fade,.53*fade],j*3);}
    trailGeometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
    const trail=new THREE.Line(trailGeometry,new THREE.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.7,blending:THREE.AdditiveBlending,depthWrite:false}));
    trail.frustumCulled=false;scene.add(trail);
    // Fixed-size reusable pool; respawning does not allocate new GPU resources.
    const passing=Array.from({length:trafficCount},(_,index)=>{
      const material=electron.material.clone();material.transparent=true;material.depthWrite=false;
      const particle=new THREE.Mesh(electron.geometry,material);
      particle.name='passing-electron-'+index;particle.scale.setScalar(.85);
      const halo=new THREE.Sprite(new THREE.SpriteMaterial({map:glowMap,transparent:true,opacity:.36,depthWrite:false,blending:THREE.AdditiveBlending}));
      halo.scale.set(1.2,1.2,1);particle.add(halo);
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(20*3),3));
      const tint=new Float32Array(20*3);
      for(let j=0;j<20;j++) {const fade=1-j/19;tint.set([.18*fade,.8*fade,.44*fade],j*3);}
      geometry.setAttribute('color',new THREE.BufferAttribute(tint,3));
      const tail=new THREE.Line(geometry,new THREE.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.45,blending:THREE.AdditiveBlending,depthWrite:false}));
      tail.frustumCulled=false;particle.visible=tail.visible=false;scene.add(particle,tail);
      return {particle,halo,tail};
    });
    const focusWorld=new THREE.Vector3(), trailPoint=new THREE.Vector3();
    // A continuous, curved trajectory through interstitial space. Neither
    // coordinate is snapped to lattice sites or constrained to lattice bonds.
    function render() {
      const traffic=swarmAt(time);
      focusWorld.fromArray(traffic.focus);
      camera.position.set(1.4,3.0,7.3);
      camera.lookAt(electron.position);
      const centerCol=Math.floor(focusWorld.x/spacing);
      const centerRow=Math.floor(focusWorld.z/spacing);
      const y=-focusWorld.y;
      let index=0;
      for(let row=0;row<rows;row++) {
        const worldRow=centerRow+3-row;
        const z=worldRow*spacing-focusWorld.z;
        for(let col=0;col<columns;col++,index++) {
          const worldCol=centerCol+col-(columns-1)/2;
          const x=worldCol*spacing-focusWorld.x;
          // World-space phases keep every spin continuous when rows recycle.
          const phase=worldCol*1.93+worldRow*2.37;
          const staggered=(worldCol+worldRow)%2===0 ? 1 : -1;
          const tiltX=.20*Math.sin(time*1.35+phase)+.07*Math.sin(time*.67+phase*2);
          const tiltZ=.19*Math.cos(time*1.08+phase)+.06*Math.sin(time*.53-phase);
          // Nearest neighbors fluctuate about opposite Neel orientations.
          // Parity belongs to world sites, so it cannot flip as rows recycle.
          direction.set(tiltX,1,tiltZ).normalize().multiplyScalar(staggered);
          // The site center is fixed on the lattice. Ball, surface band, and
          // arrow rotate rigidly together about that center, with no floating gap.
          spin.quaternion.setFromUnitVectors(up,direction);
          put(atoms,index,x,y,z,spin.quaternion);
          put(bands,index,x,y,z,spin.quaternion);
          offset.copy(direction).multiplyScalar(.4);
          put(shafts,index,x+offset.x,y+offset.y,z+offset.z,spin.quaternion);
          offset.copy(direction).multiplyScalar(.7);
          put(tips,index,x+offset.x,y+offset.y,z+offset.z,spin.quaternion);
          put(rods,index*2,x+spacing/2,y,z,xRotation);
          put(rods,index*2+1,x,y,z-spacing/2,zRotation);
        }
      }
      for(const mesh of [atoms,bands,shafts,tips,rods]) mesh.instanceMatrix.needsUpdate=true;
      const positions=trailGeometry.attributes.position;
      for(let j=0;j<trailCount;j++) {
        trailPoint.fromArray(traffic.trail[j]).sub(focusWorld);
        positions.setXYZ(j,trailPoint.x,trailPoint.y,trailPoint.z);
      }
      positions.needsUpdate=true;
      const encounters=traffic.particles;
      passing.forEach(({particle,halo,tail},index)=>{
        const encounter=encounters[index];
        particle.visible=tail.visible=Boolean(encounter);
        if(!encounter) return;
        particle.position.fromArray(encounter.points[0]);
        particle.material.opacity=encounter.opacity;
        halo.material.opacity=.36*encounter.opacity;tail.material.opacity=.45*encounter.opacity;
        const points=tail.geometry.attributes.position;
        encounter.points.forEach((p,i)=>points.setXYZ(i,...p));points.needsUpdate=true;
      });
      renderer.render(scene,camera);
    }
    renderScene=render;
    resizeScene=()=>{
      const {width,height}=viewport.getBoundingClientRect();
      renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();
    };
    viewport.dataset.renderer='webgl';
    canvas.addEventListener('webglcontextlost',event=>{
      event.preventDefault();
      startCanvasFallback();resize();sync();
    },{once:true});
  } catch(error) {
    console.warn('Using the Canvas animation because WebGL is unavailable.',error);
    startCanvasFallback();
  }

  function active() {return !paused && visible && !document.hidden;}
  function tick(now) {
    frame=0;
    if(!active()) {last=0;return;}
    if(now-last>=1000/30) {
      if(last) time+=Math.min((now-last)/1000,.08)*(motion.matches ? .3 : 1);
      last=now;renderScene();
    }
    frame=requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(frame);last=0;
    button.setAttribute('aria-pressed',String(paused));
    button.setAttribute('aria-label',en ? (paused?'Play animation':'Pause animation') : (paused?'アニメーションを再生':'アニメーションを一時停止'));
    viewport.dataset.animation=paused?'paused':active()?'playing':'idle';
    renderScene();
    if(active()) frame=requestAnimationFrame(tick);
  }
  function resize() {resizeScene();renderScene();}
  resize();button.hidden=false;
  button.addEventListener('click',()=>{paused=!paused;sync();});
  motion.addEventListener('change',sync);
  document.addEventListener('visibilitychange',sync);
  if(window.ResizeObserver) new ResizeObserver(resize).observe(viewport);
  else window.addEventListener('resize',resize);
  if(window.IntersectionObserver) new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;sync();}).observe(viewport);
  window.addEventListener('pagehide',()=>cancelAnimationFrame(frame));
  window.addEventListener('pageshow',sync);
  sync();

  // A perspective Canvas renderer keeps the same scene moving when a browser
  // blocks WebGL, module loading fails, or a GPU context is lost. No GPU or
  // additional downloads are required, and both renderers share one clock.
  function startCanvasFallback() {
    if(renderer) {renderer.dispose();renderer=null;}
    // A canvas already bound to WebGL cannot acquire a 2D context.
    const replacement=canvas.cloneNode(false);
    canvas.replaceWith(replacement);canvas=replacement;canvas.hidden=false;
    const ctx=canvas.getContext('2d');
    let width=640,height=425,focal=360;
    const eye=[1.4,3,7.3];
    const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
    const unit=v=>{const length=Math.hypot(...v);return v.map(x=>x/length);};
    const forward=unit(eye.map(x=>-x));
    const right=unit([-forward[2],0,forward[0]]);
    const up=[right[1]*forward[2]-right[2]*forward[1],right[2]*forward[0]-right[0]*forward[2],right[0]*forward[1]-right[1]*forward[0]];
    function project(p) {
      const rel=p.map((v,i)=>v-eye[i]),z=dot(rel,forward);
      if(z<.15||z>85) return null;
      const scale=focal/z;
      return {x:width/2+dot(rel,right)*scale,y:height/2-dot(rel,up)*scale,z,scale};
    }
    function line(a,b,color,thickness,alpha) {
      if(!a||!b) return;
      ctx.globalAlpha=alpha;ctx.strokeStyle=color;ctx.lineWidth=thickness;
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
    }
    function ball(p,radius,green=false) {
      const r=radius*p.scale;
      if(p.x+r<0||p.x-r>width||p.y+r<0||p.y-r>height) return;
      const gradient=ctx.createRadialGradient(p.x-r*.34,p.y-r*.38,r*.03,p.x,p.y,r);
      gradient.addColorStop(0,green?'#e2ffef':'#d6e8ff');
      gradient.addColorStop(.24,green?'#91dfb4':'#729fe7');
      gradient.addColorStop(.55,green?'#35b378':'#2959bb');
      gradient.addColorStop(1,green?'#105d3b':'#0c2458');
      ctx.fillStyle=gradient;ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);ctx.fill();
    }
    function drawElectron(p,alpha,radius=.21,halo=.7) {
      const r=halo*p.scale;
      const glow=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,r);
      glow.addColorStop(0,'rgba(131,255,186,.42)');glow.addColorStop(1,'rgba(40,176,117,0)');
      ctx.globalAlpha=alpha;ctx.fillStyle=glow;ctx.fillRect(p.x-r,p.y-r,r*2,r*2);
      ball(p,radius,true);
    }
    resizeScene=()=>{
      ({width,height}=viewport.getBoundingClientRect());
      const dpr=Math.min(window.devicePixelRatio||1,1.5);
      canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
      ctx.setTransform(dpr,0,0,dpr,0,0);
      focal=height/(2*Math.tan(61*Math.PI/360));
    };
    renderScene=()=>{
      ctx.globalAlpha=1;ctx.fillStyle='#040910';ctx.fillRect(0,0,width,height);ctx.lineCap='round';
      const traffic=swarmAt(time),focus=traffic.focus,spacing=2.5;
      const centerCol=Math.floor(focus[0]/spacing),centerRow=Math.floor(focus[2]/spacing);
      const objects=[];
      for(let row=0;row<25;row++) for(let col=0;col<15;col++) {
        const worldCol=centerCol+col-7,worldRow=centerRow+3-row;
        const pos=[worldCol*spacing-focus[0],-focus[1],worldRow*spacing-focus[2]],p=project(pos);
        if(!p) continue;
        for(const delta of [[spacing,0,0],[0,0,-spacing]]) {
          const q=project(pos.map((v,i)=>v+delta[i]));
          if(q) objects.push({kind:'rod',p,q,z:(p.z+q.z)/2});
        }
        const phase=worldCol*1.93+worldRow*2.37,sign=(worldCol+worldRow)%2===0?1:-1;
        const dir=unit([.20*Math.sin(time*1.35+phase)+.07*Math.sin(time*.67+phase*2),1,.19*Math.cos(time*1.08+phase)+.06*Math.sin(time*.53-phase)]).map(v=>v*sign);
        const at=length=>project(pos.map((v,i)=>v+dir[i]*length));
        objects.push({kind:'spin',p,base:at(.58),tip:at(.815),z:p.z});
      }
      for(const encounter of traffic.particles) {
        const points=encounter.points.map(project),p=points[0];
        if(p) objects.push({kind:'electron',p,z:p.z,opacity:encounter.opacity});
        for(let j=1;j<points.length;j++) {
          const a=points[j-1],b=points[j];
          if(a&&b) objects.push({kind:'electron-trail',p:a,q:b,z:(a.z+b.z)/2,opacity:encounter.opacity*(1-j/20)*.45});
        }
      }
      objects.sort((a,b)=>b.z-a.z);
      for(const o of objects) {
        const alpha=Math.exp(-Math.pow(.041*o.z,2));
        if(o.kind==='rod') {line(o.p,o.q,'#7087ad',Math.max(.3,.048*(o.p.scale+o.q.scale)/2),alpha*.8);continue;}
        if(o.kind==='electron-trail') {line(o.p,o.q,'#61cc99',1.1,alpha*o.opacity);continue;}
        if(o.kind==='electron') {drawElectron(o.p,alpha*o.opacity,.21*.85,.55);continue;}
        const {p,base,tip}=o;
        if(base&&tip) {
          line(p,base,'#c54742',Math.max(.6,.05*p.scale),alpha);
          const angle=Math.atan2(tip.y-base.y,tip.x-base.x),r=.095*base.scale;
          ctx.fillStyle='#db645f';ctx.beginPath();ctx.moveTo(tip.x,tip.y);
          ctx.lineTo(base.x-Math.sin(angle)*r,base.y+Math.cos(angle)*r);
          ctx.lineTo(base.x+Math.sin(angle)*r,base.y-Math.cos(angle)*r);ctx.closePath();ctx.fill();
        }
        ctx.globalAlpha=alpha;ball(p,.24);
        if(tip) {
          ctx.strokeStyle='#90b8f5';ctx.lineWidth=Math.max(.35,.008*p.scale);
          ctx.beginPath();ctx.ellipse(p.x,p.y,.24*p.scale,.05*p.scale,Math.atan2(tip.y-p.y,tip.x-p.x)+Math.PI/2,0,Math.PI*2);ctx.stroke();
        }
      }
      let previous=null;
      for(let j=89;j>=0;j--) {
        const p=project(traffic.trail[j].map((v,i)=>v-focus[i]));
        if(p&&previous) line(previous,p,'#61cc99',1.1,(1-j/90)*.65);
        previous=p;
      }
      drawElectron(project([0,0,0]),1);ctx.globalAlpha=1;
    };
    viewport.dataset.renderer='canvas';
  }
})();
