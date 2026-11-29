/*
 * Small CSV / TSV helpers shared by the tools.
 * Everything runs locally in the browser. No data is sent anywhere.
 * Requires vendor/encoding.min.js (encoding-japanese) for Shift_JIS support.
 */
(function (global) {
  'use strict';

  /** Read a File as text, auto-detecting UTF-8 / Shift_JIS. Returns {text, encoding}. */
  async function readFileText(file) {
    const buf = new Uint8Array(await file.arrayBuffer());
    let encoding = 'UTF8';
    if (global.Encoding) {
      const detected = global.Encoding.detect(buf);
      if (detected === 'SJIS' || detected === 'EUCJP' || detected === 'JIS') encoding = detected;
    }
    let text;
    if (encoding === 'UTF8') {
      text = new TextDecoder('utf-8').decode(buf);
    } else {
      text = global.Encoding.convert(buf, { to: 'UNICODE', from: encoding, type: 'string' });
    }
    const hasBom = text.charCodeAt(0) === 0xfeff;
    if (hasBom) text = text.slice(1);
    return { text, encoding, hasBom };
  }

  /** Guess the delimiter from the first lines. */
  function guessDelimiter(text) {
    const sample = text.split(/\r?\n/).slice(0, 20).join('\n');
    const tabs = (sample.match(/\t/g) || []).length;
    const commas = (sample.match(/,/g) || []).length;
    return tabs > commas ? '\t' : ',';
  }

  /** RFC4180-ish parser. Returns array of rows (array of strings). */
  function parse(text, delimiter) {
    const d = delimiter || guessDelimiter(text);
    const rows = [];
    let row = [], field = '', i = 0, inQuotes = false;
    while (i < text.length) {
      const c = text[i];
      if (inQuotes) {
        if (c === '"') {
          if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
          inQuotes = false; i++; continue;
        }
        field += c; i++; continue;
      }
      if (c === '"' && field === '') { inQuotes = true; i++; continue; }
      if (c === d) { row.push(field); field = ''; i++; continue; }
      if (c === '\r') { i++; continue; }
      if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
      field += c; i++;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows;
  }

  function escapeField(v, d) {
    const s = v == null ? '' : String(v);
    if (s.includes('"') || s.includes(d) || s.includes('\n') || s.includes('\r')) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  function stringify(rows, delimiter) {
    const d = delimiter || ',';
    return rows.map(r => r.map(v => escapeField(v, d)).join(d)).join('\r\n') + '\r\n';
  }

  /** Download text as a file. encoding: 'UTF8' (with BOM) | 'UTF8N' (no BOM) | 'SJIS'. */
  function download(filename, text, encoding) {
    let blob;
    if (encoding === 'SJIS' && global.Encoding) {
      const codes = global.Encoding.stringToCode(text);
      const sjis = global.Encoding.convert(codes, { to: 'SJIS', from: 'UNICODE' });
      blob = new Blob([new Uint8Array(sjis)], { type: 'text/csv' });
    } else if (encoding === 'UTF8N') {
      blob = new Blob([text], { type: 'text/csv' });
    } else {
      blob = new Blob(['﻿' + text], { type: 'text/csv' });
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  /** "¥1,234" / "-1,234" / "（1,234）" -> number. Empty -> 0. */
  function toNumber(v) {
    if (v == null) return 0;
    let s = String(v).trim();
    if (!s) return 0;
    s = s.replace(/[０-９．－]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
    let neg = false;
    if (/^[(（].*[)）]$/.test(s)) { neg = true; s = s.slice(1, -1); }
    s = s.replace(/[¥￥,円\s]/g, '').replace(/−/g, '-');
    const n = Number(s);
    if (!isFinite(n)) return 0;
    return neg ? -n : n;
  }

  /** Format yen. */
  function yen(n) {
    const r = Math.round(n);
    return (r < 0 ? '-' : '') + '¥' + Math.abs(r).toLocaleString('ja-JP');
  }

  /** Attach drag&drop + click to a drop zone element. onFile(file). */
  function bindDrop(el, input, onFile) {
    el.addEventListener('click', () => input.click());
    input.addEventListener('change', () => { if (input.files[0]) onFile(input.files[0]); input.value = ''; });
    el.addEventListener('dragover', e => { e.preventDefault(); el.classList.add('over'); });
    el.addEventListener('dragleave', () => el.classList.remove('over'));
    el.addEventListener('drop', e => {
      e.preventDefault(); el.classList.remove('over');
      if (e.dataTransfer.files[0]) onFile(e.dataTransfer.files[0]);
    });
  }

  global.SedoriCSV = { readFileText, guessDelimiter, parse, stringify, download, toNumber, yen, bindDrop };
})(window);
