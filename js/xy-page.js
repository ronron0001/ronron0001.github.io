'use strict';
(() => {
  const tr = globalThis.PhysicsI18n?.text || ((s, ...v) => Array.isArray(s) ? s.reduce((out, part, i) => out + (i ? v[i - 1] : '') + part, '') : s);
  const { XYModel, Moments, summarize } = XY;
  const $ = id => document.getElementById(id);
  const palette = ['#137e76', '#a64782', '#b66a16', '#487bc0'];
  const methodName = method => method === 'hybrid' ? tr('局所＋Wolff') : tr('局所更新');
  let run = null, timer = null, simulationToken = 0, surveyToken = 0;
  let history = null, correlationChart = null, surveyCharts = null;
  let savedCorrelations = [], surveyRuns = 0;

  function number(id, min, max, integer = false) {
    const el = $(id), value = Number(el.value);
    if (!el.value.trim() || !Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) {
      throw new Error(tr`${el.labels[0].textContent} は${min}〜${max}の${integer ? '整数' : '数値'}にしてください。`);
    }
    return value;
  }
  function requireChart() {
    if (typeof Chart === 'undefined') throw new Error(tr('グラフを読み込めませんでした。ネット接続を確認して再読み込みしてください。'));
  }
  function series(label, color, extras = {}) {
    return { label, data: [], borderColor: color, backgroundColor: color, showLine: true,
      borderWidth: 2, pointRadius: 2, tension: 0, ...extras };
  }
  const annotations = {
    id: 'xyAnnotations',
    afterDatasetsDraw(chart) {
      const { ctx, chartArea: area, scales } = chart;
      ctx.save(); ctx.beginPath(); ctx.rect(area.left, area.top, area.right - area.left, area.bottom - area.top); ctx.clip();
      chart.data.datasets.forEach((data, index) => {
        if (!chart.isDatasetVisible(index)) return;
        ctx.strokeStyle = data.borderColor; ctx.lineWidth = 1;
        for (const point of data.data) {
          if (!(point.error > 0)) continue;
          const x = scales.x.getPixelForValue(point.x), top = scales.y.getPixelForValue(point.y + point.error), bottom = scales.y.getPixelForValue(point.y - point.error);
          ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bottom);
          ctx.moveTo(x - 3, top); ctx.lineTo(x + 3, top); ctx.moveTo(x - 3, bottom); ctx.lineTo(x + 3, bottom); ctx.stroke();
        }
      });
      if (chart.bktReference && scales.x.min <= 0.893 && scales.x.max >= 0.893) {
        const x = scales.x.getPixelForValue(0.893);
        ctx.setLineDash([4, 4]); ctx.strokeStyle = '#888';
        ctx.beginPath(); ctx.moveTo(x, area.top); ctx.lineTo(x, area.bottom); ctx.stroke();
        ctx.fillStyle = chart.options.color; ctx.fillText(tr('BKT ≈ 0.893（参考）'), Math.min(x + 4, area.right - 115), area.top + 13);
      }
      ctx.restore();
    }
  };
  function chart(id, datasets, xTitle, yTitle, yOptions = {}) {
    const color = getComputedStyle(document.body).getPropertyValue('--site-text').trim() || '#333';
    return new Chart($(id).getContext('2d'), {
      type: 'scatter', data: { datasets }, plugins: [annotations],
      options: {
        responsive: true, maintainAspectRatio: true, aspectRatio: 1.2, animation: false, color,
        plugins: { legend: { labels: { color, boxWidth: 14 } } },
        scales: {
          x: { type: 'linear', title: { display: true, text: xTitle, color }, ticks: { color } },
          y: { title: { display: true, text: yTitle, color }, ticks: { color }, ...yOptions }
        }
      }
    });
  }

  function draw() {
    if (!run) return;
    const { model } = run, canvas = $('xyCanvas');
    const zoom = Number($('mapZoom').value);
    const pixels = Math.round(720 * zoom);
    if (canvas.width !== pixels) canvas.width = canvas.height = pixels;
    canvas.style.setProperty('--xy-map-width', `${zoom * 100}%`);
    $('zoom-value').textContent = tr`${zoom.toFixed(1)}倍`;
    const ctx = canvas.getContext('2d'), cell = pixels / model.size;
    ctx.fillStyle = '#fafbf9'; ctx.fillRect(0, 0, pixels, pixels);
    const arrows = $('showArrows').checked, colors = $('showColors').checked;
    for (let x = 0; x < model.size; x++) for (let y = 0; y < model.size; y++) {
      const i = x * model.size + y, cx = (x + 0.5) * cell, cy = (model.size - y - 0.5) * cell;
      if (colors) {
        ctx.fillStyle = `hsl(${model.angles[i] * 180 / Math.PI} 60% 82%)`;
        ctx.fillRect(x * cell, (model.size - y - 1) * cell, Math.ceil(cell), Math.ceil(cell));
      }
      if (!arrows) continue;
      const dx = model.cos[i], dy = -model.sin[i], half = cell * 0.34;
      const tipx = cx + half * dx, tipy = cy + half * dy;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx - half * dx, cy - half * dy); ctx.lineTo(tipx, tipy);
      ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = Math.max(2, cell * 0.15); ctx.stroke();
      ctx.strokeStyle = '#152c38'; ctx.lineWidth = Math.max(1, cell * 0.07); ctx.stroke();
      const baseX = tipx - cell * 0.23 * dx, baseY = tipy - cell * 0.23 * dy;
      ctx.beginPath(); ctx.moveTo(tipx, tipy);
      ctx.lineTo(baseX - cell * 0.13 * dy, baseY + cell * 0.13 * dx);
      ctx.lineTo(baseX + cell * 0.13 * dy, baseY - cell * 0.13 * dx); ctx.closePath();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1, cell * 0.05); ctx.stroke();
      ctx.fillStyle = '#152c38'; ctx.fill();
    }
    const vortices = model.vortices();
    if ($('showVortices').checked) {
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `bold ${Math.max(8, cell * 0.46)}px sans-serif`;
      for (let x = 0; x < model.size; x++) for (let y = 0; y < model.size; y++) {
        const q = vortices.charges[x * model.size + y];
        if (!q) continue;
        const px = (x + 1) * cell, py = (model.size - y - 1) * cell, radius = cell * 0.31;
        // Boundary plaquettes are drawn at both edges; each is counted once.
        for (const cx of x === model.size - 1 ? [pixels, 0] : [px]) for (const cy of y === model.size - 1 ? [0, pixels] : [py]) {
          ctx.beginPath();
          if (q > 0) ctx.arc(cx, cy, radius, 0, 2 * Math.PI);
          else {
            ctx.moveTo(cx, cy - radius * 1.2); ctx.lineTo(cx + radius * 1.2, cy);
            ctx.lineTo(cx, cy + radius * 1.2); ctx.lineTo(cx - radius * 1.2, cy); ctx.closePath();
          }
          ctx.fillStyle = q > 0 ? '#c03132' : '#225db8'; ctx.fill();
          ctx.lineWidth = Math.max(1, cell * 0.06); ctx.strokeStyle = '#fff'; ctx.stroke();
          ctx.fillStyle = '#fff'; ctx.fillText(q > 0 ? '+' : '−', cx, cy);
        }
      }
    }
    $('vortex-plus').textContent = vortices.positive;
    $('vortex-minus').textContent = vortices.negative;
    $('vortex-density').textContent = vortices.density.toFixed(4);
    $('vortex-net').textContent = vortices.net;
    $('vortex-warning').textContent = vortices.ambiguous ? tr('角度差がπに近い辺があり、その周辺の渦判定は敏感です。') : '';
    return vortices;
  }

  function updateCorrelation() {
    if (!run || !correlationChart) return;
    const current = Array.from(run.correlation, (y, x) => ({ x, y })).slice(1);
    const mode = $('correlationScale').value, logarithmic = mode !== 'linear';
    const allPoints = [...(run.samples ? current : []), ...savedCorrelations.flatMap(saved => saved.data)];
    const nonpositive = allPoints.filter(p => p.y <= 0).length;
    const visible = points => points.map(p => ({ ...p, y: logarithmic && p.y <= 0 ? null : p.y }));
    const datasets = [series(tr`現在 T/J=${(run.model.temperature / run.model.coupling).toFixed(3)} / N=${run.model.size}`,
      palette[0], { data: run.samples ? visible(current) : [] })];
    savedCorrelations.forEach((saved, i) => datasets.push(series(saved.label, palette[i + 1], { data: visible(saved.data) })));
    if (run.samples && current[0]?.y > 0) datasets.push(series(tr('r⁻¹/⁴（傾きの目安）'), '#888', {
      data: current.map(p => ({ x: p.x, y: current[0].y * p.x ** -0.25 })), borderDash: [4, 4], pointRadius: 0
    }));
    correlationChart.data.datasets = datasets;
    correlationChart.options.scales.x.type = mode === 'loglog' ? 'logarithmic' : 'linear';
    correlationChart.options.scales.y.type = logarithmic ? 'logarithmic' : 'linear';
    correlationChart.options.scales.y.min = logarithmic ? undefined : Math.min(0, ...allPoints.map(p => p.y));
    correlationChart.options.scales.y.max = 1;
    correlationChart.update('none');
    $('correlation-status').textContent = tr`熱化後の平均：${run.samples}配置。` +
      (logarithmic && nonpositive ? tr`0以下の${nonpositive}点は対数軸では表示できません。負の推定値は有限回の測定による揺らぎでも生じます。「線形」で値を確認できます。` : '');
  }

  function stopSimulation() {
    simulationToken++; clearTimeout(timer); timer = null;
    $('simulation-status').textContent = tr('停止しました。配置と計測結果を保持しています。');
  }
  function startSimulation(preserve = false) {
    try {
      requireChart();
      const size = number('latticeSize', 4, 96, true), coupling = number('interaction', 1e-6, 1e4);
      const temperature = number('temperature', 0, 1e4), thermal = number('thermalSteps', 0, 1e6, true);
      const interval = number('updateInterval', 1, 10000, true), delay = number('stepSpeed', 0, 10000, true);
      const method = $('updateMethod').value;
      if (method === 'hybrid' && temperature === 0) throw new Error(tr('T=0では「局所更新」を選んでください。BKTの観察には正の温度を使います。'));
      if (preserve && !run) throw new Error(tr('先に「新しく開始」で配置を作ってください。'));
      if (preserve && (size !== run.model.size || coupling !== run.model.coupling)) throw new Error(tr('NやJの変更には「新しく開始」を使ってください。'));
      const model = preserve ? run.model : new XYModel(size, coupling, temperature, $('initialState').value);
      model.temperature = temperature;
      stopSimulation(); const token = simulationToken;
      run = { model, method, step: 0, samples: 0, correlation: new Float64Array(Math.floor(size / 2) + 1) };
      if (history) history.destroy(); if (correlationChart) correlationChart.destroy();
      history = chart('vortexHistory', [series(tr('渦 N₊'), '#c03132'), series(tr('反渦 N₋'), '#225db8', { borderDash: [5, 4] })],
        tr('更新回数（実時間ではありません）'), tr('個数'), { min: 0 });
      correlationChart = chart('correlationChart', [], tr('距離 r（格子間隔）'), 'G(r)');
      const render = record => {
        const vortices = draw(), measurement = model.measure();
        if (record) {
          [vortices.positive, vortices.negative].forEach((y, i) => {
            const data = history.data.datasets[i].data; data.push({ x: run.step, y });
            if (data.length > 1000) data.shift();
          });
          history.update('none');
          if (run.step >= thermal) {
            run.samples++;
            model.correlation().forEach((value, r) => { run.correlation[r] += (value - run.correlation[r]) / run.samples; });
          }
        }
        updateCorrelation();
        $('instant-m').textContent = measurement.magnetization.toFixed(3);
        $('simulation-status').textContent = tr`${run.step < thermal ? '熱化中' : '計測中'}：T/J=${(temperature / coupling).toFixed(3)}、N=${size}、${methodName(method)}、更新${run.step}回。`;
      };
      render(false);
      const tick = () => {
        if (token !== simulationToken) return;
        model.update(method); run.step++;
        if (run.step % interval === 0 || run.step === thermal) render(true);
        timer = setTimeout(tick, delay);
      };
      timer = setTimeout(tick, delay);
    } catch (error) { $('simulation-status').textContent = tr(error.message); }
  }

  function stopSurvey() {
    surveyToken++;
    $('survey-status').textContent = tr('停止しました。計算済みの温度の結果を保持しています。');
  }
  function initSurveyCharts() {
    if (surveyCharts) Object.values(surveyCharts).forEach(c => c.destroy());
    surveyCharts = {
      stiffness: chart('stiffnessChart', [], 'T / J', tr('ヘリシティ率 Υ / J'), { suggestedMin: 0 }),
      density: chart('densityChart', [], 'T / J', tr('渦密度 ⟨(N₊ + N₋) / N²⟩'), { min: 0 }),
      heatCapacity: chart('cv_vs_T', [], 'T / J', tr('1スピン当たりの比熱 c / kB'), { min: 0 }),
      magnetization: chart('magnetizationChart', [], 'T / J', tr('⟨|m|⟩（有限サイズ）'), { min: 0, max: 1 })
    };
    Object.values(surveyCharts).forEach(c => { c.bktReference = true; });
    surveyRuns = 0;
  }
  async function startSurvey() {
    let token;
    try {
      requireChart();
      const min = number('T_min', 1e-6, 1e4), max = number('T_max', min, 1e4), increment = number('T_step', 1e-6, 1e4);
      const coupling = number('J_stat', 1e-6, 1e4), size = number('N_stat', 4, 96, true);
      const thermal = number('thermalSteps_stat', 0, 1e6, true), interval = number('sampleInterval', 1, 10000, true);
      const samples = number('samplesPerBin', 2, 1e6, true), blocks = number('numBins', 2, 1000, true);
      const points = Math.floor((max - min) / increment + 1e-9) + 1;
      if (points > 501) throw new Error(tr('温度点数は501以下にしてください。'));
      if ($('keepSurvey').checked && surveyRuns >= 4) throw new Error(tr('重ね描きは4回までです。「前の結果を残す」を外して再計算してください。'));
      const method = $('surveyMethod').value;
      const temperatures = Array.from({ length: points }, (_, i) => Number((min + i * increment).toPrecision(12))).reverse();
      const model = new XYModel(size, coupling, temperatures[0], $('surveyInitial').value);
      token = ++surveyToken;
      if (!surveyCharts || !$('keepSurvey').checked) initSurveyCharts();
      const index = surveyRuns++, datasets = {};
      const label = `${index + 1}: N=${size} / ${methodName(method)}`;
      for (const [key, c] of Object.entries(surveyCharts)) {
        datasets[key] = series(label, palette[index]); c.data.datasets.push(datasets[key]);
        c.options.scales.x.min = Math.min(c.options.scales.x.min ?? Infinity, min / coupling);
        c.options.scales.x.max = Math.max(c.options.scales.x.max ?? -Infinity, (max > min ? max : max + increment) / coupling);
      }
      const stiffness = surveyCharts.stiffness;
      stiffness.data.datasets = stiffness.data.datasets.filter(d => !d.reference);
      stiffness.data.datasets.push(series(tr('2T / (πJ)：普遍的ジャンプの目安'), '#777', {
        reference: true, borderDash: [5, 5], pointRadius: 0,
        data: [stiffness.options.scales.x.min, stiffness.options.scales.x.max].map(x => ({ x, y: 2 * x / Math.PI }))
      }));
      Object.values(surveyCharts).forEach(c => c.update('none'));
      const note = document.createElement('li');
      note.textContent = tr`${label}、J=${coupling}、初期配置=${$('surveyInitial').value === 'random' ? 'ランダム' : '整列'}、熱化${thermal}回/温度、測定間隔${interval}回、${samples}点×${blocks} Bin。`;
      if (index === 0) $('survey-runs').replaceChildren();
      $('survey-runs').append(note);
      let deadline = performance.now() + 12;
      const sweeps = async count => {
        for (let i = 0; i < count; i++) {
          if (token !== surveyToken) return false;
          model.update(method);
          if (performance.now() >= deadline) {
            await new Promise(resolve => setTimeout(resolve, 0));
            if (token !== surveyToken) return false;
            deadline = performance.now() + 12;
          }
        }
        return true;
      };
      for (let t = 0; t < temperatures.length; t++) {
        model.temperature = temperatures[t];
        $('survey-status').textContent = tr`${label}：温度${t + 1}/${points}（T/J=${(model.temperature / coupling).toFixed(3)}）熱化中`;
        if (!await sweeps(thermal)) return;
        const bins = [];
        for (let b = 0; b < blocks; b++) {
          const moments = new Moments();
          $('survey-status').textContent = tr`${label}：温度${t + 1}/${points}、Bin ${b + 1}/${blocks}`;
          for (let s = 0; s < samples; s++) {
            if (!await sweeps(interval)) return;
            const measurement = model.measure(); measurement.density = model.vortices().density; moments.add(measurement);
          }
          bins.push(moments);
        }
        if (token !== surveyToken) return;
        const result = summarize(bins, model.temperature, model.count);
        for (const key of Object.keys(datasets)) {
          const scale = key === 'stiffness' ? coupling : 1;
          datasets[key].data.unshift({ x: model.temperature / coupling, y: result[key] / scale, error: result[key + 'Error'] / scale });
          surveyCharts[key].update('none');
        }
        await new Promise(resolve => setTimeout(resolve, 0));
        if (token !== surveyToken) return;
      }
      $('survey-status').textContent = tr`完了：${label}、${points}温度点、各温度${samples * blocks}サンプル。`;
    } catch (error) { if (token === undefined || token === surveyToken) $('survey-status').textContent = tr(error.message); }
  }

  $('start-simulation').addEventListener('click', () => startSimulation());
  $('continue-simulation').addEventListener('click', () => startSimulation(true));
  $('stop-simulation').addEventListener('click', stopSimulation);
  $('start-survey').addEventListener('click', startSurvey); $('stop-survey').addEventListener('click', stopSurvey);
  for (const id of ['showArrows', 'showColors', 'showVortices', 'mapZoom']) $(id).addEventListener('input', draw);
  $('correlationScale').addEventListener('change', updateCorrelation);
  $('save-correlation').addEventListener('click', () => {
    if (!run?.samples) { $('correlation-status').textContent = tr('熱化後の測定が始まってから保存してください。'); return; }
    if (savedCorrelations.length >= 3) { $('correlation-status').textContent = tr('保存は3本までです。「保存曲線を消す」で消去できます。'); return; }
    savedCorrelations.push({ label: tr`保存 T/J=${(run.model.temperature / run.model.coupling).toFixed(3)} / N=${run.model.size} / ${methodName(run.method)} / ${run.samples}配置`,
      data: Array.from(run.correlation, (y, x) => ({ x, y })).slice(1) });
    updateCorrelation();
  });
  $('clear-correlations').addEventListener('click', () => { savedCorrelations = []; updateCorrelation(); });
  for (const [id, ratio] of [['preset-low', 0.5], ['preset-critical', 0.89], ['preset-high', 1.3]]) {
    $(id).addEventListener('click', () => {
      try {
        $('temperature').value = (number('interaction', 1e-6, 1e4) * ratio).toPrecision(6);
        $('simulation-status').textContent = tr('温度を設定しました。「新しく開始」または「配置を保って再開」で適用します。');
      } catch (error) { $('simulation-status').textContent = tr(error.message); }
    });
  }
})();
