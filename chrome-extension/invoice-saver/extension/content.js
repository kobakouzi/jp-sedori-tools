// amazon.co.jp の注文履歴のタブの中で動く。ページを読むだけで、注文の変更・購入は一切しない。
// やり方：iframe で注文履歴を開き、「領収書等」の中の invoice.pdf を取る。
(function () {
  if (window.__invSaverLoaded) return;
  window.__invSaverLoaded = true;
  const L = self.InvLib;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let stopFlag = false;
  let running = false;

  function send(msg) {
    if (msg.type === 'progress' || msg.type === 'report') {
      // noPdf と files[].oid は実行記録（請求書なしの注文の取り直し）に必要なので残す。
      // 表示用の値だけ伏せ、PDF の保存名や注文の取得には使わない。
      msg = { ...msg, state: { ...msg.state,
        where: L.maskOrderIds(msg.state.where), status: L.maskOrderIds(msg.state.status),
        errors: msg.state.errors.map((e) => L.maskOrderIds(e)) } };
    }
    if (msg.type === 'progress') showBox(msg.state);
    try { chrome.runtime.sendMessage(msg); } catch (e) { /* パネルが閉じていても続ける */ }
  }

  // このタブの中に進み具合を出す。Chrome は裏のタブの待ち時間を大きく引き延ばす（1分に1回）ので、
  // このタブを前に出したまま動かす（12/8 裏のタブで1ページ目に8分止まった）。
  const baseTitle = document.title;
  function showBox(s) {
    let box = document.getElementById('__invsaver');
    if (!box) {
      box = document.createElement('div');
      box.id = '__invsaver';
      box.style.cssText = 'position:fixed;top:10px;right:10px;z-index:2147483647;background:#fff;border:3px solid #f90;'
        + 'border-radius:8px;padding:12px 16px;font:14px/1.6 sans-serif;color:#222;white-space:pre-wrap;max-width:360px;box-shadow:0 2px 12px #0004';
      const text = document.createElement('div');
      const btn = document.createElement('button');
      btn.textContent = '止める';
      btn.style.cssText = 'margin-top:8px;font-size:14px';
      btn.addEventListener('click', () => { stopFlag = true; btn.disabled = true; });
      box.append(text, btn);
      document.body.appendChild(box);
    }
    const head = { running: '請求書を保存しています', done: '終わりました', stopped: '止めました' }[s.status] || s.status;
    box.firstChild.textContent = L.maskOrderIds([head + '　' + (s.where || ''),
      `注文 ${s.orders} 件・請求書 ${s.pdfs} 枚・請求書なし ${s.noPdf.length} 件・失敗 ${s.errors.length} 件`,
      s.status === 'running' ? 'このタブを前に出したままにしてください（裏に回すと止まったように遅くなります）'
        : '終わりました。保存先はダウンロード/amazon-invoice-inbox です'].join('\n'));
    box.lastChild.style.display = s.status === 'running' ? '' : 'none';
    document.title = s.status === 'running' ? `【保存中 ${s.pdfs}枚】${baseTitle}` : baseTitle;
  }

  function kindHint() {
    const head = (document.querySelector('#navbar, #nav-belt, header') || document.body).innerText.slice(0, 3000);
    return /ビジネス|Amazon Business/i.test(head) ? 'business' : 'personal';
  }

  function toBase64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }

  function listUrl(kind, year, page) {
    // 個人は startIndex、ビジネスは # の頁送り（12/5 に両方で確認した形）
    if (kind === 'business') return `/your-orders/orders?_ivs=${year}${page}#time/${year}/pagination/${page + 1}/`;
    return `/your-orders/orders?timeFilter=year-${year}&startIndex=${page * 10}`;
  }

  async function loadPage(url) {
    const fr = document.createElement('iframe');
    fr.style.cssText = 'width:1000px;height:800px;position:fixed;left:-3000px;top:0';
    document.body.appendChild(fr);
    fr.src = url;
    let spans = [];
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try {
        if (fr.contentDocument && fr.contentDocument.readyState === 'complete') {
          spans = [...fr.contentDocument.querySelectorAll('span[data-a-popover]')].filter((s) => s.textContent.trim() === '領収書等');
          if (spans.length) break;
        }
      } catch (e) { /* 読み込み中 */ }
    }
    await sleep(1500);
    const items = [];
    try {
      for (const s of [...fr.contentDocument.querySelectorAll('span[data-a-popover]')].filter((x) => x.textContent.trim() === '領収書等')) {
        const u = JSON.parse(s.getAttribute('data-a-popover')).url;
        const oid = (u.match(L.OID) || [])[1];
        let card = s;
        for (let k = 0; k < 12 && card && !L.parseOrderDate(card.innerText); k++) card = card.parentElement;
        items.push({ popover: u, oid, date: card ? L.parseOrderDate(card.innerText) : null });
      }
    } finally {
      fr.remove();
    }
    return items;
  }

  async function dateFromDetails(oid) {
    try {
      const h = await (await amazonFetch(`/gp/your-account/order-details?orderID=${oid}`)).text();
      const i = h.indexOf('注文日');
      return L.parseOrderDate(i >= 0 ? h.slice(i, i + 400) : h);
    } catch (e) { return null; }
  }

  // Amazon 以外には送らない。転送先も Amazon でなければ捨てる。
  // 領収書等・注文詳細は転送されない前提なので転送自体を止める（follow=false）。PDF は転送の有無が未確認なので追う。
  async function amazonFetch(u, follow) {
    if (!L.isAmazonUrl(u, location.href)) throw new Error('Amazon 以外の宛先なので取りに行かない');
    const r = await fetch(new URL(u, location.href), { credentials: 'include', redirect: follow ? 'follow' : 'error' });
    if (!L.isAmazonUrl(r.url)) throw new Error('Amazon 以外へ転送されたので捨てた');
    return r;
  }

  async function saveOrder(job, S, item) {
    const h = await (await amazonFetch(item.popover)).text();
    const links = L.invoiceLinks(h);
    if (!links.length) { S.noPdf.push(`${item.date || 'nodate'}:${item.oid}`); return; }
    let n = 0;
    for (const href of links) {
      n++;
      if (stopFlag) return;
      await sleep(1200);
      try {
        const r = await amazonFetch(href, true);
        const bytes = new Uint8Array(await r.arrayBuffer());
        if (!r.ok || !L.looksLikePdf(bytes)) { S.errors.push(`請求書${n}: ${r.status} PDFでない(${bytes.length}バイト)`); continue; }
        const filename = L.fileName(job.kind, item.date || 'nodate', item.oid, n, links.length);
        send({ type: 'download', filename, url: 'data:application/pdf;base64,' + toBase64(bytes) });
        S.pdfs++;
        S.files.push({ oid: item.oid, date: item.date, n, total: links.length, filename, key: href.split('?')[0] });
      } catch (e) {
        S.errors.push(`請求書${n}: ${L.maskOrderIds(e).slice(0, 80)}`);
      }
    }
  }

  async function runSince(job, S) {
    const nowYear = new Date().getFullYear();
    const sinceYear = +job.since.slice(0, 4);
    for (let y = nowYear; y >= sinceYear && !stopFlag; y--) {
      const seen = new Set();
      for (let p = 0; p < 100 && !stopFlag; p++) {
        S.where = `${y}年 ${p + 1}ページ目`;
        send({ type: 'progress', state: S });
        const items = await loadPage(listUrl(job.kind, y, p));
        if (!items.length) break;
        const fresh = items.filter((it) => it.oid && !seen.has(it.oid));
        if (!fresh.length) break;
        fresh.forEach((it) => seen.add(it.oid));
        for (const it of fresh) {
          if (stopFlag) break;
          if (it.date && it.date < job.since) continue;
          S.orders++;
          if (it.date && (!S.lastOrderDate || it.date > S.lastOrderDate)) S.lastOrderDate = it.date;
          try { await saveOrder(job, S, it); } catch (e) { S.errors.push(`注文${S.orders}件目: ${L.maskOrderIds(e).slice(0, 80)}`); }
          send({ type: 'progress', state: S });
          await sleep(300);
        }
        if (L.pageIsBeforeSince(items.map((it) => it.date), job.since)) break;
      }
    }
  }

  async function runRetry(job, S) {
    for (const r of job.retry) {
      if (stopFlag) break;
      let date = r.date;
      if (!date || date.length !== 8) date = (await dateFromDetails(r.oid)) || (date && date.length === 4 && job.kind === 'personal' ? date + '0101' : null);
      S.where = `${S.orders + 1}/${job.retry.length}件目`;
      S.orders++;
      try {
        await saveOrder(job, S, { oid: r.oid, date, popover: `/your-orders/invoice/popover?orderId=${r.oid}` });
      } catch (e) { S.errors.push(`注文${S.orders}件目: ${L.maskOrderIds(e).slice(0, 80)}`); }
      send({ type: 'progress', state: S });
      await sleep(800);
    }
  }

  async function run(job) {
    running = true;
    stopFlag = false;
    const S = { kind: job.kind, mode: job.mode, since: job.since || null, startedAt: new Date().toISOString(),
      status: 'running', where: '', orders: 0, pdfs: 0, noPdf: [], errors: [], files: [], lastOrderDate: null };
    try {
      if (job.mode === 'retry') await runRetry(job, S); else await runSince(job, S);
      S.status = stopFlag ? 'stopped' : 'done';
    } catch (e) {
      S.status = 'error ' + L.maskOrderIds(e).slice(0, 120);
    }
    S.finishedAt = new Date().toISOString();
    const ts = S.finishedAt.replace(/[-:]/g, '').slice(0, 15);
    send({ type: 'report', filename: `run-${job.kind}-${ts}.json`, state: S });
    send({ type: 'progress', state: S });
    running = false;
  }

  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (msg.type === 'probe') reply({ kindHint: kindHint(), running, path: location.pathname });
    else if (msg.type === 'start') {
      if (running) reply({ ok: false, why: 'もう動いています' });
      else { run(msg.job); reply({ ok: true }); }
    } else if (msg.type === 'stop') { stopFlag = true; reply({ ok: true }); }
    return false;
  });
})();
