// Run with: node --test scripts/test-ising.cjs
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { IsingModel, Moments, summarizeBins, criticalTemperature, exactMagnetization } = require('../js/ising-model.js');

function seededRandom(seed) {
  return () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function close(actual, expected, tolerance, label) {
  assert.ok(Math.abs(actual - expected) <= tolerance,
    `${label}: ${actual} vs ${expected} (tolerance ${tolerance})`);
}

// Independent brute-force enumeration of all 65,536 states; no model energy
// or neighbor code is used to compute the reference distribution.
const states = [];
for (let bits = 0; bits < 65536; bits++) {
  const spin = (x, y) => bits & (1 << ((x % 4) * 4 + y % 4)) ? 1 : -1;
  let energy = 0, magnetization = 0, staggered = 0;
  for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) {
    const s = spin(x, y);
    energy -= s * (spin(x + 1, y) + spin(x, y + 1));
    magnetization += s;
    staggered += ((x + y) % 2 ? -1 : 1) * s;
  }
  states.push({ energy, magnetization: Math.abs(magnetization) / 16, staggered: Math.abs(staggered) / 16 });
}

function exact(temperature, coupling = 1) {
  let z = 0, e = 0, e2 = 0, m = 0, staggered = 0;
  for (const state of states) {
    const energy = state.energy * coupling;
    const weight = Math.exp(-(energy + 32 * Math.abs(coupling)) / temperature);
    z += weight; e += energy * weight; e2 += energy * energy * weight;
    m += state.magnetization * weight; staggered += state.staggered * weight;
  }
  return { energy: e / z, magnetization: m / z, staggered: staggered / z,
    heatCapacity: (e2 / z - (e / z) ** 2) / temperature ** 2 / 16 };
}

test('periodic bonds, energy difference, ferromagnetic and antiferromagnetic normalization', () => {
  for (const coupling of [-1.7, 0, 2.3]) {
    const model = new IsingModel(6, coupling, 2, 'ordered', seededRandom(12));
    close(model.measure().energy, -2 * Math.abs(coupling) * 36, 1e-10, 'ground state energy');
    close(Math.abs(model.measure()[coupling < 0 ? 'staggered' : 'magnetization']), 1, 0, 'order');
    for (let i = 0; i < 36; i++) {
      const before = model.measure().energy, change = model.deltaEnergy(i);
      model.spins[i] *= -1;
      close(model.measure().energy - before, change, 1e-10, 'single flip energy including boundaries');
    }
  }
});

test('low-temperature hybrid update orders random starts and escaped stripe domains', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const model = new IsingModel(20, 1, 0.8, 'random', seededRandom(seed));
    if (seed % 2 === 0) {
      for (let i = 0; i < 400; i++) model.spins[i] = i < 200 ? 1 : -1;
    }
    for (let i = 0; i < 300; i++) model.update('hybrid');
    assert.ok(Math.abs(model.measure().magnetization) > 0.98);
    assert.ok(model.measure().energy / 400 < -1.95);
  }
});

test('zero-temperature local dynamics cannot escape a flat stripe by an uphill flip', () => {
  const model = new IsingModel(20, 1, 0, 'random', seededRandom(1));
  for (let i = 0; i < 400; i++) model.spins[i] = i < 200 ? 1 : -1;
  const before = [...model.spins];
  for (let i = 0; i < 100; i++) model.update('metropolis');
  assert.deepEqual([...model.spins], before);
  assert.throws(() => model.wolffStep(), RangeError);
});

for (const method of ['hybrid', 'metropolis']) {
  for (const temperature of [1.5, criticalTemperature(1), 4]) {
    test(`${method}, T=${temperature.toFixed(3)} agrees with exact 4x4 Boltzmann distribution`, () => {
      const model = new IsingModel(4, 1, temperature, 'random', seededRandom(198 + Math.round(temperature * 100)));
      for (let i = 0; i < 5000; i++) model.update(method);
      const bins = [];
      for (let b = 0; b < 24; b++) {
        const moments = new Moments();
        for (let s = 0; s < 5000; s++) {
          model.update(method);
          moments.add(model.measure());
        }
        bins.push(moments);
      }
      const result = summarizeBins(bins, temperature, 16), reference = exact(temperature);
      const total = bins.reduce((all, bin) => all.merge(bin), new Moments());
      close(total.energy / 16, reference.energy / 16, 0.025, 'energy / spin');
      close(result.magnetization, reference.magnetization, 0.015, 'absolute magnetization');
      close(result.heatCapacity, reference.heatCapacity, 0.04, 'specific heat / spin');
      assert.ok(Number.isFinite(result.heatCapacityError));
      console.log(`${method} T=${temperature.toFixed(3)}: m=${result.magnetization.toFixed(4)} (exact ${reference.magnetization.toFixed(4)}), c=${result.heatCapacity.toFixed(4)} (exact ${reference.heatCapacity.toFixed(4)})`);
    });
  }
}

test('antiferromagnetic and noninteracting cases retain the correct statistics', () => {
  for (const coupling of [-1, 0]) {
    const temperature = 2.5, model = new IsingModel(4, coupling, temperature, 'ordered', seededRandom(32));
    const moments = new Moments();
    for (let i = 0; i < 5000; i++) model.update('metropolis');
    for (let i = 0; i < 120000; i++) {
      model.update('metropolis'); moments.add(model.measure());
    }
    const reference = exact(temperature, coupling);
    close(moments.magnetization, reference.magnetization, 0.015, 'uniform magnetization');
    close(moments.staggered, reference.staggered, 0.015, 'staggered magnetization');
    close(moments.heatCapacity(temperature, 16), reference.heatCapacity, 0.04, 'heat capacity');
  }
});

test('pooled variance retains between-bin fluctuations and jackknife matches direct deletion', () => {
  const samples = [100000001, 100000002, 100000004, 100000005, 100000006, 100000008];
  const bins = [new Moments(), new Moments(), new Moments()];
  samples.forEach((energy, index) => bins[Math.floor(index / 2)].add({ energy, magnetization: index / 6, staggered: 0 }));
  const result = summarizeBins(bins, 2, 16);
  const mean = samples.reduce((a, b) => a + b) / samples.length;
  const expected = samples.reduce((sum, e) => sum + (e - mean) ** 2, 0) / 5 / 4 / 16;
  close(result.heatCapacity, expected, 1e-9, 'stable pooled variance');
  const estimates = bins.map((_, i) => bins.filter((__, j) => i !== j)
    .reduce((all, bin) => all.merge(bin), new Moments()).heatCapacity(2, 16));
  const average = estimates.reduce((a, b) => a + b) / 3;
  close(result.heatCapacityError, Math.sqrt(2 / 3 * estimates.reduce((sum, e) => sum + (e - average) ** 2, 0)), 1e-9, 'jackknife');
});

test('temperature scaling and exact reference limits', () => {
  close(criticalTemperature(1), 2.269185314213022, 1e-12, 'Tc');
  assert.equal(exactMagnetization(0, 1), 1);
  assert.equal(exactMagnetization(4, 1), 0);
  close(exactMagnetization(1.2, 1), exactMagnetization(120, 100), 1e-12, 'T/J scaling');
  const a = new IsingModel(8, 1, 1.8, 'random', seededRandom(18));
  const b = new IsingModel(8, 100, 180, 'random', seededRandom(18));
  for (let i = 0; i < 50; i++) { a.update(); b.update(); }
  assert.deepEqual(a.spins, b.spins);
});
