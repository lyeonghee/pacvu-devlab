(function (root) {
  'use strict';
  const MM = 25.4 / 72;
  const common = root.PacVuSourceMailerCommon;
  const flatten = d => root.T001_flattenPathD(d);
  const pathD = points => common.pathD(points);

  function normalize(input = {}) {
    const config = { ...root.M006_SPEC.defaults };
    for (const key of ['W', 'D', 'H']) {
      if (input[key] !== undefined) config[key] = Number(input[key]);
      if (!Number.isFinite(config[key]) || config[key] <= 0) throw Error('M006 invalid ' + key);
    }
    // Reject collapsed source panels, rather than silently changing the lock count.
    if (config.W <= 80 || config.D <= 65 || config.H <= 10) {
      throw Error('M006 dimensions collapse the source lock/pad geometry (W > 80, D > 65, H > 10 required).');
    }
    return config;
  }

  function mapperFor(part, config) {
    const dw = config.W - 226, dd = config.D - 133, dh = config.H - 57;
    const offset = part === 'pad' ? (1982.8 - 554.3) * MM + dw + 2 * dh : 0;
    function x(v) {
      if (part === 'pad') {
        if (v < 1982.8) return offset + (v-1982.8)*MM*config.H/57;
        if (v > 2583.7) return offset + 600.9*MM + dw + (v-2583.7)*MM*config.H/57;
        return offset + (v - 1982.8) * MM + dw * (v - 1982.8) / 600.9;
      }
      const left = 554.3, right = 1194.9;
      if (v < left) return (v - left) * MM + (v < 378.5 ? -dh + (v - 378.5) * MM * dh / 57 : v <= 392.7 ? -dh : (v - left) / (392.7 - left) * -dh);
      if (v > right) return (v - left) * MM + dw + (v > 1370.7 ? dh + (v - 1370.7) * MM * dh / 57 : v >= 1356.5 ? dh : (v - right) / (1356.5 - right) * dh);
      // Side slots and the lid locking tongue retain their original width.
      return (v - left) * MM + root.T001_piecewise(v, [left, 568.5, 803.8, 945.4, 1180.8, right], [0, 0, dw / 2, dw / 2, dw, dw]);
    }
    function y(v) {
      if (part === 'pad') {
        const baseY = 939;
        const scale = config.H / 57;
        const trayDelta = dd - (868.1 - 768.9) * MM * dh / 57;
        if (v < baseY) return (v - 828.6) * MM * scale;
        if (v <= 1201.2) return (baseY - 828.6) * MM * scale + (v - baseY) * MM + trayDelta * (v - baseY) / 262.2;
        return (baseY - 828.6) * MM * scale + 262.2 * MM + trayDelta + (v - 1201.2) * MM * scale;
      }
      const anchors = [284.4, 667.1, 828.6, 1205.6];
      const offsets = [-dd - dh, -dh, 0, dd];
      const delta = v < anchors[0] ? offsets[0] + (v - anchors[0]) * MM * dh / 57
        : v > anchors[3] ? dd + (v - anchors[3]) * MM * dh / 57
          : root.T001_piecewise(v, anchors, offsets);
      return (v - 828.6) * MM + delta;
    }
    return { point: (a, b) => ({ x: x(a), y: y(b) }), x, y };
  }

  function getPart(name, config) {
    const source = root.M006_SOURCE.parts[name], mapping = root.M006_MAPPING[name];
    const mapper = mapperFor(name, config);
    const transform = d => root.T001_transformPathD(d, mapper);
    const mapped = list => list.map(p => ({ ...p, d: transform(p.d) }));
    const cut = mapped(source.cut), crease = mapped(source.crease);
    let bleed = source.bleed.map(p => transform(p.d));
    const fold = crease.flatMap(p => {
      const parsed = root.T001_parseAbsolutePath(p.d);
      return parsed.segments.map((s, i) => ({
        id: p.id + '.' + i, sourceId: p.id, a: s.from, b: s.to,
        d: s.type === 'C' ? `M ${s.from.x} ${s.from.y} C ${s.c1.x} ${s.c1.y} ${s.c2.x} ${s.c2.y} ${s.to.x} ${s.to.y}` : `M ${s.from.x} ${s.from.y} L ${s.to.x} ${s.to.y}`,
        curved: s.type === 'C'
      }));
    });
    // The user marked only these two narrow closed-cut regions as waste.
    const panels = mapping.panels.filter(p=>!/^support-(middle|right)-center$/.test(p.id)).map(p => {
      const points = p.points.map(v => mapper.point(v.x, v.y));
      const label = p.id === 'base' ? (name === 'outer' ? 'Base' : 'Pad')
        : p.id.startsWith('support-') ? false
          : p.id.split('-').map(word => word[0].toUpperCase() + word.slice(1)).join(' ');
      return { id: p.id, label, points,
        holes: p.holes.map(r => r.map(v => mapper.point(v.x, v.y))), bounds: common.bounds(points) };
    });
    const relations = [];
    function hinge(child, parent, sourceIndex, segment, angle, stage, reverse = false) {
      const f = fold.find(f => f.id === `${name}.crease.${String(sourceIndex).padStart(3, '0')}.${segment}`);
      if (!f || f.curved) throw Error('Missing straight source crease: ' + child);
      relations.push({ id: 'hinge-' + child, parent, child, foldIds: [f.id], axis: { a: f.a, b: f.b }, angle, stage, reverse });
    }
    if (name === 'outer') {
      hinge('back', 'base', 13, 0, 90, [0, .2]);
      hinge('front', 'base', 11, 0, 90, [.05, .25]);
      hinge('lid', 'back', 53, 0, 90, [.86, .96]);
      hinge('lid-front', 'lid', 53, 2, 90, [.93, .99]);
      hinge('lid-tab', 'lid-front', 61, 0, 90, [.98, 1]);
      for (const [side, ids] of [['L', [40, 5, 27, 20, 21, 53, 55]], ['R', [39, 6, 32, 19, 18, 54, 56]]]) {
        hinge('back-insert-' + side, 'back', ids[0], 0, 90, [.12, .32]);
        hinge('front-insert-' + side, 'front', ids[1], 0, 90, [.12, .32]);
        hinge('side-' + side, 'base', ids[2], 0, 90, [.25, .45]);
        hinge('spine-' + side, 'side-' + side, ids[3], 0, 90, [.4, .55]);
        hinge('lock-' + side, 'spine-' + side, ids[4], 0, 90, [.5, .65]);
        hinge('lid-side-' + side, 'lid', ids[5], side === 'L' ? 1 : 0, 90, [.84, .9]);
        hinge('lid-dust-' + side, 'lid-front', ids[6], 0, 90, [.9, .96]);
      }
    } else {
      // One-sheet pad fold order confirmed by the user's printed reference.
      hinge('pad-side-L', 'base', 1, 1, -90, [0, .2]);
      hinge('pad-side-R', 'base', 23, 0, -90, [0, .2]);
      hinge('pad-front-leg', 'base', 0, 0, -90, [.05, .25]);
      hinge('pad-front', 'base', 1, 0, 90, [.1, .3]);
      hinge('pad-top', 'pad-front', 15, 0, -90, [.2, .4]);
      hinge('pad-back', 'pad-top', 24, 0, -90, [.3, .5]);
      hinge('pad-bottom', 'pad-back', 21, 0, -90, [.4, .6]);
      hinge('pad-glue', 'pad-bottom', 22, 0, -90, [.5, .65]);
      const supportCreases={
        'support-left-L':85,'support-left-R':74,'support-left-bottom':83,
        'support-middle-top':87,'support-middle-L':57,'support-middle-R':63,'support-middle-bottom':58,
        'support-right-top':48,'support-right-L':33,'support-right-R':39,'support-right-bottom':34
      };
      for(const [id,index] of Object.entries(supportCreases)){
        const f=fold.find(f=>f.sourceId==='pad.crease.'+String(index).padStart(3,'0'));
        const length=Math.hypot(f.b.x-f.a.x,f.b.y-f.a.y);
        const reach=Math.max(...panels.find(p=>p.id===id).points.map(p=>Math.abs((p.x-f.a.x)*(f.b.y-f.a.y)-(p.y-f.a.y)*(f.b.x-f.a.x))/length));
        const supportHeight=(939-868.1)*MM*config.H/57;
        const angle=-Math.asin(Math.min(1,(supportHeight-.2)/reach))*180/Math.PI;
        hinge(id,'base',index,0,angle,[.18,.5]);
      }
    }
    if (config.W!==226 || config.D!==133 || config.H!==57) {
      // Keep the supplied reference bleed exactly at its original size. On
      // resize, offset the resized sheet by 3 mm instead of scaling the margin.
      const C=root.ClipperLib,scale=10000,offset=new C.ClipperOffset(2,.02*scale),result=new C.Paths();
      for(const panel of panels){
        const ring=panel.points.map(p=>({X:Math.round(p.x*scale),Y:Math.round(p.y*scale)}));
        if(!C.Clipper.Orientation(ring))ring.reverse();
        offset.AddPath(ring,C.JoinType.jtRound,C.EndType.etClosedPolygon);
      }
      offset.Execute(result,3*scale);
      bleed=result.filter(r=>C.Clipper.Orientation(r)).map(r=>pathD(r.map(p=>({x:p.X/scale,y:p.Y/scale}))));
    }
    const points = cut.flatMap(p => flatten(p.d));
    const bounds = common.bounds([...points, ...bleed.flatMap(flatten)]);
    const assemblySlots = name === 'outer' ? [['L',21],['R',14]].map(([side,index])=>{
      const ring = mapping.faces[index].points.map(p=>mapper.point(p.x,p.y));
      const b = common.bounds(ring);
      return { id:'slot-'+side, side, d:pathD(ring), x:b.minX,y:b.minY,width:b.width,height:b.height,radius:b.width/2 };
    }) : [];
    const locks=assemblySlots.map(s=>({id:'lock-'+s.side,side:s.side,centerY:s.y+s.height/2,depth:5*config.H/57}));
    const insertions=assemblySlots.map(s=>({id:'insert-'+s.id,movingPanelId:'lock-'+s.side,targetPanelId:'base',lockId:'lock-'+s.side,slotId:s.id,targetPosition:{x:s.x+s.width/2,y:s.y+s.height/2,z:0}}));
    return { meta: { id: 'M006', source: root.M006_SOURCE.file }, partId: name, config, mapper,
      bounds, bleedBounds: bounds, dielineBounds: common.bounds(points), cut, fold, bleed, panels, relations,
      cutLines: [], cutRects: [], slots: [], holes: [], locks, insertions, assemblySlots,
      outline: { maxGapMm: 5 * MM }, sourceCreases: crease };
  }

  function getLayout(input) {
    const config = normalize(input), outer = getPart('outer', config), pad = getPart('pad', config);
    const points = [outer, pad].flatMap(l => l.cut.flatMap(p => flatten(p.d)).concat(l.bleed.flatMap(flatten)));
    const bounds = common.bounds(points);
    const dielineBounds = common.bounds([outer,pad].flatMap(l=>l.cut.flatMap(p=>flatten(p.d))));
    return { ...outer, parts: { outer, pad }, bounds, bleedBounds: bounds, dielineBounds,
      cut: [...outer.cut, ...pad.cut], fold: [...outer.fold, ...pad.fold], bleed: [...outer.bleed, ...pad.bleed],
      panels: [...outer.panels, ...pad.panels.map(p => ({ ...p, id: 'pad.' + p.id }))],
      dimensions: [
        { axis: 'W', a: outer.mapper.point(554.3, 1150), b: outer.mapper.point(1194.9, 1150) },
        { axis: 'D', a: outer.mapper.point(1100, 828.6), b: outer.mapper.point(1100, 1205.6) },
        { axis: 'H', a: outer.mapper.point(1060, 667.1), b: outer.mapper.point(1060, 828.6) }
      ] };
  }
  root.M006_Layout = Object.freeze({ normalize, getLayout, getPart, mapperFor });
})(typeof window !== 'undefined' ? window : globalThis);
