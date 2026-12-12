# せどりブラウザツール (jp-sedori-tools)

Amazon.co.jp で物販(せどり)をしている個人セラー向けの、無料ツール集です。

- **インストール不要**:ブラウザでページを開くだけで使えます。Python も Node.js も要りません。
- **データは外部に送信しません**:読み込んだCSVや入力内容は、すべてお使いのブラウザの中だけで処理されます。サーバーはありません。
- **日本のセラーセントラル向け**:Shift_JIS のCSV、日本語の列名、ポイント還元を前提にしています。

## ツール一覧

| ツール | できること |
| --- | --- |
| [利益計算](profit-calculator/) | 販売価格・仕入れ値・ポイント還元・FBA手数料から利益・利益率・ROIを計算。目標利益率から仕入れ上限を逆算 |
| [セラセンCSV集計](https://kobakouzi.github.io/jp-spapi-finance/) | 姉妹プロジェクト [jp-spapi-finance](https://github.com/kobakouzi/jp-spapi-finance) のWeb版。セラセンのCSVを入れるだけで月別に集計 |
| [原価CSV一括作成](cost-csv/) | ツールのアップロード用フォーマットCSVに、ASIN(SKU)と仕入れ価格を流し込んで一括変更用CSVを作成 |
| [FBA返品の補填を受けるこつ](fba-reimbursement/) | 返品理由と実際の状態が食い違うときの補填申請の考え方と、申請前チェックリスト |
| [返品・補填の文面ジェネレーター](return-reply/) | Amazonへの補填申請・追加質問、購入者への返品案内・検品結果などの下書き(7種)。返金額も自動計算 |
| [返金の不足チェック](refund-gap/) | Amazonビジネスの返金CSVと注文履歴CSVから、返品したのに返金が全額より少ない品と額を一覧にする(開封品の半額返金の申請用) |
| [Chrome拡張「Amazon 請求書まとめ保存」](chrome-extension/invoice-saver/) | 注文履歴から仕入れの請求書PDFをまとめて保存(個人・ビジネス両方、1注文に複数枚も全部) |
| [Chrome拡張「せどりASINパネル」](chrome-extension/) | 商品ページにASINコピー、Keepa・Yahoo!・楽天検索リンク、簡易利益計算のパネルを表示 |

## 意見・要望

使ってみて困ったこと、こうだと助かることは [Issues の「意見・使いにくいところ」フォーム](https://github.com/kobakouzi/jp-sedori-tools/issues/new?template=feedback.yml) から送ってください(GitHubのアカウントが必要です)。各ページの下にもリンクがあります。注文番号や購入者名、CSVの中身は貼らないでください。

## 使い方

### Webで使う

GitHub Pages で公開しているページを開いてください。

`https://kobakouzi.github.io/jp-sedori-tools/`

### 手元で使う

このリポジトリをZIPでダウンロードして解凍し、`index.html` をブラウザで開くだけで動きます。

### Chrome拡張

`chrome-extension/sedori-asin-panel.zip` を解凍し、`chrome://extensions` で「デベロッパーモード」をオンにして「パッケージ化されていない拡張機能を読み込む」から解凍したフォルダを選びます。

## 構成

```
index.html              トップページ
common/                 共通のCSS・CSV処理・ナビゲーション・手数料表(fees.js)
vendor/                 encoding-japanese (Shift_JIS変換, MIT)
profit-calculator/      利益計算
payment-report/         旧URL用の案内(jp-spapi-finance へ移動)
cost-csv/               原価CSV一括作成
fba-reimbursement/      FBA補填のガイド
return-reply/           返品・補填の文面ジェネレーター
refund-gap/             返金の不足チェック(計算は gap.js)
chrome-extension/       Chrome拡張(extension/ がソース。invoice-saver/ は請求書まとめ保存)
scripts/                拡張ZIPの作成スクリプト
tests/                  ブラウザでの動作テスト(Playwright)
```

ビルド工程はありません。各ページは素のHTML・CSS・JavaScriptです。

## 開発

```sh
# 拡張機能のZIPを作り直す
./scripts/build-extension-zip.sh
./scripts/build-invoice-saver-zip.sh

# 返金の不足チェックの計算テスト(macOS は追加のインストール不要。Node.js でも動く)
osascript -l JavaScript tests/refund-gap.jxa.js
# 請求書まとめ保存の lib.js のテストは tests/invoice-saver-lib.html をブラウザで開く

# 動作テスト(Node.js と Playwright が必要)
npm install
npx playwright install chromium
npm test
```

## 注意

- 手数料は [Amazon出品サービスの料金ページ](https://sell.amazon.co.jp/pricing)(2026年11月時点)の料金表をもとに `common/fees.js` にまとめています。販売手数料は税抜の料率に消費税10%を加えて計算し、FBA配送代行手数料・在庫保管手数料は税込の金額です。Amazonは手数料を改定するため、変更があったら `common/fees.js` を更新し、`./scripts/build-extension-zip.sh` で拡張にも反映してください。
- 文面ジェネレーターとガイドは、実際に補填が通った経験をもとにした実務メモです。結果を保証するものではありません。
- Amazon および Amazon.co.jp は Amazon.com, Inc. またはその関連会社の商標です。このプロジェクトはAmazonとは関係ありません。

## 関連プロジェクト

- [jp-spapi-finance](https://github.com/kobakouzi/jp-spapi-finance):SP-APIの財務データの取り込みと、セラセンCSVの月別集計(Python版・Web版)。売上・手数料の集計はこちらが担当しています

## ライセンス

MIT License。`vendor/encoding.min.js` は [encoding-japanese](https://github.com/polygonplanet/encoding.js)(MIT)です。
