/*
 * 返金の不足チェック(計算部分)。
 * Amazonビジネスの「返金」CSVと「注文履歴」CSVを照らし、返品したのに返金が全額より少ない品を出す。
 * ブラウザでも、osascript -l JavaScript でも動く素のJavaScript。データはどこにも送らない。
 */
(function (global) {
  'use strict';

  var EXCESS = '要確認(返品数>購入数)';
  var UNKNOWN = '単価不明';
  var NOT_SINGLE = '品が決まらない(1つの注文に複数の品)';
  var QTY_MISMATCH = '要確認(購入数の記載が食い違う)';
  var DISCOUNT = '要確認(割引あり)';
  var RETURNED = '購買者からの返品';
  var ADJUSTMENT = 'アカウントの調整';

  /** 2次元配列(1行目が見出し)を、見出し→値のオブジェクトの配列にする。 */
  function toObjects(rows) {
    var head = (rows[0] || []).map(function (h) { return String(h).replace(/^﻿/, '').trim(); });
    if (!head.length || (head.length === 1 && !head[0])) throw new Error('見出しの行がありません');
    var out = [];
    for (var i = 1; i < rows.length; i++) {
      var r = rows[i];
      if (r.length === 1 && String(r[0]).trim() === '') continue;
      if (r.length !== head.length) throw new Error((i + 1) + '行目の列の数が見出しと合いません');
      var o = {};
      for (var j = 0; j < head.length; j++) o[head[j]] = String(r[j]).trim();
      out.push(o);
    }
    return out;
  }

  /** "7,425" "3212" "80298.0" -> 整数。読めない値はエラー。 */
  function number(value) {
    var s = String(value == null ? '' : value).trim();
    if (!/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.0+)?$/.test(s)) throw new Error('整数の金額・数量が必要です(' + JSON.stringify(s) + ')');
    return parseInt(s.split('.')[0].replace(/,/g, ''), 10);
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function refundDate(value) {
    var m = /^(\d{4})[-\/年](\d{1,2})[-\/月](\d{1,2})/.exec(String(value).trim());
    if (!m) throw new Error('返金日を読めません(' + JSON.stringify(value) + ')');
    return m[1] + '-' + pad(+m[2]) + '-' + pad(+m[3]);
  }

  function need(row, name) {
    if (!(name in row)) throw new Error('列「' + name + '」がありません');
    return row[name];
  }

  /**
   * orders, refunds: toObjects() の結果(どちらか片方は空配列でよい)。
   * 戻り値 { items: [...], total, unknown, excess }
   */
  function compute(orders, refunds) {
    var prices = {}, purchased = {};
    orders.forEach(function (row) {
      var key = need(row, '注文番号') + '\t' + need(row, 'ASIN');
      var price = need(row, '商品の価格（税込）');
      var p = price ? number(price) : null;
      prices[key] = prices[key] || [];
      if (prices[key].indexOf(p) < 0) prices[key].push(p);
      var q = row['商品の数量'];
      if (q) purchased[key] = (purchased[key] || 0) + number(q);
    });

    var groups = {}, orderKeys = [];
    refunds.forEach(function (row) {
      var order = need(row, '注文番号');
      if (!order) throw new Error('返金の行に注文番号がありません');
      var key = order + '\t' + need(row, 'ASIN');
      var g = groups[key];
      if (!g) { g = groups[key] = { order: order, asin: row['ASIN'], name: '', count: 0, amount: 0, adjustment: 0, dates: [] }; orderKeys.push(key); }
      g.dates.push(refundDate(need(row, '返金日')));
      var reason = need(row, '返金理由');
      if (reason === ADJUSTMENT) {
        g.name = g.name || row['商品名'] || '';
        g.adjustment += number(row['注文の返金合計額（税込）'] || row['商品の返金額（税込）']);
        return;
      }
      if (reason !== RETURNED) throw new Error('対応していない返金理由です(' + reason + ')');
      g.name = row['商品名'] || g.name;
      g.count += 1;
      g.amount += number(need(row, '商品の返金額（税込）'));
    });

    var items = orderKeys.map(function (key) {
      var g = groups[key];
      var units = prices[key] || [];
      var unit = g.asin && units.length === 1 ? units[0] : null;
      var bought = g.asin && key in purchased ? purchased[key] : null;
      var returned = g.count; // 「購買者からの返品」は1行で1個
      var note = '';
      if (returned && bought !== null && returned > bought) note = EXCESS;
      else if (returned && (unit === null || bought === null)) note = UNKNOWN;
      var full = note ? null : (unit || 0) * returned;
      var gap = note ? null : full - g.amount;
      var sorted = g.dates.slice().sort();
      var start = sorted[0], end = sorted[sorted.length - 1];
      return {
        account: '法人', order: g.order, asin: g.asin, name: g.name.slice(0, 30), count: g.count, quantity: returned,
        unit: unit, full: full, amount: g.amount, gap: gap, adjustment: g.adjustment,
        period: start === end ? start : start + '〜' + end, note: note
      };
    });
    return summarize(items);
  }

  /** 項目を不足の大きい順に並べ、合計と件数を出す。法人と個人を合わせる時にも使う。 */
  function summarize(items) {
    items = items.slice().sort(function (a, b) { return (b.gap || 0) - (a.gap || 0); });
    var total = 0, unknown = 0, excess = 0, other = 0;
    items.forEach(function (it) {
      total += Math.max(0, it.gap || 0);
      if (it.note === UNKNOWN) unknown++;
      else if (it.note === EXCESS) excess++;
      else if (it.note) other++;
    });
    return { items: items, total: total, unknown: unknown, excess: excess, other: other };
  }

  function tryNumber(value) {
    try { return number(value); } catch (e) { return null; }
  }

  function isoDay(value) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value).trim());
    if (!m) throw new Error('返金日を読めません(' + JSON.stringify(value) + ')');
    return m[1] + '-' + m[2] + '-' + m[3];
  }

  /**
   * 個人アカウント(Amazonの「データのリクエスト」で届く Your Orders)。
   * refunds: Refund Details.csv、orders: Order History.csv を toObjects() したもの。
   * 返金に ASIN が無いため、1つの注文に1種類の品だけのときだけ不足を出す。
   * Refund Details.csv には、Creation Date だけが違う同じ返金が何行も出ることがある。
   * 注文・返金日時(ミリ秒まで)・額・数量・理由が同じ行は1件として数える。
   * 割引のある注文は、割引後の額で返金されると不足に見えるため合計に入れない。
   */
  function computePersonal(orders, refunds) {
    var byOrder = {};
    orders.forEach(function (row) {
      var o = need(row, 'Order ID'), asin = need(row, 'ASIN');
      var e = byOrder[o] = byOrder[o] || { asins: [], name: '', units: [], qtys: [], discount: false };
      if (e.asins.indexOf(asin) < 0) e.asins.push(asin);
      e.name = e.name || row['Product Name'] || '';
      var unit = tryNumber(row['Unit Price']), tax = tryNumber(row['Unit Price Tax']);
      unit = unit === null || tax === null ? null : unit + tax; // 読めない値は単価不明にする
      if (e.units.indexOf(unit) < 0) e.units.push(unit);
      var q = tryNumber(row['Original Quantity']);
      if (e.qtys.indexOf(q) < 0) e.qtys.push(q);
      var d = String(row['Total Discounts'] || '').replace(/['"\s¥￥,-]/g, '');
      if (d && !/^0+(\.0+)?$/.test(d)) e.discount = true;
    });

    var groups = {}, keys = [], seen = {};
    refunds.forEach(function (row) {
      var o = need(row, 'Order ID');
      var sig = [o, need(row, 'Refund Date'), row['Refund Amount'], row['Quantity'], row['Reversal Reason']].join('\t');
      if (seen[sig]) return; // Creation Date だけが違う同じ返金
      seen[sig] = true;
      if (!o) throw new Error('返金の行に注文番号(Order ID)がありません');
      var g = groups[o];
      if (!g) { g = groups[o] = { count: 0, quantity: 0, amount: 0, adjustment: 0, dates: [] }; keys.push(o); }
      g.dates.push(isoDay(need(row, 'Refund Date')));
      var amount = number(need(row, 'Refund Amount'));
      if (need(row, 'Reversal Reason') === 'Account adjustment') { g.adjustment += amount; return; }
      g.count += 1;
      g.quantity += number(need(row, 'Quantity'));
      g.amount += amount;
    });

    var items = keys.map(function (o) {
      var g = groups[o], e = byOrder[o];
      var single = e && e.asins.length === 1;
      var unit = single && e.units.length === 1 ? e.units[0] : null;
      var bought = single && e.qtys.length === 1 ? e.qtys[0] : null;
      var qtyKnown = single && e.qtys.length === 1 && bought !== null;
      var note = '';
      if (g.count) {
        if (!e) note = UNKNOWN;
        else if (!single) note = NOT_SINGLE;
        else if (!qtyKnown) note = e.qtys.length > 1 ? QTY_MISMATCH : UNKNOWN;
        else if (g.quantity > bought) note = EXCESS;
        else if (unit === null) note = UNKNOWN;
        else if (e.discount) note = DISCOUNT;
      }
      var full = note ? null : (unit || 0) * g.quantity;
      var gap = note ? null : full - g.amount;
      var sorted = g.dates.slice().sort();
      var start = sorted[0], end = sorted[sorted.length - 1];
      return {
        account: '個人', order: o, asin: single ? e.asins[0] : (e ? '複数' : ''), name: (single ? e.name : '').slice(0, 30),
        count: g.count, quantity: g.quantity, unit: unit, full: full, amount: g.amount, gap: gap,
        adjustment: g.adjustment, period: start === end ? start : start + '〜' + end, note: note
      };
    });
    return summarize(items);
  }

  var COLUMNS = ['アカウント', '注文番号', 'ASIN', '品名', '返品の返金件数', '返品数量', '税込単価', '全額なら', '返金の額', '不足', '調整の額', '返金日の範囲', 'メモ'];
  var FIELDS = ['account', 'order', 'asin', 'name', 'count', 'quantity', 'unit', 'full', 'amount', 'gap', 'adjustment', 'period', 'note'];

  /** 表の行(見出し付き)。null は「—」。CSV保存に使う。 */
  function table(result) {
    return [COLUMNS].concat(result.items.map(function (it) {
      return FIELDS.map(function (f) { return it[f] === null ? '—' : it[f]; });
    }));
  }

  global.RefundGap = { toObjects: toObjects, number: number, compute: compute, computePersonal: computePersonal, summarize: summarize, table: table, COLUMNS: COLUMNS, FIELDS: FIELDS, EXCESS: EXCESS, UNKNOWN: UNKNOWN, NOT_SINGLE: NOT_SINGLE, QTY_MISMATCH: QTY_MISMATCH, DISCOUNT: DISCOUNT };
})(typeof globalThis !== 'undefined' ? globalThis : this);
