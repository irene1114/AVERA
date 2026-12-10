/*
 * AVERA — 參數化人偶與衣物渲染引擎（純 SVG，無外部套件）
 *
 * 設計重點：
 *  1. 人偶由「身形參數」（肩寬、胸圍、腰圍、臀圍、身高）計算出各部位關鍵點，
 *     再以 Catmull-Rom 曲線平滑連接，產生自然的身體輪廓。
 *  2. 衣物版型與人偶共用同一組關鍵點，因此改變身形時衣服會跟著「真的穿在身上」。
 *  3. 所有部位都疊一層明暗漸層（shade overlay），模擬圓柱體受光，讓人偶與布料有立體感。
 *  4. 使用者匯入的衣服照片可以：
 *     (a) 「版型貼合」：把照片當成布料材質，填入對應版型 → 會依身形變形穿上
 *     (b) 「原圖疊加」：直接把去背後的照片放到對應部位，可微調位置與大小
 */
(function (global) {
  'use strict';
  const C = global.AColor;
  const G = global.AGarments;
  const CX = 200;
  const f = n => (Math.round(n * 10) / 10);
  let uid = 0;

  // ───────────────────────── 幾何工具 ─────────────────────────
  /** 將點列平滑成 SVG path；點格式 [x, y, isCorner] */
  function smooth(pts, closed = true) {
    const n = pts.length;
    if (n < 2) return '';
    const get = i => closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))];
    const tan = pts.map((p, i) => {
      if (p[2]) return [0, 0];
      if (!closed && (i === 0 || i === n - 1)) return [0, 0];
      const a = get(i - 1), b = get(i + 1);
      return [(b[0] - a[0]) / 2, (b[1] - a[1]) / 2];
    });
    let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
    const segs = closed ? n : n - 1;
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % n;
      const p1 = pts[i], p2 = pts[j], t1 = tan[i], t2 = tan[j];
      d += `C${f(p1[0] + t1[0] / 3)} ${f(p1[1] + t1[1] / 3)} ${f(p2[0] - t2[0] / 3)} ${f(p2[1] - t2[1] / 3)} ${f(p2[0])} ${f(p2[1])}`;
    }
    return d + (closed ? 'Z' : '');
  }
  /** 以右半邊的點（dx 相對中心）鏡射成左右對稱的封閉路徑 */
  function mirrored(right, extraBottom = []) {
    const pts = right.map(p => [CX + p[0], p[1], p[2]]);
    for (const p of extraBottom) pts.push([CX + p[0], p[1], p[2]]);
    for (let i = right.length - 1; i >= 0; i--) pts.push([CX - right[i][0], right[i][1], right[i][2]]);
    return pts;
  }
  /** 一維平滑插值：rows = [[y, v], ...] */
  function interp(rows, y) {
    if (y <= rows[0][0]) return rows[0][1];
    const last = rows[rows.length - 1];
    if (y >= last[0]) return last[1];
    let i = 0;
    while (i < rows.length - 2 && y > rows[i + 1][0]) i++;
    const p0 = rows[Math.max(0, i - 1)], p1 = rows[i], p2 = rows[i + 1], p3 = rows[Math.min(rows.length - 1, i + 2)];
    const t = (y - p1[0]) / (p2[0] - p1[0]);
    const m1 = (p2[1] - p0[1]) / 2, m2 = (p3[1] - p1[1]) / 2;
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[1] + (t3 - t2) * m2;
  }
  const lerp = (a, b, t) => a + (b - a) * t;

  // ───────────────────────── 身體模型 ─────────────────────────
  const DEFAULT_BODY = {
    figure: 'female', height: 163, shoulder: 0.5, bust: 0.5, waist: 0.45, hip: 0.5,
    skin: '#efc9ad', hair: 'long', hairColor: '#3b2a20', face: 'real', eyeColor: '#4a3426',
    faceShape: 'oval', eyeShape: 'almond', glasses: 'none', beard: 'none', lips: 'natural'
  };
  /** 切換性別時套用的預設外觀 */
  const FIGURE_DEFAULTS = {
    female: { hair: 'long', faceShape: 'oval', eyeShape: 'almond', beard: 'none', lips: 'rose' },
    male: { hair: 'short', faceShape: 'square', eyeShape: 'mono', lips: 'natural' }
  };
  const SKINS = ['#f7dfcc', '#efc9ad', '#e3b48f', '#cc9268', '#a8704b', '#7a4d31', '#58351f'];
  const HAIR_COLORS = ['#1d1714', '#3b2a20', '#6a4a33', '#a07850', '#d6b685', '#9a9a9a', '#7b2f2f', '#b9a7c9'];
  const HAIR_STYLES = { long: '中分長直髮', bangs: '齊瀏海長髮', wavy: '大波浪', medium: '中長層次', bob: '鮑伯頭', pixie: '精靈短髮', short: '韓系短髮', sidepart: '旁分油頭', buzz: '平頭', curly: '捲髮', ponytail: '高馬尾', bun: '丸子頭' };

  function buildBody(p) {
    const male = p.figure === 'male';
    const b = { male, p };
    b.sh = (male ? 70 : 60) + (p.shoulder - 0.5) * 20;
    b.ch = (male ? 57 : 49) + (p.bust - 0.5) * 16;
    b.wa = (male ? 49 : 36) + (p.waist - 0.5) * 22;
    b.hi = (male ? 52 : 56) + (p.hip - 0.5) * 20;
    b.nk = male ? 17 : 14;
    b.torsoRows = [
      [232, b.ch + 3], [255, b.ch], [285, b.ch - (male ? 2 : 5)], [330, b.wa],
      [372, (b.wa + b.hi) / 2 + (male ? 0 : 3)], [410, b.hi], [445, b.hi - 1]
    ];
    b.torsoHalf = y => interp(b.torsoRows, y);
    const hi = b.hi;
    b.legCxRows = [[405, hi * 0.47], [445, hi * 0.49], [520, hi * 0.46], [592, hi * 0.42], [650, hi * 0.41], [720, hi * 0.40], [778, hi * 0.40]];
    b.legHalfRows = [[405, hi * 0.53], [445, hi * 0.5], [520, hi * 0.43 + (male ? 2 : 0)], [592, 16 + (hi - 56) * 0.12], [650, (male ? 20.5 : 19) + (hi - 56) * 0.1], [720, 13], [778, 9.5]];
    b.legCx = y => interp(b.legCxRows, y);
    b.legHalf = y => interp(b.legHalfRows, y);
    // 手臂（A 字站姿）
    b.arm = s => {
      const S = [CX + s * (b.sh - 9), 188], E = [CX + s * (b.sh + 9), 333], W = [CX + s * (b.sh + 19), 452];
      const w = male ? [[0, 19], [0.12, 16], [0.5, 11.5], [0.66, 12], [1, 8]] : [[0, 16], [0.12, 13.5], [0.5, 9.5], [0.66, 10], [1, 6.8]];
      return { S, E, W, w };
    };
    return b;
  }
  function armPoint(A, t) {
    const { S, E, W } = A;
    if (t <= 0.5) { const k = t / 0.5; return [lerp(S[0], E[0], k), lerp(S[1], E[1], k)]; }
    const k = (t - 0.5) / 0.5; return [lerp(E[0], W[0], k), lerp(E[1], W[1], k)];
  }
  function armDir(A, t) {
    const a = armPoint(A, Math.max(0, t - 0.05)), b = armPoint(A, Math.min(1, t + 0.05));
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
    return [dx / L, dy / L];
  }
  /** 手臂形狀的外輪廓（sleeve 也用這個，只是加寬、截斷） */
  function armOutline(A, s, t0, t1, extra, capLift) {
    const outer = [], inner = [], N = 12;
    for (let i = 0; i <= N; i++) {
      const t = lerp(t0, t1, i / N);
      const p = armPoint(A, t), d = armDir(A, t);
      const n = [d[1] * s, -d[0] * s];               // 朝外的法向量
      const w = interp(A.w, t) + (typeof extra === 'function' ? extra(t) : extra);
      outer.push([p[0] + n[0] * w, p[1] + n[1] * w]);
      inner.push([p[0] - n[0] * w, p[1] - n[1] * w]);
    }
    outer[N][2] = true; inner[N][2] = true;
    const pts = [];
    if (capLift) pts.push([A.S[0] + s * 3, A.S[1] - capLift]);
    pts.push(...outer, ...inner.reverse());
    return pts;
  }

  // ───────────────────────── 色彩與材質定義 ─────────────────────────
  function shadeDefs(P) {
    return `
      <linearGradient id="${P}sh" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stop-color="#000" stop-opacity=".26"/><stop offset=".2" stop-color="#000" stop-opacity=".04"/>
        <stop offset=".45" stop-color="#fff" stop-opacity=".10"/><stop offset=".62" stop-color="#fff" stop-opacity=".03"/>
        <stop offset=".85" stop-color="#000" stop-opacity=".08"/><stop offset="1" stop-color="#000" stop-opacity=".30"/>
      </linearGradient>
      <linearGradient id="${P}vsh" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stop-color="#fff" stop-opacity=".06"/><stop offset=".7" stop-color="#000" stop-opacity="0"/>
        <stop offset="1" stop-color="#000" stop-opacity=".14"/>
      </linearGradient>
      <radialGradient id="${P}face" cx=".5" cy=".42" r=".62">
        <stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/>
        <stop offset="1" stop-color="#000" stop-opacity=".22"/>
      </radialGradient>
      <linearGradient id="${P}hairg" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset=".25" stop-color="#fff" stop-opacity=".02"/>
        <stop offset="1" stop-color="#000" stop-opacity=".25"/>
      </linearGradient>
      <radialGradient id="${P}floor" cx=".5" cy=".5" r=".5">
        <stop offset="0" stop-color="#000" stop-opacity=".28"/><stop offset="1" stop-color="#000" stop-opacity="0"/>
      </radialGradient>
      <filter id="${P}drop" x="-10%" y="-10%" width="120%" height="120%">
        <feDropShadow dx="0" dy="1.4" stdDeviation="1.6" flood-color="#000" flood-opacity=".22"/>
      </filter>`;
  }

  /** 依衣物花紋產生 <pattern>，回傳 { def, fill } */
  function fabric(P, item, tpl, key) {
    const id = `${P}fab_${key}`;
    const col = item.color || '#888';
    const pc = item.patternColor || (C.hexToHsl(col).l > 0.6 ? C.shade(col, -0.45) : '#f2efe8');
    let pat = item.pattern && item.pattern !== 'solid' ? item.pattern : (tpl && tpl.texture) || 'solid';
    if (item.image && item.fitMode === 'fit') pat = 'photo';
    let def = '';
    switch (pat) {
      case 'stripe':
        def = `<pattern id="${id}" width="12" height="12" patternUnits="userSpaceOnUse"><rect width="12" height="12" fill="${col}"/><rect y="0" width="12" height="4" fill="${pc}"/></pattern>`; break;
      case 'check':
        def = `<pattern id="${id}" width="18" height="18" patternUnits="userSpaceOnUse"><rect width="18" height="18" fill="${C.mix(col, '#ffffff', .55)}"/><rect width="9" height="18" fill="${col}" opacity=".55"/><rect width="18" height="9" fill="${col}" opacity=".55"/></pattern>`; break;
      case 'dots':
        def = `<pattern id="${id}" width="14" height="14" patternUnits="userSpaceOnUse"><rect width="14" height="14" fill="${col}"/><circle cx="3.5" cy="3.5" r="1.8" fill="${pc}"/><circle cx="10.5" cy="10.5" r="1.8" fill="${pc}"/></pattern>`; break;
      case 'floral':
        def = `<pattern id="${id}" width="22" height="22" patternUnits="userSpaceOnUse"><rect width="22" height="22" fill="${col}"/>` +
          [[6, 6], [17, 15]].map(([x, y]) => [0, 72, 144, 216, 288].map(a => `<circle cx="${f(x + Math.cos(a * Math.PI / 180) * 2.4)}" cy="${f(y + Math.sin(a * Math.PI / 180) * 2.4)}" r="1.6" fill="${pc}"/>`).join('') + `<circle cx="${x}" cy="${y}" r="1" fill="#e8c55a"/>`).join('') + `</pattern>`; break;
      case 'denim':
        def = `<pattern id="${id}" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="5" height="5" fill="${col}"/><line x1="0" y1="0" x2="0" y2="5" stroke="${C.shade(col, 0.22)}" stroke-width="1.1" opacity=".55"/><line x1="2.5" y1="0" x2="2.5" y2="5" stroke="${C.shade(col, -0.2)}" stroke-width=".7" opacity=".4"/></pattern>`; break;
      case 'knit':
        def = `<pattern id="${id}" width="6" height="7" patternUnits="userSpaceOnUse"><rect width="6" height="7" fill="${col}"/><path d="M0 0 L3 3.5 L6 0 M0 3.5 L3 7 L6 3.5" stroke="${C.shade(col, -0.18)}" stroke-width=".8" fill="none" opacity=".7"/></pattern>`; break;
      case 'photo':
        def = `<pattern id="${id}" width="1" height="1" patternContentUnits="objectBoundingBox"><rect width="1" height="1" fill="${col}"/><image href="${item.image}" x="-0.3" y="-0.08" width="1.6" height="1.25" preserveAspectRatio="xMidYMid slice"/></pattern>`; break;
      default: return { def: '', fill: col, line: C.shade(col, -0.3) };
    }
    return { def, fill: `url(#${id})`, line: C.shade(col, -0.3) };
  }

  /** 一個布料（或皮膚）區塊：底色 + 材質 + 立體明暗 */
  function part(d, fill, P, opt = {}) {
    let s = `<path d="${d}" fill="${fill}"${opt.stroke ? ` stroke="${opt.stroke}" stroke-width="${opt.sw || 0.8}" stroke-opacity=".55"` : ''}/>`;
    if (opt.shade !== false) s += `<path d="${d}" fill="url(#${P}sh)"/>`;
    if (opt.vshade) s += `<path d="${d}" fill="url(#${P}vsh)"/>`;
    return s;
  }
  const line = (d, color, w = 1, op = 0.5) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-opacity="${op}" stroke-linecap="round"/>`;

  // ───────────────────────── 身體繪製 ─────────────────────────
  function drawBody(b, P) {
    const p = b.p, skin = p.skin, dark = C.shade(skin, -0.22);
    let s = '';
    // 下半身（髖部＋雙腿＋腳）一體成形
    const lower = [[CX + b.wa, 328], [CX + (b.wa + b.hi) / 2 + 3, 372], [CX + b.hi, 410]];
    const ys = [445, 485, 520, 556, 592, 620, 650, 690, 720, 750, 778];
    const foot = (sd) => {
      const cx = CX + sd * b.legCx(778);
      return [[cx + sd * 10, 786], [cx + sd * 13, 800], [cx + sd * 14, 810, true], [cx + sd * 9, 818], [cx - sd * 5, 818], [cx - sd * 10.5, 811, true], [cx - sd * 9.5, 796], [cx - sd * 9, 786]];
    };
    for (const y of ys) lower.push([CX + b.legCx(y) + b.legHalf(y), y]);
    lower.push(...foot(1));
    for (let i = ys.length - 1; i >= 0; i--) { const y = ys[i]; lower.push([CX + Math.max(1.5, b.legCx(y) - b.legHalf(y)), y]); }
    lower.push([CX, 452]);
    for (const y of ys) lower.push([CX - Math.max(1.5, b.legCx(y) - b.legHalf(y)), y]);
    lower.push(...foot(-1));
    for (let i = ys.length - 1; i >= 0; i--) { const y = ys[i]; lower.push([CX - b.legCx(y) - b.legHalf(y), y]); }
    lower.push([CX - b.hi, 410], [CX - (b.wa + b.hi) / 2 - 3, 372], [CX - b.wa, 328]);
    s += part(smooth(lower), skin, P);
    // 每條腿各自的圓柱明暗
    for (const sd of [1, -1]) {
      const leg = [];
      for (const y of [405, ...ys]) leg.push([CX + sd * (b.legCx(y) + b.legHalf(y)), y]);
      for (let i = ys.length - 1; i >= 0; i--) { const y = ys[i]; leg.push([CX + sd * Math.max(1.5, b.legCx(y) - b.legHalf(y)), y]); }
      leg.push([CX + sd * 1.5, 405]);
      s += `<path d="${smooth(leg)}" fill="url(#${P}sh)"/>`;
      const kx = CX + sd * b.legCx(592);
      s += line(`M${f(kx - 7)} ${598} Q${f(kx)} ${604} ${f(kx + 7)} 598`, dark, 1.1, 0.35);
      s += `<ellipse cx="${f(kx)}" cy="590" rx="7" ry="9" fill="#fff" opacity=".08"/>`;
      const fx = CX + sd * b.legCx(778);
      s += line(`M${f(fx - sd * 6)} 812 L${f(fx + sd * 8)} 812`, dark, 0.8, 0.3);
    }
    // 脖子
    const nk = b.nk;
    const neck = [[CX + nk - 1, 112], [CX + nk, 150], [CX + nk + 3, 160], [CX - nk - 3, 160], [CX - nk, 150], [CX - nk + 1, 112]];
    s += part(smooth(neck), skin, P);
    s += `<path d="M${CX - nk} 132 Q${CX} 146 ${CX + nk} 132 L${CX + nk} 120 L${CX - nk} 120Z" fill="#000" opacity=".12"/>`;
    if (b.male) s += line(`M${CX - 3} 141 Q${CX} 145 ${CX + 3} 141`, dark, 1.1, 0.3) + line(`M${CX - nk + 4} 150 L${CX - 6} 156 M${CX + nk - 4} 150 L${CX + 6} 156`, dark, 1, 0.18);
    // 上半身
    const torso = [[nk + 1, 150], [nk + 17, 164], [b.sh - 10, 174], [b.sh, 186], [b.sh + 1, 202], [b.ch + 3, 232], [b.ch, 255], [b.ch - (b.male ? 2 : 5), 285], [b.wa, 330], [(b.wa + b.hi) / 2 + (b.male ? 0 : 3), 372], [b.hi, 410], [b.hi - 2, 420, true]];
    const td = smooth(mirrored(torso));
    s += part(td, skin, P);
    // 鎖骨、胸線、肚臍等細節
    s += line(`M${CX - 6} 172 Q${CX - 22} 166 ${CX - b.sh + 18} 175`, dark, 1.2, 0.28) + line(`M${CX + 6} 172 Q${CX + 22} 166 ${CX + b.sh - 18} 175`, dark, 1.2, 0.28);
    if (!b.male) {
      s += line(`M${CX - b.ch + 10} 262 Q${CX - b.ch / 2 + 2} 284 ${CX - 6} 266`, dark, 1.2, 0.25) + line(`M${CX + b.ch - 10} 262 Q${CX + b.ch / 2 - 2} 284 ${CX + 6} 266`, dark, 1.2, 0.25);
    } else {
      s += line(`M${CX - b.ch + 12} 262 Q${CX - 20} 272 ${CX - 4} 262`, dark, 1.1, 0.22) + line(`M${CX + b.ch - 12} 262 Q${CX + 20} 272 ${CX + 4} 262`, dark, 1.1, 0.22);
    }
    s += `<ellipse cx="${CX}" cy="352" rx="2" ry="3" fill="${dark}" opacity=".45"/>`;
    s += line(`M${CX} 200 L${CX} 330`, dark, 1, 0.08);
    return s;
  }
  function drawUnderwear(b, P, needTop, needBottom) {
    const col = '#d9cfc4', line2 = C.shade(col, -0.3);
    let s = '';
    if (needTop && !b.male) {
      const bra = [[CX + b.ch + 2, 238], [CX + b.ch, 262], [CX + b.ch - 4, 282, true], [CX - b.ch + 4, 282, true], [CX - b.ch, 262], [CX - b.ch - 2, 238], [CX - 18, 240], [CX, 258, true], [CX + 18, 240]];
      s += part(smooth(bra), col, P, { stroke: line2 });
      s += line(`M${CX - b.ch + 6} 238 L${CX - 24} 186`, col, 2.2, 1) + line(`M${CX + b.ch - 6} 238 L${CX + 24} 186`, col, 2.2, 1);
    }
    if (needBottom) {
      const hw = b.torsoHalf(398);
      const br = [[CX + hw, 396, true], [CX + b.hi - 1, 418], [CX + b.legCx(452) + 6, 440], [CX + 8, 458, true], [CX - 8, 458, true], [CX - b.legCx(452) - 6, 440], [CX - b.hi + 1, 418], [CX - hw, 396, true]];
      s += part(smooth(br), col, P, { stroke: line2 });
    }
    return s;
  }
  function drawArm(b, s, P) {
    const A = b.arm(s), skin = b.p.skin, dark = C.shade(skin, -0.22);
    let o = part(smooth(armOutline(A, s, 0, 1, 0, 14)), skin, P);
    // 手掌：側面朝向身體的自然垂放
    const d = armDir(A, 1), n = [d[1] * s, -d[0] * s];
    const L = b.male ? 64 : 57, rows = [[0, b.male ? 8 : 6.8], [0.3, b.male ? 10.5 : 9], [0.65, b.male ? 9 : 7.8], [0.9, 5.5], [1, 1.5]];
    const out = [], inn = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8, c = [A.W[0] + d[0] * L * t, A.W[1] + d[1] * L * t], w = interp(rows, t);
      out.push([c[0] + n[0] * w, c[1] + n[1] * w]); inn.push([c[0] - n[0] * w, c[1] - n[1] * w]);
    }
    o += part(smooth([...out, ...inn.reverse()]), skin, P);
    // 拇指
    const tc = [A.W[0] + d[0] * L * 0.33 - n[0] * 6.5, A.W[1] + d[1] * L * 0.33 - n[1] * 6.5];
    const ang = Math.atan2(d[1], d[0]) * 180 / Math.PI - 90;
    o += `<ellipse cx="${f(tc[0])}" cy="${f(tc[1])}" rx="3.8" ry="11" transform="rotate(${f(ang + s * 8)} ${f(tc[0])} ${f(tc[1])})" fill="${skin}" stroke="${dark}" stroke-opacity=".3" stroke-width=".8"/>`;
    for (const k of [-0.35, 0.05, 0.45]) {
      const a = [A.W[0] + d[0] * L * 0.62 + n[0] * k * 9, A.W[1] + d[1] * L * 0.62 + n[1] * k * 9];
      o += line(`M${f(a[0])} ${f(a[1])} l${f(d[0] * 18)} ${f(d[1] * 18)}`, dark, 0.7, 0.3);
    }
    o += line(`M${f(A.E[0] - 5)} ${f(A.E[1] + 4)} q5 3 9 0`, dark, 0.9, 0.25);
    return o;
  }

  // ───────────────────────── 頭部與頭髮 ─────────────────────────
  const FACE_SHAPES = { oval: '鵝蛋臉', round: '圓臉', square: '方臉', long: '長臉', heart: '瓜子臉' };
  const EYE_SHAPES = { almond: '杏眼雙眼皮', round: '大圓眼', mono: '單眼皮', droopy: '下垂眼' };
  const GLASSES = { none: '不戴', round: '圓框', square: '方框', thin: '細金屬框' };
  const BEARDS = { none: '無', stubble: '鬍渣', mustache: '八字鬍', goatee: '山羊鬍', full: '落腮鬍' };
  const LIPS = { natural: '自然', rose: '玫瑰', red: '正紅', nude: '裸色' };
  const HAIR_GROUPS = { '長髮': ['long', 'bangs', 'wavy', 'medium'], '短髮': ['bob', 'pixie', 'short', 'sidepart', 'buzz', 'curly'], '綁髮': ['ponytail', 'bun'] };

  function faceDims(b) {
    const shape = b.p.faceShape || (b.male ? 'square' : 'oval');
    const S = { oval: [37.5, 31, 16, 141], round: [39.5, 35.5, 20, 139], square: [38.5, 37, 25, 142], long: [35.5, 31, 17, 148], heart: [38.5, 28, 10, 142] }[shape] || [37.5, 31, 16, 141];
    const m = b.male ? 1 : 0;
    return { cheek: S[0] + m, jaw: S[1] + m * 1.5, chin: S[2] + m * 2, chinY: S[3] + m * 1.5 };
  }
  function headPath(b) {
    const d = faceDims(b);
    const r = [[0, 28], [28.5, 35], [36.5, 60], [d.cheek, 90], [d.jaw, 117], [d.chin, d.chinY - 6], [0, d.chinY]];
    const pts = r.map(([x, y]) => [CX + x, y]);
    for (let i = r.length - 2; i > 0; i--) pts.push([CX - r[i][0], r[i][1]]);
    return smooth(pts);
  }
  function drawHead(b, P) {
    const p = b.p, skin = p.skin, dark = C.shade(skin, -0.25), d = faceDims(b), male = b.male;
    let s = '';
    for (const sd of [1, -1]) {
      s += `<ellipse cx="${f(CX + sd * (d.cheek - 0.5))}" cy="93" rx="${male ? 7 : 6}" ry="${male ? 13 : 11.5}" fill="${C.shade(skin, -0.06)}"/>`;
      s += line(`M${f(CX + sd * (d.cheek + 1))} 88 q${sd * 3} 5 0 11`, dark, 1, 0.35);
    }
    const hd = headPath(b);
    s += `<path d="${hd}" fill="${skin}"/><path d="${hd}" fill="url(#${P}face)"/>`;
    if (male) s += `<path d="M${f(CX - d.jaw + 2)} 118 Q${CX} ${d.chinY + 6} ${f(CX + d.jaw - 2)} 118 Q${CX} ${d.chinY - 2} ${f(CX - d.jaw + 2)} 118Z" fill="#000" opacity=".05"/>`;
    if (p.face !== 'real') {
      s += line(`M${CX - 3} 86 Q${CX - 4} 100 ${CX - 4} 106`, dark, 1.4, 0.18);
      return s + `<ellipse cx="${CX}" cy="104" rx="5" ry="3" fill="#fff" opacity=".18"/>`;
    }
    const hc = C.shade(p.hairColor, -0.1);
    const es = p.eyeShape || (male ? 'mono' : 'almond');
    const E = { almond: [8.5, 6, 4.2, 3.9, true], round: [8.6, 7.2, 5.4, 4.4, true], mono: [8.8, 4.4, 3.4, 3.4, false], droopy: [8.6, 6, 4.4, 4, true] }[es];
    let [ew, up, dn, ir, crease] = E;
    if (male) { up *= 0.86; dn *= 0.9; ir *= 0.94; }
    for (const sd of [1, -1]) {
      const ex = CX + sd * 16, ey = 85;
      const tilt = es === 'droopy' ? 1.8 : male ? 0 : -0.8;       // 外眼角高低
      const ox = ex + sd * ew, ix = ex - sd * ew;                 // 外、內眼角
      // 眉毛
      if (male) {
        s += `<path d="M${CX + sd * 6} 72.5 L${CX + sd * 16} 70.5 L${CX + sd * 28} 71.5 L${CX + sd * 28} 74.2 L${CX + sd * 16} 74.5 L${CX + sd * 6} 76.5Z" fill="${hc}" opacity=".88"/>`;
      } else {
        s += `<path d="M${CX + sd * 7} 74 Q${CX + sd * 17} 65.5 ${CX + sd * 28} 71.5" fill="none" stroke="${hc}" stroke-width="2.4" stroke-linecap="round" opacity=".85"/>`;
      }
      const eye = `M${f(ix)} ${ey} Q${f(ex)} ${f(ey - 2 * up)} ${f(ox)} ${f(ey + tilt)} Q${f(ex)} ${f(ey + 2 * dn)} ${f(ix)} ${ey}Z`;
      const cid = `${P}eye${sd > 0 ? 'r' : 'l'}`;
      s += `<clipPath id="${cid}"><path d="${eye}"/></clipPath>`;
      s += `<path d="${eye}" fill="#fbf8f4"/>`;
      s += `<g clip-path="url(#${cid})"><circle cx="${ex}" cy="${f(ey - up * 0.15)}" r="${f(ir)}" fill="${p.eyeColor || '#4a3426'}"/><circle cx="${ex}" cy="${f(ey - up * 0.15)}" r="${f(ir * 0.48)}" fill="#140c08"/><circle cx="${f(ex + 1.3)}" cy="${f(ey - up * 0.15 - 1.3)}" r="1" fill="#fff"/><path d="M${f(ix)} ${f(ey - up)} L${f(ox)} ${f(ey - up)} L${f(ox)} ${f(ey - up * 0.45)} L${f(ix)} ${f(ey - up * 0.45)}Z" fill="#000" opacity=".12"/></g>`;
      // 上眼線（單眼皮較粗）
      s += `<path d="M${f(ix - sd * 0.5)} ${ey} Q${f(ex)} ${f(ey - 2 * up - 0.6)} ${f(ox + sd * 0.8)} ${f(ey + tilt - 0.4)}" fill="none" stroke="#2a1d17" stroke-width="${es === 'mono' ? 2.2 : male ? 1.5 : 1.8}" stroke-linecap="round"/>`;
      if (crease) s += line(`M${f(ix + sd * 1.5)} ${f(ey - up - 1.2)} Q${f(ex)} ${f(ey - 2 * up - 3.2)} ${f(ox - sd * 0.5)} ${f(ey + tilt - 3.2)}`, dark, 0.9, 0.55);
      s += line(`M${f(ix + sd * 2)} ${f(ey + dn + 1.5)} Q${f(ex)} ${f(ey + dn + 3)} ${f(ox - sd * 2)} ${f(ey + dn + 1)}`, dark, 0.7, 0.28);
      if (!male) {
        // 睫毛與眼尾
        for (const k of [0.35, 0.65, 0.92]) {
          const lx = lerp(ex, ox, k), ly = ey - up * (1.05 - k * 0.6) + tilt * k;
          s += line(`M${f(lx)} ${f(ly)} l${f(sd * 1.6)} -2.4`, '#2a1d17', 0.9, 0.85);
        }
        s += line(`M${f(ox)} ${f(ey + tilt - 0.4)} l${f(sd * 2.6)} -2`, '#2a1d17', 1.2, 0.85);
        s += `<ellipse cx="${CX + sd * 22}" cy="105" rx="8.5" ry="5" fill="#e0707a" opacity=".13"/>`;
      }
    }
    // 鼻子
    if (male) {
      s += line(`M${CX - 4} 80 Q${CX - 6} 96 ${CX - 7} 106`, dark, 1.4, 0.28) + line(`M${CX + 4} 84 Q${CX + 5} 96 ${CX + 6} 104`, dark, 1, 0.14);
      s += `<path d="M${CX - 10} 108 Q${CX - 7} 113 ${CX - 3} 110 M${CX + 3} 110 Q${CX + 7} 113 ${CX + 10} 108" fill="none" stroke="${dark}" stroke-width="1.5" opacity=".5" stroke-linecap="round"/>`;
      s += `<ellipse cx="${CX}" cy="105" rx="4.5" ry="3" fill="#fff" opacity=".16"/>`;
    } else {
      s += line(`M${CX - 3} 85 Q${CX - 5} 98 ${CX - 5.5} 105`, dark, 1.1, 0.2);
      s += `<path d="M${CX - 7} 108 Q${CX - 4.5} 110.5 ${CX - 2} 109 M${CX + 2} 109 Q${CX + 4.5} 110.5 ${CX + 7} 108" fill="none" stroke="${dark}" stroke-width="1.1" opacity=".42" stroke-linecap="round"/>`;
      s += `<ellipse cx="${CX}" cy="104" rx="3.2" ry="2.3" fill="#fff" opacity=".2"/>`;
    }
    // 嘴唇
    const lipTone = { natural: male ? '#a15a55' : '#c2606a', rose: '#c24d6a', red: '#b3202e', nude: '#b97c6c' }[p.lips || 'natural'];
    const lip = C.mix(skin, lipTone, male && (!p.lips || p.lips === 'natural') ? 0.28 : 0.55);
    const lw = male ? 12 : 11, uh = male ? 2.6 : 3.6, lh = male ? 4.5 : 6.5;
    s += `<path d="M${CX - lw} 122 Q${CX - 5} ${122 - uh} ${CX} ${122 - uh * 0.55} Q${CX + 5} ${122 - uh} ${CX + lw} 122 Q${CX} 123.4 ${CX - lw} 122Z" fill="${C.shade(lip, -0.1)}"/>`;
    s += `<path d="M${CX - lw} 122 Q${CX} ${122 + lh * 1.5} ${CX + lw} 122 Q${CX} 124 ${CX - lw} 122Z" fill="${lip}"/>`;
    s += line(`M${CX - lw} 122 Q${CX} 123.6 ${CX + lw} 122`, C.shade(lip, -0.4), 0.8, 0.6);
    if (!male) s += `<ellipse cx="${CX}" cy="126" rx="4" ry="1.3" fill="#fff" opacity=".28"/>`;
    s += drawBeard(b, d);
    s += drawGlasses(b, d);
    return s;
  }
  function drawBeard(b, d) {
    const kind = b.p.beard || 'none'; if (kind === 'none') return '';
    const col = b.p.hairColor;
    let s = '';
    if (kind === 'stubble' || kind === 'full') {
      const op = kind === 'stubble' ? 0.2 : 0.92;
      s += `<path d="M${f(CX - d.cheek + 1)} 96 Q${f(CX - d.jaw)} 122 ${f(CX - d.chin)} ${f(d.chinY - 6)} Q${CX} ${d.chinY + (kind === 'full' ? 6 : 0)} ${f(CX + d.chin)} ${f(d.chinY - 6)} Q${f(CX + d.jaw)} 122 ${f(CX + d.cheek - 1)} 96 L${f(CX + d.cheek - 6)} 100 Q${CX + 18} 112 ${CX + 14} 128 Q${CX} 136 ${CX - 14} 128 Q${CX - 18} 112 ${f(CX - d.cheek + 6)} 100Z" fill="${col}" opacity="${op}"/>`;
      s += `<path d="M${CX - 13} 117 Q${CX} 111 ${CX + 13} 117 L${CX + 12} 119.5 Q${CX} 115 ${CX - 12} 119.5Z" fill="${col}" opacity="${op}"/>`;
    }
    if (kind === 'mustache' || kind === 'goatee') s += `<path d="M${CX - 15} 120 Q${CX - 8} 112 ${CX} 115 Q${CX + 8} 112 ${CX + 15} 120 Q${CX + 8} 117 ${CX} 118.5 Q${CX - 8} 117 ${CX - 15} 120Z" fill="${col}"/>`;
    if (kind === 'goatee') s += `<path d="M${CX - 9} 131 Q${CX} 127 ${CX + 9} 131 Q${CX + 8} ${d.chinY + 2} ${CX} ${d.chinY + 4} Q${CX - 8} ${d.chinY + 2} ${CX - 9} 131Z" fill="${col}"/>`;
    return s;
  }
  function drawGlasses(b, d) {
    const kind = b.p.glasses || 'none'; if (kind === 'none') return '';
    const col = kind === 'thin' ? '#b89a5e' : '#211b17', w = kind === 'thin' ? 1.2 : 2.4;
    let s = '';
    for (const sd of [1, -1]) {
      const ex = CX + sd * 16.5;
      if (kind === 'square') s += `<rect x="${f(ex - 12)}" y="76" width="24" height="17" rx="4" fill="#fff" fill-opacity=".08" stroke="${col}" stroke-width="${w}"/>`;
      else s += `<ellipse cx="${f(ex)}" cy="85" rx="11.5" ry="${kind === 'thin' ? 9 : 10}" fill="#fff" fill-opacity=".08" stroke="${col}" stroke-width="${w}"/>`;
      s += line(`M${f(ex + sd * 12)} 82 L${f(CX + sd * (d.cheek - 1))} 84`, col, w * 0.8, 1);
    }
    s += line(`M${CX - 5} 83 Q${CX} 79.5 ${CX + 5} 83`, col, w * 0.8, 1);
    return s;
  }

  /** 各髮型的形狀（x 相對臉中心） */
  function hairDef(style) {
    const L = {
      long: {
        back: [[0, 18], [40, 32], [48, 90], [50, 160], [54, 230], [46, 262, 1], [-46, 262, 1], [-54, 230], [-50, 160], [-48, 90], [-40, 32]],
        front: [[-46, 250, 1], [-48, 190], [-46, 90], [-43, 50], [-26, 25], [0, 19], [26, 25], [43, 50], [46, 90], [48, 190], [46, 250, 1], [36, 180], [35, 110], [33, 66], [18, 44], [2, 36, 1], [-16, 44], [-33, 66], [-35, 110], [-36, 180]],
        strands: ['M6 28 Q34 34 43 80', 'M-6 28 Q-34 34 -43 80', 'M40 110 Q44 160 42 230', 'M-40 110 Q-44 160 -42 230']
      },
      bangs: {
        back: [[0, 18], [40, 32], [48, 90], [50, 160], [54, 230], [46, 262, 1], [-46, 262, 1], [-54, 230], [-50, 160], [-48, 90], [-40, 32]],
        front: [[-46, 250, 1], [-48, 190], [-46, 90], [-43, 48], [-26, 24], [0, 18], [26, 24], [43, 48], [46, 90], [48, 190], [46, 250, 1], [36, 180], [35, 110], [35, 74, 1], [18, 69], [0, 70], [-18, 69], [-35, 74, 1], [-35, 110], [-36, 180]],
        strands: ['M-26 40 L-24 68', 'M-12 34 L-11 68', 'M2 33 L2 68', 'M15 34 L15 67', 'M28 40 L27 68', 'M40 110 Q44 160 42 230', 'M-40 110 Q-44 160 -42 230']
      },
      wavy: {
        back: [[0, 16], [42, 30], [52, 80], [58, 120], [52, 150], [62, 185], [56, 215], [64, 245], [50, 272, 1], [-50, 272, 1], [-64, 245], [-56, 215], [-62, 185], [-52, 150], [-58, 120], [-52, 80], [-42, 30]],
        front: [[-50, 245, 1], [-58, 205], [-48, 165], [-56, 125], [-47, 85], [-43, 44], [-20, 21], [14, 19], [34, 25], [45, 50], [48, 92], [55, 130], [47, 168], [54, 208], [46, 245, 1], [38, 192], [38, 132], [35, 80], [26, 50], [14, 36, 1], [-6, 48], [-25, 64], [-33, 84], [-35, 124], [-38, 182]],
        strands: ['M14 24 Q-10 34 -30 62', 'M-46 140 q10 22 -2 44 q-10 22 4 44', 'M46 140 q-10 22 2 44 q10 22 -4 44', 'M20 30 Q36 40 42 80']
      },
      medium: {
        back: [[0, 20], [44, 36], [50, 100], [52, 160], [46, 182, 1], [-46, 182, 1], [-52, 160], [-50, 100], [-44, 36]],
        front: [[-50, 176, 1], [-52, 130], [-48, 70], [-30, 26], [10, 18], [34, 26], [46, 56], [50, 110], [50, 176, 1], [40, 140], [37, 100], [34, 64], [20, 46], [10, 38, 1], [-8, 52], [-26, 72], [-36, 98], [-40, 140]],
        strands: ['M10 24 Q-12 40 -30 70', 'M44 120 Q48 150 44 172', 'M-44 120 Q-48 150 -44 172']
      },
      bob: {
        back: [[0, 20], [44, 36], [52, 90], [54, 128], [50, 146, 1], [-50, 146, 1], [-54, 128], [-52, 90], [-44, 36]],
        front: [[-52, 144, 1], [-54, 110], [-48, 60], [-30, 28], [-10, 20], [20, 22], [42, 36], [50, 70], [53, 110], [51, 144, 1], [42, 132], [37, 100], [34, 62], [20, 44], [-10, 34, 1], [-24, 50], [-34, 72], [-37, 104], [-42, 134]],
        strands: ['M-10 24 Q16 30 36 56', 'M-10 24 Q-30 34 -40 80', 'M46 90 Q50 120 46 140']
      },
      pixie: {
        back: [[0, 20], [40, 34], [44, 84], [38, 110, 1], [-38, 110, 1], [-44, 84], [-40, 34]],
        front: [[-40, 98, 1], [-43, 62], [-35, 32], [-12, 19], [14, 19], [34, 29], [42, 54], [41, 88, 1], [36, 66], [26, 56], [10, 60], [-6, 66], [-22, 64], [-34, 70]],
        strands: ['M24 26 Q0 34 -20 58', 'M30 34 Q10 44 -6 62']
      },
      short: {
        back: [[0, 18], [40, 30], [44, 70], [40, 98, 1], [-40, 98, 1], [-44, 70], [-40, 30]],
        front: [[-40, 90, 1], [-43, 56], [-36, 28], [-16, 14], [10, 13], [32, 22], [43, 46], [40, 90, 1], [37, 70], [30, 62], [22, 67], [14, 60], [4, 67], [-6, 61], [-16, 67], [-26, 60], [-34, 69]],
        strands: ['M-20 22 L-16 60', 'M-4 18 L0 60', 'M12 18 L16 58', 'M26 26 L30 58']
      },
      sidepart: {
        back: [[0, 16], [40, 28], [44, 66], [40, 94, 1], [-40, 94, 1], [-44, 66], [-40, 28]],
        front: [[-39, 84, 1], [-41, 52], [-34, 26], [-14, 9], [12, 6], [34, 16], [44, 40], [40, 84, 1], [37, 58], [30, 46], [14, 42], [-4, 44], [-14, 40, 1], [-24, 48], [-34, 60]],
        strands: ['M-14 38 Q-16 24 -12 10', 'M-8 30 Q14 12 38 26', 'M-6 38 Q18 24 40 40', 'M-20 36 Q-30 34 -36 50']
      },
      buzz: {
        back: [],
        front: [[-39.5, 82, 1], [-40.5, 52], [-30, 30], [0, 23], [30, 30], [40.5, 52], [39.5, 82, 1], [35, 60], [20, 48], [0, 46], [-20, 48], [-35, 60]],
        strands: [], opacity: 0.78
      },
      ponytail: {
        back: [[4, 14], [24, 2], [50, 12], [68, 50], [70, 100], [64, 160], [56, 204, 1], [50, 150], [52, 100], [46, 58], [30, 28]],
        front: [[-38.5, 88, 1], [-40.5, 58], [-34, 34], [-18, 23], [0, 20], [18, 23], [34, 34], [40.5, 58], [38.5, 88, 1], [35, 66], [28, 52], [14, 45], [0, 43], [-14, 45], [-28, 52], [-35, 66]],
        strands: ['M0 44 Q-6 30 2 22', 'M-20 48 Q-20 30 -4 22', 'M20 48 Q20 30 6 22', 'M58 60 Q62 110 56 180'], tie: [12, 10]
      },
      bun: {
        back: [], bun: true,
        front: [[-38.5, 88, 1], [-40.5, 58], [-34, 34], [-18, 23], [0, 20], [18, 23], [34, 34], [40.5, 58], [38.5, 88, 1], [35, 66], [28, 52], [14, 45], [0, 43], [-14, 45], [-28, 52], [-35, 66]],
        strands: ['M0 44 Q-4 30 0 22', 'M-20 48 Q-18 30 -4 22', 'M20 48 Q18 30 4 22', 'M-38 70 q-3 14 1 26', 'M38 70 q3 14 -1 26']
      },
      curly: { curly: true, back: [], front: [], strands: [] }
    };
    return L[style] || L.long;
  }
  function drawHair(b, P, layer) {
    const p = b.p, col = p.hairColor, D = hairDef(p.hair);
    const rel = pts => smooth(pts.map(([x, y, c]) => [CX + x, y, !!c]));
    const fill = (d, op) => `<g opacity="${op || 1}"><path d="${d}" fill="${col}"/><path d="${d}" fill="url(#${P}hairg)"/></g>`;
    let s = '';
    if (D.curly) {
      // 捲髮：以大量小圓組成蓬鬆輪廓
      const ring = [];
      if (layer === 'back') {
        for (let a = 150; a <= 390; a += 15) { const r = a * Math.PI / 180; ring.push([CX + Math.cos(r) * 52, 82 + Math.sin(r) * 62, 17]); }
        for (let y = 100; y <= 140; y += 16) ring.push([CX - 52, y, 15], [CX + 52, y, 15]);
        s += `<path d="${smooth([[CX - 50, 140], [CX - 56, 70], [CX - 30, 22], [CX, 14], [CX + 30, 22], [CX + 56, 70], [CX + 50, 140]])}" fill="${col}"/>`;
      } else {
        for (let k = -1; k <= 1.001; k += 0.18) ring.push([CX + k * 38, 52 - Math.cos(k * 1.3) * 16 + Math.abs(k) * 12, 9.5]);
        s += `<path d="${smooth([[CX - 44, 76, true], [CX - 44, 40], [CX - 24, 20], [CX, 16], [CX + 24, 20], [CX + 44, 40], [CX + 44, 76, true], [CX + 34, 56], [CX, 42], [CX - 34, 56]])}" fill="${col}"/>`;
      }
      for (const [x, y, r] of ring) s += `<circle cx="${f(x)}" cy="${f(y)}" r="${r}" fill="${col}"/><circle cx="${f(x - r * 0.25)}" cy="${f(y - r * 0.3)}" r="${f(r * 0.45)}" fill="#fff" opacity=".07"/><path d="M${f(x - r * 0.6)} ${f(y + r * 0.1)} q${f(r * 0.6)} ${f(-r * 0.6)} ${f(r * 1.1)} 0" fill="none" stroke="#000" stroke-opacity=".18" stroke-width="1"/>`;
      return s;
    }
    if (layer === 'back') {
      if (D.back.length) s += fill(rel(D.back));
      if (D.bun) s += `<circle cx="${CX}" cy="12" r="22" fill="${col}"/><circle cx="${CX}" cy="12" r="22" fill="url(#${P}hairg)"/>` + line(`M${CX - 14} 6 Q${CX} -4 ${CX + 15} 8 M${CX - 16} 18 Q${CX} 28 ${CX + 16} 18`, C.shade(col, 0.25), 1, 0.3);
      return s;
    }
    s += fill(rel(D.front), D.opacity);
    if (p.hair === 'buzz') for (let i = 0; i < 40; i++) { const a = (i * 137.5) % 180, r = 10 + (i * 7) % 26; s += `<circle cx="${f(CX + Math.cos(a * Math.PI / 180) * r * 1.3)}" cy="${f(56 - Math.sin(a * Math.PI / 180) * r * 0.9)}" r=".8" fill="#000" opacity=".25"/>`; }
    if (D.strands && D.strands.length) s += `<g transform="translate(${CX} 0)">${D.strands.map(d => line(d, C.shade(col, 0.28), 1, 0.3)).join('')}</g>`;
    if (D.tie) s += `<ellipse cx="${CX + D.tie[0]}" cy="${D.tie[1]}" rx="7" ry="5" fill="${C.shade(col, -0.45)}"/>`;
    return s;
  }

  // ───────────────────────── 衣物繪製 ─────────────────────────
  /** 上衣 / 洋裝的身體片：依身形 + 寬鬆度產生輪廓 */
  function bodyPanel(b, tpl, hemY, opt = {}) {
    const e = tpl.ease ?? 6, cling = tpl.cling ?? 0.4, flare = opt.flare || 0;
    const nk = b.nk, neck = tpl.neck;
    const neW = neck === 'scoop' ? nk + 13 : neck === 'v' ? nk + 7 : neck === 'turtle' ? nk + 2 : nk + 4;
    const right = [[neW, neck === 'turtle' ? 150 : 153, true], [nk + 17 + e * 0.3, 165], [b.sh - 8 + e * 0.5, 175], [b.sh + e * 0.75, 186]];
    if (tpl.strap) right.splice(0, 4, [b.ch - 14, 232, true]);
    right.push([b.ch + e, 234], [b.ch + e, 256]);
    const straight = b.ch + e;
    for (let y = 285; y < hemY - 8; y += 26) {
      let w = b.torsoHalf(Math.min(y, 445)) + e;
      if (y < 410) w = Math.max(w, lerp(straight, w, cling));
      if (opt.dressSkirt && y > 335) w = Math.max(b.torsoHalf(Math.min(y, 445)) + e, b.wa + e + (y - 335) * flare);
      else if (y > 420) w = Math.max(w, b.hi + e + (y - 420) * (flare || 0.06));
      right.push([w, y]);
    }
    let hw = b.torsoHalf(Math.min(hemY, 445)) + e;
    if (hemY < 410) hw = Math.max(hw, lerp(straight, hw, cling));
    if (opt.dressSkirt) hw = Math.max(hw, b.wa + e + (hemY - 335) * flare);
    else if (hemY > 420) hw = Math.max(hw, b.hi + e + (hemY - 420) * (flare || 0.06));
    right.push([hw, hemY, true]);
    const pts = right.map(([x, y, c]) => [CX + x, y, c]);
    pts.push([CX, hemY + (opt.dressSkirt ? 6 : 3)]);
    for (let i = right.length - 1; i >= 0; i--) pts.push([CX - right[i][0], right[i][1], right[i][2]]);
    // 領口曲線
    if (tpl.strap) { pts.push([CX - 20, 236], [CX, 262, true], [CX + 20, 236]); }
    else if (neck === 'v') pts.push([CX - neW * 0.55, 178], [CX, 214, true], [CX + neW * 0.55, 178]);
    else if (neck === 'scoop') pts.push([CX - neW * 0.75, 178], [CX, 196], [CX + neW * 0.75, 178]);
    else if (neck === 'turtle') pts.push([CX, 152]);
    else pts.push([CX - neW * 0.7, 162], [CX, 171], [CX + neW * 0.7, 162]);
    return { d: smooth(pts), hw };
  }
  function sleeves(b, tpl, fab, P, e0) {
    const len = tpl.sleeve;
    if (!len) return '';
    let s = '';
    const t1 = len >= 1 ? 0.985 : len;
    const e = e0 ?? Math.max(4, (tpl.ease || 6) * 0.55);
    for (const sd of [1, -1]) {
      const A = b.arm(sd);
      const ext = t => e + (tpl.flareSleeve ? t * 9 : 0) - (len >= 1 ? t * e * 0.35 : 0);
      s += part(smooth(armOutline(A, sd, -0.02, t1, ext, 16)), fab.fill, P, { stroke: fab.line, sw: 0.6 });
      // 皺褶與袖口
      const pe = armPoint(A, Math.min(t1, 0.5)), d = armDir(A, 0.5);
      if (t1 > 0.55) s += line(`M${f(pe[0] - d[1] * 7 * sd)} ${f(pe[1] - 3)} q${f(sd * 6)} 5 ${f(sd * 14)} 1`, fab.line, 1, 0.35);
      if (len >= 1 || tpl.rib) {
        const a = armPoint(A, t1 - 0.06), c = armPoint(A, t1), dd = armDir(A, t1), nn = [dd[1], -dd[0]], w = interp(A.w, t1) + e * 0.65;
        s += `<path d="M${f(a[0] + nn[0] * w)} ${f(a[1] + nn[1] * w)} L${f(c[0] + nn[0] * w)} ${f(c[1] + nn[1] * w)} L${f(c[0] - nn[0] * w)} ${f(c[1] - nn[1] * w)} L${f(a[0] - nn[0] * w)} ${f(a[1] - nn[1] * w)}Z" fill="#000" opacity=".1"/>`;
      }
    }
    return s;
  }
  function collarDetails(b, tpl, fab, P, hemY) {
    let s = '';
    const nk = b.nk, col = fab.fill, ln = fab.line;
    if (tpl.neck === 'collar') {
      for (const sd of [1, -1]) {
        const pts = [[CX + sd * (nk + 3), 143], [CX + sd * (nk + 16), 160], [CX + sd * 20, 188, true], [CX + sd * 1, 168], [CX + sd * (nk - 2), 152]];
        s += part(smooth(pts), col, P, { stroke: ln });
      }
    }
    if (tpl.neck === 'turtle') {
      const tp = [[CX - nk - 4, 124, true], [CX + nk + 4, 124, true], [CX + nk + 8, 164], [CX, 168], [CX - nk - 8, 164]];
      s += part(smooth(tp), col, P, { stroke: ln });
      for (let i = -2; i <= 2; i++) s += line(`M${CX + i * 6} 127 L${CX + i * 7} 163`, ln, 0.8, 0.35);
    }
    if (tpl.neck === 'crew' || tpl.neck === 'hood') s += line(`M${CX - nk - 4} 156 Q${CX} 178 ${CX + nk + 4} 156`, ln, 2.4, 0.35);
    if (tpl.placket) {
      const end = tpl.shortPlacket ? 230 : hemY - 4;
      s += line(`M${CX} 170 L${CX} ${end}`, ln, 1, 0.5);
      for (let y = 190; y < end; y += 34) s += `<circle cx="${CX + 3}" cy="${y}" r="2" fill="${C.shade(fab.line, 0.4)}" stroke="${ln}" stroke-width=".5"/>`;
    }
    if (tpl.rib) s += `<rect x="${CX - b.torsoHalf(hemY) - (tpl.ease || 6)}" y="${hemY - 14}" width="${2 * (b.torsoHalf(hemY) + (tpl.ease || 6))}" height="12" fill="#000" opacity=".08"/>`;
    if (tpl.pocket) s += `<path d="M${CX - 34} 352 L${CX + 34} 352 L${CX + 44} 404 L${CX - 44} 404Z" fill="#000" opacity=".07" stroke="${ln}" stroke-opacity=".4"/>`;
    return s;
  }
  function hood(b, fab, P) {
    const nk = b.nk;
    const pts = [[CX - nk - 26, 172], [CX - nk - 22, 140], [CX - nk - 4, 128], [CX + nk + 4, 128], [CX + nk + 22, 140], [CX + nk + 26, 172], [CX + nk + 8, 164], [CX, 170], [CX - nk - 8, 164]];
    let s = part(smooth(pts), fab.fill, P, { stroke: fab.line });
    s += line(`M${CX - 8} 168 L${CX - 10} 236`, '#eee', 1.6, 0.9) + line(`M${CX + 8} 168 L${CX + 10} 236`, '#eee', 1.6, 0.9);
    return s;
  }
  function drawTop(b, item, tpl, P, defs, tucked) {
    const fab = fabric(P, item, tpl, item.id + 't'); defs.push(fab.def);
    const hemY = tucked ? Math.min(tpl.hem, 360) : tpl.hem;
    const { d } = bodyPanel(b, tpl, hemY);
    let s = part(d, fab.fill, P, { stroke: fab.line, vshade: true });
    if (!tucked) s += line(`M${CX - b.wa - 4} 335 q8 8 16 4 M${CX + b.wa + 4} 335 q-8 8 -16 4`, fab.line, 1, 0.3);
    s += collarDetails(b, tpl, fab, P, hemY);
    if (tpl.neck === 'hood') s += hood(b, fab, P);
    return { body: s, sleeves: sleeves(b, tpl, fab, P) };
  }
  function drawDress(b, item, tpl, P, defs) {
    const fab = fabric(P, item, tpl, item.id + 'd'); defs.push(fab.def);
    const { d } = bodyPanel(b, { ...tpl, cling: 0.85 }, tpl.hemY, { dressSkirt: true, flare: tpl.flare });
    let s = part(d, fab.fill, P, { stroke: fab.line, vshade: true });
    // 裙擺垂墜皺褶
    for (const k of [-0.6, -0.25, 0.2, 0.55]) {
      const x0 = CX + k * b.wa * 1.4, x1 = CX + k * (b.wa + (tpl.hemY - 335) * tpl.flare) * 1.1;
      s += line(`M${f(x0)} 400 Q${f((x0 + x1) / 2 + 4)} ${f((400 + tpl.hemY) / 2)} ${f(x1)} ${tpl.hemY - 4}`, fab.line, 1.2, 0.28);
    }
    s += line(`M${CX - b.wa - tpl.ease} 334 Q${CX} 340 ${CX + b.wa + tpl.ease} 334`, fab.line, 1, 0.4);
    if (tpl.belt) s += `<rect x="${CX - b.wa - 7}" y="326" width="${2 * b.wa + 14}" height="11" rx="3" fill="${C.shade(item.color, -0.25)}"/>`;
    if (tpl.strap) s += line(`M${CX - 30} 236 L${CX - 24} 180`, fab.fill === item.color ? item.color : C.shade(item.color, -0.1), 2.5, 1) + line(`M${CX + 30} 236 L${CX + 24} 180`, C.shade(item.color, -0.1), 2.5, 1);
    s += collarDetails(b, tpl, fab, P, tpl.hemY > 450 ? 330 : tpl.hemY);
    return { body: s, sleeves: sleeves(b, tpl, fab, P) };
  }
  function drawBottom(b, item, tpl, P, defs) {
    const fab = fabric(P, item, tpl, item.id + 'b'); defs.push(fab.def);
    let s = '';
    if (tpl.kind === 'skirt') {
      const e = 6, hemY = tpl.hemY;
      const hw = b.hi + e + (hemY - 410) * tpl.flare;
      const right = [[b.wa + 3, 326, true], [(b.wa + b.hi) / 2 + 5, 370], [b.hi + e, 410]];
      for (let y = 450; y < hemY - 10; y += 40) right.push([b.hi + e + (y - 410) * tpl.flare, y]);
      right.push([hw, hemY, true]);
      const bottomWave = [];
      for (let k = 0.75; k > -0.8; k -= 0.25) bottomWave.push([k * hw, hemY + (Math.round(k * 4) % 2 ? 4 : 1)]);
      const d = smooth(mirrored(right, bottomWave));
      s += part(d, fab.fill, P, { stroke: fab.line, vshade: true });
      const n = tpl.pleats ? 14 : 5;
      for (let i = 0; i <= n; i++) {
        const k = -1 + (2 * i) / n;
        if (Math.abs(k) > 0.92) continue;
        const x0 = CX + k * (b.wa + 2), x1 = CX + k * hw * 0.96;
        s += line(`M${f(x0)} ${tpl.pleats ? 345 : 380} Q${f(lerp(x0, x1, 0.5))} ${f((380 + hemY) / 2)} ${f(x1)} ${hemY - 2}`, fab.line, tpl.pleats ? 1 : 1.3, tpl.pleats ? 0.45 : 0.25);
      }
      s += `<path d="M${CX - b.wa - 3} 326 L${CX + b.wa + 3} 326 L${CX + b.wa + 4} 338 L${CX - b.wa - 4} 338Z" fill="#000" opacity=".1"/>`;
      return s;
    }
    // 褲子
    const len = tpl.len ?? 1, e = tpl.fit === 'wide' ? 9 : tpl.fit === 'jogger' ? 7 : 4;
    const hemY = 445 + (788 - 445) * len;
    const half = (y) => {
      const L = b.legHalf(y) + e;
      if (tpl.fit === 'wide') return Math.max(L, lerp(b.legHalf(445) + e, 34 + (b.hi - 56) * 0.3, (y - 445) / 343));
      if (tpl.fit === 'straight') return Math.max(L, lerp(b.legHalf(520) + e, 21 + (b.hi - 56) * 0.2, Math.min(1, (y - 520) / 260)));
      if (tpl.fit === 'jogger') return y > 740 ? Math.max(12, L - 2) : Math.max(L, 22);
      return L;
    };
    const ys = []; for (let y = 452; y < hemY - 6; y += 34) ys.push(y); ys.push(hemY);
    const pts = [[CX + b.wa + 3, 326, true], [CX + (b.wa + b.hi) / 2 + 5, 370], [CX + b.hi + e * 0.6, 412]];
    for (const y of ys) pts.push([CX + b.legCx(y) + half(y), y, y === hemY]);
    for (let i = ys.length - 1; i >= 0; i--) { const y = ys[i]; pts.push([CX + Math.max(2, b.legCx(y) - half(y)), y, y === hemY]); }
    pts.push([CX, 462]);
    for (const y of ys) pts.push([CX - Math.max(2, b.legCx(y) - half(y)), y, y === hemY]);
    for (let i = ys.length - 1; i >= 0; i--) { const y = ys[i]; pts.push([CX - b.legCx(y) - half(y), y, y === hemY]); }
    pts.push([CX - b.hi - e * 0.6, 412], [CX - (b.wa + b.hi) / 2 - 5, 370], [CX - b.wa - 3, 326, true]);
    const d = smooth(pts);
    s += part(d, fab.fill, P, { stroke: fab.line, vshade: true });
    // 每條褲管各自的明暗
    for (const sd of [1, -1]) {
      const lp = [[CX + sd * (b.wa + 3), 328], [CX + sd * ((b.wa + b.hi) / 2 + 5), 370], [CX + sd * (b.hi + e * 0.6), 412]];
      for (const y of ys) lp.push([CX + sd * (b.legCx(y) + half(y)), y, y === hemY]);
      for (let i = ys.length - 1; i >= 0; i--) { const y = ys[i]; lp.push([CX + sd * Math.max(2, b.legCx(y) - half(y)), y, y === hemY]); }
      lp.push([CX, 462, true], [CX, 328, true]);
      s += `<path d="${smooth(lp)}" fill="url(#${P}sh)" opacity=".7"/>`;
      if (tpl.crease) s += line(`M${f(CX + sd * b.legCx(470))} 470 L${f(CX + sd * b.legCx(hemY))} ${hemY - 3}`, fab.line, 1, 0.45);
      if (len > 0.6) {
        const kx = CX + sd * b.legCx(600);
        s += line(`M${f(kx - 10)} 600 q10 6 20 0 M${f(kx - 8)} 612 q8 4 16 0`, fab.line, 1, 0.25);
      }
      if (tpl.fit === 'jogger') s += `<rect x="${f(CX + sd * b.legCx(hemY) - 13)}" y="${hemY - 14}" width="26" height="14" rx="3" fill="#000" opacity=".12"/>`;
      if (tpl.slant) s += line(`M${f(CX + sd * (b.wa + 1))} 342 L${f(CX + sd * (b.hi - 2))} 392`, fab.line, 1.1, 0.5);
      if (tpl.texture === 'denim') {
        const hx = CX + sd * (b.legCx(440) + 6);
        s += line(`M${f(CX + sd * (b.wa - 2))} 340 Q${f(hx)} 352 ${f(CX + sd * (b.hi - 4))} 360`, '#e0a548', 0.9, 0.7);
      }
    }
    s += `<path d="M${CX - b.wa - 3} 326 L${CX + b.wa + 3} 326 L${CX + b.wa + 4} 340 L${CX - b.wa - 4} 340Z" fill="#000" opacity=".1"/>`;
    s += line(`M${CX} 340 L${CX} 410`, fab.line, 1.1, 0.4);
    if (tpl.fit !== 'jogger') s += `<circle cx="${CX}" cy="333" r="2.2" fill="#c8b48a"/>`;
    else s += line(`M${CX - 5} 340 l-2 26 M${CX + 5} 340 l2 26`, '#eee', 1.4, 0.9);
    return s;
  }
  function drawOuter(b, item, tpl, P, defs) {
    const fab = fabric(P, item, tpl, item.id + 'o'); defs.push(fab.def);
    const e = tpl.ease, hemY = tpl.len, nk = b.nk;
    const sideW = y => {
      let w = Math.max(b.torsoHalf(Math.min(y, 445)) + e, lerp(b.ch + e, b.torsoHalf(Math.min(y, 445)) + e, 0.45));
      if (y > 420) w = Math.max(w, b.hi + e + (y - 420) * 0.12);
      return w;
    };
    const open = tpl.style === 'lapel' || tpl.style === 'open';
    const closure = tpl.closure || 300;
    let s = '';
    const panel = (sd) => {
      const pts = [[CX + sd * (nk + 3), 147], [CX + sd * (nk + 18 + e * 0.3), 163], [CX + sd * (b.sh - 6 + e * 0.5), 174], [CX + sd * (b.sh + e * 0.8), 187], [CX + sd * (b.ch + e), 236]];
      for (let y = 270; y < hemY - 10; y += 30) pts.push([CX + sd * sideW(y), y]);
      pts.push([CX + sd * sideW(hemY), hemY, true]);
      if (tpl.style === 'open') {
        pts.push([CX + sd * 9, hemY + 2, true], [CX + sd * 9, 300], [CX + sd * 12, 220], [CX + sd * (nk + 1), 160]);
      } else if (tpl.style === 'lapel') {
        const ov = tpl.double ? 16 : 4;
        pts.push([CX - sd * ov, hemY + 2, true], [CX - sd * ov, closure, true], [CX + sd * 6, 230], [CX + sd * (nk + 1), 158]);
      } else {
        pts.push([CX - sd * 1, hemY + 2, true], [CX - sd * 1, 168, true]);
      }
      return smooth(pts);
    };
    // 先畫右片再畫左片（左片疊在上面 → 女裝左壓右，男裝效果相同視覺）
    for (const sd of [1, -1]) s += part(panel(sd), fab.fill, P, { stroke: fab.line, sw: 1, vshade: true });
    if (tpl.style === 'lapel') {
      for (const sd of [1, -1]) {
        const lap = [[CX + sd * (nk + 2), 152], [CX + sd * (nk + 14), 168], [CX + sd * (nk + 24), 196, true], [CX + sd * (nk + 16), 204, true], [CX + sd * (nk + 20), 216], [CX + sd * (tpl.double ? 4 : 10), closure - 4, true], [CX + sd * 7, 226]];
        s += part(smooth(lap), C.shade(item.color, -0.08), P, { stroke: fab.line, sw: 1 });
      }
      const bx = tpl.double ? [-9, 9] : [0];
      for (let i = 0; i < (tpl.buttons || 1); i++) for (const x of bx) s += `<circle cx="${CX + x - (tpl.double ? 0 : 2)}" cy="${closure + 8 + i * 42}" r="3.2" fill="${C.shade(item.color, -0.35)}"/>`;
      // 口袋
      for (const sd of [1, -1]) s += line(`M${f(CX + sd * (b.wa - 8))} 390 l${sd * 28} 0`, fab.line, 1.6, 0.6);
    } else if (tpl.style === 'open') {
      for (const sd of [1, -1]) {
        s += line(`M${CX + sd * 11} 158 L${CX + sd * 14} 228 L${CX + sd * 11} ${hemY}`, C.shade(item.color, -0.2), 5, 0.35);
        if (sd === -1) for (let i = 0; i < (tpl.buttons || 4); i++) s += `<circle cx="${CX - 14}" cy="${236 + i * 38}" r="2.6" fill="#efe9de" stroke="${fab.line}" stroke-width=".5"/>`;
      }
      s += `<rect x="${CX - sideW(hemY)}" y="${hemY - 14}" width="${2 * sideW(hemY)}" height="13" fill="#000" opacity=".08"/>`;
    } else if (tpl.style === 'puffer') {
      for (let y = 210; y < hemY - 6; y += 32) s += line(`M${f(CX - sideW(y) + 3)} ${y} Q${CX} ${y + 8} ${f(CX + sideW(y) - 3)} ${y}`, fab.line, 1.6, 0.45);
      s += `<path d="M${CX - nk - 10} 128 L${CX + nk + 10} 128 L${CX + nk + 16} 170 Q${CX} 178 ${CX - nk - 16} 170Z" fill="${fab.fill}"/><path d="M${CX - nk - 10} 128 L${CX + nk + 10} 128 L${CX + nk + 16} 170 Q${CX} 178 ${CX - nk - 16} 170Z" fill="url(#${P}sh)"/>`;
      s += line(`M${CX} 130 L${CX} ${hemY}`, C.shade(item.color, -0.4), 1.4, 0.8);
    } else if (tpl.style === 'zip') {
      s += `<path d="M${CX - nk - 7} 136 L${CX + nk + 7} 136 L${CX + nk + 12} 168 Q${CX} 174 ${CX - nk - 12} 168Z" fill="${fab.fill}" stroke="${fab.line}" stroke-opacity=".5"/>`;
      s += line(`M${CX} 138 L${CX} ${hemY}`, '#2a2a2a', 1.6, 0.8);
      s += `<rect x="${CX - 3}" y="200" width="6" height="12" rx="1.5" fill="#bbb"/>`;
      s += line(`M${CX - b.ch - 6} 250 L${CX - b.ch + 26} 250 M${CX + b.ch + 6} 250 L${CX + b.ch - 26} 250`, C.mix(item.color, '#ffffff', .6), 3, 0.8);
    } else if (tpl.style === 'bomber') {
      const rib = C.shade(item.color, -0.18);
      s += `<path d="M${CX - nk - 8} 134 L${CX + nk + 8} 134 L${CX + nk + 14} 166 Q${CX} 174 ${CX - nk - 14} 166Z" fill="${rib}"/>`;
      for (let x = -nk - 6; x <= nk + 6; x += 4) s += line(`M${CX + x} 136 L${CX + x * 1.15} 166`, '#000', 0.7, 0.18);
      s += line(`M${CX} 136 L${CX} ${hemY - 14}`, '#2a2a2a', 1.6, 0.75);
      s += `<rect x="${CX - 3}" y="182" width="6" height="12" rx="1.5" fill="#c9c2b4"/>`;
      s += `<rect x="${f(CX - sideW(hemY) + 2)}" y="${hemY - 18}" width="${f(2 * sideW(hemY) - 4)}" height="18" rx="4" fill="${rib}"/>`;
      for (let x = -sideW(hemY) + 6; x < sideW(hemY) - 4; x += 4) s += line(`M${f(CX + x)} ${hemY - 16} l0 14`, '#000', 0.7, 0.16);
      for (const sd of [1, -1]) s += line(`M${f(CX + sd * (b.wa - 2))} 340 l${sd * 6} 32`, fab.line, 1.6, 0.55);
    } else if (tpl.style === 'jacket') {
      for (const sd of [1, -1]) {
        const col = [[CX + sd * (nk + 2), 146], [CX + sd * (nk + 22), 164], [CX + sd * 24, 194, true], [CX + sd * 4, 172]];
        s += part(smooth(col), C.shade(item.color, -0.05), P, { stroke: fab.line });
        s += `<rect x="${f(CX + sd * 18 - (sd < 0 ? 30 : 0))}" y="236" width="30" height="28" rx="3" fill="none" stroke="#e0a548" stroke-opacity=".8"/>`;
        s += line(`M${f(CX + sd * 18 - (sd < 0 ? 30 : 0))} 246 l30 0`, '#e0a548', 0.9, 0.8);
      }
      for (let y = 196; y < hemY - 10; y += 36) s += `<circle cx="${CX}" cy="${y}" r="2.6" fill="#b08a4a"/>`;
      s += `<rect x="${CX - sideW(hemY)}" y="${hemY - 18}" width="${2 * sideW(hemY)}" height="16" fill="#000" opacity=".1"/>`;
    }
    if (tpl.belt) {
      s += `<path d="M${CX - sideW(338)} 330 L${CX + sideW(338)} 330 L${CX + sideW(346)} 343 L${CX - sideW(346)} 343Z" fill="${C.shade(item.color, -0.12)}" stroke="${fab.line}" stroke-opacity=".6"/>`;
      s += `<rect x="${CX - 12}" y="328" width="24" height="17" rx="2" fill="none" stroke="${C.shade(item.color, -0.45)}" stroke-width="2"/>`;
      s += line(`M${CX + 8} 343 q6 30 -2 60 M${CX + 14} 343 q8 26 6 52`, C.shade(item.color, -0.12), 7, 0.95);
    }
    const sl = sleeves(b, { sleeve: 1, rib: tpl.style === 'puffer' || tpl.style === 'open' || tpl.style === 'bomber' }, fab, P, Math.max(7, e * 0.6));
    let sl2 = sl;
    if (tpl.style === 'puffer') {
      for (const sd of [1, -1]) {
        const A = b.arm(sd);
        for (const t of [0.22, 0.42, 0.62, 0.82]) {
          const p = armPoint(A, t), d = armDir(A, t), n = [d[1], -d[0]], w = interp(A.w, t) + e * 0.6;
          sl2 += line(`M${f(p[0] - n[0] * w)} ${f(p[1] - n[1] * w)} Q${f(p[0] + d[0] * 4)} ${f(p[1] + d[1] * 4)} ${f(p[0] + n[0] * w)} ${f(p[1] + n[1] * w)}`, fab.line, 1.4, 0.45);
        }
      }
    }
    return { body: s, sleeves: sl2 };
  }
  function drawShoes(b, item, tpl, P, defs) {
    const fab = fabric(P, item, tpl, item.id + 's'); defs.push(fab.def);
    const kind = tpl.shoe; let s = '';
    for (const sd of [1, -1]) {
      const cx = CX + sd * b.legCx(778);
      const sole = kind === 'sneaker' ? '#f4f2ee' : kind === 'rainboot' ? C.shade(item.color, -0.3) : C.shade(item.color, -0.45);
      if (kind === 'boot' || kind === 'rainboot') {
        const top = kind === 'rainboot' ? 650 : 712;
        const pts = [[cx + sd * (b.legHalf(top) - b.legCx(top) + b.legCx(778) + 3) - 0, top, true]];
        const shaft = [];
        for (const y of [top, 740, 778]) shaft.push(y);
        const R = shaft.map(y => [CX + sd * (b.legCx(y) + b.legHalf(y) + 4), y]);
        const Lf = shaft.slice().reverse().map(y => [CX + sd * (b.legCx(y) - b.legHalf(y) - 4), y]);
        const pp = [[R[0][0], R[0][1], true], R[1], R[2], [cx + sd * 15, 800], [cx + sd * 15, 812, true], [cx + sd * 9, 821], [cx - sd * 6, 821], [cx - sd * 12, 812, true], [cx - sd * 11, 790], Lf[0], Lf[1], [Lf[2][0], Lf[2][1], true]];
        void pts;
        s += part(smooth(pp), fab.fill, P, { stroke: fab.line });
        s += `<rect x="${f(cx - 13)}" y="816" width="27" height="6" rx="2.5" fill="${sole}"/>`;
        s += line(`M${f(R[0][0])} ${top + 6} L${f(Lf[2][0])} ${top + 6}`, fab.line, 1.2, 0.4);
      } else {
        const topY = kind === 'heel' ? 798 : kind === 'sandal' ? 806 : kind === 'loafer' || kind === 'derby' ? 789 : 780;
        const pts = [[cx - sd * 10, topY, true], [cx + sd * 11, topY], [cx + sd * 15, 806], [cx + sd * 15, 814, true], [cx + sd * 9, 822], [cx - sd * 6, 822], [cx - sd * 12, 814, true], [cx - sd * 11.5, 800]];
        if (kind === 'heel') {
          const hp = [[cx - sd * 9, 798, true], [cx + sd * 11, 799], [cx + sd * 12, 810], [cx + sd * 5, 824], [cx + sd * 1, 826], [cx - sd * 4, 824], [cx - sd * 10, 811]];
          s += part(smooth(hp), fab.fill, P, { stroke: fab.line });
          s += line(`M${f(cx - sd * 10)} 784 Q${cx} 790 ${f(cx + sd * 10)} 784`, item.color, 2, 0.9);
        } else if (kind === 'sandal') {
          s += `<rect x="${f(cx - 14)}" y="817" width="29" height="6" rx="3" fill="${sole}"/>`;
          s += line(`M${f(cx - 11)} 806 L${f(cx + 12)} 806 M${f(cx - 11)} 790 L${f(cx + 11)} 790`, item.color, 4, 1);
        } else {
          s += part(smooth(pts), fab.fill, P, { stroke: fab.line });
          s += `<path d="M${f(cx - 15)} 817 L${f(cx + 16)} 817 L${f(cx + 15)} 824 L${f(cx - 14)} 824Z" fill="${sole}"/>`;
          if (kind === 'sneaker') {
            for (let y = 788; y < 808; y += 6) s += line(`M${f(cx - 5)} ${y} L${f(cx + 6)} ${y}`, '#fff', 1.4, 0.9);
            s += line(`M${f(cx - sd * 12)} 810 Q${cx} 806 ${f(cx + sd * 14)} 811`, '#fff', 1.6, 0.6);
          }
          if (kind === 'derby') { s += line(`M${f(cx)} 790 L${f(cx)} 806`, C.shade(item.color, -0.4), 1, 0.8); for (let y = 793; y < 806; y += 4) s += line(`M${f(cx - 4)} ${y} L${f(cx + 4)} ${y}`, C.shade(item.color, 0.3), 0.9, 0.7); s += line(`M${f(cx - 13)} 810 Q${cx} 805 ${f(cx + 14)} 810`, C.shade(item.color, 0.35), 0.8, 0.5); }
          if (kind === 'loafer') s += line(`M${f(cx - 8)} 799 L${f(cx + 9)} 799`, C.shade(item.color, -0.4), 2.4, 0.9);
        }
      }
    }
    return s;
  }
  function drawAccessory(b, item, tpl, P, defs, slot) {
    const fab = fabric(P, item, tpl, item.id + 'a'); defs.push(fab.def);
    const kind = tpl.acc; let s = '';
    if (kind === 'beanie') {
      const d = smooth([[CX - 44, 66, true], [CX - 42, 36], [CX - 22, 12], [CX, 6], [CX + 22, 12], [CX + 42, 36], [CX + 44, 66, true]]);
      s += part(d, fab.fill, P, { stroke: fab.line });
      s += `<path d="M${CX - 45} 50 Q${CX} 42 ${CX + 45} 50 L${CX + 45} 70 Q${CX} 62 ${CX - 45} 70Z" fill="${C.shade(item.color, -0.1)}"/>`;
      for (let x = -38; x <= 38; x += 7) s += line(`M${CX + x} 50 L${CX + x} 68`, fab.line, 0.8, 0.4);
    } else if (kind === 'bucket') {
      s += `<path d="M${CX - 70} 64 Q${CX} 40 ${CX + 70} 64 Q${CX + 50} 76 ${CX} 72 Q${CX - 50} 76 ${CX - 70} 64Z" fill="${C.shade(item.color, -0.08)}"/>`;
      s += part(smooth([[CX - 46, 62, true], [CX - 40, 26], [CX, 14], [CX + 40, 26], [CX + 46, 62, true], [CX, 58]]), fab.fill, P, { stroke: fab.line });
      s += line(`M${CX - 46} 55 Q${CX} 48 ${CX + 46} 55`, fab.line, 2, 0.4);
    } else if (kind === 'scarf') {
      const nk = b.nk;
      s += part(smooth([[CX - nk - 26, 168], [CX - nk - 20, 136], [CX, 140], [CX + nk + 20, 136], [CX + nk + 26, 168], [CX + 12, 186], [CX - 12, 186]]), fab.fill, P, { stroke: fab.line });
      s += part(smooth([[CX + 6, 170, true], [CX + 30, 176], [CX + 34, 290], [CX + 36, 312, true], [CX + 12, 314, true], [CX + 10, 290]]), fab.fill, P, { stroke: fab.line });
      for (let x = 14; x <= 34; x += 4) s += line(`M${CX + x} 313 l0 9`, item.color, 1.6, 0.9);
      s += line(`M${CX - nk - 18} 150 Q${CX} 165 ${CX + nk + 18} 150`, fab.line, 1.2, 0.35);
    } else if (kind === 'crossbody') {
      const bx = CX - b.hi - 14, by = 382;
      s += line(`M${CX + b.sh - 16} 178 L${bx + 20} ${by + 4}`, C.shade(item.color, -0.3), 3.4, 1);
      s += part(smooth([[bx - 18, by, true], [bx + 30, by, true], [bx + 32, by + 50, true], [bx - 20, by + 50, true]]), fab.fill, P, { stroke: fab.line });
      s += `<path d="M${bx - 18} ${by} L${bx + 30} ${by} L${bx + 30} ${by + 18} Q${bx + 6} ${by + 26} ${bx - 18} ${by + 18}Z" fill="${C.shade(item.color, -0.12)}"/><circle cx="${bx + 6}" cy="${by + 21}" r="2.5" fill="#d8c08a"/>`;
    } else if (kind === 'cap') {
      s += `<path d="M${CX - 42} 58 Q${CX} 48 ${CX + 42} 58 Q${CX + 46} 70 ${CX + 30} 74 Q${CX} 68 ${CX - 30} 74 Q${CX - 46} 70 ${CX - 42} 58Z" fill="${C.shade(item.color, -0.12)}"/>`;
      s += part(smooth([[CX - 42, 60, true], [CX - 40, 30], [CX - 20, 12], [CX, 8], [CX + 20, 12], [CX + 40, 30], [CX + 42, 60, true], [CX, 54]]), fab.fill, P, { stroke: fab.line });
      s += line(`M${CX} 10 L${CX} 54 M${CX - 22} 14 Q${CX - 14} 34 ${CX - 16} 56 M${CX + 22} 14 Q${CX + 14} 34 ${CX + 16} 56`, fab.line, 0.9, 0.4);
      s += `<circle cx="${CX}" cy="10" r="3" fill="${C.shade(item.color, -0.2)}"/>`;
      s += `<path d="M${CX - 30} 72 Q${CX} 64 ${CX + 30} 72" fill="none" stroke="#000" stroke-opacity=".18" stroke-width="3"/>`;
    } else if (kind === 'backpack') {
      const st = C.shade(item.color, -0.15);
      for (const sd of [1, -1]) {
        s += part(smooth([[CX + sd * (b.nk + 12), 166, true], [CX + sd * (b.nk + 26), 168, true], [CX + sd * (b.ch - 2), 260], [CX + sd * (b.ch + 2), 330, true], [CX + sd * (b.ch - 10), 330, true], [CX + sd * (b.ch - 14), 262]]), st, P, { stroke: C.shade(item.color, -0.35) });
        s += `<rect x="${f(CX + sd * (b.ch - 6) - 6)}" y="300" width="12" height="9" rx="2" fill="#2a2a2a" opacity=".7"/>`;
      }
      s += line(`M${CX - b.ch + 6} 262 L${CX + b.ch - 6} 262`, st, 3, 0.9);
    } else if (kind === 'tie') {
      const tc = C.shade(item.color, -0.1);
      s += `<path d="M${CX - 6} 168 L${CX + 6} 168 L${CX + 4.5} 180 L${CX - 4.5} 180Z" fill="${tc}"/>`;
      s += part(smooth([[CX - 4.5, 180, true], [CX + 4.5, 180, true], [CX + 10, 300], [CX + 10.5, 312, true], [CX, 322, true], [CX - 10.5, 312, true], [CX - 10, 300]]), fab.fill, P, { stroke: fab.line });
      s += line(`M${CX - 2} 182 L${CX - 4} 310`, '#fff', 0.8, 0.15);
    } else if (kind === 'tote') {
      const A = b.arm(-1), hx = A.W[0] + 4, hy = A.W[1] + 40;
      s += `<path d="M${f(hx - 18)} ${f(hy + 12)} Q${f(hx - 12)} ${f(hy - 30)} ${f(hx + 2)} ${f(hy - 6)}" fill="none" stroke="${C.shade(item.color, -0.3)}" stroke-width="3"/>`;
      s += part(smooth([[hx - 40, hy + 10, true], [hx + 18, hy + 10, true], [hx + 24, hy + 92, true], [hx - 46, hy + 92, true]]), fab.fill, P, { stroke: fab.line });
    }
    return s;
  }

  // 照片衣物（原圖疊加模式）放置框
  function photoBox(b, slot) {
    switch (slot) {
      case 'top': return { x: CX - b.sh - 38, y: 146, w: 2 * (b.sh + 38), h: 300, a: 'xMidYMin' };
      case 'outer': return { x: CX - b.sh - 48, y: 140, w: 2 * (b.sh + 48), h: 470, a: 'xMidYMin' };
      case 'dress': return { x: CX - b.sh - 34, y: 146, w: 2 * (b.sh + 34), h: 600, a: 'xMidYMin' };
      case 'bottom': return { x: CX - b.hi - 34, y: 322, w: 2 * (b.hi + 34), h: 475, a: 'xMidYMin' };
      case 'shoes': return { x: CX - b.legCx(778) - 32, y: 770, w: 2 * b.legCx(778) + 64, h: 56, a: 'xMidYMax' };
      case 'hat': return { x: CX - 62, y: -6, w: 124, h: 80, a: 'xMidYMax' };
      case 'scarf': return { x: CX - 56, y: 120, w: 112, h: 190, a: 'xMidYMin' };
      case 'tie': return { x: CX - 18, y: 164, w: 36, h: 160, a: 'xMidYMin' };
      default: return { x: CX - b.hi - 80, y: 360, w: 95, h: 120, a: 'xMidYMid' };
    }
  }
  function drawPhoto(b, item, slot) {
    const bx = photoBox(b, slot), fit = item.fit || {};
    const sc = fit.scale || 1, dx = fit.dx || 0, dy = fit.dy || 0;
    const cx = bx.x + bx.w / 2, cy = bx.y;
    return `<g transform="translate(${f(cx + dx)} ${f(cy + dy)}) scale(${sc}) translate(${f(-cx)} ${f(-cy)})" filter="url(#__P__drop)"><image href="${item.image}" x="${f(bx.x)}" y="${f(bx.y)}" width="${f(bx.w)}" height="${f(bx.h)}" preserveAspectRatio="${bx.a} meet"/></g>`;
  }

  // ───────────────────────── 主渲染 ─────────────────────────
  /**
   * @param body   身形參數
   * @param outfit { top, bottom, dress, outer, shoes, hat, scarf, bag, tucked }（值為衣物 id）
   * @param items  id → 衣物物件 的對照表
   */
  function render(body, outfit, items, opts = {}) {
    const p = Object.assign({}, DEFAULT_BODY, body || {});
    const b = buildBody(p);
    const P = 'av' + (++uid) + '_';
    const defs = [shadeDefs(P)];
    const get = k => outfit && outfit[k] && items[outfit[k]] ? items[outfit[k]] : null;
    const tplOf = it => G.T[it.type] || G.T[{ top: 'tshirt', bottom: 'jeans', dress: 'dress_a', outer: 'blazer', shoes: 'sneakers' }[it.cat]] || G.T.crossbody;
    const usePhoto = it => it.image && it.fitMode !== 'fit';
    let dress = get('dress'), top = dress ? null : get('top'), bottom = dress ? null : get('bottom');
    const outer = get('outer'), shoes = get('shoes'), hat = get('hat'), scarf = get('scarf'), bag = get('bag'), tie = get('tie');
    const tucked = !!(outfit && outfit.tucked);

    const L = { back: '', body: '', shoes: '', lower: '', upper: '', arms: '', sleeves: '', outerBody: '', outerSleeves: '', tie: '', neck: '', head: '', hairFront: '', hat: '', front: '', photo: '' };
    L.back += drawHair(b, P, 'back');
    L.body += drawBody(b, P);
    L.body += drawUnderwear(b, P, !top && !dress, !bottom && !dress);
    for (const sd of [1, -1]) L.arms += drawArm(b, sd, P);

    if (shoes) L.shoes += usePhoto(shoes) ? drawPhoto(b, shoes, 'shoes') : drawShoes(b, shoes, tplOf(shoes), P, defs);
    let topDraw = null;
    if (top && !usePhoto(top)) topDraw = drawTop(b, top, tplOf(top), P, defs, tucked);
    if (bottom) L.lower += usePhoto(bottom) ? drawPhoto(b, bottom, 'bottom') : drawBottom(b, bottom, tplOf(bottom), P, defs);
    if (dress) {
      if (usePhoto(dress)) L.photo += drawPhoto(b, dress, 'dress');
      else { const r = drawDress(b, dress, tplOf(dress), P, defs); L.upper += r.body; L.sleeves += r.sleeves; }
    }
    if (topDraw) { L.upper += topDraw.body; L.sleeves += topDraw.sleeves; }
    if (top && usePhoto(top)) L.photo += drawPhoto(b, top, 'top');
    if (outer) {
      if (usePhoto(outer)) L.outerSleeves += drawPhoto(b, outer, 'outer');
      else { const r = drawOuter(b, outer, tplOf(outer), P, defs); L.outerBody += r.body; L.outerSleeves += r.sleeves; }
    }
    if (tie) L.tie += usePhoto(tie) ? drawPhoto(b, tie, 'tie') : drawAccessory(b, tie, tplOf(tie), P, defs, 'tie');
    if (scarf) L.neck += usePhoto(scarf) ? drawPhoto(b, scarf, 'scarf') : drawAccessory(b, scarf, tplOf(scarf), P, defs, 'scarf');
    if (bag) L.front += usePhoto(bag) ? drawPhoto(b, bag, 'bag') : drawAccessory(b, bag, tplOf(bag), P, defs, 'bag');
    L.head += drawHead(b, P);
    L.hairFront += drawHair(b, P, 'front');
    if (hat) L.hat += usePhoto(hat) ? drawPhoto(b, hat, 'hat') : drawAccessory(b, hat, tplOf(hat), P, defs, 'hat');

    // 圖層順序：上衣紮進時先畫上衣再畫褲子
    const torsoClothes = tucked ? `<g filter="url(#${P}drop)">${L.upper}</g><g filter="url(#${P}drop)">${L.lower}</g>` : `<g filter="url(#${P}drop)">${L.lower}</g><g filter="url(#${P}drop)">${L.upper}</g>`;
    const ghost = x => opts.ghost ? `<g opacity=".13">${x}</g>` : x;
    if (opts.ghost) { L.back = ''; L.hairFront = ''; L.head = `<path d="${headPath(b)}" fill="${p.skin}"/>`; }
    const scale = opts.ghost ? 1 : (p.height || 163) / 170;
    const inner = `
      ${opts.ghost ? '' : `<ellipse cx="${CX}" cy="822" rx="95" ry="12" fill="url(#${P}floor)"/>`}
      <g transform="translate(${CX} 822) scale(${f(scale * 1000) / 1000}) translate(${-CX} -822)">
        ${ghost(L.back)}${ghost(L.body)}${L.shoes}${torsoClothes}
        ${ghost(L.arms)}<g filter="url(#${P}drop)">${L.sleeves}</g>${L.photo}${L.tie}
        <g filter="url(#${P}drop)">${L.outerBody}${L.outerSleeves}</g>
        ${L.neck}${ghost(L.head)}${ghost(L.hairFront)}${L.hat}${L.front}
      </g>`;
    const vb = opts.viewBox || (opts.crop === 'upper' ? '60 0 280 470' : '0 -14 400 850');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" class="${opts.cls || 'avatar-svg'}" role="img" aria-label="試穿人偶"><defs>${defs.join('')}</defs>${inner}</svg>`;
    return svg.replace(/__P__/g, P);
  }

  const THUMB_VB = { top: '62 120 276 340', outer: '52 120 296 520', bottom: '80 300 240 520', dress: '58 120 284 640', shoes: '112 740 176 96', hat: '112 -8 176 104', scarf: '118 110 164 230', tie: '120 140 160 200', bag: '58 150 284 340' };
  /** 單件衣物縮圖（淡化人台 + 該部位裁切） */
  function thumb(item, body) {
    const slot = G.slotOf(item);
    if (item.image && item.fitMode !== 'fit') return `<img src="${item.image}" alt="" loading="lazy">`;
    const o = {}; o[slot] = item.id;
    return render(Object.assign({}, body || {}, { figure: (body && body.figure) || 'female' }), o, { [item.id]: item }, { ghost: true, viewBox: THUMB_VB[slot] || THUMB_VB.top, cls: 'thumb-svg' });
  }

  global.AAvatar = { render, thumb, DEFAULT_BODY, FIGURE_DEFAULTS, SKINS, HAIR_COLORS, HAIR_STYLES, HAIR_GROUPS, FACE_SHAPES, EYE_SHAPES, GLASSES, BEARDS, LIPS, photoBox, buildBody };
})(window);
