// 「引き落としの見える化」の点検。作り物の明細で、読み取りと拾い出しを試す。使い方: node scripts/check-hikiotoshi.mjs
import { read, detect, decode, parseDate, parseYen, iso } from '../apps/hikiotoshi/core.js';
let ng = 0, ok = 0; const eq = (n, a, b) => { const x = JSON.stringify(a), y = JSON.stringify(b); x === y ? ok++ : (ng++, console.log(`NG ${n}\n   出た: ${x}\n   正解: ${y}`)); };
const NOW = Date.UTC(2026, 11, 25), D = (y, m, d) => Date.UTC(y, m - 1, d), sl = t => iso(t).replace(/-/g, '/'), c = n => n.toLocaleString('en-US');
for (const [v, e] of [['2026/1/5', '2026-01-05'], ['20260105', '2026-01-05'], ['2026年1月5日', '2026-01-05'], ['2026/01/05(月)', '2026-01-05'], ['R8.1.5', '2026-01-05'], ['令和8年1月5日', '2026-01-05'], ['260105', '2026-01-05'], ['26/01/05', '2026-01-05'], ['12/31', '2025-12-31'], ['12/24', '2026-12-24'], ['２０２６／０１／０５', '2026-01-05'], ['2026/2/30', null], ['1234567', null], ['合計', null]]) { const t = parseDate(v, NOW); eq('日付 ' + v, t === null ? null : iso(t), e); }
for (const [v, e] of [['1,234', 1234], ['¥1,234', 1234], ['-990', -990], ['▲990', -990], ['１，２３４円', 1234], ['', null], ['abc', null], ['0', 0], ['1234.00', 1234]]) eq('金額 ' + v, parseYen(v), e);

// 同じ中身を、銀行やカードごとの形で書き出す（形は、公開情報と一般に知られた列名をもとにした作り物）
const base = []; for (let m = 0; m < 12; m++) { base.push([D(2026, m + 1, 27), 'トウキヨウガス', 4000 + m * 137, 0], [D(2026, m + 1, 5), 'NETFLIX.COM', 1590, 0], [D(2026, m + 1, 25), 'キユウヨ', 0, 250000], [D(2026, m + 1, (m * 7) % 27 + 1), 'スーパーＡ', 1200 + m * 311, 0]); } base.sort((a, b) => a[0] - b[0]); base.pop();
let bal = 1e6; const B = base.map(([t, d, o, i]) => [t, d, o, i, bal += i - o]), q = r => r.map(x => `"${x}"`).join(','), blank = n => n ? c(n) : '';
const F = {
  三菱UFJ型: [q(['日付', '摘要', '摘要内容', '支払い金額', '預かり金額', '差引残高', 'メモ', '未資金化区分', '入払区分']), ...B.map(r => q([sl(r[0]), '口座振替', r[1], blank(r[2]), blank(r[3]), c(r[4]), '', '', r[2] ? '支払い' : '入金']))],
  三井住友型: ['年月日,お引出し,お預入れ,お取り扱い内容,残高,メモ,ラベル', ...B.map(r => [sl(r[0]), r[2] || '', r[3] || '', r[1], r[4], '', ''].join())],
  楽天銀行型: ['取引日,入出金(円),取引後残高(円),入出金内容', ...B.map(r => [iso(r[0]).replace(/-/g, ''), r[3] - r[2], r[4], r[1]].join())],
  住信SBI型: [q(['日付', '内容', '出金金額(円)', '入金金額(円)', '残高(円)', 'メモ']), ...B.map(r => q([sl(r[0]), r[1], blank(r[2]), blank(r[3]), c(r[4]), '-']))],
  ゆうちょ型: ['お客さま口座情報', '記号番号,00000-0000000', '現在高,"1,000,000円"', '', '取引日,入出金明細ＩＤ,受入金額（円）,払出金額（円）,詳細１,詳細２,現在（貸付）高', ...B.map((r, i) => [iso(r[0]).replace(/-/g, ''), '2026' + i, r[3] || '', r[2] || '', r[3] ? '給与' : '自払', r[1], r[4]].join())],
  PayPay銀行型: [q(['操作日(年)', '操作日(月)', '操作日(日)', '操作時刻(時)', '操作時刻(分)', '操作時刻(秒)', '取引順番号', '摘要', 'お支払金額', 'お預り金額', '残高', 'メモ']), ...B.map((r, i) => q([...iso(r[0]).split('-'), '10', '20', '30', i, r[1], r[2] || '', r[3] || '', r[4], '']))],
  みずほ風TSV: ['日付\tお引出金額\tお預入金額\tお取引内容', ...B.map(r => [sl(r[0]).replace(/\//g, '.'), r[2] ? c(r[2]) + ' 円' : '', r[3] ? c(r[3]) + ' 円' : '', r[1]].join('\t'))],
};
for (const [n, L] of Object.entries(F)) { const r = read(L.join('\r\n'), NOW), out = r.tx.filter(x => x.amt > 0); eq(n + ' 件数', [r.tx.length, out.length, out.reduce((a, x) => a + x.amt, 0)], [B.length, B.filter(x => x[2]).length, B.reduce((a, x) => a + x[2], 0)]);
  const g = detect([{ id: 'a', tx: r.tx }]); eq(n + ' 拾い', g.filter(x => x.sure).map(x => [x.kind, x.p]).sort(), [['sub', 1], ['util', 1]]); }
const card = B.filter(r => r[2]), CF = {
  楽天カード型: ['"利用日","利用店名・商品名","利用者","支払方法","利用金額","支払手数料","支払総額","支払月","1月支払金額","1月繰越残高","新規サイン"', ...card.map(r => q([sl(r[0]), r[1], '本人', '1回払い', r[2], 0, r[2], '1月', r[2], 0, '*']))],
  見出しなしのカード型: ['見本　様,1234-****-****-****,見本カード', ...card.map(r => [sl(r[0]), r[1], r[2], '１', '１', r[2], ''].join()), ',,,,,99999,'],
  返金ありのカード: ['ご利用日,ご利用先,ご利用金額(円)', ...card.map(r => [sl(r[0]), r[1], r[2]].join()), '2026/12/01,返金の店,-3000'],
  イオン風: ['ご利用日,利用者区分,ご利用先,支払方法,,,ご利用金額,備考', ...card.map(r => [iso(r[0]).slice(2).replace(/-/g, ''), '本人', r[1], '1回', '', '', r[2], ''].join())] };
for (const [n, L] of Object.entries(CF)) { const r = read(L.join('\n'), NOW), o = r.tx.filter(x => x.amt > 0); eq(n, [o.length, o.reduce((a, x) => a + x.amt, 0)], [card.length, card.reduce((a, x) => a + x[2], 0)]); }
eq('文字の貼り付け（1行）', read('2026/10/05 NETFLIX.COM 1,590円\n2026/11/05 NETFLIX.COM 1,590円\n2026/12/05 NETFLIX.COM 1,590円 残高 52,000円', NOW).tx.map(x => [iso(x.t), x.desc, x.amt]), [['2026-10-05', 'NETFLIX.COM', 1590], ['2026-11-05', 'NETFLIX.COM', 1590], ['2026-12-05', 'NETFLIX.COM', 1590]]);
eq('文字の貼り付け（改行）', read('12月5日(土)\nトウキヨウガス\n4,321円\n残高 100,000円\n11月5日\nキユウヨ 入金\n250,000円\n残高 104,321円', NOW).tx.map(x => [iso(x.t), x.desc.split(' ')[0], x.amt]), [['2026-12-05', 'トウキヨウガス', 4321], ['2026-11-05', 'キユウヨ', -250000]]);
eq('Shift_JIS', decode(new Uint8Array([0x93, 0xfa, 0x95, 0x74]).buffer), '日付');
for (const [n, b] of [['Excel', [0x50, 0x4b, 3, 4]], ['PDF', [0x25, 0x50, 0x44, 0x46]]]) { let e = ''; try { decode(new Uint8Array(b).buffer); } catch (x) { e = x.message; } eq(n + 'を断る', e.startsWith(n), true); }
eq('空・無関係な文字', [read('', NOW).tx.length, read('こんにちは\n今日はよい天気', NOW).tx.length], [0, 0]);

// 拾い出しの引っかけ
const M = (d, a, n, f = 1, from = 1, y = 2026) => Array.from({ length: n }, (_, i) => ({ t: D(y, from + i * f, d), desc: '', amt: typeof a === 'function' ? a(i) : a })), T = (desc, xs) => xs.map(x => ({ ...x, desc })), fill = T('ザツヒ', [{ t: D(2026, 12, 24), amt: 5 }]), run = (...g) => detect([{ id: 'a', tx: [...g.flat(), ...fill] }]), v = r => r.map(x => [x.p, x.amt, x.sure, x.stopped]);
eq('値上げは1件にまとめ、いまの額で出す', run(T('NETFLIX.COM', [...M(5, 1490, 6), ...M(5, 1590, 6, 1, 7)])).map(x => [x.p, x.amt, x.change?.slice(0, 2)]), [[1, 1590, [1490, 1590]]]);
eq('同じ相手から3種類', v(run(T('APPLE COM BILL', [...M(3, 130, 12), ...M(12, 980, 12), ...M(20, 1200, 12)]))).sort((a, b) => a[1] - b[1]), [[1, 130, true, false], [1, 980, true, false], [1, 1200, true, false]]);
eq('同じ日に2種類', v(run(T('GOOGLE', [...M(3, 250, 12), ...M(3, 1280, 12)]))).sort((a, b) => a[1] - b[1]), [[1, 250, true, false], [1, 1280, true, false]]);
eq('2か月ごとの水道', v(run(T('スイドウリヨウ', M(28, i => 6000 + i * 210, 6, 2, 2)))).map(x => [x[0], x[2]]), [[2, true]]);
eq('年1回（2年分）', v(run(T('ソフトウエア1年', [{ t: D(2025, 3, 10), amt: 6900 }, { t: D(2026, 3, 10), amt: 6900 }]))), [[12, 6900, true, false]]);
eq('やめたもの', v(run(T('HULU', M(8, 1026, 5)))), [[1, 1026, true, true]]);
eq('休日で日がずれる・月末', v(run(T('ヤチン', [31, 28, 31, 30, 1, 30, 31, 31, 30, 2, 30].map((d, i) => ({ t: D(2026, i + 1 + (d < 5 ? 1 : 0), d), amt: 70000 }))))), [[1, 70000, true, false]]);
eq('1回抜けても拾う', v(run(T('ジムカイヒ', M(10, 7700, 12).filter((_, i) => i !== 5)))), [[1, 7700, true, false]]);
eq('摘要の月の数字が変わる', v(run(M(26, 3000, 12).map((x, i) => ({ ...x, desc: `ドコモ ${i + 1}ガツブン` })))), [[1, 3000, true, false]]);
eq('毎日の同じ買い物', run(T('コンビニB', Array.from({ length: 200 }, (_, i) => ({ t: D(2026, 1, 1) + i * 864e5, amt: 150 })))).length, 0);
eq('毎週の買い物', run(T('スーパーC', Array.from({ length: 50 }, (_, i) => ({ t: D(2026, 1, 3) + i * 7 * 864e5, amt: 2000 + (i * 773) % 4000 })))).length, 0);
eq('ATM', run(T('ATM', M(25, 30000, 12)), T('カード', M(25, 30000, 12))).length, 0);
eq('年会費は合計に入れる', run(T('見本カード 年会費', [{ t: D(2026, 5, 10), amt: 5500 }])).map(x => [x.kind, x.p, x.sure]), [['fee', 12, false]]);
eq('名前から口座振替を外す', run(T('口座振替 トウキヨウガス', M(5, 4000, 6))).map(x => x.name), ['トウキヨウガス']);
eq('入金は拾わない', run(T('キユウヨ', M(25, -250000, 12))).length, 0);
eq('カードの支払い', run(T('ラクテンカードサービス', M(27, i => 50000 + i * 999, 12))).map(x => x.kind), ['card']);
{ const a = T('NETFLIX.COM', M(5, 1590, 8)), b = T('NETFLIX.COM', M(5, 1590, 8, 1, 5)); eq('期間が重なる明細2つ', detect([{ id: 'a', tx: a }, { id: 'b', tx: b }]).map(x => x.hist.length), [12]); }

// でたらめな買い物だけの明細で、間違って「確か」と言わないか（乱数の種は固定）
let sd = 7; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647; let sure = 0, may = 0; const N = 300;
for (let k = 0; k < N; k++) { const tx = []; for (let s = 0; s < 25; s++) { const n = 1 + Math.floor(rnd() * 14), p = 300 + rnd() * 6000; for (let i = 0; i < n; i++) tx.push({ t: D(2026, 1, 1) + Math.floor(rnd() * 358) * 864e5, desc: '店' + String.fromCharCode(0x3042 + s * 2), amt: rnd() < .3 ? Math.round(p) : Math.round(p * (.4 + rnd() * 1.4)) }); } const g = detect([{ id: 'a', tx }]); sure += g.filter(x => x.sure).length; may += g.filter(x => !x.sure).length; }
console.log(`買い物だけの明細${N}人分（各25店）で、間違って「確か」：${sure}件、「かもしれない」：${may}件`); eq('誤って確かと言う数が、100人に3件以下', sure <= N * .03, true);
console.log(`合格 ${ok} 件、不合格 ${ng} 件`); process.exit(ng ? 1 : 0);
