// 純粋な関数だけ（ページにも Chrome にも触らない）。content.js と単体テストの両方で使う。
(function (root) {
  const OID = /(\d{3}-\d{7}-\d{7}|D\d{2}-\d{7}-\d{7})/;

  // 通常注文・デジタル注文の番号を伏せる（末尾4桁だけ残す）。
  function maskOrderIds(text) {
    return String(text ?? '').replace(/(?:\d{3}|D\d{2})-\d{7}-\d{3}(\d{4})/g, '***-*******-****$1');
  }

  // 「2026年11月28日」→ '20261128'。見つからなければ null。
  function parseOrderDate(text) {
    const m = String(text || '').match(/(20\d\d)年(\d{1,2})月(\d{1,2})日/);
    return m ? `${m[1]}${m[2].padStart(2, '0')}${m[3].padStart(2, '0')}` : null;
  }

  // 領収書等のポップアップの HTML から請求書 PDF のリンクを取り出す（まったく同じリンクだけ1回にまとめる。
  // 請求書の見分けが ? 以降にある形でも取りこぼさないよう、? 以降も含めて比べる）。
  function invoiceLinks(html) {
    const out = [];
    const seen = new Set();
    for (const m of String(html || '').matchAll(/href="([^"]*invoice\.pdf[^"]*)"/g)) {
      const href = m[1].replace(/&amp;/g, '&');
      if (seen.has(href)) continue;
      seen.add(href);
      out.push(href);
    }
    return out;
  }

  // 取りに行ってよい宛先か（https の amazon.co.jp とその下だけ）。base は相対リンクの基準。
  function isAmazonUrl(u, base) {
    try {
      const x = new URL(u, base || 'https://www.amazon.co.jp/');
      return x.protocol === 'https:' && (x.hostname === 'amazon.co.jp' || x.hostname.endsWith('.amazon.co.jp'));
    } catch (e) { return false; }
  }

  // 保存するファイル名の決まり。個人は年だけ、ビジネスは注文日。
  function fileName(kind, ymd, oid, n, total) {
    const suffix = total > 1 ? `-${n}` : '';
    if (kind === 'business') return `amazon-biz-invoice-${ymd}-${oid}${suffix}.pdf`;
    return `amazon-invoice-${ymd.slice(0, 4)}-${oid}${suffix}.pdf`;
  }

  // 取り直しの一覧（no_pdf_*.txt の中身や手で書いた行）を読む。
  // 形: 'YYYYMMDD:注文番号' / 'YYYY:注文番号' / '注文番号'（日付なし）。重複と読めない行は外す。
  function parseRetryLines(text) {
    const out = [];
    const seen = new Set();
    for (const raw of String(text || '').split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      const m = line.match(OID);
      if (!m || seen.has(m[1])) continue;
      seen.add(m[1]);
      const d = line.match(/^(20\d{6}|20\d{2})\s*:/);
      out.push({ oid: m[1], date: d ? d[1] : null });
    }
    return out;
  }

  function parseTargets(text, kind) {
    let section = '', generated = '';
    const lines = [];
    for (const raw of String(text || '').split(/\r?\n/)) {
      const line = raw.trim();
      const stamp = line.match(/^# generated (\d{4}-\d{2}-\d{2} \d{2}:\d{2})$/);
      if (stamp) generated = stamp[1];
      if (/^\[.*\]$/.test(line)) section = line.slice(1, -1);
      else if (section === kind && ['business', 'personal'].includes(kind)) lines.push(line);
    }
    return { generated, list: parseRetryLines(lines.join('\n')) };
  }

  // 'YYYY-MM-DD' または 'YYYYMMDD' → 'YYYYMMDD'
  function ymdOf(s) {
    const d = String(s || '').replace(/-/g, '');
    return /^20\d{6}$/.test(d) ? d : null;
  }

  // 'YYYYMMDD' の翌日
  function nextDay(ymd) {
    const d = new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6, 8) + 1));
    return d.toISOString().slice(0, 10).replace(/-/g, '');
  }

  // 1ページ分の注文（日付つき）を見て、まだ先を見るか決める。
  // 注文履歴は新しい順なので、ページの中で一番新しい注文も開始日より前なら、そこで終わり。
  function pageIsBeforeSince(dates, since) {
    const known = dates.filter(Boolean);
    if (!known.length) return false;
    return known.every((d) => d < since);
  }

  // PDF かどうか（先頭が %PDF）
  function looksLikePdf(bytes) {
    return bytes && bytes.length > 1000 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
  }

  const api = { OID, maskOrderIds, parseOrderDate, invoiceLinks, isAmazonUrl, fileName, parseRetryLines, parseTargets, ymdOf, nextDay, pageIsBeforeSince, looksLikePdf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.InvLib = api;
})(typeof self !== 'undefined' ? self : this);
