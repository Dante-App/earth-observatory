# 地球観測室

宇宙から3Dの地球を見下ろし、世界の課題と解決の糸口を俯瞰するための画面です。

- 国にカーソルを合わせると光り、クリックするとその国の課題・解決策・歴史が出ます。
- 分析室：重要度・緊急度・影響力で課題を見渡します。
- 流れと障害：ヒト・モノ・カネ・情報の流れを止めている要因を相関図で示します。
- 日本の産業：公式統計による産業別の経済規模・働く人・取引のつながりと、関係する法律の条文・判例を見られます。
- 災害警報：GDACS の災害警報を1時間ごとに自動で集め、地球の上に表示します。

## ファイル

| パス | 中身 |
| --- | --- |
| `index.html` | 画面本体 |
| `countries.json` | 国境データ（Natural Earth 1:110m、パブリックドメイン） |
| `jp.json` | 日本の産業データ（内閣府 国民経済計算、総務省 労働力調査・産業連関表、e-Gov法令API） |
| `data/gdacs.json` | 自動収集した災害警報 |
| `data/status.json` | 最後に収集を確かめた時刻と結果 |
| `scripts/fetch-gdacs.mjs` | 収集スクリプト（Node 18以上、追加パッケージ不要） |
| `.github/workflows/collect.yml` | 1時間ごとに収集スクリプトを動かす設定（GitHub Actions） |

## 自動収集のしくみ

GitHub Actions が毎時17分ごろ `scripts/fetch-gdacs.mjs` を実行し、
[GDACS](https://www.gdacs.org/)（国連とEUの世界災害警報・調整システム）の公開APIから最新の災害警報を取得します。
変化があれば `data/` を更新してコミットし、GitHub Pages の画面に反映されます。
登録・APIキー・課金は不要です。

手元で試すとき：

```
node scripts/fetch-gdacs.mjs
```

## 出典

- 災害警報：GDACS（Global Disaster Alert and Coordination System）
- 国境：Natural Earth
- 日本の産業：内閣府「国民経済計算」、総務省統計局「労働力調査」、総務省「産業連関表」、デジタル庁「e-Gov法令検索」

課題・解決策・阻害要因・重要度などの多くは、試作のための仮の整理です。
