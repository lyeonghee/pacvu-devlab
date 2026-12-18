// Corrugated preview controls. Only explicit adapters can open the common viewer.
(function(global) {
'use strict';
const V=global.PacVu3DViewer, CME=global.PacVuCME, T=global.THREE;
let lastStock=CME.library[0], active;
function open(adapter,dimensions) {
  active?.();
  const ui=V.createModal({id:adapter.code.toLowerCase()+'3dModal',badge:adapter.title});
  const {stage,range,modal}=ui;
  modal.classList.add('open');
  const env=V.createEnvironment(stage,{dimensions});
  const {scene,renderer,camera,controls,grid,floor,sun}=env;
  // Keep a stable studio root across stock changes.
  const assembly=new T.Group();
  scene.add(assembly);
  const gridButton=modal.querySelector('[data-grid]');
  gridButton.setAttribute('aria-pressed','false');
  gridButton.textContent='Grid Off';
  const presentation=global.PacVuMailer3DControls.create({
    id:adapter.code,modal,stage,renderer,scene,camera,controls,getModel:()=>assembly
  });
  presentation.bind();
  const panel=stage.querySelector('[data-mailer-controls]');
  const bottom=panel.querySelector('[data-mailer-action="bottom"]');
  // Paperboard POC thickness does not describe a rated corrugated stock.
  const label=panel.querySelector('label');
  const info=document.createElement('span');
  info.textContent='Corrugated material';
  const details=document.createElement('span');
  const status=document.createElement('span');
  status.style.cssText='font-size:10px;background:white;padding:6px;color:#555';
  const surfaces=scene.children.filter(o=>o.userData.pacvuStudioSurface);
  const surfaceOffsets=surfaces.map(o=>o.position.z-floor.position.z);
  const span=3*Math.max(dimensions.W,dimensions.D,dimensions.H);
  Object.assign(sun.shadow.camera,{left:-span,right:span,top:span,bottom:-span});
  sun.shadow.camera.updateProjectionMatrix();
  const pick=document.createElement('select');
  pick.setAttribute('aria-label','Corrugated material');
  pick.className='btn light';
  for(const b of CME.library)pick.add(new Option(b.label,b.id));
  pick.value=lastStock.id;
  pick.style.cssText='width:100%;min-width:0;max-width:166px;font-size:11px';
  label.replaceChildren(info,pick,details);
  panel.replaceChildren(label,bottom,status);
  panel.style.width='180px';
  let model,finish,frame,closed=false;
  function render(){
    frame=0;
    controls.update();
    renderer.render(scene,camera);
  }
  function redraw(){
    if(!frame&&!closed)frame=requestAnimationFrame(render);
  }
  controls.addEventListener('change',redraw);
  function fit(view='iso') {
    const bounds=new T.Box3().setFromObject(model.root,true);
    presentation.fit(view);
    // Fit the projected corners instead of relying on the longest unrotated side.
    const center=bounds.getCenter(new T.Vector3());
    const dir=camera.position.clone().sub(controls.target).normalize();
    const inv=camera.quaternion.clone().invert();
    const tan=Math.tan(T.MathUtils.degToRad(camera.fov/2));
    let distance=0;
    for(let i=0;i<8;i++){
      const p=new T.Vector3(...['x','y','z'].map((axis,k)=>(i&(1<<k)?bounds.max:bounds.min)[axis]));
      p.sub(center).applyQuaternion(inv);
      distance=Math.max(distance,p.z+1.28*Math.max(Math.abs(p.x)/camera.aspect,Math.abs(p.y))/tan);
    }
    controls.target.copy(center);
    camera.position.copy(center).addScaledVector(dir,distance);
    camera.near=.5;camera.far=Math.max(span*40,distance*10);
    camera.updateProjectionMatrix();controls.update();redraw();
  }
  function pose(){
    const percent=Number(range.value);
    model.pose(percent/100);
    const idx=adapter.step(percent);
    V.syncProgress(ui,percent,'Assembly \u00b7 '+adapter.stages[idx]+' '+percent+'%');
    redraw();
  }
  function release(){
    if(!model)return;
    assembly.remove(model.root);model.dispose();finish.dispose();
  }
  function choose(){
    const board=CME.library.find(b=>b.id===pick.value);
    if(!board)return;
    const next=CME.materials(renderer,board);
    let rig;
    try {rig=adapter.build(dimensions,board,next.list);}
    catch(error){next.dispose();pick.value=lastStock.id;throw error;}
    release();model=rig;finish=next;lastStock=board;
    assembly.add(model.root);
    floor.position.z=-board.thickness/2-.06;
    grid.position.z=floor.position.z+.02;
    surfaces.forEach((o,i)=>o.position.z=floor.position.z+surfaceOffsets[i]);
    details.textContent=board.liners;
    status.textContent=board.thickness+' mm / '+board.pitchMm.map(n=>+n.toFixed(2)).join(' + ')+' mm pitch'+(board.provisional?' (temporary)':'');
    pick.title=board.liners+(board.provisional?' \u00b7 Temporary thickness':' \u00b7 Demo reference');
    pose();
  }
  pick.onchange=choose;
  range.oninput=()=>{pose();fit();};
  modal.querySelectorAll('[data-view]').forEach(btn=>btn.onclick=()=>fit(btn.dataset.view));
  gridButton.addEventListener('click',redraw);
  let shadows=true;
  modal.querySelector('[data-shadow]').onclick=event=>{
    shadows=!shadows;
    env.setShadows(shadows);
    event.currentTarget.textContent=shadows?'Shadows On':'Shadows Off';
    event.currentTarget.setAttribute('aria-pressed',String(shadows));
    redraw();
  };
  modal.querySelector('[data-download]').onclick=()=>V.downloadPNG({
    renderer,scene,camera,controls,filename:adapter.code+'_3D_'+range.value+'.png'
  });
  const observer=new ResizeObserver(()=>{env.resize();fit();});
  function close(){
    if(closed)return;
    closed=true;active=null;
    observer.disconnect();cancelAnimationFrame(frame);
    controls.removeEventListener('change',redraw);controls.dispose();
    presentation.dispose();release();
    for(const o of [floor,grid]){o.geometry.dispose();o.material.dispose();}
    sun.shadow.dispose();renderer.dispose();renderer.forceContextLoss();modal.remove();
  }
  active=close;
  modal.querySelector('[data-close]').onclick=close;
  try {env.resize();choose();fit();observer.observe(stage);}
  catch(error){close();throw error;}
}
global.PacVuCMEStudio=Object.freeze({open});
})(window);
