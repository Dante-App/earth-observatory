// 国を「大陸・文化圏・言語圏」に分けた表を作る（年に1回も変わらないので、手で動かす）。
// 大陸と地域：mledoze/countries（ODbL）。言語：Unicode CLDR（公用語のうち、話す人の割合がいちばん大きいもの）
// 使い方: node scripts/make-groups.mjs   → data/groups.json
import { readFile, writeFile } from 'node:fs/promises';
const J = async u => { const r = await fetch(u, { signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); };
const nations = JSON.parse(await readFile(new URL('../data/nations.json', import.meta.url), 'utf8'));
const [M, T] = await Promise.all([J('https://cdn.jsdelivr.net/gh/mledoze/countries@master/countries.json'), J('https://cdn.jsdelivr.net/npm/cldr-core@47.0.0/supplemental/territoryInfo.json').then(j => j.supplemental.territoryInfo)]);
const SPH = { 'Eastern Asia': '東アジア', 'South-Eastern Asia': '東南アジア', 'Southern Asia': '南アジア', 'Central Asia': '中央アジア', 'Western Asia': '中東・北アフリカ', 'Northern Africa': '中東・北アフリカ', 'Eastern Africa': 'サブサハラ・アフリカ', 'Middle Africa': 'サブサハラ・アフリカ', 'Western Africa': 'サブサハラ・アフリカ', 'Southern Africa': 'サブサハラ・アフリカ', 'Northern Europe': 'ヨーロッパ', 'Western Europe': 'ヨーロッパ', 'Southern Europe': 'ヨーロッパ', 'Southeast Europe': 'ヨーロッパ', 'Central Europe': '東ヨーロッパ・ロシア', 'Eastern Europe': '東ヨーロッパ・ロシア', 'North America': '北米', 'Central America': '中南米', 'Caribbean': '中南米', 'South America': '中南米', 'Australia and New Zealand': 'オセアニア', 'Melanesia': 'オセアニア', 'Micronesia': 'オセアニア', 'Polynesia': 'オセアニア' };
const CONT = m => ({ Africa: 'アフリカ', Asia: 'アジア', Europe: 'ヨーロッパ', Oceania: 'オセアニア', Antarctic: '南極' })[m.region] || (m.subregion === 'South America' ? '南アメリカ' : '北アメリカ');
const LANG = { en: '英語', zh: '中国語', es: 'スペイン語', ar: 'アラビア語', fr: 'フランス語', pt: 'ポルトガル語', ru: 'ロシア語', hi: 'ヒンディー語', id: 'マレー・インドネシア語', ms: 'マレー・インドネシア語', bn: 'ベンガル語', ja: '日本語', de: 'ドイツ語', ko: '朝鮮・韓国語', it: 'イタリア語', tr: 'トルコ語', vi: 'ベトナム語', ur: 'ウルドゥー語', fa: 'ペルシャ語', tg: 'ペルシャ語', nl: 'オランダ語', pl: 'ポーランド語', th: 'タイ語', sw: 'スワヒリ語' };
// 分析室の「文化圏」は地図データの地域分けに合わせてある。その分け方と違う国を合わせる
const geo = Object.fromEntries(JSON.parse(await readFile(new URL('../countries.json', import.meta.url), 'utf8')).features.map(f => [f.properties.iso, f.properties.sub]));
const GEO = { ...SPH, 'Northern America': '北米' }, c = {}, lost = [];
for (const m of M) { const i = m.cca3 === 'UNK' ? 'XKX' : m.cca3;   // コソボ
  if (!nations[i] || m.region === 'Antarctic') continue;
  const off = Object.entries(T[m.cca2]?.languagePopulation || {}).filter(([, o]) => /^(official|de_facto_official)$/.test(o._officialStatus || '')).sort((a, b) => b[1]._populationPercent - a[1]._populationPercent)[0];
  const sph = GEO[geo[i]] || SPH[m.subregion]; if (!sph) lost.push(i + ':' + m.subregion);
  c[i] = [CONT(m), sph || 'そのほか', off ? LANG[off[0].split('_')[0]] || 'そのほかの言語' : 'そのほかの言語']; }
if (lost.length) console.log('文化圏がわからない国', lost.join(' '));
await writeFile(new URL('../data/groups.json', import.meta.url), JSON.stringify({ madeAt: new Date().toISOString().slice(0, 10), names: ['大陸', '文化圏', '言語圏'], c }) + '\n');
for (const k of [0, 1, 2]) { const m = {}; for (const v of Object.values(c)) m[v[k]] = (m[v[k]] || 0) + 1; console.log(JSON.stringify(m)); }
