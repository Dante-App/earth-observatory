// 解決の実例に載せた論文の、引用・雑誌・撤回・著者の所属・資金の記録を OpenAlex（無料・登録不要）から集め、data/paper-metrics.json に書く。
// 使い方: node scripts/paper-metrics.mjs   （引用数は増えていくので、ときどき動かし直す）
// 引用数は「どれだけ参照されたか」で、正しさではない。批判のための引用も同じ1件に数えられる。
import { readFile, writeFile } from 'node:fs/promises';
const DATA = new URL('../data/', import.meta.url);
const dois = [...new Set(JSON.parse(await readFile(new URL('solutions.json', DATA), 'utf8')).items.flatMap(x => x.papers.map(p => p.doi)))], out = {}, bad = [], q = [...dois];
await Promise.all(Array.from({ length: 4 }, async () => { for (let d; (d = q.shift());) for (let i = 0; ; i++) try {
  const r = await fetch('https://api.openalex.org/works/doi:' + encodeURIComponent(d), { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const w = await r.json(), c = w.citation_normalized_percentile || {}, inst = (w.authorships || []).flatMap(a => a.institutions);
  out[d] = { cited: w.cited_by_count, top: c.is_in_top_1_percent ? 1 : c.is_in_top_10_percent ? 10 : 0, venue: w.primary_location?.source?.display_name || '', retracted: !!w.is_retracted,
    companies: [...new Set(inst.filter(x => x.type === 'company').map(x => x.display_name))], funders: [...new Set((w.funders || []).map(f => f.display_name))] };
  break;
} catch (e) { if (i >= 2) { bad.push(`${d}（${e.message}）`); break; } await new Promise(r => setTimeout(r, 1500 * (i + 1))); } }));
if (bad.length) { console.error('読めなかった論文があるので、書き換えません: ' + bad.join('、')); process.exit(1); }
await writeFile(new URL('paper-metrics.json', DATA), JSON.stringify({ source: 'OpenAlex', checkedAt: new Date().toISOString(), papers: Object.fromEntries(dois.map(d => [d, out[d]])) }) + '\n');
console.log(`論文 ${dois.length} 本。撤回 ${dois.filter(d => out[d].retracted).length} 本、企業に所属する著者がいる ${dois.filter(d => out[d].companies.length).length} 本`);
