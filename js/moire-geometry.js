/* Geometry of two rigid hexagonal lattices; lengths in graphene lattice units. */
(function (root) {
  'use strict';
  function geometry(theta, mismatch) {
    if (!Number.isFinite(theta) || !Number.isFinite(mismatch) || mismatch <= -1) throw Error('Invalid lattice parameters');
    const angle = theta * Math.PI / 180, ratio = 1 + mismatch;
    const c = Math.cos(angle), s = Math.sin(angle);
    const reciprocal = [[2 * Math.PI, -2 * Math.PI / Math.sqrt(3)], [0, 4 * Math.PI / Math.sqrt(3)]];
    const q = reciprocal.map(([x, y]) => [x - (c * x - s * y) / ratio, y - (s * x + c * y) / ratio]);
    const determinant = q[0][0] * q[1][1] - q[0][1] * q[1][0];
    const period = ratio / Math.sqrt(mismatch * mismatch + 4 * ratio * Math.sin(angle / 2) ** 2);
    const cell = determinant > 1e-24 ? [
      [2 * Math.PI * q[1][1] / determinant, -2 * Math.PI * q[1][0] / determinant],
      [-2 * Math.PI * q[0][1] / determinant, 2 * Math.PI * q[0][0] / determinant]
    ] : null;
    return { angle, ratio, q, period, cell };
  }
  function registry(q, x, y) {
    const u = q[0][0] * x + q[0][1] * y, v = q[1][0] * x + q[1][1] * y;
    return (Math.cos(u) + Math.cos(v) + Math.cos(u + v)) / 3;
  }
  const api = { geometry, registry };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.MoireGeometry = api;
})(globalThis);
