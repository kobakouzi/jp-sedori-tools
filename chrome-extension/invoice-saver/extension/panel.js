const L = self.InvLib;
const $ = (id) => document.getElementById(id);
const val = (name) => document.querySelector(`input[name=${name}]:checked`).value;
const FIRST_SINCE = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`; })(); // 初回は今月の1日から
let tabId = null;

function show(t) { $('status').textContent = L.maskOrderIds(t); }
function dash(ymd) { return `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`; }

function fillSince() {
  chrome.storage.local.get('last', (v) => {
    const last = (v.last || {})[val('kind')];
    $('since').value = last ? dash(L.nextDay(last)) : FIRST_SINCE;
    $('sinceNote').textContent = last ? `前回の最後の注文日 ${dash(last)} の翌日` : '初回（今月の1日から）';
  });
}
document.querySelectorAll('input[name=kind]').forEach((r) => r.addEventListener('change', fillSince));
fillSince();

$('files').addEventListener('change', async (e) => {
  const texts = await Promise.all([...e.target.files].map((f) => f.text()));
  $('retry').value = [$('retry').value.trim(), ...texts].filter(Boolean).join('\n');
  document.querySelector('input[name=mode][value=retry]').checked = true;
});

async function amazonTab() {
  const tabs = await chrome.tabs.query({ url: 'https://www.amazon.co.jp/*' });
  const t = tabs.find((x) => /your-orders|order-history/.test(x.url)) || tabs[0];
  if (t) return t.id;
  const nt = await chrome.tabs.create({ url: 'https://www.amazon.co.jp/your-orders/orders', active: false });
  await new Promise((res) => {
    const f = (id, info) => { if (id === nt.id && info.status === 'complete') { chrome.tabs.onUpdated.removeListener(f); res(); } };
    chrome.tabs.onUpdated.addListener(f);
  });
  return nt.id;
}

$('start').addEventListener('click', async () => {
  const kind = val('kind');
  const mode = val('mode');
  const job = { kind, mode };
  if (mode === 'since') {
    job.since = L.ymdOf($('since').value);
    if (!job.since) return show('開始日を入れてください');
  } else {
    job.retry = L.parseRetryLines($('retry').value);
    if (!job.retry.length) return show('取り直す注文番号がありません');
  }
  try {
    tabId = await amazonTab();
    await chrome.scripting.executeScript({ target: { tabId }, files: ['lib.js', 'content.js'] });
    const probe = await chrome.tabs.sendMessage(tabId, { type: 'probe' });
    if (/signin/.test(probe.path)) return show('Amazon にログインしてから、もう一度押してください');
    if (probe.kindHint !== kind && !confirm(`選んだのは「${kind === 'business' ? 'ビジネス' : '個人'}」ですが、開いている Amazon は「${probe.kindHint === 'business' ? 'ビジネス' : '個人'}」に見えます。このまま続けますか？`)) return show('止めました');
    const r = await chrome.tabs.sendMessage(tabId, { type: 'start', job });
    if (r.ok) {
      // Amazon のタブを前に出す（裏のタブだと Chrome が待ち時間を引き延ばし、ほぼ止まる）
      const t = await chrome.tabs.update(tabId, { active: true });
      await chrome.windows.update(t.windowId, { focused: true });
    }
    show(r.ok ? '始めました。Amazon のタブを前に出したままにしてください（進み具合はそのタブの右上に出ます）' : r.why);
  } catch (e) {
    show('始められませんでした: ' + e);
  }
});

$('stop').addEventListener('click', () => { if (tabId) chrome.tabs.sendMessage(tabId, { type: 'stop' }); });

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type !== 'progress') return;
  const s = msg.state;
  const head = { running: '動いています', done: '終わりました', stopped: '止めました' }[s.status] || s.status;
  show([`${head}　${s.where || ''}`,
    `注文 ${s.orders} 件・請求書 ${s.pdfs} 枚・請求書なし ${s.noPdf.length} 件・失敗 ${s.errors.length} 件`,
    s.lastOrderDate ? `いちばん新しい注文日 ${dash(s.lastOrderDate)}` : '',
    s.status === 'running' ? '' : '\n保存先：ダウンロード/amazon-invoice-inbox（実行記録 run-*.json も同じ場所）',
    ...s.errors.slice(-5)].filter(Boolean).join('\n'));
});
