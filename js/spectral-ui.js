/* Shared canvas plotting and cancellable, file://-compatible calculations. */
(function (root) {
  'use strict';
  const tr = globalThis.PhysicsI18n?.text || ((s, ...v) => Array.isArray(s) ? s.reduce((out, part, i) => out + (i ? v[i - 1] : '') + part, '') : s);
  const $ = id => document.getElementById(id);
  function number(id, min, max, integer = false) {
    const el = $(id), value = Number(el.value);
    if (!el.value.trim() || !Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) throw new Error(tr`${el.labels[0].textContent}：${min}〜${max}${integer ? 'の整数' : ''}を入力してください。`);
    return value;
  }
  class Calculation {
    constructor(status, progress) { this.status = $(status); this.progress = $(progress); this.token = 0; }
    release() { if (this.worker) this.worker.terminate(); if (this.url) URL.revokeObjectURL(this.url); this.worker = null; this.url = null; }
    stop() { this.token++; this.release(); this.progress.hidden = true; this.status.textContent = tr('停止しました。最後に完了した結果を表示しています。'); }
    start(kind, parameters, complete) {
      const token = ++this.token; this.release(); this.progress.value = 0; this.progress.hidden = false;
      try {
        const source = SpectralNumerics.source() + '\n' + BandModels.source() + `
self.onmessage = ({data}) => {
  try { const result = BandModels.run(data.kind, data.parameters, progress => self.postMessage({type:'progress', ...progress})); self.postMessage({type:'result', result}); }
  catch (error) { self.postMessage({type:'error', text:error.message}); }
};`;
        this.url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
        this.worker = new Worker(this.url);
        this.status.textContent = tr('計算を開始します…');
        this.worker.onmessage = ({ data }) => {
          if (token !== this.token) return;
          if (data.type === 'progress') { this.status.textContent = tr(data.text); this.progress.value = data.fraction; return; }
          this.release(); this.progress.hidden = true;
          try {
            if (data.type === 'error') throw new Error(data.text);
            complete(data.result);
          } catch (error) { this.status.textContent = tr(error.message); }
        };
        this.worker.onerror = event => {
          if (token !== this.token) return;
          event.preventDefault(); this.release(); this.progress.hidden = true;
          this.status.textContent = tr('計算を開始できませんでした。ページを再読み込みしてください。');
        };
        this.worker.postMessage({ kind, parameters });
      } catch (error) { this.release(); this.progress.hidden = true; this.status.textContent = tr(error.message); }
    }
  }
  function frame(canvas, { xmin, xmax, ymin, ymax, xTicks, xlabel, ylabel, aspect = 0.62 }) {
    const width = Math.max(280, canvas.getBoundingClientRect().width), height = Math.max(300, width * aspect);
    const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio); canvas.style.height = `${height}px`;
    const ctx = canvas.getContext('2d'); ctx.scale(ratio, ratio);
    const style = getComputedStyle(document.body), color = style.getPropertyValue('--site-text').trim() || '#21302e';
    ctx.fillStyle = style.getPropertyValue('--site-surface').trim() || '#fff'; ctx.fillRect(0, 0, width, height);
    const area = { left: 62, right: width - 20, top: 24, bottom: height - 50 };
    const x = value => area.left + (value - xmin) / (xmax - xmin) * (area.right - area.left);
    const y = value => area.bottom - (value - ymin) / (ymax - ymin) * (area.bottom - area.top);
    ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (let i = 0; i <= 4; i++) {
      const value = ymin + (ymax - ymin) * i / 4, py = y(value);
      ctx.strokeStyle = style.getPropertyValue('--site-border').trim() || '#ddd'; ctx.beginPath(); ctx.moveTo(area.left, py); ctx.lineTo(area.right, py); ctx.stroke();
      ctx.fillStyle = color; ctx.fillText(Number(value.toPrecision(3)).toString(), area.left - 8, py);
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    const ticks = xTicks || Array.from({ length: 5 }, (_, i) => ({ x: xmin + (xmax - xmin) * i / 4, label: (xmin + (xmax - xmin) * i / 4).toFixed(2) }));
    for (const tick of ticks) {
      ctx.fillStyle = color; ctx.fillText(tick.label, x(tick.x), area.bottom + 8);
      ctx.strokeStyle = style.getPropertyValue('--site-border').trim() || '#ddd'; ctx.beginPath(); ctx.moveTo(x(tick.x), area.top); ctx.lineTo(x(tick.x), area.bottom); ctx.stroke();
    }
    ctx.fillText(xlabel, (area.left + area.right) / 2, height - 18);
    ctx.save(); ctx.translate(14, (area.top + area.bottom) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText(ylabel, 0, 0); ctx.restore();
    return { ctx, area, x, y, width, height, xmin, xmax, ymin, ymax, color };
  }
  function clip(plot, draw) {
    const { ctx, area } = plot; ctx.save(); ctx.beginPath(); ctx.rect(area.left, area.top, area.right - area.left, area.bottom - area.top); ctx.clip(); draw(ctx); ctx.restore();
  }
  function line(plot, points, color, width = 1.5) {
    plot.ctx.strokeStyle = color; plot.ctx.lineWidth = width; plot.ctx.beginPath();
    points.forEach((p, i) => { if (i === 0) plot.ctx.moveTo(plot.x(p.x), plot.y(p.y)); else plot.ctx.lineTo(plot.x(p.x), plot.y(p.y)); }); plot.ctx.stroke();
  }
  function download(name, content, type = 'text/csv;charset=utf-8') {
    const url = URL.createObjectURL(new Blob([content], { type })); const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function png(canvas, name) { const a = document.createElement('a'); a.download = name; a.href = canvas.toDataURL('image/png'); a.click(); }
  function redrawOnChange(draw) { window.addEventListener('resize', draw); new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] }); }
  root.SpectralUI = { $, number, Calculation, frame, clip, line, download, png, redrawOnChange };
})(globalThis);
