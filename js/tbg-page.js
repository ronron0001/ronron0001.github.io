'use strict';
(() => {
  const tr = globalThis.PhysicsI18n?.text || ((s, ...v) => Array.isArray(s) ? s.reduce((out, part, i) => out + (i ? v[i - 1] : '') + part, '') : s);
  const { $, number, Calculation, download, png, redrawOnChange } = SpectralUI;
  const calculation = new Calculation('bm-status', 'bm-progress'); let result = null;
  function lattice() {
    const theta = Number($('thetaSlider').value), n = Number($('rangeSlider').value), canvas = $('tbgCanvas');
    const hbn = $('moireMaterial').value === 'hbn', mismatch = hbn ? Number($('mismatchSlider').value) / 100 : 0;
    const geo = MoireGeometry.geometry(theta, mismatch);
    $('mismatchSlider').disabled = !hbn; $('mismatchVal').textContent = (mismatch * 100).toFixed(2) + '%';
    $('thetaVal').textContent = `${theta.toFixed(2)}°`; $('rangeVal').textContent = n;
    $('moire-length').textContent = Number.isFinite(geo.period) ? `${(0.246 * geo.period).toFixed(2)} nm` : tr('∞（長周期のうなりなし）');
    $('moire-legend').textContent = hbn ? tr('青：炭素、橙：ホウ素、赤：窒素。') : tr('青：下層の炭素、赤：上層の炭素。');
    const ctx = canvas.getContext('2d'), width = canvas.width, scale = width / (2 * n + 4);
    ctx.fillStyle = '#fafbf9'; ctx.fillRect(0, 0, width, width);
    if ($('moireEnvelope').checked) {
      const map = document.createElement('canvas'); map.width = map.height = 300;
      const mc = map.getContext('2d'), pixels = mc.createImageData(300, 300);
      for (let py = 0; py < 300; py++) for (let px = 0; px < 300; px++) {
        const x = (px / 300 * width - width / 2) / scale, y = (width / 2 - py / 300 * width) / scale;
        const t = (MoireGeometry.registry(geo.q, x, y) + 0.5) / 1.5, offset = 4 * (py * 300 + px);
        const inside = Math.hypot(x, y) <= n;
        pixels.data[offset] = inside ? 242 - 150 * t : 250;
        pixels.data[offset + 1] = inside ? 246 - 68 * t : 251;
        pixels.data[offset + 2] = inside ? 241 - 105 * t : 249;
        pixels.data[offset + 3] = 255;
      }
      mc.putImageData(pixels, 0, 0); ctx.drawImage(map, 0, 0, width, width);
    }
    if ($('moireAtoms').checked) {
      for (let layer = 0; layer < 2; layer++) {
        const phi = layer ? geo.angle : 0, ratio = layer ? geo.ratio : 1;
        const extent = Math.ceil(1.3 * n / ratio) + 2;
        for (let sub = 0; sub < 2; sub++) {
          ctx.fillStyle = layer ? (hbn && sub === 0 ? '#c37817b8' : '#c7484bb8') : '#226db6b8';
          ctx.beginPath();
          for (let i = -extent; i <= extent; i++) for (let j = -extent; j <= extent; j++) {
            const ux = (i + j / 2 + sub / 2) * ratio, uy = (j * Math.sqrt(3) / 2 + sub / (2 * Math.sqrt(3))) * ratio;
            const x = Math.cos(phi) * ux - Math.sin(phi) * uy, y = Math.sin(phi) * ux + Math.cos(phi) * uy;
            if (Math.hypot(x, y) > n) continue;
            const radius = Math.max(0.65, scale * 0.16), cx = width / 2 + x * scale, cy = width / 2 - y * scale;
            ctx.moveTo(cx + radius, cy); ctx.arc(cx, cy, radius, 0, 2 * Math.PI);
          }
          ctx.fill();
        }
      }
    }
    if (geo.cell && geo.period < n * 8) {
      const [a, b] = geo.cell;
      ctx.strokeStyle = '#293e3b'; ctx.lineWidth = 2; ctx.beginPath();
      [[0, 0], a, [a[0] + b[0], a[1] + b[1]], b, [0, 0]].forEach(([x, y], i) => {
        const px = width / 2 + (x - (a[0] + b[0]) / 2) * scale, py = width / 2 - (y - (a[1] + b[1]) / 2) * scale;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }); ctx.stroke();
    }
  }
  let surface = null;
  const palette = ['#5767a4', '#388e8c', '#8f68bd', '#d18b24', '#b25d8b', '#df6847', '#287eae', '#36a77f', '#946cd1', '#b18a39', '#ad5685', '#547d99'];
  const bandSettings = palette.map((color, index) => ({ index, color, visible: true }));
  const bandName = i => tr`バンド ${i < 6 ? i - 6 : '+' + (i - 5)}`;
  function selectedBands() {
    const count = Number($('bmBandCount').value);
    return bandSettings.slice(6 - count / 2, 6 + count / 2);
  }
  function ensureSurface() {
    if (!surface) surface = new BMSurfaceView($('bmViewport'), $('bmSurface'), $('bmAxes'));
    return surface;
  }
  function drawBands() {
    if (!result) return;
    ensureSurface().update(result, { bands: selectedBands(), window: $('bmWindow').value,
      stretch: Number($('bmHeight').value), opacity: Number($('bmOpacity').value), wireframe: $('bmWireframe').checked });
  }
  function legend() {
    $('bmLegend').replaceChildren();
    for (const band of selectedBands()) {
      const row = document.createElement('div'); row.className = 'bm-band-option';
      const label = document.createElement('label'), toggle = document.createElement('input');
      toggle.type = 'checkbox'; toggle.checked = band.visible;
      toggle.addEventListener('change', () => { band.visible = toggle.checked; drawBands(); });
      label.append(toggle, document.createTextNode(bandName(band.index)));
      const color = document.createElement('input'); color.type = 'color'; color.value = band.color;
      color.setAttribute('aria-label', tr`${bandName(band.index)}の色`);
      color.addEventListener('input', () => { band.color = color.value; drawBands(); });
      row.append(label, color); $('bmLegend').append(row);
    }
  }
  function startBands() {
    try {
      ensureSurface();
      const parameters = { theta: number('bmTheta', 0.5, 5), w0: number('bmW0', 0, 200), w1: number('bmW1', 0, 200),
        hv: number('bmHV', 400, 800), cutoff: number('bmCutoff', 1, 3, true), divisions: number('bmDivisions', 2, 24, true) };
      calculation.start('bm-surface', parameters, data => {
        result = data; drawBands();
        $('bm-length').textContent = `${data.moireLength.toFixed(2)} nm`; $('bm-alpha').textContent = data.alpha.toFixed(3);
        $('bm-width').textContent = `${data.widths[0].toFixed(3)} / ${data.widths[1].toFixed(3)} meV`;
        $('bm-status').textContent = tr`θ=${parameters.theta}°のバンドを表示しています。ドラッグで回転できます。`;
        $('bm-csv').disabled = $('bm-png').disabled = false;
      });
    } catch (error) { $('bm-status').textContent = tr(error.message); }
  }
  $('start-bm').addEventListener('click', startBands);
  $('stop-bm').addEventListener('click', () => calculation.stop());
  $('copy-angle').addEventListener('click', () => {
    const theta = Number($('thetaSlider').value);
    if (theta < 0.5 || theta > 5) { $('bm-status').textContent = tr('BM計算には0.5°〜5°の小さなねじれ角を選んでください。'); return; }
    $('bmTheta').value = $('bmThetaSlider').value = theta; parametersChanged();
  });
  for (const [id, theta] of [['bm-near', 1.05], ['bm-away', 2]]) $(id).addEventListener('click', () => {
    $('bmTheta').value = $('bmThetaSlider').value = theta;
    $('moireMaterial').value = 'graphene'; $('thetaSlider').value = theta; lattice(); parametersChanged();
  });
  for (const id of ['bmWindow', 'bmWireframe']) $(id).addEventListener('change', drawBands);
  for (const id of ['bmHeight', 'bmOpacity']) $(id).addEventListener('input', drawBands);
  $('bmBandCount').addEventListener('input', () => { $('bmBandCountVal').textContent = $('bmBandCount').value + tr('本'); legend(); drawBands(); });
  for (const [id, view] of [['bm-view-oblique', 'oblique'], ['bm-view-top', 'top'], ['bm-view-side', 'side']]) $(id).addEventListener('click', () => { if (surface) surface.setView(view); });
  let latticeFrame = 0;
  function scheduleLattice() { cancelAnimationFrame(latticeFrame); latticeFrame = requestAnimationFrame(lattice); }
  for (const id of ['thetaSlider', 'rangeSlider', 'mismatchSlider']) $(id).addEventListener('input', scheduleLattice);
  for (const id of ['moireAtoms', 'moireEnvelope']) $(id).addEventListener('change', lattice);
  $('moireMaterial').addEventListener('change', () => {
    if ($('moireMaterial').value === 'hbn') { $('thetaSlider').value = 0; $('mismatchSlider').value = 1.8; $('moireEnvelope').checked = true; }
    lattice();
  });
  $('moire-hbn').addEventListener('click', () => {
    $('moireMaterial').value = 'hbn'; $('thetaSlider').value = 0; $('mismatchSlider').value = 1.8;
    $('rangeSlider').value = 85; $('moireEnvelope').checked = true; lattice();
  });
  $('moire-tbg').addEventListener('click', () => {
    $('moireMaterial').value = 'graphene'; $('thetaSlider').value = 1.05; $('rangeSlider').value = 55;
    $('moireEnvelope').checked = false; lattice();
  });
  function parametersChanged() {
    if ($('bmAuto').checked) startBands();
    else { calculation.stop(); $('bm-status').textContent = tr('パラメータを変更しました。「3Dバンドを計算」で描き直してください。'); }
  }
  for (const id of ['bmTheta', 'bmW0', 'bmW1', 'bmHV']) {
    const input = $(id), slider = $(id + 'Slider');
    slider.addEventListener('input', () => {
      input.value = slider.value; calculation.stop();
      $('bm-status').textContent = $('bmAuto').checked ? tr('ドラッグを離すと再計算します。') : tr('値を調整中。「3Dバンドを計算」で反映します。');
    });
    slider.addEventListener('change', parametersChanged);
    input.addEventListener('input', () => { slider.value = input.value; calculation.stop(); $('bm-status').textContent = tr('入力した値を確定すると反映されます。'); });
    input.addEventListener('change', parametersChanged);
  }
  for (const id of ['bmDivisions', 'bmCutoff']) $(id).addEventListener('change', parametersChanged);
  $('bm-csv').addEventListener('click', () => {
    if (!result) return;
    download('bm-band-surfaces.csv', '# ' + JSON.stringify({ ...result.parameters, referenceEnergyMeV: result.referenceEnergy }) + '\n' +
      'kx_over_ktheta,ky_over_ktheta,kx_per_nm,ky_per_nm,' + palette.map((_, i) => `band_${i < 6 ? i - 6 : i - 5}_meV`).join(',') + '\n' +
      result.energies.map((row, i) => [result.mesh.points[i].x, result.mesh.points[i].y, result.mesh.points[i].x * result.ktheta, result.mesh.points[i].y * result.ktheta, ...row].join(',')).join('\n'));
  });
  $('bm-png').addEventListener('click', () => { if (result && surface) png(surface.snapshot(), 'bm-band-surfaces.png'); });
  redrawOnChange(drawBands); legend(); lattice();
})();
