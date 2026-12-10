/* AVERA — 色彩工具：色名辨識、配色和諧度計算 */
(function (global) {
  'use strict';

  function hexToRgb(hex) {
    hex = (hex || '#000000').replace('#', '');
    if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
    const n = parseInt(hex, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  function rgbToHex(r, g, b) {
    return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  }
  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0; const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return { h, s, l };
  }
  function hexToHsl(hex) { const c = hexToRgb(hex); return rgbToHsl(c.r, c.g, c.b); }

  /** 調整明暗：amt > 0 變亮，< 0 變暗 (-1 ~ 1) */
  function shade(hex, amt) {
    const c = hexToRgb(hex);
    const t = amt < 0 ? 0 : 255, p = Math.abs(amt);
    return rgbToHex(c.r + (t - c.r) * p, c.g + (t - c.g) * p, c.b + (t - c.b) * p);
  }
  function mix(a, b, t) {
    const x = hexToRgb(a), y = hexToRgb(b);
    return rgbToHex(x.r + (y.r - x.r) * t, x.g + (y.g - x.g) * t, x.b + (y.b - x.b) * t);
  }

  // 常見服裝色名（用於自動辨識）
  const NAMED = [
    ['黑色', '#1b1b1d'], ['炭灰', '#3d3f44'], ['灰色', '#8a8c90'], ['淺灰', '#c9cacc'], ['白色', '#f4f3ef'],
    ['米白', '#ece3d0'], ['卡其', '#c3a77c'], ['駝色', '#a97c50'], ['咖啡', '#6b4630'], ['酒紅', '#6e1f2c'],
    ['紅色', '#c62f2f'], ['磚紅', '#b0533b'], ['粉紅', '#eaa4b4'], ['橘色', '#e07a2e'], ['芥末黃', '#cfa33a'],
    ['黃色', '#f0d24a'], ['橄欖綠', '#6b6f3a'], ['軍綠', '#4c5a3b'], ['綠色', '#3f8f5a'], ['薄荷綠', '#a6d8c0'],
    ['湖水藍', '#5fb3c4'], ['天藍', '#9cc3e6'], ['牛仔藍', '#4a6e96'], ['藍色', '#2f5fae'], ['深藍', '#1f2d4d'],
    ['紫色', '#6c4c9c'], ['薰衣草', '#b8a8d8']
  ];
  function colorDistance(a, b) {
    const x = hexToRgb(a), y = hexToRgb(b);
    const rm = (x.r + y.r) / 2;
    const dr = x.r - y.r, dg = x.g - y.g, db = x.b - y.b;
    return Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db);
  }
  function nameOf(hex) {
    let best = NAMED[0], bd = Infinity;
    for (const n of NAMED) { const d = colorDistance(hex, n[1]); if (d < bd) { bd = d; best = n; } }
    return best[0];
  }

  /** 是否為中性色（黑白灰、米、卡其、駝、牛仔藍、深藍視為百搭色） */
  function isNeutral(hex) {
    const { h, s, l } = hexToHsl(hex);
    if (s < 0.16 || l < 0.17 || l > 0.9) return true;
    if (h >= 20 && h <= 45 && s < 0.5 && l > 0.35) return true;      // 米、卡其、駝
    if (h >= 200 && h <= 230 && s < 0.45 && l < 0.5) return true;     // 牛仔藍 / 海軍藍
    return false;
  }
  function hueDiff(a, b) { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; }

  /**
   * 計算一組顏色的配色和諧度，回傳 { score, reason }
   * 規則：中性色打底 + 0~1 個重點色最穩；兩個彩色看同色系或互補；三個以上彩色扣分
   */
  function harmony(hexes) {
    const accents = hexes.filter(h => !isNeutral(h));
    const uniq = [];
    for (const a of accents) if (!uniq.some(u => colorDistance(u, a) < 60)) uniq.push(a);
    let score = 0, reason = '';
    if (uniq.length === 0) { score = 8; reason = '全中性色打底，簡約耐看'; }
    else if (uniq.length === 1) { score = 12; reason = `中性色搭配一個${nameOf(uniq[0])}亮點`; }
    else if (uniq.length === 2) {
      const d = hueDiff(hexToHsl(uniq[0]).h, hexToHsl(uniq[1]).h);
      if (d < 40) { score = 10; reason = '同色系漸層搭配，協調有層次'; }
      else if (d > 150) { score = 7; reason = '互補色撞色，活潑吸睛'; }
      else if (d > 100 && d <= 150) { score = 2; reason = '對比色搭配，較有個性'; }
      else { score = -3; reason = '兩種彩色色相差距不上不下，略顯雜亂'; }
    } else { score = -8; reason = '彩色超過三種，視覺較凌亂'; }
    // 明度對比：上下身有明暗差較有層次
    const ls = hexes.map(h => hexToHsl(h).l);
    if (ls.length >= 2 && Math.max(...ls) - Math.min(...ls) > 0.25) score += 3;
    return { score, reason };
  }

  global.AColor = { hexToRgb, rgbToHex, rgbToHsl, hexToHsl, shade, mix, nameOf, isNeutral, harmony, colorDistance, NAMED };
})(window);
