/*
 * Amazon.co.jp fee tables.
 * Source: https://sell.amazon.co.jp/pricing (checked 2026-11; page build 2026-11-23).
 * Amazon revises these. Update this one file when they change; the profit calculator
 * and the Chrome extension both read it (scripts/build-extension-zip.sh copies it).
 *
 * Referral fees on that page are shown EXCLUDING consumption tax; 10% tax is charged on top.
 * FBA fulfilment fees and storage fees on that page INCLUDE tax.
 */
(function (global) {
  'use strict';

  var INF = Infinity;
  var TAX = 0.10;

  // tiers: [[upToInclusive, ratePercent], ...] - the rate of the bracket the whole price falls in.
  // split: { at, low, high } - above `at`, the part up to `at` is charged `low`% and the rest `high`%.
  // min: minimum fee in yen (before tax). 0 = no minimum.
  var CATEGORIES = [
    { id: 'electronics', name: 'エレクトロニクス(家電・カメラ・AV)', tiers: [[750, 5], [INF, 8.4]], min: 30 },
    { id: 'pc', name: 'パソコン・周辺機器', tiers: [[750, 5], [INF, 8.4]], min: 30 },
    { id: 'small-appliance', name: '小型家電', tiers: [[750, 5], [INF, 8.4]], min: 30 },
    { id: 'large-appliance', name: '大型家電', tiers: [[750, 5], [INF, 8.4]], min: 30 },
    { id: 'console', name: 'テレビゲーム機本体', tiers: [[750, 5], [INF, 8.4]], min: 30 },
    { id: 'electronics-acc', name: '家電アクセサリー', tiers: [[750, 5], [INF, 10.4]], min: 30 },
    { id: 'home-appliance', name: 'ホーム&キッチン家電', tiers: [[750, 5], [INF, 10.4]], min: 30 },
    { id: 'instruments', name: '楽器およびAV制作機器', tiers: [[750, 5], [INF, 10.4]], min: 30 },
    { id: 'sports', name: 'スポーツ&アウトドア', tiers: [[750, 5], [INF, 10.4]], min: 30 },
    { id: 'car', name: 'カー&バイク用品', tiers: [[750, 5], [INF, 10.4]], min: 30 },
    { id: 'tires', name: 'タイヤ', tiers: [[750, 5], [INF, 10.4]], min: 30 },
    { id: 'toys', name: 'おもちゃ&ホビー', tiers: [[750, 5], [INF, 10.4]], min: 30 },
    { id: 'beauty', name: 'ビューティ・ヘルス・パーソナルケア', tiers: [[750, 5], [1500, 8.4], [INF, 10.4]], min: 30 },
    { id: 'food', name: '食品&飲料', tiers: [[750, 5], [1500, 8.4], [INF, 10.4]], min: 30 },
    { id: 'medical', name: '業務用医療用品', tiers: [[750, 5], [1500, 8.4], [INF, 10.4]], min: 30 },
    { id: 'pet', name: 'ペット用品', tiers: [[750, 5], [1500, 8.4], [INF, 15.4]], min: 30 },
    { id: 'baby', name: 'ベビー&マタニティ', tiers: [[750, 5], [1500, 8.4], [INF, 15.4]], min: 30 },
    { id: 'home', name: 'ホーム&キッチン', tiers: [[750, 5], [INF, 15.4]], min: 30 },
    { id: 'office', name: '文房具・オフィス用品', tiers: [[750, 5], [INF, 15.4]], min: 30 },
    { id: 'garden', name: 'ガーデニング・園芸用品', tiers: [[750, 5], [INF, 15.4]], min: 30 },
    { id: 'furniture', name: '家具', tiers: [[750, 5], [INF, 15.4]], min: 30 },
    { id: 'mattress', name: 'マットレス', tiers: [[750, 5], [INF, 15.4]], min: 30 },
    { id: 'diy', name: 'DIY・工具', tiers: [[750, 5], [INF, 15.4]], min: 30 },
    { id: 'industrial', name: '産業・研究開発用品', tiers: [[750, 5], [INF, 15.4]], min: 30 },
    { id: 'watch', name: '腕時計', tiers: [[750, 5], [INF, 15.4]], min: 30 },
    { id: 'beer', name: 'ビール', tiers: [[750, 5], [INF, 6.9]], min: 30 },
    { id: 'jewelry', name: 'ジュエリー', tiers: [[750, 5], [INF, 10.4]], split: { at: 10000, low: 10.4, high: 6.4 }, min: 30 },
    { id: 'apparel', name: '服&ファッション小物', tiers: [[750, 5], [2500, 8.4], [INF, 12.4]], split: { at: 3000, low: 12.4, high: 8.4 }, min: 30 },
    { id: 'eyewear', name: 'アイウェア', tiers: [[750, 5], [INF, 12.4]], split: { at: 3000, low: 12.4, high: 8.4 }, min: 30 },
    { id: 'shoes', name: 'シューズ', tiers: [[750, 5], [INF, 12.4]], split: { at: 7500, low: 12.4, high: 6.4 }, min: 30 },
    { id: 'bags', name: 'バッグ・旅行かばん&トラベル用品', tiers: [[750, 5], [INF, 12.4]], split: { at: 7500, low: 12.4, high: 6.4 }, min: 30 },
    { id: 'media', name: 'メディア(本・DVD・ミュージック・PCソフト)', tiers: [[INF, 15.4]], min: 0 },
    { id: 'games', name: 'テレビゲーム&ゲーム用アクセサリ', tiers: [[INF, 15.4]], min: 0 },
    { id: 'amazon-device-acc', name: 'Amazonデバイス用アクセサリー', tiers: [[INF, 45.4]], min: 30 },
    { id: 'other', name: 'その他のカテゴリー', tiers: [[750, 5], [INF, 15.4]], min: 30 }
  ];

  // FBA fulfilment fee per unit (tax included). [over1000yen, upTo1000yen]. Size = sum of L+W+H of the packed item.
  var FBA_SIZES = [
    { id: 'small', name: '小型(25×18×2.0cm以下・250g以下)', fee: [288, 222], large: false },
    { id: 'std1', name: '標準1(35×30×3.3cm以下・1kg以下)', fee: [318, 252], large: false },
    { id: 'std20', name: '標準 20cm以下・2kg以下', fee: [410, 344], large: false },
    { id: 'std30', name: '標準 30cm以下・2kg以下', fee: [415, 358], large: false },
    { id: 'std40', name: '標準 40cm以下・2kg以下', fee: [420, 371], large: false },
    { id: 'std50', name: '標準 50cm以下・2kg以下', fee: [425, 379], large: false },
    { id: 'std60', name: '標準 60cm以下・2kg以下', fee: [430, 391], large: false },
    { id: 'std80', name: '標準 80cm以下・5kg以下', fee: [472, 427], large: false },
    { id: 'std100', name: '標準 100cm以下・9kg以下', fee: [532, 466], large: false },
    { id: 'lg60', name: '大型 60cm以下・2kg以下', fee: [589, 523], large: true },
    { id: 'lg80', name: '大型 80cm以下・5kg以下', fee: [624, 558], large: true },
    { id: 'lg100', name: '大型 100cm以下・10kg以下', fee: [675, 609], large: true },
    { id: 'lg120', name: '大型 120cm以下・15kg以下', fee: [781, 715], large: true },
    { id: 'lg140', name: '大型 140cm以下・20kg以下', fee: [1020, 954], large: true },
    { id: 'lg160', name: '大型 160cm以下・25kg以下', fee: [1100, 1034], large: true },
    { id: 'lg180', name: '大型 180cm以下・30kg以下', fee: [1532, 1466], large: true },
    { id: 'lg200', name: '大型 200cm以下・40kg以下', fee: [1756, 1690], large: true },
    { id: 'xl200', name: '特大型 200cm以下・50kg以下', fee: [2755, 2689], large: true },
    { id: 'xl220', name: '特大型 220cm以下・50kg以下', fee: [3573, 3507], large: true },
    { id: 'xl240', name: '特大型 240cm以下・50kg以下', fee: [4496, 4430], large: true },
    { id: 'xl260', name: '特大型 260cm以下・50kg以下', fee: [5625, 5559], large: true }
  ];

  // Storage fee per 1,000cm3 per month (tax included). Apparel/shoes/bags use their own table.
  var STORAGE = {
    normal: { small: { offPeak: 5.676, peak: 10.087 }, large: { offPeak: 3.278, peak: 6.984 } },
    apparel: { small: { offPeak: 3.10, peak: 5.50 }, large: { offPeak: 3.10, peak: 5.50 } }
  };
  var APPAREL_STORAGE = { apparel: 1, shoes: 1, bags: 1 };

  function category(id) {
    for (var i = 0; i < CATEGORIES.length; i++) if (CATEGORIES[i].id === id) return CATEGORIES[i];
    return null;
  }

  /** Referral fee. Returns { base, tax, total, rateLabel }. `price` = total sale incl. tax and shipping. */
  function referralFee(catId, price) {
    var c = category(catId) || category('other');
    if (!(price > 0)) return { base: 0, tax: 0, total: 0, rateLabel: '-' };
    var rate = c.tiers[c.tiers.length - 1][1];
    for (var i = 0; i < c.tiers.length; i++) { if (price <= c.tiers[i][0]) { rate = c.tiers[i][1]; break; } }
    var base, label;
    if (c.split && price > c.split.at) {
      base = c.split.at * c.split.low / 100 + (price - c.split.at) * c.split.high / 100;
      label = c.split.at.toLocaleString('ja-JP') + '円まで' + c.split.low + '%・超過分' + c.split.high + '%';
    } else {
      base = price * rate / 100;
      label = rate + '%';
    }
    base = Math.round(base);
    if (c.min && base < c.min) { base = c.min; label += '(最低' + c.min + '円)'; }
    var tax = Math.round(base * TAX);
    return { base: base, tax: tax, total: base + tax, rateLabel: label };
  }

  /** FBA fulfilment fee (tax included). */
  function fbaFee(sizeId, price) {
    for (var i = 0; i < FBA_SIZES.length; i++) {
      if (FBA_SIZES[i].id === sizeId) return price > 1000 ? FBA_SIZES[i].fee[0] : FBA_SIZES[i].fee[1];
    }
    return 0;
  }

  /** Monthly storage fee per unit (tax included). dims in cm. peak = October-December. */
  function storageFee(catId, sizeId, l, w, h, peak) {
    if (!(l > 0 && w > 0 && h > 0)) return 0;
    var size = null;
    for (var i = 0; i < FBA_SIZES.length; i++) if (FBA_SIZES[i].id === sizeId) size = FBA_SIZES[i];
    var table = APPAREL_STORAGE[catId] ? STORAGE.apparel : STORAGE.normal;
    var r = (size && size.large ? table.large : table.small)[peak ? 'peak' : 'offPeak'];
    return r * (l * w * h) / 1000;
  }

  global.SedoriFees = {
    SOURCE: 'https://sell.amazon.co.jp/pricing',
    CHECKED: '2026-11',
    TAX: TAX,
    CATEGORIES: CATEGORIES,
    FBA_SIZES: FBA_SIZES,
    referralFee: referralFee,
    fbaFee: fbaFee,
    storageFee: storageFee
  };
})(typeof window !== 'undefined' ? window : globalThis);
