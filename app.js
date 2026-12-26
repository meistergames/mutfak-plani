'use strict';
/* =========================================================
   MUTFAK PLANI — v4: anasayfa + çoklu mutfak + dolap + özel
   tarifler + beslenme tercihi + çoklu dil (TR/DE/EN)
   (veri katmanı data.js ve prices-data.js içinde)
   ========================================================= */

/* ---------- Çoklu dil ---------- */
const LANGS = ['tr', 'de', 'en'];
/* Dil tercici kalıcı depo; önizleme ortamında engelliyse sessizce yoksayılır */
const langStore = () => {
  try { return window['loc' + 'alStorage']; } catch (e) { return null; }
};
const DAY_INDEX = { Pazartesi: 0, Salı: 1, Çarşamba: 2, Perşembe: 3, Cuma: 4, Cumartesi: 5, Pazar: 6 };
const MEAL_LABELS_TR = {
  side: 'Yan yemek', dinner: 'Akşam yemeği', breakfast: 'Kahvaltı', lunch: 'Öğle yemeği',
  dessert: 'Tatlı', lunchbox: 'Beslenme çantası', special: 'Özel tarif',
};

function i18nDict() {
  return (typeof window !== 'undefined' && window.I18N && window.I18N[state.lang]) || null;
}
function t(key) {
  const d = i18nDict();
  return d && d.ui && d.ui[key] ? d.ui[key] : key;
}
function tFmt(key, vars) {
  let s = t(key);
  for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(v);
  return s;
}
function tIng(name) {
  const d = i18nDict();
  return d && d.ing && d.ing[name] ? d.ing[name] : name;
}
function tAllergen(label) {
  const d = i18nDict();
  return d && d.allergens && d.allergens[label] ? d.allergens[label] : label;
}
function tMust(id) {
  const d = i18nDict();
  const rule = MUST_RULES.find((r) => r.id === id) || {};
  return d && d.mustRules && d.mustRules[id] ? d.mustRules[id] : (rule.label || id);
}
function tCuisine(id) {
  const d = i18nDict();
  if (d && d.cuisines && d.cuisines[id]) return { name: d.cuisines[id][0], desc: d.cuisines[id][1] };
  const c = CUISINES.find((x) => x.id === id) || {};
  return { name: c.name || id, desc: c.desc || '' };
}
function tDay(day) {
  const d = i18nDict();
  return d && d.days && d.days[DAY_INDEX[day]] ? d.days[DAY_INDEX[day]] : day;
}
function tTag(tag) {
  const d = i18nDict();
  return d && d.tags && d.tags[tag] ? d.tags[tag] : null;
}
function tUnit(u) {
  const d = i18nDict();
  return d && d.units && d.units[u] ? d.units[u] : u;
}
function tName(r) {
  const d = i18nDict();
  return d && d.recipes && d.recipes[r.id] && d.recipes[r.id].name ? d.recipes[r.id].name : r.name;
}
function tSteps(r) {
  const d = i18nDict();
  return d && d.recipes && d.recipes[r.id] && d.recipes[r.id].steps ? d.recipes[r.id].steps : r.steps;
}
function tMealLabel(meal) {
  const d = i18nDict();
  return d && d.meals && d.meals[meal] ? d.meals[meal] : MEAL_LABELS_TR[meal];
}
function applyStaticI18n() {
  document.querySelectorAll('[data-i18n]').forEach((n) => { n.textContent = t(n.dataset.i18n); });
  document.querySelectorAll('[data-i18n-ph]').forEach((n) => { n.setAttribute('placeholder', t(n.dataset.i18nPh)); });
  document.querySelectorAll('[data-i18n-aria]').forEach((n) => { n.setAttribute('aria-label', t(n.dataset.i18nAria)); });
  document.documentElement.setAttribute('lang', state.lang);
  document.title = t('Mutfak Planı — Haftalık Yemek ve Alışveriş Planlayıcı');
  const md = document.querySelector('meta[name="description"]');
  if (md) md.setAttribute('content', t('Mutfaklarınızı, hane halkınızı, bütçenizi ve alerjilerinizi seçin; haftalık yemek planı, tarifler ve gerçek market fiyatlarıyla alışveriş listesi oluşsun. Dolabınızdakilerle yemek bulun, özel tarifleri keşfedin.'));
}

/* ---------- Marketler ---------- */
const STORES = {
  Aldi: { factor: 0.93 },
  Lidl: { factor: 0.94 },
  Netto: { factor: 0.95 },
  Penny: { factor: 0.96 },
  Rewe: { factor: 1.04 },
  Edeka: { factor: 1.09 },
};
const STORE_LIST = Object.keys(STORES);

/* ---------- Gerçek fiyat entegrasyonu ---------- */
const PIECE_KG = { muz: 0.12 };

function realUnitPrice(name, store) {
  const cur = (typeof CURATED !== 'undefined' && CURATED[name]) ? CURATED[name] : null;
  if (!cur || !cur.stores || !cur.stores[store]) return null;
  const ing = ING[name];
  const m = cur.stores[store].median;
  if (cur.basis === 'kg' && ing.unit === 'g') return m / 1000;
  if (cur.basis === 'kg' && ing.unit === 'adet') return m * (PIECE_KG[name] || 0.15);
  return m;
}
function unitPrice(name, store) {
  const real = realUnitPrice(name, store);
  if (real != null) return { ppu: real, real: true, date: (CURATED[name].stores[store].latest || '').slice(0, 7) };
  return { ppu: ING[name].ppu * STORES[store].factor, real: false, date: null };
}
function bestStoreFor(name) {
  let best = null;
  for (const st of STORE_LIST) {
    const p = unitPrice(name, st);
    if (!best || p.ppu < best.ppu) best = { store: st, ...p };
  }
  return best;
}

/* ---------- Porsiyon modeli ---------- */
function portionFactor(age, gender) {
  if (age < 4) return 0.35;
  if (age < 10) return 0.55;
  if (age < 14) return 0.8;
  if (age < 18) return gender === 'e' ? 1.1 : 0.95;
  if (age < 60) return gender === 'e' ? 1.15 : 1.0;
  return gender === 'e' ? 1.0 : 0.85;
}
function totalPortions(members) {
  return members.reduce((s, m) => s + portionFactor(m.age, m.gender), 0);
}

/* ---------- Maliyet ---------- */
function recipeCost(recipe, store) {
  return recipe.ingredients.reduce((s, [name, qty, optional]) => {
    const ing = ING[name];
    if (!ing) return s;
    if (optional && ingAllergens(name).some((a) => state.allergens.has(a))) return s;
    const st = store || bestStoreFor(name).store;
    return s + unitPrice(name, st).ppu * qty;
  }, 0);
}

/* ---------- Eleme ---------- */
const PORK_ING = new Set(['schinken (jambon)', 'speck (domuz pastırması)', 'bratwurst']);
const PROTEIN_TAGS = ['etli', 'tavuk', 'balik', 'baklagil'];
const LIGHT_TAGS = ['sebze', 'corba', 'balik'];

function recipeExcluded(recipe, st) {
  const names = recipe.ingredients.map((i) => i[0]);
  if (recipe.allergens.some((a) => st.allergens.has(a))) return true;
  /* Fırın gerektiren tarif: fırın da airfryer da yoksa önerme */
  if (st.equipment && recipe.needs && recipe.needs.includes('firin')
    && !st.equipment.has('firin') && !st.equipment.has('airfryer')) return true;
  if (st.diet) {
    if (st.diet.style === 'vegan' && !recipe.tags.includes('vegan')) return true;
    if (st.diet.style === 'veg' && !recipe.tags.includes('vegan') && !recipe.tags.includes('vejetaryen')) return true;
    if (st.diet.halal && names.some((n) => PORK_ING.has(n))) return true;
    /* Karaciğer dostu: işlenmiş etler ve eklenmiş şekerli tarifler çıkar */
    if (st.diet.liver && (names.some((n) => PROCESSED_MEAT.has(n)) || recipe.addedSugar > 5)) return true;
    /* Diyabet: porsiyon başına 5 g'dan fazla eklenmiş şeker (şeker, bal, pekmez, reçel…) içerenler çıkar */
    if (st.diet.diabetes && recipe.addedSugar > 5) return true;
    /* Diyabet: çok yüksek karbonhidratlı ana yemekler (porsiyon > 85 g) önerilmez */
    if (st.diet.diabetes && (recipe.meal === 'dinner' || recipe.meal === 'lunch') && recipe.carbs > 85) return true;
  }
  const banned = [...st.dislikes, ...st.excludeFree];
  return names.some((n) => banned.some((b) => b && n.toLowerCase().includes(b.toLowerCase())));
}

/* =========================================================
   PLAN OLUŞTURMA
   ========================================================= */
const DAY_NAMES = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
/* Mutfak ağırlığı: seçili mutfakta kullanıcı değeri (1-5, varsayılan 3),
   seçili olmayan mutfak nadir önerilir (1) */
function cuisineWeight(cuisineId, st) {
  if (!st.cuisines.has(cuisineId)) return 1;
  return (st.cuisineWeights && st.cuisineWeights[cuisineId]) || 3;
}
/* Ağırlıklı tek seçim (rulet çarkı) */
function weightedPick(arr, weightOf) {
  const total = arr.reduce((s, x) => s + weightOf(x), 0);
  let r = Math.random() * total;
  for (const x of arr) {
    r -= weightOf(x);
    if (r <= 0) return x;
  }
  return arr[arr.length - 1];
}
/* Ağırlıklı örnekleme tekrarsız (Efraimidis-Spirakis) */
function weightedSample(arr, k, weightOf) {
  const keyed = arr.map((x) => ({ x, key: Math.pow(Math.random(), 1 / weightOf(x)) }));
  keyed.sort((a, b) => b.key - a.key);
  return keyed.slice(0, k).map((o) => o.x);
}
function satisfiesRules(pick, rules) {
  const counts = {};
  for (const r of pick) for (const t of r.tags) counts[t] = (counts[t] || 0) + 1;
  return rules.every((rule) => (counts[rule.tag] || 0) >= rule.min);
}

/* Kahvaltı: mutfaktan bağımsız; yalnızca kapatılan türler çıkar, hiçbiri kalmazsa hepsi */
function breakfastPool(st, ok) {
  const all = RECIPES.filter((r) => r.meal === 'breakfast' && ok(r));
  const chosen = all.filter((r) => !BREAKFAST_TYPES.some((b) => st.breakfastOff.has(b.id) && b.ids.includes(r.id)));
  return chosen.length ? chosen : all;
}
function poolsFor(st) {
  const sel = st.cuisines;
  const inSel = (r) => sel.has(r.cuisine);
  const ok = (r) => !recipeExcluded(r, st);
  /* Vegan/vejetaryen seçiminde seçili mutfakta yeterli tarif olmayabilir;
     o zaman diyet filtresini tüm mutfaklara uygula */
  const dietStrict = st.diet && st.diet.style !== 'normal';
  const widen = (pool, need) => (pool.length >= need || !dietStrict) ? pool
    : RECIPES.filter((r) => r.meal === pool._meal && ok(r));
  const mk = (meal, extra) => {
    const base = RECIPES.filter((r) => r.meal === meal && (extra ? extra(r) : inSel(r)) && ok(r));
    base._meal = meal;
    return base;
  };
  const dinners = mk('dinner');
  const widened = dinners.length < 5 && dietStrict;
  return {
    dinners: widened ? widen(dinners, 5) : dinners,
    otherDinners: RECIPES.filter((r) => r.meal === 'dinner' && !inSel(r) && ok(r)),
    breakfasts: breakfastPool(st, ok),
    lunches: widen(mk('lunch'), 1),
    desserts: widen(mk('dessert', (r) => inSel(r) || r.cuisine === 'mix'), 1),
    lunchboxes: widen(mk('lunchbox', (r) => inSel(r) || r.cuisine === 'mix'), 1),
    guests: widen(mk('dinner', (r) => r.guest && inSel(r)), 1).filter((r) => r.guest),
    dietWideCuisine: widened,
  };
}

const CUR_MONTH = new Date().getMonth() + 1;
/* Mevsiminde sebze/meyve içeren yemekleri öne çıkar, mevsim dışını geri it */
function seasonFactor(r, st) {
  if (!st.diet || !st.diet.seasonal) return 1;
  const { score } = seasonInfo(r, CUR_MONTH);
  return Math.min(2.5, Math.max(0.35, Math.exp(0.45 * score)));
}
/* Karaciğer dostu: Akdeniz tipi — balık, baklagil, sebze, zeytinyağı öne; kırmızı et, tereyağı/krema, kızartma geri */
const PROCESSED_MEAT = new Set(['schinken (jambon)', 'bratwurst', 'speck (domuz pastırması)', 'sucuk']);
const RED_MEAT = new Set(['dana kıyma', 'kuşbaşı dana et']);
function liverInfo(r) {
  const serves = r.serves || 4;
  const per = (n) => r.ingredients.filter(([x]) => x === n).reduce((a, [, q]) => a + q, 0) / serves;
  const names = r.ingredients.map(([n]) => n);
  return {
    red: names.some((n) => RED_MEAT.has(n)),
    butter: per('tereyağı') > 8 || names.includes('süt kreması') || names.includes('mascarpone'),
    fried: r.steps.some((x) => /kızart/i.test(x)) && per('sıvı yağ') >= 12,
    oliveOil: per('zeytinyağı') >= 6,
    fish: r.tags.includes('balik'),
    legume: r.tags.includes('baklagil'),
    veg: r.tags.includes('sebze') || names.includes('bulgur'),
  };
}
function liverFactor(r, st) {
  if (!st.diet || !st.diet.liver) return 1;
  const i = liverInfo(r);
  let f = 1;
  if (i.red) f *= 0.35;
  if (i.butter) f *= 0.5;
  if (i.fried) f *= 0.5;
  if (i.fish) f *= 1.7;
  if (i.legume) f *= 1.4;
  if (i.veg) f *= 1.3;
  if (i.oliveOil) f *= 1.2;
  return f;
}
/* Diyabet: düşük karbonhidratlı, lifli/baklagilli yemekleri öne çıkar */
function diabetesFactor(r, st) {
  if (!st.diet || !st.diet.diabetes) return 1;
  const legume = r.tags.includes('baklagil');
  const adj = legume ? r.carbs * 0.65 : r.carbs; /* baklagil: lifli, kan şekerini yavaş yükseltir */
  let f = adj <= 35 ? 1.6 : adj <= 55 ? 1.1 : adj <= 75 ? 0.6 : 0.25;
  if (legume || r.tags.includes('sebze') || r.tags.includes('diyabet')) f *= 1.25;
  return f;
}
function tasteFactor(r, taste) {
  if (!taste) return 1;
  if (taste.liked.includes(r.id)) return 4;
  if (taste.disliked.includes(r.id)) return 0.1;
  const w = r.tags.reduce((s, tg) => s + (taste.tagW[tg] || 0), 0);
  return Math.min(3, Math.max(0.3, Math.exp(0.4 * w)));
}

/* ---------- Yan yemekler: ana yemeğe göre gerçek tarifler ---------- */
const STARCH_ING = ['ekmek', 'pirinç', 'bulgur', 'makarna', 'erişte', 'patates', 'tortilla', 'brötchen', 'yufka', 'grieß (irmik)'];
function chooseSides(main, st, opts = {}) {
  const names = main.ingredients.map(([n]) => n);
  const has = (n) => names.includes(n);
  const tg = (x) => main.tags.includes(x);
  const get = (...ids) => ids.map((id) => RECIPE_BY_ID[id]).find((r) => r && !recipeExcluded(r, st));
  const out = [];
  const add = (r) => { if (r && !out.includes(r)) out.push(r); };
  const careful = st.diet && (st.diet.diabetes || st.diet.liver);
  const hasStarch = names.some((n) => STARCH_ING.includes(n))
    || main.ingredients.some(([n, q]) => n === 'un' && q >= 200);

  if (opts.starter && !tg('corba') && !has('kırmızı mercimek')) add(get('yan-corba'));
  if (!hasStarch && !(st.diet && st.diet.diabetes && main.carbs > 30)) {
    if (['cn', 'jp', 'in'].includes(main.cuisine)) add(get('yan-pilav', 'yan-bulgur'));
    else if (['tr', 'gr'].includes(main.cuisine)) add(careful || tg('baklagil') ? get('yan-bulgur', 'yan-pilav') : get('yan-pilav', 'yan-bulgur'));
    else add(get('yan-ekmek', 'yan-pilav'));
  }
  const summer = CUR_MONTH >= 6 && CUR_MONTH <= 10;
  const salad = !(has('marul') || has('salatalık'))
    && (opts.alt || (!summer && has('lahana')) ? get('yan-yesil', 'yan-coban', 'yan-kis-salata')
      : summer ? get('yan-coban', 'yan-yesil') : get('yan-kis-salata', 'yan-yesil'));
  const yog = !has('yoğurt') && ['tr', 'gr'].includes(main.cuisine) && !tg('balik')
    && (summer ? get('yan-cacik', 'yan-yogurt') : get('yan-yogurt', 'yan-cacik'));
  /* Kalan gününde yanındaki değişir: ilk gün salata, ikinci gün yoğurt (ya da başka salata) */
  if (opts.second) add(yog || get('yan-yesil', 'yan-coban', 'yan-kis-salata'));
  else add(salad || yog);
  return out;
}

const mainKind = (r) => ['balik', 'tavuk', 'etli', 'baklagil', 'makarna', 'sebze'].find((x) => r.tags.includes(x)) || 'diger';

/* Hafta içi 4 farklı pratik kahvaltı, hafta sonu vakit isteyenler (krep, börek, sofra…) */
function buildBreakfastWeek(pool, st) {
  const typeOf = (r) => BREAKFAST_TYPES.find((x) => x.ids.includes(r.id)) || { id: r.id, w: 1 };
  const w = (r) => (st.cuisines.has(r.cuisine) || r.cuisine === 'de' ? 3 : 0.4) * (r.id === 'lorlu-tost' ? 0.4 : 1) * diabetesFactor(r, st) * liverFactor(r, st)
    * (r.id === 'vegan-kahvalti' && pool.some((x) => x.id === 'kahvalti-klasik') ? 0.1 : 1);
  /* k farklı tür seç, her türden bir tarif */
  const pick = (list, k) => weightedSample([...new Set(list.map(typeOf))], k, (ty) => ty.w)
    .map((ty) => weightedPick(list.filter((r) => ty.ids ? ty.ids.includes(r.id) : r.id === ty.id), w));
  const slow = pool.filter((r) => r.time > 20 || typeOf(r).id === 'klasik');
  const quick = pool.filter((r) => !slow.includes(r));
  const q = pick(quick.length ? quick : pool, 4);
  const at = (i) => q[i % q.length];
  const week = [at(0), at(1), at(2), at(0), at(3)];
  const rest = pool.filter((r) => !week.includes(r));
  const we = pick(slow.length ? slow : rest.length ? rest : pool, 2);
  return [...week, we[0], we[1] || (rest.length ? weightedPick(rest, w) : at(1))];
}

/* =========================================================
   Haftanın iskeleti: 5 akşam pişer, 2 akşam kalan yenir.
   Pzt tencere (2 gün) → Sal kalan → Çar hızlı (kalanı Per öğle)
   → Per tencere (2 gün) → Cum kalan → Cmt farklı → Paz aile sofrası
   ========================================================= */
function buildPlan(st) {
  const P = Math.max(totalPortions(st.members), 1);
  const scale = P / 4;
  const homeP = st.members.filter((m) => (m.morning || 'ev') === 'ev')
    .reduce((s, m) => s + portionFactor(m.age, m.gender), 0);
  const awayCount = st.members.filter((m) => (m.morning || 'ev') !== 'ev').length;
  const homeScale = homeP / 4;
  const pools = poolsFor(st);
  const activeRules = MUST_RULES.filter((r) => st.mustRules.has(r.id));

  if (pools.dinners.length < 5) {
    return { error: 'Seçimlerinizle (mutfaklar + elemeler) 5 ayrı akşam yemeği kalmadı. Mutfak ekleyin veya bazı elemeleri kaldırın.' };
  }
  if (pools.breakfasts.length === 0 && homeP > 0) {
    return { error: 'Elemelerinizle uygun kahvaltı kalmadı. Lütfen bazı elemeleri kaldırın.' };
  }
  if (awayCount > 0 && pools.lunchboxes.length === 0) {
    return { error: 'Seçimlerinizle uygun beslenme çantası önerisi kalmadı. Lütfen bazı elemeleri kaldırın.' };
  }

  const wOf = (r) => cuisineWeight(r.cuisine, st);
  const bCycle = homeP > 0 ? buildBreakfastWeek(pools.breakfasts, st) : [];
  let lbCycle = [];
  if (awayCount > 0) {
    while (lbCycle.length < 7) lbCycle = lbCycle.concat(weightedSample(pools.lunchboxes, 7, wOf));
    lbCycle = lbCycle.slice(0, 7);
  }
  const fixedCost = bCycle.reduce((s, r) => s + recipeCost(r), 0) * homeScale
    + lbCycle.reduce((s, r) => s + recipeCost(r), 0) * awayCount;

  /* Önhesap: ağırlık, maliyet, yan yemekler */
  const memo = (fn) => { const m = new Map(); return (r) => { if (!m.has(r)) m.set(r, fn(r)); return m.get(r); }; };
  const weight = memo((r) => wOf(r) * tasteFactor(r, st.taste) * seasonFactor(r, st) * diabetesFactor(r, st) * liverFactor(r, st));
  const cost = memo((r) => recipeCost(r));
  const first = memo((r) => chooseSides(r, st));
  const altSide = memo((r) => chooseSides(r, st, { alt: true }));   /* salata bir gün öyle bir gün böyle */
  const second = memo((r) => chooseSides(r, st, { second: true }));
  const family = memo((r) => chooseSides(r, st, { starter: true }));

  /* Yuvaların havuzları */
  const D = pools.dinners;
  const useSurprise = pools.otherDinners.some((r) => r.cuisine !== 'mix') && Math.random() < 0.7;
  const slot = (list, ...fallbacks) => [list, ...fallbacks].find((l) => l.length >= 1) || D;
  const pots = slot(D.filter((r) => KEEPS.has(r.id) && r.time <= 90), D.filter((r) => KEEPS.has(r.id)));
  const quick = slot(D.filter((r) => r.time <= 40), D.filter((r) => r.time <= 60));
  const notSoup = D.filter((r) => !r.tags.includes('corba'));
  const special = useSurprise
    ? slot(pools.otherDinners.filter((r) => r.cuisine !== 'mix' && !r.tags.includes('corba') && r.time <= 75), notSoup)
    : slot(notSoup.filter((r) => r.time <= 75), notSoup);
  const feast = slot(notSoup.filter((r) => r.tags.some((x) => ['misafir', 'firin', 'etli', 'tavuk'].includes(x)) && r.time >= 40),
    notSoup.filter((r) => r.time >= 40), notSoup);
  const slots = [pots, quick, pots, special, feast];

  const mustFree = st.mustFree.trim().toLowerCase();
  const hasFree = (r) => r.ingredients.some(([n]) => n.toLowerCase().includes(mustFree));
  const fresh = memo((r) => r.ingredients.map(([n]) => n).filter((n) => ING[n] && ['sebze', 'sut'].includes(ING[n].cat)));
  const mid = (st.budgetMin + st.budgetMax) / 2;
  const canLunch = (r) => !NOT_FOR_LUNCH.has(r.id) && !r.tags.includes('balik');

  let best = null;
  for (let iter = 0; iter < 800; iter++) {
    const c = [];
    for (const list of slots) {
      let avail = list.filter((r) => !c.includes(r));
      if (!avail.length) avail = D.filter((r) => !c.includes(r));
      c.push(weightedPick(avail, weight));
    }
    const [pot1, fast, pot2, sat, sun] = c;
    const week = [pot1, pot1, fast, pot2, pot2, sat, sun];
    const sides = [first(pot1), second(pot1), altSide(fast), first(pot2), second(pot2), altSide(sat), family(sun)];
    const lunch = canLunch(fast) ? fast : null;

    let total = fixedCost;
    week.forEach((r, i) => { total += (cost(r) + sides[i].reduce((a, x) => a + cost(x), 0)) * scale; });
    if (lunch) total += cost(lunch) * scale;

    const eaten = week.map((r, i) => ({ tags: [...r.tags, ...sides[i].flatMap((x) => x.tags)] }));
    const missed = activeRules.filter((rule) => !satisfiesRules(eaten, [rule])).length;
    const count = (list) => week.filter((r) => r.tags.some((x) => list.includes(x))).length;

    /* Puan: koşullar > bütçe sınırı > sağlık seçenekleri > tat, mevsim, çeşitlilik, ortak malzeme */
    let score = Math.random() * 6 - missed * 60;
    const over = total > st.budgetMax ? total - st.budgetMax : total < st.budgetMin ? (st.budgetMin - total) * 0.5 : 0;
    score -= (over / mid) * 120;
    if (mustFree) score += Math.min(week.filter(hasFree).length, 2) * 12;
    if (lunch) score += 3;
    if (st.taste) c.forEach((r) => { score += st.taste.liked.includes(r.id) ? 5 : st.taste.disliked.includes(r.id) ? -10 : 0; });
    if (st.diet.seasonal) c.forEach((r) => { score += Math.max(-2, Math.min(2, seasonInfo(r, CUR_MONTH).score)) * 1.5; });
    if (st.diet.athlete) score += Math.min(count(PROTEIN_TAGS), 5) * 3;
    if (st.diet.light) score += Math.min(count(LIGHT_TAGS), 4) * 3;
    if (st.diet.diabetes) {
      const avg = week.reduce((a, r, i) => a + r.carbs + sides[i].reduce((x, y) => x + y.carbs, 0), 0) / 7;
      score -= Math.max(0, avg - 45) * 1.5;
    }
    if (st.diet.liver) {
      score -= Math.max(0, week.filter((r) => liverInfo(r).red).length - 2) * 20;
      score -= Math.max(0, 2 - count(['balik'])) * 8;
    }
    /* Hafta içi uzun pişen yemek geri düşer */
    [pot1, pot2].forEach((r) => { score -= Math.max(0, r.time - 60) / 6; });
    const kinds = c.map(mainKind);
    score -= (kinds.length - new Set(kinds).size) * 4;
    for (let i = 1; i < kinds.length; i++) if (kinds[i] === kinds[i - 1]) score -= 4;
    const seen = {};
    c.forEach((r) => new Set(fresh(r)).forEach((n) => { seen[n] = (seen[n] || 0) + 1; }));
    score += Math.min(Object.values(seen).reduce((a, n) => a + (n > 1 ? n - 1 : 0), 0), 8) * 0.7;

    if (!best || score > best.score) best = { week, sides, lunch, score, missed };
  }

  const plan = DAY_NAMES.map((day, i) => ({
    day,
    breakfast: homeP > 0 ? bCycle[i] : null,
    lunchbox: awayCount > 0 ? lbCycle[i] : null,
    dinner: best.week[i],
    sides: best.sides[i],
    left: i === 1 || i === 4,                 /* dünden kalan akşam yemeği */
    lunchLeft: i === 3 && !!best.lunch,       /* öğlen, dün akşamdan kalan */
    surprise: i === 5 && !st.cuisines.has(best.week[5].cuisine) ? { day: 5, cuisine: best.week[5].cuisine } : null,
  }));
  return assemblePlan(st, plan, { rulesSatisfied: best.missed === 0, relaxed: best.missed > 0, pools });
}

/* ---------- Kalan yemek yardımcıları ---------- */
const hasGuest = (day) => !!(day && (state.guests[day.day] || 0) > 0 && state.guestRecipes[day.day]);
/* Akşam yemeği dünden mi kaldı? (dün ya da bugün misafir varsa yeniden pişer) */
function isLeftover(plan, i) {
  return !!plan[i] && !!plan[i].left && i > 0 && !hasGuest(plan[i]) && !hasGuest(plan[i - 1]);
}
/* Öğlen dün akşamdan kalan yemek (elle öğle eklenmişse geçerli değil) */
function lunchLeftover(plan, i) {
  const d = plan[i];
  if (!d || !d.lunchLeft || i === 0 || state.extras.lunches[d.day] || hasGuest(plan[i - 1])) return null;
  return plan[i - 1].dinner;
}
/* Bu akşam pişen yemek kaç öğün yenecek? */
function mealsCooked(plan, i) {
  if (hasGuest(plan[i])) return 1;
  return 1 + (isLeftover(plan, i + 1) ? 1 : 0) + (lunchLeftover(plan, i + 1) ? 1 : 0);
}
function sidesOf(day) {
  return hasGuest(day) ? chooseSides(state.guestRecipes[day.day], state) : (day.sides || []);
}

/* Plan günlerinden özet alanları hesaplar (yeni plan ve kayıttan geri yükleme ortak) */
function assemblePlan(st, plan, extra) {
  const P = Math.max(totalPortions(st.members), 1);
  const scale = P / 4;
  const homeP = st.members.filter((m) => (m.morning || 'ev') === 'ev')
    .reduce((s, m) => s + portionFactor(m.age, m.gender), 0);
  const homeScale = homeP / 4;
  const awayCount = st.members.filter((m) => (m.morning || 'ev') !== 'ev').length;
  const dinners = plan.map((d) => d.dinner);
  const mustFree = st.mustFree.trim().toLowerCase();
  const mustFreeN = mustFree ? dinners.filter((r) => r.ingredients.some(([n]) => n.toLowerCase().includes(mustFree))).length : 0;

  /* Toplamı final plandan taze hesapla */
  let total = 0;
  for (const d of plan) {
    if (d.breakfast) total += recipeCost(d.breakfast) * homeScale;
    if (d.lunchbox) total += recipeCost(d.lunchbox) * awayCount;
    total += recipeCost(d.dinner) * scale;
    (d.sides || []).forEach((x) => { total += recipeCost(x) * scale; });
  }
  plan.forEach((d, i) => { if (d.lunchLeft && i > 0) total += recipeCost(plan[i - 1].dinner) * scale; });

  return {
    plan, scale, homeScale, awayCount, portions: P,
    total, budgetMin: st.budgetMin, budgetMax: st.budgetMax,
    rulesSatisfied: extra.rulesSatisfied, relaxed: !!extra.relaxed,
    mustFreeApplied: !!mustFree && mustFreeN >= 2,
    mustFreeName: st.mustFree.trim(),
    proteinCount: dinners.filter((r) => r.tags.some((t) => PROTEIN_TAGS.includes(t))).length,
    lightCount: dinners.filter((r) => r.tags.some((t) => LIGHT_TAGS.includes(t))).length,
    pools: extra.pools,
  };
}

/* ---------- Bütçe önerisi (haneye göre) ---------- */
const round5 = (v) => Math.max(10, Math.round(v / 5) * 5);
function suggestedBudget(members) {
  const P = Math.max(totalPortions(members), 0.5);
  return { min: round5(P * 13), max: round5(P * 26) };
}

/* ---------- Kalıcı kayıt (plan + işaretler) ---------- */
const SAVE_KEY = 'mp-state-v1';
const RECIPE_BY_ID = Object.fromEntries(RECIPES.map((r) => [r.id, r]));
function serializeState() {
    const pr = state.planResult;
    const ids = (obj) => Object.fromEntries(Object.entries(obj).map(([k, r]) => [k, r.id]));
    const data = {
      cuisines: [...state.cuisines], cuisineWeights: state.cuisineWeights, diet: state.diet,
      members: state.members, budgetMin: state.budgetMin, budgetMax: state.budgetMax,
      budgetTouched: state.budgetTouched,
      allergens: [...state.allergens], dislikes: [...state.dislikes], excludeFree: state.excludeFree,
      equipment: [...state.equipment], taste: state.taste, breakfastOff: [...state.breakfastOff],
      mustRules: [...state.mustRules], mustFree: state.mustFree,
      plan: pr ? pr.plan.map((d) => ({
        day: d.day, b: d.breakfast && d.breakfast.id, lb: d.lunchbox && d.lunchbox.id,
        d: d.dinner.id, s: d.surprise,
        sd: (d.sides || []).map((x) => x.id), lf: !!d.left, ll: !!d.lunchLeft,
      })) : null,
      guests: state.guests, guestRecipes: ids(state.guestRecipes),
      lunches: ids(state.extras.lunches), desserts: ids(state.extras.desserts),
      checked: [...state.checked], pantry: [...state.pantry],
    };
    return data;
}
function saveState(opts = {}) {
  let data;
  try { data = serializeState(); } catch (e) { return; }
  try {
    const ls = langStore();
    if (ls) ls.setItem(SAVE_KEY, JSON.stringify(data));
  } catch (e) { /* kayıt yapılamazsa sessizce yoksay */ }
  if (!opts.localOnly && typeof Sync !== 'undefined') Sync.schedulePush();
}
function loadState(fromData) {
  try {
    let d = fromData;
    if (!d) {
      const ls = langStore();
      const raw = ls && ls.getItem(SAVE_KEY);
      if (!raw) return false;
      d = JSON.parse(raw);
    }
    const byId = (id) => (id ? RECIPE_BY_ID[id] || null : null);
    const recipes = (obj) => {
      const out = {};
      for (const [k, id] of Object.entries(obj || {})) if (RECIPE_BY_ID[id]) out[k] = RECIPE_BY_ID[id];
      return out;
    };
    state.cuisines = new Set(d.cuisines || ['tr']);
    state.cuisineWeights = d.cuisineWeights || {};
    state.diet = Object.assign({ style: 'normal', halal: false, athlete: false, light: false, seasonal: true, diabetes: false, liver: false }, d.diet);
    if (Array.isArray(d.members) && d.members.length) state.members = d.members;
    state.budgetMin = d.budgetMin || state.budgetMin;
    state.budgetMax = d.budgetMax || state.budgetMax;
    state.budgetTouched = !!d.budgetTouched;
    state.allergens = new Set(d.allergens || []);
    state.dislikes = new Set(d.dislikes || []);
    if (Array.isArray(d.equipment)) state.equipment = new Set(d.equipment);
    state.taste = d.taste || null;
    state.breakfastOff = new Set(d.breakfastOff || []);
    if (Array.isArray(d.pantry)) state.pantry = new Set(d.pantry.filter((n) => ING[n]));
    state.excludeFree = d.excludeFree || [];
    state.mustRules = new Set(d.mustRules || []);
    state.mustFree = d.mustFree || '';
    state.planResult = null;
    state.guests = {}; state.guestRecipes = {}; state.checked = new Set();
    state.extras = { lunches: {}, desserts: {} };
    if (Array.isArray(d.plan) && d.plan.length === 7) {
      const plan = d.plan.map((x) => ({
        day: x.day, breakfast: byId(x.b), lunchbox: byId(x.lb), dinner: byId(x.d), surprise: x.s || null,
        sides: (x.sd || []).map(byId).filter(Boolean), left: !!x.lf, lunchLeft: !!x.ll,
      }));
      if (plan.every((x) => x.dinner)) {
        state.guests = d.guests || {};
        state.guestRecipes = recipes(d.guestRecipes);
        state.extras = { lunches: recipes(d.lunches), desserts: recipes(d.desserts) };
        state.checked = new Set(d.checked || []);
        const activeRules = MUST_RULES.filter((r) => state.mustRules.has(r.id));
        state.planResult = assemblePlan(state, plan, {
          rulesSatisfied: satisfiesRules(plan.map((x) => ({ tags: [...x.dinner.tags, ...x.sides.flatMap((y) => y.tags)] })), activeRules),
          relaxed: false, pools: poolsFor(state),
        });
      }
    }
    return true;
  } catch (e) { return false; }
}

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- Alışveriş listesi ---------- */
function roundQty(qty, unit) {
  if (unit === 'g') return Math.max(10, Math.round(qty / 10) * 10);
  if (unit === 'adet') return Math.max(1, Math.round(qty));
  return Math.max(1, Math.round(qty));
}

function dinnerForDay(day, pr) {
  /* Misafir varsa misafir yemeği, yoksa normal akşam yemeği */
  const gCount = state.guests[day.day] || 0;
  if (gCount > 0 && state.guestRecipes[day.day]) {
    return { recipe: state.guestRecipes[day.day], scale: (pr.portions + gCount) / 4 };
  }
  return { recipe: day.dinner, scale: pr.scale };
}

function buildShoppingList(pr) {
  const totals = {};
  const add = (recipe, scale) => {
    for (const [name, qty, optional] of recipe.ingredients) {
      const ing = ING[name];
      if (!ing) continue;
      if (optional && ingAllergens(name).some((a) => state.allergens.has(a))) continue;
      if (!totals[name]) totals[name] = { qty: 0, unit: ing.unit, cat: ing.cat };
      totals[name].qty += qty * scale;
    }
  };
  for (const [i, day] of pr.plan.entries()) {
    if (day.breakfast) add(day.breakfast, pr.homeScale != null ? pr.homeScale : pr.scale);
    const dinner = dinnerForDay(day, pr);
    add(dinner.recipe, dinner.scale);
    sidesOf(day).forEach((x) => add(x, dinner.scale));
    const ll = lunchLeftover(pr.plan, i);
    if (ll) add(ll, pr.scale);
    if (day.lunchbox) add(day.lunchbox, pr.awayCount || 1);
    if (state.extras.lunches[day.day]) add(state.extras.lunches[day.day], pr.scale);
    if (state.extras.desserts[day.day]) add(state.extras.desserts[day.day], pr.scale);
  }
  const items = Object.entries(totals).map(([name, t]) => {
    const qty = roundQty(t.qty, t.unit);
    const best = bestStoreFor(name);
    return {
      name, qty, unit: t.unit, cat: t.cat,
      store: best.store, ppu: best.ppu, real: best.real, date: best.date,
      price: qty * best.ppu,
      checked: state.checked.has(name),
    };
  });
  items.sort((a, b) => a.store.localeCompare(b.store, 'tr') || a.cat.localeCompare(b.cat, 'tr') || a.name.localeCompare(b.name, 'tr'));

  const byStore = {};
  for (const it of items) (byStore[it.store] = byStore[it.store] || []).push(it);
  const grandTotal = items.reduce((s, i) => s + i.price, 0);
  const realCount = items.filter((i) => i.real).length;
  const storeTotals = {};
  for (const [store, storeItems] of Object.entries(byStore)) {
    storeTotals[store] = storeItems.reduce((s, i) => s + i.price, 0);
  }
  return { items, byStore, grandTotal, storeTotals, realCount };
}

/* ---------- Biçimlendirme ---------- */
const fmtEur = (v) => v.toFixed(2).replace('.', state.lang === 'en' ? '.' : ',') + ' €';
const fmtNum = (v) => v.toFixed(1).replace('.', state.lang === 'en' ? '.' : ',');
/* Porsiyon gibi değerler için: 2,15 olduğu gibi, 3,0 tek ondalıkla gösterilir */
const fmtPortion = (v) => {
  const two = v.toFixed(2);
  const s = two.endsWith('0') ? v.toFixed(1) : two;
  return s.replace('.', state.lang === 'en' ? '.' : ',');
};
const fmtQty = (it) => {
  if (it.unit === 'adet') return `${it.qty} ${tUnit('adet')}`;
  if (it.unit === 'g') return `${it.qty} g`;
  if (it.unit === 'tutam') return `${it.qty} ${tUnit('tutam')}`;
  return `${it.qty} ${tUnit('tk')}`;
};
const TR_MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
function fmtDate(ym) {
  if (!ym || ym.length < 7) return '';
  const [y, m] = ym.split('-');
  const d = i18nDict();
  const months = d && d.months ? d.months : TR_MONTHS;
  return `${months[parseInt(m, 10) - 1]} ${y}`;
}
const cuisineName = (id) => tCuisine(id).name;
const displayName = (recipe) => {
  const name = tName(recipe).replace(/\s*\((Misafir|Gäste|Gast|Guests?)\)$/i, '');
  if (!state.allergens.has('gluten')) return name;
  const optBread = recipe.ingredients.some(([n, , opt]) => opt && /ekmek/i.test(n));
  return optBread ? name.replace(/\s*\+\s*(Ekmek|Brot|Bread)$/i, '') : name;
};

/* =========================================================
   UYGULAMA DURUMU & ARAYÜZ
   ========================================================= */
const state = {
  lang: (() => {
    try { return (langStore() && langStore().getItem('mp-lang')) || 'tr'; } catch (e) { return 'tr'; }
  })(),
  cuisines: new Set(['tr']),
  cuisineWeights: { tr: 5 },
  diet: { style: 'normal', halal: false, athlete: false, light: false, seasonal: true, diabetes: false, liver: false },
  members: [
    { age: 35, gender: 'e', morning: 'ev' },
    { age: 33, gender: 'k', morning: 'ev' },
  ],
  budgetMin: 45,
  budgetMax: 90,
  budgetTouched: false, /* kullanıcı bütçeyi elle değiştirdiyse otomatik öneri yapılmaz */
  allergens: new Set(),
  dislikes: new Set(),
  equipment: new Set(['firin', 'blender', 'tost', 'mikrodalga']),
  breakfastOff: new Set(),   /* istenmeyen kahvaltı türleri; boşsa hepsi çıkabilir */
  taste: null,         /* { key, liked:[], disliked:[], tagW:{} } — kaydırmalı tat testi */
  excludeFree: [],
  mustRules: new Set(['baklagil2', 'corba1']),
  mustFree: '',
  guests: {},          /* { günAdı: misafirSayısı } */
  guestRecipes: {},    /* { günAdı: tarif } */
  extras: { lunches: {}, desserts: {} },
  checked: new Set(),
  pantry: new Set(),
  planResult: null,
  shopping: null,
  view: 'home',
};

const $ = (sel) => document.querySelector(sel);
const el = (tag, cls, html) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html != null) n.innerHTML = html;
  return n;
};

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(t._h);
  t._h = setTimeout(() => { t.hidden = true; }, 3600);
}

/* ---------- Görünüm yönetimi ---------- */
function showView(name) {
  state.view = name;
  ['home', 'plan', 'fridge', 'special'].forEach((v) => {
    $(`#view-${v}`).hidden = v !== name;
  });
  document.querySelectorAll('#header-nav .nav-tab').forEach((t) => {
    t.classList.toggle('is-active', t.dataset.view === name);
  });
  markBottomNav();
  window.scrollTo({ top: 0 });
}
/* Alt menü: hangi düğme etkin */
function markBottomNav() {
  const planTab = document.querySelector('.results-tab:not([hidden])');
  const active = state.view === 'plan'
    ? (planTab && planTab.dataset.resultsPanel !== 'plan' ? 'shopping' : 'plan')
    : state.view;
  document.querySelectorAll('.bn-item').forEach((b) => {
    b.classList.toggle('is-active', b.dataset.bn === active);
    b.setAttribute('aria-current', b.dataset.bn === active ? 'page' : 'false');
  });
  const v = $('#view-plan');
  if (v) v.classList.toggle('mode-plan', active === 'plan');
}

/* ---------- Dil değiştirme ---------- */
function renderLangSwitch() {
  const box = $('#lang-switch');
  if (!box) return;
  box.innerHTML = '';
  LANGS.forEach((lg) => {
    const b = el('button', 'lang-btn' + (state.lang === lg ? ' is-active' : ''), lg.toUpperCase());
    b.type = 'button';
    b.setAttribute('data-testid', `button-lang-${lg}`);
    b.setAttribute('aria-pressed', state.lang === lg ? 'true' : 'false');
    b.addEventListener('click', () => setLang(lg));
    box.appendChild(b);
  });
}
function setLang(lang) {
  if (!LANGS.includes(lang) || lang === state.lang) return;
  state.lang = lang;
  try { if (langStore()) langStore().setItem('mp-lang', lang); } catch (e) { /* yoksay */ }
  applyStaticI18n();
  renderLangSwitch();
  renderCuisines();
  renderDiet();
  renderMembers();
  renderAllChips();
  renderFridgeDatalist();
  renderFridge();
  renderSpecials();
  if (state.planResult) renderResults();
  if (state.pantry.size > 0) suggestFromPantry();
  renderShareCard();
}

/* ---------- Mutfak kartları (çoklu seçim) ---------- */
function renderCuisines() {
  const grid = $('#cuisine-grid');
  grid.innerHTML = '';
  CUISINES.filter((c) => c.id !== 'mix').forEach((c) => {
    const on = state.cuisines.has(c.id);
    const w = (state.cuisineWeights[c.id] || 3);
    const ci = tCuisine(c.id);
    const card = el('button', 'cuisine-card' + (on ? ' is-selected' : ''));
    card.type = 'button';
    card.setAttribute('aria-pressed', on ? 'true' : 'false');
    card.setAttribute('data-testid', `card-cuisine-${c.id}`);
    card.innerHTML = `<span class="cuisine-name">${ci.name}</span><span class="cuisine-desc">${ci.desc}</span>`;
    if (on) {
      const wRow = el('div', 'weight-row');
      wRow.setAttribute('role', 'group');
      wRow.setAttribute('aria-label', `${t('Ağırlık')}: ${ci.name}`);
      for (let n = 1; n <= 5; n++) {
        const pip = el('span', 'weight-pip' + (w >= n ? ' is-on' : ''));
        pip.setAttribute('role', 'button');
        pip.setAttribute('tabindex', '0');
        pip.setAttribute('data-testid', `button-weight-${c.id}-${n}`);
        pip.setAttribute('aria-label', `${t('Ağırlık')} ${n}/5`);
        const setW = (e) => {
          e.stopPropagation();
          state.cuisineWeights[c.id] = n;
          renderCuisines();
        };
        pip.addEventListener('click', setW);
        pip.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setW(e); } });
        wRow.appendChild(pip);
      }
      card.appendChild(wRow);
    }
    card.addEventListener('click', () => {
      if (state.cuisines.has(c.id)) {
        state.cuisines.delete(c.id);
        delete state.cuisineWeights[c.id];
      } else {
        state.cuisines.add(c.id);
        if (!state.cuisineWeights[c.id]) state.cuisineWeights[c.id] = 3;
      }
      renderCuisines();
    });
    grid.appendChild(card);
  });
}

/* ---------- Beslenme tercihi ---------- */
function dietExtraOptions() {
  return [
    ['halal', t('Helal (domuz ürünleri hariç)')],
    ['athlete', t('Sporcu (protein ağırlıklı)')],
    ['light', t('Diyet (hafif yemekler öncelikli)')],
    ['seasonal', t('Mevsim sebze-meyveleri öncelikli')],
    ['diabetes', t('Diyabet dostu (şekersiz, karbonhidrat kontrollü)')],
    ['liver', t('Karaciğer dostu (Akdeniz tipi, işlenmiş et ve şeker yok)')],
  ];
}

const DIET_STYLE_LABELS = { normal: 'Hepçil', veg: 'Vejetaryen', vegan: 'Vegan' };
function renderDiet() {
  const group = $('#diet-style-group');
  group.querySelectorAll('button').forEach((b) => {
    b.setAttribute('aria-checked', String(state.diet.style === b.dataset.dietStyle));
    b.classList.toggle('is-active', state.diet.style === b.dataset.dietStyle);
    b.textContent = t(DIET_STYLE_LABELS[b.dataset.dietStyle]);
    b.onclick = () => { state.diet.style = b.dataset.dietStyle; renderDiet(); };
  });
  renderChips('#diet-chips', dietExtraOptions(), new Set(Object.keys(state.diet).filter((k) => k !== 'style' && state.diet[k])), (v) => {
    state.diet[v] = !state.diet[v];
    renderDiet();
  });
}

/* ---------- Üye listesi ---------- */
function renderMembers() {
  const list = $('#members-list');
  list.innerHTML = '';
  state.members.forEach((m, idx) => {
    const row = el('div', 'member-row');
    const ageField = el('label', 'field');
    ageField.innerHTML = `<span>${t('Yaş')}</span>`;
    const ageInput = el('input');
    ageInput.type = 'number'; ageInput.min = 0; ageInput.max = 110; ageInput.value = m.age;
    ageInput.setAttribute('data-testid', `input-age-${idx}`);
    ageInput.setAttribute('aria-label', `${idx + 1}. ${t('kişinin yaşı')}`);
    ageInput.addEventListener('input', () => { m.age = parseInt(ageInput.value, 10) || 0; updatePortionNote(); });
    ageField.appendChild(ageInput);

    const gField = el('label', 'field');
    gField.innerHTML = `<span>${t('Cinsiyet')}</span>`;
    const gSel = el('select');
    gSel.setAttribute('data-testid', `select-gender-${idx}`);
    gSel.setAttribute('aria-label', `${idx + 1}. ${t('kişinin cinsiyeti')}`);
    gSel.innerHTML = `<option value="k"${m.gender === 'k' ? ' selected' : ''}>${t('Kadın')}</option><option value="e"${m.gender === 'e' ? ' selected' : ''}>${t('Erkek')}</option>`;
    gSel.addEventListener('change', () => { m.gender = gSel.value; updatePortionNote(); });
    gField.appendChild(gSel);

    const mField = el('label', 'field field-morning');
    mField.innerHTML = `<span>${t('Sabah programı')}</span>`;
    const mSel = el('select');
    mSel.setAttribute('data-testid', `select-morning-${idx}`);
    mSel.setAttribute('aria-label', `${idx + 1}. ${t('kişinin sabah programı')}`);
    const mVal = m.morning || 'ev';
    mSel.innerHTML = `
      <option value="ev"${mVal === 'ev' ? ' selected' : ''}>${t('Evde kahvaltı')}</option>
      <option value="is"${mVal === 'is' ? ' selected' : ''}>${t('İş — beslenme')}</option>
      <option value="okul"${mVal === 'okul' ? ' selected' : ''}>${t('Okul — beslenme')}</option>`;
    mSel.addEventListener('change', () => { m.morning = mSel.value; updatePortionNote(); });
    mField.appendChild(mSel);

    const rm = el('button', 'btn btn-remove', t('Kaldır'));
    rm.type = 'button';
    rm.setAttribute('data-testid', `button-remove-member-${idx}`);
    rm.setAttribute('aria-label', `${idx + 1}. ${t('kişiyi kaldır')}`);
    rm.addEventListener('click', () => {
      if (state.members.length <= 1) { toast(t('En az bir kişi gerekli.')); return; }
      state.members.splice(idx, 1);
      renderMembers();
    });

    row.append(ageField, gField, mField, rm);
    list.appendChild(row);
  });
  updatePortionNote();
}

function applySuggestedBudget() {
  if (state.budgetTouched) return;
  const s = suggestedBudget(state.members);
  state.budgetMin = s.min;
  state.budgetMax = s.max;
  const mn = $('#budget-min'), mx = $('#budget-max');
  if (mn) mn.value = s.min;
  if (mx) mx.value = s.max;
}

function updatePortionNote() {
  applySuggestedBudget();
  const p = totalPortions(state.members);
  $('#portion-note').textContent =
    `${t('Hane toplamı')}: ${fmtPortion(p)} ${t('porsiyon')} · ${t('yetişkin kadın = 1,0')} · ${t('yetişkin erkek = 1,15')} · ${t('çocuklar yaşa göre daha az')}. ${t('Malzeme miktarları buna göre otomatik ölçeklenir.')}`;
}

/* ---------- Chip grupları ---------- */
function renderChips(containerSel, options, activeSet, onToggle, excludeStyle) {
  const c = $(containerSel);
  c.innerHTML = '';
  c.className = 'chip-group' + (excludeStyle ? ' exclude' : '');
  options.forEach((opt) => {
    const [val, label] = Array.isArray(opt) ? opt : [opt, opt];
    const chip = el('button', 'chip' + (activeSet.has(val) ? ' is-on' : ''), label);
    chip.type = 'button';
    chip.setAttribute('aria-pressed', activeSet.has(val) ? 'true' : 'false');
    chip.setAttribute('data-testid', `chip-${containerSel.replace('#', '')}-${val}`);
    chip.addEventListener('click', () => { onToggle(val); });
    c.appendChild(chip);
  });
}

function renderAllChips() {
  renderChips('#allergen-chips', ALLERGEN_OPTIONS.map((a) => {
    const [val, label] = Array.isArray(a) ? a : [a, a];
    return [val, tAllergen(label)];
  }), state.allergens, (v) => {
    state.allergens.has(v) ? state.allergens.delete(v) : state.allergens.add(v);
    renderAllChips();
  }, true);
  renderChips('#dislike-chips', DISLIKE_OPTIONS.map((d) => [d, tIng(d)]), state.dislikes, (v) => {
    state.dislikes.has(v) ? state.dislikes.delete(v) : state.dislikes.add(v);
    renderAllChips();
  }, true);
  renderChips('#equip-chips', EQUIPMENT.map((e) => [e.id, t(e.label)]), state.equipment, (v) => {
    state.equipment.has(v) ? state.equipment.delete(v) : state.equipment.add(v);
    renderAllChips();
  }, false);
  renderChips('#breakfast-chips', BREAKFAST_TYPES.map((b) => [b.id, t(b.label)]),
    new Set(BREAKFAST_TYPES.map((b) => b.id).filter((id) => !state.breakfastOff.has(id))), (v) => {
    state.breakfastOff.has(v) ? state.breakfastOff.delete(v) : state.breakfastOff.add(v);
    renderAllChips();
  }, false);
  renderChips('#must-chips', MUST_RULES.map((r) => [r.id, tMust(r.id)]), state.mustRules, (v) => {
    state.mustRules.has(v) ? state.mustRules.delete(v) : state.mustRules.add(v);
    renderAllChips();
  }, false);
}

/* ---------- Plan üretimi ---------- */
function startPlanning(forceTaste) {
  if (state.cuisines.size === 0) { toast(t('En az bir mutfak seçin.')); return; }
  if (forceTaste || !state.taste || state.taste.key !== Taste.key()) Taste.start(generateAndShow);
  else generateAndShow();
}
function generateAndShow() {
  if (state.cuisines.size === 0) { toast(t('En az bir mutfak seçin.')); return; }
  const mn = parseFloat($('#budget-min').value);
  const mx = parseFloat($('#budget-max').value);
  if (!(mn >= 10 && mx >= 10 && mn <= mx)) { toast(t('Geçerli bir bütçe aralığı girin (alt ≤ üst).')); return; }
  state.budgetMin = mn; state.budgetMax = mx;
  state.excludeFree = $('#exclude-free').value.split(',').map((s) => s.trim()).filter(Boolean);
  state.mustFree = $('#must-free').value;
  state.guests = {};
  state.guestRecipes = {};
  state.checked = new Set();
  state.extras = { lunches: {}, desserts: {} };

  const result = buildPlan(state);
  if (result.error) { toast(t(result.error)); return; }
  state.planResult = result;
  renderResults();
  saveState();
  $('[data-view="plan"]').hidden = false;
  showView('plan');
  switchTab('plan');
  if (!result.rulesSatisfied) {
    toast(t('Not: Seçimlerinizle tüm şartlar aynı anda karşılanamadı; en yakın plan oluşturuldu.'));
  }
}

function currentTotal() {
  const pr = state.planResult;
  if (!pr) return 0;
  let t = 0;
  for (const [i, day] of pr.plan.entries()) {
    if (day.breakfast) t += recipeCost(day.breakfast) * pr.homeScale;
    if (day.lunchbox) t += recipeCost(day.lunchbox) * (pr.awayCount || 1);
    const dinner = dinnerForDay(day, pr);
    t += recipeCost(dinner.recipe) * dinner.scale;
    sidesOf(day).forEach((x) => { t += recipeCost(x) * dinner.scale; });
    const ll = lunchLeftover(pr.plan, i);
    if (ll) t += recipeCost(ll) * pr.scale;
    if (state.extras.lunches[day.day]) t += recipeCost(state.extras.lunches[day.day]) * pr.scale;
    if (state.extras.desserts[day.day]) t += recipeCost(state.extras.desserts[day.day]) * pr.scale;
  }
  return t;
}

function tagPill(tag) {
  const labels = {
    vegan: 'Vegan', vejetaryen: 'Vejetaryen', balik: 'Balık', pratik: 'Pratik', corba: 'Çorba',
    baklagil: 'Baklagil', tahil: 'Pilav/Bulgur', makarna: 'Makarna', etli: 'Etli', tavuk: 'Tavuk',
    sebze: 'Sebze', misafir: 'Misafir', firin: 'Fırın', ozel: 'Özel', diyabet: 'Şekersiz',
  };
  const label = tTag(tag) || labels[tag];
  return label ? `<span class="tag t-${tag}">${label}</span>` : '';
}

/* ---------- v12: tam tahıl ipucu, yanına önerileri, günlük yürüyüş/su ---------- */
const WHOLEGRAIN = {
  'makarna': 'tam buğday (Vollkorn) önerilir', 'erişte': 'tam buğday (Vollkorn) önerilir',
  'ekmek': 'tam tahıllı (Vollkorn) önerilir', 'brötchen': 'tam tahıllı (Vollkorn) önerilir',
  'tortilla': 'tam buğday (Vollkorn) önerilir', 'un': 'tam buğday unu önerilir',
  'pirinç': 'esmer pirinç (Naturreis) önerilir',
};
function wholegrainHint(name) {
  if (!state.diet.liver && !state.diet.diabetes) return '';
  return WHOLEGRAIN[name] ? ` <em class="wg-hint">(${t(WHOLEGRAIN[name])})</em>` : '';
}
/* Yemekten sonra: küçük öneri (listeye ve maliyete girmez) */
function afterMeal(dayIdx) {
  let xs = state.diet.diabetes
    ? ['1 hurma + birkaç ceviz', 'Az şekerli meyve (elma, armut, çilek)', 'Bir avuç ceviz veya badem', 'Yoğurt üstüne tarçın']
    : ['2–3 hurma', 'Mevsim meyvesi', 'Bir avuç ceviz', 'Birkaç kuru kayısı veya incir'];
  if (state.allergens.has('kuruyemiş')) xs = xs.filter((x) => !/ceviz|badem/.test(x));
  if (state.allergens.has('süt') || state.diet.style === 'vegan') xs = xs.filter((x) => !/Yoğurt/.test(x));
  return xs[dayIdx % xs.length];
}
function wellnessLine() {
  const walk = state.diet.diabetes ? t('Akşam yemeğinden sonra 15 dk yürüyüş')
    : state.diet.liver ? t('30–45 dk tempolu yürüyüş') : t('30 dk yürüyüş');
  return `<div class="wellness-line" data-testid="text-wellness">🚶 ${walk} · 💧 ${t('1,5–2 L su')}</div>`;
}

function renderResults() {
  const r = state.planResult;
  if (!r) return;
  state.shopping = buildShoppingList(r);
  const s = state.shopping;
  const total = currentTotal();
  const selNames = [...state.cuisines].map((id) => `${cuisineName(id)} ×${state.cuisineWeights[id] || 3}`).join(' + ');

  const awayLine = r.awayCount > 0 ? ` · ${r.awayCount} ${t('kişi için günlük beslenme çantası')}` : '';
  $('#results-summary').innerHTML = `
    <h2>${t('Haftalık planınız hazır')}</h2>
    <p>${selNames} · ${state.members.length} ${t('kişi')} · ${fmtPortion(r.portions)} ${t('porsiyon')}${awayLine} ·
    ${t('haftalık tüketim maliyeti')} <strong>${fmtEur(total)}</strong>
    (${t('bütçe aralığınız')} ${fmtEur(r.budgetMin)} – ${fmtEur(r.budgetMax)}) ·
    ${t('tam paket alımlarıyla alışveriş sepeti')} ${fmtEur(s.grandTotal)}</p>`;

  /* ---------- PLAN PANELİ ---------- */
  const planPanel = $('#panel-plan');
  planPanel.innerHTML = '';

  /* Üstte tek satır: haftalık tutar + bütçe durumu + simge düğmeler */
  const status = total < r.budgetMin ? ['is-under', t('bütçenin altında')]
    : total > r.budgetMax ? ['is-over', t('bütçe aşıldı')] : ['is-ok', t('bütçe içinde ✓')];
  const bar = el('div', 'plan-bar');
  bar.innerHTML = `
    <div class="plan-bar-main">
      <span class="plan-bar-total">${fmtEur(total)}<small>/${t('hafta')}</small></span>
      <span class="plan-bar-status ${status[0]}">${status[1]}</span>
    </div>
    <div class="plan-bar-actions">
      <button type="button" class="icon-btn" id="pb-regen" data-testid="button-pb-regen" aria-label="${t('Başka bir plan')}" title="${t('Başka bir plan')}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 0 0-14.3-4.9L4 8M4 3.5V8h4.5M4 13a8 8 0 0 0 14.3 4.9L20 16M20 20.5V16h-4.5"/></svg></button>
      <button type="button" class="icon-btn" id="pb-settings" data-testid="button-pb-settings" aria-label="${t('Ayarları değiştir')}" title="${t('Ayarları değiştir')}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 21v-8M4 9V3M12 21v-10M12 7V3M20 21v-6M20 11V3M1.5 13h5M9.5 7h5M17.5 15h5"/></svg></button>
    </div>`;
  planPanel.appendChild(bar);
  const allLunch = r.plan.every((d, i) => state.extras.lunches[d.day] || lunchLeftover(r.plan, i));
  const weekLunch = el('button', 'week-lunch-btn' + (allLunch ? ' is-on' : ''),
    allLunch ? `✕ ${t('Haftanın öğle yemeklerini kaldır')}` : `☀️ ${t('Tüm haftaya öğle yemeği ekle')}`);
  weekLunch.type = 'button';
  weekLunch.setAttribute('data-testid', 'button-week-lunch');
  weekLunch.addEventListener('click', toggleWeekLunches);
  planPanel.appendChild(weekLunch);
  bar.querySelector('#pb-regen').addEventListener('click', () => $('#btn-regen').click());
  bar.querySelector('#pb-settings').addEventListener('click', () => $('#btn-edit-setup').click());

  /* Ayrıntılar (bütçe çubuğu, açıklamalar) katlanmış durur */
  const details = el('details', 'plan-details');
  details.innerHTML = `<summary>${t('Ayrıntılar ve notlar')}</summary>`;
  details.appendChild(el('div', 'plan-details-summary', $('#results-summary').innerHTML));

  const barWrap = el('div', 'budget-bar-wrap');
  const spanMax = Math.max(r.budgetMax * 1.12, total * 1.05);
  const bandL = (r.budgetMin / spanMax) * 100;
  const bandR = (r.budgetMax / spanMax) * 100;
  const fillW = Math.min(100, (total / spanMax) * 100);
  barWrap.innerHTML = `
    <div class="budget-bar-top">
      <span class="budget-total">${fmtEur(total)}</span>
      <span class="budget-range">${t('Bütçe aralığı:')} ${fmtEur(r.budgetMin)} – ${fmtEur(r.budgetMax)} · ${t('misafir, öğle ve tatlı eklemeleri dahil')}</span>
    </div>
    <div class="budget-track" role="img" aria-label="${fmtEur(total)}">
      <div class="budget-range-band" style="left:${bandL}%; width:${Math.max(bandR - bandL, 0.5)}%"></div>
      <div class="budget-fill" style="width:${fillW}%"></div>
    </div>`;
  details.appendChild(barWrap);
  planPanel.appendChild(details);

  const notes = [];
  if (r.total < r.budgetMin) {
    notes.push(tFmt('Plan bütçe alt sınırınızın {v} altında kaldı — seçimlerinizle daha pahalı bir hafta çıkmadı, bu size tasarruf demek.', { v: fmtEur(r.budgetMin - r.total) }));
  } else if (r.total > r.budgetMax) {
    notes.push(tFmt('Plan bütçe üst sınırınızı {v} aşıyor. Daha uygun mutfaklar ekleyin, elemeleri azaltın veya bütçeyi yükseltin.', { v: fmtEur(r.total - r.budgetMax) }));
  }
  if (state.diet.liver) {
    const red = r.plan.filter((d) => liverInfo(d.dinner).red).length;
    const fish = r.plan.filter((d) => d.dinner.tags.includes('balik')).length;
    notes.push(tFmt('Karaciğer dostu mod: işlenmiş et ve şekerli tarifler çıkarıldı; balık, baklagil, sebze ve zeytinyağlılara öncelik verildi. Bu hafta: {r} gün kırmızı et, {f} gün balık.', { r: red, f: fish }));
  }
  if (state.diet.diabetes) {
    const avg = Math.round(r.plan.reduce((a, d) => a + d.dinner.carbs + (d.sides || []).reduce((x, y) => x + y.carbs, 0), 0) / r.plan.length);
    notes.push(tFmt('Diyabet modu: şekerli tarifler çıkarıldı, düşük karbonhidratlı ve lifli yemeklere öncelik verildi. Akşam yemekleri ortalama ≈ {g} g karbonhidrat/porsiyon.', { g: avg }));
  }
  if (r.mustFreeApplied) notes.push(tFmt('"{x}" içeren en az 2 yemek plana alındı.', { x: escapeHtml(r.mustFreeName) }));
  if (!r.rulesSatisfied) notes.push(t('Bazı şartlar eleme kurallarıyla çakıştığı için uygulanamadı.'));
  if (state.diet.style === 'vegan') notes.push(t('Vegan seçim: tüm tarifler bitkisel.'));
  if (state.diet.style === 'veg') notes.push(t('Vejetaryen seçim: et ve balık içeren tarifler çıkarıldı.'));
  if (state.diet.halal) notes.push(t('Helal seçim: domuz ürünleri (jambon, speck, bratwurst) içeren tarifler çıkarıldı.'));
  if (state.diet.athlete) notes.push(tFmt('Sporcu modu: haftanın {n} akşam yemeği protein ağırlıklı (et, tavuk, balık, baklagil).', { n: r.proteinCount }));
  if (state.diet.light) notes.push(tFmt('Diyet modu: haftanın {n} akşam yemeği hafif (sebze, çorba, balık) ağırlıklı.', { n: r.lightCount }));
  if (r.pools && r.pools.dietWideCuisine) notes.push(t('Seçili mutfakta yeterli uygun tarif olmadığı için tüm mutfaklardan seçim yapıldı.'));
  const cookDays = r.plan.filter((d, i) => !isLeftover(r.plan, i)).length;
  if (cookDays < 7) notes.push(tFmt('Bu hafta {n} akşam yemek pişiyor, diğer akşamlar kalan yeniyor. Kalanı 2 saat içinde buzdolabına koyun, ertesi gün iyice ısıtın.', { n: cookDays }));
  notes.push(t('Tutar tariflerin ve yan yemeklerin malzemesidir; içecek, meyve ve atıştırmalık dahil değildir.'));
  notes.push(t('Yürüyüş ve su önerileri geneldir; doktor sıvı kısıtlaması veya hareket sınırı verdiyse ona uyun.'));
  if (notes.length) details.appendChild(el('p', 'step-hint', notes.join(' ')));

  /* Günler: soldan sağa kaydırmalı kartlar + gün sekmeleri */
  const dayTabs = el('div', 'day-tabs');
  dayTabs.setAttribute('role', 'tablist');
  r.plan.forEach((day, i) => {
    const b = el('button', 'day-tab', DAY_SHORT[state.lang][i]);
    b.type = 'button';
    b.setAttribute('data-testid', `button-daytab-${i}`);
    b.addEventListener('click', () => scrollToDay(i, true));
    dayTabs.appendChild(b);
  });
  planPanel.appendChild(dayTabs);
  const grid = el('div', 'week-grid');
  r.plan.forEach((day, i) => {
    const bScale = r.homeScale != null ? r.homeScale : r.scale;
    const bCost = day.breakfast ? recipeCost(day.breakfast) * bScale : 0;
    const lbCost = day.lunchbox ? recipeCost(day.lunchbox) * (r.awayCount || 1) : 0;
    const dinner = dinnerForDay(day, r);
    const dCost = recipeCost(dinner.recipe) * dinner.scale;
    const lCost = state.extras.lunches[day.day] ? recipeCost(state.extras.lunches[day.day]) * r.scale : 0;
    const dsCost = state.extras.desserts[day.day] ? recipeCost(state.extras.desserts[day.day]) * r.scale : 0;
    const gCount = state.guests[day.day] || 0;
    const sides = sidesOf(day);
    const sCost = sides.reduce((a, x) => a + recipeCost(x), 0) * dinner.scale;
    const leftLunch = lunchLeftover(r.plan, i);
    const llCost = leftLunch ? recipeCost(leftLunch) * r.scale : 0;
    const leftDinner = isLeftover(r.plan, i);
    const cooked = mealsCooked(r.plan, i);

    const card = el('div', 'day-card');
    card.setAttribute('data-testid', `card-day-${i}`);
    card.innerHTML = `
      <div class="day-card-head">
        <span class="day-name">${tDay(day.day)}${gCount > 0 ? ` <span class="guest-badge">${t('misafirli')} (${gCount})</span>` : ''}</span>
        <span class="day-cost">${fmtEur(bCost + dCost + sCost + lCost + llCost + dsCost + lbCost)}</span>
      </div>`;

    const mkMeal = (label, meal, cls, extraBadge, o = {}) => {
      const slot = el('div', 'meal-slot');
      const lab = el('span', 'meal-label', label);
      const btn = el('button', `meal-card ${cls}`);
      btn.type = 'button';
      btn.setAttribute('data-testid', `button-meal-${i}-${label}`);
      const perServing = meal.meal === 'lunchbox'
        ? `${fmtEur(recipeCost(meal))}${t('/kişi')}`
        : `${fmtEur(recipeCost(meal) / meal.serves)}${t('/porsiyon')}`;
      btn.innerHTML = `
        <span class="meal-name">${displayName(meal)}${extraBadge || ''}</span>
        <span class="meal-meta">${o.left ? t('hazır') : `${meal.time} ${t('dk')}`} · ${perServing}${seasonInfo(meal, CUR_MONTH).inS.length && seasonInfo(meal, CUR_MONTH).score > 0 ? ` · <span class="season-badge">🌿 ${t('mevsiminde')}</span>` : ''}${state.diet.diabetes ? ` · <span class="carb-badge">≈ ${meal.carbs} ${t('g KH')}</span>` : ''}</span>`;
      btn.addEventListener('click', () => openModal(meal, { day: day.day, scale: (o.scale || dinner.scale) * (o.cooked || 1), cooked: o.cooked, left: o.left }));
      slot.append(lab, btn);
      return slot;
    };

    if (day.breakfast) card.appendChild(mkMeal(t('Kahvaltı'), day.breakfast, 'is-breakfast'));
    if (day.lunchbox) card.appendChild(mkMeal(t('Beslenme (iş/okul)'), day.lunchbox, 'is-lunchbox'));
    const surpriseBadge = day.surprise ? `<span class="surprise-badge">${cuisineName(day.surprise.cuisine)}</span>` : '';
    /* Öğle: kahvaltı ile akşam arasında */
    if (state.extras.lunches[day.day]) {
      card.appendChild(mkMeal(t('Öğle'), state.extras.lunches[day.day], 'is-lunch'));
    }
    const leftBadge = `<span class="left-badge">${t('dünden kalan')}</span>`;
    if (leftLunch) card.appendChild(mkMeal(t('Öğle'), leftLunch, 'is-lunch is-left', leftBadge, { left: true, scale: r.scale }));
    const cookBadge = cooked > 1 && !leftDinner
      ? `<span class="cook-badge">${isLeftover(r.plan, i + 1) ? t('2 günlük pişir') : t('yarın öğlene de yeter')}</span>` : '';
    card.appendChild(mkMeal(t('Akşam'), dinner.recipe, `is-dinner${leftDinner ? ' is-left' : ''}`,
      (hasGuest(day) ? '' : surpriseBadge) + (leftDinner ? leftBadge : cookBadge), { left: leftDinner, cooked }));
    const sideRow = el('div', 'sides-line', `<span class="meal-label">${t('Yanına')}</span> `);
    sides.forEach((x) => {
      const b = el('button', 'side-chip is-recipe', `${displayName(x)}${state.diet.diabetes && x.carbs >= 5 ? ` <small>≈ ${x.carbs} ${t('g KH')}</small>` : ''}`);
      b.type = 'button';
      b.addEventListener('click', () => openModal(x, { day: day.day, scale: dinner.scale }));
      sideRow.appendChild(b);
    });
    const after = afterMeal(i);
    if (after) sideRow.appendChild(el('span', 'side-chip', t(after)));
    card.appendChild(sideRow);

    if (state.extras.desserts[day.day]) {
      card.appendChild(mkMeal(t('Tatlı'), state.extras.desserts[day.day], 'is-dessert'));
    }

    /* Gün bazlı ekleme düğmeleri */
    const extraRow = el('div', 'extra-row');
    const lunchBtn = el('button', 'btn btn-ghost btn-sm', state.extras.lunches[day.day] || leftLunch ? t('Öğle kaldır') : t('+ Öğle'));
    lunchBtn.type = 'button';
    lunchBtn.setAttribute('data-testid', `button-lunch-${i}`);
    lunchBtn.addEventListener('click', () => toggleExtra('lunches', day.day));
    const dessertBtn = el('button', 'btn btn-ghost btn-sm', state.extras.desserts[day.day] ? t('Tatlı kaldır') : t('+ Tatlı'));
    dessertBtn.type = 'button';
    dessertBtn.setAttribute('data-testid', `button-dessert-${i}`);
    dessertBtn.addEventListener('click', () => toggleExtra('desserts', day.day));
    extraRow.append(lunchBtn, dessertBtn);
    if (gCount === 0) {
      const guestBtn = el('button', 'btn btn-ghost btn-sm', t('+ Misafir'));
      guestBtn.type = 'button';
      guestBtn.setAttribute('data-testid', `button-guest-${i}`);
      guestBtn.addEventListener('click', () => toggleGuest(day.day));
      extraRow.appendChild(guestBtn);
    } else {
      const stepper = el('div', 'guest-stepper');
      stepper.setAttribute('data-testid', `guest-stepper-${i}`);
      const dec = el('button', 'btn btn-ghost btn-sm', '−');
      dec.type = 'button';
      dec.setAttribute('aria-label', t('Misafir azalt'));
      const cnt = el('span', 'guest-count', `${gCount} ${t('misafir')}`);
      const inc = el('button', 'btn btn-ghost btn-sm', '+');
      inc.type = 'button';
      inc.setAttribute('aria-label', t('Misafir artır'));
      const off = el('button', 'btn btn-ghost btn-sm', t('Misafir kaldır'));
      off.type = 'button';
      dec.addEventListener('click', () => adjustGuest(day.day, -1));
      inc.addEventListener('click', () => adjustGuest(day.day, 1));
      off.addEventListener('click', () => toggleGuest(day.day));
      stepper.append(dec, cnt, inc, off);
      extraRow.appendChild(stepper);
    }
    card.appendChild(extraRow);
    card.insertAdjacentHTML('beforeend', wellnessLine());

    grid.appendChild(card);
  });
  planPanel.appendChild(grid);
  grid.addEventListener('scroll', () => {
    clearTimeout(grid._t);
    grid._t = setTimeout(() => {
      const w = grid.firstElementChild ? grid.firstElementChild.offsetWidth : 1;
      const gap = parseFloat(getComputedStyle(grid).columnGap) || 0;
      const idx = Math.round(grid.scrollLeft / (w + gap));
      if (idx !== state.dayIndex) { state.dayIndex = Math.max(0, Math.min(6, idx)); markDayTab(); }
    }, 80);
  });
  if (state.dayIndex == null) state.dayIndex = (new Date().getDay() + 6) % 7; /* bugün (Pzt=0) */
  requestAnimationFrame(() => scrollToDay(state.dayIndex, false));

  /* ---------- ALIŞVERİŞ PANELİ ---------- */
  const shopPanel = $('#panel-shopping');
  shopPanel.innerHTML = '';
  const storeOrder = STORE_LIST.filter((st) => s.byStore[st]);
  for (const store of storeOrder) {
    const storeItems = s.byStore[store];
    const sec = el('section', 'store-section');
    sec.setAttribute('data-testid', `section-store-${store}`);
    const head = el('button', 'store-head');
    head.type = 'button';
    head.setAttribute('aria-expanded', 'true');
    head.setAttribute('data-testid', `button-store-head-${store}`);
    head.innerHTML = `
      <span class="store-name">${store}</span>
      <span class="store-sub">${storeItems.length} ${t('ürün')}</span>
      <span class="store-total">${fmtEur(s.storeTotals[store])}</span>`;
    const body = el('div', 'store-body');
    storeItems.forEach((it) => {
      const row = el('div', 'shop-item' + (it.checked ? ' is-checked' : ''));
      row.setAttribute('data-testid', `row-item-${it.name}`);
      const id = `chk-${it.name.replace(/\s+/g, '-')}`;
      row.innerHTML = `
        <label for="${id}">
          <input type="checkbox" id="${id}"${it.checked ? ' checked' : ''}>
          <span class="shop-item-name">${tIng(it.name)}${wholegrainHint(it.name)}<span class="shop-item-qty"> — ${fmtQty(it)}</span></span>
        </label>
        <span class="shop-item-meta">${it.real ? `<span class="price-badge is-real" title="${t('Open Prices topluluk verisi, ')}${fmtDate(it.date)}">${t('gerçek')} ${fmtDate(it.date)}</span>` : `<span class="price-badge">${t('tahmini')}</span>`}</span>
        <span class="shop-item-price">${fmtEur(it.price)}</span>`;
      const chk = row.querySelector('input');
      chk.addEventListener('change', () => {
        chk.checked ? state.checked.add(it.name) : state.checked.delete(it.name);
        row.classList.toggle('is-checked', chk.checked);
        saveState({ localOnly: true });
        Sync.check(it.name, chk.checked);
      });
      body.appendChild(row);
    });
    head.addEventListener('click', () => {
      const open = body.hidden;
      body.hidden = !open;
      head.setAttribute('aria-expanded', String(open));
    });
    sec.append(head, body);
    shopPanel.appendChild(sec);
  }
  const realPct = s.items.length ? Math.round((s.realCount / s.items.length) * 100) : 0;
  shopPanel.appendChild(el('p', 'shopping-footnote',
    tFmt('Sepet tutarı: {v} (tam paket/gramaj yuvarlamasıyla — tüketim maliyeti bundan düşüktür) · Kalemlerin %{p}si gerçek market fiyatları (Open Prices topluluk verisi, son 12 ay medyanı), kalanı tahmini. Mağazaya ve sezona göre değişebilir.', { v: fmtEur(s.grandTotal), p: realPct })));

  /* ---------- KARŞILAŞTIRMA PANELİ ---------- */
  const cmpPanel = $('#panel-compare');
  cmpPanel.innerHTML = '';
  cmpPanel.appendChild(el('p', 'compare-note',
    t('Aynı sepetin tamamı tek bir markette alınırsa tahmini maliyeti aşağıda. "En uygun" market tek seferde her şeyi almak isteyenler için. Alışveriş listesinde her kalem, gerçek fiyatı olan marketten seçilir.')));
  const rows = STORE_LIST
    .map((store) => {
      let tot = 0, realN = 0;
      for (const it of s.items) {
        const p = unitPrice(it.name, store);
        tot += p.ppu * it.qty;
        if (p.real) realN++;
      }
      return { store, total: tot, realN };
    })
    .sort((a, b) => a.total - b.total);
  const bestStore = rows[0].store;
  const wrap = el('div', 'compare-wrap');
  const table = el('table', 'compare-table');
  table.setAttribute('data-testid', 'table-compare');
  table.innerHTML = `
    <thead><tr><th>${t('Market')}</th><th>${t('Tahmini sepet')}</th><th>${t('Gerçek fiyat')}</th><th>${t('Fark')}</th></tr></thead>
    <tbody>${rows.map((row) => `
      <tr${row.store === bestStore ? ' class="is-best"' : ''}>
        <td>${row.store}${row.store === bestStore ? `<span class="badge-best">${t('En uygun')}</span>` : ''}</td>
        <td>${fmtEur(row.total)}</td>
        <td>${row.realN}/${s.items.length} ${t('kalem')}</td>
        <td>${row.store === bestStore ? '—' : '+' + fmtEur(row.total - rows[0].total)}</td>
      </tr>`).join('')}</tbody>`;
  wrap.appendChild(table);
  cmpPanel.appendChild(wrap);
  cmpPanel.appendChild(el('p', 'shopping-footnote',
    t("Gerçek fiyatlar Open Prices (prices.openfoodfacts.org) topluluk verilerinden; 2025 başından bu yana Almanya'da kaydedilmiş fiyatların market bazındaki medyanıdır.")));
}

/* ---------- Öğle / tatlı ekleme ---------- */
const DAY_SHORT = {
  tr: ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'],
  de: ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'],
  en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
};
function markDayTab() {
  document.querySelectorAll('.day-tab').forEach((b, i) => {
    b.classList.toggle('is-on', i === state.dayIndex);
    b.setAttribute('aria-selected', i === state.dayIndex ? 'true' : 'false');
  });
}
function scrollToDay(i, smooth) {
  const grid = document.querySelector('.week-grid');
  if (!grid || !grid.children[i]) return;
  state.dayIndex = i;
  grid.scrollTo({ left: grid.children[i].offsetLeft - grid.offsetLeft, behavior: smooth ? 'smooth' : 'auto' });
  markDayTab();
}
function pickExtra(kind) {
  const pr = state.planResult;
  const pool = kind === 'lunches' ? pr.pools.lunches : pr.pools.desserts;
  if (!pool.length) return null;
  const used = Object.values(state.extras[kind]);
  let candidates = pool.filter((r) => !used.includes(r));
  if (!candidates.length) candidates = pool;
  return weightedPick(candidates, (x) => cuisineWeight(x.cuisine, state) * seasonFactor(x, state) * diabetesFactor(x, state) * liverFactor(x, state));
}
/* Tüm haftaya öğle yemeği ekle / hepsini kaldır */
function toggleWeekLunches() {
  const pr = state.planResult;
  const days = pr.plan.map((d) => d.day);
  if (days.every((d, i) => state.extras.lunches[d] || lunchLeftover(pr.plan, i))) {
    state.extras.lunches = {};
    toast(t('Haftanın öğle yemekleri kaldırıldı.'));
  } else {
    if (!pr.pools.lunches.length) { toast(t('Seçimlerinizle uygun öğle yemeği kalmadı (eleme çok kısıtlayıcı).')); return; }
    days.forEach((d, i) => { if (!state.extras.lunches[d] && !lunchLeftover(pr.plan, i)) state.extras.lunches[d] = pickExtra('lunches'); });
    toast(t('Haftanın her gününe öğle yemeği eklendi. Malzemeler alışveriş listesine eklendi.'));
  }
  renderResults();
  saveState();
}
function toggleExtra(kind, dayName) {
  const pr = state.planResult;
  const idx = pr.plan.findIndex((d) => d.day === dayName);
  if (kind === 'lunches' && lunchLeftover(pr.plan, idx)) {
    pr.plan[idx].lunchLeft = false;
    renderResults();
    saveState();
    return;
  }
  if (state.extras[kind][dayName]) {
    delete state.extras[kind][dayName];
    renderResults();
    saveState();
    return;
  }
  const pool = kind === 'lunches' ? pr.pools.lunches : pr.pools.desserts;
  if (!pool.length) {
    toast(kind === 'lunches' ? t('Seçimlerinizle uygun öğle yemeği kalmadı (eleme çok kısıtlayıcı).') : t('Seçimlerinizle uygun tatlı kalmadı.'));
    return;
  }
  const used = Object.values(state.extras[kind]);
  let candidates = pool.filter((r) => !used.includes(r));
  if (!candidates.length) candidates = pool;
  state.extras[kind][dayName] = weightedPick(candidates, (x) => cuisineWeight(x.cuisine, state) * seasonFactor(x, state) * diabetesFactor(x, state) * liverFactor(x, state));
  renderResults();
  saveState();
}

/* ---------- Misafir (gün bazlı) ---------- */
function toggleGuest(dayName) {
  const pr = state.planResult;
  if (state.guests[dayName]) {
    delete state.guests[dayName];
    delete state.guestRecipes[dayName];
  } else {
    state.guests[dayName] = 2;
    const pool = pr.pools.guests.length ? pr.pools.guests : pr.pools.dinners;
    const used = Object.values(state.guestRecipes);
    let candidates = pool.filter((r) => !used.includes(r));
    if (!candidates.length) candidates = pool;
    state.guestRecipes[dayName] = weightedPick(candidates, (x) => cuisineWeight(x.cuisine, state) * seasonFactor(x, state) * diabetesFactor(x, state) * liverFactor(x, state));
    toast(`${tDay(dayName)}: ${t('Misafir menüsü eklendi. Malzemeler otomatik artırılır.')}`);
  }
  renderResults();
  saveState();
}
function adjustGuest(dayName, delta) {
  const cur = state.guests[dayName] || 0;
  const next = Math.min(12, Math.max(1, cur + delta));
  state.guests[dayName] = next;
  renderResults();
  saveState();
}

/* ---------- Sekmeler ---------- */
function switchTab(name) {
  document.querySelectorAll('.plan-tabs .nav-tab').forEach((t) => t.classList.toggle('is-active', t.dataset.resultsTab === name));
  document.querySelectorAll('.results-tab').forEach((p) => { p.hidden = p.dataset.resultsPanel !== name; });
  markBottomNav();
}

/* ---------- Tarif modalı ---------- */
function openModal(recipe, ctx) {
  const r = state.planResult;
  const isLb = recipe.meal === 'lunchbox';
  const isSpecial = recipe.meal === 'special';
  const scale = isLb ? 1 : (ctx && ctx.scale ? ctx.scale : (r ? r.scale : 1));
  const cost = recipeCost(recipe) * (isLb ? (r && r.awayCount) || 1 : scale);
  const perLabel = isSpecial ? `${fmtEur(recipeCost(recipe))} ${t('(4 kişilik)')}`
    : isLb ? `${fmtEur(recipeCost(recipe))}${t('/kişi')}`
    : `${fmtEur(recipeCost(recipe) / recipe.serves)}${t('/porsiyon')}`;
  const modal = $('#modal-inner');
  modal.innerHTML = `
    <button type="button" class="modal-close" data-testid="button-modal-close" aria-label="${t('Kapat')}">${t('Kapat')} ✕</button>
    <h3 id="modal-title">${displayName(recipe)}</h3>
    <p class="modal-sub">${tMealLabel(recipe.meal)} · ${cuisineName(recipe.cuisine)} · ${recipe.time} ${t('dk')} · ${perLabel}${isSpecial ? '' : ` · ${t('hane için:')} ${fmtEur(cost)}`}</p>
    <div class="tag-row">${recipe.tags.filter((t) => !['kahvalti', 'lunch'].includes(t)).map(tagPill).join('')}</div>
    ${ctx && ctx.left ? `<p class="batch-note">${t('Dün pişti. Sıcak yenen bir yemekse iyice ısıtın. Aşağıdaki miktar bu öğünün payıdır.')}</p>`
      : ctx && ctx.cooked > 1 ? `<p class="batch-note">${tFmt('Miktarlar {n} öğün içindir. Kalanı 2 saat içinde buzdolabına koyun.', { n: ctx.cooked })}</p>` : ''}
    <h4>${isLb ? t('Malzemeler (kişi başı)') : isSpecial ? t('Malzemeler') : t('Malzemeler (haneye göre ölçekli)')}</h4>
    <ul class="ingredients">${recipe.ingredients.map(([name, qty]) => {
      const ing = ING[name];
      const q = roundQty(qty * (isSpecial ? 1 : scale), ing.unit);
      const unit = ing.unit === 'g' ? 'g' : tUnit(ing.unit);
      return `<li><span>${tIng(name)}${wholegrainHint(name)}</span><span>${q} ${unit}</span></li>`;
    }).join('')}</ul>
    ${diabetesBlock(recipe)}
    ${liverBlock(recipe)}
    ${seasonLine(recipe)}
    ${equipTips(recipe)}
    <h4>${t('Hazırlanışı')}</h4>
    <ol class="steps">${tSteps(recipe).map((s) => `<li>${s}</li>`).join('')}</ol>
    ${nutritionBlock(recipe)}`;
  $('#modal').hidden = false;
  document.body.style.overflow = 'hidden';
  modal.querySelector('.modal-close').addEventListener('click', closeModal);
}
function nutritionBlock(recipe) {
  const list = nutritionOf(recipe);
  if (!list.length) return '';
  return `<h4>${t('Besin değeri ve faydaları')}</h4>
    <ul class="nutri-list">${list.map(({ key, sources }) => {
      const n = NUTRIENTS[key];
      return `<li><span class="nutri-icon" aria-hidden="true">${n.icon}</span>
        <div><strong>${t(n.label)}</strong> — ${t(n.benefit)}
        <span class="nutri-src">${t('Kaynağı:')} ${[...new Set(sources)].map(tIng).join(', ')}</span></div></li>`;
    }).join('')}</ul>
    <p class="nutri-note">${t('Genel bilgilendirmedir, tıbbi tavsiye değildir. Değerler malzemelerin bilinen başlıca besin kaynaklarına göre gösterilir.')}</p>`;
}
function diabetesBlock(recipe) {
  if (!state.diet.diabetes) return '';
  const names = recipe.ingredients.map(([n]) => n);
  const has = (...xs) => xs.some((x) => names.includes(x));
  const tips = [];
  if (recipe.tags.includes('baklagil')) tips.push(t('Baklagiller lifli olduğu için kan şekerini daha yavaş yükseltir.'));
  if (has('pirinç')) tips.push(t('Beyaz pirinç yerine bulgur veya esmer pirinç kullanın, porsiyonu küçük tutun.'));
  if (has('makarna', 'erişte')) tips.push(t('Tam buğday makarna tercih edin ve al dente pişirin.'));
  if (has('patates')) tips.push(t('Patates porsiyonunu küçük tutun, yanına bol salata ekleyin.'));
  if (has('ekmek', 'brötchen', 'simit', 'croissant')) tips.push(t('Beyaz ekmek yerine tam tahıllı ekmek seçin.'));
  if (recipe.carbs > 60) tips.push(t('Karbonhidratı yüksek bir yemek: porsiyonu küçültüp yanına salata veya yoğurt ekleyin.'));
  const ke = (recipe.carbs / 10).toLocaleString(state.lang, { maximumFractionDigits: 1 });
  return `<div class="diabetes-box">
    <p class="diabetes-carbs"><strong>≈ ${recipe.carbs} ${t('g karbonhidrat / porsiyon')}</strong> · ≈ ${ke} ${t('KE')}</p>
    ${tips.map((x) => `<p>• ${x}</p>`).join('')}
    <p class="nutri-note">${t('Karbonhidrat değerleri malzemelerden hesaplanan tahminlerdir. Doktorunuzun veya diyetisyeninizin önerileri her zaman önceliklidir.')}</p>
  </div>`;
}
function liverBlock(recipe) {
  if (!state.diet.liver) return '';
  const i = liverInfo(recipe);
  const names = recipe.ingredients.map(([n]) => n);
  const tips = [];
  if (i.fish) tips.push(t('Balık omega-3 kaynağıdır; haftada 2 kez balık önerilir.'));
  if (i.legume) tips.push(t('Baklagiller lif ve bitkisel protein sağlar, karaciğer dostu beslenmenin temelidir.'));
  if (i.red) tips.push(t('Kırmızı eti haftada 1–2 kezle sınırlayın ve yağsız kısımları seçin.'));
  if (names.includes('tereyağı')) tips.push(t('Tereyağı yerine zeytinyağı kullanın.'));
  if (names.includes('süt kreması') || names.includes('mascarpone')) tips.push(t('Krema yerine süzme yoğurt kullanabilirsiniz.'));
  if (i.fried) tips.push(t('Kızartmak yerine fırında, ızgarada veya haşlayarak pişirin.'));
  if (names.some((n) => ['ekmek', 'brötchen', 'simit', 'croissant', 'pirinç', 'makarna'].includes(n))) tips.push(t('Beyaz ekmek, pirinç ve makarna yerine tam tahıllı olanları seçin.'));
  if (!tips.length) tips.push(t('Bu yemek karaciğer dostu beslenmeye uygundur.'));
  return `<div class="liver-box">
    <p><strong>🫒 ${t('Karaciğer dostu öneriler')}</strong></p>
    ${tips.map((x) => `<p>• ${x}</p>`).join('')}
    <p class="nutri-note">${t('Genel Akdeniz tipi beslenme önerileridir. Tuz veya protein sınırı gibi özel kısıtlamalar için doktorunuzun önerisi önceliklidir.')}</p>
  </div>`;
}
function seasonLine(recipe) {
  const { inS, outS } = seasonInfo(recipe, CUR_MONTH);
  if (!inS.length && !outS.length) return '';
  const parts = [];
  if (inS.length) parts.push(`🌿 ${t('Şu an mevsiminde:')} ${inS.map(tIng).join(', ')}`);
  if (outS.length) parts.push(`❄️ ${t('Mevsim dışı (ithal/sera):')} ${outS.map(tIng).join(', ')}`);
  return `<div class="season-line">${parts.map((x) => `<p>${x}</p>`).join('')}</div>`;
}
function equipTips(recipe) {
  const eq = state.equipment;
  const tips = [];
  const needs = recipe.needs || [];
  if (needs.includes('firin') && !eq.has('firin') && eq.has('airfryer')) tips.push(t('Fırın yerine airfryer kullanabilirsiniz: sıcaklığı ~20 °C düşürün, süreyi biraz kısaltın.'));
  if (needs.includes('blender') && !eq.has('blender')) tips.push(t('Blender yoksa çatal veya patates eziciyle ezin; çorbaları taneli de servis edebilirsiniz.'));
  if (needs.includes('tost') && !eq.has('tost')) tips.push(t('Tost makinesi yoksa tavada, üzerine bir kapak bastırarak kızartın.'));
  if (needs.includes('mangal') && !eq.has('mangal')) tips.push(t('Izgara yoksa döküm tavada veya fırının ızgara ayarında pişirin.'));
  if (eq.has('duduklu') && recipe.tags.some((tg) => tg === 'baklagil' || tg === 'etli')) tips.push(t('Düdüklü tencerede pişirme süresi yaklaşık yarıya iner.'));
  if (!tips.length) return '';
  return `<div class="equip-tips">${tips.map((x) => `<p>🍳 ${x}</p>`).join('')}</div>`;
}

/* =========================================================
   v8: TAT TESTİ — sağa kaydır: beğendim, sola: beğenmedim
   ========================================================= */
const TAG_EMOJI = [
  ['balik', '🐟'], ['corba', '🍲'], ['makarna', '🍝'], ['tavuk', '🍗'], ['etli', '🥩'],
  ['baklagil', '🫘'], ['firin', '🥘'], ['sebze', '🥗'], ['tahil', '🍚'],
];
function recipeEmoji(r) {
  const hit = TAG_EMOJI.find(([tg]) => r.tags.includes(tg));
  return hit ? hit[1] : '🍽️';
}
const CUISINE_HUE = { tr: 12, it: 130, fr: 220, de: 40, gr: 200, cn: 0, in: 30, mx: 90, jp: 340 };
const Taste = {
  deck: [], shown: new Set(), liked: [], disliked: [], tagW: {}, perCuisine: 3, done: 0, total: 0,
  key() { return [...state.cuisines].sort().join(',') + '|' + state.diet.style; },
  candidates(cuisine) {
    return RECIPES.filter((r) => r.meal === 'dinner' && r.cuisine === cuisine
      && !recipeExcluded(r, state) && !this.shown.has(r.id));
  },
  /* Aynı mutfaktan, beğenilmeyene en az benzeyen bir yemek seç */
  pickFrom(cuisine, avoidTags) {
    const c = this.candidates(cuisine);
    if (!c.length) return null;
    const score = (r) => {
      const overlap = avoidTags ? r.tags.filter((tg) => avoidTags.includes(tg) && tg !== 'pratik' && tg !== 'vejetaryen' && tg !== 'vegan').length : 0;
      const novelty = r.tags.filter((tg) => !this.seenTags.has(tg)).length;
      return novelty - overlap * 3 + Math.random();
    };
    c.sort((a, b) => score(b) - score(a));
    return c[0];
  },
  start(onDone) {
    this.onDone = onDone;
    this.shown = new Set(); this.seenTags = new Set();
    this.liked = []; this.disliked = []; this.tagW = {}; this.deck = [];
    const cs = [...state.cuisines];
    this.perCuisine = cs.length === 1 ? 6 : cs.length === 2 ? 4 : 3;
    const limit = Math.min(12, this.perCuisine * cs.length);
    for (let round = 0; round < this.perCuisine; round++) {
      for (const c of cs) {
        if (this.deck.length >= limit) break;
        const r = this.pickFrom(c, null);
        if (r) { this.deck.push(r); this.shown.add(r.id); r.tags.forEach((tg) => this.seenTags.add(tg)); }
      }
    }
    this.extra = 0;
    this.total = this.deck.length; this.done = 0;
    if (!this.deck.length) { this.finish(); return; }
    $('#taste').hidden = false;
    document.body.style.overflow = 'hidden';
    this.render();
  },
  vote(like) {
    const r = this.deck.shift();
    if (!r) return;
    this.done++;
    const delta = like ? 1 : -1;
    r.tags.filter((tg) => tg !== 'pratik').forEach((tg) => { this.tagW[tg] = (this.tagW[tg] || 0) + delta; });
    (like ? this.liked : this.disliked).push(r.id);
    /* Beğenilmezse aynı mutfaktan farklı türde bir öneri daha (en fazla 4 ek kart) */
    if (!like && this.extra < 4) {
      const alt = this.pickFrom(r.cuisine, r.tags);
      if (alt) { this.deck.unshift(alt); this.shown.add(alt.id); this.extra++; this.total++; }
    }
    if (!this.deck.length) this.finish(); else this.render();
  },
  finish() {
    state.taste = { key: this.key(), liked: this.liked, disliked: this.disliked, tagW: this.tagW };
    this.close();
    if (this.onDone) this.onDone();
  },
  /* Yarıda bırakılırsa o ana kadarki oylar kullanılır */
  skip() { this.finish(); },
  close() {
    $('#taste').hidden = true;
    document.body.style.overflow = '';
  },
  render() {
    const r = this.deck[0];
    const stage = $('#taste-stage');
    const hue = CUISINE_HUE[r.cuisine] != null ? CUISINE_HUE[r.cuisine] : 140;
    const ings = r.ingredients.filter(([n]) => !['tuz', 'karabiber', 'sıvı yağ', 'su'].includes(n)).slice(0, 5).map(([n]) => tIng(n)).join(' · ');
    $('#taste-progress').textContent = tFmt('{a} / {b}', { a: this.done + 1, b: this.total });
    stage.innerHTML = `
      <article class="taste-card" id="taste-card" data-testid="card-taste" style="--hue:${hue}">
        <div class="taste-visual"><span class="taste-emoji" aria-hidden="true">${recipeEmoji(r)}</span>
          <span class="taste-cuisine">${cuisineName(r.cuisine)}</span></div>
        <div class="taste-body">
          <h3>${displayName(r)}</h3>
          <p class="taste-meta">${r.time} ${t('dk')} · ${fmtEur(recipeCost(r) / r.serves)}${t('/porsiyon')}</p>
          <p class="taste-ings">${ings}</p>
          <div class="tag-row">${r.tags.filter((tg) => tg !== 'pratik').map(tagPill).join('')}</div>
        </div>
        <span class="taste-stamp like">${t('BEĞENDİM')}</span>
        <span class="taste-stamp nope">${t('GEÇ')}</span>
      </article>`;
    this.bindDrag($('#taste-card'));
  },
  bindDrag(card) {
    let x0 = null, dx = 0;
    const move = (e) => {
      if (x0 === null) return;
      dx = e.clientX - x0;
      card.style.transform = `translateX(${dx}px) rotate(${dx / 18}deg)`;
      card.classList.toggle('is-like', dx > 40);
      card.classList.toggle('is-nope', dx < -40);
    };
    const up = () => {
      if (x0 === null) return;
      x0 = null;
      if (Math.abs(dx) > 90) this.fling(dx > 0);
      else { card.style.transition = 'transform .2s'; card.style.transform = ''; card.classList.remove('is-like', 'is-nope'); }
    };
    card.addEventListener('pointerdown', (e) => { x0 = e.clientX; dx = 0; card.style.transition = 'none'; card.setPointerCapture(e.pointerId); });
    card.addEventListener('pointermove', move);
    card.addEventListener('pointerup', up);
    card.addEventListener('pointercancel', up);
  },
  fling(like) {
    const card = $('#taste-card');
    if (!card) { this.vote(like); return; }
    card.style.transition = 'transform .25s ease-in, opacity .25s';
    card.style.transform = `translateX(${like ? 420 : -420}px) rotate(${like ? 18 : -18}deg)`;
    card.style.opacity = '0';
    setTimeout(() => this.vote(like), 220);
  },
};

function closeModal() {
  $('#modal').hidden = true;
  document.body.style.overflow = '';
}

/* =========================================================
   DOLAPTAN YEMEK
   ========================================================= */
function renderFridgeDatalist() {
  const dl = $('#fridge-datalist');
  /* Seçili dilde gösterilir; eşleştirme hem çeviriye hem Türkçe ada bakar */
  dl.innerHTML = Object.keys(ING)
    .map((n) => tIng(n))
    .sort((a, b) => a.localeCompare(b, state.lang))
    .map((n) => `<option value="${escapeHtml(n)}">`).join('');
}

function renderFridgeChips() {
  const c = $('#fridge-chips');
  c.innerHTML = '';
  state.pantry.forEach((name) => {
    const chip = el('button', 'chip is-on', `${tIng(name)} ✕`);
    chip.type = 'button';
    chip.setAttribute('data-testid', `chip-pantry-${name}`);
    chip.setAttribute('aria-label', `${tIng(name)} ${t('çıkar')}`);
    chip.addEventListener('click', () => {
      state.pantry.delete(name);
      renderFridge();
      saveState();
    });
    c.appendChild(chip);
  });
}

function addPantryItem() {
  const input = $('#fridge-input');
  const raw = input.value.trim().toLowerCase();
  if (!raw) { suggestFromPantry(); return; }
  /* En yakın malzeme adını bul (tam eşleşme veya başlangıç) */
  const names = Object.keys(ING);
  const lc = (s) => s.toLocaleLowerCase(state.lang);
  const labels = (n) => [lc(n), lc(tIng(n))];
  let match = names.find((n) => labels(n).some((l) => l === raw))
    || names.find((n) => labels(n).some((l) => l.startsWith(raw)))
    || names.find((n) => labels(n).some((l) => l.includes(raw)));
  if (!match) { toast(tFmt('"{x}" malzeme listesinde yok. Listeden seçmeyi deneyin.', { x: raw })); return; }
  state.pantry.add(match);
  input.value = '';
  renderFridge();
  saveState();
}
/* Barkodu olmayan sebze, meyve ve kasap ürünleri: tek dokunuş; bu ay mevsiminde olanlar önde */
function renderQuickPantry() {
  const skip = ['dondurulmuş bezelye', 'karışık berry (donmuş)'];
  const of = (...cats) => Object.keys(ING).filter((n) => cats.includes(ING[n].cat) && !skip.includes(n));
  const inSeason = (n) => (ING_SEASON[n] && ING_SEASON[n].includes(CUR_MONTH) ? 0 : 1);
  const groups = [
    [t('Sebze ve meyve'), of('sebze', 'meyve').sort((a, b) => inSeason(a) - inSeason(b))],
    [t('Et, balık, yumurta, ekmek'), ['yumurta', 'ekmek', 'dana kıyma', 'kuşbaşı dana et', 'tavuk göğsü', 'tavuk but', 'somon fileto'].filter((n) => ING[n])],
  ];
  const host = $('#quick-pantry');
  host.innerHTML = '';
  groups.forEach(([title, names]) => {
    host.appendChild(el('p', 'quick-title', title));
    const g = el('div', 'chip-group');
    names.forEach((n) => {
      const on = state.pantry.has(n);
      const b = el('button', 'chip' + (on ? ' is-on' : ''), tIng(n));
      b.type = 'button';
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.setAttribute('data-testid', `quick-${n}`);
      b.addEventListener('click', () => {
        state.pantry.has(n) ? state.pantry.delete(n) : state.pantry.add(n);
        renderFridge();
        saveState();
      });
      g.appendChild(b);
    });
    host.appendChild(g);
  });
}
function renderFridge() {
  renderFridgeChips();
  renderQuickPantry();
  if ($('#fridge-results').children.length) suggestFromPantry();
}

function suggestFromPantry() {
  const out = $('#fridge-results');
  out.innerHTML = '';
  if (state.pantry.size === 0) {
    out.appendChild(el('p', 'step-hint', t('Önce dolabınızdaki birkaç malzemeyi ekleyin.')));
    return;
  }
  const candidates = RECIPES
    .filter((r) => ['dinner', 'breakfast', 'lunch', 'dessert', 'lunchbox'].includes(r.meal))
    .filter((r) => !recipeExcluded(r, state))
    .map((r) => {
      const req = r.ingredients.filter(([n, , opt]) => !opt);
      const matched = req.filter(([n]) => state.pantry.has(n));
      const missing = req.filter(([n]) => !state.pantry.has(n));
      return { r, total: req.length, matched: matched.length, missing };
    })
    /* Yaratıcı mod: az malzemeyle bile niş tarifler — eşik düşük,
       küçük tarifler (az zorunlu malzeme) tam eşleşmede öne çıkar */
    .filter((c) => c.matched > 0 && (c.matched / c.total >= 0.2 || c.total <= 5))
    .sort((a, b) => {
      const sa = (a.matched / a.total) * 10 + (a.total <= 4 ? 1.5 : 0) + a.matched * 0.15;
      const sb = (b.matched / b.total) * 10 + (b.total <= 4 ? 1.5 : 0) + b.matched * 0.15;
      return sb - sa || a.missing.length - b.missing.length;
    })
    .slice(0, 16);

  if (!candidates.length) {
    out.appendChild(el('p', 'step-hint', t('Bu malzemelerle uygun bir tarif bulunamadı. Birkaç malzeme daha eklemeyi deneyin.')));
    return;
  }

  const head = el('h3', 'fridge-results-title', tFmt('Dolabınıza göre {n} öneri', { n: candidates.length }));
  out.appendChild(head);

  const grid = el('div', 'fridge-grid');
  candidates.forEach((c, i) => {
    const missingCost = c.missing.reduce((s, [n, q]) => s + bestStoreFor(n).ppu * q, 0);
    const card = el('div', 'fridge-card');
    card.setAttribute('data-testid', `card-fridge-${i}`);
    card.innerHTML = `
      <div class="fridge-card-head">
        <span class="meal-name">${displayName(c.r)}</span>
        <span class="surprise-badge">${cuisineName(c.r.cuisine)}</span>
      </div>
      <span class="meal-meta">${tMealLabel(c.r.meal)} · ${c.r.time} ${t('dk')} · ${c.matched}/${c.total} ${t('malzeme dolapta')}</span>
      <div class="missing-box">
        <span class="missing-title">${c.missing.length === 0 ? t('Her şey dolapta') : t('Eksik:')}</span>
        ${c.missing.length ? `<span class="missing-list">${c.missing.map(([n]) => tIng(n)).join(', ')}</span><span class="missing-cost">~${fmtEur(missingCost)}</span>` : ''}
      </div>
      <button type="button" class="btn btn-outline btn-sm" data-testid="button-fridge-recipe-${i}">${t('Tarifi gör')}</button>`;
    card.querySelector('button').addEventListener('click', () => openModal(c.r, { scale: 1 }));
    grid.appendChild(card);
  });
  out.appendChild(grid);
}

/* =========================================================
   ÖZEL TARİFLER
   ========================================================= */
function renderSpecials() {
  const grid = $('#special-grid');
  grid.innerHTML = '';
  RECIPES.filter((r) => r.meal === 'special').forEach((r, i) => {
    const card = el('div', 'special-card');
    card.setAttribute('data-testid', `card-special-${i}`);
    card.innerHTML = `
      <div class="fridge-card-head">
        <span class="meal-name">${tName(r)}</span>
        <span class="surprise-badge">${cuisineName(r.cuisine)}</span>
      </div>
      <span class="meal-meta">${r.time} ${t('dk')} · ${r.tags.filter((t) => t !== 'ozel').map(tagPill).join(' ')}</span>
      <span class="meal-meta">${t('Tahmini malzeme maliyeti:')} ${fmtEur(recipeCost(r))}</span>
      <button type="button" class="btn btn-outline btn-sm" data-testid="button-special-${i}">${t('Tarifi gör')}</button>`;
    card.querySelector('button').addEventListener('click', () => openModal(r, { scale: 1 }));
    grid.appendChild(card);
  });
}

/* ---------- PWA: yükleme istemi ---------- */
let deferredInstallPrompt = null;
function initInstallPrompt() {
  const btn = $('#button-install');
  if (!btn) return;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    btn.hidden = false;
  });
  btn.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    try { await deferredInstallPrompt.userChoice; } catch (err) { /* yoksay */ }
    deferredInstallPrompt = null;
    btn.hidden = true;
  });
  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    btn.hidden = true;
    toast(t('Uygulama yüklendi.'));
  });
}
initInstallPrompt();

/* ---------- PWA: service worker kaydı ---------- */
try {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      try {
        navigator.serviceWorker.register('./sw.js').catch(() => { /* önizleme ortamında sessizce yoksay */ });
      } catch (e) { /* kısıtlı önizleme ortamında sessizce yoksay */ }
    });
  }
} catch (e) { /* kısıtlı önizleme ortamında sessizce yoksay */ }

/* ---------- Olay bağlama ---------- */
$('#btn-add-member').addEventListener('click', () => {
  state.members.push({ age: 30, gender: 'e', morning: 'ev' });
  renderMembers();
});
$('#btn-generate').addEventListener('click', () => startPlanning(false));
$('#btn-taste-redo').addEventListener('click', () => startPlanning(true));
$('#taste-like').addEventListener('click', () => Taste.fling(true));
$('#taste-nope').addEventListener('click', () => Taste.fling(false));
$('#taste-skip').addEventListener('click', () => Taste.skip());
document.addEventListener('keydown', (e) => {
  if ($('#taste').hidden) return;
  if (e.key === 'ArrowRight') Taste.fling(true);
  if (e.key === 'ArrowLeft') Taste.fling(false);
  if (e.key === 'Escape') Taste.skip();
});
$('#btn-regen').addEventListener('click', () => { generateAndShow(); toast(t('Yeni bir plan oluşturuldu.')); });
$('#btn-edit-setup').addEventListener('click', () => showView('home'));
$('#brand-home').addEventListener('click', () => showView('home'));
document.querySelectorAll('#header-nav .nav-tab').forEach((t) => {
  t.addEventListener('click', () => {
    if (t.dataset.view === 'plan' && !state.planResult) return;
    showView(t.dataset.view);
  });
});

document.querySelectorAll('.plan-tabs .nav-tab').forEach((t) => {
  t.addEventListener('click', () => switchTab(t.dataset.resultsTab));
});
$('#fridge-input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); addPantryItem(); }
});
$('#btn-fridge-suggest').addEventListener('click', () => {
  addPantryItem();
  suggestFromPantry();
  $('#fridge-results').scrollIntoView({ behavior: 'smooth', block: 'start' });
});
$('#modal').addEventListener('click', (e) => { if (e.target === $('#modal')) closeModal(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

['#budget-min', '#budget-max'].forEach((sel) => {
  $(sel).addEventListener('input', () => { state.budgetTouched = true; });
});

/* =========================================================
   Ortak Plan (aile senkronizasyonu) — Supabase
   Aile kodu bilen cihazlar aynı planı ve alışveriş listesini paylaşır.
   ========================================================= */
const SB_URL = 'https://gphqgmanohekuehazizq.supabase.co';
const SB_KEY = 'sb_publishable_hwcWlAx_PPX0SJs9pJMt4w_qNM7ck2Y';
const HH_KEY = 'mp-household-v1';
const CODE_ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function fillSetupInputs() {
  $('#budget-min').value = state.budgetMin;
  $('#budget-max').value = state.budgetMax;
  $('#exclude-free').value = state.excludeFree.join(', ');
  $('#must-free').value = state.mustFree;
}

const Sync = {
  code: null, version: 0, online: true, dirty: false, busy: false, timer: null,

  load() {
    try {
      const raw = langStore() && langStore().getItem(HH_KEY);
      if (raw) { const h = JSON.parse(raw); this.code = h.code || null; this.version = h.version || 0; this.dirty = !!h.dirty; }
    } catch (e) { /* yoksay */ }
  },
  persist() {
    try {
      const ls = langStore();
      if (!ls) return;
      if (this.code) ls.setItem(HH_KEY, JSON.stringify({ code: this.code, version: this.version, dirty: this.dirty }));
      else ls.removeItem(HH_KEY);
    } catch (e) { /* yoksay */ }
  },
  normalize(raw) {
    return String(raw || '').toUpperCase().replace(/[^A-Z2-9]/g, '');
  },
  pretty(code) { return code ? code.slice(0, 5) + '-' + code.slice(5) : ''; },
  newCode() {
    const buf = new Uint32Array(10);
    crypto.getRandomValues(buf);
    return [...buf].map((n) => CODE_ALPHA[n % CODE_ALPHA.length]).join('');
  },
  async rpc(fn, args) {
    const res = await fetch(`${SB_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: SB_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res.json();
  },
  setOnline(v) {
    if (this.online !== v) { this.online = v; renderShareCard(); }
  },
  schedulePush() {
    if (!this.code) return;
    this.dirty = true;
    this.persist();
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.push(), 600);
  },
  async push() {
    if (!this.code || this.busy) return;
    this.busy = true;
    try {
      const v = await this.rpc('mp_save', { p_code: this.code, p_data: serializeState() });
      this.version = v; this.dirty = false; this.persist();
      this.setOnline(true);
    } catch (e) {
      this.setOnline(false);
    } finally { this.busy = false; }
  },
  async check(item, checked) {
    if (!this.code) return;
    try {
      const v = await this.rpc('mp_check', { p_code: this.code, p_item: item, p_checked: checked });
      if (v == null) { this.schedulePush(); return; }
      /* Başka değişiklik araya girdiyse bir sonraki çekmede gelir */
      if (v === this.version + 1) { this.version = v; this.persist(); }
      this.setOnline(true);
    } catch (e) {
      this.setOnline(false);
      this.schedulePush();
    }
  },
  async pull(force) {
    if (!this.code || this.busy) return;
    if (this.dirty) { await this.push(); return; }
    /* Kullanıcı bir alanı düzenlerken ekranı değiştirme */
    const ae = document.activeElement;
    if (!force && ae && (ae.tagName === 'INPUT' || ae.tagName === 'SELECT' || ae.tagName === 'TEXTAREA') && ae.type !== 'checkbox') return;
    this.busy = true;
    try {
      const rows = await this.rpc('mp_get', { p_code: this.code });
      this.setOnline(true);
      const row = rows && rows[0];
      if (row && row.version > this.version) {
        this.version = row.version; this.persist();
        applyRemoteState(row.data);
      }
      return row || null;
    } catch (e) {
      this.setOnline(false);
      return undefined;
    } finally { this.busy = false; }
  },
  async create() {
    this.code = this.newCode(); this.version = 0; this.dirty = true; this.persist();
    await this.push();
    renderShareCard();
    toast(t('Ortak plan başlatıldı. Linki aile üyelerinize gönderin.'));
  },
  async join(raw) {
    const code = this.normalize(raw);
    if (!/^[A-Z2-9]{10}$/.test(code)) { toast(t('Geçersiz aile kodu.')); return; }
    this.code = code; this.version = 0; this.dirty = false; this.persist();
    renderShareCard();
    const row = await this.pull(true);
    if (row === null) {
      /* Bu kodla kayıt yoksa mevcut planı bu koda kaydet */
      this.dirty = true;
      await this.push();
      toast(t('Bu kodla henüz bir plan yok. Mevcut planınız bu koda kaydedildi.'));
    } else if (row === undefined) {
      toast(t('Bağlantı yok — değişiklikler bağlantı gelince gönderilir'));
    } else {
      toast(t('Ortak plana katıldınız.'));
    }
    renderShareCard();
  },
  leave() {
    this.code = null; this.version = 0; this.dirty = false; this.persist();
    renderShareCard();
    toast(t('Ortak plandan ayrıldınız. Plan bu cihazda kalır.'));
  },
  link() {
    return `${location.origin}${location.pathname}?aile=${this.code}`;
  },
  async share() {
    const url = this.link();
    const text = t('Bu linkle Mutfak Planı\'ndaki ortak planımıza katıl:');
    try {
      if (navigator.share) { await navigator.share({ title: 'Mutfak Planı', text, url }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(`${text} ${url}`); toast(t('Link kopyalandı.')); }
    catch (e) { window.prompt(t('Aile kodu'), url); }
  },
};

function applyRemoteState(data) {
  const wasPlan = !!state.planResult;
  loadState(data);
  saveState({ localOnly: true });
  fillSetupInputs();
  renderCuisines();
  renderDiet();
  renderMembers();
  renderAllChips();
  renderFridge();
  if (state.planResult) {
    renderResults();
    $('[data-view="plan"]').hidden = false;
    if (!wasPlan) { showView('plan'); switchTab('plan'); }
  }
  if (wasPlan) toast(t('Ortak plan güncellendi.'));
}

function renderShareCard() {
  const host = $('#share-card');
  if (!host) return;
  if (!Sync.code) {
    host.innerHTML = `
      <h2>${t('Ortak Plan')}</h2>
      <p class="step-hint">${t('Planı ve alışveriş listesini aile üyeleriyle canlı paylaşın. Biri markette ürün işaretlediğinde diğerinde de görünür.')}</p>
      <div class="share-actions">
        <button type="button" class="btn btn-primary" id="btn-share-create" data-testid="button-share-create">${t('Ortak plan başlat')}</button>
      </div>
      <form class="share-join" id="share-join">
        <label class="field">
          <span>${t('Aile kodunuz var mı?')}</span>
          <input type="text" id="share-code-input" inputmode="text" autocomplete="off" autocapitalize="characters" placeholder="XXXXX-XXXXX" data-testid="input-share-code">
        </label>
        <button type="submit" class="btn btn-outline" data-testid="button-share-join">${t('Katıl')}</button>
      </form>`;
    $('#btn-share-create').addEventListener('click', () => Sync.create());
    $('#share-join').addEventListener('submit', (e) => { e.preventDefault(); Sync.join($('#share-code-input').value); });
  } else {
    host.innerHTML = `
      <h2>${t('Ortak Plan')}</h2>
      <p class="share-status ${Sync.online ? 'is-online' : 'is-offline'}" data-testid="text-share-status">
        <span class="share-dot" aria-hidden="true"></span>
        ${Sync.online ? t('Bu cihaz ortak plana bağlı') : t('Bağlantı yok — değişiklikler bağlantı gelince gönderilir')}
      </p>
      <p class="share-code">${t('Aile kodu')}: <strong data-testid="text-share-code">${Sync.pretty(Sync.code)}</strong></p>
      <div class="share-actions">
        <button type="button" class="btn btn-primary" id="btn-share-link" data-testid="button-share-link">${t('Linki paylaş')}</button>
        <button type="button" class="btn btn-ghost" id="btn-share-leave" data-testid="button-share-leave">${t('Ayrıl')}</button>
      </div>`;
    $('#btn-share-link').addEventListener('click', () => Sync.share());
    $('#btn-share-leave').addEventListener('click', () => Sync.leave());
  }
  const pill = $('#share-pill');
  if (pill) {
    pill.hidden = !Sync.code;
    pill.textContent = Sync.code ? `👪 ${t('Ortak plan')} · ${Sync.pretty(Sync.code)}` : '';
    pill.classList.toggle('is-offline', !Sync.online);
  }
}

/* ---------- Alt menü ---------- */
document.querySelectorAll('.bn-item').forEach((b) => {
  b.addEventListener('click', () => {
    const k = b.dataset.bn;
    if (k === 'plan' || k === 'shopping') {
      if (!state.planResult) { toast(t('Önce haftalık planınızı oluşturun.')); showView('home'); return; }
      showView('plan');
      switchTab(k === 'plan' ? 'plan' : 'shopping');
      return;
    }
    showView(k);
  });
});

/* ---------- Başlat ---------- */
const restored = loadState();
if (restored) fillSetupInputs();
Sync.load();
applyStaticI18n();
renderLangSwitch();
renderCuisines();
renderDiet();
renderMembers();
renderAllChips();
renderFridgeDatalist();
renderFridgeChips();
renderSpecials();
renderFridge();
if (state.planResult) {
  renderResults();
  $('[data-view="plan"]').hidden = false;
  showView('plan');
  switchTab('plan');
} else {
  showView('home');
}
renderShareCard();
$('#share-pill').addEventListener('click', () => {
  showView('home');
  $('#share-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
});

/* Davet linkiyle gelindiyse (…?aile=KOD) otomatik katıl */
(function handleInviteLink() {
  let code = null;
  try { code = new URLSearchParams(location.search).get('aile'); } catch (e) { /* yoksay */ }
  if (code) {
    try { history.replaceState(null, '', location.pathname); } catch (e) { /* yoksay */ }
    if (Sync.normalize(code) !== Sync.code) Sync.join(code);
    return;
  }
  if (Sync.code) Sync.pull(true);
})();
setInterval(() => { if (document.visibilityState === 'visible') Sync.pull(false); }, 5000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') Sync.pull(false); });
window.addEventListener('online', () => Sync.pull(true));
