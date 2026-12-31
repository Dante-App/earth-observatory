// 世界の富・人材・人の流れのデータを点検する。使い方: node scripts/check-world.mjs [--net]（--net は出典の値とも照らす）
import { readFile } from 'node:fs/promises';
const J = async f => JSON.parse(await readFile(new URL('../data/' + f + '.json', import.meta.url), 'utf8'));
const [W, F, G, P, M, I] = await Promise.all(['world', 'flows', 'groups', 'people', 'migration', 'industry'].map(J));
let ok = 0, ng = 0; const t = (n, c, d = '') => { c ? ok++ : ng++; if (!c) console.log('不合格：' + n, d); }, sum = a => a.reduce((x, y) => x + y, 0), near = (a, b, e) => Math.abs(a / b - 1) < e;
const c = W.c, w = Object.entries(c).filter(([, v]) => v.w), p = Object.entries(c).filter(([, v]) => v.p);
t('富の国の数', w.length >= 120, w.length); t('富の総量が200兆〜2000兆ドル', (x => x > 2e5 && x < 2e6)(sum(w.map(([, v]) => sum(v.w)))));
t('富の内訳が負にならない（借りは負）', w.every(([, v]) => v.w.slice(0, 7).every(x => x >= -1e-6) && v.w[7] <= 0), w.filter(([, v]) => v.w.slice(0, 7).some(x => x < 0) || v.w[7] > 0).map(x => x[0]).join());
t('賃金の国の数', p.length >= 120, p.length); t('中央値は平均より小さい', p.every(([, v]) => !v.p[2] || v.p[2] < v.p[1]));
t('賃金が月10〜20000ドル', p.every(([, v]) => v.p[1] > 10 && v.p[1] < 2e4), p.filter(([, v]) => v.p[1] <= 10 || v.p[1] >= 2e4).map(x => x[0]).join());
t('雇われて働く人は、働く人より少ない', Object.values(c).every(v => !v.ees || v.ees <= v.emp * 1.001));
// 国際機関などで働く人（産業のU）は載せていないので、その分だけ少なくなる
t('産業別の人数を足しても、働く人の数を超えない', Object.values(c).every(v => !v.ee || (x => x <= v.emp * 1.01 + 1 && x > v.emp * .6)(sum(v.ee))));
t('産業別の人数の合計が、世界の働く人の数に合う', (L => near(sum(L.map(v => sum(v.ee))), sum(L.map(v => v.emp)), .01))(Object.values(c).filter(v => v.ee)));
t('職業別の人数を足すと、働く人の数に合う', Object.values(c).every(v => !v.eo || near(sum(v.eo), v.emp, .03)), Object.entries(c).filter(([, v]) => v.eo && !near(sum(v.eo), v.emp, .03)).map(x => x[0]).join());
t('中央値の推計のずれが小さい', Math.abs(W.medianCheck.mid) <= 5 && W.medianCheck.lo >= -20 && W.medianCheck.hi <= 20, JSON.stringify(W.medianCheck));
const used = new Set([...Object.keys(c), ...Object.keys(P.c), ...Object.keys(I.c), ...M.pairs.flatMap(x => x.slice(0, 2)), ...['trade', 'direct', 'stock'].flatMap(k => F[k].x.flatMap(x => x.slice(0, 2)))]);
const miss = [...used].filter(i => !G.c[i]); t('分け方の表に、すべての国がある', !miss.length, miss.join());
t('分け方が3つともある', Object.values(G.c).every(v => v.length === 3 && v.every(Boolean)));
for (const k of ['trade', 'direct', 'stock']) { const x = F[k].x; t(k + ' 同じ組が重ならない', new Set(x.map(r => r[0] + r[1])).size === x.length); t(k + ' 自分の国への流れがない', x.every(r => r[0] !== r[1] && r[2] > 0)); t(k + ' 載せた割合', F[k].kept > .95, F[k].kept); }
t('世界の貿易が15兆〜40兆ドル', F.trade.all > 15e6 && F.trade.all < 40e6, F.trade.all);
if (process.argv.includes('--net')) {
  const B = 'https://api.imf.org/external/sdmx/2.1/data/IMF.STA,', H = { headers: { accept: 'application/vnd.sdmx.data+csv;version=1.0.0' }, signal: AbortSignal.timeout(50000) };
  const one = async k => { const L = (await (await fetch(B + k + '?startPeriod=' + (new Date().getUTCFullYear() - 2) + '&detail=dataonly', H)).text()).trim().split('\n').slice(1).map(l => l.split(',')); return L.map(l => +l.find((v, i) => i > 0 && /^20\d\d$/.test(l[i - 1]))); };
  await Promise.all([['trade', 'JPN', 'USA', 'IMTS/JPN.MG_CIF_USD.USA.A'], ['trade', 'DEU', 'CHN', 'IMTS/DEU.MG_CIF_USD.CHN.A'], ['direct', 'JPN', 'USA', 'DIP/JPN.O.OTWD_D_NETAL_FALL_ALL.USA.A'], ['stock', 'JPN', 'USA', 'PIP/JPN.A.P_TOTINV_P_USD.S1.S1.USA.A']].map(async ([k, a, b, q]) => { const v = await one(q), m = F[k].x.find(r => r[0] === a && r[1] === b)?.[2]; t(`${k} ${a}→${b} が出典と同じ`, v.some(x => Math.abs(x / 1e6 - m) < 1), m + ' / ' + v); }));
  await Promise.all(['JPN', 'USA', 'IND', 'SAU', 'BRA'].map(async i => { const r = await (await fetch(`https://api.worldbank.org/v2/country/${i}/indicator/NW.TOW.TO.CD?format=json&source=59&date=${W.wealthYear}`)).json(); t(i + ' の富の総量が出典と同じ', near(sum(c[i].w) * 1e9, r[1][0].value, .001)); }));
}
console.log(`合格 ${ok} 件、不合格 ${ng} 件`); process.exit(ng ? 1 : 0);
