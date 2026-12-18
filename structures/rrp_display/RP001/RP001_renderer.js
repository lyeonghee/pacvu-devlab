(function(root){
'use strict';
const {getLayout,normalize}=root.RP001_Layout,shared=root.PacVuSourceMailerCommon;
function buildDXF(input){
  const l=getLayout(input),rows=root.PacVuDXFR12.createRows(['CUT','FOLD','BLEED']);
  function line(a,b,layer){
    rows.push('0','LINE','8',layer,'10',String(a.x),'20',String(-a.y),'30','0','11',String(b.x),'21',String(-b.y),'31','0');
  }
  function trace(d,layer){
    const ps=root.T001_flattenPathD(d);
    for(let i=1;i<ps.length;i++)line(ps[i-1],ps[i],layer);
    if(ps.length && (ps[0].x!==ps.at(-1).x||ps[0].y!==ps.at(-1).y))line(ps.at(-1),ps[0],layer);
  }
  l.cut.forEach(p=>trace(p.d,'CUT'));
  l.fold.forEach(f=>line(f.a,f.b,'FOLD'));
  l.bleed.forEach(d=>trace(d,'BLEED'));
  return root.PacVuDXFR12.finish(rows);
}
root.PacVuRP001=Object.freeze({
  id:'RP001',spec:root.RP001_SPEC,normalize,getLayout,buildDXF,
  renderSVG:(input,state)=>shared.renderSVG(getLayout(input),state),
  buildExportSVG:input=>shared.buildExportSVG(getLayout(input)),
  getContract:input=>shared.getContract(getLayout(input))
});
})(window);
