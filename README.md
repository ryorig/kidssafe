# 神山町こども安全マップ（KidsSafe Kamiyama）

> **デモ版です。** 場所と内容は聞き取りをもとにしたもので、現地での確認はこれからです。

徳島県神山町の子どもが、ふだん通る道で「気をつける場所」と「たよれる場所」を確かめるための地図です。
Code for FUKUI の [KidsSafe](https://github.com/code4fukui/kidssafe-template) をもとに、神山町での聞き取りを反映して作りました。サーバーもデータベースも使わず、CSVファイルを直すだけで更新できます。

*A child-safety map for Kamiyama, Tokushima, Japan, based on Code for FUKUI's KidsSafe. Static files only: edit the CSVs in `data/` and push.*

## できること

- **標識でわかる**：気をつける場所は黄色いひし形、助けてもらえる場所は青、避難場所は緑。色だけでなく、形と絵でも見分けられます。
- **いま気をつける場所**：時刻と季節から、夜・冬・桜の時期・登下校の時間に合う場所を先に出します。
- **こども／おとなの切り替え**：同じ場所を、子ども向けの言葉と、情報源つきの大人向けの説明で読めます。
- **記号で絞り込む**：地図の上の記号を押すと、その記号の場所だけが出ます。もう一度押すと元にもどります。
- **リストから開く**：リストは記号と名前だけ。押すと、地図に重ねて説明が出ます。
- **現在地**：青い丸が歩くのに合わせて動き、近い順にも並べ替えられます。位置情報は端末の中だけで使います。
- **こまったとき**：110番・119番、いまいる場所を自分で選んだ相手に送る機能、近くの大人がいる場所、公衆電話の場所とかけ方。「おとな」のときは「助けるとき」に変わり、子どもを助ける手順が出ます。
- **電波が弱くても開ける**：一度開いた画面と、見た範囲の地図を端末に残します。
- **印刷**：学校や家庭で配れるA4の一覧とQRコード。

## データを直す

`edit.html` を開くと、地図を押して場所を足したり、文を直したりできます。保存したCSVを `data/` に上げると、自動で点検してから公開します。くわしくは [docs/運用手順書.md](docs/運用手順書.md) へ。

## ファイル

| 場所 | 中身 |
| :-- | :-- |
| `data/hazards.csv` | 気をつける場所 |
| `data/helps.csv` | たよれる場所、公衆電話、AED、避難場所 |
| `data/layers.csv` | 標識の種類、名前、最初に表示するか |
| `config.js` | 地図の名前、中心、デモ版の表示の切り替え |
| `src/steps.js` | 「助けるとき」の手順と、もとの資料 |
| `src/` | プログラム |
| `tools/check.mjs` | 公開前の点検 |
| `vendor/` | 同梱している外部の部品 |

## 手元で動かす

```sh
npm start        # http://localhost:8000 （Python 3 を使います）
npm run check    # データの点検
```

ビルドは不要です。

## ほかの地域で使う

`config.js` の地名・中心・範囲、`data/` のCSV、`src/check.js` の `AREA`（位置の点検範囲）と、`index.html`・`manifest.webmanifest` の名前を差し替えてください。

## ライセンスと出典

- プログラム：[MIT](LICENSE)。もとの KidsSafe の著作権表示を残しています。
- 地図：[国土地理院 地理院タイル](https://maps.gsi.go.jp/development/ichiran.html)
- 位置の一部：© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)（ODbL）
- 施設の情報：神山町、徳島県警察の公開資料（各行の「参考URL」）
- 部品：[MapLibre GL JS](https://maplibre.org/)（BSD-3-Clause）、[QR Code Generator](https://github.com/kazuhikoarase/qrcode-generator)（MIT）、[BIZ UDPゴシック](https://github.com/googlefonts/morisawa-biz-ud-gothic)（SIL OFL 1.1）

この地図は安全を保証するものではありません。
