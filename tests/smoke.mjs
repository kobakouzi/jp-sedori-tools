// Smoke tests for every tool. Opens the pages from disk (file://) in Chromium.
// Usage: npm test   (set CHROME_PATH to use an installed Chrome instead of Playwright's)
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const url = p => pathToFileURL(path.join(root, p)).href;
const fx = p => path.join(root, 'tests/fixtures', p);

// Load encoding-japanese in Node to decode Shift_JIS downloads.
const encCtx = { window: {} };
vm.runInNewContext(readFileSync(path.join(root, 'vendor/encoding.min.js'), 'utf8'), encCtx);
const Encoding = encCtx.window.Encoding || encCtx.Encoding;

let failed = 0;
function check(name, cond, detail) {
  console.log((cond ? 'ok   ' : 'FAIL ') + name + (cond || detail === undefined ? '' : '  -> ' + detail));
  if (!cond) failed++;
}

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const context = await browser.newContext({ acceptDownloads: true });

async function open(p) {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url(p));
  return { page, errors };
}

// 1. Top page + nav
{
  const { page, errors } = await open('index.html');
  check('top: 6 tool cards', (await page.locator('.tool-list a.card').count()) === 6);
  check('top: nav rendered', (await page.locator('header.site nav a').count()) === 6);
  check('top: no errors', errors.length === 0, errors.join(' | '));
}

// 2. Profit calculator
{
  const { page, errors } = await open('profit-calculator/index.html');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  // 19800 - 1584 (8%) - 614 (514+20+80) - (15000 - 1500) = 4102
  check('profit: default profit 4,102', (await page.textContent('#outProfit')) === '¥4,102', await page.textContent('#outProfit'));
  await page.fill('#price', '700');
  await page.fill('#cost', '300');
  await page.fill('#fbaFee', '0'); await page.fill('#storage', '0'); await page.fill('#inbound', '0');
  // under 750 yen -> 5% = 35 ; 700 - 35 - (300 - 30) = 395
  check('profit: under-750 rule', (await page.textContent('#outProfit')) === '¥395', await page.textContent('#outProfit'));
  await page.selectOption('#method', 'fbm');
  check('profit: FBM box shown', await page.isVisible('#fbmBox'));
  check('profit: no errors', errors.length === 0, errors.join(' | '));
}

// 3. Payment report (Shift_JIS)
{
  const { page, errors } = await open('payment-report/index.html');
  await page.setInputFiles('#file', fx('payment-report-sjis.csv'));
  await page.waitForSelector('#result', { state: 'visible' });
  const rows = await page.$$eval('#monthTable tbody tr', trs => trs.map(tr => [...tr.cells].map(td => td.textContent)));
  const oct = rows.find(r => r[0] === '2026-10');
  const nov = rows.find(r => r[0] === '2026-11');
  check('report: October total excludes transfer (3,769)', oct && oct[12] === '¥3,769', oct && oct[12]);
  check('report: November total (30,082)', nov && nov[12] === '¥30,082', nov && nov[12]);
  check('report: October orders 2 / units 3 / returns 1', oct && oct[1] === '2' && oct[2] === '3' && oct[3] === '1', oct && oct.slice(1, 4).join(','));
  check('report: grand total row', rows.some(r => r[0] === '合計'));
  await page.click('details summary');
  await page.fill('#costs', 'SKU-A,13000\nSKU-B,2500');
  await page.click('#recalc');
  const sku = await page.$$eval('#skuTable tbody tr', trs => trs.map(tr => [...tr.cells].map(td => td.textContent)));
  const a = sku.find(r => r[0] === 'SKU-A');
  // SKU-A: qty 1+1-1 = 1, total 17504-18335+17702 = 16871, cogs 13000 -> 3871
  check('report: SKU-A gross profit 3,871', a && a[6] === '¥3,871', a && a.join(','));
  check('report: no errors', errors.length === 0, errors.join(' | '));
}

// 4. Cost CSV - fill mode with Shift_JIS template
{
  const { page, errors } = await open('cost-csv/index.html');
  await page.setInputFiles('#file', fx('cost-template-sjis.csv'));
  await page.waitForSelector('#mapBox', { state: 'visible' });
  check('cost: key column guessed as ASIN', (await page.$eval('#keyCol', s => s.options[s.selectedIndex].text)).includes('ASIN'));
  check('cost: cost column guessed', (await page.$eval('#costCol', s => s.options[s.selectedIndex].text)).includes('原価'));
  await page.fill('#list', 'B0AAAAAAAA\t15800\nb0cccccccc,¥9,980\nB0ZZZZZZZZ 100');
  await page.click('#build');
  check('cost: unmatched reported', (await page.textContent('#unmatched')).includes('B0ZZZZZZZZ'));
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#dl')]);
  const buf = readFileSync(await dl.path());
  const text = Encoding.convert(Array.from(buf), { to: 'UNICODE', from: 'SJIS', type: 'string' });
  check('cost: output is Shift_JIS with Japanese header', text.startsWith('SKU,ASIN,商品名,原価,メモ'), text.slice(0, 40));
  check('cost: rows filled', text.includes('SKU-A,B0AAAAAAAA,テスト商品A,15800,') && text.includes('SKU-C,B0CCCCCCCC,テスト商品C,9980,'), text);
  check('cost: unmatched rows omitted', !text.includes('SKU-B'));
  check('cost: filename', dl.suggestedFilename() === 'cost-template-sjis_cost.csv', dl.suggestedFilename());
  check('cost: no errors', errors.length === 0, errors.join(' | '));
}

// 5. Cost CSV - new rows from header-only template
{
  const { page, errors } = await open('cost-csv/index.html');
  await page.setInputFiles('#file', fx('cost-header-only.csv'));
  await page.waitForSelector('#mapBox', { state: 'visible' });
  check('cost-new: mode switched to new', (await page.inputValue('#mode')) === 'new');
  await page.click('#fixedBox summary');
  await page.fill('#fixedFields input', '新品');
  await page.fill('#list', 'B0AAAAAAAA 1200\nB0BBBBBBBB 3400');
  await page.click('#build');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#dl')]);
  const text = readFileSync(await dl.path(), 'utf8');
  check('cost-new: rows created', text === 'ASIN,仕入れ価格,コンディション\r\nB0AAAAAAAA,1200,新品\r\nB0BBBBBBBB,3400,新品\r\n', JSON.stringify(text));
  check('cost-new: no errors', errors.length === 0, errors.join(' | '));
}

// 6. Return reply generator
{
  const { page, errors } = await open('return-reply/index.html');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  check('reply: no apology by default', !(await page.inputValue('#out')).includes('申し訳'));
  await page.fill('#f_order', '250-1234567-1234567');
  check('reply: order in subject', (await page.textContent('#subjectLine')).includes('250-1234567-1234567'));
  await page.click('button:has-text("検品結果と返金額のお知らせ")');
  await page.selectOption('#f_condition', 'opened');
  await page.fill('#f_price', '10000');
  await page.fill('#f_outShip', '800');
  // 10000 * 50% - 800 = 4200
  check('reply: opened refund 4,200', (await page.inputValue('#out')).includes('返金額:¥4,200'));
  await page.fill('#f_collect', '1000');
  check('reply: collect-on-delivery deducted', (await page.inputValue('#out')).includes('返金額:¥3,200'));
  await page.click('button:has-text("誤返金の再請求のお願い")');
  check('reply: mis-refund includes apology', (await page.inputValue('#out')).includes('申し訳'));
  const count = await page.locator('.tpl-btns button').count();
  check('reply: 7 templates', count === 7, count);
  check('reply: no errors', errors.length === 0, errors.join(' | '));
}

// 7. Guide + extension pages render
for (const p of ['fba-reimbursement/index.html', 'chrome-extension/index.html']) {
  const { page, errors } = await open(p);
  check(p + ': has h1', (await page.locator('h1').count()) === 1);
  check(p + ': no errors', errors.length === 0, errors.join(' | '));
}

// 8. Extension content script on a mock product page
{
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setContent('<html><body><input id="ASIN" value="B0TESTASIN"><span id="productTitle"> SONY ワイヤレスヘッドホン WH-CH720N ブラック </span>' +
    '<div id="corePrice_feature_div"><span class="a-price"><span class="a-offscreen">￥12,800</span></span></div></body></html>');
  await page.evaluate(() => {
    const store = {};
    window.chrome = { storage: { sync: { get: (d, cb) => cb(Object.assign({}, d, store)), set: (o) => Object.assign(store, o) } } };
  });
  await page.addScriptTag({ content: readFileSync(path.join(root, 'chrome-extension/extension/content.js'), 'utf8') });
  await page.waitForFunction(() => document.getElementById('sedori-asin-panel-host'));
  const info = await page.evaluate(() => {
    const r = document.getElementById('sedori-asin-panel-host').shadowRoot;
    const cost = r.getElementById('cost');
    cost.value = '9000'; cost.dispatchEvent(new Event('input'));
    return { asin: r.getElementById('asin').textContent, q: r.getElementById('q').value, price: r.getElementById('price').value, profit: r.getElementById('profit').textContent, links: [...r.querySelectorAll('#links a')].map(a => a.href) };
  });
  check('ext: ASIN read', info.asin === 'B0TESTASIN', info.asin);
  check('ext: model number query', info.q === 'WH-CH720N', info.q);
  check('ext: price read', info.price === '12800', info.price);
  // 12800 - 1024 - 514 - (9000 - 900) = 3162
  check('ext: profit', info.profit === '¥3,162', info.profit);
  check('ext: keepa link', info.links[0] === 'https://keepa.com/#!product/5-B0TESTASIN');
  check('ext: no errors', errors.length === 0, errors.join(' | '));
}

await browser.close();
console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
