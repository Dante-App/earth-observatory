// 国ごとに「どんな店や設備が、どれだけの割合であるか」を OpenStreetMap の集計（taginfo.geofabrik.de、無料・登録不要）から集め、data/places.json に書く。
// 使い方: node scripts/fetch-places.mjs   （1時間ほど。相手の負担にならないよう1件ずつ間をあけて読む。年に数回動かせば足りる）
// 途中で止まっても、scripts/.places-cache.json から続きを読む。
// 地図は国によって書き込みの細かさが違うので、数そのものではなく「書き込まれた店と設備の中での割合」で比べる。
import { readFile, writeFile, rm } from 'node:fs/promises';
const UA = { 'user-agent': 'earth-observatory (https://github.com/Dante-App/earth-observatory)' }, sleep = ms => new Promise(r => setTimeout(r, ms));
const CACHE = new URL('.places-cache.json', import.meta.url), OUT = new URL('../data/places.json', import.meta.url);
const KIND = JSON.parse(await readFile(new URL('place-kinds.json', import.meta.url), 'utf8'));   // { "shop=convenience": "コンビニ・小さな雑貨店", … }
const N = JSON.parse(await readFile(new URL('../data/nations.json', import.meta.url), 'utf8')), a3 = Object.fromEntries(Object.entries(N).map(([k, v]) => [v[0], k]));
const get = async u => { for (let i = 0; ; i++) { try { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(40000) }); if (r.ok) return await r.json(); if (r.status === 404) return null; throw new Error('HTTP ' + r.status); } catch (e) { if (i >= 4) throw e; await sleep(15000 * (i + 1)); } } };
const cache = await readFile(CACHE, 'utf8').then(JSON.parse).catch(() => ({}));
const areas = (await get('https://download.geofabrik.de/index-v1-nogeom.json')).features.map(f => f.properties).filter(p => p['iso3166-1:alpha2'] && p.urls.taginfo);
for (const p of areas) { if (cache[p.id]) continue; const o = { iso: p['iso3166-1:alpha2'].map(x => a3[x]).filter(Boolean), v: {} };
  for (const key of ['shop', 'amenity']) { const j = await get(`${p.urls.taginfo}/api/4/key/values?key=${key}&page=1&rp=${key === 'shop' ? 400 : 300}&sortname=count&sortorder=desc`); for (const x of j?.data || []) if (KIND[key + '=' + x.value]) o.v[key + '=' + x.value] = x.count; await sleep(1500); }
  cache[p.id] = o; await writeFile(CACHE, JSON.stringify(cache)); console.log(p.id, o.iso.join(), Object.keys(o.v).length); }
const c = {}, size = o => Object.values(o.v).reduce((a, b) => a + b, 0);
for (const o of Object.values(cache)) for (const i of o.iso) { const t = size(o); if (t < 300 || (c[i] && c[i].with <= o.iso.length)) continue; c[i] = { n: t, with: o.iso.length, v: Object.keys(KIND).map(k => o.v[k] || 0) }; }
if (Object.keys(c).length < 120) throw new Error('国が少なすぎるので書き換えません: ' + Object.keys(c).length);
await writeFile(OUT, JSON.stringify({ source: 'OpenStreetMap contributors（ODbL）、Geofabrik taginfo', fetchedAt: new Date().toISOString(), kinds: Object.entries(KIND), c }) + '\n'); await rm(CACHE, { force: true });
console.log(`店と設備：${Object.keys(c).length} の国と地域`);
