/* Small dense Hermitian eigensolver: real symmetric Householder + implicit QL.
 * No network dependency. Eigenvalues only; input arrays are not modified. */
(function installNumerics(root) {
  'use strict';
  function symmetricEigenvalues(matrix, n) {
    if (!Number.isInteger(n) || n < 1 || matrix.length !== n * n) throw new Error('行列のサイズが不正です。');
    const a = Float64Array.from(matrix), d = new Float64Array(n), e = new Float64Array(n);
    const v = new Float64Array(n), w = new Float64Array(n);
    for (const x of a) if (!Number.isFinite(x)) throw new Error('行列に有限でない値があります。');
    for (let k = 0; k < n - 2; k++) {
      d[k] = a[k * n + k];
      let norm = 0;
      for (let i = k + 1; i < n; i++) { v[i] = a[i * n + k]; norm = Math.hypot(norm, v[i]); }
      if (norm < 1e-28) { e[k] = 0; continue; }
      const alpha = v[k + 1] >= 0 ? -norm : norm;
      v[k + 1] -= alpha;
      let vv = 0;
      for (let i = k + 1; i < n; i++) vv += v[i] * v[i];
      const scale = 1 / Math.sqrt(vv);
      for (let i = k + 1; i < n; i++) v[i] *= scale;
      let dot = 0;
      for (let i = k + 1; i < n; i++) {
        let sum = 0;
        for (let j = k + 1; j < n; j++) sum += a[i * n + j] * v[j];
        w[i] = sum; dot += v[i] * sum;
      }
      for (let i = k + 1; i < n; i++) w[i] = 2 * (w[i] - dot * v[i]);
      for (let i = k + 1; i < n; i++) for (let j = k + 1; j <= i; j++) {
        const value = a[i * n + j] - v[i] * w[j] - w[i] * v[j];
        a[i * n + j] = a[j * n + i] = value;
      }
      e[k] = alpha;
    }
    for (let i = Math.max(0, n - 2); i < n; i++) d[i] = a[i * n + i];
    if (n > 1) e[n - 2] = a[(n - 1) * n + n - 2];
    for (let l = 0; l < n; l++) {
      let iterations = 0;
      while (true) {
        let m = l;
        while (m < n - 1 && Math.abs(e[m]) > 2e-14 * (Math.abs(d[m]) + Math.abs(d[m + 1]) + 1)) m++;
        if (m === l) break;
        if (++iterations > 100) throw new Error('固有値計算が収束しませんでした。');
        let g = (d[l + 1] - d[l]) / (2 * e[l]);
        let r = Math.hypot(g, 1);
        g = d[m] - d[l] + e[l] / (g + (g >= 0 ? r : -r));
        let sine = 1, cosine = 1, shift = 0, interrupted = false;
        for (let i = m - 1; i >= l; i--) {
          const f = sine * e[i], b = cosine * e[i];
          r = Math.hypot(f, g); e[i + 1] = r;
          if (r === 0) { d[i + 1] -= shift; e[m] = 0; interrupted = true; break; }
          sine = f / r; cosine = g / r;
          g = d[i + 1] - shift;
          r = (d[i] - g) * sine + 2 * cosine * b;
          shift = sine * r; d[i + 1] = g + shift;
          g = cosine * r - b;
        }
        if (!interrupted) { d[l] -= shift; e[l] = g; e[m] = 0; }
      }
    }
    return Array.from(d).sort((a, b) => a - b);
  }

  function hermitianEigenvalues(real, imag, n) {
    const m = 2 * n, block = new Float64Array(m * m);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const r = real[i * n + j], v = imag[i * n + j];
      block[i * m + j] = block[(i + n) * m + j + n] = r;
      block[i * m + j + n] = -v; block[(i + n) * m + j] = v;
    }
    const doubled = symmetricEigenvalues(block, m), eigenvalues = [];
    for (let i = 0; i < m; i += 2) {
      if (Math.abs(doubled[i] - doubled[i + 1]) > 1e-7 * (1 + Math.abs(doubled[i]))) throw new Error('複素固有値計算の整合性チェックに失敗しました。');
      eigenvalues.push((doubled[i] + doubled[i + 1]) / 2);
    }
    return eigenvalues;
  }
  const api = { symmetricEigenvalues, hermitianEigenvalues, source: () => `(${installNumerics.toString()})(self);` };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SpectralNumerics = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
