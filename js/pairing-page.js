'use strict';
(() => {
  const tr = globalThis.PhysicsI18n?.text || ((s, ...v) => Array.isArray(s) ? s.reduce((out, part, i) => out + (i ? v[i - 1] : '') + part, '') : s);
  const $ = id => document.getElementById(id);
  let worker = null, workerURL = null, token = 0, charts = [];
  function releaseWorker() {
    if (worker) { worker.terminate(); worker = null; }
    if (workerURL) { URL.revokeObjectURL(workerURL); workerURL = null; }
  }
  function number(id, min, max, integer = false) {
    const el = $(id), value = Number(el.value);
    if (!el.value.trim() || !Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) {
      throw new Error(tr`${el.labels[0].textContent} は${min}〜${max}の${integer ? '整数' : '数値'}にしてください。`);
    }
    return value;
  }
  function series(label, color, data, extra = {}) {
    return { label, data, borderColor: color, backgroundColor: color, showLine: true, pointRadius: 0, borderWidth: 2, ...extra };
  }
  const markers = {
    id: 'pairingTemperatures',
    afterDatasetsDraw(chart) {
      if (!chart.transitionMarkers) return;
      const { ctx, chartArea: area, scales } = chart;
      ctx.save(); ctx.setLineDash([4, 5]);
      for (const [temperature, color] of chart.transitionMarkers) {
        if (temperature === null) continue;
        const x = scales.x.getPixelForValue(temperature);
        ctx.strokeStyle = color; ctx.beginPath(); ctx.moveTo(x, area.top); ctx.lineTo(x, area.bottom); ctx.stroke();
      }
      ctx.restore();
    }
  };
  function makeChart(id, datasets, yTitle, yMax, transitions) {
    const color = getComputedStyle(document.body).getPropertyValue('--site-text').trim() || '#333';
    const chart = new Chart($(id).getContext('2d'), {
      type: 'scatter', data: { datasets }, plugins: [markers],
      options: { responsive: true, maintainAspectRatio: true, aspectRatio: 1.2, animation: false, color,
        plugins: { legend: { labels: { color, boxWidth: 15 } } },
        scales: {
          x: { type: 'linear', min: 0, title: { display: true, text: 'T / t（kB = 1）', color }, ticks: { color } },
          y: { min: 0, max: yMax, title: { display: true, text: yTitle, color }, ticks: { color } }
        }
      }
    });
    chart.transitionMarkers = [[transitions.pairing, '#a64782'], [transitions.nk, '#b66a16'], [transitions.xy, '#487bc0']];
    chart.update('none'); return chart;
  }
  function show(result) {
    const { parameters: p, transitions: t, states, ground } = result;
    $('pairing-tpair').textContent = t.pairing.toFixed(5);
    $('pairing-tnk').textContent = t.nk === null ? tr('適用不可') : t.nk.toFixed(5);
    $('pairing-txy').textContent = t.xy === null ? tr('適用不可') : t.xy.toFixed(5);
    $('pairing-checks').textContent = tr`|U|/t=${p.attraction}、n=${p.density}。零温度のギャップ Δ(0)/t=${ground.delta.toFixed(5)}、化学ポテンシャル μ(0)/t=${ground.physicalMu.toFixed(5)}。`;
    const notes = [];
    if (t.halfFilled) notes.push(tr('半充填 n=1：このHubbard模型には擬スピンSU(2)対称性があり、無限系の有限温度BKT転移はありません（T_BKT=0）。下の位相だけの近似は適用せず、温度の交点を報告しません。'));
    else if (Math.abs(p.density - 1) < 0.15) notes.push(tr('半充填に近いため、電荷秩序との競合を無視した位相だけの近似の誤差が大きくなります。'));
    if (result.maxMeshDifference > 0.01 || result.maxResponseDifference > 0.005) notes.push(tr('小さいエネルギースケールを捉えるため、運動量の分割数Mを増やして計算してください。'));
    $('pairing-caveats').textContent = notes.join(' ');
    charts.forEach(c => c.destroy());
    const end = states[states.length - 1].temperature;
    charts = [
      makeChart('pairingGapChart', [series(tr('Δ / t（BCS平均場）'), '#a64782', states.map(s => ({ x: s.temperature, y: s.delta })))],
        tr('ギャップ Δ / t'), 1.1 * ground.delta, t),
      makeChart('pairingStiffnessChart', [
        series(tr('J_BCS / t（渦の繰り込み前）'), '#137e76', states.map(s => ({ x: s.temperature, y: s.stiffness }))),
        series(tr('2T / π（NK条件）'), '#b66a16', [{ x: 0, y: 0 }, { x: end, y: 2 * end / Math.PI }], { borderDash: [5, 4] }),
        series(tr('T / 0.893（XY写像）'), '#487bc0', [{ x: 0, y: 0 }, { x: end, y: end / 0.893 }], { borderDash: [3, 4] })
      ], tr('位相剛性 J_BCS / t'), 1.15 * ground.stiffness, t)
    ];
    $('pairing-status').textContent = tr('計算完了。温度はtを単位とした値です。3つの温度の定義を下の説明と合わせて確認してください。');
  }
  $('start-pairing').addEventListener('click', () => {
    let current;
    try {
      if (typeof Chart === 'undefined') throw new Error(tr('グラフの読み込みに失敗しました。再読み込みしてください。'));
      if (typeof Worker === 'undefined') throw new Error(tr('このブラウザーではバックグラウンド計算を利用できません。'));
      const parameters = { attraction: number('pairingU', 1, 16), density: number('pairingDensity', 0.1, 1.9),
        mesh: number('pairingMesh', 16, 128, true), points: number('pairingPoints', 21, 121, true) };
      if (parameters.mesh % 2) throw new Error(tr('運動量メッシュMは偶数にしてください。'));
      current = ++token;
      releaseWorker();
      if (location.protocol === 'file:') {
        if (typeof Pairing === 'undefined') throw new Error(tr('計算ファイルを読み込めませんでした。ページを再読み込みしてください。'));
        workerURL = URL.createObjectURL(new Blob([Pairing.workerSource()], { type: 'text/javascript' }));
        worker = new Worker(workerURL);
      } else {
        worker = new Worker('../js/pairing-worker.js?v=2');
      }
      $('pairing-status').textContent = tr('計算を開始します。');
      worker.onmessage = ({ data }) => {
        if (current !== token) return;
        if (data.type === 'progress') $('pairing-status').textContent = tr(data.text);
        else {
          try {
            if (data.type === 'result') show(data); else $('pairing-status').textContent = tr(data.text);
          } catch (error) {
            $('pairing-status').textContent = tr`結果の表示に失敗しました：${error.message}`;
          } finally { releaseWorker(); }
        }
      };
      worker.onerror = error => {
        if (current !== token) return;
        error.preventDefault();
        $('pairing-status').textContent = tr('計算を開始できませんでした。ページを再読み込みしてください。');
        releaseWorker();
      };
      worker.postMessage(parameters);
    } catch (error) {
      if (current === token) releaseWorker();
      $('pairing-status').textContent = tr(error.message);
    }
  });
  $('stop-pairing').addEventListener('click', () => {
    token++; releaseWorker();
    $('pairing-status').textContent = tr('計算を停止しました。前回の完了した結果は保持しています。');
  });
})();
