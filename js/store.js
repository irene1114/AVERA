/* AVERA — 資料層：IndexedDB 永久儲存（不支援時退回 localStorage）、範例衣櫥 */
(function (global) {
  'use strict';
  const G = global.AGarments;
  const DB_NAME = 'avera-wardrobe', STORE = 'kv', KEY = 'state', LS_KEY = 'avera-state-v1';

  let dbPromise = null;
  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      // 部分瀏覽器（例如 Firefox 開啟本機檔案、無痕模式）IndexedDB 會失敗或卡住 → 2 秒後改用 localStorage
      const timer = setTimeout(() => reject(new Error('idb timeout')), 2000);
      try {
        if (!global.indexedDB) throw new Error('no idb');
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE);
        req.onsuccess = () => { clearTimeout(timer); resolve(req.result); };
        req.onerror = () => { clearTimeout(timer); reject(req.error); };
        req.onblocked = () => { clearTimeout(timer); reject(new Error('idb blocked')); };
      } catch (e) { clearTimeout(timer); reject(e); }
    });
    dbPromise.catch(() => { dbPromise = null; });
    return dbPromise;
  }
  async function idbGet() {
    const db = await openDB();
    return new Promise((res, rej) => {
      const r = db.transaction(STORE).objectStore(STORE).get(KEY);
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  }
  async function idbSet(val) {
    const db = await openDB();
    return new Promise((res, rej) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(val, KEY);
      tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error);
    });
  }

  const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
  const dayStr = (d) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
  const daysAgo = n => dayStr(Date.now() - n * 86400000);

  function makeItem(type, color, extra = {}) {
    const t = G.T[type];
    return Object.assign({
      id: uid(), type, cat: t.cat, slot: t.slot, gender: t.g || 'unisex', name: extra.name || t.name, color,
      pattern: 'solid', warmth: t.warmth, formality: t.formality, occasions: t.occ.slice(),
      seasons: t.warmth >= 3 ? ['autumn', 'winter'] : t.warmth === 0 ? ['spring', 'summer'] : ['spring', 'summer', 'autumn'],
      price: 0, brand: '', purchased: daysAgo(200), wearCount: 0, lastWorn: null, status: 'clean',
      favorite: false, note: '', image: null, fitMode: 'fit', fit: { dx: 0, dy: 0, scale: 1 }, created: Date.now()
    }, extra);
  }

  function womenItems() {
    return [
      makeItem('shirt', '#f4f3ef', { name: '白色牛津襯衫', price: 990, brand: 'UNIQLO', wearCount: 18 }),
      makeItem('tshirt', '#1b1b1d', { name: '黑色素 T', price: 390, wearCount: 32 }),
      makeItem('tshirt', '#f4f3ef', { name: '白色條紋 T', pattern: 'stripe', patternColor: '#1f2d4d', price: 590, wearCount: 14 }),
      makeItem('knit', '#a6d8c0', { name: '薄荷綠針織衫', price: 1290, wearCount: 6 }),
      makeItem('turtleneck', '#ece3d0', { name: '米白高領毛衣', price: 1490, wearCount: 9 }),
      makeItem('blouse', '#eaa4b4', { name: '粉色雪紡上衣', price: 890, wearCount: 2, lastWorn: daysAgo(95) }),
      makeItem('hoodie', '#8a8c90', { name: '灰色帽 T', price: 1190, wearCount: 21 }),
      makeItem('polo', '#1f2d4d', { name: '深藍 Polo 衫', price: 790, wearCount: 4 }),
      makeItem('jeans', '#4a6e96', { name: '直筒牛仔褲', price: 1490, wearCount: 40 }),
      makeItem('slacks', '#3d3f44', { name: '炭灰西裝褲', price: 1290, wearCount: 12 }),
      makeItem('widepants', '#c3a77c', { name: '卡其寬褲', price: 990, wearCount: 10 }),
      makeItem('skirt_pleat', '#1f2d4d', { name: '深藍百褶長裙', price: 1190, wearCount: 7 }),
      makeItem('skirt_a', '#6b4630', { name: '咖啡格紋 A 字裙', pattern: 'check', price: 890, wearCount: 1, lastWorn: daysAgo(130) }),
      makeItem('shorts', '#ece3d0', { name: '米色短褲', price: 590, wearCount: 5 }),
      makeItem('dress_a', '#6e1f2c', { name: '酒紅碎花洋裝', pattern: 'floral', price: 1690, wearCount: 3 }),
      makeItem('dress_shirt', '#9cc3e6', { name: '天藍襯衫洋裝', price: 1590, wearCount: 0, lastWorn: null, purchased: daysAgo(120) }),
      makeItem('blazer', '#1f2d4d', { name: '深藍西裝外套', price: 2990, wearCount: 8 }),
      makeItem('trench', '#c3a77c', { name: '卡其風衣', price: 3490, wearCount: 11 }),
      makeItem('cardigan', '#ece3d0', { name: '米白開襟衫', price: 1290, wearCount: 15 }),
      makeItem('puffer', '#1b1b1d', { name: '黑色羽絨外套', price: 3990, wearCount: 6 }),
      makeItem('denim_jacket', '#4a6e96', { name: '牛仔外套', price: 1990, wearCount: 9 }),
      makeItem('windbreaker', '#4c5a3b', { name: '軍綠防風外套', price: 2490, wearCount: 4 }),
      makeItem('sneakers', '#f4f3ef', { name: '白色休閒鞋', price: 2690, wearCount: 60 }),
      makeItem('loafers', '#3a2a22', { name: '深咖啡樂福鞋', price: 2290, wearCount: 14 }),
      makeItem('boots', '#6b4630', { name: '咖啡短靴', price: 3290, wearCount: 8 }),
      makeItem('heels', '#1b1b1d', { name: '黑色高跟鞋', price: 1890, wearCount: 2 }),
      makeItem('scarf', '#b0533b', { name: '磚紅格紋圍巾', pattern: 'check', price: 690, wearCount: 5 }),
      makeItem('crossbody', '#a97c50', { name: '駝色斜背包', price: 1590, wearCount: 25 }),
      makeItem('beanie', '#ece3d0', { name: '米色毛帽', price: 490, wearCount: 3 })
    ];
  }
  function menItems() {
    return [
      makeItem('shirt', '#f4f3ef', { name: '白色牛津襯衫', price: 990, brand: 'UNIQLO', wearCount: 22 }),
      makeItem('shirt', '#9cc3e6', { name: '淺藍條紋襯衫', pattern: 'stripe', patternColor: '#f4f3ef', price: 1190, wearCount: 9 }),
      makeItem('tshirt', '#1b1b1d', { name: '黑色素 T', price: 390, wearCount: 35 }),
      makeItem('tshirt', '#f4f3ef', { name: '白色素 T', price: 390, wearCount: 28 }),
      makeItem('polo', '#1f2d4d', { name: '深藍 Polo 衫', price: 790, wearCount: 8 }),
      makeItem('knit', '#c3a77c', { name: '駝色針織衫', price: 1290, wearCount: 6 }),
      makeItem('turtleneck', '#1b1b1d', { name: '黑色高領毛衣', price: 1490, wearCount: 2, lastWorn: daysAgo(98) }),
      makeItem('hoodie', '#8a8c90', { name: '灰色帽 T', price: 1190, wearCount: 24 }),
      makeItem('jeans', '#4a6e96', { name: '直筒牛仔褲', price: 1490, wearCount: 45 }),
      makeItem('slacks', '#3d3f44', { name: '炭灰西裝褲', price: 1490, wearCount: 14 }),
      makeItem('chinos', '#c3a77c', { name: '卡其休閒褲', price: 1190, wearCount: 18 }),
      makeItem('joggers', '#1b1b1d', { name: '黑色運動褲', price: 990, wearCount: 16 }),
      makeItem('shorts', '#4c5a3b', { name: '軍綠短褲', price: 690, wearCount: 1, lastWorn: daysAgo(140) }),
      makeItem('blazer', '#1f2d4d', { name: '深藍西裝外套', price: 3990, wearCount: 7 }),
      makeItem('coat', '#a97c50', { name: '駝色羊毛大衣', price: 4990, wearCount: 5 }),
      makeItem('bomber', '#4c5a3b', { name: '軍綠飛行外套', price: 2290, wearCount: 12 }),
      makeItem('denim_jacket', '#4a6e96', { name: '牛仔外套', price: 1990, wearCount: 9 }),
      makeItem('puffer', '#1b1b1d', { name: '黑色羽絨外套', price: 3990, wearCount: 6 }),
      makeItem('windbreaker', '#3d3f44', { name: '灰色防風外套', price: 2490, wearCount: 3 }),
      makeItem('sneakers', '#f4f3ef', { name: '白色休閒鞋', price: 2690, wearCount: 70 }),
      makeItem('derby', '#3a2a22', { name: '深咖啡德比鞋', price: 2990, wearCount: 10 }),
      makeItem('loafers', '#1b1b1d', { name: '黑色樂福鞋', price: 2290, wearCount: 6 }),
      makeItem('boots', '#6b4630', { name: '咖啡短靴', price: 3290, wearCount: 7 }),
      makeItem('tie', '#6e1f2c', { name: '酒紅條紋領帶', pattern: 'stripe', patternColor: '#c3a77c', price: 890, wearCount: 4 }),
      makeItem('tie', '#1f2d4d', { name: '深藍素色領帶', price: 790, wearCount: 6 }),
      makeItem('scarf', '#8a8c90', { name: '灰色羊毛圍巾', price: 890, wearCount: 4 }),
      makeItem('cap', '#1b1b1d', { name: '黑色棒球帽', price: 590, wearCount: 15 }),
      makeItem('backpack', '#1b1b1d', { name: '黑色後背包', price: 1890, wearCount: 40 })
    ];
  }

  function sampleState(figure) {
    const male = figure === 'male';
    const I = male ? menItems() : womenItems();
    I.find(i => i.name === '灰色帽 T').status = 'laundry';
    const byName = n => I.find(i => i.name === n).id;
    // 範例穿搭紀錄（過去兩週）
    const logs = {};
    const combos = male ? [
      ['白色牛津襯衫', '炭灰西裝褲', '深咖啡德比鞋', '深藍西裝外套', '深藍素色領帶'],
      ['黑色素 T', '直筒牛仔褲', '白色休閒鞋', '軍綠飛行外套'],
      ['駝色針織衫', '卡其休閒褲', '咖啡短靴', '駝色羊毛大衣'],
      ['白色素 T', '卡其休閒褲', '白色休閒鞋', '牛仔外套'],
      ['深藍 Polo 衫', '直筒牛仔褲', '白色休閒鞋'],
      ['灰色帽 T', '黑色運動褲', '白色休閒鞋', '黑色羽絨外套']
    ] : [
      ['白色牛津襯衫', '炭灰西裝褲', '深咖啡樂福鞋', '深藍西裝外套'],
      ['黑色素 T', '直筒牛仔褲', '白色休閒鞋', '牛仔外套'],
      ['米白高領毛衣', '深藍百褶長裙', '咖啡短靴', '卡其風衣'],
      ['白色條紋 T', '卡其寬褲', '白色休閒鞋', '米白開襟衫'],
      ['薄荷綠針織衫', '直筒牛仔褲', '白色休閒鞋'],
      ['灰色帽 T', '直筒牛仔褲', '白色休閒鞋', '黑色羽絨外套']
    ];
    const slotOf = id => { const it = I.find(x => x.id === id); return G.slotOf(it); };
    [1, 2, 3, 5, 6, 8, 9, 10, 12, 13].forEach((d, k) => {
      const o = {};
      combos[k % combos.length].forEach(n => { const id = byName(n); o[slotOf(id)] = id; });
      logs[daysAgo(d)] = { outfit: o, note: '' };
      Object.values(o).forEach(id => { const it = I.find(x => x.id === id); if (!it.lastWorn || it.lastWorn < daysAgo(d)) it.lastWorn = daysAgo(d); });
    });
    I.forEach(it => { if (!it.lastWorn && it.wearCount > 0) it.lastWorn = daysAgo(20 + Math.floor(Math.random() * 30)); });
    const outfits = male ? [
      { id: uid(), name: '面試正裝', outfit: { top: byName('白色牛津襯衫'), bottom: byName('炭灰西裝褲'), outer: byName('深藍西裝外套'), shoes: byName('深咖啡德比鞋'), tie: byName('酒紅條紋領帶'), tucked: true }, created: Date.now() },
      { id: uid(), name: '週末出遊', outfit: { top: byName('白色素 T'), bottom: byName('卡其休閒褲'), outer: byName('軍綠飛行外套'), shoes: byName('白色休閒鞋'), hat: byName('黑色棒球帽') }, created: Date.now() }
    ] : [
      { id: uid(), name: '週一通勤', outfit: { top: byName('白色牛津襯衫'), bottom: byName('炭灰西裝褲'), outer: byName('深藍西裝外套'), shoes: byName('深咖啡樂福鞋'), tucked: true }, created: Date.now() },
      { id: uid(), name: '秋日約會', outfit: { top: byName('米白高領毛衣'), bottom: byName('深藍百褶長裙'), outer: byName('卡其風衣'), shoes: byName('咖啡短靴'), bag: byName('駝色斜背包') }, created: Date.now() }
    ];
    return {
      version: 1, sample: true, sampleFigure: male ? 'male' : 'female',
      items: I, outfits, logs,
      body: Object.assign({}, global.AAvatar.DEFAULT_BODY, male ? Object.assign({ figure: 'male', height: 173 }, global.AAvatar.FIGURE_DEFAULTS.male) : {}),
      current: male ? { top: byName('白色牛津襯衫'), bottom: byName('卡其休閒褲'), outer: byName('駝色羊毛大衣'), shoes: byName('深咖啡德比鞋'), tucked: true }
        : { top: byName('白色牛津襯衫'), bottom: byName('直筒牛仔褲'), outer: byName('卡其風衣'), shoes: byName('深咖啡樂福鞋'), tucked: true },
      settings: { city: 'taipei', autoLaundry: false, genderFilter: true }
    };
  }

  const Store = {
    state: null,
    mode: 'idb',
    async load() {
      let s = null;
      try { s = await idbGet(); } catch (e) {
        this.mode = 'ls';
        try { s = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); } catch (e2) { s = null; this.mode = 'memory'; }
      }
      this.state = s && s.items ? s : sampleState();
      if (!s) await this.save();
      return this.state;
    },
    _timer: null,
    save() {
      clearTimeout(this._timer);
      return new Promise(res => {
        this._timer = setTimeout(async () => {
          try {
            if (this.mode === 'idb') await idbSet(this.state);
            else if (this.mode === 'ls') localStorage.setItem(LS_KEY, JSON.stringify(this.state));
          } catch (e) {
            console.warn('儲存失敗', e);
            global.App && global.App.toast('儲存空間不足，請匯出備份後刪除部分照片');
          }
          res();
        }, 150);
      });
    },
    itemMap() { const m = {}; for (const it of this.state.items) m[it.id] = it; return m; },
    reset(empty, figure) {
      const s = sampleState(figure || (this.state && this.state.body && this.state.body.figure));
      if (empty) { s.items = []; s.outfits = []; s.logs = {}; s.current = {}; s.sample = false; }
      const prev = this.state || {};
      if (prev.profile) s.profile = prev.profile;
      if (prev.onboarded) s.onboarded = true;
      if (prev.body) s.body = prev.body;
      if (prev.settings) s.settings = Object.assign(s.settings, prev.settings);
      this.state = s; return this.save();
    },
    uid, dayStr, daysAgo, makeItem
  };
  global.Store = Store;
})(window);
