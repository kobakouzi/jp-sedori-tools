// 保存係。ファイルは「ダウンロード/amazon-invoice-inbox/」に置く。
const INBOX = 'amazon-invoice-inbox';

chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: chrome.runtime.getURL('panel.html') });
});

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'download') {
    chrome.downloads.download({ url: msg.url, filename: `${INBOX}/${msg.filename}`, conflictAction: 'overwrite', saveAs: false });
  } else if (msg.type === 'report') {
    const s = msg.state;
    const json = JSON.stringify(s, null, 1);
    chrome.downloads.download({ url: 'data:application/json;base64,' + btoa(unescape(encodeURIComponent(json))),
      filename: `${INBOX}/${msg.filename}`, conflictAction: 'uniquify', saveAs: false });
    if (s.mode === 'since' && s.status === 'done' && s.lastOrderDate) {
      chrome.storage.local.get('last', (v) => {
        const last = v.last || {};
        if (!last[s.kind] || s.lastOrderDate > last[s.kind]) last[s.kind] = s.lastOrderDate;
        chrome.storage.local.set({ last });
      });
    }
  }
  return false;
});
