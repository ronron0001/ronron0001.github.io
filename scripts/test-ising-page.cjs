// DOM/Chart doubles test orchestration; these do not replace a visual browser check.
// Run with: node --test scripts/test-ising*.cjs
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const Ising = require('../js/ising-model.js');
const html = fs.readFileSync(path.join(__dirname, '../code/2DIsing.html'), 'utf8');
const script = fs.readFileSync(path.join(__dirname, '../js/ising-page.js'), 'utf8');

function harness() {
  const elements = new Map(), charts = [], timers = new Map(), instances = [];
  let timerID = 0, clock = 0;
  const context2d = { fillRect() {}, save() {}, beginPath() {}, rect() {}, clip() {}, restore() {},
    moveTo() {}, lineTo() {}, stroke() {}, setLineDash() {}, fillText() {} };
  for (const match of html.matchAll(/<(\w+)\b([^>]*\bid="([^"]+)"[^>]*)>/g)) {
    const [, tag, attributes, id] = match;
    assert.ok(!elements.has(id), `duplicate id: ${id}`);
    const element = { id, value: /\bvalue="([^"]*)"/.exec(attributes)?.[1] || '',
      textContent: '', hidden: false, labels: [{ textContent: id }], width: 400,
      getContext() { return context2d; }, listeners: {},
      addEventListener(event, fn) { this.listeners[event] = fn; } };
    if (tag === 'select') {
      element.value = /<option value="([^"]+)"/.exec(html.slice(match.index))?.[1];
    }
    elements.set(id, element);
  }
  for (const match of html.matchAll(/<label for="([^"]+)">([^<]*)/g)) {
    assert.ok(elements.has(match[1]), `label target exists: ${match[1]}`);
    elements.get(match[1]).labels[0].textContent = match[2];
  }
  class Model extends Ising.IsingModel {
    constructor(...args) {
      let seed = 1234 + instances.length;
      const random = () => {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      super(...args, random);
      instances.push(this);
    }
    update(method) { this.calls = (this.calls || 0) + 1; super.update(method); }
  }
  class Chart {
    constructor(ctx, config) {
      this.data = config.data; this.options = config.options; this.updates = 0;
      charts.push(this);
    }
    update() { assert.ok(!this.destroyed, 'destroyed chart must not be updated'); this.updates++; }
    destroy() { this.destroyed = true; }
  }
  const sandbox = {
    Ising: { ...Ising, IsingModel: Model }, Chart,
    document: { body: {}, getElementById(id) { assert.ok(elements.has(id), `missing element: ${id}`); return elements.get(id); } },
    getComputedStyle() { return { getPropertyValue() { return '#333'; } }; },
    performance: { now() { return clock++; } },
    setTimeout(fn) { timers.set(++timerID, fn); return timerID; },
    clearTimeout(id) { timers.delete(id); }
  };
  vm.runInNewContext(script, sandbox);
  return {
    elements, charts, timers, instances,
    set(values) { for (const [id, value] of Object.entries(values)) elements.get(id).value = String(value); },
    click(id) { return elements.get(id).listeners.click(); },
    async tick() {
      const entry = timers.entries().next().value;
      if (entry) { timers.delete(entry[0]); entry[1](); }
      await new Promise(resolve => setImmediate(resolve));
    },
    async settle(promise) {
      let done = false, error;
      promise.then(() => { done = true; }, e => { done = true; error = e; });
      for (let i = 0; !done && i < 5000; i++) await this.tick();
      assert.ok(done, 'async job finished');
      if (error) throw error;
    }
  };
}

test('comparison starts with identical spins, records both methods and cancels old timers', async () => {
  const page = harness();
  page.set({ updateInterval: 1, latticeSize: 4 });
  page.click('start-simulation');
  assert.equal(page.instances.length, 2);
  assert.deepEqual([...page.instances[0].spins], [...page.instances[1].spins]);
  assert.equal(page.elements.get('spin-panel-2').hidden, false);
  assert.equal(page.charts[0].data.datasets.length, 4);
  await page.tick();
  assert.equal(page.charts[0].data.datasets[0].data.length, 2);
  assert.equal(page.charts[0].data.datasets[2].data.length, 2);
  const calls = page.instances[0].calls;
  page.click('start-simulation');
  assert.equal(page.timers.size, 1);
  assert.equal(page.charts[0].destroyed, true);
  await page.tick();
  assert.equal(page.instances[0].calls, calls);
  page.click('stop-simulation');
  assert.equal(page.timers.size, 0);
});

test('invalid input, zero temperature and unsupported cluster settings are handled', () => {
  for (const values of [
    { latticeSize: 2 }, { latticeSize: 4.5 }, { temperature: -1 },
    { updateInterval: 0 }, { temperature: '' }, { interaction: -1 }, { temperature: 0 }
  ]) {
    const page = harness(); page.set(values); page.click('start-simulation');
    assert.equal(page.charts.length, 0);
    assert.ok(page.elements.get('simulation-status').textContent.length > 0);
  }
  const page = harness();
  page.set({ temperature: 0, updateMethod: 'metropolis', initialState: 'ordered' });
  page.click('start-simulation');
  assert.equal(page.instances[0].measure().magnetization, 1);
  assert.equal(page.elements.get('spin-panel-2').hidden, true);
  page.click('stop-simulation');
});

test('survey compares two complete curves, includes both endpoints and leaves finite errors', async () => {
  const page = harness();
  page.set({ N_stat: 4, T_min: 0.2, T_max: 0.4, T_step: 0.1,
    thermalSteps_stat: 10, sampleInterval: 1, samplesPerBin: 10, numBins: 3 });
  const job = page.click('start-survey');
  await page.settle(job);
  assert.match(page.elements.get('survey-status').textContent, /完了：3温度点/);
  assert.equal(page.instances.length, 2, 'no random reinitialization between bins or temperatures');
  for (const chart of page.charts) {
    for (const series of chart.data.datasets.slice(0, 2)) {
      assert.deepEqual(Array.from(series.data, p => p.x), [0.2, 0.3, 0.4]);
      assert.ok(series.data.every(p => Number.isFinite(p.y) && Number.isFinite(p.error)));
    }
  }
});

test('stop and immediate restart during thermalization cannot leak old survey data', async () => {
  const page = harness();
  page.set({ N_stat: 4, T_min: 1, T_max: 1, thermalSteps_stat: 10000,
    samplesPerBin: 2, numBins: 2, sampleInterval: 1 });
  const old = page.click('start-survey');
  page.click('stop-survey');
  page.set({ T_min: 3, T_max: 3, thermalSteps_stat: 1 });
  const replacement = page.click('start-survey');
  await page.settle(Promise.all([old, replacement]));
  assert.equal(page.charts[0].destroyed, true);
  assert.deepEqual(Array.from(page.charts[2].data.datasets[0].data, p => p.x), [3]);
  assert.match(page.elements.get('survey-status').textContent, /完了：1温度点/);
});

test('survey validation rejects undefined heat capacity and insufficient blocks', async () => {
  for (const values of [{ T_min: 0 }, { T_step: 0 }, { T_min: 5, T_max: 4 },
    { numBins: 1 }, { samplesPerBin: 1 }, { T_step: 0.0001 }]) {
    const page = harness(); page.set(values);
    await page.click('start-survey');
    assert.equal(page.charts.length, 0);
    assert.ok(page.elements.get('survey-status').textContent.length > 0);
  }
});

test('antiferromagnetic survey plots staggered magnetization without a ferromagnetic reference', async () => {
  const page = harness();
  page.set({ J_stat: -1, N_stat: 4, surveyMethod: 'metropolis', surveyInitial: 'ordered',
    T_min: 0.8, T_max: 0.8, thermalSteps_stat: 1, samplesPerBin: 2, numBins: 2, sampleInterval: 1 });
  await page.settle(page.click('start-survey'));
  assert.equal(page.charts[0].data.datasets.length, 2);
  assert.equal(page.charts[0].data.datasets[0].data[0].y, 0);
  assert.equal(page.charts[0].data.datasets[1].data[0].y, 1);
});
