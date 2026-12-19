'use strict';

(() => {
  const tr = globalThis.PhysicsI18n?.text || ((s, ...v) => Array.isArray(s) ? s.reduce((out, part, i) => out + (i ? v[i - 1] : '') + part, '') : s);
  const { IsingModel, Moments, summarizeBins, criticalTemperature, exactMagnetization } = Ising;
  const $ = id => document.getElementById(id);
  const colors = { hybrid: '#16857a', metropolis: '#9b51ba' };
  const names = { hybrid: tr('クラスターあり'), metropolis: tr('クラスターなし') };
  let simulationToken = 0, simulationTimer = null, surveyToken = 0;
  let historyChart = null, magnetizationChart = null, heatChart = null;

  function number(id, min, max, integer = false) {
    const input = $(id);
    const value = Number(input.value);
    if (!input.value.trim() || !Number.isFinite(value) || value < min || value > max ||
        (integer && !Number.isInteger(value))) {
      throw new Error(tr`${input.labels[0].textContent} は${min}〜${max}の${integer ? '整数' : '数値'}にしてください。`);
    }
    return value;
  }

  function selectedMethods(id, coupling, temperature) {
    const method = $(id).value;
    if (method !== 'metropolis' && (coupling <= 0 || temperature <= 0)) {
      throw new Error(tr('クラスター更新・比較はJ > 0、T > 0で利用できます。それ以外は「クラスターなし」を選んでください。'));
    }
    return method === 'compare' ? ['hybrid', 'metropolis'] : [method];
  }

  function makeModels(methods, size, coupling, temperature, initial) {
    const first = new IsingModel(size, coupling, temperature, initial);
    return methods.map((method, index) => {
      const model = index === 0 ? first : new IsingModel(size, coupling, temperature, initial);
      if (index) model.spins.set(first.spins);
      return { method, model };
    });
  }

  function requireChart() {
    if (typeof Chart === 'undefined') throw new Error(tr('グラフのライブラリを読み込めませんでした。ネット接続を確認して再読み込みしてください。'));
  }

  const annotations = {
    id: 'isingAnnotations',
    afterDatasetsDraw(chart) {
      const { ctx, chartArea, scales } = chart;
      ctx.save();
      ctx.beginPath();
      ctx.rect(chartArea.left, chartArea.top, chartArea.right - chartArea.left, chartArea.bottom - chartArea.top);
      ctx.clip();
      chart.data.datasets.forEach((dataset, index) => {
        if (!chart.isDatasetVisible(index)) return;
        ctx.strokeStyle = dataset.borderColor;
        ctx.lineWidth = 1;
        for (const point of dataset.data) {
          if (!(point.error > 0)) continue;
          const x = scales.x.getPixelForValue(point.x);
          const top = scales.y.getPixelForValue(point.y + point.error);
          const bottom = scales.y.getPixelForValue(point.y - point.error);
          ctx.beginPath();
          ctx.moveTo(x, top); ctx.lineTo(x, bottom);
          ctx.moveTo(x - 4, top); ctx.lineTo(x + 4, top);
          ctx.moveTo(x - 4, bottom); ctx.lineTo(x + 4, bottom);
          ctx.stroke();
        }
      });
      if (chart.criticalT >= scales.x.min && chart.criticalT <= scales.x.max) {
        const x = scales.x.getPixelForValue(chart.criticalT);
        ctx.strokeStyle = '#888';
        ctx.setLineDash([5, 5]);
        ctx.beginPath(); ctx.moveTo(x, chartArea.top); ctx.lineTo(x, chartArea.bottom); ctx.stroke();
        ctx.fillStyle = chart.options.color;
        ctx.fillText(`Tc = ${chart.criticalT.toFixed(3)}`, Math.min(x + 4, chartArea.right - 85), chartArea.top + 14);
      }
      ctx.restore();
    }
  };

  function makeChart(id, datasets, xTitle, yTitle, bounds = {}) {
    const color = getComputedStyle(document.body).getPropertyValue('--site-text').trim() || '#333';
    return new Chart($(id).getContext('2d'), {
      type: 'scatter',
      data: { datasets },
      plugins: [annotations],
      options: {
        responsive: true, maintainAspectRatio: true, aspectRatio: 1.15,
        animation: false, color,
        plugins: { legend: { labels: { color } } },
        scales: {
          x: { type: 'linear', title: { display: true, text: xTitle, color }, ticks: { color } },
          y: { title: { display: true, text: yTitle, color }, ticks: { color }, ...bounds }
        }
      }
    });
  }

  function dataset(label, method, extras = {}) {
    return { label, data: [], borderColor: colors[method], backgroundColor: colors[method],
      showLine: true, pointRadius: 2, borderWidth: 2, tension: 0, ...extras };
  }

  function draw(model, id) {
    const canvas = $(id), ctx = canvas.getContext('2d');
    const cell = canvas.width / model.size;
    for (let x = 0; x < model.size; x++) {
      for (let y = 0; y < model.size; y++) {
        ctx.fillStyle = model.spins[x * model.size + y] === 1 ? '#d94b4b' : '#366cc4';
        ctx.fillRect(x * cell, y * cell, Math.ceil(cell), Math.ceil(cell));
      }
    }
  }

  function stopSimulation() {
    simulationToken++;
    clearTimeout(simulationTimer);
    simulationTimer = null;
    $('simulation-status').textContent = tr('停止しました。');
  }

  function startSimulation() {
    try {
      requireChart();
      const temperature = number('temperature', 0, 1e6);
      const coupling = number('interaction', -1e6, 1e6);
      const size = number('latticeSize', 3, 128, true);
      const thermal = number('thermalSteps', 0, 1e6, true);
      const interval = number('updateInterval', 1, 10000, true);
      const delay = number('stepSpeed', 0, 10000, true);
      const methods = selectedMethods('updateMethod', coupling, temperature);
      const models = makeModels(methods, size, coupling, temperature, $('initialState').value);
      stopSimulation();
      const token = simulationToken;
      if (historyChart) historyChart.destroy();
      historyChart = makeChart('magChart', methods.flatMap(method => [
        dataset(`${names[method]} |m|`, method, { pointRadius: 0 }),
        dataset(tr`${names[method]} m（符号付き）`, method, { pointRadius: 0, borderDash: [4, 4], hidden: true })
      ]), tr('熱化後の更新回数（実時間ではありません）'), tr('1スピン当たりの磁化'), { min: -1, max: 1 });
      let step = 0;
      $('spin-panel-2').hidden = models.length !== 2;
      models.forEach(({ method, model }, i) => {
        $(`spin-label-${i + 1}`).textContent = names[method];
        draw(model, i ? 'isingCanvas2' : 'isingCanvas');
      });
      const render = () => {
        const values = [];
        models.forEach(({ method, model }, i) => {
          draw(model, i ? 'isingCanvas2' : 'isingCanvas');
          const sample = model.measure();
          values.push(`${names[method]}: m = ${sample.magnetization.toFixed(3)}, |m| = ${Math.abs(sample.magnetization).toFixed(3)}`);
          if (step >= thermal) {
            [Math.abs(sample.magnetization), sample.magnetization].forEach((value, j) => {
              const data = historyChart.data.datasets[2 * i + j].data;
              data.push({ x: step - thermal, y: value });
              if (data.length > 1000) data.shift();
            });
          }
        });
        historyChart.update('none');
        $('simulation-status').textContent = tr`${step < thermal ? '熱化中' : '計測中'}（更新${step}回）／${values.join(' ／ ')}`;
      };
      render();
      const tick = () => {
        if (token !== simulationToken) return;
        models.forEach(({ method, model }) => model.update(method));
        step++;
        if (step % interval === 0 || step === thermal) render();
        simulationTimer = setTimeout(tick, delay);
      };
      simulationTimer = setTimeout(tick, delay);
    } catch (error) {
      $('simulation-status').textContent = tr(error.message);
    }
  }

  function stopSurvey() {
    surveyToken++;
    $('survey-status').textContent = tr('停止しました。計算済みの温度の結果を残しています。');
  }

  async function startSurvey() {
    let token;
    try {
      requireChart();
      const min = number('T_min', 1e-8, 1e6), max = number('T_max', min, 1e6);
      const increment = number('T_step', 1e-8, 1e6);
      const coupling = number('J_stat', -1e6, 1e6), size = number('N_stat', 3, 128, true);
      const thermal = number('thermalSteps_stat', 0, 1e6, true);
      const interval = number('sampleInterval', 1, 10000, true);
      const samples = number('samplesPerBin', 2, 1e6, true), binCount = number('numBins', 2, 1000, true);
      const methods = selectedMethods('surveyMethod', coupling, min);
      const pointCount = Math.floor((max - min) / increment + 1e-9) + 1;
      if (pointCount > 2001) throw new Error(tr('温度点数は2001以下にしてください。'));
      const temperatures = Array.from({ length: pointCount }, (_, i) => Number((min + i * increment).toPrecision(12))).reverse();
      const models = makeModels(methods, size, coupling, temperatures[0], $('surveyInitial').value);
      token = ++surveyToken; // Old async jobs can never write into the new charts.
      if (magnetizationChart) magnetizationChart.destroy();
      if (heatChart) heatChart.destroy();
      const magnetizationDatasets = methods.map(method => dataset(`${names[method]} ⟨|m|⟩`, method));
      if (coupling < 0) magnetizationDatasets.push(dataset(tr('⟨|mₛ|⟩（交代磁化）'), 'hybrid', { borderDash: [4, 4] }));
      if (coupling > 0) {
        magnetizationDatasets.push(dataset(tr('自発磁化の厳密解（無限系）'), 'hybrid', {
          borderColor: '#888', backgroundColor: '#888', borderDash: [5, 5], pointRadius: 0,
          data: Array.from({ length: 401 }, (_, i) => {
            const temperature = min + (max - min) * i / 400;
            return { x: temperature, y: exactMagnetization(temperature, coupling) };
          })
        }));
      }
      magnetizationChart = makeChart('mag_vs_T', magnetizationDatasets, tr('温度 T（kB = 1）'), '⟨|m|⟩', { min: 0, max: 1 });
      heatChart = makeChart('cv_vs_T', methods.map(method => dataset(`${names[method]} c / kB`, method)),
        tr('温度 T（kB = 1）'), tr('1スピン当たりの比熱 c / kB'), { min: 0 });
      for (const chart of [magnetizationChart, heatChart]) {
        chart.options.scales.x.min = min;
        chart.options.scales.x.max = max > min ? max : min + increment;
        if (coupling !== 0 && (coupling > 0 || size % 2 === 0)) chart.criticalT = criticalTemperature(coupling);
        chart.update('none');
      }
      let deadline = performance.now() + 12;
      const progress = message => { $('survey-status').textContent = message; };
      // Yield inside thermalization and sampling, not just between temperatures.
      const sweeps = async (model, method, count) => {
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
        const temperature = temperatures[t];
        const results = [];
        for (const { method, model } of models) {
          model.temperature = temperature;
          progress(tr`温度 ${t + 1}/${temperatures.length}（T = ${temperature}）／${names[method]}：熱化中`);
          if (!await sweeps(model, method, thermal)) return;
          const bins = [];
          for (let b = 0; b < binCount; b++) {
            const moments = new Moments();
            progress(tr`温度 ${t + 1}/${temperatures.length}（T = ${temperature}）／${names[method]}：Bin ${b + 1}/${binCount}`);
            for (let s = 0; s < samples; s++) {
              if (!await sweeps(model, method, interval)) return;
              moments.add(model.measure());
            }
            bins.push(moments);
          }
          results.push(summarizeBins(bins, temperature, model.count));
        }
        if (token !== surveyToken) return;
        results.forEach((result, i) => {
          magnetizationChart.data.datasets[i].data.unshift({ x: temperature, y: result.magnetization, error: result.magnetizationError });
          heatChart.data.datasets[i].data.unshift({ x: temperature, y: result.heatCapacity, error: result.heatCapacityError });
          if (coupling < 0) magnetizationChart.data.datasets[methods.length].data.unshift({
            x: temperature, y: result.staggered, error: result.staggeredError
          });
        });
        magnetizationChart.update('none'); heatChart.update('none');
        await new Promise(resolve => setTimeout(resolve, 0));
        if (token !== surveyToken) return;
      }
      progress(tr`完了：${temperatures.length}温度点、各温度・各方式で${samples * binCount}サンプル。`);
    } catch (error) {
      if (token === undefined || token === surveyToken) $('survey-status').textContent = tr(error.message);
    }
  }

  $('start-simulation').addEventListener('click', startSimulation);
  $('stop-simulation').addEventListener('click', stopSimulation);
  $('start-survey').addEventListener('click', startSurvey);
  $('stop-survey').addEventListener('click', stopSurvey);
})();
