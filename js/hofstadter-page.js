'use strict';
(() => {
  const tr = globalThis.PhysicsI18n?.text || ((s, ...v) => Array.isArray(s) ? s.reduce((out, part, i) => out + (i ? v[i - 1] : '') + part, '') : s);
  const { $, number, Calculation, frame, clip, line, download, png, redrawOnChange } = SpectralUI;
  const butterflyJob = new Calculation('butterfly-status', 'butterfly-progress'), cutJob = new Calculation('harper-status', 'harper-progress');
  let result = null, cut = null, plot = null;
  const bandColor = () => document.documentElement.classList.contains('theme-dark') ? '#60cabb' : '#168e83';
  function drawButterfly() {
    if (!result) return;
    const limit = 2 * (1 + result.ratio);
    plot = frame($('butterflyCanvas'), { xmin: 0, xmax: 1, ymin: -limit, ymax: limit, xlabel: tr('磁束 α = Φ / Φ₀'), ylabel: 'E / tₓ', aspect: 0.72 });
    clip(plot, ctx => {
      ctx.fillStyle = bandColor();
      for (const column of result.columns) {
        const x = plot.x(column.p / column.q);
        for (const band of column.bands) {
          const top = plot.y(band.max), bottom = plot.y(band.min), height = Math.max(1, bottom - top);
          ctx.fillRect(x - 0.5, (top + bottom - height) / 2, 1, height);
        }
      }
      if (cut && cut.ratio === result.ratio) {
        ctx.strokeStyle = '#cc7239'; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]); ctx.beginPath();
        ctx.moveTo(plot.x(cut.p / cut.q), plot.area.top); ctx.lineTo(plot.x(cut.p / cut.q), plot.area.bottom); ctx.stroke(); ctx.setLineDash([]);
      }
    });
  }
  function drawCut() {
    if (!cut) return;
    const limit = 2 * (1 + cut.ratio);
    const p = frame($('harperBands'), { xmin: -Math.PI, xmax: Math.PI, ymin: -limit, ymax: limit,
      xTicks: [{ x: -Math.PI, label: '−π' }, { x: 0, label: '0' }, { x: Math.PI, label: 'π' }], xlabel: tr('kᵧ a（kₓ = 0 の断面）'), ylabel: 'E / tₓ' });
    clip(p, () => { for (let band = 0; band < cut.q; band++) line(p, cut.points.map(row => ({ x: row.ky, y: row.energies[band] })), bandColor(), 1.3); });
  }
  $('start-butterfly').addEventListener('click', () => {
    try {
      const parameters = { maxQ: number('maxQ', 8, 100, true), ratio: number('hoppingRatio', 0, 2) };
      butterflyJob.start('butterfly', parameters, data => {
        result = data; drawButterfly();
        $('butterfly-status').textContent = tr`計算完了：Q=${data.maxQ}、既約分数${data.columns.length}個、tᵧ/tₓ=${data.ratio}。縦の線分が各サブバンドの許容エネルギーです。`;
        $('butterfly-csv').disabled = $('butterfly-png').disabled = false;
      });
    } catch (error) { $('butterfly-status').textContent = tr(error.message); }
  });
  $('start-harper').addEventListener('click', () => {
    try {
      const q = number('fluxQ', 1, 100, true), parameters = { p: number('fluxP', 0, q, true), q, ratio: number('hoppingRatio', 0, 2) };
      cutJob.start('harper-cut', parameters, data => {
        cut = data; drawCut(); drawButterfly();
        $('harper-status').textContent = tr`計算完了：α=${data.p}/${data.q}、磁気単位胞は${data.q}サイト、${data.q}本のバンド（接する場合もあります）。tᵧ/tₓ=${data.ratio}。`;
      });
    } catch (error) { $('harper-status').textContent = tr(error.message); }
  });
  for (const [id, p, q] of [['flux-zero', 0, 1], ['flux-half', 1, 2], ['flux-third', 1, 3], ['flux-fifth', 2, 5]]) $(id).addEventListener('click', () => {
    $('fluxP').value = p; $('fluxQ').value = q; $('start-harper').click();
  });
  $('butterflyCanvas').addEventListener('click', event => {
    if (!result || !plot) return;
    const rect = $('butterflyCanvas').getBoundingClientRect(), x = event.clientX - rect.left;
    const value = (x - plot.area.left) / (plot.area.right - plot.area.left);
    if (value < 0 || value > 1) return;
    const nearest = result.columns.reduce((a, b) => Math.abs(a.p / a.q - value) <= Math.abs(b.p / b.q - value) ? a : b);
    $('fluxP').value = nearest.p; $('fluxQ').value = nearest.q;
    $('hoppingRatio').value = result.ratio; $('start-harper').click();
  });
  $('stop-butterfly').addEventListener('click', () => butterflyJob.stop());
  $('stop-harper').addEventListener('click', () => cutJob.stop());
  $('butterfly-csv').addEventListener('click', () => {
    if (!result) return;
    download('hofstadter-bands.csv', `# ty/tx=${result.ratio}, maxQ=${result.maxQ}\np,q,alpha,band,E_min_over_tx,E_max_over_tx\n` +
      result.columns.flatMap(c => c.bands.map((b, i) => [c.p, c.q, c.p / c.q, i + 1, b.min, b.max].join(','))).join('\n'));
  });
  $('butterfly-png').addEventListener('click', () => { if (result) png($('butterflyCanvas'), 'hofstadter-butterfly.png'); });
  redrawOnChange(() => { drawButterfly(); drawCut(); });
})();
