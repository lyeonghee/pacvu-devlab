(function(root){
'use strict';
const api=root.PacVuRP001;
function phase(t,a,b){
  const v=Math.min(1,Math.max(0,(t-a)/(b-a)));
  return v*v*(3-2*v);
}
function buildModel(input){
  const current=root.PacVuSourceMailer3D.buildModel(api,input);
  const {model,panels,hinges,layout}=current;
  const fold=current.pose;
  const bottom=['rearBottom','frontBottom','leftBottom','rightBottom'];
  const walls=['left','front','right','glue'];
  // The first wide panel on RP001 is the rear. Its ear bonds to the next narrow panel.
  const bonds=[['rearEar','leftBottom'],['frontEar','rightBottom']].map(([id,side])=>{
    const ear=panels.get(id);
    return {ear,side:panels.get(side),home:ear.parent};
  });
  for(const h of hinges){
    if(!h.relation.child.endsWith('Ear'))continue;
    // A triangle's bounding-box centre can lie on its hinge. Use the free corner.
    const pt=layout.panels.find(p=>p.id===h.relation.child).points[1];
    h.sign=Math.sign(h.axis.x*(h.a.y-pt.y)-h.axis.y*(pt.x-h.a.x))||1;
  }
  function lock(t){
    fold(t);
    const release=phase(t,.90,1);
    const press=phase(t,.80,.90)*(1-release);
    for(const h of hinges){
      const id=h.relation.child;
      const i=bottom.indexOf(id);
      if(id.endsWith('Ear'))h.frame.position.z=.19*phase(t,...h.relation.stage);
      if(i>=0){
        const amount=phase(t,...h.relation.stage);
        const angle=Math.PI*amount*(1-.5*release);
        h.object.quaternion.setFromAxisAngle(h.axis,h.sign*angle);
        // Keep the inserted panels clear of the walls and separate the seated layers.
        const inserted=i<2 ? .22 : .65;
        const seated=[.22,0,.66,.44][i];
        h.frame.position.z=-inserted*amount*(1-release)+seated*release;
      }else if(press && walls.includes(id)){
        const direction=id==='left'||id==='right'?1:-1;
        h.object.quaternion.setFromAxisAngle(h.axis,h.sign*Math.PI/2*(1+direction*press));
      }
    }
    // Leave room between the two inward-facing stacks when the tube lies flat.
    const gap=1.55*press;
    panels.get('left').parent.position.z=-gap;
    panels.get('right').parent.position.z=-gap;
    panels.get('glue').parent.position.z=.2*press;
    model.rotation.x=0;
    model.position.z=0;
    model.updateMatrixWorld(true);
  }
  // Record contact once at full press, independent of slider direction or skipped frames.
  lock(.90);
  for(const bond of bonds){
    bond.contact=bond.side.matrixWorld.clone().invert().multiply(bond.ear.matrixWorld);
  }
  current.pose=value=>{
    const t=Math.min(1,value/.68);
    const stand=phase(value,.68,.75);
    lock(t);
    for(const {ear,side,home,contact} of bonds){
      const bonded=t>=.9;
      const parent=bonded?side:home;
      if(ear.parent!==parent)parent.add(ear);
      if(bonded)contact.decompose(ear.position,ear.quaternion,ear.scale);
      else {ear.position.set(0,0,0);ear.quaternion.identity();}
      ear.visible=t<.89 || (t>.91 && value<=.68);
    }
    model.rotation.x=Math.PI/2*stand;
    model.position.z=layout.config.H*stand;
    model.updateMatrixWorld(true);
  };
  current.pose(0);
  return current;
}
root.PacVuRP0013D=root.PacVuSourceMailer3D.create({...api,buildModel},{
  anchoredPanels:['base','left','front','right'],
  layerConstraints:[{outer:'right',inner:'glue',interiorSign:1}],
  layerOrder:['base','left','front','right','glue','leftBottom','rightBottom','rearBottom','rearEar','frontBottom','frontEar']
});
})(window);
