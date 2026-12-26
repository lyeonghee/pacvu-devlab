// Original AI anchors. Move rigid features with their panel, never scale the tabs or arcs.
function RB001_geometry(W, D, H) {
  const dw = W - 180, dd = D - 230, dh = H - 60;
  const cuts = RB001_getReview2(), folds = RB001_getFoldLines();
  const bleeds = RB001_getBleedPaths();
  if (!dw && !dd && !dh) return {cuts,folds,bleeds};

  for (const key of ['lid','body']) {
    const cut = cuts[key], lid = key === 'lid';
    const [width,height] = cut.sizeMm;
    // Each side of the base has an H wall and an H-2 return. The 10 mm rim
    // between them translates intact. The lid keeps its original 25 mm walls.
    const dx = dw + (lid ? 0 : 4*dh), dy = dd + (lid ? 0 : 4*dh);
    function shift(v, size, delta, total, id, vertical) {
      const far = v > size/2;
      if (lid) return v + (far ? delta : 0);
      const inset = far ? size-v : v;
      // Wing slots stay with the free end. The inner end follows the rim.
      const wing = id >= 65 && id <= 72;
      let walls;
      if (wing && vertical) walls = inset < 72 ? 0 : 2;
      else if (wing) walls = inset < (far ? 25 : 45) ? 0 : 1;
      else walls = inset < 40 ? 0 : inset < 110 ? 1 : 2;
      return v + (far ? total-walls*dh : walls*dh);
    }
    const X = (v,id) => shift(v,width,dw,dx,id,false);
    const Y = (v,id) => shift(v,height,dd,dy,id,true);
    cut.sizeMm = [width+dx,height+dy];
    cut.cutPath = cut.cutPath.split('\n').map((path,i) => {
      const id = cut.sourceIds[i];
      return path.replace(/([\d.]+) ([\d.]+)/g, (_,x,y) =>
        X(+x,id).toFixed(7)+' '+Y(+y,id).toFixed(7));
    }).join('\n');
    folds[key].foldLine = folds[key].foldLine.map(([id,x,y,u,v]) =>
      [id,X(x,id),Y(y,id),X(u,id),Y(v,id)]);
    if (!lid || dw || dd) bleeds[key].bleedPath = RB001_offset(cut);
  }
  return {cuts,folds,bleeds};
}

function RB001_offset(cut) {
  const outline = [];
  cut.cutPath.split('\n').forEach((path,i) => {
    // The first segment of each of these paths is an open slit.
    if ([66,68,70,72].includes(cut.sourceIds[i])) path = path.replace(/^M[^L]+L/, 'M');
    outline.push('<path d="'+path+'"/>');
  });
  const parsed = T001_parseAbsolutePath(T001_buildCutFillPath(outline));
  const scale = 100000, points = [];
  function add(p) {
    points.push({X:Math.round(p.x*scale),Y:Math.round(p.y*scale)});
  }
  add(parsed.start);
  for (const s of parsed.segments) {
    if (s.type === 'C') {
      for (let i=1;i<96;i++) add(T001_cubicPoint(s.from,s.c1,s.c2,s.to,i/96));
    }
    add(s.to);
  }
  const C = window.ClipperLib || window.RB001Clipper;
  const offset = new C.ClipperOffset(2,0.0001*scale), paths = [];
  offset.AddPath(points,C.JoinType.jtRound,C.EndType.etClosedPolygon);
  offset.Execute(paths,3*scale);
  if (paths.length !== 1) throw new Error('RB001 bleed contour');
  return 'M'+paths[0].map(p=>p.X/scale+' '+p.Y/scale).join('L')+'Z';
}
