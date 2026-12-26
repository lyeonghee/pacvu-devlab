// RB001: all hinge coordinates in flat sheet mm, +Z toward the inside.
window.PacVuRB0013D = (() => {
  const phase = (t,a,b) => {
    const u = Math.max(0,Math.min(1,(t-a)/(b-a)));
    return u*u*(3-2*u);
  };
  const paper = .38; // display thickness only
  function build(T,part,materials) {
    const lid = part.key === 'lid', root = new T.Group(), moves = [];
    const panels=new Map(), hinges=[];
    const lines = id => part.folds.filter(f=>f[0]===id);
    const [,x1,y1,x0] = lid ? lines(162)[2] : lines(51)[0];
    const y0 = lid ? lines(162)[0][2] : lines(58)[2][2];
    const cx=(x0+x1)/2, cy=(y0+y1)/2;
    const point=(x,y)=>new T.Vector3(x-cx,cy-y,0);
    const paths={};
    part.cut.cutPath.split('\n').forEach((d,i)=>{
      const parsed=T001_parseAbsolutePath(d), p=[parsed.start];
      for(const s of parsed.segments){
        if(s.type==='C') for(let j=1;j<9;j++) p.push(T001_cubicPoint(s.from,s.c1,s.c2,s.to,j/9));
        p.push(s.to);
      }
      paths[part.cut.sourceIds[i]]=p.map(v=>point(v.x,v.y));
    });
    function face(parent,pts) {
      const shape=new T.Shape(pts.map(p=>new T.Vector2(p.x,p.y)));
      const g=new T.ExtrudeGeometry(shape,{depth:paper,bevelEnabled:false});
      g.translate(0,0,-paper/2);
      PacVu3DViewer.assignBoardFaceMaterials(g,paper,'interior');
      const mesh=new T.Mesh(g,materials);
      mesh.castShadow=true;
      mesh.name=part.key+'-'+panels.size;
      panels.set(mesh.name,mesh);
      parent.add(mesh);
      return mesh;
    }
    function hinge(parent,origin,axis,angle,a,b) {
      const h=new T.Group(), frame=new T.Group();
      h.position.copy(origin);
      frame.position.copy(origin).negate();
      parent.add(h); h.add(frame);
      const direction=new T.Vector3();
      direction[axis]=1;
      hinges.push({object:h,frame,axis:direction,parentMesh:parent.children.find(o=>o.isMesh),
        a:{x:origin.x,y:-origin.y},b:{x:origin.x+direction.x,y:-origin.y-direction.y}});
      moves.push(t=>h.rotation[axis]=angle*phase(t,a,b));
      return frame;
    }
    const X=(x1-x0)/2,Y=(y1-y0)/2;
    const V=(x,y,z=0)=>new T.Vector3(x,y,z);
    face(root,[V(-X,-Y),V(X,-Y),V(X,Y),V(-X,Y)]);
    const q=Math.PI/2;
    // The body end walls and their gussets stay flat until both hooks meet.
    const riseStart=lid?16:71, riseEnd=lid?32:82;
    // Right, left, back and front. Rim, return and foot share the wall frame.
    for(const [sx,sy,ids] of [[1,0,lid?[167,166,169]:[61,60,64]],[-1,0,lid?[171,170,172]:[50,49,79]],
      [0,1,lid?[173,174,175]:[48,47,54]],[0,-1,lid?[181,182,183]:[45,46,57]]]){
      const [a,b,tab]=ids.map(i=>paths[i]);
      const radial=p=>sx*p.x+sy*p.y;
      const base=sx?X:Y, span=sx?Y:X;
      const at=(r,u=0)=>sx?V(sx*r,u):V(u,sy*r);
      if(lid) for(const side of [a,b]) if(radial(side[0])>radial(side.at(-1))) side.reverse();
      const top=radial(a[0]), rim=lid?top:radial(a.at(-1)), end=radial(tab[0]);
      const axis=sx?'y':'x', angle=(sy-sx)*q;
      const wall=hinge(root,at(base),axis,angle,sx?0:riseStart,sx?16:riseEnd);
      const rect=(r,s,w)=>[at(r,-w),at(s,-w),at(s,w),at(r,w)];
      face(wall,rect(base,top,span));
      let parent=wall;
      if(!lid){
        parent=hinge(wall,at(top),axis,angle,sx?32:riseEnd,sx?42:88);
        face(parent,[...a,...b.slice().reverse()]);
      }
      const inner=hinge(parent,at(rim),axis,angle*(lid?1.98:1),sx?42:lid?80:88,sx?57:lid?95:98);
      if(lid) face(inner,[...a,...b.slice().reverse()]);
      else face(inner,rect(rim,end,span-10));
      const foot=hinge(inner,at(end),axis,-angle,sx?41:lid?79:87,sx?54:lid?93:97);
      face(foot,tab);
      if(!lid && sx){
        for(const sign of [1,-1]){
          const id=sx>0?(sign>0?65:67):(sign>0?71:69);
          const edge=paths[id], slit=paths[id+1];
          const wing=hinge(inner,at(rim,sign*(Y-10)),'x',-sign*q,57,sx>0?68:71);
          // Preserve the open cut as a thin kerf and separate the two paper layers.
          const tip=slit[0].clone();
          const mesh=face(wing,[...edge,tip.clone().add(V(0,.12*sign)),...slit]);
          // The two opposing hooks pass on opposite sides of the slit tip.
          const pos=mesh.geometry.attributes.position, original=pos.array.slice();
          moves.push(t=>{
            const f=phase(t,57,71);
            for(let i=0;i<pos.count;i++){
              const above=radial(tip)>sx*pos.getX(i);
              const layer=above===(sx>0)?1.15:.58;
              pos.setZ(i,original[3*i+2]+layer*f);
            }
            pos.needsUpdate=true;
          });
        }
      }
    }
    // Two rigid gusset halves share one diagonal. First lift the side,
    // then solve the diagonal while the end wall rises.
    for(const [sx,sy,id] of [[1,1,lid?176:74],[-1,1,lid?178:81],[1,-1,lid?186:76],[-1,-1,lid?184:83]]){
      const o=V(sx*X,sy*Y), edge=paths[id], mid=(edge.length-1)/2;
      if(Math.abs(edge[0].x-o.x)<Math.abs(edge[0].y-o.y)) edge.reverse();
      const left=new T.Group(),right=new T.Group();
      root.add(left,right);
      face(left,[o,...edge.slice(0,mid+1)]);
      face(right,[o,...edge.slice(mid)]);
      moves.push(t=>{
        const a=q*phase(t,0,16), b=q*phase(t,riseStart,riseEnd);
        const u=V(Math.cos(a),0,Math.sin(a)),v=V(0,Math.cos(b),Math.sin(b));
        const k=Math.cos(b)/(1+Math.sin(b));
        const diag=b===0?u.clone().add(v):V(-Math.sqrt(Math.max(0,1-k*k)),k,1);
        function turn(mesh,i,j,offset){
          for(const vec of [i,j]) {vec.x*=sx;vec.y*=sy;}
          i.multiplyScalar(sx);j.multiplyScalar(sy);
          const m=new T.Matrix4().makeBasis(i,j,i.clone().cross(j));
          mesh.quaternion.setFromRotationMatrix(m);
          mesh.position.copy(o).sub(o.clone().applyQuaternion(mesh.quaternion));
          mesh.position.y-=sy*offset*phase(t,riseStart,riseEnd);
        }
        turn(left,u.clone(),diag.clone().sub(u),.45);
        turn(right,diag.clone().sub(v),v.clone(),.88);
      });
    }
    for(const h of hinges) h.childMesh=h.frame.children.find(o=>o.isMesh);
    return {root,panels,hinges,pose:t=>moves.forEach(fn=>fn(t)),X,Y};
  }
  async function open(variant){
    if(!window.THREE || !window.PacVuOrbitControls){
      const T=await import('../../../vendor/three-0.160.0/three.module.min.js');
      const {OrbitControls}=await import('../../../vendor/three-0.160.0/OrbitControls.js');
      window.THREE ||= T;
      window.PacVuOrbitControls ||= OrbitControls;
    }
    if(document.getElementById('rb001-viewer')) return;
    const parts=RB001_reviewLayout(variant).parts, api=PacVu3DViewer;
    const H=dimensionVal('panelH',60);
    const wingGap=dimensionVal('baseW',180)-20-2*(80.92+2*(H-60));
    const warning=parts.some(p=>p.key==='body')&&Math.abs(wingGap)>3?' · 슬릿 위치 재검토 필요':'';
    const ui=api.createModal({id:'rb001-viewer',badge:variant+' · '+parts.map(p=>p.label).join(' + ')+warning});
    const {modal,stage,range}=ui;
    modal.classList.add('open');
    const env=api.createEnvironment(stage), mats=env.materials(), group=new THREE.Group();
    mats[2].color.copy(mats[0].color); // Match the cut edge to the white exterior.
    env.scene.add(group);
    const models=parts.map(p=>build(THREE,p,mats));
    models.forEach(m=>group.add(m.root));
    const pair=models.length===2, body=parts.some(p=>p.key==='body');
    const grid=modal.querySelector('[data-grid]');
    grid.setAttribute('aria-pressed','false');grid.textContent='Grid Off';
    const localClipper=!window.ClipperLib && window.RB001Clipper;
    if(localClipper) window.ClipperLib=localClipper;
    const presentation=PacVuMailer3DControls.create({id:variant,modal,stage,...env,getModel:()=>group,
      getAssembly:()=>({
        panels:new Map(models.flatMap(m=>Array.from(m.panels))),
        hinges:models.flatMap(m=>m.hinges),sourceThickness:paper,
        localCreasePanels:models.flatMap(m=>[...m.panels.keys()].filter(id=>id.startsWith('lid-'))),
        anchoredPanels:parts.map(p=>p.key+'-0')
      })});
    presentation.bind();
    presentation.setMaterial('white');
    const dz=-.5-env.floor.position.z;
    env.floor.position.z+=dz;env.grid.position.z+=dz;
    env.scene.traverse(o=>{if(o.userData.pacvuStudioSurface)o.position.z+=dz;});
    let view='iso', frame, jumpStart=null;
    range.step='0.01';
    function pose(refit=true){
      const n=+range.value, t=pair?Math.min(100,n*100/76):n;
      models.forEach(m=>m.pose(t));
      if(pair){
        const [lid,base]=models;
        const gap=(parts[0].dieline.width+parts[1].dieline.width)/2+30;
        const sep=THREE.MathUtils.lerp(gap,lid.X+base.X+45,phase(t,32,96))*(1-phase(n,84,93));
        lid.root.rotation.x=Math.PI*phase(n,78,86);
        lid.root.position.set(-sep,0,(lid.Y+H+40)*phase(n,76,81)-
          (lid.Y+10)*phase(n,85,93)-29*phase(n,93,100));
        base.root.position.x=0;
      }
      const label=pair&&n>76?'상짝 덮기':t<1?'Assembly Stage':t<32?'모서리 접기':t<57?'좌우 벽 접기':
        body&&t<71?'슬릿 맞물림 검토':body&&t<82?'앞뒤 패널 세우기':t<(body?98:96)?'안쪽 벽 감싸기':'접힘 완료';
      api.syncProgress(ui,n,label);
      group.updateMatrixWorld(true);
      presentation.update(n/100);
      if(refit){
        presentation.fit(view);
        if(view==='iso'){
          const {camera,controls}=env;
          camera.position.sub(controls.target).multiplyScalar(t>0&&t<96?1.55:1.24).add(controls.target);
          camera.far*=2;camera.updateProjectionMatrix();controls.update();
        }
      }
    }
    range.oninput=()=>{jumpStart=null;pose();};
    if(pair){
      const jump=document.createElement('button');
      jump.className='btn light';jump.textContent='상짝 점프';
      modal.querySelector('.pacvu-viewer__views').prepend(jump);
      jump.onclick=()=>{
        range.value=76;view='iso';pose();
        const {camera,controls}=env;
        const shift=new THREE.Vector3(0,0,(models[0].Y+H)/2);
        camera.position.sub(controls.target).multiplyScalar(1.38).add(controls.target).add(shift);
        controls.target.add(shift);camera.far*=2;camera.updateProjectionMatrix();
        jumpStart=performance.now();
      };
    }
    modal.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{view=b.dataset.view;pose();});
    modal.querySelector('[data-shadow]').onclick=e=>{
      env.setShadows(!env.floor.visible);
      e.currentTarget.textContent=env.floor.visible?'Shadows On':'Shadows Off';
    };
    modal.querySelector('[data-download]').onclick=()=>api.downloadPNG({...env,filename:variant+'.png'});
    const obs=new ResizeObserver(()=>{env.resize();pose();});
    obs.observe(stage);
    modal.querySelector('[data-close]').onclick=()=>{
      cancelAnimationFrame(frame);obs.disconnect();presentation.dispose();env.controls.dispose();
      if(localClipper && window.ClipperLib===localClipper) delete window.ClipperLib;
      env.scene.traverse(o=>{o.geometry?.dispose();if(!Array.isArray(o.material))o.material?.dispose();});
      mats.forEach(m=>m.dispose());env.sun.shadow.dispose();env.renderer.dispose();modal.remove();
    };
    range.value=0;
    env.resize();pose();
    function render(){
      if(jumpStart!==null){
        const u=Math.min(1,(performance.now()-jumpStart)/3000);
        range.value=76+24*u;
        pose(u===1);
        if(u===1) jumpStart=null;
      }
      env.controls.update();env.renderer.render(env.scene,env.camera);
      frame=requestAnimationFrame(render);
    }
    render();
  }
  return {open};
})();
