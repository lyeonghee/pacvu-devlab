// R001 adapter. All panel contours, axes and ranges come from the approved master.
(function(global) {
'use strict';
const T=global.THREE, V=global.PacVu3DViewer, CME=global.PacVuCME;
const fluteAxis=Object.freeze({x:0,y:1}); // Along H on the flat dieline.
function phase(p,[a,b]) {
 const t=T.MathUtils.clamp((p-a)/(b-a),0,1);
 return t*t*(3-2*t);
}
function build(input,board,materials,code='R001') {
 if(input.__code || input.__layout || !CME.library.includes(board))throw Error('Expected R001 dimensions and a CME stock');
 const {W,D,H}=input;
 const contract=code==='R001'?global.R001_3D_MASTER.buildContract({W,D,H})
   :global.PacVu3DContractShippingMapping.build(code,input,global);
 const {layout,panels,folds}=contract, s=layout.spec,b=layout.dielineBounds;
 const center={x:b.minX+b.width/2,y:b.minY+b.height/2};
 const point=p=>new T.Vector3(p.x-center.x,center.y-p.y,0);
 const root=new T.Group(),stand=new T.Group(),sheet=new T.Group();
 root.name=code;root.add(stand);stand.add(sheet);
 stand.position.copy(point({x:s.xFrontL,y:s.yFoldBot}));
 sheet.position.copy(stand.position).negate();
 const frames=new Map([['front',sheet]]), joints=new Map(),meshes=new Map();
 const t=board.thickness,half=t/2,shift=Math.max(0,t+.04-(s.arcR??0)),seam=t+.04;
 // R003 and R004 end at the seam, without the R001 free-edge inset.
 const edgeInset=['R003','R004'].includes(code)?0:2;
 const updates=[];
 for (const panel of panels) {
   const vertices=panel.polygon.map(point);
   const mid=new T.Box3().setFromPoints(vertices).getCenter(new T.Vector3());
   const shape=new T.Shape(vertices.map(v=>new T.Vector2(v.x-mid.x,v.y-mid.y)));
   for(const hole of panel.holes||[]){
     const c=point({x:hole.cx,y:hole.cy}).sub(mid);
     const r=hole.radius,w=hole.width/2-r,h=hole.height/2-r;
     const path=new T.Path();
     for(const [i,[dx,dy]] of [[1,1],[-1,1],[-1,-1],[1,-1]].entries()){
       path.absarc(c.x+w*dx,c.y+h*dy,r,i*Math.PI/2,(i+1)*Math.PI/2,false);
     }
     path.closePath();
     shape.holes.push(path);
   }
   const geo=new T.ExtrudeGeometry(shape,{depth:t,bevelEnabled:false});
   geo.translate(0,0,-half);
   V.assignBoardFaceMaterials(geo,t,'interior');
   const mesh=new T.Mesh(geo,materials);
   mesh.position.copy(mid);mesh.name=panel.id;mesh.castShadow=mesh.receiveShadow=true;
   meshes.set(panel.id,mesh);
   const id=panel.id, minor=id.includes('Side');
   const refresh=CME.bindFaces(mesh,panel,contract,board,center,fluteAxis,minor);
   const pos=geo.attributes.position,flat=pos.array.slice();
   geo.computeBoundingBox();
   const box=geo.boundingBox.clone(),size=box.getSize(new T.Vector3());
   const side=id==='sideL'||id==='sideR',top=id.startsWith('top'),flap=top||id.startsWith('bottom');
   // Shinpung R001 seam and flap clearances. Always restart from the flat stock.
   updates.push(m=>{
     for(let i=0;i<pos.count;i++){
       const x=flat[i*3],y=flat[i*3+1],z=Math.sign(flat[i*3+2])*half
       let left=0,right=0,up=0,down=0
       if(flap){
         const tip=minor?Math.max(shift,size.y-W/2+.12):half*half/D+.06
         const base=z*m[id]
         up=top?tip:base;down=top?base:tip
         if(minor){left=half+.06;right=id.endsWith('R')?Math.max(0,half+.06-edgeInset):left}
       }else if(id==='glue'){
         right=z*m.glue
         up=down=shift+half+.06
         left=Math.max(0,size.x-D+half+.1)
       }else{
         left=id==='front'?seam+z*m.glue:z*m[id]
         right=id==='sideR'?Math.max(0,half+.06-edgeInset):z*m[id==='front'?'sideL':side?'back':'sideR']
         const suffix=id[0].toUpperCase()+id.slice(1)
         up=(side?shift:0)+z*m['top'+suffix]
         down=(side?shift:0)+z*m['bottom'+suffix]
       }
       pos.setXYZ(i,x+left-(left+right)*(x-box.min.x)/size.x,y+down-(up+down)*(y-box.min.y)/size.y,z)
     }

     refresh(minor && Math.abs(m[id])>1e-6);
   });
 }
 sheet.add(meshes.get('front'));
 for(const f of folds) {
   const hinge=new T.Group(),frame=new T.Group(),child=meshes.get(f.childId);
   const a=point(f.a),axis=point(f.b).sub(a).normalize();
   const sign=axis.clone().cross(child.position.clone().sub(a)).z>=0?1:-1;
   hinge.name=f.id;hinge.position.copy(a);frame.position.copy(a).negate();
   if(f.childId==='glue')hinge.position.x+=seam;
   if(f.childId.includes('Side'))hinge.position.y+=f.childId.startsWith('top')?-shift:shift;
   frames.get(f.parentId).add(hinge);hinge.add(frame);frame.add(child);
   frames.set(f.childId,frame);
   joints.set(f.childId,{hinge,axis,angle:sign*T.MathUtils.degToRad(f.angle),range:f.range});
 }
 function pose(progress) {
   const m={};
   for(const [id,j] of joints) {
     const angle=j.angle*phase(progress,j.range);
     j.hinge.quaternion.setFromAxisAngle(j.axis,angle);
     m[id]=Math.tan(Math.abs(angle)/2);
   }
   stand.rotation.x=Math.PI/2*phase(progress,[.50,.60]);
   updates.forEach(fn=>fn(m));
   root.updateMatrixWorld(true);
 }
 pose(0);
 return {root,contract,pose,meshes,joints,fluteAxis,dispose(){meshes.forEach(mesh=>mesh.geometry.dispose());}};
}
global.PacVuR001CME=Object.freeze({
  code:'R001',title:'R001 - Standard Shipping Box',build,
  stages:['Flat','Glue','Bottom Side','Bottom Long','Stand','Top Side','Top Long'],
  step:p=>[2,20,34,50,62,76].filter(boundary=>p>=boundary).length
});
global.PacVuShippingCME=code=>Object.freeze({
 ...global.PacVuR001CME,code,title:code+' - Shipping Box',
 build:(input,board,materials)=>build(input,board,materials,code)
});
})(window);
