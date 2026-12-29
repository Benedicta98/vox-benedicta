// Canvas charts shared by the panels: line / area time series and small sparklines.
// One y-scale per chart; every axis label names a value the chart reaches.

import { fmtCompact, fmtDate, getLang } from '../i18n.js';

const css = (name, fallback) => {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
};

export const SERIES_COLORS = ['#6cc4ff', '#ffb454', '#56d39c', '#ff7a5c', '#b58cf0', '#e06a8a', '#e8c84a', '#8fd3d0'];

function setup(canvas) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth || 300, hgt = canvas.clientHeight || 150;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(hgt * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(hgt * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, hgt);
  return { ctx, w, h: hgt };
}

/** "Nice" axis maximum and step for a value range starting at min. */
function niceScale(min, max, steps = 4) {
  if (!(max > min)) max = min + 1;
  const raw = (max - min) / steps;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  return { lo, hi, step };
}

/**
 * Draws a time-series chart.
 * @param {HTMLCanvasElement} canvas  (class "chart")
 * @param {object} o
 * @param {{ label?: string, ticks: number[], values: number[], color?: string, area?: boolean, dashed?: boolean }[]} o.series
 * @param {number} [o.startEpochMs]  simulation start, to label the x axis with dates (ticks are hours)
 * @param {(v:number)=>string} [o.format]  y label formatter
 * @param {boolean} [o.zeroBased=true]
 * @param {number} [o.cursorTick]   draws a vertical marker (current time)
 * @param {number} [o.yMax]         fixed upper bound
 */
export function drawSeriesChart(canvas, o) {
  const { ctx, w, h } = setup(canvas);
  const series = (o.series || []).filter((s) => s && s.values && s.values.length);
  const format = o.format || fmtCompact;
  const textDim = css('--text-faint', '#6c7f98');
  const line = 'rgba(150,180,215,0.12)';
  ctx.font = `10.5px ${css('--font-mono', 'monospace')}`;

  if (!series.length) {
    ctx.fillStyle = textDim;
    ctx.textAlign = 'center';
    ctx.fillText(getLang() === 'hu' ? 'Még nincs adat' : 'No data yet', w / 2, h / 2);
    return;
  }

  let tMin = Infinity, tMax = -Infinity, vMin = Infinity, vMax = -Infinity;
  for (const s of series) {
    for (let i = 0; i < s.values.length; i++) {
      const t = s.ticks[i], v = s.values[i];
      if (t < tMin) tMin = t; if (t > tMax) tMax = t;
      if (v < vMin) vMin = v; if (v > vMax) vMax = v;
    }
  }
  if (o.zeroBased !== false && vMin > 0) vMin = 0;
  if (o.yMax !== undefined) vMax = o.yMax;
  if (tMax === tMin) tMax = tMin + 24;
  const { lo, hi, step } = niceScale(vMin, vMax);

  // layout: measure the widest y label
  let labelW = 0;
  for (let v = lo; v <= hi + step * 1e-6; v += step) labelW = Math.max(labelW, ctx.measureText(format(v)).width);
  const padL = Math.ceil(labelW) + 10, padR = 10, padT = 10, padB = 20;
  const pw = w - padL - padR, ph = h - padT - padB;
  const X = (t) => padL + ((t - tMin) / (tMax - tMin)) * pw;
  const Y = (v) => padT + ph - ((v - lo) / (hi - lo)) * ph;

  // grid + y labels
  ctx.strokeStyle = line;
  ctx.fillStyle = textDim;
  ctx.lineWidth = 1;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let v = lo; v <= hi + step * 1e-6; v += step) {
    const y = Math.round(Y(v)) + 0.5;
    ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke();
    ctx.fillText(format(v), padL - 6, y);
  }
  // x labels: start, middle, end
  ctx.textBaseline = 'alphabetic';
  const xLabel = (t) => {
    if (o.startEpochMs === undefined) return `${Math.round(t / 24)}`;
    return fmtDate(new Date(o.startEpochMs + t * 3600000), { short: true });
  };
  // only the labels that fit side by side: the end always, then the start, then the middle
  const xs = xLabel(tMin), xm = xLabel((tMin + tMax) / 2), xe = xLabel(tMax);
  const ws = ctx.measureText(xs).width, wm = ctx.measureText(xm).width, we = ctx.measureText(xe).width;
  ctx.textAlign = 'right';
  ctx.fillText(xe, w - padR, h - 5);
  if (pw > ws + we + 14) { ctx.textAlign = 'left'; ctx.fillText(xs, padL, h - 5); }
  if (pw / 2 > wm / 2 + Math.max(ws, we) + 14) { ctx.textAlign = 'center'; ctx.fillText(xm, padL + pw / 2, h - 5); }

  // series
  series.forEach((s, k) => {
    const color = s.color || SERIES_COLORS[k % SERIES_COLORS.length];
    const n = s.values.length;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const x = X(s.ticks[i]), y = Y(Math.min(hi, Math.max(lo, s.values[i])));
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.8;
    ctx.lineJoin = 'round';
    ctx.setLineDash(s.dashed ? [5, 4] : []);
    ctx.stroke();
    ctx.setLineDash([]);
    if (s.area || (series.length === 1 && s.area !== false)) {
      ctx.lineTo(X(s.ticks[n - 1]), Y(lo));
      ctx.lineTo(X(s.ticks[0]), Y(lo));
      ctx.closePath();
      const grad = ctx.createLinearGradient(0, padT, 0, padT + ph);
      grad.addColorStop(0, color + '55');
      grad.addColorStop(1, color + '05');
      ctx.fillStyle = grad;
      ctx.fill();
    }
    // emphasised endpoint
    const ex = X(s.ticks[n - 1]), ey = Y(Math.min(hi, Math.max(lo, s.values[n - 1])));
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(ex, ey, 3, 0, Math.PI * 2); ctx.fill();
  });

  if (o.cursorTick !== undefined && o.cursorTick >= tMin && o.cursorTick <= tMax) {
    const x = Math.round(X(o.cursorTick)) + 0.5;
    ctx.strokeStyle = css('--accent', '#ffb454');
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, padT + ph); ctx.stroke();
    ctx.setLineDash([]);
  }
}

/** Tiny inline trend line without axes. */
export function drawSparkline(canvas, values, color = '#6cc4ff') {
  const { ctx, w, h } = setup(canvas);
  if (!values || values.length < 2) return;
  let lo = Infinity, hi = -Infinity;
  for (const v of values) { if (v < lo) lo = v; if (v > hi) hi = v; }
  if (hi === lo) hi = lo + 1;
  ctx.beginPath();
  values.forEach((v, i) => {
    const x = 1 + (i / (values.length - 1)) * (w - 4), y = h - 2 - ((v - lo) / (hi - lo)) * (h - 4);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const last = values[values.length - 1];
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(w - 3, h - 2 - ((last - lo) / (hi - lo)) * (h - 4), 2, 0, Math.PI * 2); ctx.fill();
}

/** Horizontal bar list: [{ label, value, color? }] sorted by the caller. */
export function drawBars(canvas, rows, o = {}) {
  const { ctx, w, h } = setup(canvas);
  const format = o.format || fmtCompact;
  if (!rows.length) return;
  const max = Math.max(...rows.map((r) => r.value), 1e-9);
  const rowH = Math.min(22, h / rows.length);
  ctx.font = `11px ${css('--font-body', 'sans-serif')}`;
  ctx.textBaseline = 'middle';
  let labelW = 0;
  for (const r of rows) labelW = Math.max(labelW, ctx.measureText(r.label).width);
  labelW = Math.min(labelW, w * 0.4);
  rows.forEach((r, i) => {
    const y = i * rowH + rowH / 2;
    ctx.fillStyle = css('--text-dim', '#a2b3c9');
    ctx.textAlign = 'left';
    ctx.fillText(r.label, 0, y, labelW);
    const valueText = format(r.value);
    const valueW = ctx.measureText(valueText).width + 8;
    const bw = Math.max(1, (r.value / max) * (w - labelW - 10 - valueW));
    ctx.fillStyle = r.color || SERIES_COLORS[0];
    ctx.fillRect(labelW + 8, y - rowH * 0.3, bw, rowH * 0.6);
    ctx.fillStyle = css('--text', '#e7eef7');
    ctx.fillText(valueText, labelW + 12 + bw, y);
  });
}
