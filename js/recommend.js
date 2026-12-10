/*
 * AVERA — 穿搭推薦引擎
 * 評分 = 溫度保暖度 + 場合正式度 + 配色和諧 + 天候 + 新鮮度（避免重複穿） + 喜好
 * 所有組合暴力列舉（衣櫥 50 件以內約數千組，毫秒級完成），再挑出彼此差異夠大的前幾名。
 */
(function (global) {
  'use strict';
  const C = global.AColor, G = global.AGarments;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  /** 依氣溫換算「目標保暖總分」 */
  const targetWarmth = t => clamp(2 + (29 - t) * 0.5, 2, 13.5);
  const daysSince = d => d ? Math.floor((Date.now() - new Date(d).getTime()) / 86400000) : Infinity;
  function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

  function group(items) {
    const g = { top: [], bottom: [], dress: [], outer: [], shoes: [], hat: [], scarf: [], tie: [], bag: [] };
    for (const it of items) { const s = G.slotOf(it); if (g[s]) g[s].push(it); }
    return g;
  }
  const tplOf = it => G.T[it.type] || {};

  function scoreOutfit(o, ctx) {
    const parts = Object.entries(o).filter(([k, v]) => v && typeof v === 'object');
    const list = parts.map(([, v]) => v);
    const reasons = [], warns = [];
    let score = 0;
    // 1) 保暖度
    let warm = 0;
    for (const [k, it] of parts) warm += (k === 'shoes' ? 0.5 : k === 'hat' ? 0.5 : k === 'bag' ? 0 : 1) * (it.warmth ?? 1);
    const target = targetWarmth(ctx.temp);
    const wd = warm - target;
    score -= Math.abs(wd) * 2.2;
    if (Math.abs(wd) <= 1.5) reasons.push(`保暖度剛好（${warm.toFixed(1)} / 建議 ${target.toFixed(1)}），適合 ${Math.round(ctx.temp)}°C`);
    else if (wd > 1.5) warns.push('可能偏熱，可脫掉外套調節');
    else warns.push('可能偏冷，建議加一件外套或圍巾');
    // 2) 場合 & 正式度
    const occ = ctx.occasion || 'casual';
    const [lo, hi] = G.OCCASION_FORMALITY[occ];
    let occHit = 0;
    const fs = [];
    for (const [k, it] of parts) {
      if (k === 'bag' || k === 'hat' || k === 'scarf' || k === 'tie') continue;
      const fm = it.formality ?? 2; fs.push(fm);
      if ((it.occasions || []).includes(occ)) { score += 2; occHit++; } else score -= 1.5;
      if (fm < lo) score -= (lo - fm) * 2.5; else if (fm > hi) score -= (fm - hi) * 2.5;
    }
    const mean = fs.reduce((a, b) => a + b, 0) / (fs.length || 1);
    const sd = Math.sqrt(fs.reduce((a, b) => a + (b - mean) ** 2, 0) / (fs.length || 1));
    score -= sd * 2;
    if (occHit >= fs.length - 1) reasons.push(`單品風格都適合「${G.OCCASIONS[occ]}」`);
    if (occ === 'sport' && o.shoes && tplOf(o.shoes).shoe !== 'sneaker') { score -= 8; warns.push('運動建議穿休閒鞋'); }
    // 依性別的穿搭習慣
    if (ctx.figure === 'male') {
      if (['interview', 'formal'].includes(occ) && o.top && tplOf(o.top).neck === 'collar' && tplOf(o.top).placket && !tplOf(o.top).shortPlacket) { score += 3; reasons.push('襯衫打底，正式場合最穩妥'); }
      if (['interview', 'formal'].includes(occ) && o.outer && tplOf(o.outer).style === 'lapel') score += 2;
    } else if (ctx.figure === 'female') {
      if (occ === 'date' && o.dress) { score += 2.5; reasons.push('約會穿洋裝，柔和有氛圍'); }
      if (occ === 'interview' && o.bottom && tplOf(o.bottom).kind === 'skirt' && tplOf(o.bottom).hemY < 520) { score -= 4; warns.push('面試不建議穿太短的裙子'); }
    }
    // 3) 配色
    const visible = ['top', 'bottom', 'dress', 'outer', 'scarf'].filter(k => o[k]).map(k => o[k].color);
    const h = C.harmony(visible);
    score += h.score; if (h.score >= 7) reasons.push(h.reason); else if (h.score < 0) warns.push(h.reason);
    const patterned = list.filter(it => it.pattern && !['solid', 'denim', 'knit'].includes(it.pattern)).length;
    if (patterned > 1) { score -= 6; warns.push('兩件以上花紋單品，容易打架'); }
    else if (patterned === 1) score += 1;
    // 短褲、短裙在低溫時不建議
    const lowerT = o.bottom && tplOf(o.bottom);
    if (lowerT && ((lowerT.kind === 'pants' && (lowerT.len ?? 1) < 0.5) || (lowerT.kind === 'skirt' && lowerT.hemY < 520))) {
      if (ctx.temp < 22) { score -= (22 - ctx.temp) * 1.5 + 6; warns.push('氣溫偏低，不建議穿短褲 / 短裙'); }
    }
    // 4) 天候
    if (ctx.rain) {
      if (o.shoes && tplOf(o.shoes).noRain) { score -= 7; warns.push('下雨天不建議穿這雙鞋'); }
      if (o.shoes && tplOf(o.shoes).rainOk) { score += 3; reasons.push('雨天穿防水靴，不怕濕鞋'); }
      if (o.outer && tplOf(o.outer).waterproof) { score += 3; reasons.push('防風防潑水外套適合雨天'); }
      const lb = o.bottom || o.dress;
      if (lb && C.hexToHsl(lb.color).l > 0.82) { score -= 2; warns.push('淺色下身雨天易髒'); }
    }
    // 5) 新鮮度
    let fresh = 0;
    for (const it of list) {
      const ds = daysSince(it.lastWorn);
      if (ds <= 2) { score -= 5; warns.push(`「${it.name}」最近才穿過`); }
      else if (ds > 30) { score += 1.5; fresh++; }
      if (it.favorite) score += 1;
    }
    if (fresh) reasons.push(`讓 ${fresh} 件久未穿的衣物重新上場`);
    return { score, reasons, warns, warm };
  }

  /**
   * 產生推薦穿搭
   * ctx: { temp, rain, occasion, count, seed, must (必含衣物 id) }
   */
  /** 依性別篩選適合的款式（可在設定中關閉） */
  function forFigure(items, ctx) {
    if (!ctx.figure || ctx.genderFilter === false) return items;
    return items.filter(it => G.suits(it, ctx.figure) || it.id === ctx.must);
  }
  function suggest(allItems, ctx) {
    const items = forFigure(allItems, ctx).filter(it => it.status !== 'laundry' || it.id === ctx.must);
    const g = group(items);
    const R = rng(ctx.seed || 7);
    const bases = [];
    for (const t of g.top) for (const b of g.bottom) bases.push({ top: t, bottom: b });
    for (const d of g.dress) bases.push({ dress: d });
    if (!bases.length) return [];
    const outers = [null, ...g.outer];
    const shoes = g.shoes.length ? g.shoes : [null];
    const results = [];
    for (const base of bases) {
      for (const ou of outers) {
        if (ctx.temp >= 27 && ou) continue;
        for (const sh of shoes) {
          const o = Object.assign({}, base);
          if (ou) o.outer = ou; if (sh) o.shoes = sh;
          if (ctx.must && !Object.values(o).some(v => v && v.id === ctx.must)) {
            const mi = items.find(x => x.id === ctx.must);
            if (!mi || ['top', 'bottom', 'dress', 'outer', 'shoes'].includes(G.slotOf(mi))) continue;
          }
          const r = scoreOutfit(o, ctx);
          results.push({ o, ...r, score: r.score + R() * 2.5 });
        }
      }
    }
    results.sort((a, b) => b.score - a.score);
    // 加入配件
    const addAcc = (r) => {
      const o = r.o;
      const pick = (arr, fn) => arr.slice().sort((a, b) => fn(b) - fn(a))[0];
      if (ctx.temp < 14 && g.scarf.length) {
        const sc = pick(g.scarf, s => C.harmony([...(['top', 'bottom', 'dress', 'outer'].filter(k => o[k]).map(k => o[k].color)), s.color]).score);
        if (sc) { o.scarf = sc; r.reasons.push('低溫加圍巾保暖'); }
      }
      if (ctx.temp < 12 && g.hat.length && ctx.occasion !== 'interview' && ctx.occasion !== 'formal') { const ht = g.hat.find(x => tplOf(x).acc === 'beanie') || g.hat[0]; o.hat = ht; }
      if (g.tie.length && o.top && tplOf(o.top).neck === 'collar' && !tplOf(o.top).shortPlacket && (['interview', 'formal'].includes(ctx.occasion) || (ctx.occasion === 'work' && o.outer && tplOf(o.outer).style === 'lapel'))) {
        const others = ['top', 'bottom', 'outer'].filter(k => o[k]).map(k => o[k].color);
        o.tie = pick(g.tie, t => C.harmony([...others, t.color]).score - (R() * 2));
        r.reasons.push('正式場合繫上領帶，更顯得體');
      }
      if (g.bag.length && ctx.occasion !== 'sport') {
        const fm = G.OCCASION_FORMALITY[ctx.occasion || 'casual'];
        const mid = (fm[0] + fm[1]) / 2;
        const bag = pick(g.bag, x => -Math.abs((x.formality ?? 2) - mid));
        if (bag && Math.abs((bag.formality ?? 2) - mid) <= 2) o.bag = bag;   // 太休閒的包（如後背包配西裝）就不搭
      }
      if (ctx.must) { const mi = items.find(x => x.id === ctx.must); if (mi) o[G.slotOf(mi)] = mi; }
      return r;
    };
    // 挑選差異夠大的組合
    const out = [], n = ctx.count || 3;
    const core = o => ['top', 'bottom', 'dress', 'outer', 'shoes'].map(k => o[k] && o[k].id).filter(Boolean);
    // 依嚴格→寬鬆三輪挑選，確保推薦之間有明顯差異
    const rules = [
      (a, b) => core(a).filter(i => core(b).includes(i)).length >= 2 || (a.top && a.top === b.top) || (a.dress && a.dress === b.dress) || (a.outer && a.outer === b.outer),
      (a, b) => core(a).filter(i => core(b).includes(i)).length >= 3 || (a.top && a.top === b.top) || (a.dress && a.dress === b.dress),
      (a, b) => core(a).filter(i => core(b).includes(i)).length >= core(a).length
    ];
    const picked = [];
    for (const clash of rules) {
      for (const r of results) {
        if (picked.length >= n) break;
        if (picked.includes(r)) continue;
        if (ctx.must || !picked.some(x => clash(r.o, x.o))) picked.push(r);
      }
      if (picked.length >= n) break;
    }
    picked.forEach(r => out.push(addAcc(r)));
    return out.map(r => ({
      outfit: Object.fromEntries(Object.entries(r.o).map(([k, v]) => [k, v.id]).concat([['tucked', !!(r.o.top && (r.o.top.formality ?? 0) >= 3 && r.o.bottom && tplOf(r.o.bottom).kind !== 'skirt')]])),
      score: r.score, reasons: [...new Set(r.reasons)].slice(0, 4), warns: [...new Set(r.warns)].slice(0, 3), warm: r.warm
    }));
  }

  /** 旅行打包：選出可互相搭配的膠囊衣櫥，並排好每日穿搭 */
  function packing(allItems, p) {
    const items = forFigure(allItems, p);
    const g = group(items);
    const avg = (p.tmin + p.tmax) / 2, days = Math.max(1, p.days | 0);
    const occs = p.occasions && p.occasions.length ? p.occasions : ['casual'];
    const suit = it => {
      let s = 0;
      for (const o of occs) if ((it.occasions || []).includes(o)) s += 2;
      const fm = occs.map(o => G.OCCASION_FORMALITY[o]);
      const lo = Math.min(...fm.map(x => x[0])), hi = Math.max(...fm.map(x => x[1]));
      const f = it.formality ?? 2; if (f < lo) s -= (lo - f) * 1.5; if (f > hi) s -= (f - hi) * 1.5;
      const tw = targetWarmth(avg) / 3.5;
      s -= Math.abs((it.warmth ?? 1) - tw) * (G.slotOf(it) === 'outer' ? 0.5 : 1.2);
      if (p.rain && tplOf(it).noRain) s -= 4;
      if (C.isNeutral(it.color)) s += 1.5;
      return s;
    };
    const nTop = days <= 2 ? 2 : days <= 4 ? 3 : days <= 7 ? 4 : 5;
    const nBot = days <= 2 ? 1 : days <= 5 ? 2 : 3;
    const chosen = { top: [], bottom: [], dress: [], outer: [], shoes: [], scarf: [], tie: [], bag: [] };
    const pairScore = (it, others) => others.reduce((a, o) => a + C.harmony([it.color, o.color]).score, 0);
    const greedy = (slot, count, partners) => {
      const pool = g[slot].filter(x => !chosen[slot].includes(x));
      for (let i = 0; i < count && pool.length; i++) {
        pool.sort((a, b) => (suit(b) + 0.4 * pairScore(b, partners()) - (chosen[slot].some(c => C.colorDistance(c.color, b.color) < 50) ? 4 : 0))
          - (suit(a) + 0.4 * pairScore(a, partners()) - (chosen[slot].some(c => C.colorDistance(c.color, a.color) < 50) ? 4 : 0)));
        chosen[slot].push(pool.shift());
      }
    };
    greedy('bottom', 1, () => []);
    greedy('top', nTop, () => chosen.bottom);
    greedy('bottom', nBot - 1, () => chosen.top);
    if (days >= 3 && occs.some(o => ['date', 'formal'].includes(o)) && p.figure !== 'male') greedy('dress', 1, () => []);
    if (p.tmin < 21) greedy('outer', p.tmin < 10 && days > 3 ? 2 : 1, () => [...chosen.top, ...chosen.bottom]);
    greedy('shoes', occs.some(o => ['formal', 'interview', 'work'].includes(o)) && days > 1 ? 2 : 1, () => chosen.bottom);
    if (p.tmin < 12) greedy('scarf', 1, () => chosen.outer);
    if (occs.some(o => ['formal', 'interview'].includes(o))) greedy('tie', 1, () => chosen.top);
    greedy('bag', 1, () => []);
    const capsule = Object.values(chosen).flat().filter(Boolean);
    // 每日穿搭
    const plan = [];
    let combos = 0;
    for (const t of chosen.top) for (const b of chosen.bottom) if (C.harmony([t.color, b.color]).score >= 2) combos++;
    combos += chosen.dress.length;
    for (let d = 0; d < days; d++) {
      const temp = p.tmax - (p.tmax - p.tmin) * 0.35;
      const occ = occs[d % occs.length];
      const recent = plan.slice(-2).flatMap(x => Object.values(x.outfit));
      const fake = capsule.map(it => recent.includes(it.id) ? Object.assign({}, it, { lastWorn: Store.daysAgo(1) }) : Object.assign({}, it, { lastWorn: Store.daysAgo(10) }));
      const r = suggest(fake, { temp, rain: p.rain, occasion: occ, count: 1, seed: d * 31 + 3, figure: p.figure, genderFilter: p.genderFilter })[0];
      if (r) plan.push({ day: d + 1, occasion: occ, outfit: r.outfit });
    }
    return { capsule, plan, combos };
  }

  /** 購前檢查：比對衣櫥中相似單品、可搭配數量 */
  function shoppingCheck(allItems, cand) {
    const slot = G.slotOf(cand);
    const similar = allItems.filter(it => G.slotOf(it) === slot && C.colorDistance(it.color, cand.color) < 75)
      .map(it => ({ it, same: it.type === cand.type })).sort((a, b) => b.same - a.same);
    const partnerSlots = { top: ['bottom'], bottom: ['top'], dress: ['outer', 'shoes'], outer: ['top', 'dress'], shoes: ['bottom', 'dress'], scarf: ['outer'], bag: ['outer', 'dress', 'top'], hat: ['outer', 'top'] }[slot] || [];
    const partners = allItems.filter(it => partnerSlots.includes(G.slotOf(it)));
    const good = partners.filter(it => C.harmony([cand.color, it.color]).score >= 7);
    const catItems = allItems.filter(it => G.slotOf(it) === slot);
    const avgWear = catItems.length ? catItems.reduce((a, it) => a + (it.wearCount || 0), 0) / catItems.length : 10;
    const cpw = cand.price ? cand.price / Math.max(1, avgWear) : 0;
    let verdict, level;
    const nearSame = similar.filter(s => s.same).length;
    if (nearSame >= 1 || similar.length >= 3) { verdict = `建議再想想：你已經有 ${similar.length} 件顏色相近的${G.CATEGORIES[cand.cat] || '單品'}${nearSame ? `，其中 ${nearSame} 件版型幾乎一樣` : ''}。`; level = 'warn'; }
    else if (good.length >= 4) { verdict = `值得入手：可以和衣櫥裡 ${good.length} 件單品搭配，能創造很多新組合。`; level = 'good'; }
    else if (good.length >= 2) { verdict = `可以考慮：能和 ${good.length} 件既有單品搭配，搭配性普通。`; level = 'ok'; }
    else { verdict = '搭配性偏低：衣櫥裡適合一起穿的單品很少，買回來可能會閒置。'; level = 'warn'; }
    return { similar, good, cpw, avgWear, verdict, level };
  }

  global.ARecommend = { suggest, packing, shoppingCheck, scoreOutfit, targetWarmth, daysSince };
})(window);
