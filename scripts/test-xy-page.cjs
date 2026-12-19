// UI orchestration with DOM/Chart doubles; browser rendering is checked separately.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const XY = require('../js/xy-model.js');
const html = fs.readFileSync(path.join(__dirname, '../code/2D_XYmodel.html'), 'utf8');
const script = fs.readFileSync(path.join(__dirname, '../js/xy-page.js'), 'utf8');

function harness() {
  const elements = new Map(), charts = [], timers = new Map(), models = [];
  let timerID = 0, clock = 0;
  const context = {};
  for (const name of ['fillRect', 'beginPath', 'moveTo', 'lineTo', 'closePath', 'stroke', 'fill', 'arc', 'fillText']) context[name] = () => {};
  function element(id) {
    return { id, value: '', checked: false, textContent: '', width: 720, height: 720, children: [], listeners: {},
      labels: [{ textContent: id }], style: { setProperty() {} },
      addEventListener(event, fn) { this.listeners[event] = fn; },
      getContext() { return context; }, append(item) { this.children.push(item); }, replaceChildren() { this.children = []; } };
  }
  for (const match of html.matchAll(/<(\w+)\b([^>]*\bid="([^"]+)"[^>]*)>/g)) {
    const [, tag, attrs, id] = match;
    assert.ok(!elements.has(id), `duplicate id: ${id}`);
    const el = element(id);
    el.value = /\bvalue="([^"]*)"/.exec(attrs)?.[1] || '';
    el.checked = /\bchecked\b/.test(attrs);
    if (tag === 'select') el.value = /<option value="([^"]+)"/.exec(html.slice(match.index))[1];
    elements.set(id, el);
  }
  for (const match of html.matchAll(/<label for="([^"]+)">([^<]*)/g)) {
    assert.ok(elements.has(match[1])); elements.get(match[1]).labels[0].textContent = match[2];
  }
  class Model extends XY.XYModel {
    constructor(...args) {
      let seed = 42 + models.length;
      super(...args, () => { seed = (Math.imul(1664525, seed) + 1013904223) >>> 0; return seed / 4294967296; });
      models.push(this);
    }
    update(method) { this.calls = (this.calls || 0) + 1; super.update(method); }
  }
  class Chart {
    constructor(ctx, config) { this.data = config.data; this.options = config.options; this.updates = 0; charts.push(this); }
    update() { assert.ok(!this.destroyed, 'destroyed chart updated'); this.updates++; }
    destroy() { this.destroyed = true; }
  }
  vm.runInNewContext(script, {
    XY: { ...XY, XYModel: Model }, Chart,
    document: { body: {}, getElementById(id) { assert.ok(elements.has(id), `missing ${id}`); return elements.get(id); }, createElement: element },
    getComputedStyle() { return { getPropertyValue() { return '#333'; } }; },
    performance: { now() { return clock++; } },
    setTimeout(fn) { timers.set(++timerID, fn); return timerID; }, clearTimeout(id) { timers.delete(id); }
  });
  return {
    elements, charts, timers, models,
    set(values) { for (const [id, v] of Object.entries(values)) elements.get(id).value = String(v); },
    event(id, event = 'click') { return elements.get(id).listeners[event](); },
    async tick() { const item = timers.entries().next().value; if (item) { timers.delete(item[0]); item[1](); } await new Promise(r => setImmediate(r)); },
    async settle(promise) {
      let done = false, error;
      promise.then(() => { done = true; }, e => { done = true; error = e; });
      for (let i = 0; !done && i < 5000; i++) await this.tick();
      assert.ok(done, 'job completed'); if (error) throw error;
    }
  };
}

test('vortex counts, measurement burn-in, zoom and timer cancellation', async () => {
  const page = harness(); page.set({ latticeSize: 8, thermalSteps: 3, updateInterval: 1 });
  page.event('start-simulation');
  assert.equal(Number(page.elements.get('vortex-net').textContent), 0);
  await page.tick(); await page.tick();
  assert.match(page.elements.get('correlation-status').textContent, /平均：0配置/);
  await page.tick();
  assert.match(page.elements.get('correlation-status').textContent, /平均：1配置/);
  page.set({ mapZoom: 2 }); page.event('mapZoom', 'input');
  assert.equal(page.elements.get('xyCanvas').width, 1440);
  assert.equal(page.charts[0].data.datasets[0].data.length, 3);
  const old = page.models[0], calls = old.calls;
  page.event('start-simulation'); assert.equal(page.timers.size, 1);
  await page.tick(); assert.equal(old.calls, calls);
  page.event('stop-simulation'); assert.equal(page.timers.size, 0);
});

test('continuation preserves angles, reheats and resets averages; saved curves stay snapshots', async () => {
  const page = harness(); page.set({ latticeSize: 8, thermalSteps: 0, updateInterval: 1 });
  page.event('start-simulation'); await page.tick(); page.event('save-correlation');
  const model = page.models[0], before = [...model.angles], saved = JSON.stringify(page.charts[1].data.datasets[1].data);
  page.set({ temperature: 1.3 }); page.event('continue-simulation');
  assert.equal(page.models.length, 1); assert.deepEqual([...model.angles], before); assert.equal(model.temperature, 1.3);
  assert.match(page.elements.get('correlation-status').textContent, /平均：0配置/);
  await page.tick();
  assert.equal(JSON.stringify(page.charts[3].data.datasets[1].data), saved);
  page.set({ correlationScale: 'semilog' }); page.event('correlationScale', 'change');
  assert.equal(page.charts[3].options.scales.x.type, 'linear');
  assert.equal(page.charts[3].options.scales.y.type, 'logarithmic');
  page.set({ latticeSize: 12 }); page.event('continue-simulation');
  assert.match(page.elements.get('simulation-status').textContent, /新しく開始/);
  page.event('stop-simulation');
});

test('log graphs omit nonpositive correlations without taking an absolute value', async () => {
  const page = harness(); page.set({ latticeSize: 8, thermalSteps: 0, updateInterval: 1 });
  page.event('start-simulation');
  page.models[0].correlation = () => Float64Array.from([1, 0.3, 0, -0.2, 0.1]);
  await page.tick();
  assert.equal(page.charts[1].data.datasets[0].data[1].y, null);
  assert.equal(page.charts[1].data.datasets[0].data[2].y, null);
  assert.match(page.elements.get('correlation-status').textContent, /0以下の2点/);
  page.set({ correlationScale: 'linear' }); page.event('correlationScale', 'change');
  assert.equal(page.charts[1].data.datasets[0].data[2].y, -0.2);
  page.event('stop-simulation');
});

function shortSurvey(page) {
  page.set({ N_stat: 4, T_min: 0.8, T_max: 1, T_step: 0.1, thermalSteps_stat: 5,
    samplesPerBin: 3, numBins: 2, sampleInterval: 1 });
}
test('survey builds all four curves, normalizes T/J and stiffness/J, and overlays sizes', async () => {
  const page = harness(); shortSurvey(page); page.set({ J_stat: 2 });
  await page.settle(page.event('start-survey'));
  assert.equal(page.charts.length, 4); assert.equal(page.models.length, 1);
  assert.match(page.elements.get('survey-status').textContent, /完了/);
  for (const chart of page.charts) {
    assert.deepEqual(Array.from(chart.data.datasets[0].data, p => p.x), [0.4, 0.45, 0.5]);
    assert.ok(chart.data.datasets[0].data.every(p => Number.isFinite(p.y) && Number.isFinite(p.error)));
  }
  assert.ok(page.charts[0].data.datasets[0].data[0].y < 1.1, 'stiffness normalized by J');
  const reference = page.charts[0].data.datasets.find(d => d.reference);
  assert.equal(reference.data[0].y, 2 * reference.data[0].x / Math.PI);
  const saved = JSON.stringify(page.charts[0].data.datasets[0].data);
  page.set({ N_stat: 8 }); await page.settle(page.event('start-survey'));
  assert.equal(page.charts.length, 4); assert.equal(page.charts[0].data.datasets.length, 3);
  assert.equal(JSON.stringify(page.charts[0].data.datasets[0].data), saved);
  assert.equal(page.elements.get('survey-runs').children.length, 2);
});

test('stopped survey cannot write into an immediately restarted job', async () => {
  const page = harness(); shortSurvey(page); page.set({ thermalSteps_stat: 10000 });
  const old = page.event('start-survey'); page.event('stop-survey');
  page.elements.get('keepSurvey').checked = false;
  page.set({ thermalSteps_stat: 1, T_min: 1.3, T_max: 1.3 });
  const fresh = page.event('start-survey');
  await page.settle(Promise.all([old, fresh]));
  assert.equal(page.charts[0].destroyed, true);
  assert.deepEqual(Array.from(page.charts[4].data.datasets[0].data, p => p.x), [1.3]);
  assert.equal(page.elements.get('survey-runs').children.length, 1);
});

test('invalid settings are rejected before allocating models or charts', async () => {
  for (const values of [{ T_min: 0 }, { T_step: 0 }, { T_min: 2 }, { N_stat: 3 }, { numBins: 1 }, { J_stat: -1 }, { samplesPerBin: '' }]) {
    const page = harness(); page.set(values); await page.event('start-survey');
    assert.equal(page.models.length, 0); assert.equal(page.charts.length, 0);
    assert.ok(page.elements.get('survey-status').textContent);
  }
  const page = harness(); page.set({ temperature: 0 }); page.event('start-simulation');
  assert.equal(page.models.length, 0);
  page.set({ updateMethod: 'metropolis', initialState: 'ordered' }); page.event('start-simulation');
  assert.equal(page.models.length, 1); page.event('stop-simulation');
});
