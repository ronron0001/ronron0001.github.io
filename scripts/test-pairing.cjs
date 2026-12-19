'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { PairingModel, kernel } = require('../js/pairing-model.js');
function close(a, b, tol, name) { assert.ok(Math.abs(a - b) < tol, `${name}: ${a} vs ${b}`); }

test('self-consistent fixed-density gaps, normal state and both temperature estimates', () => {
  const model = new PairingModel(4, 0.5, 64), t = model.transitions();
  assert.ok(t.xy > 0 && t.xy < t.nk && t.nk < t.pairing);
  let previous = Infinity;
  for (const temperature of [0, t.xy, t.nk, 0.5, 0.99 * t.pairing, t.pairing, 1]) {
    const s = model.state(temperature);
    assert.ok(s.delta <= previous); previous = s.delta;
    close(s.density, 0.5, 1e-8, 'number equation');
    assert.ok(s.residual < 1e-8);
    if (temperature < t.pairing) close(model.integrals(s.q, s.mu, temperature).gap, 0, 1e-8, 'gap equation');
    else { assert.equal(s.delta, 0); assert.equal(s.stiffness, 0); }
    close(s.physicalMu, s.mu - 1, 1e-12, 'Hartree shift');
  }
  close(t.nk, Math.PI * model.state(t.nk).stiffness / 2, 1e-8, 'bare NK crossing');
  close(t.xy, 0.893 * model.state(t.xy).stiffness, 1e-8, 'XY mapping crossing');
  const coarse = new PairingModel(4, 0.5, 32).transitions();
  for (const key of ['pairing', 'nk', 'xy']) close(coarse[key], t[key], 1e-6, 'mesh convergence');
});

// Independent free-energy curvature with single-electron momenta k +/- Q/2.
function grandPotential(model, state, twist) {
  const { temperature: t, delta, mu } = state;
  let sum = 0;
  for (let i = 0; i < model.count; i++) {
    const plus = -2 * (Math.cos(model.kx[i] + twist / 2) + Math.cos(model.ky[i])) - mu;
    const minus = -2 * (Math.cos(model.kx[i] - twist / 2) + Math.cos(model.ky[i])) - mu;
    const xi = (plus + minus) / 2, asymmetry = (plus - minus) / 2;
    const e = Math.hypot(xi, delta);
    sum += xi - e - t * (Math.log1p(Math.exp(-(e + asymmetry) / t)) + Math.log1p(Math.exp(-(e - asymmetry) / t)));
  }
  return delta * delta / model.attraction + sum / model.count;
}
test('Cooper-pair phase stiffness agrees with independent twisted free-energy curvature', () => {
  const model = new PairingModel(4, 0.5, 64), s = model.state(0.2), h = 0.001;
  const curvature = (grandPotential(model, s, h) + grandPotential(model, s, -h) - 2 * grandPotential(model, s, 0)) / h ** 2;
  close(s.stiffness, curvature, 2e-7, 'phase stiffness normalization');
  close(s.stiffness, s.directStiffness, 1e-9, 'integration-by-parts identity');
});

test('particle-hole symmetry and the half-filling exception', () => {
  const a = new PairingModel(4, 0.5, 32), b = new PairingModel(4, 1.5, 32);
  close(a.pairingTemperature(), b.pairingTemperature(), 1e-9, 'symmetric pairing temperature');
  const sa = a.state(0.2), sb = b.state(0.2);
  close(sa.delta, sb.delta, 1e-8, 'symmetric gap');
  close(sa.mu, -sb.mu, 1e-8, 'effective chemical potential');
  close(sa.stiffness, sb.stiffness, 1e-8, 'symmetric stiffness');
  const half = new PairingModel(4, 1, 32), t = half.transitions();
  assert.equal(t.halfFilled, true); assert.equal(t.nk, null); assert.equal(t.xy, null);
  close(half.state(0).mu, 0, 1e-9, 'half-filled chemical potential');
});

test('strong attraction has the atomic gap and t squared over U phase stiffness', () => {
  const u = 100, n = 0.5, model = new PairingModel(u, n, 32), s = model.state(0);
  close(s.delta / (u * Math.sqrt(n * (2 - n)) / 2), 1, 0.002, 'atomic gap');
  close(s.mu / (-u * (1 - n) / 2), 1, 0.002, 'atomic chemical potential');
  close(s.stiffness / (n * (2 - n) / u), 1, 0.004, 'pair hopping scale');
});

test('gap kernel stays regular at zero excitation energy and inputs are guarded', () => {
  const k = kernel(0, 0.2);
  close(k.f, 2.5, 1e-12, 'kernel limit');
  close(k.b, -1 / (24 * 0.2 ** 3), 1e-12, 'derivative limit');
  for (const parameters of [[0, 1, 32], [4, 0, 32], [4, 2, 32], [4, 0.5, 17]]) {
    assert.throws(() => new PairingModel(...parameters), RangeError);
  }
  assert.throws(() => new PairingModel(4, 0.5).state(-1), RangeError);
});

test('an unresolved weak-coupling normal-state root cannot be reported as a transition', () => {
  assert.throws(() => new PairingModel(1, 0.5, 64).pairingTemperature(), /分解できず/);
});
