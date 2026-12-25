// 国ごとの人口・人の移動・富・産業を、登録もキーもいらない公的な統計から集める。
//   世界銀行（人口・移動・物価・送金・投資・国の富）、国連人口部（どこの生まれの人がどこに住むか）、
//   UNHCR（難民）、国連統計部（産業ごとの付加価値・年）、OECD（産業ごとの付加価値・四半期→半期に合計）
// 使い方: node scripts/fetch-economy.mjs [--force]   （前回から7日たっていなければ何もしない）
// 書き出すもの: data/people.json（人口と富）、data/migration.json（移動）、data/industry.json（産業）
import { readFile, writeFile } from 'node:fs/promises';
import { sheets } from './xlsx.mjs';
const DATA = new URL('../data/', import.meta.url), force = process.argv.includes('--force');
const C = JSON.parse(await readFile(new URL('countries.json', import.meta.url), 'utf8'));
delete C.UNK;   // 出身がわからない人は、国の組に入れない
const byNum = Object.fromEntries(Object.entries(C).filter(([, v]) => v[0]).map(([k, v]) => [+v[0], k]));
byNum[834] = byNum[835] = 'TZA';   // 国連の産業統計では、タンザニアは本土の番号で載っている
const fresh = async f => { const j = await readFile(new URL(f, DATA), 'utf8').then(JSON.parse).catch(() => null); return !force && j && Date.now() - Date.parse(j.fetchedAt) < 7 * 864e5; };
const save = (f, o) => writeFile(new URL(f, DATA), JSON.stringify({ fetchedAt: new Date().toISOString(), ...o }) + '\n');
const get = async (u, kind = 'json', ms = 60000) => { for (let i = 0; ; i++) try { const r = await fetch(u, { headers: { 'user-agent': 'earth-observatory', 'accept-language': 'en' }, signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error('HTTP ' + r.status); return kind === 'json' ? await r.json() : kind === 'text' ? await r.text() : Buffer.from(await r.arrayBuffer()); } catch (e) { if (i >= 2) throw new Error(u.slice(0, 90) + ' ' + e.message); await new Promise(r => setTimeout(r, 3000 * (i + 1))); } };
const need = (n, min, w) => { if (n < min) throw new Error(`${w} が少なすぎるので書き換えません（${n}）`); };
const Y = new Date().getUTCFullYear(), sig = (v, n = 5) => +v.toPrecision(n);

async function people() {
  // 名前: [世界銀行の指標, さかのぼる年数, 富の統計か]
  const IND = { pop: ['SP.POP.TOTL', 11], net: ['SM.POP.NETM', 11], birth: ['SP.DYN.CBRT.IN', 4], death: ['SP.DYN.CDRT.IN', 4], cpi: ['FP.CPI.TOTL.ZG', 11],
    remIn: ['BX.TRF.PWKR.CD.DT', 4], remOut: ['BM.TRF.PWKR.CD.DT', 4], fdiIn: ['BX.KLT.DINV.CD.WD', 4], fdiOut: ['BM.KLT.DINV.CD.WD', 4], cab: ['BN.CAB.XOKA.CD', 4],
    wealth: ['NW.TOW.TO', 0, 1], wealthPc: ['NW.TOW.PC', 0, 1] };
  const c = {}, q = Object.entries(IND), LONG = ['pop', 'net', 'cpi'];
  await Promise.all([0, 1, 2].map(async () => { for (let e; (e = q.shift());) { const [k, [id, n, w]] = e; let got = 0;
    for (let p = 1, pages = 1; p <= pages; p++) { const [m, rows] = await get(`https://api.worldbank.org/v2/country/all/indicator/${id}?format=json&per_page=10000&page=${p}&date=${w ? '1995:2020' : `${Y - n}:${Y}`}${w ? '&source=59' : ''}`); pages = m.pages || 1;
      for (const r of rows || []) { const i = r.countryiso3code; if (!C[i] || r.value == null) continue; got++; const o = (c[i] ||= {}), v = k === 'pop' || k === 'net' ? r.value : sig(r.value, 4);
        if (LONG.includes(k) || w) { if (w && ![1995, 2000, 2005, 2010, 2015, 2020].includes(+r.date)) continue; (o[k] ||= {})[r.date] = v; } else if (!o[k] || +r.date > o[k][0]) o[k] = [+r.date, v]; } }
    need(got, 100, id); } }));
  await save('people.json', { source: '世界銀行', c }); console.log(`人口と富：${Object.keys(c).length} の国と地域`);
}

async function migration() {
  const T = 'https://www.un.org/development/desa/pd/sites/www.un.org.development.desa.pd/files/undesa_pd_2024_ims_stock_by_sex_destination_and_origin.xlsx';
  const [buf, ref, ref0] = await Promise.all([get(T, 'buf'), ...[Y - 1, Y - 2].map(y => get(`https://api.unhcr.org/population/v1/population/?limit=20000&yearFrom=${y}&yearTo=${y}&coo_all=true&coa_all=true`))]);
  const s = sheets(buf), pairs = [], tot = {};
  for (const r of s.rows(s.files[1])) { const d = byNum[r[4]], n = r[6], o = byNum[n], v = [r[12], r[13], r[14]]; if (!d) continue;
    if (n === 900) tot[d] = v; else if (o && v[2] >= 1000) pairs.push([o, d, ...v.map(x => +x || 0)]); }
  need(pairs.length, 3000, '移民の組');
  const refs = [], ry = ref.items.length ? Y - 1 : Y - 2;
  for (const x of (ref.items.length ? ref : ref0).items) { const n = +x.refugees + +x.asylum_seekers + (+x.oip || 0); if (C[x.coo_iso] && C[x.coa_iso] && x.coo_iso !== x.coa_iso && n >= 1000) refs.push([x.coo_iso, x.coa_iso, n]); }
  need(refs.length, 300, '難民の組');
  await save('migration.json', { source: '国連人口部 International Migrant Stock 2024（CC BY 3.0 IGO）、UNHCR', years: [2015, 2020, 2024], refYear: ry, tot, pairs: pairs.sort((a, b) => b[4] - a[4]), refs: refs.sort((a, b) => b[2] - a[2]) });
  console.log(`移動：生まれた国と住む国の組 ${pairs.length}、難民の組 ${refs.length}（${ry}年）`);
}

async function industry() {
  // 年：国連統計部。ドル換算の付加価値（十億ドル）。[農林漁業, 鉱業・電気・水道, 製造業, 建設, 商業・飲食・宿泊, 運輸・通信, そのほかのサービス]
  const KEY = { 'ISIC A-B': 0, 'ISIC C-E': 1, 'ISIC D': 2, 'ISIC F': 3, 'ISIC G-H': 4, 'ISIC I': 5, 'ISIC J-P': 6 };
  const [buf, csv] = await Promise.all([get('https://unstats.un.org/unsd/amaapi/api/file/2', 'buf'),
    get(`https://sdmx.oecd.org/public/rest/data/OECD.SDD.NAD,DSD_NAMAIN1@DF_QNA_BY_ACTIVITY_OUTPUT,/Q.....B1G.....V..?startPeriod=${Y - 4}-Q1&format=csvfile`, 'text')]);
  const s = sheets(buf), rows = s.rows(s.files[0]), h = rows.find(r => r[0] === 'CountryID'), last = h[h.length - 1], N = 11, c = {};
  const from = h.length - N;
  for (const r of rows) { const i = byNum[r[0]]; if (!i) continue; const m = /\((ISIC [A-P-]+)\)/.exec(r[2] || ''), gdp = /^Gross Domestic Product/.test(r[2]); if (!gdp && !(m && m[1] in KEY)) continue;
    const v = Array.from({ length: N }, (_, k) => r[from + k] == null ? null : sig(r[from + k] / 1e9, 4)), o = (c[i] ||= { y: [] }); if (gdp) o.gdp = v; else o.y[KEY[m[1]]] = v; }
  for (const i in c) { const y = c[i].y; if (!c[i].gdp || Array.from({ length: 7 }, (_, k) => y[k]).some(v => !v)) { delete c[i]; continue; } y[1] = y[1].map((v, k) => v == null || y[2][k] == null ? null : sig(Math.max(0, v - y[2][k]), 4)); }
  need(Object.keys(c).length, 150, '産業（年）');
  // 半期：OECD。その国の通貨のまま（十億）。季節調整をしていない四半期を2つ足す。無い国は季節調整ずみ
  const L = csv.trim().split(/\r?\n/).map(l => l.split(',')), H = Object.fromEntries(L[0].map((n, k) => [n, k])), Q = {};
  const ACT = ['A', 'BTE', 'C', 'F', 'GTI', 'J', 'K', 'L', 'M_N', 'OTQ', 'RTU', '_T'];
  for (const r of L.slice(1)) { const a = r[H.ACTIVITY], i = r[H.REF_AREA], v = parseFloat(r[H.OBS_VALUE]); if (!C[i] || !ACT.includes(a) || !isFinite(v)) continue; ((((Q[i] ||= {})[r[H.ADJUSTMENT]] ||= {})[a] ||= {}))[r[H.TIME_PERIOD]] = v * 10 ** (+r[H.UNIT_MULT] || 0) / 1e9; ((Q[i].cur ||= r[H.CURRENCY])); }
  let hn = 0;
  for (const i in Q) { const adj = Q[i].N?._T ? 'N' : 'Y', q = Q[i][adj]; if (!q?._T || !c[i]) continue; const per = [...new Set(Object.keys(q._T).map(t => t.slice(0, 4) + (+t.slice(6) <= 2 ? 'H1' : 'H2')))].sort(), sum = (a, p) => { const y = p.slice(0, 4), [x, z] = p.endsWith('H1') ? ['Q1', 'Q2'] : ['Q3', 'Q4'], o = q[a]; return o && o[`${y}-${x}`] != null && o[`${y}-${z}`] != null ? o[`${y}-${x}`] + o[`${y}-${z}`] : null; };
    const ok = per.filter(p => sum('_T', p) != null); if (ok.length < 3) continue;
    c[i].h = { cur: Q[i].cur, adj, p: ok, v: Object.fromEntries(ACT.filter(a => q[a]).map(a => [a, ok.map(p => { const v = sum(a, p); return v == null ? null : sig(v, 5); })])) }; hn++; }
  need(hn, 25, '産業（半期）');
  await save('industry.json', { source: '国連統計部（年）、OECD（半期）', years: h.slice(from), c }); console.log(`産業：年 ${Object.keys(c).length} か国（${last}年まで）、半期 ${hn} か国`);
}

const jobs = [['people.json', people], ['migration.json', migration], ['industry.json', industry]]; let bad = 0;
await Promise.all(jobs.map(async ([f, fn]) => { if (await fresh(f)) return console.log(f + '：まだ新しいので読み直しません'); try { await fn(); } catch (e) { bad++; console.error(`${f}：失敗。前の値を残します。${e.message}`); } }));
process.exit(bad ? 1 : 0);
