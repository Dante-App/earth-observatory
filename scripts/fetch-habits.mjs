// お金とネットの使い方の国ごとの違いを、世界銀行の Global Findex（無料・登録不要、約3年ごとの調査）から集め、data/habits.json に書く。
// 使い方: node scripts/fetch-habits.mjs   （新しい調査が出たときだけ動かせば足りる）
// 高所得国は一部の問いしか聞かれていない。聞いていない国が 0 と記録される項目があるので、0 は「値なし」として扱う。
import { writeFile, readFile } from 'node:fs/promises';
const Q = { 'account.t.d': '銀行などの口座を持つ', fin10: 'クレジットカードを持つ', 'fin2.t.d': 'デビットカードを持つ', 'mobileaccount.t.d': '電話のお金（モバイルマネー）の口座を持つ', 'g20.any': '電子的な支払いや受け取りをした', 'merchant.pay': '店で電子的に払った', fin26b: 'ネットで買い物をした', fin27b: 'ネットの買い物で、届いたときに現金で払った', fin26a: 'ネットや電話で料金を払った', fin31d: '公共料金を現金だけで払った', fin19: '保険料を定期的に払った', 'fin17a.17a1.d': '金融機関や電話の口座で貯金した', 'fin22a.22a1.22g.d': '金融機関やカードでお金を借りた', fin22b: '家族や友人からお金を借りた', con1: '自分の携帯電話を持つ', con9a: 'おもな電話がスマートフォン', con30c: 'SNSを使った', con30e: 'ネットで学んだ', con30g: '役所のサービスや情報をネットで使った', con30h: '仕事をネットで探した' };
const N = JSON.parse(await readFile(new URL('../data/nations.json', import.meta.url), 'utf8')), YS = ['2024', '2021', '2017'], c = {}, k = Object.keys(Q);
await Promise.all(k.map(async (id, n) => { for (let t = 0; ; t++) try {
  const r = await fetch(`https://api.worldbank.org/v2/sources/28/country/all/series/${id}/time/${YS.map(y => 'YR' + y).join(';')}/data?format=json&per_page=2000`, { signal: AbortSignal.timeout(60000) }), d = JSON.parse(await r.text()).source.data;
  for (const y of YS) for (const x of d) { const g = t => x.variable.find(v => v.concept === t).id, i = g('Country'); if (g('Time') !== 'YR' + y || !N[i] || !x.value) continue; ((c[i] ||= Array(k.length).fill(null))[n]) ||= [+x.value.toFixed(1), +y]; }
  return; } catch (e) { if (t >= 3) throw new Error(id + ': ' + e.message); await new Promise(r => setTimeout(r, 2000 * (t + 1))); } }));
if (Object.keys(c).length < 120) throw new Error('国が少なすぎるので書き換えません');
await writeFile(new URL('../data/habits.json', import.meta.url), JSON.stringify({ source: '世界銀行 Global Findex', fetchedAt: new Date().toISOString(), q: k.map(i => [i, Q[i]]), c }) + '\n');
console.log(`お金とネットの使い方：${Object.keys(c).length} の国と地域、問い ${k.length}`);
for (const [n, i] of k.entries()) console.log(i, Object.values(c).filter(x => x[n]).length, 'JPN', c.JPN[n]);
