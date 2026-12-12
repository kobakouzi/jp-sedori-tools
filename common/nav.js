(function () {
  'use strict';
  var script = document.currentScript;
  var base = script.getAttribute('data-base') || '../';
  var current = script.getAttribute('data-current') || '';
  var tools = [
    ['profit-calculator', '利益計算'],
    ['https://kobakouzi.github.io/jp-spapi-finance/', 'セラセンCSV集計 ↗'],
    ['cost-csv', '原価CSV一括作成'],
    ['fba-reimbursement', 'FBA補填のこつ'],
    ['return-reply', '返品・補填の文面'],
    ['refund-gap', '返金の不足チェック'],
    ['chrome-extension', 'Chrome拡張']
  ];
  var header = document.createElement('header');
  header.className = 'site';
  var html = '<div class="inner"><a class="brand" href="' + base + '">せどりブラウザツール</a><nav>';
  tools.forEach(function (t) {
    var href = /^https?:/.test(t[0]) ? t[0] : base + t[0] + '/';
    html += '<a href="' + href + '"' + (t[0] === current ? ' class="on"' : '') + '>' + t[1] + '</a>';
  });
  html += '</nav></div>';
  header.innerHTML = html;
  document.body.insertBefore(header, document.body.firstChild);

  var footer = document.createElement('footer');
  footer.className = 'site';
  footer.innerHTML = '<p style="margin:0 0 8px"><a class="btn sub" href="https://github.com/kobakouzi/jp-sedori-tools/issues/new?template=feedback.yml" target="_blank" rel="noopener">意見を送る(使いにくいところ・要望)</a> ' +
    '<span style="margin-left:8px">GitHubのアカウントが必要です。<a href="https://github.com/kobakouzi/jp-sedori-tools" target="_blank" rel="noopener">GitHubで見る</a></span></p>' +
    '入力したデータやファイルはお使いのブラウザの中だけで処理され、外部には送信されません。' +
    '手数料率などは目安です。最新の金額はセラーセントラルで確認してください。MIT License。';
  document.addEventListener('DOMContentLoaded', function () { document.body.appendChild(footer); });
})();
