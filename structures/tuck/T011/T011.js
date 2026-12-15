const T011 = (() => {
 const original = [["M", 288.043, 345.648], ["L", 230.415, 345.648], ["L", 216.182, 292.571], ["L", 71.3191, 292.571], ["L", 57.3338, 344.656], ["L", 0.499786, 344.854], ["L", 0.499786, 78.7761], ["L", 2.13602, 77.2869], ["L", 10.468, 38.447], ["L", 62.6902, 38.447], ["L", 65.8142, 82.9421], ["L", 71.1712, 89.49], ["L", 71.1712, 17.613], ["L", 71.159, 17.613], ["C", 71.159, 17.613, 70.8611, 0.49976, 82.7639, 0.49976], ["L", 205.033, 0.49976], ["C", 205.033, 0.49976, 216.242, 1.09497, 216.242, 17.613], ["L", 216.232, 17.613], ["L", 216.232, 89.3909], ["L", 221.489, 83.637], ["L", 224.464, 38.2981], ["L", 276.141, 38.2981], ["L", 288.043, 78.7761], ["L", 288.043, 89.3909], ["L", 432.717, 89.3909], ["L", 452.594, 98.3201], ["L", 452.594, 284.634], ["L", 432.459, 292.77], ["L", 432.459, 375.411], ["C", 432.459, 375.411, 432.955, 380.47, 426.111, 381.066], ["L", 294.193, 381.066], ["C", 294.193, 381.066, 289.035, 381.76, 288.043, 374.419], ["L", 288.043, 293.067]];
 function map(t,a,b) {
   let i=1;
   while(i<a.length-1 && t>a[i]) i++;
   return b[i-1]+(t-a[i-1])*(b[i]-b[i-1])/(a[i]-a[i-1]);
 }
 function layout({W,D,H}) {
   const R=2*(W+D), L=W+2*D;
   const pt=25.4/72;
   // T002–T004 depth rule, anchored at the right-hand glue crease.
   const glueWidth=PacVuTuckGlue.width(D);
   const x=t=>t>432.459 ? R+(t-432.459)*glueWidth/(452.594-432.459) :
     map(t,[.499786,71.3196,216.182,288.043,432.459],[0,D,D+W,L,R]);
   const y=t=>t<17.8401 ? -D+(t-17.8401)*pt : t>364.135 ? H+D+(t-364.135)*pt :
     map(t,[17.8401,89.3909,292.583,364.135],[-D,0,H,H+D]);
   const commands=original.map(([op,...coords])=>op+' '+coords.map((v,i)=>T001_num(i%2?y(v):x(v))).join(' '));
   const cut=commands.join(' ');
   // Only the exterior is offset. The shared cut ends inside the perimeter.
   const outline=commands.slice(0,-1).join(' ')+' L '+L+' '+T001_num(y(345.648))+' Z';
   // Mirror T001's glue exclusion for the right-hand flap.
   const reflect=({x,y})=>({x:-x,y});
   // The shared offsetter uses 0.25 coordinate units of arc tolerance.
   // Work at 100x to limit chord error to 0.0025 mm, then return to mm.
   const precision=100;
   const perimeter=T001_flattenPathD(outline.replace(/-?\d+(?:\.\d+)?/g,n=>Number(n)*precision));
   const offset=T001_offsetPolygonWithClipper(perimeter,T001_BLEED_OFFSET*precision)
     .map(p=>({x:p.x/precision,y:p.y/precision}));
   const bleed=T001_polygonToPath(T001_clipPolygonAtMinX(offset.map(reflect),-R-T001_BLEED_OFFSET).map(reflect));
   const fold=[[0,0,L,0],[D,-D,D+W,-D],...[D,D+W,L,R].map(a=>[a,0,a,H]),[0,H,D,H],[D+W,H,R,H],[L,H+D,R,H+D]];
   const glue='M '+R+' 0 L '+x(452.594)+' '+y(98.3201)+' L '+x(452.594)+' '+y(284.634)+' L '+R+' '+H+' Z';
   const bounds=T001_polygonBounds(T001_flattenPathD(cut));
   bounds.width=bounds.maxX-bounds.minX;
   bounds.height=bounds.maxY-bounds.minY;
   const bleedBounds=T001_boundsFromElements(['<path d="'+bleed+'"/>']);
   const labels=['Side(L)','Front','Side(R)','Back','Glue'].map((name,i)=>({name,x:[D/2,D+W*.34,W+1.5*D,L+W/2,(R+x(452.594))/2][i],y:i===1?H*.36:H/2,panelWidth:[D,W,D,W,x(452.594)-R][i],panelHeight:H}));
   labels.push({name:'Top',x:D+W/2,y:-D/2},{name:'Bottom',x:L+W/2,y:H+D/2});
   return {cut,fold,glue,bleed,labels,bounds,dielineBounds:bounds,bleedBounds,renderBounds:bleedBounds,grid:{xFrontL:D,xFrontR:D+W,xSideLR:L,yBodyTop:0,yBodyBottom:H}};
 }
 function render(c,s,l){
   const v=T001_masterVisualStyle(l),o=T001_overallVisualStyle(l),b=l.bleedBounds;
   const box=[b.minX-80,b.minY-80,b.width+160,b.height+160];
   return `<svg id="mainSvg" xmlns="http://www.w3.org/2000/svg" viewBox="${box.join(' ')}" width="100%" height="100%">
   <defs>${T001_arrowMarkerDef(T001_internalDimensionStyle().arrowMarkerSize,'internal-dimension-arrow','userSpaceOnUse')+T001_overallArrowMarkerDefs(o.arrowMarkerSize)+T001_watermarkDef(v)+T001_styleBlock()}</defs>
   <g id="viewportGroup">
   <g id="layer-fill"><path class="cut-area" d="${l.bleed}"/></g>
   <g id="layer-glue-fill">
     <defs><pattern id="t011-glue" width="2" height="2" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="2" height="2" fill="#f4f4f4"/><path d="M0 0V2" stroke="#ababab" stroke-width=".4"/></pattern></defs>
     <path d="${l.glue}" fill="url(#t011-glue)"/>
   </g>
   ${s.showBleed?'<g id="layer-bleed"><path class="bleed" d="'+l.bleed+'"/></g>':''}
   <g id="layer-cut"><path class="cut-fill" d="${l.cut}"/></g>
   ${s.showFolds?'<g id="layer-fold">'+l.fold.map(([x,y,u,w])=>'<path class="fold" d="M '+x+' '+y+' L '+u+' '+w+'"/>').join('')+'</g>':''}
   ${s.showLabels?T001_buildLabelLayer(l,v).replace('>Glue</text>', ' transform="rotate(-90 '+T001_num(l.labels[4].x)+' '+T001_num(l.labels[4].y)+')">Glue</text>'):''}
   ${s.showDims?T001_buildAdaptiveDimensionLayer(c,l.grid,v)+T001_buildOverallDimensionLayer(l,o,true):''}
   <rect x="-5000" y="-5000" width="10000" height="10000" fill="url(#wm)" pointer-events="none"/>
   </g></svg>`;
 }
 function exportLayout(config) {
   const l=layout(config), b=l.bleedBounds;
   const edge=Math.max(l.bounds.maxX,b.maxX);
   const path=d=>'<path d="'+d+'"/>';
   return {
     renderBounds:{...b,maxX:edge,width:edge-b.minX},
     cutElements:[path(l.cut)],bleedElement:path(l.bleed),
     foldElements:l.fold.map(([x,y,u,v])=>path('M '+x+' '+y+' L '+u+' '+v))
   };
 }
 return {layout,render,exportLayout};
})();