// Repackage the repository's pinned, self-contained Three.js r170 module for
// classic <script> loading, including file://. No network or dependency update.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const directory = path.join(__dirname, '../js/vendor');
const source = fs.readFileSync(path.join(directory, 'three.module.min.js'), 'utf8');
const exportList = /export\{([^}]+)\};?\s*$/.exec(source);
if (!exportList || /\bimport\s*[{"']|import\.meta/.test(source)) throw new Error('Expected a self-contained module with a final export list.');
const properties = exportList[1].split(',').map(item => {
  const match = /^([$\w]+) as ([$\w]+)$/.exec(item.trim());
  if (!match) throw new Error(`Unsupported export: ${item}`);
  return `${match[2]}:${match[1]}`;
});
fs.writeFileSync(path.join(directory, 'three.classic.min.js'), `(function(){\n${source.slice(0, exportList.index)}\nglobalThis.THREE={${properties.join(',')}};\n})();\n`);
