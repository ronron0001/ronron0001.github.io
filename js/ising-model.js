/* Zero-field square-lattice Ising model; s = +/-1, k_B = 1. */
(function (root) {
  'use strict';

  class IsingModel {
    constructor(size, coupling, temperature, initial = 'random', random = Math.random) {
      if (!Number.isInteger(size) || size < 3 || size > 128 ||
          !Number.isFinite(coupling) || Math.abs(coupling) > 1e6 ||
          !Number.isFinite(temperature) || temperature < 0 || temperature > 1e6) {
        throw new RangeError('格子サイズは3〜128の整数、温度は0〜10⁶、|J|は10⁶以下にしてください。');
      }
      this.size = size;
      this.count = size * size;
      this.coupling = coupling;
      this.temperature = temperature;
      this.random = random;
      this.spins = new Int8Array(this.count);
      this.neighbors = new Int32Array(4 * this.count);
      this.cluster = new Int32Array(this.count);
      for (let x = 0; x < size; x++) {
        for (let y = 0; y < size; y++) {
          const i = x * size + y;
          this.spins[i] = initial === 'ordered'
            ? (coupling < 0 && (x + y) % 2 ? -1 : 1)
            : (random() < 0.5 ? 1 : -1);
          this.neighbors.set([
            ((x + 1) % size) * size + y,
            ((x + size - 1) % size) * size + y,
            x * size + (y + 1) % size,
            x * size + (y + size - 1) % size
          ], 4 * i);
        }
      }
    }

    deltaEnergy(i) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += this.spins[this.neighbors[4 * i + k]];
      return 2 * this.coupling * this.spins[i] * sum;
    }

    metropolisSweep() {
      // At J=0, independent redraws avoid the parity cycle of always-accepted flips.
      if (this.coupling === 0) {
        for (let i = 0; i < this.count; i++) this.spins[i] = this.random() < 0.5 ? 1 : -1;
        return;
      }
      for (let attempt = 0; attempt < this.count; attempt++) {
        const i = Math.floor(this.random() * this.count);
        const dE = this.deltaEnergy(i);
        if (dE <= 0 || (this.temperature > 0 && this.random() < Math.exp(-dE / this.temperature))) {
          this.spins[i] *= -1;
        }
      }
    }

    wolffStep() {
      if (this.coupling <= 0 || this.temperature <= 0) {
        throw new RangeError('Wolff更新はJ > 0、T > 0で使用します。');
      }
      const probability = -Math.expm1(-2 * this.coupling / this.temperature);
      const seed = Math.floor(this.random() * this.count);
      const spin = this.spins[seed];
      let length = 1;
      this.cluster[0] = seed;
      this.spins[seed] = -spin; // Mark membership immediately; a site is added once.
      for (let head = 0; head < length; head++) {
        const i = this.cluster[head];
        for (let k = 0; k < 4; k++) {
          const neighbor = this.neighbors[4 * i + k];
          if (this.spins[neighbor] === spin && this.random() < probability) {
            this.spins[neighbor] = -spin;
            this.cluster[length++] = neighbor;
          }
        }
      }
      return length;
    }

    update(method = 'hybrid') {
      this.metropolisSweep();
      // Fixed composition preserves the Boltzmann distribution. Do not stop a
      // variable number of clusters when their cumulative size reaches N^2:
      // that state-dependent sampling schedule can bias measurements.
      if (method === 'hybrid' && this.coupling > 0 && this.temperature > 0) this.wolffStep();
    }

    measure() {
      let energy = 0, magnetization = 0, staggered = 0;
      for (let i = 0; i < this.count; i++) {
        const spin = this.spins[i];
        magnetization += spin;
        staggered += spin * ((Math.floor(i / this.size) + i % this.size) % 2 ? -1 : 1);
        // Right and down bonds only: each periodic bond is counted once.
        energy -= this.coupling * spin *
          (this.spins[this.neighbors[4 * i]] + this.spins[this.neighbors[4 * i + 2]]);
      }
      return { energy, magnetization: magnetization / this.count, staggered: staggered / this.count };
    }
  }

  class Moments {
    constructor() {
      this.n = 0;
      this.energy = 0;
      this.energyM2 = 0;
      this.magnetization = 0;
      this.staggered = 0;
    }

    add(sample) {
      this.n++;
      const delta = sample.energy - this.energy;
      this.energy += delta / this.n;
      this.energyM2 += delta * (sample.energy - this.energy);
      this.magnetization += (Math.abs(sample.magnetization) - this.magnetization) / this.n;
      this.staggered += (Math.abs(sample.staggered) - this.staggered) / this.n;
    }

    merge(other) {
      if (!other.n) return this;
      const total = this.n + other.n;
      const delta = other.energy - this.energy;
      this.energyM2 += other.energyM2 + delta * delta * this.n * other.n / total;
      this.energy += delta * other.n / total;
      this.magnetization += (other.magnetization - this.magnetization) * other.n / total;
      this.staggered += (other.staggered - this.staggered) * other.n / total;
      this.n = total;
      return this;
    }

    heatCapacity(temperature, count) {
      if (temperature <= 0 || this.n < 2) throw new RangeError('比熱にはT > 0と2点以上の測定が必要です。');
      return Math.max(0, this.energyM2) / (this.n - 1) / temperature / temperature / count;
    }
  }

  function summarizeBins(bins, temperature, count) {
    const total = bins.reduce((all, bin) => all.merge(bin), new Moments());
    // Delete-one-block jackknife; blocks must exceed the autocorrelation time.
    const estimates = bins.map(bin => {
      const remaining = new Moments();
      remaining.n = total.n - bin.n;
      remaining.energy = total.energy + (total.energy - bin.energy) * bin.n / remaining.n;
      const delta = bin.energy - remaining.energy;
      remaining.energyM2 = Math.max(0, total.energyM2 - bin.energyM2 -
        delta * delta * remaining.n * bin.n / total.n);
      return {
        magnetization: (total.magnetization * total.n - bin.magnetization * bin.n) / remaining.n,
        staggered: (total.staggered * total.n - bin.staggered * bin.n) / remaining.n,
        heatCapacity: remaining.heatCapacity(temperature, count)
      };
    });
    const result = { magnetization: total.magnetization, staggered: total.staggered,
      heatCapacity: total.heatCapacity(temperature, count) };
    for (const key of ['magnetization', 'staggered', 'heatCapacity']) {
      const mean = estimates.reduce((sum, value) => sum + value[key], 0) / bins.length;
      result[key + 'Error'] = Math.sqrt((bins.length - 1) / bins.length *
        estimates.reduce((sum, value) => sum + (value[key] - mean) ** 2, 0));
    }
    return result;
  }

  function criticalTemperature(coupling) {
    return 2 * Math.abs(coupling) / Math.log(1 + Math.sqrt(2));
  }

  function exactMagnetization(temperature, coupling) {
    if (coupling <= 0 || temperature >= criticalTemperature(coupling)) return 0;
    if (temperature === 0) return 1;
    return (1 - Math.sinh(2 * coupling / temperature) ** -4) ** 0.125;
  }

  const api = { IsingModel, Moments, summarizeBins, criticalTemperature, exactMagnetization };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Ising = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
