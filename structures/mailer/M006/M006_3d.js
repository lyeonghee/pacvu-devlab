(function (root) {
  'use strict';
  function buildModel(input) {
    const THREE = root.THREE;
    const layout = root.PacVuM006.getLayout(input);
    function buildPart(name) {
      const partLayout = layout.parts[name];
      partLayout.rootPanelIds = ['base'];
      partLayout.rigidAttachments = partLayout.panels
        .filter(panel => panel.id !== 'base' && !partLayout.relations.some(fold => fold.child === panel.id))
        .map(panel => ({ parent: 'base', child: panel.id }));
      return root.PacVuSourceMailer3D.buildModel({
        id: 'M006-' + name,
        getLayout: () => partLayout,
        getContract: () => root.PacVuM006.getPartContract(partLayout)
      }, input);
    }
    const outer = buildPart('outer');
    const pad = buildPart('pad');
    // Match exposed paper edges to the white printable surface.
    for (const part of [outer, pad]) {
      for (const mesh of part.panels.values()) mesh.material[2].color.copy(mesh.material[0].color);
    }
    const model = new THREE.Group();
    model.add(outer.model, pad.model);
    const panels = new Map(outer.panels);
    for (const [id, mesh] of pad.panels) {
      mesh.name = 'pad.' + id;
      mesh.userData.pacvuExteriorUp = true;
      panels.set(mesh.name, mesh);
    }
    const padBase=layout.parts.pad.panels.find(p=>p.id==='base').bounds;
    const outerBase=layout.parts.outer.panels.find(p=>p.id==='base').bounds;
    const dx=(outerBase.minX+outerBase.maxX-padBase.minX-padBase.maxX)/2;
    // Seat the assembled rear face against the inside of the back wall.
    // The flat deck alone excludes the folded rear/top section.
    pad.pose(1);
    const foldedPadBounds=new THREE.Box3().setFromObject(pad.model,true);
    const rearClearance=.45;
    const dy=foldedPadBounds.max.y+outerBase.minY+rearClearance;
    pad.pose(0);
    const padHeight=(939-868.1)*25.4/72*layout.config.H/57;
    const overhead=layout.config.H+(768.9-630)*25.4/72*layout.config.H/57+10;
    const phase=(value,start,end)=>{
      const t=Math.max(0,Math.min(1,(value-start)/(end-start)));
      return t*t*(3-2*t);
    };
    function pose(progress) {
      outer.pose(progress);
      pad.pose(progress);
      const lift=phase(progress,.02,.18);
      const align=phase(progress,.55,.66);
      const lower=phase(progress,.68,.84);
      // Lift clear, align ABOVE the opening, then insert vertically. There is
      // no lateral movement while the pad is inside the outer box's walls.
      pad.model.position.set(dx*align,-dy*align,overhead*lift+(padHeight-overhead)*lower);
      model.updateMatrixWorld(true);
    }
    pose(0);
    return {
      model, layout, panels, hinges: [...outer.hinges, ...pad.hinges], outer, pad, pose,
      contract: outer.contract,
      assemblyStatus: 'Single-sheet pad assembly based on user physical reference, 2026-11-15',
      dispose() { outer.dispose(); pad.dispose(); }
    };
  }
  const api = {
    ...root.PacVuM006,
    spec: root.M006_SPEC,
    buildModel
  };
  root.PacVuM0063D = root.PacVuSourceMailer3D.create(api, current => ({
    preserveSourceEdge: true,
    localCreasePanels: ['pad.base'],
    anchoredPanels: ['base', 'back', 'front', 'side-L', 'side-R', ...[...current.panels.keys()].filter(id => id.startsWith('pad.'))],
    locks: current.layout.parts.outer.locks,
    slots: current.layout.parts.outer.assemblySlots,
    insertions: current.layout.parts.outer.insertions
  }));
})(typeof window !== 'undefined' ? window : globalThis);
