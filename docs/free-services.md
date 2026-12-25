# 登録して使う無料サービスの候補（2026-12-25 調べ）

条件は「無料・期間の定めなし・カード登録なし」です。登録は本人の同意を得てから行い、鍵（APIキー）は公開の場所に置かず GitHub の Secrets に入れます。

## 登録すると役立つ

| サービス | 増えること | 登録に要るもの | 確かめたこと |
|---|---|---|---|
| [OpenAlex](https://developers.openalex.org/guides/authentication) | 論文と引用の調査が1日にできる量が10倍 | メールアドレス | 鍵は無料。使いすぎた分だけ有料の仕組みがあるので、支払い方法は登録しない |
| [NASA FIRMS](https://firms.modaps.eosdis.nasa.gov/api/map_key/) | 世界の火災を衛星で | メールアドレス | 鍵は無料。10分に5,000件まで |
| [e-Stat](https://www.e-stat.go.jp/api/api-info/api-guide) | 日本の公的な統計（家計の支出、産業、地域） | 利用者登録 | だれでも使える。出典の表示が要る。商用利用も可 |
| [gBizINFO](https://content.info.gbiz.go.jp/api/index.html) | 日本の会社の情報（補助金・特許・調達）。種の競合調べに使える | 個人はメールアドレスと利用目的 | 利用申請が要る |
| [WTO](https://apiportal.wto.org/) | 国ごとの関税と貿易。商品の違いの要因調べに使える | 利用者登録 | 公式に「無料」とある |

## 条件つき

| サービス | 理由 |
|---|---|
| [国連の貿易統計 Comtrade](https://uncomtrade.org/docs/subscriptions/) | 登録は無料（1日500回）。ただし [決まり](https://uncomtrade.org/docs/policy-on-use-and-re-dissemination/) で内部利用に限られ、このサイトに載せるには許可が要る |
| [EDINET](https://disclosure2dl.edinet-fsa.go.jp/guide/static/disclosure/WZEK0090_001.html) | 上場企業の書類。登録に電話番号が要る |
| [法人番号 Web-API](https://www.houjin-bangou.nta.go.jp/webapi/) | 発行に2週間から1か月。gBizINFO と重なる |

## 見送り

| サービス | 理由 |
|---|---|
| [ACLED](https://acleddata.com/myacled-faqs) | 紛争のデータ。個人のメールアドレスでは API を使えない |
| J-Quants | 日本の株価。無料版は12週間遅れ。規約のページを読めず、公開してよいか確かめられていない |
| FRED | 公式のページにつながらず、条件を確かめられていない |
