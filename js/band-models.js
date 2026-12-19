/* Noninteracting, single-valley BM model and square-lattice Harper model. */
(function installBands(root) {
  'use strict';
  const numerics = typeof module !== 'undefined' && module.exports ? require('./spectral-numerics.js') : root.SpectralNumerics;
  const TAU = 2 * Math.PI, aGraphene = 0.246; // nm
  function matrix(n) { return { n, real: new Float64Array(n * n), imag: new Float64Array(n * n) }; }
  function bond(h, i, j, real, imag = 0) {
    h.real[i * h.n + j] += real; h.imag[i * h.n + j] += imag;
    h.real[j * h.n + i] += real; h.imag[j * h.n + i] -= imag;
  }
  function eigenvalues(h) { return numerics.hermitianEigenvalues(h.real, h.imag, h.n); }
  function finite(value, lo, hi, name, integer = false) {
    if (!Number.isFinite(value) || value < lo || value > hi || (integer && !Number.isInteger(value))) throw new RangeError(`${name} は${lo}〜${hi}${integer ? 'の整数' : ''}にしてください。`);
  }

  class BMModel {
    constructor({ theta = 1.05, w0 = 80, w1 = 110, hv = 600, cutoff = 2 } = {}) {
      finite(theta, 0.5, 5, 'ねじれ角'); finite(w0, 0, 200, 'w₀'); finite(w1, 0, 200, 'w₁');
      finite(hv, 400, 800, 'ℏvF'); finite(cutoff, 1, 4, '打ち切りR', true);
      Object.assign(this, { theta, w0, w1, hv, cutoff });
      this.angle = theta * Math.PI / 180;
      this.ktheta = 2 * (4 * Math.PI / (3 * aGraphene)) * Math.sin(this.angle / 2);
      this.moireLength = aGraphene / (2 * Math.sin(this.angle / 2));
      // q_j/k_theta = R_(2 pi j/3) (0,-1), b1=q2-q1, b2=q3-q1.
      this.b1 = [Math.sqrt(3) / 2, 1.5]; this.b2 = [-Math.sqrt(3) / 2, 1.5];
      this.vectors = []; this.index = new Map();
      for (let m = -cutoff; m <= cutoff; m++) for (let n = -cutoff; n <= cutoff; n++) {
        if (Math.max(Math.abs(m), Math.abs(n), Math.abs(m + n)) > cutoff) continue;
        this.index.set(`${m},${n}`, this.vectors.length);
        this.vectors.push({ m, n, x: m * this.b1[0] + n * this.b2[0], y: m * this.b1[1] + n * this.b2[1] });
      }
      this.dimension = 4 * this.vectors.length;
    }
    hamiltonian(kx, ky) { // momenta in units of k_theta, origin at K_m
      const h = matrix(this.dimension), gCount = this.vectors.length;
      for (let g = 0; g < gCount; g++) {
        const v = this.vectors[g];
        for (let layer = 0; layer < 2; layer++) {
          const x = kx + v.x, y = ky + v.y - layer; // layer 2 basis: k+G+q1
          const phi = (layer === 0 ? 1 : -1) * this.angle / 2;
          const px = Math.cos(phi) * x + Math.sin(phi) * y;
          const py = -Math.sin(phi) * x + Math.cos(phi) * y;
          const i = 2 * (layer * gCount + g), scale = -this.hv * this.ktheta;
          bond(h, i, i + 1, scale * px, -scale * py);
        }
        // <1,G|H|2,G'> = T_j for G'=G, G+b1, G+b2.
        for (const [j, dm, dn] of [[0, 0, 0], [1, 1, 0], [2, 0, 1]]) {
          const next = this.index.get(`${v.m + dm},${v.n + dn}`);
          if (next === undefined) continue;
          const i = 2 * g, k = 2 * (gCount + next), phi = TAU * j / 3;
          bond(h, i, k, this.w0); bond(h, i + 1, k + 1, this.w0);
          bond(h, i, k + 1, this.w1 * Math.cos(phi), -this.w1 * Math.sin(phi));
          bond(h, i + 1, k, this.w1 * Math.cos(phi), this.w1 * Math.sin(phi));
        }
      }
      return h;
    }
    energies(kx, ky) { return eigenvalues(this.hamiltonian(kx, ky)); }
    central(kx, ky, count = 8) {
      const values = this.energies(kx, ky), middle = values.length / 2;
      return values.slice(middle - count / 2, middle + count / 2);
    }
  }
  // These vertices form one moire BZ edge and the line to its centre.
  const bmVertices = [
    { label: 'Kₘ', x: 0, y: 0 }, { label: 'Γₘ', x: Math.sqrt(3) / 2, y: 0.5 },
    { label: 'Mₘ', x: 0, y: 0.5 }, { label: 'K′ₘ', x: 0, y: 1 }
  ];
  function bmPath(steps) {
    finite(steps, 4, 40, '経路の分割数', true);
    const points = [], ticks = [{ x: 0, label: bmVertices[0].label }]; let distance = 0;
    for (let segment = 0; segment < bmVertices.length - 1; segment++) {
      const from = bmVertices[segment], to = bmVertices[segment + 1];
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      for (let j = segment === 0 ? 0 : 1; j <= steps; j++) {
        const t = j / steps;
        points.push({ x: from.x + t * (to.x - from.x), y: from.y + t * (to.y - from.y), distance: distance + t * length });
      }
      distance += length; ticks.push({ x: distance, label: to.label });
    }
    return { points, ticks };
  }
  function bmCalculation(parameters, progress) {
    const model = new BMModel(parameters), path = bmPath(parameters.steps), bands = [];
    for (let i = 0; i < path.points.length; i++) {
      const k = path.points[i]; bands.push(model.central(k.x, k.y));
      progress({ text: `BMバンドを計算中：${i + 1}/${path.points.length}点`, fraction: (i + 1) / (path.points.length + 4) });
    }
    // Same energy reference for both truncations: no independent shifts.
    const larger = new BMModel({ ...parameters, cutoff: parameters.cutoff + 1 });
    let cutoffDifference = 0;
    for (let i = 0; i < bmVertices.length; i++) {
      const k = bmVertices[i], fine = larger.central(k.x, k.y, 2), coarse = bands[i * parameters.steps].slice(3, 5);
      cutoffDifference = Math.max(cutoffDifference, ...fine.map((e, j) => Math.abs(e - coarse[j])));
      progress({ text: `打ち切りR=${parameters.cutoff}→${parameters.cutoff + 1}を確認中：${i + 1}/4点`, fraction: (path.points.length + i + 1) / (path.points.length + 4) });
    }
    return { parameters, path, bands, dimension: model.dimension, moireLength: model.moireLength,
      ktheta: model.ktheta, alpha: model.w1 / (model.hv * model.ktheta), cutoffDifference,
      widths: [3, 4].map(b => Math.max(...bands.map(row => row[b])) - Math.min(...bands.map(row => row[b]))) };
  }

  function hexagonalMesh(divisions) {
    finite(divisions, 2, 24, '面の分割数', true);
    // Gamma-centred coordinates in k_theta units. The first corner is K_m.
    const corners = Array.from({ length: 6 }, (_, i) => {
      const angle = (210 + 60 * i) * Math.PI / 180;
      return { x: Math.cos(angle), y: Math.sin(angle) };
    });
    const points = [], triangles = [], lookup = new Map();
    function vertex(x, y) {
      const key = `${Math.round(x * 1e11)},${Math.round(y * 1e11)}`;
      if (!lookup.has(key)) { lookup.set(key, points.length); points.push({ x, y }); }
      return lookup.get(key);
    }
    for (let sector = 0; sector < 6; sector++) {
      const a = corners[sector], b = corners[(sector + 1) % 6], local = new Map();
      for (let i = 0; i <= divisions; i++) for (let j = 0; j <= divisions - i; j++) {
        local.set(`${i},${j}`, vertex((i * a.x + j * b.x) / divisions, (i * a.y + j * b.y) / divisions));
      }
      for (let i = 0; i < divisions; i++) for (let j = 0; j < divisions - i; j++) {
        const p = local.get(`${i},${j}`), q = local.get(`${i + 1},${j}`), r = local.get(`${i},${j + 1}`);
        triangles.push(p, q, r);
        if (i + j < divisions - 1) triangles.push(q, local.get(`${i + 1},${j + 1}`), r);
      }
    }
    return { points, triangles, corners };
  }

  function bmSurface(parameters, progress) {
    finite(parameters.cutoff, 1, 3, '平面波の範囲', true);
    const model = new BMModel(parameters), mesh = hexagonalMesh(parameters.divisions), energies = [];
    const center = { x: Math.sqrt(3) / 2, y: 0.5 }, reference = model.central(0, 0, 2);
    const referenceEnergy = (reference[0] + reference[1]) / 2;
    for (let i = 0; i < mesh.points.length; i++) {
      const k = mesh.points[i];
      energies.push(model.central(k.x + center.x, k.y + center.y, 12).map(e => e - referenceEnergy));
      if (i % 4 === 0 || i + 1 === mesh.points.length) progress({ text: `六角形内のバンドを計算中… ${Math.round(100 * (i + 1) / mesh.points.length)}%`, fraction: (i + 1) / mesh.points.length });
    }
    return { parameters, mesh, energies, referenceEnergy, moireLength: model.moireLength, ktheta: model.ktheta,
      alpha: model.w1 / (model.hv * model.ktheta), widths: [5, 6].map(b => Math.max(...energies.map(row => row[b])) - Math.min(...energies.map(row => row[b]))) };
  }

  function gcd(a, b) { while (b) [a, b] = [b, a % b]; return a; }
  function flux(p, q) {
    finite(q, 1, 100, '分母q', true); finite(p, 0, q, '分子p', true);
    const d = gcd(p, q); return { p: p / d, q: q / d };
  }
  function harper(p, q, ratio, phaseX = 0, ky = 0) {
    finite(ratio, 0, 2, 'tᵧ/tₓ'); ({ p, q } = flux(p, q));
    const h = matrix(q);
    for (let m = 0; m < q; m++) {
      h.real[m * q + m] = -2 * ratio * Math.cos(TAU * p * m / q + ky);
    }
    for (let m = 0; m < q; m++) {
      const phase = m === q - 1 ? phaseX : 0;
      // Addition is essential at q=1 and q=2: distinct bonds coincide.
      bond(h, m, (m + 1) % q, -Math.cos(phase), -Math.sin(phase));
    }
    return h;
  }
  function bandEdges(p, q, ratio = 1) {
    ({ p, q } = flux(p, q));
    // Chambers relation: extrema at (q kx, q ky)=(0,0),(pi,pi).
    const first = harper(p, q, ratio, 0, 0), second = harper(p, q, ratio, Math.PI, Math.PI / q);
    const a = numerics.symmetricEigenvalues(first.real, q), b = numerics.symmetricEigenvalues(second.real, q);
    return a.map((e, i) => ({ min: Math.min(e, b[i]), max: Math.max(e, b[i]) }));
  }
  function butterflyCalculation({ maxQ, ratio }, progress) {
    finite(maxQ, 8, 100, '最大分母Q', true); finite(ratio, 0, 2, 'tᵧ/tₓ');
    const fractions = [{ p: 0, q: 1 }, { p: 1, q: 1 }];
    for (let q = 2; q <= maxQ; q++) for (let p = 1; p < q; p++) if (gcd(p, q) === 1) fractions.push({ p, q });
    fractions.sort((a, b) => a.p / a.q - b.p / b.q);
    const columns = [];
    for (const f of fractions) {
      columns.push({ ...f, bands: bandEdges(f.p, f.q, ratio) });
      if (columns.length % 10 === 0) progress({ text: `磁束ごとのバンドを計算中：${columns.length}/${fractions.length}`, fraction: columns.length / fractions.length });
    }
    return { maxQ, ratio, columns };
  }
  function harperCut({ p, q, ratio }, progress) {
    ({ p, q } = flux(p, q)); const points = [];
    for (let i = 0; i <= 80; i++) {
      const ky = -Math.PI + TAU * i / 80;
      points.push({ ky, energies: eigenvalues(harper(p, q, ratio, 0, ky)) });
      if (i % 10 === 0) progress({ text: `磁気サブバンドを計算中：${i + 1}/81点`, fraction: (i + 1) / 81 });
    }
    return { p, q, ratio, points, edges: bandEdges(p, q, ratio) };
  }
  function run(kind, parameters, progress = () => {}) {
    if (kind === 'bm-surface') return bmSurface(parameters, progress);
    if (kind === 'bm') { finite(parameters.cutoff, 1, 3, '打ち切りR', true); return bmCalculation(parameters, progress); }
    if (kind === 'butterfly') return butterflyCalculation(parameters, progress);
    if (kind === 'harper-cut') return harperCut(parameters, progress);
    throw new Error('未知の計算です。');
  }
  const api = { BMModel, bmPath, bmVertices, hexagonalMesh, harper, eigenvalues, bandEdges, flux, run, source: () => `(${installBands.toString()})(self);` };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BandModels = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
