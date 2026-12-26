// The three views share one base input and the same original-size reference.
function RB001_reviewLayout(variant) {
  const W = dimensionVal('baseW',180), D = dimensionVal('baseD',230), H = dimensionVal('panelH',60);
  const {cuts, folds, bleeds} = RB001_geometry(W,D,H);
  const badge = document.getElementById('fixedDimensionsBadge');
  if (badge) {
    badge.hidden = false;
    badge.textContent = '하짝 기준 입력 · 상짝 ' + [W+3,D+3,25].map(v=>PacVuUnits.formatNumber(v)).join(' × ') +
      ' ' + PacVuUnits.getUnit();
  }
  const keys = variant === 'RB001-1' ? ['lid'] : variant === 'RB001-2' ? ['body'] : ['lid', 'body'];
  const height = Math.max(...keys.map(key => cuts[key].sizeMm[1]));
  let left = 0;
  const parts = keys.map(key => {
    const [width, h] = cuts[key].sizeMm;
    const part = {
      key, label: key === 'lid' ? '상짝' : '하짝', x: left, y: (height - h) / 2,
      cut: cuts[key], folds: folds[key].foldLine, bleedPath: bleeds[key].bleedPath,
      dieline: {width, height: h},
      bleed: {minX:-3, minY:-3, maxX:width+3, maxY:h+3, width:width+6, height:h+6}
    };
    left += width + 70;
    return part;
  });
  const bounds = {minX:-8, minY:-55, width:left-70+130, height:height+95};
  const host = document.getElementById('svgHost').getBoundingClientRect();
  const panel = document.getElementById('pacvuInfoPanel')?.getBoundingClientRect();
  if (panel && panel.width && panel.width < host.width * 0.6) {
    const gutter = Math.max(0, panel.right - host.left);
    const reserve = bounds.width * gutter / (host.width - gutter);
    bounds.minX -= reserve;
    bounds.width += reserve;
  }
  return {parts, engineKey:'rb001', bounds,
    dielineBounds:parts[0].dieline, bleedBounds:parts[0].bleed};
}

function RB001_renderSVG(layout, view) {
  const visual = T001_masterVisualStyle({bounds: layout.bounds});
  const groups = layout.parts.map(part => {
    const {key, cut, bleedPath, folds, dieline} = part;
    const fold = folds.map(([,x,y,u,v]) => 'M'+x+' '+y+'L'+u+' '+v).join('');
    let svg = '<g id="rb001-'+key+'" transform="translate('+part.x+' '+part.y+')">';
    svg += '<path class="cut-area" d="'+bleedPath+'"/>';
    if (view.showBleed) svg += '<path class="bleed" d="'+bleedPath+'"/>';
    if (view.showFolds) svg += '<path class="fold" d="'+fold+'"/>';
    if (view.showCut) svg += '<path class="cut-fill" d="'+cut.cutPath+'"/>';
    if (view.showLabels) svg += '<text class="label" text-anchor="middle" font-size="'+visual.dimensionFontSize+'" x="'+dieline.width/2+'" y="'+(dieline.height+19)+'">'+part.label+'</text>';
    return svg+'</g>';
  });
  return '<svg id="mainSvg" xmlns="http://www.w3.org/2000/svg" width="100%" height="100%"><defs>'+
    T001_styleBlock()+T001_arrowMarkerDef(T001_internalDimensionStyle().arrowMarkerSize,
      'internal-dimension-arrow','userSpaceOnUse')+'</defs><g id="viewportGroup">'+groups.join('')+
    (view.showDims ? RB001_internalDimensions(layout.parts) : '')+
    (view.showDims ? '<g id="layer-overall-dimensions"></g>' : '')+'</g></svg>';
}

// Use T001's own marker units and stroke at the same fitted screen scale.
// Only annotation coordinates change. Length labels stay in part millimetres.
function RB001_fitOverall(svg, layout, master, ratio) {
  const layer = svg.querySelector('#layer-overall-dimensions');
  if (!layer) return;
  const style = T001_overallVisualStyle(master);
  layer.setAttribute('transform', 'scale('+ratio+')');
  layer.innerHTML = '<defs>'+T001_overallArrowMarkerDefs(style.arrowMarkerSize)+'</defs>'+
    layout.parts.map(({key,x,y,bleed}) => {
      const bleedBounds = {...bleed,
        minX:(x+bleed.minX)/ratio, maxX:(x+bleed.maxX)/ratio,
        minY:(y+bleed.minY)/ratio, maxY:(y+bleed.maxY)/ratio};
      return T001_buildOverallDimensionLayer({bleedBounds},style,true)
        .replace('id="layer-overall-dimensions"', 'data-overall-owner="'+key+'"');
    }).join('');
}

// Measure the flat panels only. Source IDs refer to the approved fold geometry.
function RB001_internalDimensions(parts) {
  const style = T001_internalDimensionStyle();
  const groups = parts.map(({key, x, y, folds}) => {
    const edge = (id, n = 0) => folds.filter(row => row[0] === id)[n];
    const spans = [];
    const horizontal = (a,b,at,axis) => spans.push([a,at,b,at,axis]);
    const vertical = (a,b,at,axis) => spans.push([at,a,at,b,axis]);
    const lid = key === 'lid';
    const [,left,,right] = edge(lid ? 162 : 58);
    const top = lid ? edge(162)[2] : edge(58,2)[2];
    const bottom = lid ? edge(162,2)[2] : edge(51)[2];
    const at = fraction => top + fraction*(bottom-top);
    horizontal(left,right,at(0.79),'W');
    vertical(top,bottom,left+0.16*(right-left),'D');
    if (lid) {
      horizontal(right,edge(165,1)[1],at(0.29),'H');
      horizontal(edge(191)[1],edge(168,1)[1],at(0.37));
      horizontal(0,edge(191)[1],at(0.61));
    } else {
      horizontal(edge(62)[1],edge(62,1)[1],at(0.28),'H');
      horizontal(edge(158)[1],edge(158)[3],(edge(158)[2]+edge(159)[2])/2);
      vertical(edge(63)[2],edge(63,2)[2],(edge(63)[1]+edge(63)[3])/2);
      horizontal(edge(78)[1],edge(78)[3],at(0.41));
      vertical(edge(59,1)[2],edge(160)[2],left+0.30*(right-left));
      horizontal(0,edge(78)[1],at(0.65));
    }
    return '<g data-part="'+key+'">'+spans.map(([a,b,c,d,axis]) => {
      const value = Math.round(Math.hypot(c-a,d-b)*100)/100;
      const label = axis ? T001_formatDimension(axis,value) : T001_formatLength(value);
      const attrs = 'data-screen-dimension="1" data-anchor-x="'+(x+(a+c)/2)+
        '" data-anchor-y="'+(y+(b+d)/2)+'" data-offset-axis="'+(a===c?'x':'y')+'"';
      return S001_dimensionLine(x+a,y+b,x+c,y+d,label,{
        fontSize:style.dimensionFontSize, strokeWidth:style.dimensionLineStroke,
        textOffset:style.dimensionTextOffset
      }).replace(/url\(#arrow\)/g,'url(#internal-dimension-arrow)').replace('<text ', '<text '+attrs+' ');
    }).join('')+'</g>';
  });
  return '<g id="layer-dimensions">'+groups.join('')+'</g>';
}
