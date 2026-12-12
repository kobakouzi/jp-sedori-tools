// 返金の不足チェック(refund-gap/gap.js)のテスト。合成データだけを使う。
// 実行: osascript -l JavaScript tests/refund-gap.jxa.js   (node でも: node tests/refund-gap.jxa.js)
var load = (function () {
  if (typeof require === 'function') {
    return function (p) { return require('fs').readFileSync(require('path').join(__dirname, '..', p), 'utf8'); };
  }
  ObjC.import('Foundation');
  var here = $.NSString.stringWithString($.NSProcessInfo.processInfo.arguments.js.map(function (a) { return a.js; })
    .filter(function (a) { return /refund-gap\.jxa\.js$/.test(a); })[0] || 'tests/refund-gap.jxa.js');
  var root = here.stringByDeletingLastPathComponent.stringByDeletingLastPathComponent.js || '.';
  return function (p) {
    return $.NSString.stringWithContentsOfFileEncodingError(root + '/' + p, $.NSUTF8StringEncoding, null).js;
  };
})();
eval(load('refund-gap/gap.js'));
var G = (typeof globalThis !== 'undefined' ? globalThis : this).RefundGap;

var failed = 0, passed = 0;
function eq(name, got, want) {
  var g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) { passed++; } else { failed++; console.log('NG ' + name + ': got ' + g + ' want ' + w); }
}
function throwsErr(name, fn) {
  try { fn(); failed++; console.log('NG ' + name + ': エラーにならない'); } catch (e) { passed++; }
}

var ORDER_HEAD = ['注文番号', 'ASIN', '商品の価格（税込）', '商品の数量'];
var REFUND_HEAD = ['注文番号', 'ASIN', '商品名', '返金日', '返金理由', '商品の返金額（税込）', '注文の返金合計額（税込）'];
var R = '購買者からの返品';
function repeat(row, n) { var a = []; for (var i = 0; i < n; i++) a.push(row.slice()); return a; }

function business(shipments) {
  var orders = [ORDER_HEAD].concat(shipments.map(function (q) { return ['A', 'TP', '7,425', String(q)]; }))
    .concat([['A', 'BB', '900', '1']]);
  var refunds = [REFUND_HEAD, ['A', 'BB', '全額', '2026/2/1', R, '900', '900'], ['B', 'TP', '期間外', '2026/2/1', R, '500', '500']]
    .concat(repeat(['A', 'TP', 'TP-Link', '2026/2/10', R, '3,212', '80298'], 23))
    .concat(repeat(['A', 'TP', 'TP-Link', '2026/2/9', R, '3211', '80298'], 2))
    .concat([['A', 'TP', 'TP-Link', '2026/2/10', 'アカウントの調整', '0', '7,428']]);
  return [G.toObjects(orders), G.toObjects(refunds)];
}
function find(res, name) { return res.items.filter(function (it) { return it.name === name; })[0]; }

// 1) 基本(20+5個)
var b = business([20, 5]); var r = G.compute(b[0], b[1]); var tp = find(r, 'TP-Link');
eq('基本 TP', [tp.count, tp.unit, tp.full, tp.amount, tp.gap, tp.adjustment, tp.period], [25, 7425, 185625, 80298, 105327, 7428, '2026-02-09〜2026-02-10']);
eq('基本 全額', [find(r, '全額').gap, find(r, '全額').note], [0, '']);
eq('基本 期間外', [find(r, '期間外').full, find(r, '期間外').gap, find(r, '期間外').note], [null, null, G.UNKNOWN]);
eq('基本 合計', [r.total, r.unknown, r.excess], [105327, 1, 0]);
eq('基本 並び(不足の大きい順)', r.items[0].name, 'TP-Link');

// 2) 分割出荷 4+24+2
b = business([4, 24, 2]); r = G.compute(b[0], b[1]); tp = find(r, 'TP-Link');
eq('分割 TP', [tp.gap, tp.adjustment, tp.note], [105327, 7428, '']);
eq('分割 合計', [r.total, r.excess], [105327, 0]);

// 3) 出荷0個(返品数>購入数)
b = business([0]); r = G.compute(b[0], b[1]); tp = find(r, 'TP-Link');
eq('0個 TP', [tp.full, tp.gap, tp.note], [null, null, G.EXCESS]);
eq('0個 合計', [r.total, r.unknown, r.excess], [0, 1, 1]);

// 4) 同じ返金が2行・1個購入
var o = G.toObjects([ORDER_HEAD, ['A', 'TP', '7425', '1']]);
var dup = ['A', 'TP', '商品', '2026/2/1', R, '3212', '3212'];
r = G.compute(o, G.toObjects([REFUND_HEAD, dup, dup]));
eq('重複', [r.items[0].count, r.items[0].amount, r.items[0].gap, r.items[0].note, r.total, r.excess], [2, 6424, null, G.EXCESS, 0, 1]);

// 5) ASIN無しの調整だけの行
b = business([20, 5]);
b[1] = b[1].concat(G.toObjects([REFUND_HEAD, ['A', '', '', '2026/2/11', 'アカウントの調整', '0', '400']]));
r = G.compute(b[0], b[1]);
var adj = r.items.filter(function (it) { return it.asin === ''; })[0];
eq('ASIN無し調整', [adj.count, adj.full, adj.gap, adj.adjustment, adj.note], [0, 0, 0, 400, '']);
eq('ASIN無し調整 合計', [r.total, r.unknown], [105327, 1]);

// 6) 返金だけ
b = business([20, 5]); r = G.compute([], b[1]);
eq('返金だけ', [r.total, r.unknown], [0, 3]);

// 7) 読めない値・知らない理由はエラー
throwsErr('金額が文字', function () { G.compute([], G.toObjects([REFUND_HEAD, ['A', 'TP', 'x', '2026/2/1', R, 'abc', '1']])); });
throwsErr('知らない返金理由', function () { G.compute([], G.toObjects([REFUND_HEAD, ['A', 'TP', 'x', '2026/2/1', 'その他', '1', '1']])); });
throwsErr('列の数が合わない', function () { G.toObjects([REFUND_HEAD, ['A', 'TP']]); });

// 8) 表(CSV保存用)
var t = G.table(G.compute(business([20, 5])[0], business([20, 5])[1]));
eq('表の見出し', t[0].length, G.COLUMNS.length);
eq('表の—', t.filter(function (row) { return row[2] === '期間外'; })[0][6], '—');

console.log((failed ? 'NG' : 'OK') + ' ' + passed + '件合格 ' + failed + '件不合格');
if (failed && typeof process !== 'undefined') process.exit(1);
if (failed) throw new Error('不合格あり');
