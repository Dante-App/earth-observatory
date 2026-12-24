// 解決の実例（data/solutions.json）の形を確かめ、論文が実在するか・撤回されていないかを OpenAlex（無料・登録不要）で調べる。
// 使い方: node scripts/check-solutions.mjs [--offline]
import { readFile } from 'node:fs/promises';
const j = JSON.parse(await readFile(new URL('../data/solutions.json', import.meta.url), 'utf8')), err = [];
const FLOWS = ['ヒト', 'モノ', 'カネ', '情報'], NEEDS = ['物質の過剰', '物質の不足', '情報の過剰', '情報の不足'], WALLS = ['構造・資源の壁', '心と文脈の壁', '利害の壁'];
const CAUSES = ['構造：制度', '構造：文化', '構造：地理', '資源：食糧', '資源：水', '資源：エネルギー', '資源：資本', '資源：人的資本'];
const KINDS = ['技術・道具', '制度・ルール', '運営・組織', '資金', '教える・伝える', '市場・企業'], EV = ['強い', '中くらい', '意見が分かれる', '効果は小さい'];
const DESIGN = ['研究のまとめ', '比較実験', '自然実験', '観測と計算', '前後の比較', '一つの例の調査', '現地の観察', '批判・再検討', '学位論文・報告'], STAKE = ['申告では問題なし', '当事者が関わる', '企業の所属あり', '確かめられていない'];
const str = (v, w) => { if (typeof v !== 'string' || !v.trim()) err.push(w + ' が空'); }, one = (v, l, w) => { if (!l.includes(v)) err.push(`${w}: ${l.join('・')} のどれか（${v}）`); };
const url = (v, w) => { if (!/^https:\/\/\S+$/.test(v || '')) err.push(w + ' が URL ではない'); };
const ids = new Set();
for (const x of j.items) {
  if (ids.has(x.id)) err.push(x.id + ' が2回ある'); ids.add(x.id);
  for (const k of ['id', 'title', 'place', 'years', 'problem', 'pattern', 'remains', 'reuse']) str(x[k], `${x.id}.${k}`);
  one(x.need, NEEDS, x.id + '.need'); one(x.cause, CAUSES, x.id + '.cause'); one(x.wall, WALLS, x.id + '.wall'); one(x.evidence, EV, x.id + '.evidence');
  x.flows.forEach(f => one(f, FLOWS, x.id + '.flows')); if (x.isos.some(i => !/^[A-Z]{3}$/.test(i))) err.push(x.id + '.isos は3文字');
  if (!x.means.length || !x.results.length || !x.papers.length) err.push(x.id + ': 手段・結果・論文は1つ以上');
  x.means.forEach(m => { one(m.kind, KINDS, x.id + '.means'); str(m.name, x.id + '.means.name'); str(m.how, x.id + '.means.how'); });
  x.results.forEach(r => { str(r.text, x.id + '.results'); url(r.url, x.id + '.results'); });
  x.players.forEach(p => { str(p.name, x.id + '.players'); str(p.role, x.id + '.players'); url(p.url, x.id + '.players'); });
  x.papers.forEach(p => { if (!/^10\.\S+$/.test(p.doi)) err.push(x.id + ': DOI がおかしい ' + p.doi); str(p.title, x.id + '.papers.title'); str(p.finding, x.id + '.papers.finding');
    const k = p.quality || {}, w = x.id + '.papers.quality'; one(k.design, DESIGN, w + '.design'); one(k.stake, STAKE, w + '.stake'); str(k.funding, w + '.funding'); str(k.note, w + '.note'); if (k.url) url(k.url, w + '.url');
    if (k.stake === '申告では問題なし' && !k.url) err.push(w + ': 申告を読んだページの URL が要る'); });
  if (x.evidence === '強い' && x.papers.every(p => p.quality?.stake === '当事者が関わる')) err.push(x.id + ': 当事者が関わる論文だけでは「強い」にしない');
}
const papers = j.items.flatMap(x => x.papers.map(p => ({ ...p, id: x.id })));
if (!process.argv.includes('--offline')) {
  const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 40), q = [...papers];
  await Promise.all(Array.from({ length: 4 }, async () => { for (let p; (p = q.shift());) try {
    const r = await fetch(`https://api.openalex.org/works/doi:${encodeURIComponent(p.doi)}?select=title,publication_year,is_retracted`, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) { err.push(`${p.id}: 論文を確かめられない ${p.doi}（HTTP ${r.status}）`); continue; }
    const w = await r.json();
    if (w.is_retracted) err.push(`${p.id}: 撤回された論文 ${p.doi}`);
    if (norm(w.title) !== norm(p.title)) err.push(`${p.id}: 題が違う「${w.title}」`);
    if (Math.abs(w.publication_year - p.year) > 1) err.push(`${p.id}: 年が違う ${w.publication_year}`);
  } catch (e) { err.push(`${p.id}: 論文を確かめられない ${p.doi}（${e.message}）`); } }));
}
if (err.length) { console.error('直す所:\n- ' + err.join('\n- ')); process.exit(1); }
console.log(`解決の実例 ${j.items.length} 件、論文 ${papers.length} 本：問題なし`);
