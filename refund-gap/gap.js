/*
 * 返金の不足チェック(計算部分)。
 * Amazonビジネスの「返金」CSVと「注文履歴」CSVを照らし、返品したのに返金が全額より少ない品を出す。
 * ブラウザでも、osascript -l JavaScript でも動く素のJavaScript。データはどこにも送らない。
 */
(function (global) {
  'use strict';

  var EXCESS = '要確認(返品数>購入数)';
  var UNKNOWN = '単価不明';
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
        order: g.order, asin: g.asin, name: g.name.slice(0, 30), count: g.count, quantity: returned,
        unit: unit, full: full, amount: g.amount, gap: gap, adjustment: g.adjustment,
        period: start === end ? start : start + '〜' + end, note: note
      };
    });
    items.sort(function (a, b) { return (b.gap || 0) - (a.gap || 0); });

    var total = 0, unknown = 0, excess = 0;
    items.forEach(function (it) {
      total += Math.max(0, it.gap || 0);
      if (it.note === UNKNOWN) unknown++;
      if (it.note === EXCESS) excess++;
    });
    return { items: items, total: total, unknown: unknown, excess: excess };
  }

  var COLUMNS = ['注文番号', 'ASIN', '品名', '返品の返金件数', '返品数量', '税込単価', '全額なら', '返金の額', '不足', '調整の額', '返金日の範囲', 'メモ'];
  var FIELDS = ['order', 'asin', 'name', 'count', 'quantity', 'unit', 'full', 'amount', 'gap', 'adjustment', 'period', 'note'];

  /** 表の行(見出し付き)。null は「—」。CSV保存に使う。 */
  function table(result) {
    return [COLUMNS].concat(result.items.map(function (it) {
      return FIELDS.map(function (f) { return it[f] === null ? '—' : it[f]; });
    }));
  }

  global.RefundGap = { toObjects: toObjects, number: number, compute: compute, table: table, COLUMNS: COLUMNS, FIELDS: FIELDS, EXCESS: EXCESS, UNKNOWN: UNKNOWN };
})(typeof globalThis !== 'undefined' ? globalThis : this);
