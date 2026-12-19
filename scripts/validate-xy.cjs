// Reproducible convergence study, separate from fast unit tests.
// node scripts/validate-xy.cjs > /tmp/xy-validation.json
'use strict';
const { XYModel, Moments, summarize } = require('../js/xy-model.js');
function random(seed) {
  return () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let x = Math.imul(seed ^ seed >>> 15, 1 | seed);
    x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x;
    return ((x ^ x >>> 14) >>> 0) / 4294967296;
  };
}
function calculate(size, temperatures, initial, seed, thermal, samplesPerBin, numBins, interval) {
  const model = new XYModel(size, 1, temperatures[0], initial, random(seed));
  const points = [];
  for (const temperature of temperatures) {
    model.temperature = temperature;
    for (let i = 0; i < thermal; i++) model.update();
    const bins = [], correlation = new Float64Array(size / 2 + 1);
    let correlationSamples = 0, neutralityErrors = 0;
    for (let b = 0; b < numBins; b++) {
      const moments = new Moments();
      for (let s = 0; s < samplesPerBin; s++) {
        for (let i = 0; i < interval; i++) model.update();
        const vortices = model.vortices();
        if (vortices.net !== 0) neutralityErrors++;
        moments.add({ ...model.measure(), density: vortices.density });
        if (s % 20 === 0) {
          correlationSamples++;
          model.correlation().forEach((g, r) => { correlation[r] += (g - correlation[r]) / correlationSamples; });
        }
      }
      bins.push(moments);
    }
    const result = summarize(bins, temperature, model.count);
    const combined = [];
    for (let i = 0; i < bins.length; i += 2) combined.push(new Moments().merge(bins[i]).merge(bins[i + 1]));
    const rebinned = summarize(combined, temperature, model.count);
    points.push({ temperature, ...result, doubledBinStiffnessError: rebinned.stiffnessError,
      doubledBinHeatCapacityError: rebinned.heatCapacityError, neutralityErrors, correlation: [...correlation] });
    process.stderr.write(`N=${size} ${initial} T=${temperature}: Y=${result.stiffness.toFixed(5)} ± ${result.stiffnessError.toFixed(5)}, c=${result.heatCapacity.toFixed(4)}\n`);
  }
  return { size, initial, seed, method: 'hybrid', thermal, samplesPerBin, numBins, interval, points };
}
const temperatures = [1.3, 1.1, 1, 0.893, 0.8, 0.5];
const runs = process.argv.includes('--high-temperature') ? [
  calculate(32, [1.3], 'random', 87654, 8000, 1000, 32, 4)
] : [
  calculate(16, temperatures, 'random', 1729, 4000, 500, 16, 2),
  calculate(32, temperatures, 'random', 2718, 4000, 500, 16, 2),
  calculate(16, [1.1, 0.893], 'ordered', 3141, 8000, 500, 16, 4),
  calculate(16, [1.1, 0.893], 'random', 811, 500, 100, 8, 2)
];
process.stdout.write(JSON.stringify({ coupling: 1, description: 'Seeded finite-size and sampling checks; not an infinite-size Tc fit.', runs }, null, 2) + '\n');
