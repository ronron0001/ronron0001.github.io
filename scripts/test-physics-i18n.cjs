'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const Bands = require('../js/band-models.js');
const { translate } = require('../js/physics-i18n.js');
const japanese = /[ぁ-んァ-ヶ一-龯]/;

test('worker progress and numerical input errors are translated at the presentation boundary', () => {
  const progress = [];
  Bands.run('bm-surface', { theta: 1.05, w0: 80, w1: 110, hv: 600, cutoff: 1, divisions: 2 }, data => progress.push(translate(data.text)));
  assert.ok(progress.length > 1);
  assert.ok(progress.every(text => text.startsWith('Calculating bands over the hexagon')));
  assert.ok(progress.at(-1).endsWith('100%'));
  try { new Bands.BMModel({ theta: 0, w0: 80, w1: 110, hv: 600, cutoff: 1 }); assert.fail('invalid angle accepted'); }
  catch (error) {
    const message = translate(error.message);
    assert.match(message, /Twist angle.*0\.5.*5/);
    assert.ok(!japanese.test(message));
  }
  assert.equal(translate('平面波の範囲 は1〜3の整数にしてください。'), 'Plane-wave cutoff: choose a whole number between 1 and 3.');
});

test('language choice preserves Japanese and translates nested labels without changing numeric values', () => {
  const context = { document: { documentElement: { lang: 'ja' } } };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/physics-i18n.js'), 'utf8'), context);
  const original = vm.runInContext('PhysicsI18n.text`${"熱化中"}（更新${42}回）／${"クラスターあり"}`', context);
  assert.equal(original, '熱化中（更新42回）／クラスターあり');
  context.document.documentElement.lang = 'en';
  const english = vm.runInContext('PhysicsI18n.text`${"熱化中"}（更新${42}回）／${"クラスターあり"}`', context);
  assert.equal(english, 'Thermalizing (42 updates) / With clusters');
  assert.equal(context.PhysicsI18n.text('0.61203'), '0.61203');
  assert.equal(context.PhysicsI18n.text('適用不可'), 'Not applicable');
});
