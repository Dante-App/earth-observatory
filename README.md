# 地球観測室

宇宙から3Dの地球を見下ろし、世界の課題と解決の糸口を俯瞰するための画面です。

- 国にカーソルを合わせると光り、クリックするとその国の課題・解決策・歴史が出ます。
- 分析室：重要度・緊急度・影響力で課題を見渡します。
- 流れと障害：ヒト・モノ・カネ・情報の流れを止めている要因を相関図で示します。
- 日本の産業：公式統計による産業別の経済規模・働く人・取引のつながりと、関係する法律の条文・判例を見られます。
- 災害警報：GDACS の災害警報を1時間ごとに自動で集め、地球の上に表示します。
- 世界の報道：GDELT から英語と65言語の報道を1時間ごとに読み、食料・水・エネルギー・避難・物価・検閲・封鎖などの記事を、場所と主題ごとに束ねて青い点で表示します。言語ごとの記事数と、直近24時間の報道の推移を見られます。
- 滞りの分析：報道から「流れの滞り」を選び、経緯・言い分・考える枠組み・解く手がかりをまとめ、式で表せるものは式を物語として読み解きます（AI が書いたものです）。
- 現地メディア：報道に現れた媒体を国ごとに集めた一覧です。まだ媒体が見つかっていない国もわかります。報道の束では、どの国の媒体が書いたか、現地の媒体の記事かを示します。
- 現地メディアの配信：報道の一覧に現地の媒体が現れにくい27か国は、現地メディアの RSS を1時間ごとに直接読み、直近7日の見出しを国ごとに見られます。
- 人道機関の報告：ReliefWeb（国連OCHA）の最新の報告と、人道機関が追っている災害を国ごとに表示します。

## ファイル

| パス | 中身 |
| --- | --- |
| `index.html` | 画面本体 |
| `countries.json` | 国境データ（Natural Earth 1:110m、パブリックドメイン） |
| `jp.json` | 日本の産業データ（内閣府 国民経済計算、総務省 労働力調査・産業連関表、e-Gov法令API） |
| `data/gdacs.json` | 自動収集した災害警報 |
| `data/status.json` | 災害警報の収集を最後に確かめた時刻と結果 |
| `data/news.json` | 自動収集した報道の束（直近24時間） |
| `data/reliefweb.json` | 自動収集した人道機関の報告（直近14日）と進行中の災害 |
| `data/outlets.json` | 見つかった媒体の一覧（国・決め方・言語・見た日） |
| `data/outlet-map.json` | 国ごとのまとめ（画面用） |
| `data/local.json` | 現地メディアの RSS から集めた見出し（直近7日、国ごと）と、媒体ごとの読めたかどうか |
| `data/analysis.json` | 滞りの分析（AI が書いたもの。判定と、くわしく調べた件） |
| `data/fx.json` | 約150の通貨のレート（いまと、1か月〜10年前） |
| `data/people.json` | 国ごとの人口・移動の差し引き・送金・投資・国の富 |
| `data/migration.json` | どこで生まれた人がどこに住むか、難民の出身と行き先 |
| `data/industry.json` | 産業ごとの付加価値（1年ごと・半期ごと） |
| `data/gaps.json` | 商品・サービスの違いと要因、起業の種（1件ずつ調べたもの） |
| `data/habits.json` | お金とネットの使い方（世界銀行 Global Findex） |
| `data/places.json` | 町の店と設備の数（© OpenStreetMap contributors、ODbL） |
| `data/world.json` | 国の富の内訳（資産の種類ごと）、賃金の平均と中央値（産業・職業ごと）、働く人の数 |
| `data/flows.json` | 国から国へのお金の流れ（貿易・直接投資・証券投資。1億ドル以上の組） |
| `data/groups.json` | 国を大陸・文化圏・言語圏に分けた表 |
| `docs/shikumi.html` | このサービスのしくみとデータの流れの説明（ブラウザで開く） |
| `data/nations.json` | 国の略号・通貨・位置（mledoze/countries、ODbL） |
| `data/solutions.json` | 解決の実例（課題・手段・結果・論文・関わった企業や機関） |
| `data/paper-metrics.json` | 論文の引用・雑誌・撤回・著者の所属・資金の記録（OpenAlex から） |
| `scripts/paper-metrics.mjs` | 上の記録を集め直す |
| `docs/solutions-guide.md` | 解決の実例を足すときの決まり |
| `docs/gaps-guide.md` | よその国との違いを足すときの決まり |
| `tools/after-death.html` / `tools/after-death.json` | 試作：身近な人が亡くなった後の手続き一覧（画面／手続きのデータと出典） |
| `apps/hikiotoshi/` | 試作：引き落としの見える化（明細から毎月・毎年の引き落としを拾うwebアプリ。`core.js` が読み取りと拾い出し） |
| `docs/free-services.md` | 登録して使う無料サービスの候補と条件 |
| `scripts/check-solutions.mjs` | 解決の実例の形と、論文の実在・撤回の有無を確かめる |
| `data/history/日付.json` | 日ごとの記録（AI が書いた国ごとの要約と、スクリプトが数えた数）。変化や見通しをあとで確かめるために残す |
| `docs/context-guide.md` | 日ごとの記録の手順と、守ること、データの形 |
| `scripts/context.mjs` | 日ごとの記録の材料を並べ、形を確かめて保存する |
| `docs/analysis-guide.md` | 滞りの分析の手順と、守ること、データの形 |
| `scripts/pick-candidates.mjs` | 分析の候補を報道の束から選ぶ |
| `scripts/add-analysis.mjs` | 分析の形を確かめて `data/analysis.json` に足す |
| `scripts/fetch-gdacs.mjs` | 災害警報の収集スクリプト（Node 18以上、追加パッケージ不要。以下同じ） |
| `scripts/fetch-gdelt.mjs` | 報道の収集スクリプト |
| `scripts/outlets.mjs` | 媒体の国を調べ、一覧を育てる（`fetch-gdelt.mjs` から使う） |
| `scripts/outlet-seed.txt` | GDELT が2018年に公開した媒体と国の一覧（国別ドメインでわかるものは除いた） |
| `scripts/outlet-fix.txt` | 媒体の国を手で直す一覧。誤りを見つけたらここに1行足す |
| `scripts/country-codes.json` | 国別ドメインと国コードの対応（Wikidata） |
| `scripts/fetch-reliefweb.mjs` | 人道機関の報告の収集スクリプト |
| `scripts/fetch-local.mjs` | 現地メディアの RSS の収集スクリプト |
| `scripts/fetch-fx.mjs` | 通貨のレートの収集（Frankfurter、6時間ごと） |
| `scripts/fetch-economy.mjs` | 人口・移動・富・産業の収集（世界銀行、国連、UNHCR、OECD、7日ごと） |
| `scripts/fetch-world.mjs` | 富の内訳・賃金・お金の流れの収集（世界銀行、国際労働機関、国際通貨基金、14日ごと） |
| `scripts/make-groups.mjs` | 大陸・文化圏・言語圏の表を作り直す（手で） |
| `scripts/check-world.mjs` | 富・人材・流れのデータの点検（`--net` で出典とも照らす） |
| `scripts/fetch-habits.mjs`、`scripts/fetch-places.mjs` | よその国との違いの数字を集める（手で、年に数回） |
| `scripts/check-gaps.mjs` | よその国との違いの点検 |
| `scripts/check-after-death.mjs` | 亡くなった後の手続き一覧の点検（出典のページと法律の名前も照合） |
| `scripts/check-hikiotoshi.mjs` | 引き落としの見える化の点検（銀行・カードの形と、引っかけの例） |
| `scripts/xlsx.mjs` | 国連の表（.xlsx）を読む道具 |
| `scripts/countries.json` | 国の番号と通貨の対応表（収集用） |
| `scripts/local-feeds.txt` | 直接読む現地メディアの一覧。足すときは確かめることを守って1行足す |
| `scripts/local-feeds.mjs` | 上の一覧を読む部品 |
| `.github/workflows/collect.yml` | 1時間ごとに収集スクリプトを動かす設定（GitHub Actions） |

## 自動収集のしくみ

GitHub Actions が毎時17分ごろ、次の4つのスクリプトを実行します。
変化があれば `data/` を更新してコミットし、GitHub Pages の画面に反映されます。
どれも登録・APIキー・課金は不要です。

- `fetch-gdacs.mjs`：[GDACS](https://www.gdacs.org/)（国連とEUの世界災害警報・調整システム）の公開APIから最新の災害警報を取得します。
- `fetch-gdelt.mjs`：[GDELT](https://www.gdeltproject.org/) が15分ごとに公開している GKG 2.1（英語版と、65言語を機械翻訳して分析した版）の、まだ読んでいないファイルを読みます。翻訳した版は公開が遅れることがあるため、約3時間前までさかのぼって確かめます。GDELT のテーマ分類で主題を決め（記事の中で主題の語が3回以上出てくるもの）、いちばん多く出てくる地域を場所として、同じ主題・同じ地域の記事を一つの束にまとめます。主題は9つで、それぞれ「ヒト・モノ・カネ・情報」の流れ、または流れを止める障害に対応させています。束ごとに記事数・言語ごとの記事数・論調・1時間ごとの記事数を持ち、記事は言語と媒体が重ならないように4件まで残し、現地の媒体の記事があれば1件は必ず含めます。1つの主題で同じ国から載せる束は2つまでです。記事の本文は保存しません。仕分けは機械的なので、見当違いの記事が混じります。
- `outlets.mjs`：媒体の国は、手での修正、国別ドメイン、GDELT の2018年の一覧、Wikidata の順に調べます。2018年の一覧は「よく報じる国」からの推定なので、毎回100媒体ずつ Wikidata で確かめ、違っていれば直します。どれでもわからなければ「不明」のままにします。媒体の信頼性は判定しません。
- `fetch-reliefweb.mjs`：[ReliefWeb](https://reliefweb.int/) の RSS から最新の報告と災害の一覧を読みます（API は事前の申請が要るため RSS を使っています）。
- `fetch-local.mjs`：`local-feeds.txt` の現地メディアの RSS を、1媒体につき1時間に1回だけ読みます。読み取りを断っているサイト（`robots.txt` や接続の拒否）は載せていません。国ごとに24件、1つの媒体から10件まで残します（投稿の少ない媒体も、2件までは先に残します）。主題は、英語・フランス語・スペイン語・ポルトガル語の見出しの語から大まかに付けます。国営の媒体と、国外から発信している可能性のある媒体には印を付け、後者は現地メディアの数に入れません。北朝鮮は読める RSS が見つかっていません。
- `fetch-fx.mjs`：通貨の単位を切り下げた国（シリアなど）は、前の値を新しい単位に直してから比べます。公表されるレートの種類が変わった通貨（イラン）は、その日をまたぐ比較をしません。
- `fetch-economy.mjs`：どれかの統計が読めないときや、件数が少なすぎるときは、前の値を残します。
- `fetch-world.mjs`：国際通貨基金のデータは、出典を示せば使えますが、商用の再利用には同機関の許可が要ります。
- 株価は、取引所の許可なく配れないため保存していません。画面では TradingView の無料の埋め込み部品（33か国）か、同社の順位のページへのリンク（24か国）を使います。部品は、押されたときだけ読み込みます。

GitHub の予約実行は混むと遅れたり飛ばされたりするため、1回の実行の中で「集める→次の毎時17分まで待つ」を約5時間半くり返し、終わる前に次の実行を自分で起動してつなぐ「リレー方式」にしています。3時間ごとの予約実行は、リレーが切れたときに再開するための保険です。止めたいときは、Actions の画面で実行中の回を取り消す（Cancel）と、次は起動されません。

手元で試すとき：

```
node scripts/fetch-gdacs.mjs
node scripts/fetch-gdelt.mjs
node scripts/fetch-reliefweb.mjs
node scripts/fetch-local.mjs
```

## 出典

- 災害警報：GDACS（Global Disaster Alert and Coordination System）
- 報道：The GDELT Project
- 媒体の国：The GDELT Project（2018年の一覧）、Wikidata（CC0）
- 人道機関の報告：ReliefWeb（UN OCHA）。報告の著作権はそれぞれの発行元にあります。
- 現地メディアの記事：`scripts/local-feeds.txt` の各媒体。見出しとリンクだけを載せ、著作権はそれぞれの媒体にあります。
- 国境：Natural Earth
- 日本の産業：内閣府「国民経済計算」、総務省統計局「労働力調査」、総務省「産業連関表」、デジタル庁「e-Gov法令検索」

課題・解決策・阻害要因・重要度などの多くは、試作のための仮の整理です。
