/* AVERA — 介面與互動邏輯 */
(function () {
  'use strict';
  const G = window.AGarments, C = window.AColor, AV = window.AAvatar, R = window.ARecommend, W = window.AWeather, IM = window.AImporter;
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = n => 'NT$ ' + Math.round(n || 0).toLocaleString('zh-TW');
  const today = () => Store.dayStr(Date.now());

  const I = {
    fitting: '<path d="M12 6a2 2 0 1 1 2 2c-1 0-2 .7-2 1.6v.4m0 0L3 16.5c-.8.6-.4 1.5.6 1.5h16.8c1 0 1.4-.9.6-1.5z"/>',
    closet: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M12 3v18M9.5 11v2M14.5 11v2M4 18h16"/>',
    suggest: '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM18 15l.9 2.1L21 18l-2.1.9L18 21l-.9-2.1L15 18l2.1-.9z"/>',
    diary: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    stats: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
    travel: '<rect x="3.5" y="7" width="17" height="13" rx="2"/><path d="M9 7V5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5v2M3.5 12h17"/>',
    shop: '<path d="M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M4.2 6l2.6 1.5M17.2 16.5l2.6 1.5M4.2 18l2.6-1.5M17.2 7.5L19.8 6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', camera: '<path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    dl: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', dice: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1.2" fill="currentColor"/><circle cx="15" cy="15" r="1.2" fill="currentColor"/><circle cx="15" cy="9" r="1.2" fill="currentColor"/><circle cx="9" cy="15" r="1.2" fill="currentColor"/>',
    save: '<path d="M6 4h10l4 4v12H4V4zM8 4v5h7V4M8 20v-6h8v6"/>', cal: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4M9 15l2 2 4-4"/>',
    trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>', loc: '<path d="M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6"/>'
  };
  const icon = (k, cls = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" class="${cls}">${I[k]}</svg>`;

  const PAGES = [['fitting', '試衣間'], ['closet', '我的衣櫥'], ['suggest', '穿搭建議'], ['diary', '穿搭日記'], ['stats', '衣櫥分析'], ['travel', '旅行打包'], ['shop', '購前檢查'], ['settings', '設定與備份']];

  const App = {
    page: 'fitting',
    ui: {
      fitTab: 'items', fitCat: 'all', closetCat: 'all', closetStatus: 'all', closetSort: 'recent', closetQ: '',
      occasion: 'work', weather: null, weatherErr: null, manualTemp: null, rain: false, seed: 1, suggestions: null, week: null,
      calY: new Date().getFullYear(), calM: new Date().getMonth(),
      travel: { city: 'tokyo', days: 4, tmin: 12, tmax: 20, occasions: ['casual'], rain: false }, travelResult: null, packed: {},
      shop: { cat: 'top', type: 'shirt', color: '#9cc3e6', pattern: 'solid', price: 990, image: null, fitMode: 'fit', name: '' }, shopResult: null
    },
    get S() { return Store.state; },

    async init() {
      try { await Store.load(); }
      catch (e) { window.__showBootError && window.__showBootError('資料載入失敗：' + (e && e.message)); return; }
      window.__averaReady = true;
      const bf = document.getElementById('bootFail'); if (bf) bf.remove();
      this.renderNav();
      this.bind();
      const h = location.hash.slice(1);
      this.go(PAGES.some(p => p[0] === h) ? h : 'fitting');
      if (!this.S.onboarded) this.openOnboarding(true);
      this.loadWeather();
    },

    // ───────────── 共用 ─────────────
    toast(msg) {
      const t = $('#toast'); t.textContent = msg; t.classList.add('show');
      clearTimeout(this._tt); this._tt = setTimeout(() => t.classList.remove('show'), 2400);
    },
    openModal(html, wide) {
      $('#modalCard').innerHTML = html; $('#modalCard').style.width = wide === 'narrow' ? 'min(520px,94vw)' : '';
      $('#modal').classList.add('open'); $('#modal').setAttribute('aria-hidden', 'false');
    },
    closeModal() { $('#modal').classList.remove('open'); $('#modal').setAttribute('aria-hidden', 'true'); $('#modalCard').innerHTML = ''; this.editor = null; },
    save() { Store.save(); this.renderNavBadges(); },
    map() { return Store.itemMap(); },
    renderNav() {
      $('#nav').innerHTML = PAGES.map(([k, n]) => `<button data-action="go" data-page="${k}" id="nav-${k}">${icon(k)}<span>${n}</span>${k === 'closet' ? '<span class="badge" id="laundryBadge" hidden></span>' : ''}</button>`).join('');
      this.renderNavBadges();
    },
    renderNavBadges() {
      const n = this.S.items.filter(i => i.status === 'laundry').length;
      const b = $('#laundryBadge'); if (b) { b.hidden = !n; b.textContent = n; b.title = `洗衣籃 ${n} 件`; }
      const nm = this.S.profile && this.S.profile.name;
      $('#sideFoot').innerHTML = `${nm ? `<div class="hello">嗨，${esc(nm)} 👋</div>` : ''}衣櫥共 ${this.S.items.length} 件<br>資料僅儲存在你的瀏覽器`;
    },
    go(page) {
      this.page = page; location.hash = page;
      document.querySelectorAll('.nav button').forEach(b => b.classList.toggle('active', b.dataset.page === page));
      this.render(); $('#main').scrollTop = 0; window.scrollTo(0, 0);
    },
    render() {
      const fn = this['page_' + this.page];
      $('#main').innerHTML = `<div class="fade-in">${fn.call(this)}</div>`;
      if (this['after_' + this.page]) this['after_' + this.page]();
    },
    head(eyebrow, title, desc, right = '') {
      return `<div class="page-head"><div><div class="eyebrow">${eyebrow}</div><h1>${title}</h1>${desc ? `<p>${desc}</p>` : ''}</div><div class="row">${right}</div></div>`;
    },
    thumb(it) { return AV.thumb(it, this.S.body); },
    avatar(outfit, opts) { return AV.render(this.S.body, outfit || {}, this.map(), opts); },
    fig() { return { figure: this.S.body.figure, genderFilter: this.S.settings.genderFilter !== false }; },
    /** 人偶外觀選項（試衣間與首次設定共用） */
    appearanceHTML(b, act, inp) {
      const chips = (k, opts) => `<div class="chips">${Object.entries(opts).map(([v, n]) => `<button class="chip ${(b[k] || '') === v ? 'on' : ''}" data-action="${act}" data-k="${k}" data-v="${v}">${n}</button>`).join('')}</div>`;
      const sws = (k, list) => `<div class="swatches">${list.map(c => `<button class="sw ${b[k] === c ? 'on' : ''}" style="background:${c}" data-action="${act}" data-k="${k}" data-v="${c}" aria-label="${k}"></button>`).join('')}<input type="color" value="${b[k]}" data-input="${inp}" data-k="${k}" title="自訂"></div>`;
      const male = b.figure === 'male';
      const groups = Object.entries(AV.HAIR_GROUPS).map(([g, list]) => `<div class="hair-group"><span class="tiny">${g}</span><div class="chips">${list.map(v => `<button class="chip ${b.hair === v ? 'on' : ''}" data-action="${act}" data-k="hair" data-v="${v}">${AV.HAIR_STYLES[v]}</button>`).join('')}</div></div>`).join('');
      return `<div class="section-title">膚色</div>${sws('skin', AV.SKINS)}
        <div class="section-title">髮型</div>${groups}
        <div class="section-title">髮色</div>${sws('hairColor', AV.HAIR_COLORS)}
        <div class="section-title">臉型</div>${chips('faceShape', AV.FACE_SHAPES)}
        <div class="section-title">眼型</div>${chips('eyeShape', AV.EYE_SHAPES)}
        <div class="section-title">唇色</div>${chips('lips', AV.LIPS)}
        ${male ? `<div class="section-title">鬍子</div>${chips('beard', AV.BEARDS)}` : ''}
        <div class="section-title">眼鏡</div>${chips('glasses', AV.GLASSES)}
        <div class="section-title">五官風格</div>${chips('face', { real: '寫實五官', mannequin: '人台（無五官）' })}`;
    },
    ctxTemp() { return this.ui.manualTemp ?? (this.ui.weather ? this.ui.weather.feels : 22); },
    ctxRain() { return this.ui.manualTemp != null ? this.ui.rain : (this.ui.weather ? this.ui.weather.rain : this.ui.rain); },

    // ───────────── 穿 / 脫 ─────────────
    wear(id, outfit) {
      outfit = outfit || this.S.current;
      const it = this.map()[id]; if (!it) return;
      const slot = G.slotOf(it);
      if (outfit[slot] === id) { delete outfit[slot]; return; }
      outfit[slot] = id;
      if (slot === 'dress') { delete outfit.top; delete outfit.bottom; }
      if (slot === 'top' || slot === 'bottom') delete outfit.dress;
    },
    logOutfit(date, outfit, note) {
      const S = this.S, map = this.map();
      const prev = S.logs[date];
      if (prev) Object.entries(prev.outfit).forEach(([k, id]) => { if (k !== 'tucked' && map[id]) map[id].wearCount = Math.max(0, (map[id].wearCount || 0) - 1); });
      const o = JSON.parse(JSON.stringify(outfit));
      S.logs[date] = { outfit: o, note: note ?? (prev ? prev.note : '') };
      Object.entries(o).forEach(([k, id]) => {
        const it = map[id]; if (k === 'tucked' || !it) return;
        it.wearCount = (it.wearCount || 0) + 1;
        if (!it.lastWorn || it.lastWorn < date) it.lastWorn = date;
        if (S.settings.autoLaundry && ['top', 'bottom', 'dress'].includes(G.slotOf(it))) it.status = 'laundry';
      });
      this.save();
    },
    outfitWarmth(outfit) {
      const map = this.map(); let w = 0;
      for (const [k, id] of Object.entries(outfit || {})) { const it = map[id]; if (!it || k === 'tucked' || k === 'bag') continue; w += (k === 'shoes' || k === 'hat' ? 0.5 : 1) * (it.warmth ?? 1); }
      return w;
    },
    outfitSummary(outfit) {
      const map = this.map();
      const cols = ['top', 'bottom', 'dress', 'outer', 'scarf'].filter(k => outfit[k] && map[outfit[k]]).map(k => map[outfit[k]].color);
      if (!cols.length) return '';
      const w = this.outfitWarmth(outfit);
      const t = Math.round(29 - (w - 2) / 0.5);
      const h = C.harmony(cols);
      return `保暖度 ${w.toFixed(1)}（約適合 ${Math.max(-5, t - 2)}–${t + 3}°C）<br>配色：${esc(h.reason)}`;
    },

    // ═════════════ 試衣間 ═════════════
    page_fitting() {
      const ui = this.ui;
      return `${this.head('Fitting Room', '線上試衣間', '點選右側衣物即可穿到人偶身上；調整身形與膚色，衣服會跟著貼合。')}
      <section class="fit">
        <div class="stage-card">
          <div class="stage" id="stage"></div>
          <div class="worn" id="worn"></div>
          <div class="stage-actions">
            <button class="btn primary" data-action="random-outfit">${icon('dice')}智慧隨機搭配</button>
            <button class="btn" data-action="save-outfit">${icon('save')}儲存穿搭</button>
            <button class="btn" data-action="log-today">${icon('cal')}記錄為今日穿搭</button>
            <button class="btn" data-action="toggle-tuck" id="tuckBtn">上衣紮進</button>
            <button class="btn ghost" data-action="clear-outfit">全部脫下</button>
          </div>
        </div>
        <div class="card panel">
          <div class="tabs">${[['items', '衣物'], ['body', '人偶外觀'], ['adjust', '微調']].map(([k, n]) => `<button class="${ui.fitTab === k ? 'on' : ''}" data-action="fit-tab" data-tab="${k}">${n}</button>`).join('')}</div>
          <div class="panel-body" id="fitPanel">${this.fitPanel()}</div>
        </div>
      </section>`;
    },
    after_fitting() { this.refreshStage(); },
    refreshStage() {
      const st = $('#stage'); if (!st) return;
      const cur = this.S.current, map = this.map();
      st.innerHTML = `<div class="stage-info"><b>${this.S.body.height} cm</b> · ${this.S.body.figure === 'male' ? '男性' : '女性'}身形<br><span id="sumLine">${this.outfitSummary(cur)}</span></div>
        <div class="stage-tools"><button class="btn sm" data-action="download-png" title="下載試穿圖片">${icon('dl')}下載圖片</button></div>
        ${this.avatar(cur)}`;
      const worn = Object.entries(cur).filter(([k, id]) => k !== 'tucked' && map[id]);
      $('#worn').innerHTML = worn.length ? worn.map(([k, id]) => `<span class="chip"><span class="dot" style="background:${map[id].color}"></span>${esc(map[id].name)}<button data-action="unwear" data-id="${id}" title="脫下">×</button></span>`).join('')
        : '<span class="muted small">目前沒有穿任何衣物，從右側挑一件試試看。</span>';
      const tb = $('#tuckBtn'); if (tb) { tb.textContent = cur.tucked ? '上衣放出' : '上衣紮進'; tb.disabled = !(cur.top && cur.bottom); }
      document.querySelectorAll('#fitPanel .item').forEach(el => el.classList.toggle('on', Object.values(cur).includes(el.dataset.id)));
    },
    fitPanel() {
      const ui = this.ui, S = this.S, b = S.body;
      if (ui.fitTab === 'items') {
        const cats = [['all', '全部'], ...Object.entries(G.CATEGORIES)];
        const hidden = ui.showAllStyles ? 0 : S.items.filter(i => !G.suits(i, b.figure)).length;
        const list = S.items.filter(i => (ui.fitCat === 'all' || i.cat === ui.fitCat) && (ui.showAllStyles || G.suits(i, b.figure)));
        return `<div class="chips" style="margin-bottom:10px">${cats.map(([k, n]) => `<button class="chip ${ui.fitCat === k ? 'on' : ''}" data-action="fit-cat" data-cat="${k}">${n}</button>`).join('')}</div>
          <label class="check small" style="margin-bottom:12px"><span class="toggle"><input type="checkbox" ${ui.showAllStyles ? 'checked' : ''} data-input="show-all-styles"><span></span></span> 顯示所有款式${hidden ? `<span class="tiny">（已依${b.figure === 'male' ? '男性' : '女性'}身形隱藏 ${hidden} 件）</span>` : ''}</label>
          <div class="item-grid">${list.map(it => `<button class="item ${Object.values(S.current).includes(it.id) ? 'on' : ''} ${it.status === 'laundry' ? 'dim' : ''}" data-action="wear" data-id="${it.id}" title="${esc(it.name)}">
            <div class="th">${this.thumb(it)}</div><span class="wear-mark">✓</span>${it.status === 'laundry' ? '<span class="flag tag laundry">待洗</span>' : ''}
            <div class="meta"><div class="nm">${esc(it.name)}</div><span class="dot" style="background:${it.color}"></span> <span class="tiny">${esc(G.T[it.type] ? G.T[it.type].name : '')}</span></div></button>`).join('')}
            <button class="item" data-action="new-item" style="display:grid;place-items:center;min-height:150px;color:var(--ink-2)"><div style="text-align:center">${icon('plus')}<div class="small">匯入新衣物</div></div></button>
          </div>`;
      }
      if (ui.fitTab === 'body') {
        const sl = (k, n, min, max, step, fmt) => `<div class="slider-row"><span>${n}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${b[k]}" data-input="body" data-k="${k}"><output id="o-${k}">${fmt(b[k])}</output></div>`;
        const cm = k => v => '約 ' + this.toCm(Object.assign({}, b, { [k]: v }), k) + 'cm';
        return `<button class="btn" style="width:100%;margin-bottom:14px" data-action="edit-body">📏 重新填寫身形資料（公分 / 體型）</button>
          <div class="section-title">身形</div>
          <div class="chips" style="margin-bottom:12px">${[['female', '女性'], ['male', '男性']].map(([k, n]) => `<button class="chip ${b.figure === k ? 'on' : ''}" data-action="body-set" data-k="figure" data-v="${k}">${n}</button>`).join('')}</div>
          ${sl('height', '身高', 145, 195, 1, v => v + 'cm')}${sl('shoulder', '肩寬', 0, 1, 0.01, cm('shoulder'))}${sl('bust', '胸圍', 0, 1, 0.01, cm('bust'))}${sl('waist', '腰圍', 0, 1, 0.01, cm('waist'))}${sl('hip', '臀圍', 0, 1, 0.01, cm('hip'))}
          ${this.appearanceHTML(b, 'body-set', 'body-color')}
          <p class="tiny" style="margin-top:16px">小提示：輸入接近自己的身形比例，試穿效果與推薦會更貼近真實。</p>`;
      }
      // 微調：原圖疊加的照片衣物
      const map = this.map();
      const photos = Object.entries(S.current).filter(([k, id]) => k !== 'tucked' && map[id] && map[id].image && map[id].fitMode !== 'fit').map(([, id]) => map[id]);
      if (!photos.length) return `<div class="empty"><div class="big">🧷</div>目前沒有穿著「原圖疊加」模式的照片衣物。<br><span class="small">在衣物編輯中選擇「原圖疊加」後，可以在這裡調整位置與大小。</span></div>`;
      return photos.map(it => `<div class="card pad" style="margin-bottom:12px;box-shadow:none"><div class="row" style="margin-bottom:8px"><span class="dot" style="background:${it.color}"></span><b>${esc(it.name)}</b></div>
        ${[['dx', '左右', -80, 80, 1], ['dy', '上下', -120, 120, 1], ['scale', '大小', 0.5, 1.8, 0.01]].map(([k, n, mn, mx, st]) => `<div class="slider-row"><span>${n}</span><input type="range" min="${mn}" max="${mx}" step="${st}" value="${(it.fit || {})[k] ?? (k === 'scale' ? 1 : 0)}" data-input="fit" data-id="${it.id}" data-k="${k}"><output>${(it.fit || {})[k] ?? (k === 'scale' ? 1 : 0)}</output></div>`).join('')}
        <button class="btn sm ghost" data-action="fit-reset" data-id="${it.id}">重設</button> <button class="btn sm ghost" data-action="fit-mode" data-id="${it.id}">改用版型貼合</button></div>`).join('');
    },

    // ═════════════ 衣櫥 ═════════════
    page_closet() {
      const ui = this.ui, S = this.S;
      let list = S.items.filter(i => (ui.closetCat === 'all' || i.cat === ui.closetCat) && (ui.closetStatus === 'all' || (ui.closetStatus === 'fav' ? i.favorite : i.status === ui.closetStatus)));
      if (ui.closetQ) { const q = ui.closetQ.toLowerCase(); list = list.filter(i => (i.name + i.brand + C.nameOf(i.color) + (G.T[i.type] || {}).name + i.note).toLowerCase().includes(q)); }
      const sorters = { recent: (a, b) => (b.created || 0) - (a.created || 0), most: (a, b) => b.wearCount - a.wearCount, least: (a, b) => a.wearCount - b.wearCount, price: (a, b) => (b.price || 0) - (a.price || 0), color: (a, b) => C.hexToHsl(a.color).h - C.hexToHsl(b.color).h };
      list.sort(sorters[ui.closetSort]);
      const laundry = S.items.filter(i => i.status === 'laundry').length;
      return `${this.head('My Wardrobe', '我的衣櫥', `共 ${S.items.length} 件衣物。上傳衣服照片會自動去背並辨識顏色。`,
        `<button class="btn" data-action="new-item-template">${icon('plus')}用版型建立</button><button class="btn primary" data-action="new-item">${icon('camera')}拍照 / 上傳衣服</button>`)}
        ${laundry ? `<div class="banner">🧺 洗衣籃裡有 <b>${laundry}</b> 件衣物，洗好前不會出現在穿搭推薦中。<span class="grow"></span><button class="btn sm" data-action="closet-status" data-s="laundry">查看</button><button class="btn sm primary" data-action="laundry-done">全部洗好了</button></div>` : ''}
        ${S.sample ? `<div class="banner warn">👋 目前顯示的是範例衣櫥，方便你先體驗功能。<span class="grow"></span><button class="btn sm" data-action="go" data-page="settings">清空範例，開始建立我的衣櫥</button></div>` : ''}
        <div class="toolbar">
          <div class="chips">${[['all', '全部'], ...Object.entries(G.CATEGORIES)].map(([k, n]) => `<button class="chip ${ui.closetCat === k ? 'on' : ''}" data-action="closet-cat" data-cat="${k}">${n} <span class="tiny">${k === 'all' ? S.items.length : S.items.filter(i => i.cat === k).length}</span></button>`).join('')}</div>
          <span class="grow"></span>
          <input type="search" placeholder="搜尋名稱、顏色、品牌…" value="${esc(ui.closetQ)}" data-input="closet-q" style="width:200px">
          <select data-input="closet-status" style="width:auto">${[['all', '全部狀態'], ['clean', '可穿'], ['laundry', '洗衣籃'], ['fav', '我的最愛']].map(([k, n]) => `<option value="${k}" ${ui.closetStatus === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
          <select data-input="closet-sort" style="width:auto">${[['recent', '最近新增'], ['most', '最常穿'], ['least', '最少穿'], ['price', '價格高到低'], ['color', '依顏色']].map(([k, n]) => `<option value="${k}" ${ui.closetSort === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
        </div>
        ${list.length ? `<div class="closet-grid">${list.map(it => this.closetCard(it)).join('')}</div>` : `<div class="empty card"><div class="big">👚</div>這裡還沒有衣物。<br><br><button class="btn primary" data-action="new-item">${icon('camera')}上傳第一件衣服</button></div>`}`;
    },
    closetCard(it) {
      const cpw = it.price ? it.price / Math.max(1, it.wearCount) : 0;
      const ds = R.daysSince(it.lastWorn);
      return `<div class="closet-card">
        <div class="th" data-action="edit-item" data-id="${it.id}">${this.thumb(it)}<button class="fav ${it.favorite ? 'on' : ''}" data-action="fav" data-id="${it.id}" title="我的最愛">${it.favorite ? '♥' : '♡'}</button></div>
        <div class="body">
          <div class="nm">${esc(it.name)}</div>
          <div class="row" style="gap:6px"><span class="dot" style="background:${it.color}"></span><span class="small muted">${C.nameOf(it.color)} · ${esc((G.T[it.type] || {}).name || '')}</span></div>
          <div class="row" style="gap:5px">${it.status === 'laundry' ? '<span class="tag laundry">洗衣籃</span>' : ''}${it.image ? '<span class="tag">📷 照片</span>' : ''}${G.genderOf(it) !== 'unisex' ? `<span class="tag">${G.GENDERS[G.genderOf(it)]}</span>` : ''}<span class="tag">穿過 ${it.wearCount} 次</span>${ds >= 60 ? '<span class="tag warn">閒置</span>' : ''}</div>
          ${cpw ? `<div class="tiny">每次穿著成本 ${money(cpw)}</div>` : ''}
          <div class="acts"><button class="btn sm" data-action="try-item" data-id="${it.id}">試穿</button><button class="btn sm ghost" data-action="edit-item" data-id="${it.id}">編輯</button><button class="btn sm ghost" data-action="laundry" data-id="${it.id}" title="${it.status === 'laundry' ? '洗好了' : '放入洗衣籃'}">${it.status === 'laundry' ? '✓ 洗好' : '🧺'}</button></div>
        </div></div>`;
    },

    // ───── 衣物編輯器（含照片去背） ─────
    openEditor(id, opts = {}) {
      const base = id ? JSON.parse(JSON.stringify(this.map()[id])) : Store.makeItem(opts.type || 'tshirt', opts.color || '#8a8c90', { name: '', price: 0, wearCount: 0, lastWorn: null, purchased: today() });
      if (!id) Object.assign(base, opts.preset || {});
      this.editor = { draft: base, isNew: !id, mode: 'form', colorTouched: !!id, nameTouched: !!id, cut: null };
      this.renderEditor();
      if (opts.pickPhoto) setTimeout(() => this.pickFile(f => this.startCutout(f)), 50);
    },
    renderEditor() {
      const E = this.editor; if (!E) return;
      if (E.mode === 'cutout') return this.renderCutout();
      const d = E.draft, tpls = G.templatesOf(d.cat);
      const o = {}; o[G.slotOf(d)] = d.id;
      const pv = AV.render(this.S.body, o, { [d.id]: d });
      const chk = (arr, k) => (arr || []).includes(k) ? 'checked' : '';
      this.openModal(`<div class="modal-head"><h2>${E.isNew ? '新增衣物' : '編輯衣物'}</h2><button class="btn ghost" data-action="close-modal">✕</button></div>
      <div class="modal-body"><div class="editor">
        <div><div class="editor-preview" id="edPreview">${pv}</div><p class="tiny" style="text-align:center">即時預覽：衣服穿在你的人偶上</p></div>
        <div>
          <div class="section-title">照片（可選）</div>
          ${d.image ? `<div class="photo-prev"><div class="th canvas-wrap" style="min-height:0"><img src="${d.image}" alt=""></div><div class="grow"><div class="small"><b>已匯入照片</b></div><div class="tiny">主色自動辨識：<span class="dot" style="background:${d.color}"></span> ${C.nameOf(d.color)}</div></div><button class="btn sm" data-action="ed-photo">更換</button><button class="btn sm ghost danger" data-action="ed-photo-remove">移除</button></div>
            <div class="field" style="margin-top:12px"><label>試穿方式</label><div class="chips">${[['fit', '版型貼合（推薦）'], ['overlay', '原圖疊加']].map(([k, n]) => `<button class="chip ${d.fitMode === k ? 'on' : ''}" data-action="ed-set" data-k="fitMode" data-v="${k}">${n}</button>`).join('')}</div>
            <span class="tiny">${d.fitMode === 'fit' ? '把照片的布料與花色套進下方「版型」，會隨人偶身形自然變形，真的穿在身上。' : '直接把去背後的照片放在人偶身上，保留衣服原貌；可在試衣間的「微調」分頁調整位置與大小。'}</span></div>`
          : `<div class="drop" data-action="ed-photo" id="dropZone">${icon('camera')}<div><b>上傳或拍攝衣服照片</b></div><div class="tiny">建議平放在素色背景上拍攝，系統會自動去背與辨識顏色。<br>也可以不放照片，直接選版型與顏色建立。</div></div>`}
          <hr class="sep">
          <div class="grid2">
            <div class="field"><label>名稱</label><input type="text" value="${esc(d.name)}" placeholder="例如：白色牛津襯衫" data-input="ed" data-k="name"></div>
            <div class="field"><label>分類</label><select data-input="ed-cat">${Object.entries(G.CATEGORIES).map(([k, n]) => `<option value="${k}" ${d.cat === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
          </div>
          <div class="field"><label>版型</label><div class="chips">${tpls.map(t => `<button class="chip ${d.type === t.key ? 'on' : ''}" data-action="ed-type" data-v="${t.key}">${t.name}${t.g === 'women' ? '<span class="tiny"> ♀</span>' : t.g === 'men' ? '<span class="tiny"> ♂</span>' : ''}</button>`).join('')}</div></div>
          <div class="field"><label>適用</label><div class="chips">${Object.entries(G.GENDERS).map(([k, n]) => `<button class="chip ${G.genderOf(d) === k ? 'on' : ''}" data-action="ed-set" data-k="gender" data-v="${k}">${n}</button>`).join('')}</div><span class="tiny">穿搭推薦會依你的身形挑選「中性」與對應性別的款式。</span></div>
          <div class="field"><label>顏色</label><div class="row"><input type="color" value="${d.color}" data-input="ed-color"><div class="swatches">${C.NAMED.map(([n, c]) => `<button class="sw ${d.color === c ? 'on' : ''}" style="background:${c};width:22px;height:22px" title="${n}" data-action="ed-color" data-v="${c}"></button>`).join('')}</div></div></div>
          <div class="field"><label>花紋</label><div class="chips">${Object.entries(G.PATTERNS).map(([k, n]) => `<button class="chip ${d.pattern === k ? 'on' : ''}" data-action="ed-set" data-k="pattern" data-v="${k}">${n}</button>`).join('')}</div></div>
          <div class="grid2">
            <div class="field"><label>保暖度：${d.warmth}</label><input type="range" min="0" max="5" step="1" value="${d.warmth}" data-input="ed-num" data-k="warmth"><span class="tiny">0 最涼爽 → 5 最保暖</span></div>
            <div class="field"><label>正式度：${d.formality}</label><input type="range" min="0" max="5" step="1" value="${d.formality}" data-input="ed-num" data-k="formality"><span class="tiny">0 運動休閒 → 5 正式</span></div>
          </div>
          <div class="field"><label>適合場合</label><div class="row">${Object.entries(G.OCCASIONS).map(([k, n]) => `<label class="check"><input type="checkbox" ${chk(d.occasions, k)} data-input="ed-arr" data-k="occasions" data-v="${k}">${n}</label>`).join('')}</div></div>
          <div class="field"><label>適合季節</label><div class="row">${Object.entries(G.SEASONS).map(([k, n]) => `<label class="check"><input type="checkbox" ${chk(d.seasons, k)} data-input="ed-arr" data-k="seasons" data-v="${k}">${n}</label>`).join('')}</div></div>
          <div class="grid2">
            <div class="field"><label>價格（NT$）</label><input type="number" min="0" value="${d.price || ''}" data-input="ed-num" data-k="price"></div>
            <div class="field"><label>品牌</label><input type="text" value="${esc(d.brand)}" data-input="ed" data-k="brand"></div>
            <div class="field"><label>購買日期</label><input type="date" value="${esc(d.purchased || '')}" data-input="ed" data-k="purchased"></div>
            <div class="field"><label>已穿次數</label><input type="number" min="0" value="${d.wearCount || 0}" data-input="ed-num" data-k="wearCount"></div>
          </div>
          <div class="field"><label>備註</label><textarea rows="2" data-input="ed" data-k="note" placeholder="材質、洗滌方式、搭配心得…">${esc(d.note)}</textarea></div>
        </div></div></div>
      <div class="modal-foot">${E.isNew ? '' : `<button class="btn danger ghost" data-action="ed-delete">${icon('trash')}刪除</button><span class="grow"></span>`}<button class="btn" data-action="close-modal">取消</button><button class="btn primary" data-action="ed-save">${E.isNew ? '加入衣櫥' : '儲存變更'}</button></div>`);
    },
    refreshEditorPreview() {
      const d = this.editor.draft; const o = {}; o[G.slotOf(d)] = d.id;
      const el = $('#edPreview'); if (el) el.innerHTML = AV.render(this.S.body, o, { [d.id]: d });
    },
    autoName() {
      const E = this.editor; if (!E || E.nameTouched) return;
      E.draft.name = C.nameOf(E.draft.color) + (G.T[E.draft.type] || {}).name.replace(/\s/g, '');
    },
    pickFile(cb) {
      const inp = $('#fileInput'); inp.value = '';
      inp.onchange = () => { if (inp.files[0]) cb(inp.files[0]); };
      inp.click();
    },
    async startCutout(file) {
      try {
        const img = await IM.loadImage(file);
        const cut = new IM.Cutout(img).auto(30);
        Object.assign(this.editor, { mode: 'cutout', cut, tol: 30, brush: 'erase', size: 18 });
        this.renderEditor();
      } catch (e) { this.toast('無法讀取這張圖片，請換一張試試'); }
    },
    renderCutout() {
      const E = this.editor;
      this.openModal(`<div class="modal-head"><h2>去背與修邊</h2><button class="btn ghost" data-action="cut-cancel">✕</button></div>
      <div class="modal-body"><div class="cutout">
        <div class="canvas-wrap"><canvas id="cutCanvas"></canvas></div>
        <div>
          <div class="section-title">自動去背</div>
          <div class="field"><label>背景容許度：<span id="tolOut">${E.tol}</span></label><input type="range" min="0" max="100" value="${E.tol}" data-input="cut-tol"><span class="tiny">背景沒有去乾淨就調高；衣服被吃掉就調低。</span></div>
          <div class="row"><button class="btn sm" data-action="cut-auto">重新去背</button><button class="btn sm ghost" data-action="cut-keep">保留原圖</button></div>
          <div class="section-title">手動修邊</div>
          <div class="chips">${[['erase', '橡皮擦'], ['restore', '還原筆']].map(([k, n]) => `<button class="chip ${E.brush === k ? 'on' : ''}" data-action="cut-brush" data-v="${k}">${n}</button>`).join('')}</div>
          <div class="field" style="margin-top:10px"><label>筆刷大小</label><input type="range" min="4" max="60" value="${E.size}" data-input="cut-size"></div>
          <button class="btn sm" data-action="cut-undo">↶ 復原上一步</button>
          <p class="tiny" style="margin-top:14px">在圖片上按住拖曳即可擦除多餘背景，或用還原筆補回被誤刪的部分。</p>
        </div></div></div>
      <div class="modal-foot"><button class="btn" data-action="cut-cancel">返回</button><button class="btn primary" data-action="cut-apply">完成去背</button></div>`);
      const cv = $('#cutCanvas'); E.cut.drawTo(cv);
      let drawing = false;
      const pos = ev => { const r = cv.getBoundingClientRect(); return [(ev.clientX - r.left) * cv.width / r.width, (ev.clientY - r.top) * cv.height / r.height, cv.width / r.width]; };
      cv.onpointerdown = ev => { drawing = true; cv.setPointerCapture(ev.pointerId); E.cut.snapshot(); const [x, y, k] = pos(ev); E.cut.brush(x, y, E.size * k, E.brush === 'erase'); E.cut.drawTo(cv); };
      cv.onpointermove = ev => { if (!drawing) return; const [x, y, k] = pos(ev); E.cut.brush(x, y, E.size * k, E.brush === 'erase'); E.cut.drawTo(cv); };
      cv.onpointerup = cv.onpointercancel = () => { drawing = false; };
    },

    // ═════════════ 穿搭建議 ═════════════
    async loadWeather(useGeo) {
      this.ui.weatherErr = null; this.ui.weatherLoading = true;
      if (this.page === 'suggest') this.render();
      try { this.ui.weather = useGeo ? await W.byGeo() : await W.byCity(this.S.settings.city); if (useGeo) this.ui.weather.geo = true; }
      catch (e) { this.ui.weatherErr = useGeo ? '無法取得定位，請改選城市' : '目前無法取得天氣（可能離線），請手動設定溫度'; }
      this.ui.weatherLoading = false;
      if (this.page === 'suggest') this.render();
    },
    page_suggest() {
      const ui = this.ui, w = ui.weather, S = this.S;
      if (!ui.suggestions) this.makeSuggestions();
      const t = this.ctxTemp(), rain = this.ctxRain();
      const city = W.CITIES[S.settings.city];
      const wcard = `<div class="card pad">
        <div class="row" style="margin-bottom:12px"><b>今日天氣</b><span class="grow"></span>
          <select data-input="city" style="width:auto">${Object.entries(W.CITIES).map(([k, v]) => `<option value="${k}" ${S.settings.city === k ? 'selected' : ''}>${v[0]}</option>`).join('')}</select>
          <button class="btn sm" data-action="geo" title="使用目前位置">${icon('loc')}定位</button><button class="btn sm ghost" data-action="weather-refresh" title="重新整理">${icon('refresh')}</button></div>
        ${ui.weatherLoading ? '<div class="muted"><span class="loading"></span> 取得天氣中…</div>' : w ? `<div class="weather"><div class="row" style="gap:14px"><span class="icon">${w.icon}</span><div><div class="temp">${Math.round(w.temp)}°</div><div class="small muted">體感 ${Math.round(w.feels)}°</div></div></div>
          <div><b>${w.geo ? '目前位置' : city[0]}・${w.desc}</b><div class="small muted">今日 ${Math.round(w.tmin)}° – ${Math.round(w.tmax)}° · 降雨機率 ${w.rainProb}% · 濕度 ${w.humidity}%</div>${w.rain ? '<div class="small" style="color:#2f5677">☔ 今天可能下雨，推薦會避開怕水的鞋款</div>' : ''}</div></div>
          <div class="week">${w.week.map(d => `<div><div class="tiny">${'日一二三四五六'[new Date(d.date).getDay()]}</div><div>${d.icon}</div><div>${Math.round(d.tmax)}°<span class="tiny"> ${Math.round(d.tmin)}°</span></div></div>`).join('')}</div>`
          : `<div class="banner warn" style="margin:0">${esc(ui.weatherErr || '尚未取得天氣')}</div>`}
        <hr class="sep">
        <div class="row"><label class="label" style="width:84px">手動溫度</label><input type="range" min="-5" max="38" value="${Math.round(t)}" data-input="manual-temp" class="grow"><b id="mtOut" style="width:44px;text-align:right">${Math.round(t)}°C</b></div>
        <div class="row" style="margin-top:8px"><label class="check"><span class="toggle"><input type="checkbox" ${rain ? 'checked' : ''} data-input="rain"><span></span></span> 會下雨</label>${ui.manualTemp != null ? '<button class="btn sm ghost" data-action="manual-off">改回實際天氣</button>' : ''}</div>
      </div>`;
      const occ = `<div class="card pad"><b>今天要去哪裡？</b><div class="chips" style="margin:12px 0 16px">${Object.entries(G.OCCASIONS).map(([k, n]) => `<button class="chip ${ui.occasion === k ? 'on' : ''}" data-action="occasion" data-v="${k}">${n}</button>`).join('')}</div>
        <div class="row"><button class="btn primary" data-action="reshuffle">${icon('suggest')}換一批推薦</button><button class="btn" data-action="week-plan">${icon('cal')}規劃一週穿搭</button></div>
        <p class="tiny" style="margin-top:14px">推薦依據：氣溫保暖度、場合正式度、配色和諧（中性色＋重點色、同色系、互補色）、雨天鞋款、避免連續重複穿、讓閒置衣物重新上場；洗衣籃中的衣服不會被推薦。</p></div>`;
      const res = ui.suggestions || [];
      const cards = res.length ? `<div class="sugg-grid">${res.map((r, i) => `<div class="card sugg">
          <div class="stage-mini"><span class="rank">推薦 ${i + 1}</span>${this.avatar(r.outfit)}</div>
          <div class="body"><ul class="reasons">${r.reasons.map(x => `<li>${esc(x)}</li>`).join('')}${r.warns.map(x => `<li class="w">${esc(x)}</li>`).join('')}</ul>
          <div class="row" style="margin-top:auto"><button class="btn sm primary" data-action="sugg-try" data-i="${i}">試穿</button><button class="btn sm" data-action="sugg-wear" data-i="${i}">今天就穿這套</button><button class="btn sm ghost" data-action="sugg-save" data-i="${i}">${icon('save')}</button></div></div></div>`).join('')}</div>`
        : `<div class="empty card"><div class="big">🤔</div>衣櫥裡的衣物還不夠組成一套穿搭（至少需要上衣＋下身，或一件洋裝）。<br><br><button class="btn primary" data-action="new-item">新增衣物</button></div>`;
      const week = ui.week ? `<div class="card pad" style="margin-top:18px"><div class="row" style="margin-bottom:12px"><h3>一週穿搭規劃</h3><span class="tiny">依未來 7 天天氣、平日上班 / 假日休閒自動安排，同一件不連續穿</span><span class="grow"></span><button class="btn sm ghost" data-action="week-close">收起</button></div>
        <div class="mini-row">${ui.week.map(d => `<div class="mini"><b>${d.label}</b><div class="tiny">${d.icon} ${Math.round(d.tmin)}–${Math.round(d.tmax)}°</div>${d.outfit ? this.avatar(d.outfit) : '<div class="tiny" style="height:190px">—</div>'}<div class="tiny">${G.OCCASIONS[d.occ]}</div></div>`).join('')}</div></div>` : '';
      return `${this.head('Daily Styling', '穿搭建議', '依照今天的天氣與行程，從你的衣櫥挑出最適合的組合。')}
        <div class="stats-grid" style="margin-bottom:18px">${wcard}${occ}</div>${cards}${week}`;
    },
    makeSuggestions() {
      this.ui.suggestions = R.suggest(this.S.items, Object.assign({ temp: this.ctxTemp(), rain: this.ctxRain(), occasion: this.ui.occasion, count: 3, seed: this.ui.seed, must: this.ui.must }, this.fig()));
      this.ui.must = null;
    },
    makeWeek() {
      const w = this.ui.weather;
      const base = new Date();
      const days = w ? w.week : Array.from({ length: 7 }, (_, i) => ({ date: Store.dayStr(+base + i * 864e5), tmax: this.ctxTemp() + 3, tmin: this.ctxTemp() - 3, rain: 0, icon: '·' }));
      const items = this.S.items.map(x => Object.assign({}, x));
      const out = [];
      days.forEach((d, i) => {
        const dt = new Date(d.date), wd = dt.getDay();
        const occ = wd === 0 || wd === 6 ? 'casual' : 'work';
        const r = R.suggest(items, Object.assign({ temp: d.tmax * 0.6 + d.tmin * 0.4, rain: d.rain >= 50, occasion: occ, count: 1, seed: i * 17 + this.ui.seed }, this.fig()))[0];
        if (r) Object.entries(r.outfit).forEach(([k, id]) => { const it = items.find(x => x.id === id); if (it && k !== 'tucked') it.lastWorn = today(); });
        out.push({ label: i === 0 ? '今天' : `${dt.getMonth() + 1}/${dt.getDate()} 週${'日一二三四五六'[wd]}`, icon: d.icon, tmin: d.tmin, tmax: d.tmax, occ, outfit: r && r.outfit });
        // 兩天前穿過的衣物恢復可用
        if (i >= 2 && out[i - 2].outfit) Object.entries(out[i - 2].outfit).forEach(([k, id]) => { const it = items.find(x => x.id === id); if (it && k !== 'tucked') it.lastWorn = Store.daysAgo(5); });
      });
      this.ui.week = out;
    },

    // ═════════════ 穿搭日記 ═════════════
    page_diary() {
      const ui = this.ui, S = this.S;
      const y = ui.calY, m = ui.calM, first = new Date(y, m, 1);
      const start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7));
      const cells = [];
      for (let i = 0; i < 42; i++) {
        const d = new Date(start); d.setDate(start.getDate() + i);
        const ds = Store.dayStr(d), log = S.logs[ds];
        cells.push(`<div class="d ${d.getMonth() !== m ? 'out' : ''} ${ds === today() ? 'today' : ''}" data-action="day" data-d="${ds}"><span class="n">${d.getDate()}</span>${log ? this.avatar(log.outfit, { viewBox: '20 -10 360 840' }) : ''}</div>`);
      }
      const monthLogs = Object.keys(S.logs).filter(k => k.startsWith(`${y}-${String(m + 1).padStart(2, '0')}`)).length;
      const outs = S.outfits.slice().reverse();
      return `${this.head('Outfit Diary', '穿搭日記', '記錄每天穿了什麼，避免重複、也能回顧自己的風格。點選日期即可記錄。')}
      <div class="two-col">
        <div class="card pad">
          <div class="row" style="margin-bottom:14px"><button class="btn sm" data-action="cal-prev">‹</button><h2 style="min-width:140px;text-align:center">${y} 年 ${m + 1} 月</h2><button class="btn sm" data-action="cal-next">›</button><span class="grow"></span><span class="small muted">本月已記錄 ${monthLogs} 天</span><button class="btn sm" data-action="cal-today">今天</button></div>
          <div class="cal-head">${'一二三四五六日'.split('').map(c => `<div>${c}</div>`).join('')}</div>
          <div class="cal">${cells.join('')}</div>
        </div>
        <div class="card pad"><div class="row" style="margin-bottom:12px"><h3>已儲存的穿搭</h3><span class="grow"></span><span class="tiny">${outs.length} 套</span></div>
          ${outs.length ? `<div class="outfit-list">${outs.map(o => `<div class="outfit-row">${this.avatar(o.outfit)}<div><b>${esc(o.name)}</b><div class="tiny">${new Date(o.created).toLocaleDateString('zh-TW')}</div>
            <div class="row" style="gap:4px;margin-top:6px"><button class="btn sm" data-action="outfit-try" data-id="${o.id}">試穿</button><button class="btn sm ghost" data-action="outfit-log" data-id="${o.id}">今天穿</button><button class="btn sm ghost danger" data-action="outfit-del" data-id="${o.id}">${icon('trash')}</button></div></div></div>`).join('')}</div>`
          : '<div class="empty small">在試衣間按「儲存穿搭」，喜歡的組合就會出現在這裡。</div>'}
        </div>
      </div>`;
    },
    openDay(ds) {
      const log = this.S.logs[ds], S = this.S;
      const d = new Date(ds);
      this.openModal(`<div class="modal-head"><h2>${d.getMonth() + 1} 月 ${d.getDate()} 日 週${'日一二三四五六'[d.getDay()]}</h2><button class="btn ghost" data-action="close-modal">✕</button></div>
        <div class="modal-body"><div class="editor" style="grid-template-columns:220px 1fr">
          <div class="editor-preview" style="height:420px;position:static">${log ? this.avatar(log.outfit) : '<div class="empty" style="padding-top:150px">尚未記錄</div>'}</div>
          <div>
            ${log ? `<div class="section-title">穿了這些</div><div class="chips" style="margin-bottom:14px">${Object.entries(log.outfit).filter(([k]) => k !== 'tucked').map(([, id]) => this.map()[id]).filter(Boolean).map(it => `<span class="chip"><span class="dot" style="background:${it.color}"></span> ${esc(it.name)}</span>`).join('')}</div>` : ''}
            <div class="field"><label>心情筆記</label><textarea rows="3" id="dayNote" placeholder="今天的場合、天氣、別人的稱讚…">${esc(log ? log.note : '')}</textarea></div>
            <div class="section-title">記錄方式</div>
            <div class="row" style="margin-bottom:10px"><button class="btn primary" data-action="day-log-current" data-d="${ds}">使用試衣間目前的穿搭</button></div>
            ${S.outfits.length ? `<div class="row"><select id="dayOutfit" style="width:auto;flex:1">${S.outfits.map(o => `<option value="${o.id}">${esc(o.name)}</option>`).join('')}</select><button class="btn" data-action="day-log-saved" data-d="${ds}">使用已儲存穿搭</button></div>` : ''}
          </div></div></div>
        <div class="modal-foot">${log ? `<button class="btn ghost danger" data-action="day-del" data-d="${ds}">刪除紀錄</button><button class="btn" data-action="day-open" data-d="${ds}">在試衣間打開</button><span class="grow"></span><button class="btn primary" data-action="day-note" data-d="${ds}">儲存筆記</button>` : '<button class="btn" data-action="close-modal">關閉</button>'}</div>`);
    },

    // ═════════════ 衣櫥分析 ═════════════
    page_stats() {
      const S = this.S, items = S.items;
      if (!items.length) return this.head('Insights', '衣櫥分析', '') + '<div class="empty card">衣櫥還是空的，新增衣物後就能看到分析。</div>';
      const total = items.reduce((a, i) => a + (i.price || 0), 0);
      const wears = items.reduce((a, i) => a + (i.wearCount || 0), 0);
      const used30 = items.filter(i => R.daysSince(i.lastWorn) <= 30).length;
      const idle = items.filter(i => !i.wearCount || R.daysSince(i.lastWorn) >= 60).sort((a, b) => R.daysSince(b.lastWorn) - R.daysSince(a.lastWorn));
      const bestValue = items.filter(i => i.price && i.wearCount).sort((a, b) => a.price / a.wearCount - b.price / b.wearCount).slice(0, 5);
      const most = items.slice().sort((a, b) => b.wearCount - a.wearCount).slice(0, 5);
      const catCounts = Object.entries(G.CATEGORIES).map(([k, n]) => [n, items.filter(i => i.cat === k).length]);
      const maxC = Math.max(...catCounts.map(c => c[1]), 1);
      const colorGroups = {};
      items.forEach(i => { const n = C.nameOf(i.color); colorGroups[n] = colorGroups[n] || { n, c: C.NAMED.find(x => x[0] === n)[1], k: 0 }; colorGroups[n].k++; });
      const cg = Object.values(colorGroups).sort((a, b) => b.k - a.k);
      const neutralShare = Math.round(items.filter(i => C.isNeutral(i.color)).length / items.length * 100);
      const row = (it, right) => `<div class="lr"><div class="th">${this.thumb(it)}</div><div><b class="small">${esc(it.name)}</b><div class="tiny">${right[0]}</div></div><div>${right[1] || ''}</div></div>`;
      return `${this.head('Insights', '衣櫥分析', '看見真正常穿的衣服、算出每次穿著成本，找出閒置單品。')}
        <div class="kpis">
          <div class="card kpi"><div class="l">衣物總數</div><div class="v">${items.length}</div><div class="tiny">中性色占 ${neutralShare}%</div></div>
          <div class="card kpi"><div class="l">衣櫥總價值</div><div class="v">${money(total)}</div><div class="tiny">累計穿著 ${wears} 次</div></div>
          <div class="card kpi"><div class="l">平均每次穿著成本</div><div class="v">${money(wears ? total / wears : 0)}</div><div class="tiny">越常穿，越划算</div></div>
          <div class="card kpi"><div class="l">近 30 天衣櫥利用率</div><div class="v">${Math.round(used30 / items.length * 100)}%</div><div class="tiny">${used30} / ${items.length} 件有被穿到</div></div>
        </div>
        <div class="stats-grid">
          <div class="card pad"><h3>閒置警示</h3><p class="small muted" style="margin:4px 0 10px">超過 60 天沒穿或從沒穿過的衣物，可以試著重新搭配，或考慮捐贈、二手轉賣。</p>
            ${idle.length ? `<div class="list-rows">${idle.slice(0, 6).map(it => row(it, [it.wearCount ? `已 ${R.daysSince(it.lastWorn) === Infinity ? '很久' : R.daysSince(it.lastWorn) + ' 天'}沒穿` : '買來還沒穿過', `<button class="btn sm" data-action="restyle" data-id="${it.id}">幫我搭配</button>`])).join('')}</div>` : '<div class="banner good" style="margin:0">太棒了，衣櫥裡沒有閒置衣物！</div>'}
          </div>
          <div class="card pad"><h3>最划算單品</h3><p class="small muted" style="margin:4px 0 10px">每次穿著成本 = 價格 ÷ 穿著次數</p>
            ${bestValue.length ? `<div class="list-rows">${bestValue.map(it => row(it, [`${money(it.price)} · 穿 ${it.wearCount} 次`, `<b>${money(it.price / it.wearCount)}</b><span class="tiny"> / 次</span>`])).join('')}</div>` : '<div class="muted small">填寫價格後即可計算。</div>'}
          </div>
          <div class="card pad"><h3>各分類件數</h3><div class="bars" style="margin-top:14px">${catCounts.map(([n, k]) => `<div class="bar" title="${n}：${k} 件"><span>${n}</span><div class="track"><div class="fill" style="width:${k / maxC * 100}%"></div></div><span class="num">${k}</span></div>`).join('')}</div></div>
          <div class="card pad"><h3>衣櫥色彩分布</h3><div class="palette-strip" style="margin:14px 0 10px">${cg.map(g => `<div style="flex:${g.k};background:${g.c}" title="${g.n}：${g.k} 件"></div>`).join('')}</div>
            <div class="row" style="gap:12px">${cg.slice(0, 8).map(g => `<span class="small"><span class="dot" style="background:${g.c}"></span> ${g.n} ${g.k}</span>`).join('')}</div>
            <p class="small muted" style="margin-top:12px">${neutralShare >= 55 ? '中性色比例高，單品之間很好互相搭配。' : '彩色單品偏多，建議補充黑、白、灰、米、丹寧等百搭色，讓搭配組合變多。'}</p></div>
          <div class="card pad"><h3>最常穿 Top 5</h3><div class="list-rows" style="margin-top:6px">${most.map(it => row(it, [`${C.nameOf(it.color)} · ${esc((G.T[it.type] || {}).name || '')}`, `<b>${it.wearCount}</b><span class="tiny"> 次</span>`])).join('')}</div></div>
          <div class="card pad"><h3>洗衣與保養</h3><p class="small muted" style="margin:4px 0 12px">把穿過的衣服放進洗衣籃，推薦時就不會選到還沒洗的衣服。</p>
            <div class="bars">${[['可穿', items.filter(i => i.status !== 'laundry').length], ['洗衣籃', items.filter(i => i.status === 'laundry').length]].map(([n, k]) => `<div class="bar"><span>${n}</span><div class="track"><div class="fill" style="width:${k / items.length * 100}%"></div></div><span class="num">${k}</span></div>`).join('')}</div>
            <label class="check" style="margin-top:14px"><span class="toggle"><input type="checkbox" ${S.settings.autoLaundry ? 'checked' : ''} data-input="auto-laundry"><span></span></span> 記錄穿搭後，自動把上衣與下身放入洗衣籃</label></div>
        </div>`;
    },

    // ═════════════ 旅行打包 ═════════════
    page_travel() {
      const t = this.ui.travel, r = this.ui.travelResult, map = this.map();
      const form = `<div class="card pad">
        <div class="field"><label>目的地</label><div class="row"><select data-input="tr" data-k="city" class="grow" style="width:auto">${Object.entries(W.CITIES).map(([k, v]) => `<option value="${k}" ${t.city === k ? 'selected' : ''}>${v[0]}</option>`).join('')}</select><button class="btn sm" data-action="tr-forecast">帶入天氣預報</button></div></div>
        <div class="field"><label>天數：<span id="trDays">${t.days}</span> 天</label><input type="range" min="1" max="14" value="${t.days}" data-input="tr-num" data-k="days"></div>
        <div class="grid2"><div class="field"><label>最低溫 °C</label><input type="number" value="${t.tmin}" data-input="tr-num" data-k="tmin"></div><div class="field"><label>最高溫 °C</label><input type="number" value="${t.tmax}" data-input="tr-num" data-k="tmax"></div></div>
        <div class="field"><label>行程類型（可複選）</label><div class="chips">${Object.entries(G.OCCASIONS).map(([k, n]) => `<button class="chip ${t.occasions.includes(k) ? 'on' : ''}" data-action="tr-occ" data-v="${k}">${n}</button>`).join('')}</div></div>
        <label class="check" style="margin-bottom:16px"><span class="toggle"><input type="checkbox" ${t.rain ? 'checked' : ''} data-input="tr-rain"><span></span></span> 可能下雨</label>
        <button class="btn primary" style="width:100%" data-action="tr-go">${icon('travel')}產生打包清單</button>
        <p class="tiny" style="margin-top:12px">系統會挑出「最少件數、能互相搭配最多套」的膠囊衣櫥，行李更輕。</p></div>`;
      let out = `<div class="empty card"><div class="big">🧳</div>輸入旅行資訊，產生專屬的膠囊衣櫥與每日穿搭。</div>`;
      if (r) {
        const ess = ['證件 / 護照', '手機充電器、行動電源', '盥洗用品', `內衣褲 ×${t.days}`, `襪子 ×${t.days}`, '睡衣', '常備藥品'];
        if (t.rain) ess.push('摺疊傘'); if (t.tmin < 12) ess.push('發熱衣', '手套'); if (t.tmax > 27) ess.push('防曬乳', '太陽眼鏡');
        out = `<div class="banner good"><span>✓ 只要帶 <b>${r.capsule.length}</b> 件衣物，就能組出至少 <b>${r.combos}</b> 種上下身搭配。</span></div>
          <div class="card pad" style="margin-bottom:16px"><div class="row" style="margin-bottom:10px"><h3>衣物清單</h3><span class="tiny">點一下標記為已打包</span></div>
          <div class="pack-list">${r.capsule.map(it => `<div class="pack-item ${this.ui.packed[it.id] ? 'done' : ''}" data-action="pack" data-id="${it.id}"><div class="th">${this.thumb(it)}</div><div><div class="small"><b>${esc(it.name)}</b></div><div class="tiny">${G.CATEGORIES[it.cat]}</div></div></div>`).join('')}
          ${ess.map(e => `<div class="pack-item ${this.ui.packed[e] ? 'done' : ''}" data-action="pack" data-id="${esc(e)}"><div class="th">✔︎</div><div class="small">${esc(e)}</div></div>`).join('')}</div></div>
          <div class="card pad"><h3 style="margin-bottom:12px">每日穿搭</h3><div class="mini-row">${r.plan.map(p => `<div class="mini"><b>第 ${p.day} 天</b><div class="tiny">${G.OCCASIONS[p.occasion]}</div>${this.avatar(p.outfit)}</div>`).join('')}</div></div>`;
      }
      void map;
      return `${this.head('Travel Packing', '旅行打包', '依目的地天氣與行程，從衣櫥挑出可以互相搭配的膠囊衣櫥。')}<div class="travel">${form}<div>${out}</div></div>`;
    },

    // ═════════════ 購前檢查 ═════════════
    page_shop() {
      const s = this.ui.shop, r = this.ui.shopResult;
      const tpls = G.templatesOf(s.cat);
      const form = `<div class="card pad">
        ${s.image ? `<div class="photo-prev" style="margin-bottom:12px"><div class="th canvas-wrap" style="min-height:0"><img src="${s.image}" alt=""></div><div class="grow small">已匯入商品照片<br><span class="tiny">主色：${C.nameOf(s.color)}</span></div><button class="btn sm ghost" data-action="shop-photo-rm">移除</button></div>`
          : `<div class="drop" data-action="shop-photo" style="margin-bottom:14px">${icon('camera')}<div><b>上傳商品照片（可選）</b></div><div class="tiny">網拍截圖或店內拍照都可以，會自動去背與辨識顏色</div></div>`}
        <div class="field"><label>分類</label><select data-input="shop-cat">${Object.entries(G.CATEGORIES).map(([k, n]) => `<option value="${k}" ${s.cat === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
        <div class="field"><label>版型</label><div class="chips">${tpls.map(t => `<button class="chip ${s.type === t.key ? 'on' : ''}" data-action="shop-type" data-v="${t.key}">${t.name}</button>`).join('')}</div></div>
        <div class="field"><label>顏色</label><div class="row"><input type="color" value="${s.color}" data-input="shop-color"><span class="small">${C.nameOf(s.color)}</span></div></div>
        <div class="field"><label>花紋</label><select data-input="shop-pattern">${Object.entries(G.PATTERNS).map(([k, n]) => `<option value="${k}" ${s.pattern === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
        <div class="field"><label>價格（NT$）</label><input type="number" value="${s.price}" data-input="shop-price"></div>
        <button class="btn primary" style="width:100%" data-action="shop-go">分析這件值不值得買</button></div>`;
      let out = `<div class="empty card"><div class="big">🛍️</div>逛街看到喜歡的衣服？先輸入資訊，看看衣櫥裡是不是已經有類似的、能搭配幾件。</div>`;
      if (r) {
        const lvl = r.level === 'good' ? 'good' : r.level === 'ok' ? '' : 'warn';
        out = `<div class="banner ${lvl}"><b>${esc(r.verdict)}</b></div>
          <div class="two-col" style="grid-template-columns:260px 1fr">
            <div class="card"><div class="stage-mini" style="height:440px;background:radial-gradient(120% 70% at 50% 20%,#fffdf9,#efe7dc);border-radius:14px">${r.preview}</div><p class="tiny" style="text-align:center">用你的衣櫥搭配這件的樣子</p></div>
            <div class="card pad">
              <div class="kpis" style="grid-template-columns:repeat(3,1fr);margin-bottom:12px">
                <div><div class="tiny">顏色相近的同類單品</div><div class="kpi" style="padding:0"><span class="v">${r.similar.length}</span> 件</div></div>
                <div><div class="tiny">可搭配的既有單品</div><div class="kpi" style="padding:0"><span class="v">${r.good.length}</span> 件</div></div>
                <div><div class="tiny">預估每次穿著成本</div><div class="kpi" style="padding:0"><span class="v" style="font-size:22px">${r.cpw ? money(r.cpw) : '—'}</span></div></div>
              </div>
              ${r.similar.length ? `<div class="section-title">你已經有的相似單品</div><div class="list-rows">${r.similar.slice(0, 4).map(x => `<div class="lr"><div class="th">${this.thumb(x.it)}</div><div class="small"><b>${esc(x.it.name)}</b><div class="tiny">${x.same ? '版型幾乎一樣' : '顏色相近'} · 穿過 ${x.it.wearCount} 次</div></div><div></div></div>`).join('')}</div>` : ''}
              ${r.good.length ? `<div class="section-title">可以一起穿</div><div class="row" style="gap:6px">${r.good.slice(0, 10).map(it => `<span class="chip"><span class="dot" style="background:${it.color}"></span> ${esc(it.name)}</span>`).join('')}</div>` : ''}
              <p class="tiny" style="margin-top:12px">每次穿著成本以你衣櫥中同類衣物的平均穿著次數（${r.avgWear.toFixed(1)} 次）估算。</p>
              <button class="btn" data-action="shop-add" style="margin-top:6px">${icon('plus')}已購買，加入衣櫥</button>
            </div></div>`;
      }
      return `${this.head('Smart Shopping', '購前檢查', '避免買到重複、買了不會穿的衣服。')}<div class="travel">${form}<div>${out}</div></div>`;
    },
    shopItem() {
      const s = this.ui.shop, t = G.T[s.type];
      return Object.assign(Store.makeItem(s.type, s.color, { name: s.name || (C.nameOf(s.color) + t.name.replace(/\s/g, '')), pattern: s.pattern, price: +s.price || 0, image: s.image, fitMode: 'fit' }), { id: '__cand' });
    },

    // ═════════════ 設定 ═════════════
    page_settings() {
      const S = this.S;
      const size = new Blob([JSON.stringify(S)]).size;
      return `${this.head('Settings', '設定與備份', '')}
        <div class="stats-grid">
          <div class="card pad"><h3>資料備份</h3><p class="small muted">所有衣物、照片與紀錄都只存在這台電腦的瀏覽器中（${Store.mode === 'idb' ? 'IndexedDB' : Store.mode === 'ls' ? 'localStorage' : '⚠️ 目前瀏覽器不允許儲存，關閉後資料會消失，請匯出備份'}，目前約 ${(size / 1024 / 1024).toFixed(2)} MB）。換電腦或清除瀏覽器資料前，請先匯出備份。</p>
            <div class="row"><button class="btn primary" data-action="export">${icon('dl')}匯出備份（JSON）</button><button class="btn" data-action="import">匯入備份</button></div></div>
          <div class="card pad"><h3>重新開始</h3><p class="small muted">${S.sample ? '目前使用的是範例衣櫥。' : ''}清空後即可從零開始建立自己的衣櫥；人偶外觀設定會保留。</p>
            <div class="row"><button class="btn danger" data-action="reset-empty">清空衣櫥，從零開始</button><button class="btn ghost" data-action="reset-sample">還原${S.body.figure === 'male' ? '男' : '女'}生範例衣櫥</button></div></div>
          <div class="card pad"><h3>個人資料與身形</h3><p class="small muted">${S.profile && S.profile.name ? `暱稱：${esc(S.profile.name)}<br>` : ''}${S.body.figure === 'male' ? '男性' : '女性'} · ${S.body.height} cm · 肩 ${this.toCm(S.body, 'shoulder')} / 胸 ${this.toCm(S.body, 'bust')} / 腰 ${this.toCm(S.body, 'waist')} / 臀 ${this.toCm(S.body, 'hip')} cm</p>
            <div class="row"><button class="btn" data-action="edit-body">📏 重新填寫身形資料</button><button class="btn ghost" data-action="rerun-onb">重新執行首次設定</button></div></div>
          <div class="card pad"><h3>偏好</h3>
            <label class="check" style="margin:8px 0"><span class="toggle"><input type="checkbox" ${S.settings.autoLaundry ? 'checked' : ''} data-input="auto-laundry"><span></span></span> 記錄穿搭後自動放入洗衣籃</label><br>
            <label class="check" style="margin:8px 0"><span class="toggle"><input type="checkbox" ${S.settings.genderFilter !== false ? 'checked' : ''} data-input="gender-filter"><span></span></span> 穿搭推薦依性別挑選款式（${S.body.figure === 'male' ? '不推薦裙裝、洋裝、高跟鞋等女裝' : '不推薦領帶等男裝'}）</label>
            <div class="field" style="margin-top:12px"><label>預設天氣城市</label><select data-input="city">${Object.entries(W.CITIES).map(([k, v]) => `<option value="${k}" ${S.settings.city === k ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></div></div>
          <div class="card pad"><h3>關於 AVERA</h3><p class="small muted">AVERA 電子衣櫥 v1.0 — 純前端網頁應用，無需安裝、不需伺服器、資料不會上傳。<br>天氣資料來源：Open-Meteo（免金鑰開放 API）。<br>功能：寫實參數化人偶試穿、照片去背匯入、天氣 × 場合 × 配色推薦、一週穿搭規劃、穿搭日記、每次穿著成本分析、旅行膠囊衣櫥、購前重複檢查。</p></div>
        </div>`;
    },

    // ═════════════ 圖片下載 ═════════════
    downloadPNG() {
      const svg = this.avatar(this.S.current).replace('<svg ', '<svg width="900" height="1912" ');
      const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas'); c.width = 900; c.height = 1912;
        const x = c.getContext('2d');
        const g = x.createRadialGradient(450, 400, 50, 450, 700, 1300); g.addColorStop(0, '#fffdf9'); g.addColorStop(1, '#e7ddcf');
        x.fillStyle = g; x.fillRect(0, 0, 900, 1912); x.drawImage(img, 0, 0, 900, 1912);
        x.fillStyle = '#6b635a'; x.font = '28px serif'; x.fillText('AVERA · ' + today(), 36, 1880);
        URL.revokeObjectURL(url);
        c.toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `AVERA-穿搭-${today()}.png`; a.click(); });
      };
      img.src = url;
    },

    // ═════════════ 事件 ═════════════
    bind() {
      document.addEventListener('click', e => {
        const el = e.target.closest('[data-action]'); if (!el) return;
        const fn = this.actions[el.dataset.action]; if (fn) { e.preventDefault(); fn.call(this, el, e); }
      });
      document.addEventListener('input', e => {
        const el = e.target; const fn = el.dataset && this.inputs[el.dataset.input]; if (fn) fn.call(this, el, e);
      });
      document.addEventListener('change', e => {
        const el = e.target; const fn = el.dataset && this.changes[el.dataset.input]; if (fn) fn.call(this, el, e);
      });
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#modal').classList.contains('open') && !this.onb) this.closeModal(); });
      // 拖放照片
      document.addEventListener('dragover', e => { if (e.target.closest('.drop')) { e.preventDefault(); e.target.closest('.drop').classList.add('over'); } });
      document.addEventListener('dragleave', e => { const d = e.target.closest('.drop'); if (d) d.classList.remove('over'); });
      document.addEventListener('drop', e => {
        const d = e.target.closest('.drop'); if (!d) return; e.preventDefault();
        const f = e.dataTransfer.files[0]; if (!f || !f.type.startsWith('image/')) return;
        if (this.editor) this.startCutout(f); else this.shopPhoto(f);
      });
    },
    async shopPhoto(f) {
      const img = await IM.loadImage(f); const cut = new IM.Cutout(img).auto(32); const r = cut.export();
      Object.assign(this.ui.shop, { image: r.dataURL, color: r.color }); this.render();
    },

    actions: {
      go(el) { this.closeModal(); this.go(el.dataset.page); },
      'close-modal'() { if (this.onb) return; this.closeModal(); },
      // 試衣間
      wear(el) { this.wear(el.dataset.id); this.save(); this.refreshStage(); },
      unwear(el) { this.wear(el.dataset.id); this.save(); this.refreshStage(); },
      'fit-tab'(el) { this.ui.fitTab = el.dataset.tab; this.render(); },
      'fit-cat'(el) { this.ui.fitCat = el.dataset.cat; $('#fitPanel').innerHTML = this.fitPanel(); },
      'body-set'(el) {
        const b = this.S.body, k = el.dataset.k, v = el.dataset.v;
        if (k === 'figure' && b.figure !== v) {
          Object.assign(b, AV.FIGURE_DEFAULTS[v]);
          if (v === 'male' && b.height < 165) b.height = 173; if (v === 'female' && b.height > 176) b.height = 162;
          const cur = this.S.current, map = this.map();
          for (const [slot, id] of Object.entries(cur)) if (map[id] && !G.suits(map[id], v)) delete cur[slot];
          if (this.S.sample && this.S.sampleFigure !== v) this.toast(`可到「設定與備份」換成${v === 'male' ? '男' : '女'}生範例衣櫥`);
        }
        b[k] = v; if (k === 'figure') this.ui.suggestions = null; this.save(); $('#fitPanel').innerHTML = this.fitPanel(); this.refreshStage();
      },
      'toggle-tuck'() { this.S.current.tucked = !this.S.current.tucked; this.save(); this.refreshStage(); },
      'clear-outfit'() { this.S.current = {}; this.save(); this.refreshStage(); },
      'random-outfit'() {
        const r = R.suggest(this.S.items, Object.assign({ temp: this.ctxTemp(), rain: this.ctxRain(), occasion: this.ui.occasion, count: 5, seed: Date.now() % 100000 }, this.fig()));
        if (!r.length) return this.toast('衣物不足，無法搭配');
        this.S.current = JSON.parse(JSON.stringify(r[Math.floor(Math.random() * r.length)].outfit));
        this.save(); this.refreshStage(); this.toast(`已依 ${Math.round(this.ctxTemp())}°C、${G.OCCASIONS[this.ui.occasion]} 搭配一套`);
      },
      'save-outfit'() {
        const cur = this.S.current; if (!Object.keys(cur).some(k => k !== 'tucked' && cur[k])) return this.toast('先穿上衣服再儲存喔');
        this.openModal(`<div class="modal-head"><h2>儲存穿搭</h2></div><div class="modal-body"><div class="field"><label>穿搭名稱</label><input type="text" id="outfitName" value="我的穿搭 ${this.S.outfits.length + 1}"></div></div>
          <div class="modal-foot"><button class="btn" data-action="close-modal">取消</button><button class="btn primary" data-action="save-outfit-ok">儲存</button></div>`, 'narrow');
        setTimeout(() => $('#outfitName').select(), 30);
      },
      'save-outfit-ok'() {
        this.S.outfits.push({ id: Store.uid(), name: $('#outfitName').value.trim() || '我的穿搭', outfit: JSON.parse(JSON.stringify(this.S.current)), created: Date.now() });
        this.save(); this.closeModal(); this.toast('已儲存到穿搭日記');
      },
      'log-today'() {
        const cur = this.S.current; if (!Object.keys(cur).some(k => k !== 'tucked' && cur[k])) return this.toast('先穿上衣服再記錄喔');
        this.logOutfit(today(), cur); this.toast('已記錄為今天的穿搭，穿著次數 +1');
      },
      'download-png'() { this.downloadPNG(); },
      'fit-reset'(el) { this.map()[el.dataset.id].fit = { dx: 0, dy: 0, scale: 1 }; this.save(); $('#fitPanel').innerHTML = this.fitPanel(); this.refreshStage(); },
      'fit-mode'(el) { this.map()[el.dataset.id].fitMode = 'fit'; this.save(); $('#fitPanel').innerHTML = this.fitPanel(); this.refreshStage(); },
      // 衣櫥
      'new-item'() { this.openEditor(null, { pickPhoto: true }); },
      'new-item-template'() { this.openEditor(null); },
      'edit-item'(el, e) { if (e.target.closest('.fav')) return; this.openEditor(el.dataset.id); },
      'try-item'(el) { this.wear(el.dataset.id); if (!Object.values(this.S.current).includes(el.dataset.id)) this.wear(el.dataset.id); this.save(); this.go('fitting'); },
      fav(el) { const it = this.map()[el.dataset.id]; it.favorite = !it.favorite; this.save(); this.render(); },
      laundry(el) { const it = this.map()[el.dataset.id]; it.status = it.status === 'laundry' ? 'clean' : 'laundry'; this.save(); this.render(); },
      'laundry-done'() { this.S.items.forEach(i => i.status = 'clean'); this.save(); this.render(); this.toast('洗衣籃已清空，衣服都可以穿了'); },
      'closet-cat'(el) { this.ui.closetCat = el.dataset.cat; this.render(); },
      'closet-status'(el) { this.ui.closetStatus = el.dataset.s; this.render(); },
      // 編輯器
      'ed-photo'() { this.pickFile(f => this.startCutout(f)); },
      'ed-photo-remove'() { this.editor.draft.image = null; this.renderEditor(); },
      'ed-set'(el) { this.editor.draft[el.dataset.k] = el.dataset.v; this.renderEditor(); },
      'ed-type'(el) {
        const d = this.editor.draft, t = G.T[el.dataset.v];
        Object.assign(d, { type: el.dataset.v, warmth: t.warmth, formality: t.formality, occasions: t.occ.slice(), slot: t.slot, gender: t.g || 'unisex' });
        this.autoName(); this.renderEditor();
      },
      'ed-color'(el) { this.editor.draft.color = el.dataset.v; this.editor.colorTouched = true; this.autoName(); this.renderEditor(); },
      'ed-save'() {
        const E = this.editor, d = E.draft;
        if (!d.name.trim()) { this.autoName(); if (!d.name) d.name = '未命名衣物'; }
        if (E.isNew) this.S.items.push(d);
        else { const i = this.S.items.findIndex(x => x.id === d.id); this.S.items[i] = d; }
        this.save(); this.closeModal(); this.render(); this.toast(E.isNew ? `「${d.name}」已加入衣櫥` : '已儲存');
      },
      'ed-delete'() {
        const d = this.editor.draft;
        if (!confirm(`確定要刪除「${d.name}」嗎？`)) return;
        this.S.items = this.S.items.filter(x => x.id !== d.id);
        for (const k of Object.keys(this.S.current)) if (this.S.current[k] === d.id) delete this.S.current[k];
        this.save(); this.closeModal(); this.render(); this.toast('已刪除');
      },
      // 去背
      'cut-auto'() { const E = this.editor; E.cut.auto(E.tol); E.cut.drawTo($('#cutCanvas')); },
      'cut-keep'() { const E = this.editor; E.cut.keepAll(); E.cut.drawTo($('#cutCanvas')); },
      'cut-undo'() { const E = this.editor; E.cut.undo(); E.cut.drawTo($('#cutCanvas')); },
      'cut-brush'(el) { this.editor.brush = el.dataset.v; document.querySelectorAll('[data-action=cut-brush]').forEach(b => b.classList.toggle('on', b === el)); },
      'cut-cancel'() { this.editor.mode = 'form'; this.editor.cut = null; this.renderEditor(); },
      'cut-apply'() {
        const E = this.editor, r = E.cut.export();
        E.draft.image = r.dataURL; E.draft.fitMode = E.draft.fitMode || 'fit';
        if (!E.colorTouched) E.draft.color = r.color;
        E.mode = 'form'; E.cut = null; this.autoName(); this.renderEditor();
        this.toast(`去背完成，偵測到主色：${C.nameOf(r.color)}`);
      },
      // 推薦
      occasion(el) { this.ui.occasion = el.dataset.v; this.makeSuggestions(); this.render(); },
      reshuffle() { this.ui.seed++; this.makeSuggestions(); this.render(); },
      'week-plan'() { this.makeWeek(); this.render(); setTimeout(() => { const c = document.querySelector('.mini-row'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 60); },
      'week-close'() { this.ui.week = null; this.render(); },
      geo() { this.loadWeather(true).then(() => { this.makeSuggestions(); this.render(); }); },
      'weather-refresh'() { this.loadWeather().then(() => { this.makeSuggestions(); this.render(); }); },
      'manual-off'() { this.ui.manualTemp = null; this.makeSuggestions(); this.render(); },
      'sugg-try'(el) { this.S.current = JSON.parse(JSON.stringify(this.ui.suggestions[+el.dataset.i].outfit)); this.save(); this.go('fitting'); },
      'sugg-wear'(el) { const o = this.ui.suggestions[+el.dataset.i].outfit; this.S.current = JSON.parse(JSON.stringify(o)); this.logOutfit(today(), o); this.toast('已記錄為今天的穿搭'); },
      'sugg-save'(el) { this.S.outfits.push({ id: Store.uid(), name: `${G.OCCASIONS[this.ui.occasion]}穿搭 ${today().slice(5)}`, outfit: JSON.parse(JSON.stringify(this.ui.suggestions[+el.dataset.i].outfit)), created: Date.now() }); this.save(); this.toast('已儲存到穿搭日記'); },
      restyle(el) { this.ui.must = el.dataset.id; this.makeSuggestions(); this.page = 'suggest'; location.hash = 'suggest'; document.querySelectorAll('.nav button').forEach(b => b.classList.toggle('active', b.dataset.page === 'suggest')); this.render(); this.toast('已用這件閒置衣物為你搭配'); },
      // 日記
      day(el) { this.openDay(el.dataset.d); },
      'cal-prev'() { const u = this.ui; u.calM--; if (u.calM < 0) { u.calM = 11; u.calY--; } this.render(); },
      'cal-next'() { const u = this.ui; u.calM++; if (u.calM > 11) { u.calM = 0; u.calY++; } this.render(); },
      'cal-today'() { const d = new Date(); this.ui.calY = d.getFullYear(); this.ui.calM = d.getMonth(); this.render(); },
      'day-log-current'(el) {
        const cur = this.S.current; if (!Object.keys(cur).some(k => k !== 'tucked' && cur[k])) return this.toast('試衣間目前沒有穿搭');
        this.logOutfit(el.dataset.d, cur, $('#dayNote').value); this.closeModal(); this.render(); this.toast('已記錄');
      },
      'day-log-saved'(el) { const o = this.S.outfits.find(x => x.id === $('#dayOutfit').value); this.logOutfit(el.dataset.d, o.outfit, $('#dayNote').value); this.closeModal(); this.render(); this.toast('已記錄'); },
      'day-note'(el) { this.S.logs[el.dataset.d].note = $('#dayNote').value; this.save(); this.closeModal(); this.toast('筆記已儲存'); },
      'day-del'(el) {
        const log = this.S.logs[el.dataset.d], map = this.map();
        Object.entries(log.outfit).forEach(([k, id]) => { if (k !== 'tucked' && map[id]) map[id].wearCount = Math.max(0, map[id].wearCount - 1); });
        delete this.S.logs[el.dataset.d]; this.save(); this.closeModal(); this.render();
      },
      'day-open'(el) { this.S.current = JSON.parse(JSON.stringify(this.S.logs[el.dataset.d].outfit)); this.save(); this.closeModal(); this.go('fitting'); },
      'outfit-try'(el) { this.S.current = JSON.parse(JSON.stringify(this.S.outfits.find(o => o.id === el.dataset.id).outfit)); this.save(); this.go('fitting'); },
      'outfit-log'(el) { this.logOutfit(today(), this.S.outfits.find(o => o.id === el.dataset.id).outfit); this.render(); this.toast('已記錄為今天的穿搭'); },
      'outfit-del'(el) { if (!confirm('刪除這套穿搭？')) return; this.S.outfits = this.S.outfits.filter(o => o.id !== el.dataset.id); this.save(); this.render(); },
      // 旅行
      'tr-occ'(el) { const a = this.ui.travel.occasions, v = el.dataset.v; const i = a.indexOf(v); if (i >= 0) { if (a.length > 1) a.splice(i, 1); } else a.push(v); this.render(); },
      async 'tr-forecast'(el) {
        el.innerHTML = '<span class="loading"></span>';
        try { const w = await W.byCity(this.ui.travel.city); this.ui.travel.tmin = Math.round(Math.min(...w.week.map(d => d.tmin))); this.ui.travel.tmax = Math.round(Math.max(...w.week.map(d => d.tmax))); this.ui.travel.rain = w.week.some(d => d.rain >= 50); this.toast('已帶入未來 7 天預報'); }
        catch (e) { this.toast('無法取得預報，請手動輸入溫度'); }
        this.render();
      },
      'tr-go'() { this.ui.travelResult = R.packing(this.S.items, Object.assign({}, this.ui.travel, this.fig())); this.ui.packed = {}; this.render(); },
      pack(el) { this.ui.packed[el.dataset.id] = !this.ui.packed[el.dataset.id]; el.classList.toggle('done'); },
      // 購物
      'shop-photo'() { this.pickFile(f => this.shopPhoto(f)); },
      'shop-photo-rm'() { this.ui.shop.image = null; this.render(); },
      'shop-type'(el) { this.ui.shop.type = el.dataset.v; this.render(); },
      'shop-go'() {
        const cand = this.shopItem();
        const r = R.shoppingCheck(this.S.items, cand);
        const pool = this.S.items.concat([cand]);
        const best = R.suggest(pool, Object.assign({ temp: this.ctxTemp(), rain: false, occasion: (cand.occasions || ['casual'])[0], count: 1, must: cand.id, seed: 3 }, this.fig()))[0];
        const outfit = best ? best.outfit : { [G.slotOf(cand)]: cand.id };
        const map = Object.assign(this.map(), { [cand.id]: cand });
        r.preview = AV.render(this.S.body, outfit, map);
        this.ui.shopResult = r; this.render();
      },
      'shop-add'() { const c = this.shopItem(); delete c.id; this.openEditor(null, { type: c.type, color: c.color, preset: { name: c.name, pattern: c.pattern, price: c.price, image: c.image, fitMode: 'fit' } }); },
      // 設定
      export() {
        const blob = new Blob([JSON.stringify(this.S)], { type: 'application/json' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `AVERA-備份-${today()}.json`; a.click();
        this.toast('備份已下載');
      },
      import() {
        const inp = $('#jsonInput'); inp.value = '';
        inp.onchange = async () => {
          try { const s = JSON.parse(await inp.files[0].text()); if (!s.items) throw 0; Store.state = s; await Store.save(); this.renderNav(); this.go('closet'); this.toast(`已匯入 ${s.items.length} 件衣物`); }
          catch (e) { this.toast('檔案格式不正確'); }
        };
        inp.click();
      },
      async 'reset-empty'() { if (!confirm('確定清空所有衣物、穿搭與紀錄？（建議先匯出備份）')) return; const body = this.S.body; await Store.reset(true); this.S.body = body; this.save(); this.go('closet'); },
      'rerun-onb'() { this.openOnboarding(true); },
      async 'reset-sample'() { if (!confirm('還原為範例衣櫥？目前的資料會被取代。')) return; await Store.reset(false); this.renderNav(); this.go('fitting'); }
    },

    inputs: {
      body(el) {
        const k = el.dataset.k, v = k === 'height' ? +el.value : +el.value;
        this.S.body[k] = v; const o = $('#o-' + k); if (o) o.textContent = k === 'height' ? v + 'cm' : '約 ' + this.toCm(this.S.body, k) + 'cm';
        this.save(); cancelAnimationFrame(this._raf); this._raf = requestAnimationFrame(() => this.refreshStage());
      },
      'body-color'(el) { this.S.body[el.dataset.k] = el.value; this.save(); cancelAnimationFrame(this._raf); this._raf = requestAnimationFrame(() => this.refreshStage()); },
      fit(el) {
        const it = this.map()[el.dataset.id]; it.fit = it.fit || { dx: 0, dy: 0, scale: 1 };
        it.fit[el.dataset.k] = +el.value; el.nextElementSibling.textContent = el.value; this.save();
        cancelAnimationFrame(this._raf); this._raf = requestAnimationFrame(() => this.refreshStage());
      },
      'closet-q'(el) { this.ui.closetQ = el.value; clearTimeout(this._qt); this._qt = setTimeout(() => { this.render(); const q = document.querySelector('[data-input=closet-q]'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }, 250); },
      ed(el) { this.editor.draft[el.dataset.k] = el.value; if (el.dataset.k === 'name') this.editor.nameTouched = true; },
      'ed-num'(el) {
        this.editor.draft[el.dataset.k] = +el.value;
        const lab = el.closest('.field').querySelector('label');
        if (el.type === 'range') lab.textContent = lab.textContent.replace(/：.*/, '：' + el.value);
      },
      'ed-color'(el) { this.editor.draft.color = el.value; this.editor.colorTouched = true; this.refreshEditorPreview(); },
      'cut-tol'(el) { this.editor.tol = +el.value; $('#tolOut').textContent = el.value; clearTimeout(this._ct); this._ct = setTimeout(() => this.actions['cut-auto'].call(this), 120); },
      'cut-size'(el) { this.editor.size = +el.value; },
      'manual-temp'(el) { this.ui.manualTemp = +el.value; $('#mtOut').textContent = el.value + '°C'; clearTimeout(this._mt); this._mt = setTimeout(() => { this.makeSuggestions(); this.render(); }, 350); },
      'tr-num'(el) { this.ui.travel[el.dataset.k] = +el.value; if (el.dataset.k === 'days') $('#trDays').textContent = el.value; },
      'shop-color'(el) { this.ui.shop.color = el.value; el.nextElementSibling.textContent = C.nameOf(el.value); },
      'shop-price'(el) { this.ui.shop.price = +el.value; }
    },
    changes: {
      'closet-status'(el) { this.ui.closetStatus = el.value; this.render(); },
      'closet-sort'(el) { this.ui.closetSort = el.value; this.render(); },
      'ed-cat'(el) {
        const d = this.editor.draft; d.cat = el.value; const t = G.templatesOf(d.cat)[0];
        Object.assign(d, { type: t.key, warmth: t.warmth, formality: t.formality, occasions: t.occ.slice(), slot: t.slot, gender: t.g || 'unisex' });
        this.autoName(); this.renderEditor();
      },
      'ed-arr'(el) { const d = this.editor.draft, a = d[el.dataset.k] = d[el.dataset.k] || []; const i = a.indexOf(el.dataset.v); if (el.checked && i < 0) a.push(el.dataset.v); if (!el.checked && i >= 0) a.splice(i, 1); },
      'ed-color'(el) { this.autoName(); this.renderEditor(); },
      'ed-num'(el) { if (el.dataset.k === 'warmth' || el.dataset.k === 'formality') this.refreshEditorPreview(); },
      ed(el) { if (el.dataset.k === 'name') return; },
      city(el) { this.S.settings.city = el.value; this.save(); this.ui.manualTemp = null; this.loadWeather().then(() => { this.makeSuggestions(); if (this.page === 'suggest') this.render(); }); },
      rain(el) { this.ui.rain = el.checked; if (this.ui.manualTemp == null) this.ui.manualTemp = Math.round(this.ctxTemp()); this.makeSuggestions(); this.render(); },
      'gender-filter'(el) { this.S.settings.genderFilter = el.checked; this.ui.suggestions = null; this.save(); this.render(); },
      'show-all-styles'(el) { this.ui.showAllStyles = el.checked; $('#fitPanel').innerHTML = this.fitPanel(); },
      'auto-laundry'(el) { this.S.settings.autoLaundry = el.checked; this.save(); this.toast(el.checked ? '已開啟自動洗衣籃' : '已關閉自動洗衣籃'); },
      tr(el) { this.ui.travel[el.dataset.k] = el.value; },
      'tr-rain'(el) { this.ui.travel.rain = el.checked; },
      'shop-cat'(el) { this.ui.shop.cat = el.value; this.ui.shop.type = G.templatesOf(el.value)[0].key; this.render(); },
      'shop-pattern'(el) { this.ui.shop.pattern = el.value; },
      'shop-color'() { }
    }
  };

  window.App = App;
  document.addEventListener('DOMContentLoaded', () => App.init());
})();
