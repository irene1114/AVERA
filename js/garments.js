/* AVERA — 衣物版型目錄：每種版型的分類、保暖度、正式度與繪製參數 */
(function (global) {
  'use strict';

  const CATEGORIES = {
    top: '上衣', bottom: '下身', dress: '洋裝', outer: '外套', shoes: '鞋子', accessory: '配件'
  };
  const SLOTS = ['top', 'bottom', 'dress', 'outer', 'shoes', 'hat', 'scarf', 'tie', 'bag'];
  const GENDERS = { unisex: '中性', women: '女裝', men: '男裝' };

  const OCCASIONS = {
    work: '上班 / 上課', interview: '面試', date: '約會', casual: '休閒出遊', sport: '運動', formal: '正式場合'
  };
  // 各場合適合的正式度區間 [min, max]（1 最休閒、5 最正式）
  const OCCASION_FORMALITY = {
    work: [2, 4], interview: [4, 5], date: [2, 4], casual: [1, 3], sport: [0, 1.5], formal: [4, 5]
  };
  const SEASONS = { spring: '春', summer: '夏', autumn: '秋', winter: '冬' };

  const PATTERNS = {
    solid: '素色', stripe: '條紋', check: '格紋', dots: '點點', floral: '碎花', denim: '丹寧', knit: '針織紋'
  };

  /*
   * 欄位說明
   * cat       分類       slot  穿著位置（配件用）
   * warmth    保暖度 0-5    formality 正式度 0-5
   * sleeve    袖長（0 無袖、0.3 短袖、0.7 七分、1 長袖）
   * neck      領口：crew / v / scoop / collar / turtle / hood / stand
   * hem       上衣下擺位置（y 座標） ease 寬鬆度
   */
  const T = {
    // ── 上衣
    tshirt:     { cat: 'top', name: 'T 恤', warmth: 1, formality: 1, sleeve: 0.3, neck: 'crew', hem: 425, ease: 6, cling: 0.35, occ: ['casual', 'work', 'sport', 'date'] },
    shirt:      { cat: 'top', name: '襯衫', warmth: 2, formality: 4, sleeve: 1, neck: 'collar', hem: 445, ease: 6, cling: 0.45, placket: true, occ: ['work', 'interview', 'date', 'formal'] },
    blouse:     { g: 'women', cat: 'top', name: '雪紡上衣', warmth: 1, formality: 3, sleeve: 0.7, neck: 'v', hem: 415, ease: 8, cling: 0.25, flareSleeve: true, occ: ['work', 'date'] },
    knit:       { cat: 'top', name: '針織毛衣', warmth: 3, formality: 2, sleeve: 1, neck: 'crew', hem: 420, ease: 9, cling: 0.3, rib: true, texture: 'knit', occ: ['casual', 'work', 'date'] },
    turtleneck: { cat: 'top', name: '高領毛衣', warmth: 3, formality: 3, sleeve: 1, neck: 'turtle', hem: 420, ease: 5, cling: 0.7, texture: 'knit', occ: ['work', 'date', 'casual'] },
    hoodie:     { cat: 'top', name: '連帽 T', warmth: 3, formality: 1, sleeve: 1, neck: 'hood', hem: 430, ease: 12, cling: 0.1, rib: true, pocket: true, occ: ['casual', 'sport'] },
    tank:       { cat: 'top', name: '背心', warmth: 0, formality: 1, sleeve: 0, neck: 'scoop', hem: 410, ease: 3, cling: 0.75, occ: ['casual', 'sport'] },
    polo:       { cat: 'top', name: 'Polo 衫', warmth: 1, formality: 2, sleeve: 0.3, neck: 'collar', hem: 430, ease: 6, cling: 0.4, placket: true, shortPlacket: true, occ: ['work', 'casual'] },

    // ── 下身
    jeans:     { cat: 'bottom', name: '牛仔褲', warmth: 2, formality: 1, kind: 'pants', fit: 'straight', len: 1, texture: 'denim', occ: ['casual', 'work', 'date'] },
    slacks:    { cat: 'bottom', name: '西裝褲', warmth: 2, formality: 4, kind: 'pants', fit: 'straight', len: 1, crease: true, occ: ['work', 'interview', 'formal'] },
    widepants: { cat: 'bottom', name: '寬褲', warmth: 2, formality: 2, kind: 'pants', fit: 'wide', len: 1, occ: ['casual', 'work', 'date'] },
    joggers:   { cat: 'bottom', name: '運動褲', warmth: 2, formality: 0, kind: 'pants', fit: 'jogger', len: 1, occ: ['sport', 'casual'] },
    chinos:    { cat: 'bottom', name: '卡其休閒褲', warmth: 2, formality: 3, kind: 'pants', fit: 'straight', len: 1, slant: true, occ: ['work', 'casual', 'date'] },
    shorts:    { cat: 'bottom', name: '短褲', warmth: 0, formality: 1, kind: 'pants', fit: 'wide', len: 0.26, occ: ['casual', 'sport'] },
    skirt_a:   { g: 'women', cat: 'bottom', name: 'A 字裙', warmth: 1, formality: 3, kind: 'skirt', hemY: 565, flare: 0.42, occ: ['work', 'date'] },
    skirt_pleat: { g: 'women', cat: 'bottom', name: '百褶長裙', warmth: 1, formality: 3, kind: 'skirt', hemY: 690, flare: 0.3, pleats: true, occ: ['work', 'date', 'casual'] },
    skirt_mini:  { g: 'women', cat: 'bottom', name: '短裙', warmth: 0, formality: 2, kind: 'skirt', hemY: 500, flare: 0.38, occ: ['casual', 'date'] },

    // ── 洋裝
    dress_a:     { g: 'women', cat: 'dress', name: '無袖洋裝', warmth: 1, formality: 3, sleeve: 0, neck: 'scoop', hemY: 590, flare: 0.5, ease: 4, occ: ['date', 'casual', 'formal'] },
    dress_shirt: { g: 'women', cat: 'dress', name: '襯衫洋裝', warmth: 2, formality: 3, sleeve: 1, neck: 'collar', hemY: 665, flare: 0.28, ease: 6, placket: true, belt: true, occ: ['work', 'date'] },
    dress_knit:  { g: 'women', cat: 'dress', name: '針織長洋裝', warmth: 3, formality: 2, sleeve: 1, neck: 'crew', hemY: 720, flare: 0.16, ease: 5, texture: 'knit', occ: ['casual', 'date', 'work'] },
    dress_slip:  { g: 'women', cat: 'dress', name: '細肩帶洋裝', warmth: 0, formality: 4, sleeve: 0, neck: 'v', hemY: 700, flare: 0.22, ease: 3, strap: true, occ: ['date', 'formal'] },

    // ── 外套
    blazer:       { cat: 'outer', name: '西裝外套', warmth: 2, formality: 5, len: 455, ease: 12, style: 'lapel', closure: 300, buttons: 1, occ: ['work', 'interview', 'formal', 'date'] },
    coat:         { cat: 'outer', name: '羊毛大衣', warmth: 5, formality: 4, len: 610, ease: 16, style: 'lapel', closure: 290, buttons: 2, double: true, occ: ['work', 'date', 'formal', 'casual'] },
    trench:       { cat: 'outer', name: '風衣', warmth: 3, formality: 3, len: 590, ease: 15, style: 'lapel', closure: 280, belt: true, double: true, buttons: 3, occ: ['work', 'date', 'casual'] },
    cardigan:     { cat: 'outer', name: '針織開襟衫', warmth: 2, formality: 2, len: 430, ease: 10, style: 'open', texture: 'knit', buttons: 5, occ: ['casual', 'work', 'date'] },
    denim_jacket: { cat: 'outer', name: '牛仔外套', warmth: 2, formality: 1, len: 385, ease: 13, style: 'jacket', texture: 'denim', occ: ['casual'] },
    puffer:       { cat: 'outer', name: '羽絨外套', warmth: 5, formality: 1, len: 450, ease: 20, style: 'puffer', occ: ['casual', 'sport'] },
    bomber:       { cat: 'outer', name: '飛行外套', warmth: 3, formality: 1, len: 400, ease: 16, style: 'bomber', occ: ['casual', 'date'] },
    windbreaker:  { cat: 'outer', name: '防風機能外套', warmth: 3, formality: 1, len: 440, ease: 15, style: 'zip', waterproof: true, occ: ['sport', 'casual'] },

    // ── 鞋子
    sneakers: { cat: 'shoes', name: '休閒鞋', warmth: 1, formality: 1, shoe: 'sneaker', occ: ['casual', 'sport', 'work', 'date'] },
    loafers:  { cat: 'shoes', name: '樂福鞋', warmth: 1, formality: 4, shoe: 'loafer', occ: ['work', 'interview', 'date', 'formal'] },
    boots:    { cat: 'shoes', name: '短靴', warmth: 2, formality: 3, shoe: 'boot', rainOk: true, occ: ['casual', 'work', 'date'] },
    heels:    { g: 'women', cat: 'shoes', name: '高跟鞋', warmth: 0, formality: 5, shoe: 'heel', noRain: true, occ: ['formal', 'interview', 'date'] },
    sandals:  { cat: 'shoes', name: '涼鞋', warmth: 0, formality: 1, shoe: 'sandal', noRain: true, occ: ['casual', 'date'] },
    derby:    { cat: 'shoes', name: '德比皮鞋', warmth: 1, formality: 5, shoe: 'derby', occ: ['work', 'interview', 'formal'] },
    rainboots:{ cat: 'shoes', name: '雨靴', warmth: 2, formality: 0, shoe: 'rainboot', rainOk: true, occ: ['casual'] },

    // ── 配件
    beanie:    { cat: 'accessory', slot: 'hat', name: '毛帽', warmth: 1, formality: 1, acc: 'beanie', occ: ['casual'] },
    bucket:    { cat: 'accessory', slot: 'hat', name: '漁夫帽', warmth: 0, formality: 1, acc: 'bucket', occ: ['casual', 'sport'] },
    cap:       { cat: 'accessory', slot: 'hat', name: '棒球帽', warmth: 0, formality: 0, acc: 'cap', occ: ['casual', 'sport'] },
    tie:       { cat: 'accessory', slot: 'tie', g: 'men', name: '領帶', warmth: 0, formality: 5, acc: 'tie', occ: ['work', 'interview', 'formal'] },
    backpack:  { cat: 'accessory', slot: 'bag', name: '後背包', warmth: 0, formality: 1, acc: 'backpack', occ: ['casual', 'work', 'sport'] },
    scarf:     { cat: 'accessory', slot: 'scarf', name: '圍巾', warmth: 2, formality: 3, acc: 'scarf', occ: ['casual', 'work', 'date'] },
    crossbody: { cat: 'accessory', slot: 'bag', name: '斜背包', warmth: 0, formality: 2, acc: 'crossbody', occ: ['casual', 'date', 'work'] },
    tote:      { cat: 'accessory', slot: 'bag', name: '托特包', warmth: 0, formality: 3, acc: 'tote', occ: ['work', 'casual'] }
  };

  function templatesOf(cat) { return Object.entries(T).filter(([, v]) => v.cat === cat).map(([k, v]) => ({ key: k, ...v })); }
  /** 衣物適用性別（使用者自訂優先，其次版型預設） */
  function genderOf(item) { return item.gender || (T[item.type] && T[item.type].g) || 'unisex'; }
  /** 這件衣物是否適合此身形的使用者 */
  function suits(item, figure) {
    const g = genderOf(item);
    return g === 'unisex' || (figure === 'male' ? g === 'men' : g === 'women');
  }
  function slotOf(item) {
    if (item.cat !== 'accessory') return item.cat;
    if (item.slot) return item.slot;
    const t = T[item.type]; return t ? t.slot : 'bag';
  }

  global.AGarments = { T, CATEGORIES, SLOTS, GENDERS, genderOf, suits, OCCASIONS, OCCASION_FORMALITY, SEASONS, PATTERNS, templatesOf, slotOf };
})(window);
