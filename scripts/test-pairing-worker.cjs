'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Pairing = require('../js/pairing-model.js');

function worker(kind) {
  const messages = [];
  const context = vm.createContext({ postMessage: data => messages.push(JSON.parse(JSON.stringify(data))) });
  context.self = context;
  context.importScripts = source => {
    assert.equal(kind, 'external', 'file worker must not import another file');
    assert.match(source, /^pairing-model\.js\?v=\d+$/);
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/pairing-model.js'), 'utf8'), context);
  };
  const source = kind === 'external' ? fs.readFileSync(path.join(__dirname, '../js/pairing-worker.js'), 'utf8') : Pairing.workerSource();
  vm.runInContext(source, context);
  return parameters => { messages.length = 0; context.onmessage({ data: parameters }); return messages; };
}

test('self-contained file worker matches the HTTP worker without fetching code', () => {
  const parameters = { attraction: 4, density: 0.5, mesh: 16, points: 21 };
  const blob = worker('blob')(parameters), external = worker('external')(parameters);
  assert.deepEqual(blob, external);
  assert.ok(blob.some(message => message.type === 'progress'));
  const result = blob.at(-1);
  assert.equal(result.type, 'result');
  assert.equal(result.meshUsed, 32);
  assert.ok(result.maxResidual < 1e-7);
  assert.ok(result.states.length >= 21);
  assert.ok(Math.abs(result.transitions.pairing - 0.61203) < 0.00001);
});

test('file worker reports invalid inputs instead of silently failing', () => {
  const messages = worker('blob')({ attraction: 4, density: 0.5, mesh: 32, points: 0 });
  assert.equal(messages.at(-1).type, 'error');
  assert.match(messages.at(-1).text, /温度点数/);
});

test('file worker preserves the half-filled model exception', () => {
  const result = worker('blob')({ attraction: 4, density: 1, mesh: 16, points: 21 }).at(-1);
  assert.equal(result.type, 'result');
  assert.equal(result.transitions.halfFilled, true);
  assert.equal(result.transitions.nk, null);
  assert.equal(result.transitions.xy, null);
});
