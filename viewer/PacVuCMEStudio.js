// Corrugated preview controls. Only explicit adapters can open the common viewer.
(function(global) {
'use strict';
const V=global.PacVu3DViewer, CME=global.PacVuCME, T=global.THREE;
let lastStock=CME.library[0], active;
function toggle(modal,on,change){
  const views=modal.querySelector('[data-shadow]').parentElement;
  let picker=modal.querySelector('[data-material-picker]');
  if(!picker){
    picker=document.createElement('div');
    picker.dataset.materialPicker='';
    picker.setAttribute('role','group');
    picker.setAttribute('aria-label','Material');
    picker.style.cssText='position:absolute;z-index:5;top:12px;right:142px;width:164px;box-sizing:border-box;background:#fff;border:1px solid #ddd8d2;border-radius:10px;box-shadow:0 2px 7px #32241416;padding:7px;display:grid;grid-template-columns:1fr 1fr;gap:5px;pointer-events:auto';
    picker.innerHTML=`
      <strong style="grid-column:1/-1;text-align:left;font:600 12px Arial;color:#342f2c;padding-left:2px">Material</strong>
      <button type="button" data-board="paper" title="Paperboard">
        <svg aria-hidden="true" width="46" height="20" viewBox="0 0 46 20">
          <path fill="#f6f3eb" stroke="#786c60" d="M3 11l6-5h34l-6 5z"/>
          <path fill="#d2c4ae" stroke="#786c60" d="M3 11h34l6-5v3l-6 5H3z"/>
        </svg>일반 종이
      </button>
      <button type="button" data-board="corrugated" title="Corrugated Board">
        <svg aria-hidden="true" width="46" height="20" viewBox="0 0 46 20">
          <path fill="#dab17a" stroke="#926137" d="M3 7l6-4h34l-6 4zM37 7l6-4v9l-6 4z"/>
          <path fill="none" stroke="#965d27" stroke-width="1.6" d="M3 7h34M3 16h34M3 11.5q2.125-9 4.25 0t4.25 0t4.25 0t4.25 0t4.25 0t4.25 0t4.25 0t4.25 0"/>
        </svg>골판지
      </button>`;
    views.parentElement.append(picker);
  }
  for(const button of picker.querySelectorAll('button')){
    const selected=(button.dataset.board==='corrugated')===on;
    button.setAttribute('aria-pressed',String(selected));
    button.style.cssText='display:grid;justify-items:center;align-content:center;gap:3px;height:49px;padding:0;border-radius:6px;cursor:pointer;font:600 12px system-ui;border:1px solid '+(selected?'#873b35;background:#fff4ef;color:#782d27':'#dedbd8;background:#fafafa;color:#48423c');
    button.onclick=selected?null:change;
  }
  const materials=modal.querySelector('[data-mailer-controls]');
  if(materials){
    materials.style.right='142px';
    materials.style.top='105px';
    materials.style.width='164px';
  }
}
function shipping(adapter,dimensions,reopen){
  const modal=document.getElementById(adapter.code.toLowerCase()+'3dModal');
  const slider=modal.querySelector('.assembly-track + input');
  toggle(modal,false,()=>{
    const restore=value=>{
      reopen();
      slider.value=value;
      slider.dispatchEvent(new Event('input'));
      slider.dispatchEvent(new Event('change'));
    };
    modal.classList.remove('open');
    try{open(adapter,dimensions,slider.value,restore);}
    catch(error){restore(slider.value);throw error;}
  });
}
function stockControls(stage,choose){
  const panel=stage.querySelector('[data-mailer-controls]');
  const bottom=panel.querySelector('[data-mailer-action="bottom"]');
  // Paperboard POC thickness does not describe a rated corrugated stock.
  const label=panel.querySelector('label');
  const info=document.createElement('span');
  info.textContent='Board thickness';
  const details=document.createElement('span');
  const status=document.createElement('span');
  status.style.cssText='font-size:10px;color:#555';
  // Match the T001 material column, with one action per physical stock.
  // M001's 5 mm lock slots cannot accept 6.5 mm double wall.
  const available=panel.dataset.mailerControls==='M001'
    ? CME.library.filter(board=>board.id!=='double-bc')
    : CME.library;
  const stocks=available.map(board=>{
    const button=document.createElement('button');
    button.type='button';
    button.className='btn light';
    button.dataset.stock=board.id;
    button.textContent=board.label.split(' \u00b7 ')[0];
    button.title=board.label+' / '+board.liners;
    button.onclick=()=>{if(button.getAttribute("aria-pressed")!=="true")choose(board);};
    return button;
  });
  label.replaceChildren(info,details,status);
  panel.replaceChildren(...stocks,bottom,label);
  panel.style.width='150px';
  panel.setAttribute('aria-label','Corrugated material');
  panel.setAttribute('role','group');
  return board=>{
    for(const button of stocks){
      const selected=button.dataset.stock===board.id;
      button.setAttribute('aria-pressed',String(selected));
      button.style.boxShadow=selected?'inset 0 0 0 1.5px #793933':'';
    }
    details.textContent=board.thickness+' mm'+(board.provisional?' (temporary)':'');
    status.textContent='Pitch '+board.pitchMm.map(n=>+n.toFixed(2)).join(' + ')+' mm';
  };
}
function open(adapter,dimensions,progress=0,restore) {
  active?.();
  const ui=V.createModal({id:adapter.code.toLowerCase()+'CME3dModal',badge:adapter.title});
  const {stage,range,modal}=ui;
  modal.classList.add('open');
  const env=V.createEnvironment(stage,{dimensions});
  const {scene,renderer,camera,controls,grid,floor,sun}=env;
  // Keep a stable studio root across stock changes.
  const assembly=new T.Group();
  scene.add(assembly);
  const gridButton=modal.querySelector('[data-grid]');
  gridButton.setAttribute('aria-pressed','true');
  gridButton.textContent='Grid On';
  const presentation=global.PacVuMailer3DControls.create({
    id:adapter.code,modal,stage,renderer,scene,camera,controls,getModel:()=>assembly
  });
  presentation.bind();
  const showStock=stockControls(stage,choose);
  const surfaces=scene.children.filter(o=>o.userData.pacvuStudioSurface);
  const surfaceOffsets=surfaces.map(o=>o.position.z-floor.position.z);
  const span=3*Math.max(dimensions.W,dimensions.D,dimensions.H);
  Object.assign(sun.shadow.camera,{left:-span,right:span,top:span,bottom:-span});
  sun.shadow.camera.updateProjectionMatrix();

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
  function choose(board=lastStock){
    const next=CME.materials(renderer,board);
    let rig;
    try {rig=adapter.build(dimensions,board,next.list);}
    catch(error){next.dispose();throw error;}
    release();model=rig;finish=next;lastStock=board;
    assembly.add(model.root);
    floor.position.z=-board.thickness/2-.06;
    grid.position.z=floor.position.z+.02;
    surfaces.forEach((o,i)=>o.position.z=floor.position.z+surfaceOffsets[i]);
    showStock(board);
    pose();
  }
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
  range.value=progress;
  if(restore)toggle(modal,true,()=>{const value=range.value;close();restore(value);});
  modal.querySelector('[data-close]').onclick=close;
  try {env.resize();choose();fit();observer.observe(stage);}
  catch(error){close();throw error;}
}
global.PacVuCMEStudio=Object.freeze({open,stockControls,shipping,toggle});
})(window);
