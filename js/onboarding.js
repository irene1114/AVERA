/*
 * AVERA — 首次使用設定精靈
 * 第一次開啟時引導使用者輸入：暱稱 → 性別與身高 → 身材尺寸（公分或體型）→ 膚色髮型 → 衣櫥起始方式
 * 右側人偶即時預覽，輸入的公分會換算成人偶的身形參數。
 */
(function () {
  'use strict';
  const App = window.App, AV = window.AAvatar, C = window.AColor;
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // 身形參數（0~1）與實際公分的對照：[中心值, 半幅]；0.5 = 中心值，0 / 1 = 中心值 ∓ 半幅
  const MEAS = {
    female: { shoulder: [38, 7], bust: [84, 16], waist: [68, 16], hip: [91, 16] },
    male: { shoulder: [44, 7], bust: [92, 16], waist: [78, 18], hip: [93, 15] }
  };
  const MEAS_NAMES = { shoulder: '肩寬', bust: '胸圍', waist: '腰圍', hip: '臀圍' };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  App.toCm = (b, k) => { const [c, r] = MEAS[b.figure === 'male' ? 'male' : 'female'][k]; return Math.round(c + (b[k] - 0.5) * 2 * r); };
  App.fromCm = (fig, k, cm) => { const [c, r] = MEAS[fig === 'male' ? 'male' : 'female'][k]; return clamp(0.5 + (cm - c) / (2 * r), 0, 1); };

  const SHAPES = {
    female: [
      ['slim', '纖細', { shoulder: .32, bust: .22, waist: .18, hip: .25 }],
      ['standard', '標準', { shoulder: .5, bust: .5, waist: .45, hip: .5 }],
      ['hourglass', '沙漏型', { shoulder: .5, bust: .85, waist: .22, hip: .85 }],
      ['pear', '梨型', { shoulder: .3, bust: .38, waist: .45, hip: .95 }],
      ['apple', '蘋果型', { shoulder: .58, bust: .78, waist: .95, hip: .55 }],
      ['athletic', '運動型', { shoulder: .88, bust: .55, waist: .42, hip: .38 }]
    ],
    male: [
      ['slim', '纖瘦', { shoulder: .28, bust: .2, waist: .18, hip: .25 }],
      ['standard', '標準', { shoulder: .5, bust: .5, waist: .45, hip: .5 }],
      ['vshape', '倒三角', { shoulder: .95, bust: .8, waist: .35, hip: .35 }],
      ['solid', '壯碩', { shoulder: .78, bust: .85, waist: .75, hip: .7 }],
      ['round', '圓潤', { shoulder: .5, bust: .72, waist: .98, hip: .78 }]
    ]
  };
  const STEPS = ['歡迎', '性別與身高', '身材尺寸', '外觀', '開始使用'];
  const PREVIEW_ITEMS = {
    basic: { __t: { id: '__t', cat: 'top', type: 'tshirt', color: '#f4f3ef' }, __b: { id: '__b', cat: 'bottom', type: 'jeans', color: '#4a6e96' }, __s: { id: '__s', cat: 'shoes', type: 'sneakers', color: '#f4f3ef' } },
    fitted: { __t: { id: '__t', cat: 'top', type: 'tank', color: '#5c6b55' }, __b: { id: '__b', cat: 'bottom', type: 'shorts', color: '#3d3f44' } }
  };

  Object.assign(App, {
    /** full = 第一次使用（含暱稱與衣櫥選擇）；否則只重新填寫身形 */
    openOnboarding(full) {
      const S = this.S;
      this.onb = {
        full, step: full ? 0 : 1, locked: full,
        body: Object.assign({}, AV.DEFAULT_BODY, S.body),
        name: S.profile && S.profile.name || '',
        mode: 'cm', shape: null, preview: 'basic',
        cm: null,
        start: S.sample ? 'sample' : 'keep'
      };
      this.onb.cm = Object.fromEntries(Object.keys(MEAS_NAMES).map(k => [k, this.toCm(this.onb.body, k)]));
      this.renderOnb();
    },
    onbPreview() {
      const o = this.onb, items = PREVIEW_ITEMS[o.preview];
      const outfit = { top: '__t', bottom: '__b' }; if (items.__s) outfit.shoes = '__s';
      return AV.render(o.body, outfit, items);
    },
    refreshOnbPreview() {
      const el = $('#onbPreview'); if (el) el.innerHTML = this.onbPreview();
      const cap = $('#onbCap'); if (cap) cap.textContent = this.onbCaption();
    },
    onbCaption() {
      const b = this.onb.body;
      return `${b.figure === 'male' ? '男性' : '女性'} · ${b.height} cm · 肩 ${this.toCm(b, 'shoulder')} / 胸 ${this.toCm(b, 'bust')} / 腰 ${this.toCm(b, 'waist')} / 臀 ${this.toCm(b, 'hip')} cm`;
    },
    renderOnb() {
      const o = this.onb, b = o.body, steps = o.full ? STEPS : STEPS.slice(1, 4);
      const idx = o.full ? o.step : o.step - 1;
      const last = o.full ? o.step === 4 : o.step === 3;
      let body = '';
      if (o.step === 0) {
        body = `<div class="eyebrow">Welcome</div><h1 style="margin:6px 0 10px">歡迎使用 AVERA</h1>
          <p class="muted">只要一分鐘設定你的身形，之後試穿的每一件衣服都會照著你的比例穿在人偶身上，穿搭推薦也會更準確。</p>
          <div class="field" style="margin-top:22px"><label>怎麼稱呼你？（可略過）</label><input type="text" id="onbName" value="${esc(o.name)}" placeholder="例如：Irene" data-input="onb-name" maxlength="20"></div>
          <ul class="reasons" style="margin-top:18px"><li>資料只存在這台電腦的瀏覽器，不會上傳</li><li>之後隨時可以在「試衣間 → 人偶外觀」修改</li></ul>`;
      } else if (o.step === 1) {
        body = `<h2>你的性別與身高</h2><p class="muted small">用來決定人偶的基本骨架與比例。</p>
          <div class="section-title">性別身形</div>
          <div class="row" style="gap:10px">${[['female', '女性', '♀'], ['male', '男性', '♂']].map(([k, n, s]) => `<button class="onb-choice ${b.figure === k ? 'on' : ''}" data-action="onb-figure" data-v="${k}"><span class="sym">${s}</span>${n}</button>`).join('')}</div>
          <div class="section-title">身高</div>
          <div class="row"><input type="range" min="140" max="200" value="${b.height}" data-input="onb-height" class="grow"><div class="onb-num"><input type="number" min="140" max="200" value="${b.height}" data-input="onb-height" id="onbHeightNum"><span>cm</span></div></div>`;
      } else if (o.step === 2) {
        const shapes = SHAPES[b.figure === 'male' ? 'male' : 'female'];
        body = `<h2>你的身材</h2><p class="muted small">知道尺寸就輸入公分；不確定的話，選一個最接近的體型也可以，之後都能再微調。</p>
          <div class="chips" style="margin:14px 0 6px">${[['cm', '輸入尺寸（公分）'], ['shape', '選擇體型']].map(([k, n]) => `<button class="chip ${o.mode === k ? 'on' : ''}" data-action="onb-mode" data-v="${k}">${n}</button>`).join('')}</div>
          ${o.mode === 'cm' ? `<div class="grid2" style="margin-top:12px">${Object.entries(MEAS_NAMES).map(([k, n]) => {
            const [c, r] = MEAS[b.figure === 'male' ? 'male' : 'female'][k];
            return `<div class="field"><label>${n}</label><div class="onb-num"><input type="number" min="${c - r - 10}" max="${c + r + 10}" value="${o.cm[k]}" data-input="onb-cm" data-k="${k}"><span>cm</span></div><span class="tiny">${k === 'shoulder' ? '左右肩峰之間的直線距離' : k === 'bust' ? '胸部最高點繞一圈' : k === 'waist' ? '肚臍上方最細處繞一圈' : '臀部最寬處繞一圈'}</span></div>`;
          }).join('')}</div><p class="tiny">建議用軟尺量，貼身不勒緊。超出範圍的數值會自動取最接近的值。</p>`
            : `<div class="shape-grid">${shapes.map(([k, n, v]) => `<button class="shape ${o.shape === k ? 'on' : ''}" data-action="onb-shape" data-v="${k}">${AV.render(Object.assign({}, b, v, { face: 'mannequin', hair: b.figure === 'male' ? 'short' : 'bun' }), { top: '__t', bottom: '__b' }, PREVIEW_ITEMS.fitted, { viewBox: '40 120 320 470' })}<span>${n}</span></button>`).join('')}</div>`}`;
      } else if (o.step === 3) {
        body = `<h2>外觀</h2><p class="muted small">讓人偶看起來更像你。</p>
          <div class="section-title">膚色</div><div class="swatches">${AV.SKINS.map(c => `<button class="sw ${b.skin === c ? 'on' : ''}" style="background:${c};width:32px;height:32px" data-action="onb-set" data-k="skin" data-v="${c}" aria-label="膚色"></button>`).join('')}<input type="color" value="${b.skin}" data-input="onb-color" data-k="skin" title="自訂"></div>
          <div class="section-title">髮型</div><div class="chips">${Object.entries(AV.HAIR_STYLES).map(([k, n]) => `<button class="chip ${b.hair === k ? 'on' : ''}" data-action="onb-set" data-k="hair" data-v="${k}">${n}</button>`).join('')}</div>
          <div class="section-title">髮色</div><div class="swatches">${AV.HAIR_COLORS.map(c => `<button class="sw ${b.hairColor === c ? 'on' : ''}" style="background:${c};width:32px;height:32px" data-action="onb-set" data-k="hairColor" data-v="${c}" aria-label="髮色"></button>`).join('')}<input type="color" value="${b.hairColor}" data-input="onb-color" data-k="hairColor" title="自訂"></div>
          <div class="section-title">臉部</div><div class="chips">${[['real', '寫實五官'], ['mannequin', '人台（無五官）']].map(([k, n]) => `<button class="chip ${b.face === k ? 'on' : ''}" data-action="onb-set" data-k="face" data-v="${k}">${n}</button>`).join('')}</div>`;
      } else {
        const hasOwn = !this.S.sample && this.S.items.length;
        const opts = [
          ...(hasOwn ? [['keep', '保留目前的衣櫥', `繼續使用現有的 ${this.S.items.length} 件衣物。`]] : []),
          ['sample', '先用範例衣櫥體驗', '內建 29 件衣服與兩週穿搭紀錄，可以馬上試用所有功能；之後在「設定」一鍵清空。'],
          ['empty', '從空衣櫥開始', '直接拍照上傳自己的衣服，建立專屬衣櫥。']
        ];
        body = `<h2>${o.name ? esc(o.name) + '，' : ''}最後一步</h2><p class="muted small">要怎麼開始你的衣櫥？</p>
          <div style="display:flex;flex-direction:column;gap:10px;margin-top:16px">${opts.map(([k, n, d]) => `<button class="onb-option ${o.start === k ? 'on' : ''}" data-action="onb-start" data-v="${k}"><b>${n}</b><span class="small muted">${d}</span></button>`).join('')}</div>`;
      }
      const dots = steps.map((n, i) => `<div class="onb-step ${i < idx ? 'done' : i === idx ? 'cur' : ''}"><span>${i < idx ? '✓' : i + 1}</span>${n}</div>`).join('');
      this.openModal(`<div class="onb">
        <div class="onb-left"><div class="onb-preview" id="onbPreview">${this.onbPreview()}</div>
          <div class="chips" style="justify-content:center;margin-top:8px">${[['basic', '基本款'], ['fitted', '貼身看身形']].map(([k, n]) => `<button class="chip ${o.preview === k ? 'on' : ''}" data-action="onb-preview" data-v="${k}">${n}</button>`).join('')}</div>
          <p class="tiny" id="onbCap" style="text-align:center;margin:8px 0 0">${this.onbCaption()}</p></div>
        <div class="onb-right">
          <div class="onb-steps">${dots}</div>
          <div class="onb-body">${body}</div>
          <div class="onb-foot">${idx > 0 ? '<button class="btn ghost" data-action="onb-back">上一步</button>' : (o.full ? '' : '<button class="btn ghost" data-action="onb-cancel">取消</button>')}<span class="grow"></span>
            ${o.full && o.step === 0 ? '<button class="btn ghost" data-action="onb-skip">先略過，使用預設</button>' : ''}
            <button class="btn primary" data-action="onb-next">${last ? (o.full ? '開始使用 AVERA' : '儲存身形') : '下一步'}</button></div>
        </div></div>`);
      $('#modal').classList.add('onb-modal');
      if (o.step === 0) setTimeout(() => { const n = $('#onbName'); if (n) n.focus(); }, 50);
    },
    async finishOnb() {
      const o = this.onb;
      if (o.full) {
        if (o.start === 'sample' && !this.S.sample) await Store.reset(false);
        if (o.start === 'empty') await Store.reset(true);
      }
      const S = this.S;
      S.body = Object.assign({}, o.body);
      S.profile = Object.assign({}, S.profile, { name: o.name.trim() });
      S.onboarded = true;
      this.onb = null;
      $('#modal').classList.remove('onb-modal');
      this.closeModal(); this.save(); this.renderNav();
      this.go(o.full && o.start === 'empty' ? 'closet' : 'fitting');
      this.toast(o.full ? `${S.profile.name ? S.profile.name + '，' : ''}歡迎！人偶已依照你的身形建立` : '身形已更新，衣服會自動重新貼合');
    }
  });

  Object.assign(App.actions, {
    'onb-next'() {
      const o = this.onb; const last = o.full ? 4 : 3;
      if (o.step >= last) return this.finishOnb();
      o.step++; this.renderOnb();
    },
    'onb-back'() { const o = this.onb; o.step = Math.max(o.full ? 0 : 1, o.step - 1); this.renderOnb(); },
    'onb-skip'() { this.onb.start = this.S.sample ? 'sample' : 'keep'; this.finishOnb(); },
    'onb-cancel'() { this.onb = null; $('#modal').classList.remove('onb-modal'); this.closeModal(); },
    'onb-figure'(el) {
      const o = this.onb, b = o.body, fig = el.dataset.v; if (b.figure === fig) return;
      b.figure = fig;
      if (fig === 'male') { if (b.height < 165) b.height = 173; if (!['short', 'medium'].includes(b.hair)) b.hair = 'short'; }
      else { if (b.height > 175) b.height = 162; if (['short'].includes(b.hair)) b.hair = 'long'; }
      Object.assign(b, { shoulder: .5, bust: .5, waist: .45, hip: .5 }); o.shape = null;
      o.cm = Object.fromEntries(Object.keys(MEAS_NAMES).map(k => [k, this.toCm(b, k)]));
      this.renderOnb();
    },
    'onb-mode'(el) { this.onb.mode = el.dataset.v; this.renderOnb(); },
    'onb-shape'(el) {
      const o = this.onb, sh = SHAPES[o.body.figure === 'male' ? 'male' : 'female'].find(s => s[0] === el.dataset.v);
      o.shape = sh[0]; Object.assign(o.body, sh[2]);
      o.cm = Object.fromEntries(Object.keys(MEAS_NAMES).map(k => [k, this.toCm(o.body, k)]));
      document.querySelectorAll('.shape').forEach(x => x.classList.toggle('on', x === el));
      this.refreshOnbPreview();
    },
    'onb-set'(el) { this.onb.body[el.dataset.k] = el.dataset.v; this.renderOnb(); },
    'onb-preview'(el) { this.onb.preview = el.dataset.v; document.querySelectorAll('[data-action=onb-preview]').forEach(x => x.classList.toggle('on', x === el)); this.refreshOnbPreview(); },
    'onb-start'(el) { this.onb.start = el.dataset.v; document.querySelectorAll('.onb-option').forEach(x => x.classList.toggle('on', x === el)); },
    'edit-body'() { this.openOnboarding(false); }
  });
  Object.assign(App.inputs, {
    'onb-name'(el) { this.onb.name = el.value; },
    'onb-height'(el) {
      const v = clamp(+el.value || 160, 140, 200); this.onb.body.height = v;
      document.querySelectorAll('[data-input=onb-height]').forEach(x => { if (x !== el) x.value = v; });
      this.refreshOnbPreview();
    },
    'onb-cm'(el) {
      const o = this.onb, k = el.dataset.k, cm = +el.value; if (!cm) return;
      o.cm[k] = cm; o.body[k] = this.fromCm(o.body.figure, k, cm); this.refreshOnbPreview();
    },
    'onb-color'(el) { this.onb.body[el.dataset.k] = el.value; this.refreshOnbPreview(); }
  });
  void C;
})();
