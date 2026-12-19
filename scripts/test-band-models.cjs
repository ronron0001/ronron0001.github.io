'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const N = require('../js/spectral-numerics.js');
const B = require('../js/band-models.js');
const close = (a, b, tolerance = 1e-8) => assert.ok(Math.abs(a - b) < tolerance, `${a} vs ${b}`);
const vectorClose = (a, b, tolerance) => { assert.equal(a.length, b.length); a.forEach((v, i) => close(v, b[i], tolerance)); };
function hermitian(h) {
  for (let i = 0; i < h.n; i++) for (let j = 0; j < h.n; j++) {
    close(h.real[i * h.n + j], h.real[j * h.n + i]); close(h.imag[i * h.n + j], -h.imag[j * h.n + i]);
  }
}

test('symmetric and complex eigensolver: exact spectra, repeated and zero eigenvalues', () => {
  vectorClose(N.symmetricEigenvalues([2, 1, 1, 2], 2), [1, 3]);
  vectorClose(N.symmetricEigenvalues(new Float64Array(25), 5), [0, 0, 0, 0, 0]);
  vectorClose(N.hermitianEigenvalues([2, 1, 1, 2], [0, 2, -2, 0], 2), [2 - Math.sqrt(5), 2 + Math.sqrt(5)]);
  vectorClose(N.symmetricEigenvalues([3, 0, 0, 0, 3, 0, 0, 0, -2], 3), [-2, 3, 3]);
});

test('BM with no interlayer coupling reduces to independent rotated Dirac cones', () => {
  const m = new B.BMModel({ theta: 1.3, w0: 0, w1: 0, cutoff: 2 }), k = [0.23, 0.47], h = m.hamiltonian(...k);
  hermitian(h); const exact = [];
  for (const g of m.vectors) for (let layer = 0; layer < 2; layer++) {
    const e = m.hv * m.ktheta * Math.hypot(k[0] + g.x, k[1] + g.y - layer); exact.push(-e, e);
  }
  vectorClose(m.energies(...k), exact.sort((a, b) => a - b));
  close(m.moireLength * m.ktheta, 4 * Math.PI / 3);
});

test('BM Hamiltonian is Hermitian and chiral limit has paired energies', () => {
  for (const w0 of [0, 80]) {
    const m = new B.BMModel({ w0, cutoff: 2 }), h = m.hamiltonian(0.21, 0.32); hermitian(h);
    const e = B.eigenvalues(h); close(e.reduce((sum, x) => sum + x, 0), 0);
    if (w0 === 0) e.forEach((x, i) => close(x, -e.at(-i - 1)));
  }
});

test('first chiral magic alpha produces convergent flat bands at several momenta', () => {
  const alpha = 0.58566355838955, theta = 2 * Math.asin(110 / (2 * (4 * Math.PI / (3 * 0.246)) * 600 * alpha)) * 180 / Math.PI;
  const coarse = new B.BMModel({ theta, w0: 0, cutoff: 2 }), fine = new B.BMModel({ theta, w0: 0, cutoff: 3 });
  for (const k of [...B.bmVertices, { x: 0.32, y: 0.27 }]) {
    const a = Math.max(...coarse.central(k.x, k.y, 2).map(Math.abs));
    const b = Math.max(...fine.central(k.x, k.y, 2).map(Math.abs));
    assert.ok(b < 0.0001, `flat band error ${b} meV`); assert.ok(b < a / 100);
  }
});

test('BM high-symmetry path uses the edge midpoint and default bands narrow near 1.05 degrees', () => {
  const [k, gamma, m, kp] = B.bmVertices;
  close(m.x, (k.x + kp.x) / 2); close(m.y, (k.y + kp.y) / 2);
  close(Math.hypot(gamma.x - k.x, gamma.y - k.y), 1);
  const path = B.bmPath(8); assert.equal(path.points.length, 25);
  assert.ok(path.points.every((point, i) => !i || point.distance > path.points[i - 1].distance));
  const a = B.run('bm', { theta: 1.05, w0: 80, w1: 110, hv: 600, cutoff: 2, steps: 8 });
  const b = B.run('bm', { theta: 2, w0: 80, w1: 110, hv: 600, cutoff: 2, steps: 8 });
  assert.ok(a.widths.every(w => w < 5)); assert.ok(b.widths.every(w => w > 100));
  assert.ok(a.cutoffDifference < 0.1);
});

test('Harper zero flux and half flux match exact dispersions, including q=1 and q=2 bonds', () => {
  for (const ratio of [0, 0.7, 1, 2]) for (const kx of [0, 0.31, Math.PI / 2]) for (const ky of [0, 0.42, Math.PI / 2]) {
    close(B.eigenvalues(B.harper(0, 1, ratio, kx, ky))[0], -2 * Math.cos(kx) - 2 * ratio * Math.cos(ky));
    const energy = 2 * Math.hypot(Math.cos(kx), ratio * Math.cos(ky));
    vectorClose(B.eigenvalues(B.harper(1, 2, ratio, 2 * kx, ky)), [-energy, energy]);
  }
  assert.deepEqual(B.flux(2, 6), { p: 1, q: 3 });
});

test('one-third flux has the known exact band edges', () => {
  const edges = B.bandEdges(1, 3);
  vectorClose(edges.flatMap(b => [b.min, b.max]), [-1 - Math.sqrt(3), -2, 1 - Math.sqrt(3), -1 + Math.sqrt(3), 2, 1 + Math.sqrt(3)]);
});

test('Hofstadter band edges contain generic Bloch spectra and obey both spectral symmetries', () => {
  for (const [p, q] of [[1, 3], [2, 5], [3, 7], [3, 8], [4, 9]]) for (const ratio of [0.3, 1, 1.7]) {
    const bands = B.bandEdges(p, q, ratio), reflected = B.bandEdges(q - p, q, ratio);
    bands.forEach((band, i) => {
      close(band.min, reflected[i].min); close(band.max, reflected[i].max);
      close(band.min, -bands.at(-i - 1).max);
    });
    for (let j = 0; j < 7; j++) {
      const h = B.harper(p, q, ratio, j * 0.873, j * 1.371); hermitian(h);
      B.eigenvalues(h).forEach((e, i) => assert.ok(e >= bands[i].min - 1e-8 && e <= bands[i].max + 1e-8));
    }
  }
});

test('decoupled chains cover [-2,2] without magnetic gaps, and butterfly contains reduced fractions only', () => {
  const data = B.run('butterfly', { maxQ: 8, ratio: 0 });
  for (const c of data.columns) {
    close(c.bands[0].min, -2); close(c.bands.at(-1).max, 2);
    for (let i = 1; i < c.bands.length; i++) close(c.bands[i - 1].max, c.bands[i].min);
  }
  assert.equal(new Set(data.columns.map(c => c.p / c.q)).size, data.columns.length);
  assert.throws(() => B.run('butterfly', { maxQ: 101, ratio: 1 }), RangeError);
  assert.throws(() => new B.BMModel({ theta: 0 }), RangeError);
});

test('self-contained worker code executes without network imports', () => {
  const context = vm.createContext({}); context.self = context;
  vm.runInContext(N.source() + B.source(), context);
  const actual = context.BandModels.run('harper-cut', { p: 1, q: 2, ratio: 1 });
  assert.equal(actual.points.length, 81);
  close(actual.points[40].energies[0], -2 * Math.sqrt(2));
});

test('hexagonal surface mesh tiles one complete BZ with shared vertices', () => {
  for (const divisions of [2, 4, 8]) {
    const mesh = B.hexagonalMesh(divisions);
    assert.equal(mesh.points.length, 1 + 3 * divisions * (divisions + 1));
    assert.equal(mesh.triangles.length / 3, 6 * divisions ** 2);
    let area = 0;
    for (let i = 0; i < mesh.triangles.length; i += 3) {
      const [a, b, c] = mesh.triangles.slice(i, i + 3).map(index => mesh.points[index]);
      const twiceArea = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
      assert.ok(twiceArea > 0); area += twiceArea / 2;
    }
    close(area, 3 * Math.sqrt(3) / 2);
    assert.ok(mesh.points.every(p => Math.hypot(p.x, p.y) <= 1 + 1e-10));
    assert.ok(mesh.points.some(p => p.x === 0 && p.y === 0));
  }
});

test('3D surface values use Gamma-centred momenta and a single energy reference', () => {
  const parameters = { theta: 1.3, w0: 80, w1: 110, hv: 600, cutoff: 2, divisions: 2 };
  const data = B.run('bm-surface', parameters), model = new B.BMModel(parameters);
  assert.equal(data.energies.length, data.mesh.points.length);
  for (const index of [0, 2, 6, 10]) {
    const k = data.mesh.points[index];
    vectorClose(data.energies[index], model.central(k.x + Math.sqrt(3) / 2, k.y + 0.5, 12).map(e => e - data.referenceEnergy));
    assert.ok(data.energies[index].every((e, j, row) => j === 0 || e >= row[j - 1]));
  }
});
