(function () {
  'use strict';
  var Fees = window.SedoriFees;
  var DEFAULTS = { category: 'electronics', fbaSize: 'std60', pointRate: 10 };
  function fill(id, items) {
    var sel = document.getElementById(id);
    items.forEach(function (it) { var o = document.createElement('option'); o.value = it.id; o.textContent = it.name; sel.appendChild(o); });
  }
  fill('category', Fees.CATEGORIES);
  fill('fbaSize', Fees.FBA_SIZES);
  chrome.storage.sync.get(DEFAULTS, function (s) {
    Object.keys(DEFAULTS).forEach(function (k) { document.getElementById(k).value = s[k]; });
  });
  document.getElementById('save').addEventListener('click', function () {
    var o = {
      category: document.getElementById('category').value,
      fbaSize: document.getElementById('fbaSize').value,
      pointRate: Number(document.getElementById('pointRate').value) || 0
    };
    chrome.storage.sync.set(o, function () {
      document.getElementById('saved').textContent = '保存しました';
      setTimeout(function () { document.getElementById('saved').textContent = ''; }, 1500);
    });
  });
})();
