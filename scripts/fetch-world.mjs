// 世界の富の内訳・人材の値段・お金の流れを、登録もキーもいらない公的な統計から集める。
//   世界銀行 Wealth Accounts（富の内訳）、国際労働機関 ILOSTAT（賃金の平均値と中央値、働く人の数）、
//   国際通貨基金（貿易・直接投資・証券投資の、国から国への額）、国連統計部（data/industry.json の付加価値を使う）
// 使い方: node scripts/fetch-world.mjs [--force]   （前回から14日たっていなければ何もしない）
// 書き出すもの: data/world.json（富・賃金・働く人）、data/flows.json（お金の流れ）
import { readFile, writeFile } from 'node:fs/promises';
const DATA = new URL('../data/', import.meta.url), force = process.argv.includes('--force');
const C = JSON.parse(await readFile(new URL('countries.json', import.meta.url), 'utf8')); delete C.UNK;
const ALIAS = { KOS: 'XKX', UNK: 'XKX' }, iso = i => { i = ALIAS[i] || i; return C[i] ? i : null; };
const fresh = async f => { const j = await readFile(new URL(f, DATA), 'utf8').then(JSON.parse).catch(() => null); return !force && j && Date.now() - Date.parse(j.fetchedAt) < 14 * 864e5; };
const save = (f, o) => writeFile(new URL(f, DATA), JSON.stringify({ fetchedAt: new Date().toISOString(), ...o }) + '\n');
const get = async (u, h = {}) => { for (let i = 0; ; i++) try { const r = await fetch(u, { headers: { 'user-agent': 'earth-observatory', ...h }, signal: AbortSignal.timeout(90000) }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.text(); } catch (e) { if (i >= 2) throw new Error(u.slice(0, 110) + ' ' + e.message); await new Promise(r => setTimeout(r, 4000 * (i + 1))); } };
const need = (n, min, w) => { if (n < min) throw new Error(`${w} が少なすぎるので書き換えません（${n}）`); };
const sig = (v, n = 4) => +(+v).toPrecision(n), Y = new Date().getUTCFullYear();
const csv = t => { const L = t.trim().split(/\r?\n/).map(l => l.split(',')), h = L[0]; return L.slice(1).map(r => Object.fromEntries(h.map((k, i) => [k, r[i]]))); };

// ---- 富の内訳（その年のドル。足すと総額に合う。最新は2020年） ----
// 順番：人の力、建物・設備・都市の土地、農地、森や水などの自然、石油・ガス・石炭、金属・鉱物、国外の資産、国外からの借り
const WK = ['NW.HCA.TO.CD', 'NW.PCA.TO.IN.CD', 'NW.NCA.AGRI.TO.CD', 'NW.NCA.TOTL.TO.CD', 'NW.NCA.SSOI.TO.CD', 'NW.NCA.MINR.TO.CD', 'NW.NFA.TO.CD', 'NW.NFL.TO.CD', 'NW.TOW.TO.CD'];
async function wealth(c) {
  const raw = {}; let y = 0;
  await Promise.all(WK.map(async (id, k) => { for (let p = 1, pages = 1; p <= pages; p++) { const [m, rows] = JSON.parse(await get(`https://api.worldbank.org/v2/country/all/indicator/${id}?format=json&source=59&per_page=5000&page=${p}&date=2018:${Y}`)); pages = m.pages || 1;
    for (const r of rows || []) if (r.value != null && iso(r.countryiso3code)) { ((raw[r.date] ||= {})[iso(r.countryiso3code)] ||= [])[k] = r.value; } } }));
  y = Math.max(...Object.keys(raw).filter(k => Object.keys(raw[k]).length > 100)); let n = 0, off = 0;
  for (const [i, v] of Object.entries(raw[y])) { const [hc, pc, ag, re, no, mi, fa, fl, t] = Array.from({ length: 9 }, (_, k) => v[k] || 0); if (!t || !v[0] || !v[1]) continue;
    const w = [hc, pc, ag, re - ag, no - mi, mi, fa, -fl]; if (Math.abs(w.reduce((a, b) => a + b, 0) / t - 1) > .01) { off++; continue; }
    (c[i] ||= {}).w = w.map(x => sig(x / 1e9, 5)); n++; }
  need(n, 120, '富の内訳'); if (off) console.log(`富：内訳の合計が総額と合わない ${off} か国は載せません`); console.log(`富の内訳：${n} か国（${y}年）`); return y;
}

// ---- 人材：賃金（月・ドル）と働く人 ----
const ILO = (id, q = '&latestyear=TRUE') => get(`https://rplumber.ilo.org/data/indicator/?format=.csv&id=${id}${q}`).then(csv);
const SEC = 'ABCDEFGHIJKLMNOPQRST'.split(''), OCC = '1234567890'.split('');
async function pay(c) {
  const T = '&sex=SEX_T', EY = Y - 2, at = `${T}&timefrom=${EY}&timeto=${EY}`;
  const [mA, mM, oA, oM, eA, eM, lid, ste, emE, emO, share] = await Promise.all([...['EAR_EMTA_SEX_CUR_NB_A', 'EAR_EMTM_SEX_CUR_NB_A', 'EAR_EMTA_SEX_OCU_CUR_NB_A', 'EAR_EMTM_SEX_OCU_CUR_NB_A', 'EAR_EMTA_SEX_ECO_CUR_NB_A', 'EAR_EMTM_SEX_ECO_CUR_NB_A'].map(i => ILO(i, T + '&latestyear=TRUE')),
    ILO('LAP_2LID_QTL_RT_A'), ILO('EMP_2EMP_SEX_STE_NB_A', at), ILO('EMP_2EMP_SEX_ECO_NB_A', at), ILO('EMP_2EMP_SEX_OCU_NB_A', at), ILO('LAP_2GDP_NOC_RT_A')]);
  const OLD = Y - 11, ok = r => iso(r.ref_area) && +r.time >= OLD && +r.obs_value > 0, tot = (R, k) => { const o = {}; for (const r of R) if (ok(r) && r.classif1 === 'CUR_TYPE_' + k) o[iso(r.ref_area)] = [+r.time, +r.obs_value]; return o; };
  const A = tot(mA, 'USD'), M = tot(mM, 'USD'), AP = tot(mA, 'PPP'), D = {};
  for (const r of lid) { const i = iso(r.ref_area), d = /DECILE_(\d+)/.exec(r.classif1 || ''); if (i && d) (D[i] ||= [])[+d[1] - 1] = +r.obs_value; }
  // 中央値がない国は、働いて得た収入の10等分の分け前から推し量る（平均 × 5番目と6番目の分け前の平均 ÷ 10%）
  // この分け前には自営の人も入るので、雇われて働く人が6割に満たない国では使わない（ずれが大きくなる）
  const hire = {}; for (const r of ste) { const i = iso(r.ref_area), k = { STE_AGGREGATE_EES: 0, STE_AGGREGATE_TOTAL: 1 }[r.classif1]; if (i && k != null) (hire[i] ||= [])[k] = +r.obs_value; }
  const est = (i, a) => D[i]?.[4] && D[i]?.[5] && hire[i]?.[0] / hire[i]?.[1] >= .6 ? a * (D[i][4] + D[i][5]) / 20 : null, err = [];
  for (const i in A) { if (A[i][1] < 10 || A[i][1] > 2e4) { console.log(`賃金：${i} は値がおかしいので載せません（月${sig(A[i][1])}ドル、${A[i][0]}年）`); delete A[i]; continue; } const [y, a] = A[i], m = M[i] && M[i][0] === y && M[i][1] < a ? M[i][1] : null, e = est(i, a), o = (c[i] ||= {}); if (m && e) err.push(e / m - 1);
    o.p = [y, sig(a), m ? sig(m) : e ? sig(e) : null, m ? 0 : 1, AP[i]?.[0] === y ? sig(AP[i][1] / a) : null]; }
  need(Object.keys(A).length, 120, '賃金'); err.sort((a, b) => a - b); const q = p => Math.round(err[Math.floor(p * (err.length - 1))] * 100);
  const chk = { n: err.length, mid: q(.5), lo: q(.1), hi: q(.9) };
  const part = (Ra, Rm, pre, keys, key) => { const o = {}; for (const [R, s] of [[Ra, 0], [Rm, 1]]) for (const r of R) { const i = ok(r) && r.classif2 === 'CUR_TYPE_USD' && iso(r.ref_area), k = i && r.classif1.startsWith(pre) ? keys.indexOf(r.classif1.slice(pre.length)) : -1; if (k < 0) continue; const z = ((o[i] ||= {})[r.time] ||= [[], []]); z[s][k] = Math.round(+r.obs_value); }
    let n = 0; for (const i in o) { const y = Object.keys(o[i]).sort((a, b) => o[i][b][0].filter(Boolean).length - o[i][a][0].filter(Boolean).length || b - a)[0], [a, m] = o[i][y], f = v => keys.map((_, k) => v[k] || 0); if (a.filter(Boolean).length < 5) continue; (c[i] ||= {})[key] = [+y, f(a), f(m)]; n++; } need(n, 80, key); return n; };
  const no = part(oA, oM, 'OCU_ISCO08_', OCC, 'po'), ne = part(eA, eM, 'ECO_ISIC4_', SEC, 'pe');
  // 働く人（千人）
  let ns = 0; for (const r of ste) { const i = iso(r.ref_area); if (i && r.classif1 === 'STE_AGGREGATE_EES') { (c[i] ||= {}).ees = Math.round(+r.obs_value); ns++; } if (i && r.classif1 === 'STE_AGGREGATE_TOTAL') (c[i] ||= {}).emp = Math.round(+r.obs_value); }
  for (const r of emE) { const i = iso(r.ref_area), k = SEC.indexOf(r.classif1.replace('ECO_ISIC4_', '')); if (i && /^ECO_ISIC4_[A-T]$/.test(r.classif1)) ((c[i] ||= {}).ee ||= SEC.map(() => 0))[k] = Math.round(+r.obs_value); }
  const OE = ['1', '2', '3', '4', '5', '96', '7', '8']; for (const r of emO) { const i = iso(r.ref_area), k = OE.indexOf(r.classif1.replace('OCU_ISCO08_', '')); if (i && k >= 0 && /ISCO08/.test(r.classif1)) ((c[i] ||= {}).eo ||= OE.map(() => 0))[k] = Math.round(+r.obs_value); }
  for (const r of share) { const i = iso(r.ref_area); if (i && +r.obs_value) (c[i] ||= {}).ls = sig(r.obs_value, 3); }
  need(ns, 150, '働く人'); console.log(`賃金：平均 ${Object.keys(A).length}、中央値 ${Object.keys(M).length}（ほかは推計。推計のずれ 真ん中${chk.mid}%、8割が${chk.lo}〜${chk.hi}%）、職業別 ${no}、産業別 ${ne}`);
  return { chk, EY };
}

async function world() { const c = {}; const [wy, p] = await Promise.all([wealth(c), pay(c)]); await save('world.json', { source: '世界銀行 Wealth Accounts（CC BY 4.0）、国際労働機関 ILOSTAT（CC BY 4.0）', wealthYear: wy, empYear: p.EY, medianCheck: p.chk, sec: SEC, occ: OCC, c }); }

// ---- お金の流れ（百万ドル）。[払う・出す側, 受け取る側, 額] ----
async function flows() {
  const IMF = k => get(`https://api.imf.org/external/sdmx/2.1/data/IMF.STA,${k}?startPeriod=${Y - 2}&detail=dataonly`, { accept: 'application/vnd.sdmx.data+csv;version=1.0.0' }).then(csv);
  // 報告する国ごとに、いちばん新しい年を使う。[報告国][相手]=額
  const tab = R => { const o = {}, n = {}; for (const r of R) { const a = iso(r.COUNTRY), y = r.TIME_PERIOD; if (!a || !(+r.OBS_VALUE)) continue; ((o[a] ||= {})[y] ||= {})[r.COUNTERPART_COUNTRY] = +r.OBS_VALUE; } const z = {}, ys = {}; for (const a in o) { const L = Object.keys(o[a]).sort(), l = L.at(-1), p = L.at(-2), y = p && Object.keys(o[a][l]).length < .6 * Object.keys(o[a][p]).length ? p : l; z[a] = o[a][y]; ys[y] = (ys[y] || 0) + 1; } return [z, ys]; };
  const [im, od, id, pi] = await Promise.all(['IMTS/.MG_CIF_USD..A', 'DIP/.O.OTWD_D_NETAL_FALL_ALL..A', 'DIP/.O.INWD_D_NETLA_FALL_ALL..A', 'PIP/.A.P_TOTINV_P_USD.S1.S1..A'].map(async k => tab(await IMF(k))));
  const MIN = 1e8, pack = m => { let all = 0, kept = 0; const xs = []; for (const [a, b, v] of m) { if (a === b || v <= 0) continue; all += v; if (v >= MIN) { kept += v; xs.push([a, b, Math.round(v / 1e6)]); } } return { x: xs.sort((p, q) => q[2] - p[2]), all: Math.round(all / 1e6), kept: sig(kept / all, 4) }; };
  const list = (t, flip) => Object.entries(t).flatMap(([a, o]) => Object.entries(o).filter(([b]) => iso(b)).map(([b, v]) => flip ? [iso(b), a, v] : [a, iso(b), v]));
  const trade = pack(list(im[0]));                                             // 輸入した国が、売った国へ払う
  const direct = pack([...list(od[0]), ...list(id[0], 1).filter(([a]) => !od[0][a])]);  // 出す側の報告。無い国は受ける側の報告で補う
  const stock = pack(list(pi[0]));
  need(trade.x.length, 3000, '貿易の組'); need(direct.x.length, 1500, '直接投資の組'); need(stock.x.length, 1200, '証券投資の組');
  await save('flows.json', { source: '国際通貨基金（IMTS、DIP、PIP）', min: MIN, trade: { years: im[1], ...trade }, direct: { years: od[1], rep: Object.keys(od[0]).length, ...direct }, stock: { years: pi[1], rep: Object.keys(pi[0]).length, ...stock } });
  for (const [n, o] of Object.entries({ 貿易: trade, 直接投資: direct, 証券投資: stock })) console.log(`${n}：${o.x.length} 組、合計 ${(o.all / 1e6).toFixed(1)} 兆ドル、載せた割合 ${(o.kept * 100).toFixed(1)}%`);
}

const jobs = [['world.json', world], ['flows.json', flows]]; let bad = 0;
await Promise.all(jobs.map(async ([f, fn]) => { if (await fresh(f)) return console.log(f + '：まだ新しいので読み直しません'); try { await fn(); } catch (e) { bad++; console.error(`${f}：失敗。前の値を残します。${e.message}`); } }));
process.exit(bad ? 1 : 0);
