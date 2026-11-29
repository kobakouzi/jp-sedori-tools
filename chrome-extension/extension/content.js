/*
 * せどりASINパネル - content script for Amazon.co.jp product pages.
 * Reads only what is shown on the page. Sends nothing anywhere.
 */
(function () {
  'use strict';

  var DEFAULTS = { category: 'electronics', fbaSize: 'std60', pointRate: 10, collapsed: false };
  var Fees = window.SedoriFees;

  function getAsin() {
    var m = location.pathname.match(/\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})(?:[/?]|$)/i);
    if (m) return m[1].toUpperCase();
    var el = document.getElementById('ASIN') || document.querySelector('input[name="ASIN"]');
    return el && el.value ? el.value.toUpperCase() : null;
  }

  function getTitle() {
    var el = document.getElementById('productTitle');
    return el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
  }

  function getPrice() {
    var selectors = [
      '#corePrice_feature_div .a-price .a-offscreen',
      '#corePriceDisplay_desktop_feature_div .a-price .a-offscreen',
      '#apex_desktop .a-price .a-offscreen',
      '#priceblock_ourprice',
      '#priceblock_dealprice',
      '.a-price .a-offscreen'
    ];
    for (var i = 0; i < selectors.length; i++) {
      var el = document.querySelector(selectors[i]);
      if (el) {
        var n = Number(el.textContent.replace(/[^\d.]/g, ''));
        if (n > 0) return Math.round(n);
      }
    }
    return 0;
  }

  // Pull a model number-like token from the title (e.g. "WH-CH720N", "PA-WX5400T6") for better search hits.
  function shortQuery(title) {
    var model = title.match(/\b[A-Z0-9]{2,}[-‐][A-Z0-9\-]{2,}\b/);
    if (model) return model[0];
    return title.slice(0, 40);
  }

  function yen(n) { return (Math.round(n) < 0 ? '-' : '') + '¥' + Math.abs(Math.round(n)).toLocaleString('ja-JP'); }


  function build(settings) {
    var asin = getAsin();
    if (!asin || document.getElementById('sedori-asin-panel-host')) return;
    var title = getTitle();
    var price = getPrice();

    var host = document.createElement('div');
    host.id = 'sedori-asin-panel-host';
    host.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483000;';
    var root = host.attachShadow({ mode: 'open' });
    root.innerHTML =
      '<style>' +
      ':host{all:initial}' +
      '.p{font:13px/1.5 -apple-system,"Hiragino Sans","Noto Sans JP",sans-serif;color:#1d2430;background:#fff;border:1px solid #d0d5dd;border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.15);width:280px}' +
      '.h{display:flex;justify-content:space-between;align-items:center;padding:8px 12px;border-bottom:1px solid #eaecf0;cursor:pointer;font-weight:700}' +
      '.b{padding:10px 12px}.b.hide{display:none}' +
      '.asin{font-family:ui-monospace,Menlo,monospace;font-size:14px}' +
      'button{font:inherit;font-weight:600;border:0;border-radius:6px;padding:4px 10px;cursor:pointer;background:#e8efff;color:#2563eb}' +
      'a{display:inline-block;margin:2px 4px 2px 0;padding:3px 8px;border-radius:6px;background:#f2f4f7;color:#1d2430;text-decoration:none;font-size:12px}' +
      'a:hover{background:#e8efff;color:#2563eb}' +
      'label{display:block;font-size:11px;color:#667085;margin-top:6px}' +
      'input,select{width:100%;box-sizing:border-box;font:inherit;padding:4px 6px;border:1px solid #d0d5dd;border-radius:6px}' +
      '.g{display:grid;grid-template-columns:1fr 1fr;gap:0 8px}' +
      '.r{margin-top:8px;padding:8px;border-radius:6px;background:#f9fafb;font-variant-numeric:tabular-nums}' +
      '.big{font-size:18px;font-weight:700}.good{color:#15803d}.bad{color:#b42318}.m{color:#667085;font-size:11px}' +
      '</style>' +
      '<div class="p">' +
      '<div class="h"><span>せどりASINパネル</span><span id="tg">–</span></div>' +
      '<div class="b" id="body">' +
      '<div style="display:flex;justify-content:space-between;align-items:center"><span class="asin" id="asin"></span><button id="copy">コピー</button></div>' +
      '<label>検索ワード</label><input id="q">' +
      '<div style="margin-top:6px" id="links"></div>' +
      '<div class="g">' +
      '<div><label>販売価格</label><input id="price" type="number"></div>' +
      '<div><label>仕入れ価格</label><input id="cost" type="number" placeholder="0"></div>' +
      '<div><label>ポイント還元%</label><input id="pr" type="number"></div>' +
      '<div style="grid-column:span 2"><label>カテゴリー</label><select id="cat"></select></div>' +
      '<div style="grid-column:span 2"><label>FBAサイズ区分</label><select id="size"></select></div>' +
      '</div>' +
      '<div class="r"><div class="m">利益(1個)</div><div class="big" id="profit">-</div><div class="m" id="detail"></div></div>' +
      '</div></div>';

    var $ = function (id) { return root.getElementById(id); };
    $('asin').textContent = asin;
    $('q').value = shortQuery(title);
    $('price').value = price || '';
    $('pr').value = settings.pointRate;
    Fees.CATEGORIES.forEach(function (c) { var o = document.createElement('option'); o.value = c.id; o.textContent = c.name; $('cat').appendChild(o); });
    Fees.FBA_SIZES.forEach(function (z) { var o = document.createElement('option'); o.value = z.id; o.textContent = z.name; $('size').appendChild(o); });
    $('cat').value = settings.category;
    $('size').value = settings.fbaSize;
    if (settings.collapsed) { $('body').classList.add('hide'); $('tg').textContent = '+'; }

    function renderLinks() {
      var q = encodeURIComponent($('q').value.trim());
      var items = [
        ['Keepa', 'https://keepa.com/#!product/5-' + asin],
        ['Yahoo!', 'https://shopping.yahoo.co.jp/search?p=' + q],
        ['楽天', 'https://search.rakuten.co.jp/search/mall/' + q + '/'],
        ['価格.com', 'https://search.kakaku.com/' + q + '/'],
        ['Amazon出品者', 'https://www.amazon.co.jp/gp/offer-listing/' + asin]
      ];
      $('links').innerHTML = '';
      items.forEach(function (it) {
        var a = document.createElement('a');
        a.href = it[1]; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = it[0];
        $('links').appendChild(a);
      });
    }

    function calc() {
      var p = Number($('price').value) || 0;
      var c = Number($('cost').value) || 0;
      var fba = Fees.fbaFee($('size').value, p);
      var pts = c * (Number($('pr').value) || 0) / 100;
      if (!p || !c) { $('profit').textContent = '-'; $('profit').className = 'big'; $('detail').textContent = '仕入れ価格を入れると計算します'; return; }
      var ref = Fees.referralFee($('cat').value, p);
      var profit = p - ref.total - fba - (c - pts);
      $('profit').textContent = yen(profit);
      $('profit').className = 'big ' + (profit >= 0 ? 'good' : 'bad');
      $('detail').textContent = '手数料 ' + yen(ref.total) + '(' + ref.rateLabel + '+税)' + ' / FBA ' + yen(fba) + ' / ポイント ' + yen(pts) + ' / 利益率 ' + (profit / p * 100).toFixed(1) + '%';
    }

    root.querySelector('.h').addEventListener('click', function () {
      var hidden = $('body').classList.toggle('hide');
      $('tg').textContent = hidden ? '+' : '–';
      try { chrome.storage.sync.set({ collapsed: hidden }); } catch (e) {}
    });
    $('copy').addEventListener('click', function () {
      navigator.clipboard.writeText(asin).then(function () { $('copy').textContent = 'OK'; setTimeout(function () { $('copy').textContent = 'コピー'; }, 1200); });
    });
    $('q').addEventListener('input', renderLinks);
    ['price', 'cost', 'pr'].forEach(function (id) { $(id).addEventListener('input', calc); });
    ['cat', 'size'].forEach(function (id) { $(id).addEventListener('change', calc); });

    renderLinks();
    calc();
    document.documentElement.appendChild(host);
  }

  function start() {
    try {
      chrome.storage.sync.get(DEFAULTS, function (s) { build(s || DEFAULTS); });
    } catch (e) {
      build(DEFAULTS);
    }
  }

  start();
  // Amazon sometimes swaps the product without a full page load (variation clicks).
  var lastAsin = getAsin();
  setInterval(function () {
    var a = getAsin();
    if (a && a !== lastAsin) {
      lastAsin = a;
      var old = document.getElementById('sedori-asin-panel-host');
      if (old) old.remove();
      start();
    }
  }, 1500);
})();
