// In a browser on DevLab, evaluate runR001CMEChecks(index) for one stock at a time.
// No template or production geometry is modified.
function runR001CMEChecks(index) {
 const board=PacVuCME.library[index], T=THREE;
 const dims=[[320,240,180],[320,200,180],[285,170,120],[150,150,100]];
 const results=[];
 for(const [W,D,H] of dims) {
   const rig=PacVuR001CME.build({W,D,H},board,[]);
   const {meshes,joints,root}=rig;
   const check=(ok,msg)=>{if(!ok)throw Error([board.id,W,D,H,msg])};
   check(meshes.size===13 && joints.size===12,'contract');
   const boxes=new Map(),snapshots=[],v=new T.Vector3();
   let maxDrift=0,maxThicknessError=0,coreHits=0;
   const samples=Array.from(meshes.values(),m=>({mesh:m,inverse:new T.Matrix4(),box:new T.Box3()}));
   function sample(i,reverse) {
     rig.pose(i/100);
     const coords=[];
     for(const entry of samples) {
       const m=entry.mesh, geo=m.geometry, {position:p,uv,artworkUV}=geo.attributes;
       const thickness=geo.boundingBox.max.z-geo.boundingBox.min.z;
       maxThicknessError=Math.max(maxThicknessError,Math.abs(thickness-board.thickness));
       check(geo.groups.reduce((n,g)=>n+g.count,0)===p.count,'missing faces');
       for(let k=0;k<p.count;k++) {
         v.fromBufferAttribute(p,k).applyMatrix4(m.matrixWorld);
         check(Number.isFinite(v.x+v.y+v.z+uv.getX(k)+uv.getY(k)+artworkUV.getX(k)+artworkUV.getY(k)),'nonfinite');
         coords.push(v.x,v.y,v.z);
       }
       entry.inverse.copy(m.matrixWorld).invert();
       entry.box.copy(geo.boundingBox).applyMatrix4(m.matrixWorld);
       boxes.set(m.name,entry.box);
     }
     if(reverse){
       for(let k=0;k<coords.length;k++)maxDrift=Math.max(maxDrift,Math.abs(coords[k]-snapshots[i][k]));
       return;
     }
     snapshots.push(coords);
     // Probe interior vertices against the central 70% of each other panel, excluding edge bevels.
     for(const a of samples)for(const b of samples) {
       if(a===b||!a.box.intersectsBox(b.box))continue;
       const g=b.mesh.geometry.boundingBox, c=g.getCenter(new T.Vector3()),h=g.getSize(new T.Vector3()).multiplyScalar(.35);
       const mat=new T.Matrix4().multiplyMatrices(b.inverse,a.mesh.matrixWorld);
       const p=a.mesh.geometry.attributes.position;
       for(let k=0;k<p.count;k++){
         v.fromBufferAttribute(p,k).applyMatrix4(mat).sub(c);
         if(Math.abs(v.x)<h.x&&Math.abs(v.y)<h.y&&Math.abs(v.z)<h.z){coreHits++;break}
       }
     }
     for(const [id,{hinge,range,angle}] of joints) {
       const t=T.MathUtils.clamp((i/100-range[0])/(range[1]-range[0]),0,1);
       check(Math.abs(hinge.quaternion.angleTo(new T.Quaternion())-Math.abs(angle)*t*t*(3-2*t))<1e-6,id+' hinge');
     }
   }
   for(let k=0;k<=100;k++)sample(k,false);
   const box=id=>boxes.get(id);
   const gaps=[
     box('glue').min.x-box('sideR').max.x,
     box('topFront').min.y-box('topBack').max.y,
     box('bottomFront').min.y-box('bottomBack').max.y
   ];
   for(const side of ['L','R']){
     for(const end of ['Front','Back']){
       gaps.push(box('top'+end).min.z-box('topSide'+side).max.z,
         box('bottomSide'+side).min.z-box('bottom'+end).max.z);
     }
     gaps.push(box('glue').min.z-box('bottomSide'+side).max.z,
       box('topSide'+side).min.z-box('glue').max.z);
   }
   const minGap=Math.min(...gaps);
   for(let k=100;k>=0;k--)sample(k,true);
   check(minGap>=-1e-5 && coreHits===0,'clearance');
   check(maxDrift<1e-5 && maxThicknessError<1e-5,'drift or thickness');
   results.push({W,D,H,states:101,minGap:+minGap.toFixed(5),coreHits,maxDrift,maxThicknessError});
   rig.dispose();
 }
 return results;
}