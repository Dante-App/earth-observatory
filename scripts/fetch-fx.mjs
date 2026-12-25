// 各国の通貨のレートを Frankfurter（各国の中央銀行などの公表値をまとめた無料のAPI。登録・キー不要）から集め、data/fx.json に書く。
// いまと、1か月・6か月・1年・3年・5年・10年前の値を持つ。どの通貨を基準にした比較も、画面の側で割り算して作る。
// 使い方: node scripts/fetch-fx.mjs [--force]   （前回から6時間たっていなければ何もしない）
import { readFile, writeFile } from 'node:fs/promises';
const OUT = new URL('../data/fx.json', import.meta.url);
const old = await readFile(OUT, 'utf8').then(JSON.parse).catch(() => null);
if (old && !process.argv.includes('--force') && Date.now() - Date.parse(old.fetchedAt) < 6 * 36e5) { console.log('通貨：まだ新しいので読み直しません'); process.exit(0); }
// 使わないもの：暗号資産・貴金属、計算用の単位、中国の外の人民元、ポンドやドルの写し
const SKIP = new Set(['XDR', 'CNH', 'GGP', 'IMP', 'JEP', 'CMD']);
// 通貨の単位を切り下げた国。前の値を新しい単位に直してから比べる（直さないと、何十倍にも増えたように見える）
const REDENOM = [['SYP', 'SYP', '2026-01-01', 100], ['SLE', 'SLL', '2022-07-01', 1000], ['MRU', 'MRO', '2018-01-01', 10], ['STN', 'STD', '2018-01-01', 1000]];   // [いまの名前, 前の名前, 切り替えた日, 割る数]
// 公表されるレートの種類が変わり、持っている人の損得とは別の理由で値が跳んだもの
const JUMP = [['IRR', '2026-01-08', '公表されるレートが、低く決められた公式の値から、市場に近い値に変わった']];
const names = Object.fromEntries((await get('https://api.frankfurter.dev/v2/currencies')).map(c => [c.iso_code, c]));
async function get(u) { for (let i = 0; ; i++) try { const r = await fetch(u, { signal: AbortSignal.timeout(25000) }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } catch (e) { if (i >= 2) throw e; await new Promise(r => setTimeout(r, 2000 * (i + 1))); } }
const back = m => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - m); d.setUTCDate(Math.min(new Date().getUTCDate(), new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate())); return d.toISOString().slice(0, 10); };
const at = async d => { const o = {}; for (const x of await get(`https://api.frankfurter.dev/v2/rates?base=USD&date=${d}`)) if ((names[x.quote]?.type === 'currency' || REDENOM.some(r => r[1] === x.quote)) && !SKIP.has(x.quote) && x.rate > 0) o[x.quote] = [x.rate, x.date];
  for (const [n, p, day, k] of REDENOM) if (d < day && o[p]) o[n] = [o[p][0] / k, o[p][1]];
  o.USD = [1, d]; return o; };
const MS = { m1: 1, m6: 6, y1: 12, y3: 36, y5: 60, y10: 120 }, today = new Date().toISOString().slice(0, 10);
const now = await at(today), past = Object.fromEntries(await Promise.all(Object.entries(MS).map(async ([k, m]) => [k, await at(back(m))])));
if (Object.keys(now).length < 100) throw new Error('通貨が少なすぎるので書き換えません: ' + Object.keys(now).length);
const rates = {}; let stale = 0;
const days = (a, b) => (Date.parse(a) - Date.parse(b)) / 864e5;
for (const [c, [r, d]] of Object.entries(now)) { if (days(today, d) > 45) { stale++; continue; } rates[c] = { now: r, date: d, en: names[c]?.name || c }; const j = JUMP.find(x => x[0] === c); if (j) { rates[c].note = j[2]; rates[c].noteFrom = j[1]; }
  for (const k in MS) { const p = past[k][c]; if (p && days(back(MS[k]), p[1]) <= 45) rates[c][k] = p[0]; } }
await writeFile(OUT, JSON.stringify({ source: 'Frankfurter', fetchedAt: new Date().toISOString(), base: 'USD', dates: Object.fromEntries(Object.entries(MS).map(([k, m]) => [k, back(m)])), rates }) + '\n');
console.log(`通貨 ${Object.keys(rates).length} 種（古い値のため外したもの ${stale}）`);
