(function(root){
'use strict';
const spec=root.RP001_SPEC, common=root.PacVuSourceMailerCommon;
function normalize(input={}) {
  const {W,D,H}={...spec.defaults,...input};
  return {W:+W,D:+D,H:+H};
}
function getLayout(input){
  const config=normalize(input), {W,D,H}=config;
  const xs=[99.2,924.1,1621.4,2446.3,3141.6], widths=[W,D,W,D-spec.seamAllowance];
  const x0=[0,W,W+D,2*W+D,2*W+2*D-spec.seamAllowance];
  function point(x,y){
    let i=0;
    while(i<3 && x>xs[i+1]) i++;
    const u=x<xs[0]?(x-xs[0])*25.4/72:x0[i]+(x-xs[i])*widths[i]/(xs[i+1]-xs[i]);
    const v=y<=879.4?(y-264.3)*H/615.1:H+(y-879.4)*D/697.4;
    return {x:+u.toFixed(5),y:+v.toFixed(5)};
  }
  const xy=p=>p.x+' '+p.y;
  let cursor=point(3141.6,879.4);
  const start=cursor,runs={};
  let outlinePath='M '+xy(start);
  for(const [id,segments] of Object.entries(spec.runs)){
    let commands='';
    const first=cursor;
    for(const segment of segments){
      commands+=segment.length===6?' C':' L';
      for(let i=0;i<segment.length;i+=2){
        cursor=point(segment[i],segment[i+1]);
        commands+=' '+xy(cursor);
      }
    }
    outlinePath+=commands;
    runs[id]={first,last:cursor,points:root.T001_flattenPathD('M '+xy(first)+commands)};
  }
  const points=root.T001_flattenPathD(outlinePath);
  const cut=[{id:'outer',d:outlinePath+' Z'}];
  const fold=[],panels=[],relations=[];
  function panel(id,label,vertices){
    const pts=vertices.filter((p,i)=>!i||xy(p)!==xy(vertices[i-1]));
    if(xy(pts[0])===xy(pts.at(-1)))pts.pop();
    panels.push({id,label,points:pts,bounds:common.bounds(pts)});
  }
  function hinge(parent,child,a,b,stage,angle=90){
    const id='fold-'+child;
    fold.push({id,a,b});
    relations.push({id:'hinge-'+child,parent,child,axis:{a,b},foldIds:[id],stage,angle});
  }
  const r=runs;
  const bottom=x0.map(x=>({x,y:H}));
  const [A,B,C,E,F]=bottom;
  panel('base','Back',[...r.rear.points,B,A]);
  panel('left','Side',[...r.left.points,C,B]);
  panel('front','Front',[...r.front.points,E,C]);
  panel('right','Side',[...r.right.points,E]);
  panel('glue',false,r.glue.points);
  hinge('base','glue',r.rear.first,A,[.02,.15]);
  hinge('base','left',r.left.first,B,[.05,.18]);
  hinge('left','front',r.front.first,C,[.10,.23]);
  hinge('front','right',r.right.first,E,[.15,.28]);
  for(const [name,parent,lo,hi] of [['rear','base',A,B],['front','front',C,E]]){
    const main=r[name+'Bottom'], ear=r[name+'Ear'];
    const pivot=ear.points[2];
    panel(name+'Bottom','Bottom',[lo,hi,pivot,...main.points]);
    panel(name+'Ear',false,ear.points.slice(2));
    hinge(parent,name+'Bottom',lo,hi,name==='rear'?[.48,.55]:[.56,.63],180);
    hinge(name+'Bottom',name+'Ear',pivot,ear.last,name==='rear'?[.34,.40]:[.42,.48],-180);
  }
  for(const [name,lo,hi] of [['left',B,C],['right',E,F]]){
    panel(name+'Bottom','Bottom',[lo,hi,...r[name+'Bottom'].points]);
    hinge(name,name+'Bottom',lo,hi,name==='left'?[.64,.71]:[.72,.79],180);
  }
  // Offset the complete perimeter, including the concave bottom locks.
  const lib=root.ClipperLib,k=10000,offset=new lib.ClipperOffset(2,.01*k),rings=new lib.Paths();
  const ring=points.slice(0,-1).map(p=>({X:Math.round(p.x*k),Y:Math.round(p.y*k)}));
  if(!lib.Clipper.Orientation(ring))ring.reverse();
  offset.AddPath(ring,lib.JoinType.jtRound,lib.EndType.etClosedPolygon);
  offset.Execute(rings,3*k);
  const bleed=rings.map(path=>common.pathD(path.map(p=>({x:p.X/k,y:p.Y/k}))));
  const bleedBounds=common.bounds(bleed.flatMap(d=>root.T001_flattenPathD(d)));
  const dimensions=[
    {axis:'W',a:{x:0,y:H-20},b:{x:W,y:H-20}},
    {axis:'D',horizontal:true,a:{x:W,y:H-20},b:{x:W+D,y:H-20}},
    {axis:'H',a:{x:18,y:0},b:{x:18,y:H}}
  ];
  return {meta:{id:'RP001',source:spec.source},config,bounds:bleedBounds,bleedBounds,
    dielineBounds:common.bounds(points),outline:{points,maxGapMm:0},cut,fold,bleed,dimensions,
    panels,relations,slots:[],holes:[],cutLines:[],cutRects:[],
    presentation:{stand:{angle:Math.PI/2,height:H}}};
}
root.RP001_Layout={normalize,getLayout};
})(window);
