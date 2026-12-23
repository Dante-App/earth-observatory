// 分析の候補を選ぶ（コードのみ）。data/news.json から、AI が見出しで判定する束を短い一覧にして出す。
// 使い方: node scripts/pick-candidates.mjs [件数=60]
// 同じ国・同じ主題は1つにまとめ、直近7日に深く調べたものには「済」をつける。主題が偏らないように、主題ごとに順番に取る。
import { readFile } from 'node:fs/promises';
const DATA = new URL('../data/', import.meta.url);
const read = async f => { try { return JSON.parse(await readFile(new URL(f, DATA), 'utf8')); } catch { return null; } };
const max = Math.max(1, Number(process.argv[2]) || 60);
const news = await read('news.json');
if (!news) { console.error('data/news.json を読めません'); process.exit(1); }
const an = await read('analysis.json');
const since = new Date(Date.now() - 7 * 864e5).toISOString();
const done = new Set((an?.items || []).filter(x => x.at >= since).flatMap(x => x.clusterIds));
const groups = new Map();
for (const c of news.clusters) {
  const key = c.cat + '|' + (c.iso || c.place);
  const g = groups.get(key) || { cat: c.cat, iso: c.iso || c.place, ids: [], n: 0, langs: new Set(), arts: [], done: false };
  g.ids.push(c.id); g.n += c.n; g.arts.push(...c.arts); g.done ||= done.has(c.id);
  Object.keys(c.langs).forEach(l => g.langs.add(l));
  groups.set(key, g);
}
// 報道の一覧に現れにくい国の、現地メディアの記事（data/local.json）。主題のわかる記事を先に、1つの国につき4件まで
const local = await read('local.json');
const lands = Object.entries(local?.countries || {}).map(([iso, xs]) => ({ iso, id: 'local|' + iso, arts: [...xs].sort((a, b) => !!b.cat - !!a.cat).slice(0, 4), n: xs.length }))
  .filter(l => l.arts.length).sort((a, b) => b.arts.filter(x => x.cat).length - a.arts.filter(x => x.cat).length);
const kind = Object.fromEntries((local?.feeds || []).map(f => [f.dom, { s: '・国営', x: '・国外発信の可能性' }[f.kind] || '']));
const byCat = news.cats.map(k => [...groups.values()].filter(g => g.cat === k.k)
  .sort((a, b) => b.n * (1 + .3 * (b.langs.size - 1)) - a.n * (1 + .3 * (a.langs.size - 1))));
const out = [];
for (let i = 0; out.length < max && byCat.some(l => l[i]); i++) for (const l of byCat) if (l[i] && out.length < max) out.push(l[i]);
console.log(`# 候補 ${out.length} 件（${news.updatedAt} の収集から）`);
for (const g of out) {
  console.log(`\n[${g.ids.join(', ')}] ${news.cats.find(k => k.k === g.cat).ja}／${g.iso}／${g.n}件・${g.langs.size}言語${g.done ? '／済' : ''}`);
  // 現地の媒体の記事を先に出す
  const here = a => a.from && a.from === g.iso;
  for (const a of [...g.arts.filter(here), ...g.arts.filter(a => !here(a))].slice(0, 5)) console.log(`- (${a.lang}${here(a) ? '・現地' : ''}) ${(a.title || a.dom).slice(0, 140)} ${a.url}`);
}
if (lands.length) console.log(`\n# 報道の一覧に現れにくい国の、現地メディアの記事（${local.checkedAt} に RSS から。よその国の出来事も混じる）`);
for (const l of lands) {
  console.log(`\n[${l.id}] ${l.iso}${done.has(l.id) ? '／済' : ''}`);
  for (const a of l.arts) console.log(`- (${a.lang}${kind[a.dom] || ''}${a.cat ? '・' + (news.cats.find(k => k.k === a.cat)?.ja || a.cat) : ''}) ${a.title.slice(0, 140)} ${a.url}`);
}
