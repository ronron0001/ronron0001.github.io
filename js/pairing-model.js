/* Uniform s-wave BCS mean field for the attractive square-lattice Hubbard model.
 * Energies in t, k_B = a = hbar = 1. This is NOT a Hubbard-model QMC solver. */
(function installPairing(root) {
  'use strict';
  const XY_CRITICAL_RATIO = 0.893;
  function kernel(energy, temperature) {
    if (temperature === 0) return { f: 1 / energy, b: -1 / (2 * energy ** 3) };
    const x = energy / (2 * temperature);
    if (x < 0.001) {
      const x2 = x * x;
      return { f: (1 - x2 / 3 + 2 * x2 * x2 / 15) / (2 * temperature),
        b: (-1 / 3 + 4 * x2 / 15 - 17 * x2 * x2 / 105) / (8 * temperature ** 3) };
    }
    const tanh = Math.tanh(x), f = tanh / energy;
    return { f, b: ((1 - tanh * tanh) / (2 * temperature) - f) / (2 * energy * energy) };
  }

  class PairingModel {
    constructor(attraction, density, mesh = 64) {
      if (!Number.isFinite(attraction) || attraction <= 0 || attraction > 100 ||
          !Number.isFinite(density) || density <= 0 || density >= 2 ||
          !Number.isInteger(mesh) || mesh < 16 || mesh > 256 || mesh % 2) {
        throw new RangeError('U > 0、0 < n < 2、Mは16〜256の偶数にしてください。');
      }
      this.attraction = attraction; this.density = density; this.mesh = mesh; this.count = mesh * mesh;
      this.band = new Float64Array(this.count); this.velocity2 = new Float64Array(this.count);
      this.curvature = new Float64Array(this.count); this.kx = new Float64Array(this.count); this.ky = new Float64Array(this.count);
      for (let x = 0; x < mesh; x++) for (let y = 0; y < mesh; y++) {
        const kx = -Math.PI + 2 * Math.PI * (x + 0.5) / mesh, ky = -Math.PI + 2 * Math.PI * (y + 0.5) / mesh;
        const i = x * mesh + y;
        this.kx[i] = kx; this.ky[i] = ky;
        this.band[i] = -2 * (Math.cos(kx) + Math.cos(ky));
        this.velocity2[i] = 2 * (Math.sin(kx) ** 2 + Math.sin(ky) ** 2); // (vx^2+vy^2)/2
        this.curvature[i] = Math.cos(kx) + Math.cos(ky); // (dxx epsilon+dyy epsilon)/2
      }
    }

    integrals(q, mu, temperature) {
      let gap = 0, density = 0, gq = 0, gm = 0, nm = 0, stiffness = 0, diamagnetic = 0;
      for (let i = 0; i < this.count; i++) {
        const xi = this.band[i] - mu, energy = Math.sqrt(xi * xi + q);
        const { f, b } = kernel(energy, temperature);
        const nk = 1 - xi * f;
        gap += f / 2; density += nk; gq += b / 2; gm -= xi * b; nm += f + 2 * xi * xi * b;
        // Integration by parts in the periodic Brillouin zone. This positive
        // expression vanishes continuously at Delta=0 without subtracting two
        // large normal-state responses on an incompletely converged mesh.
        stiffness -= this.velocity2[i] * q * b / 2;
        const sechOverT = temperature > 0 ? (1 - Math.tanh(energy / (2 * temperature)) ** 2) / (2 * temperature) : 0;
        diamagnetic += (this.curvature[i] * nk - this.velocity2[i] * sechOverT) / 4;
      }
      return { gap: this.attraction * gap / this.count - 1, number: density / this.count - this.density,
        density: density / this.count, gq: this.attraction * gq / this.count, gm: this.attraction * gm / this.count,
        nq: gm / this.count, nm: nm / this.count, stiffness: stiffness / this.count,
        directStiffness: diamagnetic / this.count };
    }

    chemicalPotential(q, temperature) {
      const t = Math.max(temperature, 1e-8);
      let lo = -8 - this.attraction - 40 * t, hi = -lo;
      for (let iteration = 0; iteration < 60; iteration++) {
        const mu = (lo + hi) / 2;
        let density = 0;
        for (const epsilon of this.band) {
          const xi = epsilon - mu, energy = Math.sqrt(xi * xi + q);
          density += 1 - xi * kernel(energy, t).f;
        }
        density /= this.count;
        if (Math.abs(density - this.density) < 2e-11) return mu;
        if (density < this.density) lo = mu; else hi = mu;
      }
      return (lo + hi) / 2;
    }

    pairingTemperature() {
      let lo = 1e-5, hi = this.attraction / 4 + 1e-4;
      const at = t => this.integrals(0, this.chemicalPotential(0, t), t).gap;
      if (at(lo) <= 0) throw new Error('この運動量メッシュでは低温のpairingを分解できません。Mを増やすかUを大きくしてください。');
      for (let i = 0; i < 44; i++) {
        const mid = (lo + hi) / 2;
        if (at(mid) > 0) lo = mid; else hi = mid;
      }
      const temperature = (lo + hi) / 2;
      this.pairingResidual = Math.abs(at(temperature));
      if (this.pairingResidual > 1e-7) throw new Error('低温の運動量積分を分解できず、対形成温度の方程式が収束しません。Mを増やすかUを大きくしてください。');
      this.pairingT = temperature;
      return this.pairingT;
    }

    state(temperature, guess) {
      if (!Number.isFinite(temperature) || temperature < 0) throw new RangeError('温度は0以上の有限値にしてください。');
      if (this.pairingT === undefined) this.pairingTemperature();
      if (temperature >= this.pairingT) {
        const mu = this.chemicalPotential(0, temperature);
        const r = this.integrals(0, mu, temperature);
        return { temperature, delta: 0, q: 0, mu, physicalMu: mu - this.attraction * this.density / 2,
          stiffness: 0, directStiffness: r.directStiffness, density: r.density, residual: Math.abs(r.number), normal: true };
      }
      const bound = (this.attraction / 2) ** 2;
      let q = guess?.q > 0 ? guess.q : Math.max(bound * this.density * (2 - this.density) * (1 - temperature / this.pairingT), bound * 1e-5);
      let mu = guess?.mu ?? this.chemicalPotential(0, Math.max(temperature, 0.01));
      let result;
      for (let i = 0; i < 45; i++) {
        result = this.integrals(q, mu, temperature);
        if (Math.max(Math.abs(result.gap), Math.abs(result.number)) < 1e-9) break;
        const determinant = result.gq * result.nm - result.gm * result.nq;
        if (!Number.isFinite(determinant) || Math.abs(determinant) < 1e-18) break;
        const dq = (-result.gap * result.nm + result.gm * result.number) / determinant;
        const dm = (-result.gq * result.number + result.nq * result.gap) / determinant;
        const score = result.gap ** 2 + result.number ** 2;
        let accepted = false;
        for (let factor = 1; factor > 1e-7; factor /= 2) {
          const nextQ = q + factor * dq, nextMu = mu + factor * dm;
          if (!(nextQ > 0 && nextQ <= bound)) continue;
          const next = this.integrals(nextQ, nextMu, temperature);
          if (next.gap ** 2 + next.number ** 2 < score) { q = nextQ; mu = nextMu; accepted = true; break; }
        }
        if (!accepted) break;
      }
      result = this.integrals(q, mu, temperature);
      if (Math.max(Math.abs(result.gap), Math.abs(result.number)) > 1e-8) {
        // Safeguarded scalar solve at fixed density if Newton stalls.
        let lo = 0, hi = bound;
        for (let i = 0; i < 50; i++) {
          q = (lo + hi) / 2; mu = this.chemicalPotential(q, temperature);
          result = this.integrals(q, mu, temperature);
          if (Math.max(Math.abs(result.gap), Math.abs(result.number)) < 1e-9) break;
          if (result.gap > 0) lo = q; else hi = q;
        }
      }
      const residual = Math.max(Math.abs(result.gap), Math.abs(result.number));
      if (!Number.isFinite(residual) || residual > 1e-7) throw new Error('ギャップ・粒子数方程式が収束しませんでした。Mやパラメータを変更してください。');
      return { temperature, delta: Math.sqrt(q), q, mu, physicalMu: mu - this.attraction * this.density / 2,
        stiffness: result.stiffness, directStiffness: result.directStiffness, density: result.density, residual, normal: false };
    }

    phaseTemperature(ratio) {
      // The half-filled Hubbard model has pseudospin SU(2), not an XY order
      // parameter. Do not report a spurious finite BKT transition there.
      if (Math.abs(this.density - 1) < 1e-10) return null;
      if (this.pairingT === undefined) this.pairingTemperature();
      let lo = 0, hi = this.pairingT, guess;
      for (let i = 0; i < 30; i++) {
        const mid = (lo + hi) / 2;
        guess = this.state(mid, guess);
        if (ratio * guess.stiffness > mid) lo = mid; else hi = mid;
      }
      return (lo + hi) / 2;
    }

    transitions() {
      const pairing = this.pairingTemperature();
      return { pairing, nk: this.phaseTemperature(Math.PI / 2), xy: this.phaseTemperature(XY_CRITICAL_RATIO),
        halfFilled: Math.abs(this.density - 1) < 1e-10 };
    }
  }
  // Shared calculation: external workers and file:// Blob workers use the
  // same implementation and scientific model.
  function calculate(parameters, onProgress = () => {}) {
    const { attraction, density, mesh, points } = parameters;
    if (!Number.isInteger(points) || points < 21 || points > 121 || mesh > 128) throw new Error('温度点数は21〜121、Mは128以下にしてください。');
    onProgress({ type: 'progress', text: 'ギャップ・粒子数方程式からpairing温度と位相の温度スケールを計算中…' });
    const coarse = new PairingModel(attraction, density, mesh);
    const coarseTransitions = coarse.transitions(), coarseGround = coarse.state(0);
    onProgress({ type: 'progress', text: `運動量メッシュを${mesh}→${2 * mesh}に増やして収束を確認中…` });
    const model = new PairingModel(attraction, density, 2 * mesh);
    const transitions = model.transitions(), ground = model.state(0);
    const relative = (a, b) => Math.abs(a - b) / Math.max(Math.abs(b), 1e-10);
    const differences = {
      pairing: relative(coarseTransitions.pairing, transitions.pairing),
      delta: relative(coarseGround.delta, ground.delta), stiffness: relative(coarseGround.stiffness, ground.stiffness)
    };
    for (const key of ['nk', 'xy']) if (transitions[key] !== null) differences[key] = relative(coarseTransitions[key], transitions[key]);
    const temperatures = Array.from({ length: points }, (_, i) => 1.15 * transitions.pairing * i / (points - 1));
    temperatures.push(transitions.pairing);
    if (!transitions.halfFilled) temperatures.push(transitions.nk, transitions.xy);
    temperatures.sort((a, b) => a - b);
    const states = [];
    let guess = ground;
    for (const temperature of [...new Set(temperatures)]) {
      guess = model.state(temperature, guess); states.push(guess);
      if (states.length % 10 === 0) onProgress({ type: 'progress', text: `Δ(T)・位相剛性を計算中：${states.length}/${temperatures.length}点` });
    }
    return { type: 'result', parameters, meshUsed: model.mesh, transitions, coarseTransitions,
      ground, differences, maxMeshDifference: Math.max(...Object.values(differences)), states,
      maxResidual: Math.max(model.pairingResidual, ...states.map(s => s.residual)),
      maxResponseDifference: Math.max(...states.map(s => Math.abs(s.stiffness - s.directStiffness))) };
  }

  function handleWorkerMessage({ data }) {
    try { root.postMessage(calculate(data, progress => root.postMessage(progress))); }
    catch (error) { root.postMessage({ type: 'error', text: error.message }); }
  }

  function workerSource() {
    // No fetch/importScripts here: file:// documents cannot import another
    // local file in a Worker. All code is supplied by this loaded script.
    return `(${installPairing.toString()})(self);\nself.onmessage = self.Pairing.handleWorkerMessage;`;
  }

  const api = { PairingModel, kernel, XY_CRITICAL_RATIO, calculate, handleWorkerMessage, workerSource };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Pairing = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
