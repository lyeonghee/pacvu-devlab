(function (root) {
  'use strict';
  const common = root.PacVuSourceMailerCommon;
  function getPartContract(layout) {
    const contract = common.getContract(layout);
    // The pad's upward-facing source side is its printable white exterior.
    if (layout.partId === 'pad') {
      contract.panels.forEach(panel => {
        panel.faceConvention = { outside: 'positiveZ', inside: 'negativeZ' };
      });
    }
    // Preserve the three real pad openings in the common contract mesh.
    for (const panel of layout.panels) {
      const target = contract.panels.find(p => p.id === panel.id);
      panel.holes.forEach((ring, i) => {
        const id = 'void.' + panel.id + '.' + i;
        contract.paths.push({ id: id + '.path', partId: 'sheet', closed: true, start: ring[0],
          segments: [...ring.slice(1), ring[0]].map((to, n) => ({ id: 's' + n, type: 'line', to })) });
        contract.holes.push({ id, partId: 'sheet', boundaryPathId: id + '.path', panelIds: [panel.id] });
        target.regions[0].holeIds.push(id);
      });
    }
    return contract;
  }
  const layout = input => root.M006_Layout.getLayout(input);
  root.PacVuM006 = Object.freeze({
    id: 'M006', spec: root.M006_SPEC, normalize: root.M006_Layout.normalize, getLayout: layout,
    getPartContract,
    renderSVG: (input, state) => common.renderSVG(layout(input), state),
    buildExportSVG: input => common.buildExportSVG(layout(input))
  });
})(typeof window !== 'undefined' ? window : globalThis);
