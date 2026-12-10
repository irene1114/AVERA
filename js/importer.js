/*
 * AVERA — 衣物照片匯入：自動去背、手動修邊、主色辨識
 * 去背演算法：
 *   1. 取影像四邊像素的中位數作為背景色
 *   2. 從邊框所有像素做洪水填充（flood fill），色差小於門檻者視為背景
 *   3. 邊緣做 1px 羽化，避免鋸齒
 *   4. 以 k-means（k=3）找出衣物主色，自動對應色名
 */
(function (global) {
  'use strict';
  const C = global.AColor;
  const MAX = 720;

  function loadImage(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { res(img); };
      img.onerror = () => rej(new Error('無法讀取圖片'));
      img.src = url;
    });
  }

  class Cutout {
    constructor(img) {
      const k = Math.min(1, MAX / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
      this.w = Math.round((img.naturalWidth || img.width) * k);
      this.h = Math.round((img.naturalHeight || img.height) * k);
      const c = document.createElement('canvas'); c.width = this.w; c.height = this.h;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, this.w, this.h);
      this.orig = ctx.getImageData(0, 0, this.w, this.h);
      this.mask = new Uint8ClampedArray(this.w * this.h).fill(255);
      this.history = [];
    }
    bgColor() {
      const d = this.orig.data, w = this.w, h = this.h, rs = [], gs = [], bs = [];
      const push = (x, y) => { const i = (y * w + x) * 4; rs.push(d[i]); gs.push(d[i + 1]); bs.push(d[i + 2]); };
      for (let x = 0; x < w; x += 2) { push(x, 0); push(x, h - 1); }
      for (let y = 0; y < h; y += 2) { push(0, y); push(w - 1, y); }
      const med = a => a.sort((p, q) => p - q)[a.length >> 1];
      return [med(rs), med(gs), med(bs)];
    }
    /** 自動去背；tol 0~100 */
    auto(tol = 30) {
      this.snapshot();
      const d = this.orig.data, w = this.w, h = this.h, n = w * h;
      const bg = this.bgColor();
      const thr = (tol / 100) * 160 + 12;
      const dist = i => { const r = d[i * 4] - bg[0], g = d[i * 4 + 1] - bg[1], b = d[i * 4 + 2] - bg[2]; return Math.sqrt(r * r * 0.9 + g * g * 1.2 + b * b * 0.9); };
      const isBg = new Uint8Array(n), stack = new Int32Array(n);
      let sp = 0;
      const seed = i => { if (!isBg[i] && dist(i) < thr) { isBg[i] = 1; stack[sp++] = i; } };
      for (let x = 0; x < w; x++) { seed(x); seed((h - 1) * w + x); }
      for (let y = 0; y < h; y++) { seed(y * w); seed(y * w + w - 1); }
      while (sp) {
        const i = stack[--sp], x = i % w;
        if (x > 0) seed(i - 1); if (x < w - 1) seed(i + 1);
        if (i >= w) seed(i - w); if (i < n - w) seed(i + w);
      }
      const m = this.mask;
      for (let i = 0; i < n; i++) m[i] = isBg[i] ? 0 : 255;
      // 羽化：與背景相鄰的前景像素給半透明
      for (let i = w; i < n - w; i++) {
        if (m[i] === 255 && (isBg[i - 1] || isBg[i + 1] || isBg[i - w] || isBg[i + w])) m[i] = 150;
      }
      return this;
    }
    keepAll() { this.snapshot(); this.mask.fill(255); }
    snapshot() { this.history.push(this.mask.slice()); if (this.history.length > 20) this.history.shift(); }
    undo() { if (this.history.length) this.mask = this.history.pop(); }
    /** 筆刷：erase=true 擦除、false 還原 */
    brush(cx, cy, r, erase) {
      const w = this.w, h = this.h, m = this.mask;
      for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(h, cy + r); y++) {
        for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(w, cx + r); x++) {
          const dd = Math.hypot(x - cx, y - cy);
          if (dd > r) continue;
          const soft = dd > r * 0.7 ? (r - dd) / (r * 0.3) : 1;
          const i = y * w + x;
          m[i] = erase ? Math.min(m[i], 255 * (1 - soft)) : Math.max(m[i], 255 * soft);
        }
      }
    }
    composite() {
      const out = new ImageData(new Uint8ClampedArray(this.orig.data), this.w, this.h);
      for (let i = 0; i < this.mask.length; i++) out.data[i * 4 + 3] = this.mask[i];
      return out;
    }
    drawTo(canvas) {
      canvas.width = this.w; canvas.height = this.h;
      canvas.getContext('2d').putImageData(this.composite(), 0, 0);
    }
    /** 裁切到衣物範圍並輸出 dataURL 與主色 */
    export() {
      const w = this.w, h = this.h, m = this.mask;
      let x0 = w, y0 = h, x1 = 0, y1 = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 <= x0 || y1 <= y0) { x0 = 0; y0 = 0; x1 = w - 1; y1 = h - 1; }
      const pad = 4; x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
      const c = document.createElement('canvas'); c.width = this.w; c.height = this.h;
      c.getContext('2d').putImageData(this.composite(), 0, 0);
      const out = document.createElement('canvas'); out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
      out.getContext('2d').drawImage(c, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
      let url = out.toDataURL('image/webp', 0.86);
      if (!url.startsWith('data:image/webp')) url = out.toDataURL('image/png');
      return { dataURL: url, color: this.dominant(), aspect: out.width / out.height };
    }
    /** k-means 主色 */
    dominant() {
      const d = this.orig.data, m = this.mask, px = [];
      const step = Math.max(1, Math.floor(m.length / 6000));
      for (let i = 0; i < m.length; i += step) if (m[i] > 200) px.push([d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]);
      if (!px.length) return '#888888';
      let cent = [px[0], px[Math.floor(px.length / 2)], px[px.length - 1]].map(p => p.slice());
      const asg = new Array(px.length).fill(0);
      for (let it = 0; it < 8; it++) {
        for (let i = 0; i < px.length; i++) {
          let best = 0, bd = Infinity;
          for (let k = 0; k < 3; k++) { const c = cent[k]; const dd = (px[i][0] - c[0]) ** 2 + (px[i][1] - c[1]) ** 2 + (px[i][2] - c[2]) ** 2; if (dd < bd) { bd = dd; best = k; } }
          asg[i] = best;
        }
        const sum = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
        px.forEach((p, i) => { const s = sum[asg[i]]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++; });
        cent = sum.map((s, k) => s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3]] : cent[k]);
        this._counts = sum.map(s => s[3]);
      }
      let k = 0; for (let i = 1; i < 3; i++) if (this._counts[i] > this._counts[k]) k = i;
      return C.rgbToHex(...cent[k]);
    }
  }

  global.AImporter = { loadImage, Cutout };
})(window);
