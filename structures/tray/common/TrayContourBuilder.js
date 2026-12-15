(function (root) {
  'use strict';
  function buildSourceContour(options) {
    const id = String(options?.id || 'Tray');
    const elements = Array.isArray(options?.elements) ? options.elements : [];
    const segmentsForElement = options?.segmentsForElement;
    const tolerance = Number(options?.tolerance);
    if (!elements.length || typeof segmentsForElement !== 'function' || !(tolerance > 0)) throw new Error(id + ' source contour configuration is invalid.');
    const segments = elements.flatMap(element => segmentsForElement(element));
    if (!segments.length) throw new Error(id + ' source contour has no segments.');
    const nodes = [], edges = [];
    const getNode = (x, y) => {
      const existing = nodes.find(node => Math.hypot(node.x - x, node.y - y) <= tolerance);
      if (existing) return existing;
      const node = { key: nodes.length, x, y, links: [] };
      nodes.push(node); return node;
    };
    segments.forEach((segment, edgeId) => {
      const a = getNode(segment[0], segment[1]), b = getNode(segment[2], segment[3]);
      if (a.key === b.key) throw new Error(id + ' source contour contains a collapsed edge.');
      edges.push({ id: edgeId, a: a.key, b: b.key, source: segment });
      a.links.push({ id: edgeId, to: b.key }); b.links.push({ id: edgeId, to: a.key });
    });
    if (nodes.some(node => node.links.length !== 2)) throw new Error(id + ' source contour is open or branched.');
    const start = nodes.slice().sort((a, b) => Math.abs(a.y - b.y) > tolerance ? a.y - b.y : a.x - b.x)[0];
    if (!start) throw new Error(id + ' source contour has no boundary.');
    const used = new Set(), points = [];
    let current = start.key, previousPoint = null;
    for (let guard = 0; guard < edges.length + 2; guard += 1) {
      const next = nodes[current].links.find(link => !used.has(link.id));
      if (!next) break;
      const edge = edges[next.id], forward = edge.a === current;
      const from = forward ? { x: edge.source[0], y: edge.source[1] } : { x: edge.source[2], y: edge.source[3] };
      const to = forward ? { x: edge.source[2], y: edge.source[3] } : { x: edge.source[0], y: edge.source[1] };
      if (!previousPoint || Math.hypot(previousPoint.x - from.x, previousPoint.y - from.y) > 1e-9) points.push(from);
      points.push(to); used.add(next.id); current = next.to; previousPoint = to;
      if (current === start.key) break;
    }
    if (current !== start.key || used.size !== edges.length) throw new Error(id + ' source contour did not resolve to one complete closed boundary.');
    return Object.freeze(points.map(point => Object.freeze(point)));
  }
  root.PacVuTrayContourBuilder = Object.freeze({ buildSourceContour });
})(typeof window !== 'undefined' ? window : globalThis);
