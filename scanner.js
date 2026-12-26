'use strict';
/* =========================================================
   v17: BARKOD OKUYUCU (Dolap)
   Kamera görüntüsü yalnızca telefonda işlenir, kaydedilmez ve gönderilmez.
   Open Food Facts'e sadece barkod numarası gider.
   ========================================================= */

/* Open Food Facts kategorisi → malzeme. Sıra önemli: özelden genele. */
const OFF_CATEGORY = [
  ['kırmızı mercimek', ['red-lentils']], ['nohut', ['chickpeas', 'canned-chickpeas', 'chick-peas']],
  ['kuru fasulye', ['white-beans', 'canned-white-beans', 'haricot-beans']], ['taze fasulye', ['green-beans', 'canned-green-beans', 'frozen-green-beans']],
  ['bulgur', ['bulgur', 'bulgurs']], ['pirinç', ['rices']], ['erişte', ['noodles', 'instant-noodles']], ['makarna', ['pastas']],
  ['grieß (irmik)', ['semolinas', 'wheat-semolinas', 'durum-wheat-semolinas']], ['yufka', ['filo-doughs', 'filo-dough', 'phyllo-dough']],
  ['yulaf', ['oat-flakes', 'rolled-oats', 'rolled-flakes', 'oats']], ['un', ['wheat-flours', 'spelt-flours', 'flours']],
  ['tereyağı', ['butters']], ['zeytinyağı', ['olive-oils']], ['sıvı yağ', ['sunflower-oils', 'rapeseed-oils', 'colza-oils', 'vegetable-oils']],
  ['domates salçası', ['tomato-pastes', 'tomato-concentrates']], ['biber salçası', ['pepper-pastes']],
  ['domates', ['canned-tomatoes', 'peeled-tomatoes', 'tomato-pulps', 'tomato-purees', 'tomatoes', 'passata']],
  ['dana kıyma', ['ground-beef', 'ground-beef-meats', 'minced-beef', 'ground-beef-steaks']],
  ['tavuk göğsü', ['chicken-breasts']], ['tavuk but', ['chicken-thighs', 'chicken-legs', 'chicken-drumsticks']],
  ['somon fileto', ['salmons', 'salmon-fillets', 'smoked-salmons']], ['ton balığı konserve', ['canned-tunas', 'tunas']],
  ['sucuk', ['sucuk', 'sujuk']], ['bratwurst', ['bratwursts']], ['speck (domuz pastırması)', ['bacon', 'lardons', 'smoked-bacon']], ['schinken (jambon)', ['hams', 'white-hams']],
  ['dondurulmuş bezelye', ['peas', 'frozen-peas', 'green-peas', 'canned-peas']], ['mantar', ['mushrooms', 'canned-mushrooms']],
  ['ıspanak', ['spinachs', 'spinach', 'frozen-spinachs']], ['brokoli', ['broccoli', 'frozen-broccoli']],
  ['karışık berry (donmuş)', ['frozen-berries', 'frozen-mixed-berries', 'mixed-berries']],
  ['yoğurt', ['plain-yogurts', 'greek-style-yogurts', 'yogurts']], ['lor', ['quarks', 'cottage-cheeses']], ['süt kreması', ['cooking-creams', 'whipping-creams', 'sour-creams', 'creams']],
  ['mascarpone', ['mascarpone']], ['mozzarella', ['mozzarella']], ['parmesan', ['parmigiano-reggiano', 'grana-padano', 'parmesan-cheeses']],
  ['beyaz peynir', ['feta', 'brined-cheeses', 'greek-feta']], ['kaşar peyniri', ['gouda', 'edam', 'emmentaler', 'butterkase', 'sliced-cheeses', 'cheddar-cheese', 'tilsit', 'maasdam']],
  ['süt', ['uht-milks', 'whole-milks', 'semi-skimmed-milks', 'fresh-milks', 'cow-milks', 'milks']],
  ['yumurta', ['chicken-eggs', 'eggs', 'fresh-eggs']], ['zeytin', ['table-olives', 'olives', 'black-olives', 'green-olives']],
  ['tahin', ['tahini', 'sesame-purees']], ['pekmez', ['grape-molasses', 'molasses']], ['bal', ['honeys']], ['marmelat', ['jams', 'marmalades', 'fruit-spreads']],
  ['tortilla', ['wheat-tortillas', 'tortillas', 'corn-tortillas']], ['brötchen', ['bread-rolls', 'buns']], ['croissant', ['croissants']], ['ekmek', ['breads']],
  ['ceviz', ['walnuts', 'walnut-kernels']], ['bitter çikolata', ['dark-chocolates']], ['kakao', ['cocoa-powders', 'cocoa-powder']], ['bisküvi', ['biscuits']],
  ['şeker', ['white-sugars', 'granulated-sugars', 'cane-sugars', 'sugars']], ['tuz', ['salts', 'sea-salts']], ['kahve', ['coffees']], ['maya', ['yeasts', 'baker-s-yeast', 'dry-yeasts']],
  ['hardal', ['mustards']], ['soya sosu', ['soy-sauces']], ['nori', ['nori-seaweeds', 'nori']], ['köri', ['curry-powders']], ['zerdeçal', ['turmeric']],
  ['kimyon', ['cumin', 'cumin-seeds']], ['tarçın', ['cinnamon', 'ground-cinnamon']], ['karabiber', ['black-peppers', 'peppers-spices']], ['kekik', ['oregano', 'thyme']], ['vanilya', ['vanilla-sugars']],
];
/* Hazır yemek vb.: içinde makarna/domates geçse de malzeme sayılmaz */
const OFF_BLOCK = ['meals', 'soups', 'pizzas', 'sandwiches', 'prepared-salads', 'chips-and-fries', 'crisps', 'plant-based-milk-alternatives',
  'baby-foods', 'ice-creams-and-sorbets', 'candies', 'sodas', 'pet-food', 'flavoured-milks', 'coffee-drinks', 'canned-soups'];
/* Kategori doğru ama çeşnili: eklemeden önce sor */
const OFF_ASK = ['fruit-yogurts', 'flavoured-yogurts', 'sweetened-yogurts', 'stuffed-pastas', 'plant-based-yogurts', 'dairy-substitutes', 'milk-substitutes', 'cheese-spreads'];

/* Ürün adından tahmin (her zaman sorulur) */
const NAME_HINTS = [
  ['kırmızı mercimek', /rote linsen|kırmızı mercimek|red lentil/], ['nohut', /kichererbse|nohut|chickpea/], ['kuru fasulye', /weiße bohnen|kuru fasulye|white bean/],
  ['bulgur', /bulgur/], ['pirinç', /\breis\b|basmati|jasmin|pirinç|\brice\b/], ['makarna', /spaghetti|penne|fusilli|nudeln|makarna|rigatoni|farfalle|pasta\b/],
  ['yufka', /yufka|filoteig|baklavalık/], ['yulaf', /haferflocken|yulaf|\boats?\b/], ['un', /mehl\b|\bun\b|\bflour\b/], ['grieß (irmik)', /grieß|irmik/],
  ['zeytinyağı', /olivenöl|zeytinyağı|olive oil/], ['sıvı yağ', /sonnenblumenöl|rapsöl|ayçiçek|pflanzenöl/], ['tereyağı', /\bbutter\b|tereyağ/],
  ['domates salçası', /tomatenmark|domates salça/], ['biber salçası', /paprikamark|biber salça/], ['domates', /passierte tomaten|gehackte tomaten|geschälte tomaten|\btomaten\b|\bdomates\b/],
  ['dana kıyma', /hackfleisch|rinderhack|kıyma/], ['tavuk göğsü', /hähnchenbrust|tavuk göğ/], ['tavuk but', /hähnchenschenkel|tavuk but/],
  ['somon fileto', /lachs|somon|salmon/], ['ton balığı konserve', /thunfisch|ton balığı|\btuna\b/], ['sucuk', /sucuk|knoblauchwurst/],
  ['beyaz peynir', /feta|hirtenkäse|weißkäse|beyaz peynir|salakis/], ['kaşar peyniri', /gouda|edamer|emmentaler|butterkäse|kaşar|kashkaval/], ['mozzarella', /mozzarella/], ['parmesan', /parmesan|parmigiano|grana padano/],
  ['lor', /quark|\blor\b/], ['yoğurt', /joghurt|yoğurt|yogurt/], ['süt kreması', /schlagsahne|\bsahne\b|\bkrema\b/], ['süt', /milch\b|\bsüt\b|\bmilk\b/],
  ['yumurta', /\beier\b|yumurta|\beggs?\b/], ['zeytin', /oliven|zeytin|\bolives?\b/], ['tahin', /tahin/], ['pekmez', /pekmez/], ['bal', /honig|\bbal\b|\bhoney\b/], ['marmelat', /konfitüre|marmelade|fruchtaufstrich|reçel/],
  ['tortilla', /tortilla|\bwraps?\b/], ['ekmek', /\bbrot\b|toastbrot|vollkornbrot|ekmek|\bbread\b/], ['ceviz', /walnuss|walnüsse|walnusskerne|ceviz/], ['dondurulmuş bezelye', /\berbsen\b|bezelye/],
  ['şeker', /\bzucker\b|\bşeker\b/], ['maya', /\bhefe\b|trockenhefe|\bmaya\b/], ['hardal', /\bsenf\b|hardal/], ['kahve', /\bkaffee\b|\bkahve\b/],
];

/* → { ing, sure } */
function matchProduct(p) {
  const tags = (p.categories_tags || []).map((x) => String(x).replace(/^[a-z]{2}:/, ''));
  const blocked = tags.some((x) => OFF_BLOCK.includes(x));
  if (!blocked) {
    const hit = OFF_CATEGORY.find(([ing, cats]) => ING[ing] && cats.some((c) => tags.includes(c)));
    if (hit) return { ing: hit[0], sure: !tags.some((x) => OFF_ASK.includes(x)) };
  }
  const name = [p.product_name_de, p.product_name_tr, p.product_name].filter(Boolean).join(' ').toLocaleLowerCase('de');
  const mixed = /schoko|çikolata|chocolate|keks|kuchen|riegel|chips|suppe|salat\b|pizza|drink|buttermilch|soße|sauce/.test(name);
  const guess = !blocked && !mixed && NAME_HINTS.find(([ing, re]) => ING[ing] && re.test(name));
  return guess ? { ing: guess[0], sure: false } : { ing: null, sure: false };
}

const Scanner = {
  stream: null, track: null, timer: null, open: false, lib: null, last: '', lastAt: 0, waiting: false, torch: false, misses: 0,
  LEARN_KEY: 'mp-barcodes-v1',

  learned() { try { return JSON.parse(langStore().getItem(this.LEARN_KEY) || '{}'); } catch (e) { return {}; } },
  learn(code, ing, name) {
    try { const m = this.learned(); m[code] = { ing, name }; langStore().setItem(this.LEARN_KEY, JSON.stringify(m)); } catch (e) { /* yoksay */ }
  },

  /* Okuyucu yalnızca ilk kullanımda yüklenir (~1 MB), sonra önbellekten gelir */
  loadLib() {
    if (!this.lib) {
      this.lib = new Promise((ok, fail) => {
        const s = document.createElement('script');
        s.src = './vendor/zxing-reader.js';
        s.onload = ok; s.onerror = fail;
        document.head.appendChild(s);
      }).then(() => window.ZXingWASM.prepareZXingModule({
        overrides: { locateFile: (path) => (path.endsWith('.wasm') ? './vendor/zxing_reader.wasm' : path) },
        fireImmediately: true,
      }));
      this.lib.catch(() => { this.lib = null; });
    }
    return this.lib;
  },

  async start() {
    this.open = true; this.last = ''; this.waiting = false; this.torch = false;
    $('#scanner').hidden = false;
    document.body.style.overflow = 'hidden';
    $('#scan-result').innerHTML = '';
    this.status(t('Kamera açılıyor…'));
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { this.status(t('Bu tarayıcı kamerayı desteklemiyor.')); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } });
      if (!this.open) { stream.getTracks().forEach((x) => x.stop()); return; }
      this.stream = stream;
      this.track = stream.getVideoTracks()[0];
      const v = $('#scan-video');
      v.srcObject = stream;
      await v.play();
    } catch (e) {
      this.status(e && e.name === 'NotAllowedError'
        ? t('Kamera izni verilmedi. Telefonun ayarlarından tarayıcı için kamera iznini açın.') : t('Kamera açılamadı.'));
      return;
    }
    const caps = this.track.getCapabilities ? this.track.getCapabilities() : {};
    $('#scan-torch').hidden = !caps.torch;
    try { await this.loadLib(); } catch (e) { this.status(t('Barkod okuyucu yüklenemedi. İnternet bağlantınızı kontrol edin.')); return; }
    this.status(t('Barkodu çerçeveye tutun'));
    this.loop();
  },
  stop() {
    this.open = false;
    clearTimeout(this.timer);
    if (this.stream) this.stream.getTracks().forEach((x) => x.stop());
    this.stream = null; this.track = null;
    $('#scan-video').srcObject = null;
    $('#scanner').hidden = true;
    document.body.style.overflow = '';
    renderFridge();
  },
  status(txt) { $('#scan-status').textContent = txt; },

  async loop() {
    if (!this.open) return;
    const v = $('#scan-video');
    if (!this.waiting && v.videoWidth) {
      const c = this.canvas || (this.canvas = document.createElement('canvas'));
      const scale = Math.min(1, 1280 / v.videoWidth);
      c.width = Math.round(v.videoWidth * scale); c.height = Math.round(v.videoHeight * scale);
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(v, 0, 0, c.width, c.height);
      try {
        const res = await window.ZXingWASM.readBarcodes(g.getImageData(0, 0, c.width, c.height),
          { formats: ['EAN13', 'EAN8', 'UPCA', 'UPCE'], tryHarder: true, maxNumberOfSymbols: 1 });
        const hit = res.find((r) => r.isValid !== false && /^\d{8,14}$/.test(r.text));
        if (hit && this.open) await this.found(hit.text);
      } catch (e) { /* bu kare okunamadı */ }
    }
    if (this.open) this.timer = setTimeout(() => this.loop(), 180);
  },

  async found(code) {
    const now = Date.now();
    if (code === this.last && now - this.lastAt < 4000) { this.lastAt = now; return; }
    this.last = code; this.lastAt = now;
    if (navigator.vibrate) navigator.vibrate(60);
    const known = this.learned()[code];
    if (known && ING[known.ing]) { this.added(known.ing, known.name); return; }

    this.waiting = true;
    this.status(t('Ürün aranıyor…'));
    let product = null, offline = false;
    try {
      const ctl = new AbortController();
      const to = setTimeout(() => ctl.abort(), 8000);
      const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=code,product_name,product_name_de,product_name_tr,brands,categories_tags`, { signal: ctl.signal });
      clearTimeout(to);
      if (r.ok) product = (await r.json()).product || null;
      else if (r.status !== 404) offline = true;
    } catch (e) { offline = true; }
    if (!this.open) return;
    const name = product ? [product.product_name_de || product.product_name_tr || product.product_name, (product.brands || '').split(',')[0]].filter(Boolean).join(' · ') : '';
    const m = product ? matchProduct(product) : { ing: null };
    if (m.ing && m.sure) { this.learn(code, m.ing, name); this.added(m.ing, name); return; }
    this.ask(code, name, m.ing, offline);
  },

  added(ing, name) {
    const was = state.pantry.has(ing);
    state.pantry.add(ing);
    saveState();
    this.waiting = false;
    this.status(t('Sıradaki ürünü tutun'));
    const box = $('#scan-result');
    box.innerHTML = `<div class="scan-card is-ok"><span class="scan-tick" aria-hidden="true">✓</span>
      <div class="scan-card-text"><strong>${tIng(ing)}</strong><span>${escapeHtml(name || '')}</span></div>
      <button type="button" class="btn btn-ghost btn-sm" id="scan-change">${t('Değiştir')}</button></div>`;
    const code = this.last;
    $('#scan-change').addEventListener('click', () => {
      if (!was) state.pantry.delete(ing);
      saveState();
      this.waiting = true;
      this.ask(code, name, null, false);
    });
  },

  /* Emin değilse ya da ürün bulunamadıysa sor; cevap bu telefonda hatırlanır */
  ask(code, name, guess, offline) {
    this.waiting = true;
    this.status(offline ? t('Ürün bilgisine ulaşılamadı') : name ? t('Bu hangi malzeme?') : t('Ürün veritabanında yok'));
    const opts = Object.keys(ING).map((n) => [n, tIng(n)]).sort((a, b) => a[1].localeCompare(b[1], state.lang));
    $('#scan-result').innerHTML = `<div class="scan-card is-ask">
      <strong class="scan-name">${name ? escapeHtml(name) : code}</strong>
      <label class="field"><span>${t('Hangi malzeme olarak eklensin?')}</span>
        <select id="scan-select"><option value="">${t('Seçin…')}</option>${opts.map(([n, l]) => `<option value="${escapeHtml(n)}"${n === guess ? ' selected' : ''}>${escapeHtml(l)}</option>`).join('')}</select></label>
      <div class="scan-card-actions"><button type="button" class="btn btn-ghost" id="scan-skip">${t('Geç')}</button>
        <button type="button" class="btn btn-primary" id="scan-ok">${t('Ekle')}</button></div></div>`;
    const resume = () => { this.lastAt = Date.now(); this.waiting = false; };
    $('#scan-skip').addEventListener('click', () => { $('#scan-result').innerHTML = ''; this.status(t('Barkodu çerçeveye tutun')); resume(); });
    $('#scan-ok').addEventListener('click', () => {
      const ing = $('#scan-select').value;
      if (!ing) { toast(t('Önce malzemeyi seçin.')); return; }
      this.last = code;
      this.learn(code, ing, name);
      this.added(ing, name);
      resume();
    });
  },

  async toggleTorch() {
    if (!this.track) return;
    this.torch = !this.torch;
    try { await this.track.applyConstraints({ advanced: [{ torch: this.torch }] }); } catch (e) { this.torch = false; }
    $('#scan-torch').classList.toggle('is-on', this.torch);
  },
};

$('#btn-scan').addEventListener('click', () => Scanner.start());
$('#scan-close').addEventListener('click', () => Scanner.stop());
$('#scan-done').addEventListener('click', () => Scanner.stop());
$('#scan-torch').addEventListener('click', () => Scanner.toggleTorch());
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && Scanner.open) Scanner.stop(); });
/* Uygulama arka plana geçince kamera kapanır */
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && Scanner.stream) Scanner.stop(); });
