const test = require('node:test');
const assert = require('node:assert/strict');
const { geometry, registry } = require('../js/moire-geometry.js');
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
test('moire period has the twist, aligned mismatch, and identical-lattice limits', () => {
  close(geometry(1.05, 0).period, 1 / (2 * Math.sin(1.05 * Math.PI / 360)));
  close(geometry(0, 0.018).period * 0.246, 13.912666666666667);
  assert.equal(geometry(0, 0).period, Infinity);
  assert.equal(geometry(0, 0).cell, null);
  close(registry(geometry(0, 0).q, 12.3, -45.6), 1);
});
test('moire cell is reciprocal to the beat wavevectors and repeats the registry field', () => {
  for (const [theta, delta] of [[0, .018], [1.05, 0], [3, .018], [30, .04]]) {
    const g = geometry(theta, delta);
    for (let i = 0; i < 2; i++) {
      const a = g.cell[i]; close(Math.hypot(...a), g.period);
      for (let j = 0; j < 2; j++) close(a[0] * g.q[j][0] + a[1] * g.q[j][1], i === j ? 2 * Math.PI : 0);
      close(registry(g.q, 1.7, -3.8), registry(g.q, 1.7 + a[0], -3.8 + a[1]));
    }
  }
});
