// PacVu CME. Preview reference values only, never production allowances.
(function (global) {
'use strict';
let T = global.THREE;
const stock = (id, label, thickness, repeat, waves, liners, provisional = false) =>
  Object.freeze({ id, label, thickness, repeat, waves: Object.freeze(waves),
    pitchMm: Object.freeze(waves.map(count => repeat / count)), liners, provisional,
    source: 'Shinpung demo 2026-12-18', measured: false });
const library = Object.freeze([
  stock('kraft-b', 'Kraft B \u00b7 3 mm', 3, 6, [1], 'Kraft / K / Kraft'),
  stock('white-e', 'White E \u00b7 1.5 mm', 1.5, 300/94, [1], 'White / K / Kraft'),
  stock('double-bc', 'Double BC \u00b7 6.5 mm', 6.5, 150, [21,25], 'Kraft / C / liner / B / Kraft'),
  stock('sc240-wk-k-e', 'SC240 + WK.K \u00b7 1.5 mm (temporary)', 1.5, 300/94, [1], 'SC240 / K / WK', true)
]);

// Seeded liner fibres and flute cross-sections adapted from the supplied Carton.tsx.
function materials(renderer, board) {
 T ||= global.THREE;
 const { id:material, waves } = board;
 const canvas=document.createElement('canvas');canvas.width=canvas.height=1024
 const laminate=material==='sc240-wk-k-e'
 const kraft=material==='kraft-b'||material==='double-bc'
 const ctx=canvas.getContext('2d')
 ctx.fillStyle=laminate?'#fcfcfc':kraft?'#e0bb95':material==='white-e'?'#faf8ec':'#ac7849'
 ctx.fillRect(0,0,1024,1024)
 // Stable paper mottling and fibres at several scales, shared across folds.
 let seed=113
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 for(const n of [16,64,256,1024]){
   const layer=document.createElement('canvas')
   layer.width=layer.height=n
   const paint=layer.getContext('2d'),pixels=paint.createImageData(n,n)
   for(let i=0;i<pixels.data.length;i+=4){
     pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=random()*255
     pixels.data[i+3]=255
   }
   paint.putImageData(pixels,0,0)
   ctx.globalCompositeOperation='soft-light'
   ctx.globalAlpha=kraft?(n===1024?.38:n===256?.15:.035):(n===1024?.31:.105)
   ctx.drawImage(layer,0,0,1024,1024)
 }
 ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1
 for(let i=0;i<(laminate?9500:38000);i++){
   ctx.fillStyle=random()<.52?'#ffebc540':'#52301d29'
   ctx.setTransform(1,0,0,1,random()*1024,random()*1024)
   ctx.rotate(random()*Math.PI)
   ctx.fillRect(0,0,1+random()*7,.35+random()*.7)
 }
 if(kraft){
   // Scattered short pulp flecks in the matte liner, in the existing 135 mm tile.
   for(let i=0;i<10500;i++){
     ctx.setTransform(1,0,0,1,random()*1024,random()*1024)
     ctx.rotate(random()*Math.PI)
     ctx.fillStyle=random()<.7?'#67432e45':'#fff2d677'
     ctx.fillRect(0,0,1.2+random()**3*5,.5+random()*1.3)
   }
   ctx.resetTransform()
 }
 const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace
 texture.wrapS=texture.wrapT=T.RepeatWrapping
 texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())
 const paper=new T.MeshStandardMaterial({map:texture,bumpMap:texture,bumpScale:kraft?.085:.17,roughness:.97})
 if(kraft){
   paper.emissiveMap=texture
   paper.emissive.setHex(0xffffff)
   paper.emissiveIntensity=.12
 }
 const inside=paper.clone()
 inside.emissiveIntensity=kraft?.035:1
 inside.color.set(material==='white-e'?'#bd9163':'#e5d6c4')
 if(material==='white-e'){
   // Neutral white outer liner with diffuse fill, independent of the kraft interior.
   paper.toneMapped=false
   paper.color.setRGB(.34,.35,.39)
   paper.emissiveMap=texture
   paper.emissive.setRGB(.68,.70,.79)
 }

 if(laminate){
   // SC print face and WK liner share the E pitch but have different finishes.
   paper.toneMapped=inside.toneMapped=false
   paper.color.setScalar(.34)
   paper.emissiveMap=texture
   paper.emissive.setScalar(.69)
   paper.roughness=.68
   paper.bumpScale=.025
   inside.color.setRGB(.54,.53,.51)
   inside.emissiveMap=texture
   inside.emissive.setRGB(.49,.485,.47)
   inside.bumpScale=.13
 }
 const doubleWall=material==='double-bc'

 const edge=document.createElement('canvas')
 edge.width=doubleWall?4096:256;edge.height=128
 const cut=edge.getContext('2d')
 cut.fillStyle='#edc492';cut.fillRect(0,0,edge.width,128)
 const layers=doubleWall?[0,72,128]:[0,128]
 for(let i=1;i<layers.length;i++){
   const top=layers[i-1]+(i===1?13:5),bottom=layers[i]-(i===layers.length-1?13:5)
   const shade=cut.createLinearGradient(0,top,0,bottom)
   shade.addColorStop(0,'#281609');shade.addColorStop(.5,'#59371f');shade.addColorStop(1,'#291608')
   cut.fillStyle=shade;cut.fillRect(0,top,edge.width,bottom-top)
   cut.beginPath()
   for(let x=0;x<=edge.width;x++){
     const y=(top+bottom)/2+(bottom-top)*.48*Math.cos(x*Math.PI*2*waves[i-1]/edge.width)
     cut.lineTo(x,y)
   }
   cut.strokeStyle='#dfae78';cut.lineWidth=doubleWall?5:12;cut.stroke()
 }
 if(material==='white-e'){cut.fillStyle='#fff9ec';cut.fillRect(0,0,edge.width,10)}
 if(laminate){
   // CanvasTexture flips Y. Exterior -Z is the lower edge of the canvas.
   cut.fillStyle='#faf9f5';cut.fillRect(0,0,edge.width,13)
   cut.fillStyle='#aaa8a4';cut.fillRect(0,115,edge.width,8)
   cut.fillStyle='#fff';cut.fillRect(0,123,edge.width,5)
 }
 const flute=new T.CanvasTexture(edge)
 flute.colorSpace=T.SRGBColorSpace;flute.wrapS=T.RepeatWrapping
 flute.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())
 const rim=new T.MeshBasicMaterial({map:flute})


 const hidden = new T.MeshBasicMaterial({visible:false});
 const list = [paper,inside,rim,hidden];
 return {list, dispose() {
   list.forEach(m => m.dispose());
   texture.dispose(); flute.dispose();
 }};
}

// Capture flat coordinates before articulation. Only surface 0 may receive exterior artwork.
function bindFaces(mesh, panel, contract, board, center, fluteAxis, shoulder) {
 const geo = mesh.geometry, {position:p,uv} = geo.attributes;
 const design = new T.Float32BufferAttribute(new Float32Array(p.count*2),2);
 const folds = contract.folds.filter(f=>f.childId===panel.id || f.parentId===panel.id);
 const bounds=contract.layout.dielineBounds;
 const x0=mesh.position.x+center.x, y0=center.y-mesh.position.y;
 const groups=geo.groups.slice();
 geo.clearGroups();
 const sides=[];
 for(const face of groups) {
   const j=face.start;
   let slot=face.materialIndex;
   if(slot===2) {
     const xs=[j,j+1,j+2].map(k=>x0+p.getX(k)), ys=[j,j+1,j+2].map(k=>y0-p.getY(k));
     const hinge=folds.some(({a,b})=>{
       const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
       if(!len)return false;
       const u=xs.map((x,i)=>((x-a.x)*dx+(ys[i]-a.y)*dy)/len);
       return xs.every((x,i)=>Math.abs((x-a.x)*dy-(ys[i]-a.y)*dx)<.01*len)
         && Math.max(...u)>0 && Math.min(...u)<len;
     });
     if(hinge) slot=0;
     else if(shoulder && Math.max(...ys)-Math.min(...ys)>.001) slot=3;
   }
   for(let k=j;k<j+3;k++) {
     const x=x0+p.getX(k),y=y0-p.getY(k);
     if(face.materialIndex===0)design.setXY(k,(x-bounds.minX)/bounds.width,1-(y-bounds.minY)/bounds.height);
     if(slot>=2) {
       sides.push(k);
       uv.setXY(k,0,p.getZ(k)/board.thickness+.5);
     } else uv.setXY(k,x/135,y/135);
   }
   const last=geo.groups.at(-1);
   if(last && last.materialIndex===slot)last.count+=3;
   else geo.addGroup(j,3,slot);
 }
 geo.setAttribute('artworkUV',design);
 const shoulders=geo.groups.filter(g=>g.materialIndex===3);
 // Signed projection across the flutes, in flat sheet mm. Parallel edges sample one phase.
 return function refresh(folded) {
   for(const k of sides)uv.setX(k,((x0+p.getX(k))*fluteAxis.y-(y0-p.getY(k))*fluteAxis.x)/board.repeat);
   for(const group of shoulders)group.materialIndex=folded?3:2;
   uv.needsUpdate=true;
   p.needsUpdate=true;
   geo.computeVertexNormals();geo.computeBoundingBox();geo.computeBoundingSphere();
 };
}
// The assembly adapter already removes crease walls and builds rounded bridges.
// Its indexed cut walls retain flat shape coordinates in source units.
function coatAssembly(model,finish,board){
 const scale=model.scale.x;
 model.traverse(mesh=>{
   if(!mesh.isMesh||mesh.userData.pacvuBrand)return;
   const g=mesh.geometry,bridge=mesh.parent.name==='Physical paper crease surfaces';
   if(!bridge&&!g.userData.physicalPaper)return;
   mesh.material=finish.list;
   if(g.userData.cmeStock===board.id)return;
   const p=g.attributes.position;
   const uv=new T.BufferAttribute(new Float32Array(p.count*2),2);
   for(const group of g.groups){
     if(bridge&&group.materialIndex>=2)group.materialIndex=0;
     for(let i=group.start;i<group.start+group.count;i++){
       const k=g.index?g.index.getX(i):i;
       const x=p.getX(k)*scale,y=p.getY(k)*scale;
       if(group.materialIndex===2)uv.setXY(k,x/board.repeat,p.getZ(k)*scale/board.thickness+.5);
       else uv.setXY(k,x/135,-y/135);
     }
   }
   if(g.attributes.uv)g.setAttribute('artworkUV',g.attributes.uv);
   g.setAttribute('uv',uv);
   g.userData.cmeStock=board.id;
 });
}
global.PacVuCME=Object.freeze({library,materials,bindFaces,coatAssembly});
})(window);
