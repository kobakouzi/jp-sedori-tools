(function () {
  'use strict';
  var DEFAULTS = { rate: 8, fbaFee: 514, pointRate: 10 };
  var ids = Object.keys(DEFAULTS);
  chrome.storage.sync.get(DEFAULTS, function (s) {
    ids.forEach(function (k) { document.getElementById(k).value = s[k]; });
  });
  document.getElementById('save').addEventListener('click', function () {
    var o = {};
    ids.forEach(function (k) { o[k] = Number(document.getElementById(k).value) || 0; });
    chrome.storage.sync.set(o, function () {
      document.getElementById('saved').textContent = '保存しました';
      setTimeout(function () { document.getElementById('saved').textContent = ''; }, 1500);
    });
  });
})();
