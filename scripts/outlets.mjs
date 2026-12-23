// 媒体（ニュースサイト）がどの国のものかを調べ、国ごとの現地メディアの一覧を育てる。fetch-gdelt.mjs と fetch-local.mjs から使う。
// 国の決め方（上から順に。どれでも決まらなければ「不明」のままにし、記事の内容から推測しない）
//   h：手で直したもの（scripts/outlet-fix.txt）と、RSS を直接読んでいる現地の媒体（scripts/local-feeds.txt。国外から発信しているものは除く）
//   t：国別ドメイン（.gh や .com.co など。.tv や .io のように世界中で使われるものは除く）
//   g：GDELT が 2018年に公開した「媒体と国」の一覧（よく報じる国から推定したもの。scripts/outlet-seed.txt）
//   w：Wikidata に登録された公式サイトと国（CC0）。g の推定も Wikidata で少しずつ確かめ、見つかればこちらを使う
// data/outlets.json    … 全部の媒体。1行に1媒体：[国, 決め方, 言語, 初めて見た日, 最後に見た日, 見た日数, 主題の記事を最後に見た日, 主題の記事を見た日数]
// data/outlet-map.json … 画面用の、国ごとのまとめ
import { readFile, writeFile } from 'node:fs/promises';
import { FEEDS } from './local-feeds.mjs';

const ROOT = new URL('../', import.meta.url), DATA = new URL('data/', ROOT);
const TOP = 8;            // 画面用のまとめに、国ごとに載せる媒体の数
const LOOKUP = 100;       // 1回に Wikidata で調べる媒体の数
const RETRY_DAYS = 30;    // 見つからなかった媒体を、もう一度調べるまでの日数
const KEEP_DAYS = 180;    // この日数見かけなければ一覧から外す（国が不明のものは30日）
const GENERIC = new Set('tv me co io fm ai cc ws am la ly to gg is nu sh so vc ag bz ms pw st tk ml ga cf gq im'.split(' '));

const json = async (name, base = DATA) => { try { return JSON.parse(await readFile(new URL(name, base), 'utf8')); } catch { return null; } };
const CODES = await json('scripts/country-codes.json', ROOT);   // { a2: [iso3, 2018年の一覧にある媒体の数] }
const SEED = new Map();
for (const line of (await readFile(new URL('scripts/outlet-seed.txt', ROOT), 'utf8')).split('\n')) {
  if (!line || line[0] === '#') continue;
  const [iso, ...ds] = line.trim().split(' ');
  for (const d of ds) SEED.set(d, iso);
}
const FIX = new Map((await readFile(new URL('scripts/outlet-fix.txt', ROOT), 'utf8')).split('\n').map(l => l.split('#')[0].trim().split(/\s+/)).filter(x => x[1]).map(([d, c]) => [d, c === '-' ? '' : c]));
for (const f of FEEDS) if (f.kind !== 'x' && !FIX.has(f.dom)) FIX.set(f.dom, f.iso);
// 国の意味ではほとんど使われないドメインの国は、2018年の一覧にあっても信じない（例：北欧の .nu）
const ODD = { nu: 'NIU', ag: 'ATG', io: 'IOT', cc: 'CCK', ai: 'AIA', tv: 'TUV', fm: 'FSM', ws: 'WSM', tk: 'TKL' };
const parents = d => { const p = d.split('.'); return p.slice(0, -1).map((_, i) => p.slice(i).join('.')); };
const day = t => new Date(t).toISOString().slice(0, 10);
const ago = n => day(Date.now() - n * 864e5);
const fixIso = c => c === 'XKS' || c === 'XKX' ? 'KOS' : c;

function guess(dom) {
  const f = parents(dom).find(d => FIX.has(d));
  if (f) return [FIX.get(f), 'h'];
  const p = dom.split('.'), tld = p.at(-1);
  if (CODES[tld] && (!GENERIC.has(tld) || (p.length > 2 && /^(com|net|org|gov|gob|edu)$/.test(p.at(-2))))) return [CODES[tld][0], 't'];
  const s = SEED.get(parents(dom).find(d => SEED.has(d)));
  if (s && ODD[tld] !== s) return [s, 'g'];
  return ['', ''];
}

export async function openOutlets() {
  const prev = await json('outlets.json');
  const all = new Map(Object.entries(prev?.outlets || {}));
  const since = prev?.since || new Date().toISOString();
  let fresh = 0;
  // 手で直す一覧などが変わったときのために、毎回決め直す（Wikidata で確かめたものは、手で直す一覧だけが上書きする）
  for (const [d, o] of all) { const g = guess(d); if (g[1] === 'h' || o[1] !== 'w') [o[0], o[1]] = g; }
  return {
    // 記事を1件見るたびに呼ぶ。themed＝食料・水などの主題の記事か
    see(dom, lang, at, themed) {
      if (!/^[a-z0-9.-]+\.[a-z0-9-]+$/.test(dom)) return;
      const d = at.slice(0, 10);
      let o = all.get(dom);
      if (!o) { o = [...guess(dom), [], d, '', 0, '', 0]; all.set(dom, o); fresh++; }
      if (lang && !o[2].includes(lang) && o[2].length < 4) o[2].push(lang);
      if (d < o[3]) o[3] = d;
      if (d > o[4]) { o[4] = d; o[5]++; }
      if (themed && d > o[6]) { o[6] = d; o[7]++; }
    },
    iso: dom => all.get(dom)?.[0] || '',
    // 国がわからない媒体と、2018年の一覧からの推定を、Wikidata で少しずつ確かめる（媒体の少ない国を先に）。答えが2か国以上に割れたら決めない
    async lookup() {
      const tried = this.tried || prev?.tried || {}, old = ago(RETRY_DAYS);
      const cn = {};
      for (const o of all.values()) if (o[0]) cn[o[0]] = (cn[o[0]] || 0) + 1;
      const xs = [...all].filter(([d, o]) => (!o[1] || o[1] === 'g') && !(tried[d] > old)).sort((a, b) => (cn[a[1][0]] || 0) - (cn[b[1][0]] || 0) || b[1][7] - a[1][7] || b[1][5] - a[1][5]).slice(0, LOOKUP).map(x => x[0]);
      this.tried = Object.fromEntries(Object.entries(tried).filter(([d, t]) => t > old && all.has(d) && (!all.get(d)[1] || all.get(d)[1] === 'g')));
      if (!xs.length) return 0;
      // 50媒体ずつに分けて聞く。片方が失敗しても、もう片方の答えは使う
      const got = {}, asked = [];
      const parts = [xs.slice(0, 50), xs.slice(50)].filter(p => p.length);
      const rs = await Promise.allSettled(parts.map(async p => {
        const urls = p.flatMap(d => ['http', 'https'].flatMap(h => ['', 'www.'].flatMap(w => ['', '/'].map(e => `<${h}://${w}${d}${e}>`))));
        const query = `SELECT DISTINCT ?u ?c WHERE { VALUES ?u { ${urls.join(' ')} } ?i wdt:P856 ?u; (wdt:P17|wdt:P495) ?k. ?k wdt:P298 ?c }`;
        const r = await fetch('https://query.wikidata.org/sparql', {
          method: 'POST', body: new URLSearchParams({ query }), signal: AbortSignal.timeout(30000),
          headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/sparql-results+json', 'User-Agent': 'earth-observatory-collector' }
        });
        if (!r.ok) throw new Error(`Wikidata HTTP ${r.status}`);
        for (const b of (await r.json()).results.bindings) {
          const d = b.u.value.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
          (got[d] ??= new Set()).add(fixIso(b.c.value));
        }
        asked.push(...p);
      }));
      const bad = rs.filter(r => r.status === 'rejected');
      if (bad.length === parts.length) throw bad[0].reason;
      let n = 0;
      for (const d of asked) {
        const c = got[d] || got[d.replace(/^www\./, '')];
        if (c?.size === 1) { const o = all.get(d); o[0] = [...c][0]; o[1] = 'w'; n++; } else this.tried[d] = day(Date.now());
      }
      return n;
    },
    async save(updatedAt) {
      const k1 = ago(KEEP_DAYS), k2 = ago(30);
      for (const [d, o] of all) if (o[4] < (o[0] ? k1 : k2)) all.delete(d);
      const rows = [...all].sort((a, b) => a[0] < b[0] ? -1 : 1);
      await writeFile(new URL('outlets.json', DATA), `{"updatedAt":${JSON.stringify(updatedAt)},"since":${JSON.stringify(since)},"tried":${JSON.stringify(this.tried || prev?.tried || {})},"outlets":{\n${rows.map(([d, o]) => JSON.stringify(d) + ':' + JSON.stringify(o)).join(',\n')}\n}}\n`);
      const names = new Intl.DisplayNames(['ja'], { type: 'region' }), wk = ago(7), map = {};
      // 一覧に1つもない国も「まだ見つかっていない国」として載せる
      for (const [a2, [iso, known]] of Object.entries(CODES)) if (a2 !== 'uk') map[iso] = { ja: names.of(a2.toUpperCase()), known, n: 0, week: 0, themed: 0, langs: {}, top: [] };
      let unknown = 0;
      for (const [d, o] of rows) {
        if (!o[0]) { unknown++; continue; }
        const c = map[o[0]] ??= { ja: o[0], known: 0, n: 0, week: 0, themed: 0, langs: {}, top: [] };
        c.n++; if (o[4] >= wk) c.week++; if (o[7]) c.themed++;
        for (const l of o[2]) c.langs[l] = (c.langs[l] || 0) + 1;
        c.top.push([d, o[2], o[7], o[5], o[1]]);
      }
      for (const c of Object.values(map)) c.top = c.top.sort((a, b) => b[2] - a[2] || b[3] - a[3] || (a[0] < b[0] ? -1 : 1)).slice(0, TOP);
      await writeFile(new URL('outlet-map.json', DATA), JSON.stringify({
        source: 'GDELT Project（報道の流れと、2018年の媒体と国の一覧）、Wikidata（CC0）', updatedAt, since, total: all.size, unknown, countries: map
      }) + '\n');
      return { total: all.size, unknown, fresh };
    }
  };
}
