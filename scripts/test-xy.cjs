// Run: node --test scripts/test-xy*.cjs
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { XYModel, Moments, summarize } = require('../js/xy-model.js');
const TAU = 2 * Math.PI;
function rng(seed) {
  return () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function close(actual, expected, tolerance, name) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${name}: ${actual} vs ${expected} (tol ${tolerance})`);
}
function energy(angles, size, coupling, twist = 0) {
  let e = 0;
  for (let x = 0; x < size; x++) for (let y = 0; y < size; y++) {
    e -= coupling * (Math.cos(angles[x * size + y] - angles[((x + 1) % size) * size + y] - twist) +
      Math.cos(angles[x * size + y] - angles[x * size + (y + 1) % size]));
  }
  return e;
}

test('energy, periodic local differences and normalized spins', () => {
  const model = new XYModel(8, 1.7, 1, 'ordered', rng(1));
  close(model.measure().energy, -2 * 1.7 * 64, 1e-10, 'ground energy');
  close(model.measure().stiffness, 1.7, 1e-10, 'ground stiffness');
  assert.ok(model.correlation().every(g => g === 1));
  for (let i = 0; i < 64; i++) {
    const angle = model.random() * TAU, e = energy(model.angles, 8, 1.7), delta = model.deltaEnergy(i, angle);
    model.setAngle(i, angle);
    close(energy(model.angles, 8, 1.7) - e, delta, 1e-10, 'flip energy');
  }
  close(model.measure().energy, energy(model.angles, 8, 1.7), 1e-10, 'independent energy');
  for (let i = 0; i < 100; i++) model.update();
  for (let i = 0; i < 64; i++) close(model.cos[i] ** 2 + model.sin[i] ** 2, 1, 1e-12, 'unit spin');
});

test('known vortices and antivortices, including periodic boundary plaquettes', () => {
  const model = new XYModel(8, 1, 1, 'ordered');
  for (let x = 0; x < 8; x++) for (let y = 0; y < 8; y++) {
    model.setAngle(x * 8 + y, Math.atan2(Math.sin(TAU * (y + 0.5) / 8), Math.sin(TAU * (x + 0.5) / 8)));
  }
  const v = model.vortices();
  assert.equal(v.positive, 2); assert.equal(v.negative, 2); assert.equal(v.net, 0);
  assert.equal(v.charges[7 * 8 + 7], 1); assert.equal(v.charges[3 * 8 + 3], 1);
  assert.equal(v.charges[7 * 8 + 3], -1); assert.equal(v.charges[3 * 8 + 7], -1);
  assert.equal(v.density, 4 / 64);
});

test('phase wrapping, uniform twists, rotation and conjugation have the correct topology', () => {
  const model = new XYModel(16, 1, 0.8, 'random', rng(20));
  const v = model.vortices(), original = [...model.angles], e = model.measure().energy;
  original.forEach((a, i) => model.setAngle(i, a + 4.173));
  assert.deepEqual(model.vortices().charges, v.charges);
  close(model.measure().energy, e, 1e-10, 'global rotation');
  original.forEach((a, i) => model.setAngle(i, -a));
  assert.equal(model.vortices().positive, v.negative);
  for (let i = 0; i < 256; i++) assert.equal(model.vortices().charges[i] + v.charges[i], 0);
  for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) model.setAngle(x * 16 + y, TAU * x / 16);
  assert.equal(model.vortices().density, 0, 'global winding is not a local vortex');
  close(model.correlation()[3], (1 + Math.cos(TAU * 3 / 16)) / 2, 1e-12, 'axial correlation');
  for (let i = 0; i < 256; i++) model.setAngle(i, TAU + (model.random() - 0.5) * 0.2);
  assert.equal(model.vortices().density, 0, 'branch cut alone does not create vortices');
});

test('independent random angles have zero net charge and vortex density 1/3', () => {
  const model = new XYModel(24, 1, 10000, 'random', rng(19));
  let density = 0, correlation = 0;
  for (let s = 0; s < 500; s++) {
    for (let i = 0; i < model.count; i++) model.setAngle(i, model.random() * TAU);
    const v = model.vortices(); assert.equal(v.net, 0);
    density += v.density; correlation += model.correlation()[1];
  }
  close(density / 500, 1 / 3, 0.004, 'infinite-temperature vortex density');
  close(correlation / 500, 0, 0.005, 'independent-spin correlation');
});

function sample(method, temperature, seed, size = 8, n = 24000) {
  const model = new XYModel(size, 1, temperature, 'ordered', rng(seed));
  for (let i = 0; i < 3000; i++) model.update(method);
  const bins = [];
  for (let b = 0; b < 24; b++) {
    const moments = new Moments();
    for (let s = 0; s < n / 24; s++) {
      model.update(method);
      moments.add({ ...model.measure(), density: model.vortices().density });
    }
    bins.push(moments);
  }
  const pooled = bins.reduce((a, b) => a.merge(b), new Moments());
  return { ...summarize(bins, temperature, model.count), energy: pooled.energy / model.count };
}

test('low-temperature XY spin-wave limits differ from the Ising model', () => {
  const t = 0.05, size = 8, result = sample('hybrid', t, 24, size);
  close(result.energy, -2 + (1 - 1 / size ** 2) * t / 2, 0.002, 'spin-wave energy');
  close(result.heatCapacity, (1 - 1 / size ** 2) / 2, 0.04, 'equipartition heat capacity');
  close(result.stiffness, 1 - t / 4, 0.004, 'spin-wave stiffness');
  assert.equal(result.density, 0);
  console.log('Low T:', result);
});

for (const temperature of [0.8, 1.2]) {
  test(`local and embedded-Wolff updates sample the same equilibrium at T=${temperature}`, () => {
    const a = sample('metropolis', temperature, 123), b = sample('hybrid', temperature, 456);
    close(a.energy, b.energy, 0.03, 'energy');
    close(a.stiffness, b.stiffness, 0.045, 'helicity modulus');
    close(a.magnetization, b.magnetization, 0.035, 'magnetization');
    close(a.density, b.density, 0.008, 'vortex density');
    close(a.heatCapacity, b.heatCapacity, 0.13, 'heat capacity');
    console.log(`T=${temperature}: local/hybrid stiffness=${a.stiffness.toFixed(4)}/${b.stiffness.toFixed(4)}, density=${a.density.toFixed(4)}/${b.density.toFixed(4)}`);
  });
}

test('helicity estimator matches the free-energy curvature under a boundary twist', () => {
  const model = new XYModel(4, 1.3, 1.2, 'random', rng(45));
  for (let i = 0; i < 1000; i++) model.update();
  const twist = 0.0002;
  let ratio = 0, stiffness = 0;
  for (let s = 0; s < 10000; s++) {
    model.update(); const m = model.measure();
    const e = energy(model.angles, 4, 1.3);
    // Pair each configuration with its conjugate to enforce <Ix>=0 exactly.
    ratio += (Math.exp(-(energy(model.angles, 4, 1.3, twist) - e) / 1.2) +
      Math.exp(-(energy(model.angles, 4, 1.3, -twist) - e) / 1.2)) / 2;
    stiffness += 1.3 * m.cx / 16 - 1.3 ** 2 * m.ix ** 2 / (16 * 1.2);
  }
  close(-2 * 1.2 * Math.log(ratio / 10000) / (16 * twist ** 2), stiffness / 10000, 1e-5, 'free-energy curvature');
});

test('pooled fluctuations and delete-one-block errors, including negative stiffness', () => {
  const blocks = [new Moments(), new Moments(), new Moments()];
  const data = [1, 2, 4, 6, 7, 10];
  data.forEach((energy, i) => blocks[Math.floor(i / 2)].add({ energy, stiffness: -0.1 * i, density: 0, magnetization: 0.5 }));
  const result = summarize(blocks, 2, 16), mean = data.reduce((a, b) => a + b) / 6;
  close(result.heatCapacity, data.reduce((sum, x) => sum + (x - mean) ** 2, 0) / 5 / 4 / 16, 1e-12, 'pooled variance');
  close(result.stiffness, -0.25, 1e-12, 'unclipped stiffness');
  const deletion = blocks.map((_, i) => blocks.filter((__, j) => i !== j).reduce((a, b) => a.merge(b), new Moments()).capacity(2, 16));
  const average = deletion.reduce((a, b) => a + b) / 3;
  close(result.heatCapacityError, Math.sqrt(2 / 3 * deletion.reduce((s, x) => s + (x - average) ** 2, 0)), 1e-12, 'jackknife error');
});

test('zero-temperature local updates only lower the energy; input and scaling guards', () => {
  const zero = new XYModel(8, 1, 0, 'random', rng(12));
  let previous = zero.measure().energy;
  for (let i = 0; i < 100; i++) {
    zero.update('metropolis'); const current = zero.measure().energy;
    assert.ok(current <= previous + 1e-10); previous = current;
  }
  assert.throws(() => zero.wolffStep(), RangeError);
  for (const args of [[3, 1, 1], [4, 0, 1], [4, 1, -1], [4.5, 1, 1]]) assert.throws(() => new XYModel(...args), RangeError);
  const a = new XYModel(8, 1, 0.8, 'random', rng(77)), b = new XYModel(8, 10, 8, 'random', rng(77));
  for (let i = 0; i < 100; i++) { a.update(); b.update(); }
  for (let i = 0; i < 64; i++) close(a.angles[i], b.angles[i], 1e-10, 'T/J scaling');
});
