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
  var orders = [ORDER_HEAD].concat(shipments.map(function (q) { return ['A', 'TP', '8,000', String(q)]; }))
    .concat([['A', 'BB', '900', '1']]);
  var refunds = [REFUND_HEAD, ['A', 'BB', '全額', '2026/2/1', R, '900', '900'], ['B', 'TP', '期間外', '2026/2/1', R, '500', '500']]
    .concat(repeat(['A', 'TP', 'TP-Link', '2026/2/10', R, '3,000', '75000'], 23))
    .concat(repeat(['A', 'TP', 'TP-Link', '2026/2/9', R, '3000', '75000'], 2))
    .concat([['A', 'TP', 'TP-Link', '2026/2/10', 'アカウントの調整', '0', '7,000']]);
  return [G.toObjects(orders), G.toObjects(refunds)];
}
function find(res, name) { return res.items.filter(function (it) { return it.name === name; })[0]; }

// 1) 基本(20+5個)
var b = business([20, 5]); var r = G.compute(b[0], b[1]); var tp = find(r, 'TP-Link');
eq('基本 TP', [tp.count, tp.unit, tp.full, tp.amount, tp.gap, tp.adjustment, tp.period], [25, 8000, 200000, 75000, 125000, 7000, '2026-02-09〜2026-02-10']);
eq('基本 全額', [find(r, '全額').gap, find(r, '全額').note], [0, '']);
eq('基本 期間外', [find(r, '期間外').full, find(r, '期間外').gap, find(r, '期間外').note], [null, null, G.UNKNOWN]);
eq('基本 合計', [r.total, r.unknown, r.excess], [125000, 1, 0]);
eq('基本 並び(不足の大きい順)', r.items[0].name, 'TP-Link');

// 2) 分割出荷 4+24+2
b = business([4, 24, 2]); r = G.compute(b[0], b[1]); tp = find(r, 'TP-Link');
eq('分割 TP', [tp.gap, tp.adjustment, tp.note], [125000, 7000, '']);
eq('分割 合計', [r.total, r.excess], [125000, 0]);

// 3) 出荷0個(返品数>購入数)
b = business([0]); r = G.compute(b[0], b[1]); tp = find(r, 'TP-Link');
eq('0個 TP', [tp.full, tp.gap, tp.note], [null, null, G.EXCESS]);
eq('0個 合計', [r.total, r.unknown, r.excess], [0, 1, 1]);

// 4) 同じ返金が2行・1個購入
var o = G.toObjects([ORDER_HEAD, ['A', 'TP', '8000', '1']]);
var dup = ['A', 'TP', '商品', '2026/2/1', R, '3000', '3000'];
r = G.compute(o, G.toObjects([REFUND_HEAD, dup, dup]));
eq('重複', [r.items[0].count, r.items[0].amount, r.items[0].gap, r.items[0].note, r.total, r.excess], [2, 6000, null, G.EXCESS, 0, 1]);

// 5) ASIN無しの調整だけの行
b = business([20, 5]);
b[1] = b[1].concat(G.toObjects([REFUND_HEAD, ['A', '', '', '2026/2/11', 'アカウントの調整', '0', '400']]));
r = G.compute(b[0], b[1]);
var adj = r.items.filter(function (it) { return it.asin === ''; })[0];
eq('ASIN無し調整', [adj.count, adj.full, adj.gap, adj.adjustment, adj.note], [0, 0, 0, 400, '']);
eq('ASIN無し調整 合計', [r.total, r.unknown], [125000, 1]);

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
eq('表の—', t.filter(function (row) { return row[3] === '期間外'; })[0][7], '—');

// 9) 個人アカウント
var PO = ['Order ID', 'ASIN', 'Product Name', 'Unit Price', 'Unit Price Tax', 'Original Quantity'];
var PR = ['Order ID', 'Refund Date', 'Refund Amount', 'Quantity', 'Reversal Reason'];
var porders = G.toObjects([PO,
  ['P1', 'HP', 'ヘッドホン', '40,000', '4,800', '2'],            // 1種類だけ・2個
  ['P2', 'X1', '品X', '1,000', '100', '1'], ['P2', 'X2', '品Y', '2,000', '200', '1'], // 2種類
  ['P3', 'Q', '品Q', '9,000', '1,000', '1'], ['P3', 'Q', '品Q', '9,000', '1,000', '2'],  // 個数が食い違う
  ['P4', 'R', '品R', '7,000', '700', '1']]);
var prefunds = G.toObjects([PR,
  ['P1', '2026-11-20T01:00:00Z', '22,400', '1', 'Customer return'],
  ['P1', '2026-11-21T01:00:00Z', '22,400', '1', 'Customer return'],
  ['P1', '2026-12-10T01:00:00Z', '44,800', '2', 'Account adjustment'],
  ['P2', '2026-11-20T01:00:00Z', '500', '1', 'Customer return'],
  ['P3', '2026-11-20T01:00:00Z', '5,000', '1', 'Customer return'],
  ['P4', '2026-11-20T01:00:00Z', '7,700', '1', 'Shipping address is undeliverable'],
  ['P9', '2026-11-20T01:00:00Z', '100', '1', 'Customer return']]);
var pr = G.computePersonal(porders, prefunds);
function po(o) { return pr.items.filter(function (it) { return it.order === o; })[0]; }
eq('個人 1種類', [po('P1').unit, po('P1').quantity, po('P1').full, po('P1').amount, po('P1').gap, po('P1').adjustment, po('P1').period], [44800, 2, 89600, 44800, 44800, 44800, '2026-11-20〜2026-12-10']);
eq('個人 複数の品', [po('P2').gap, po('P2').note, po('P2').asin], [null, G.NOT_SINGLE, '複数']);
eq('個人 個数食い違い', [po('P3').gap, po('P3').note], [null, G.QTY_MISMATCH]);
eq('個人 全額(届かず)', [po('P4').gap, po('P4').note], [0, '']);
eq('個人 注文履歴に無い', [po('P9').gap, po('P9').note], [null, G.UNKNOWN]);
eq('個人 合計', [pr.total, pr.unknown, pr.other], [44800, 1, 2]);
// 10) 重なった行・割引・読めない値
var PO2 = ['Order ID', 'ASIN', 'Product Name', 'Unit Price', 'Unit Price Tax', 'Original Quantity', 'Total Discounts'];
var PR2 = ['Order ID', 'Creation Date', 'Refund Date', 'Refund Amount', 'Quantity', 'Reversal Reason'];
var o2 = G.toObjects([PO2,
  ['D1', 'A', '品A', '10,000', '1,000', '2', '0'],
  ['D2', 'B', '品B', '9,000', '1,000', '1', "'-500'"],
  ['D3', 'C', '品C', 'Not Available', 'Not Available', '1', '0']]);
var r2 = G.computePersonal(o2, G.toObjects([PR2,
  ['D1', '2026-11-01T00:00:01.000Z', '2026-11-02T00:00:00.123Z', '5,000', '1', 'Customer return'],
  ['D1', '2026-11-01T00:00:09.000Z', '2026-11-02T00:00:00.123Z', '5,000', '1', 'Customer return'],
  ['D1', '2026-11-01T00:00:05.000Z', '2026-11-02T00:00:00.123Z', '5,000', '1', 'Customer return'],
  ['D2', '2026-11-01T00:00:01.000Z', '2026-11-02T00:00:00.000Z', '9,500', '1', 'Customer return'],
  ['D3', '2026-11-01T00:00:01.000Z', '2026-11-02T00:00:00.000Z', '100', '1', 'Customer return']]));
function p2(o) { return r2.items.filter(function (it) { return it.order === o; })[0]; }
eq('重なった行は1件', [p2('D1').count, p2('D1').quantity, p2('D1').amount, p2('D1').gap, p2('D1').note], [1, 1, 5000, 6000, '']);
eq('割引あり', [p2('D2').gap, p2('D2').note], [null, G.DISCOUNT]);
eq('読めない単価', [p2('D3').gap, p2('D3').note], [null, G.UNKNOWN]);
eq('重なり等の合計', r2.total, 6000);

// 法人と合わせる
var both = G.summarize(G.compute(b[0], b[1]).items.concat(pr.items));
eq('合わせた合計', [both.total, both.items[0].account], [125000 + 44800, '法人']);
// 行の順番を入れ替えても同じ
var pr2 = G.computePersonal(G.toObjects([PO].concat([
  ['P4', 'R', '品R', '7,000', '700', '1'],
  ['P3', 'Q', '品Q', '9,000', '1,000', '2'], ['P3', 'Q', '品Q', '9,000', '1,000', '1'],
  ['P2', 'X2', '品Y', '2,000', '200', '1'], ['P2', 'X1', '品X', '1,000', '100', '1'],
  ['P1', 'HP', 'ヘッドホン', '40,000', '4,800', '2']])), prefunds);
eq('個人 行の順番', [pr2.total, pr2.unknown, pr2.other], [pr.total, pr.unknown, pr.other]);

console.log((failed ? 'NG' : 'OK') + ' ' + passed + '件合格 ' + failed + '件不合格');
if (failed && typeof process !== 'undefined') process.exit(1);
if (failed) throw new Error('不合格あり');
