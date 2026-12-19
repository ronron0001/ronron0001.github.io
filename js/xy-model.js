/* Classical square-lattice XY ferromagnet, periodic boundaries, k_B = 1. */
(function (root) {
  'use strict';
  const TAU = 2 * Math.PI;

  class XYModel {
    constructor(size, coupling, temperature, initial = 'random', random = Math.random) {
      if (!Number.isInteger(size) || size < 4 || size > 96 ||
          !Number.isFinite(coupling) || coupling <= 0 || coupling > 1e4 ||
          !Number.isFinite(temperature) || temperature < 0 || temperature > 1e4) {
        throw new RangeError('Nは4〜96の整数、Jは0より大きく10⁴以下、Tは0〜10⁴にしてください。');
      }
      this.size = size; this.count = size * size;
      this.coupling = coupling; this.temperature = temperature; this.random = random;
      this.angles = new Float64Array(this.count);
      this.cos = new Float64Array(this.count); this.sin = new Float64Array(this.count);
      this.neighbors = new Int32Array(4 * this.count);
      this.cluster = new Int32Array(this.count);
      this.marked = new Uint8Array(this.count);
      this.projection = new Float64Array(this.count);
      for (let x = 0; x < size; x++) for (let y = 0; y < size; y++) {
        const i = x * size + y;
        this.setAngle(i, initial === 'ordered' ? 0 : random() * TAU);
        this.neighbors.set([((x + 1) % size) * size + y, ((x + size - 1) % size) * size + y,
          x * size + (y + 1) % size, x * size + (y + size - 1) % size], 4 * i);
      }
    }

    setAngle(i, angle) {
      this.angles[i] = ((angle % TAU) + TAU) % TAU;
      this.cos[i] = Math.cos(this.angles[i]); this.sin[i] = Math.sin(this.angles[i]);
    }

    deltaEnergy(i, angle) {
      let hx = 0, hy = 0;
      for (let k = 0; k < 4; k++) {
        const j = this.neighbors[4 * i + k]; hx += this.cos[j]; hy += this.sin[j];
      }
      return -this.coupling * ((Math.cos(angle) - this.cos[i]) * hx + (Math.sin(angle) - this.sin[i]) * hy);
    }

    metropolisSweep() {
      for (let n = 0; n < this.count; n++) {
        const i = Math.floor(this.random() * this.count);
        // Symmetric angular proposal; no adaptation during measurement.
        const angle = this.angles[i] + (this.random() - 0.5) * Math.PI;
        const dE = this.deltaEnergy(i, angle);
        if (dE <= 0 || (this.temperature > 0 && this.random() < Math.exp(-dE / this.temperature))) this.setAngle(i, angle);
      }
    }

    wolffStep() {
      if (this.temperature <= 0) throw new RangeError('Wolff更新にはT > 0が必要です。');
      const axis = this.random() * TAU, rx = Math.cos(axis), ry = Math.sin(axis);
      this.marked.fill(0);
      for (let i = 0; i < this.count; i++) this.projection[i] = this.cos[i] * rx + this.sin[i] * ry;
      const seed = Math.floor(this.random() * this.count);
      this.cluster[0] = seed; this.marked[seed] = 1;
      let length = 1;
      for (let head = 0; head < length; head++) {
        const i = this.cluster[head];
        for (let k = 0; k < 4; k++) {
          const j = this.neighbors[4 * i + k];
          if (this.marked[j]) continue;
          const product = this.projection[i] * this.projection[j];
          if (product > 0 && this.random() < -Math.expm1(-2 * this.coupling * product / this.temperature)) {
            this.marked[j] = 1; this.cluster[length++] = j;
          }
        }
      }
      for (let k = 0; k < length; k++) {
        const i = this.cluster[k], p = this.projection[i];
        this.setAngle(i, Math.atan2(this.sin[i] - 2 * p * ry, this.cos[i] - 2 * p * rx));
      }
      return length;
    }

    update(method = 'hybrid') {
      this.metropolisSweep();
      // A fixed number of kernels per observation avoids size-dependent sampling.
      if (method === 'hybrid' && this.temperature > 0) this.wolffStep();
    }

    vortices() {
      const dx = new Float64Array(this.count), dy = new Float64Array(this.count);
      for (let i = 0; i < this.count; i++) {
        const right = this.neighbors[4 * i], up = this.neighbors[4 * i + 2];
        dx[i] = Math.atan2(this.sin[right] * this.cos[i] - this.cos[right] * this.sin[i],
          this.cos[right] * this.cos[i] + this.sin[right] * this.sin[i]);
        dy[i] = Math.atan2(this.sin[up] * this.cos[i] - this.cos[up] * this.sin[i],
          this.cos[up] * this.cos[i] + this.sin[up] * this.sin[i]);
      }
      let positive = 0, negative = 0, ambiguous = 0;
      const charges = new Int8Array(this.count);
      for (let i = 0; i < this.count; i++) {
        const right = this.neighbors[4 * i], up = this.neighbors[4 * i + 2];
        // Counterclockwise in physical coordinates (y points up on the canvas).
        // Reuse oriented links with opposite signs to preserve net neutrality.
        const winding = dx[i] + dy[right] - dx[up] - dy[i];
        const q = Math.round(winding / TAU);
        charges[i] = q;
        if (q > 0) positive += q; else negative -= q;
        if ([dx[i], dy[right], dx[up], dy[i]].some(a => Math.abs(Math.abs(a) - Math.PI) < 1e-10)) ambiguous++;
      }
      return { charges, positive, negative, net: positive - negative,
        density: (positive + negative) / this.count, ambiguous };
    }

    measure() {
      let cx = 0, cy = 0, ix = 0, iy = 0, mx = 0, my = 0;
      for (let i = 0; i < this.count; i++) {
        const right = this.neighbors[4 * i], up = this.neighbors[4 * i + 2];
        cx += this.cos[i] * this.cos[right] + this.sin[i] * this.sin[right];
        cy += this.cos[i] * this.cos[up] + this.sin[i] * this.sin[up];
        ix += this.sin[i] * this.cos[right] - this.cos[i] * this.sin[right];
        iy += this.sin[i] * this.cos[up] - this.cos[i] * this.sin[up];
        mx += this.cos[i]; my += this.sin[i];
      }
      // At zero twist and field <Ix>=<Iy>=0 by symmetry. The squared TOTAL
      // directional currents are required here, not the sum of bond squares.
      const stiffness = this.coupling * (cx + cy) / (2 * this.count) -
        (this.temperature > 0 ? this.coupling ** 2 * (ix * ix + iy * iy) / (2 * this.count * this.temperature) : 0);
      return { energy: -this.coupling * (cx + cy), magnetization: Math.hypot(mx, my) / this.count,
        stiffness, cx, cy, ix, iy };
    }

    correlation() {
      const result = new Float64Array(Math.floor(this.size / 2) + 1);
      result[0] = 1;
      for (let r = 1; r < result.length; r++) {
        let sum = 0;
        for (let x = 0; x < this.size; x++) for (let y = 0; y < this.size; y++) {
          const i = x * this.size + y;
          const a = ((x + r) % this.size) * this.size + y, b = x * this.size + (y + r) % this.size;
          sum += this.cos[i] * (this.cos[a] + this.cos[b]) + this.sin[i] * (this.sin[a] + this.sin[b]);
        }
        result[r] = sum / (2 * this.count);
      }
      return result;
    }
  }

  class Moments {
    constructor() { this.n = 0; this.energy = 0; this.energyM2 = 0; this.stiffness = 0; this.density = 0; this.magnetization = 0; }
    add(sample) {
      this.n++;
      const delta = sample.energy - this.energy;
      this.energy += delta / this.n;
      this.energyM2 += delta * (sample.energy - this.energy);
      for (const key of ['stiffness', 'density', 'magnetization']) this[key] += (sample[key] - this[key]) / this.n;
    }
    merge(other) {
      if (!other.n) return this;
      const n = this.n + other.n, delta = other.energy - this.energy;
      this.energyM2 += other.energyM2 + delta * delta * this.n * other.n / n;
      this.energy += delta * other.n / n;
      for (const key of ['stiffness', 'density', 'magnetization']) this[key] += (other[key] - this[key]) * other.n / n;
      this.n = n; return this;
    }
    capacity(temperature, count) {
      if (temperature <= 0 || this.n < 2) throw new RangeError('比熱にはT > 0と2サンプル以上が必要です。');
      return Math.max(0, this.energyM2) / (this.n - 1) / temperature ** 2 / count;
    }
  }

  function summarize(bins, temperature, count) {
    if (bins.length < 2 || bins.some(b => b.n < 2)) throw new RangeError('各Binに2点以上、Bin数2以上が必要です。');
    const total = bins.reduce((all, bin) => all.merge(bin), new Moments());
    const estimates = bins.map(bin => {
      const rest = new Moments(); rest.n = total.n - bin.n;
      rest.energy = total.energy + (total.energy - bin.energy) * bin.n / rest.n;
      rest.energyM2 = Math.max(0, total.energyM2 - bin.energyM2 -
        (bin.energy - rest.energy) ** 2 * rest.n * bin.n / total.n);
      for (const key of ['stiffness', 'density', 'magnetization']) rest[key] = (total[key] * total.n - bin[key] * bin.n) / rest.n;
      rest.heatCapacity = rest.capacity(temperature, count); return rest;
    });
    const result = { stiffness: total.stiffness, density: total.density, magnetization: total.magnetization,
      heatCapacity: total.capacity(temperature, count) };
    for (const key of Object.keys(result)) {
      const mean = estimates.reduce((sum, b) => sum + b[key], 0) / bins.length;
      result[key + 'Error'] = Math.sqrt((bins.length - 1) / bins.length * estimates.reduce((sum, b) => sum + (b[key] - mean) ** 2, 0));
    }
    return result;
  }
  const api = { XYModel, Moments, summarize };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.XY = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
