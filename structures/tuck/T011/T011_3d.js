// Local T011 assembly. All regions derive from the normalized 2D cut and crease axes.
(() => {
  const common = window.PacVuSourceMailerCommon;
  function getLayout(config) {
    const sheet = T011.layout(config);
    const { W,D,H } = config, L=W+2*D, R=L+W;
    const fold=sheet.fold.map(([x,y,u,v],i)=>({id:'crease'+i,a:{x,y},b:{x:u,y:v}}));
    const panels=[],relations=[];
    const unit=10000;
    const point=(x,y)=>({X:Math.round(x*unit),Y:Math.round(y*unit)});
    const perimeter=T001_flattenPathD(sheet.cut).map(p=>point(p.x,p.y));
    // Close only the outer loop. The last segment continues up the shared slit.
    perimeter.pop();
    function panel(id,x,y,u,v) {
      const clip=new ClipperLib.Clipper(), result=[];
      clip.AddPath(perimeter,ClipperLib.PolyType.ptSubject,true);
      clip.AddPath([point(x,y),point(u,y),point(u,v),point(x,v)],ClipperLib.PolyType.ptClip,true);
      clip.Execute(ClipperLib.ClipType.ctIntersection,result);
      const ring=result.sort((a,b)=>Math.abs(ClipperLib.Clipper.Area(b))-Math.abs(ClipperLib.Clipper.Area(a)))[0];
      if(!ring) throw Error('Missing T011 panel: '+id);
      const points=ring.map(p=>({x:p.X/unit,y:p.Y/unit}));
      panels.push({id,points,bounds:common.bounds(points)});
    }
    const {minY,maxY,maxX}=sheet.bounds;
    panel('left',0,0,D,H);
    panel('front',D,0,D+W,H);
    panel('right',D+W,0,L,H);
    panel('back',L,0,R,H);
    panel('glue',R,0,maxX,H);
    panel('top',D,-D,D+W,0);
    panel('upperTab',D,minY,D+W,-D);
    panel('bottom',L,H,R,H+D);
    panel('lowerTab',L,H+D,R,maxY);
    for(const [side,x] of [['left',0],['right',D+W]]){
      panel(side+'Upper',x,minY,x+D,0);
      panel(side+'Lower',x,H,x+D,maxY);
    }
    function join(parent,child,index,start,end,angle=90){
      const f=fold[index], b=panels.find(p=>p.id===child).bounds;
      const axis=f.a.y===f.b.y ? {a:{x:b.minX,y:f.a.y},b:{x:b.maxX,y:f.a.y}} : {a:f.a,b:f.b};
      relations.push({id:'hinge-'+child,parent,child,axis,foldIds:[f.id],stage:[start,end],angle});
    }
    join('front','right',3,0,.28);
    join('right','back',4,.10,.39);
    join('back','glue',5,0,.16,92);
    join('front','left',2,.21,.46);
    for(const side of ['left','right']){
      join(side,side+'Upper',0,.47,.65,91);
      join(side,side+'Lower',side==='left'?6:7,.47,.65,91);
    }
    join('front','top',0,.64,.92);
    join('top','upperTab',1,.54,.79,92);
    join('back','bottom',7,.64,.92);
    join('bottom','lowerTab',8,.54,.79,92);
    return {meta:{id:'T011',source:'Anatomy 006.eps'},config,panels,relations,fold,
      rootPanelIds:['front'],cut:[{id:'outline',d:sheet.cut}],cutLines:[],slots:[],holes:[],cutRects:[],
      outline:{maxGapMm:0},presentation:{stand:{angle:Math.PI/2,height:H}}};
  }
  const api={id:'T011',spec:{name:'T011 · Reverse Tuck End'},getLayout,
    getContract:config=>common.getContract(getLayout(config))};
  const viewer=window.PacVuSourceMailer3D;
  window.PacVuT0113D=viewer.create({...api,buildModel(config){
    const assembly=viewer.buildModel(api,config);
    // Shared by the panels of this box only. Hide kraft seams as the box closes.
    const [outside,inside,edge]=assembly.panels.get('front').material;
    const kraft=inside.color.clone(),section=edge.color.clone(),pose=assembly.pose;
    assembly.pose=t=>{
      pose(t);
      const closed=window.THREE.MathUtils.smoothstep(t,.92,1);
      inside.color.copy(kraft).lerp(outside.color,closed);
      edge.color.copy(section).lerp(outside.color,closed);
    };
    return assembly;
  }});
})();