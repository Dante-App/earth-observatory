// GDELT（世界の報道を15分ごとに集めて公開している無料のプロジェクト）から、
// 英語の報道と、65言語の報道（GDELT が機械翻訳して分析したもの）を読み、
// 「食料・水・エネルギー・避難…」など、流れの滞りに関わる主題の記事だけを選んで、
// 同じ場所・同じ主題の記事を一つの「束」にまとめ、data/news.json に書き出す。
// 直近24時間の束を残し、1時間ごとの記事数の推移（前後の文脈の手がかり）も持つ。
// 記事の本文は保存しない（見出し・リンク・媒体名・言語だけ）。
// 登録・APIキー・課金は不要。Node 18 以上で、追加のパッケージなしに動く。
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { inflateRawSync } from 'node:zlib';
import { openOutlets } from './outlets.mjs';

const ROOT = new URL('../', import.meta.url);
const DATA = new URL('data/', ROOT);
const FEEDS = [
  { id: 'en', last: 'https://data.gdeltproject.org/gdeltv2/lastupdate.txt' },
  { id: 'tr', last: 'https://data.gdeltproject.org/gdeltv2/lastupdate-translation.txt' }
];
const WINDOW_H = 24;      // 残す時間
const MAX_CLUSTERS = 120; // 書き出す束の数
const PER_CAT = 20;       // 1つの主題から書き出す束の上限（英語圏・一つの主題に偏らないように）
const PER_LAND = 2;       // 1つの主題で、同じ国から書き出す束の上限（州ごとに束が分かれる大きな国に偏らないように）
const BACK = 12;          // さかのぼって確かめるファイルの数（15分×12＝3時間。翻訳つきのファイルは公開が遅れることがある）
const MAX_ARTS = 4;       // 1つの束に残す記事の数
const MIN_HITS = 3;       // 記事の中で主題の語が何回出てきたら、その主題の記事とみなすか

// 主題 → GDELT のテーマ。flow はこのサービスの「ヒト・モノ・カネ・情報」の流れ。
const CATS = [
  { k: 'food', ja: '食料', flow: 'モノ', t: ['FOOD_SECURITY', 'NATURAL_DISASTER_FAMINE', 'TAX_DISEASE_MALNUTRITION', 'UNGP_AFFORDABLE_NUTRITIOUS_FOOD', 'WB_1618_FOOD_DISTRIBUTION', 'WB_1609_FOOD_AND_IN_KIND_TRANSFERS', 'WB_435_AGRICULTURE_AND_FOOD_SECURITY'] },
  { k: 'water', ja: '水', flow: 'モノ', t: ['WATER_SECURITY', 'CRISISLEX_C06_WATER_SANITATION', 'WB_1199_WATER_SUPPLY_AND_SANITATION', 'WB_138_WATER_SUPPLY', 'UNGP_CLEAN_WATER_SANITATION', 'NATURAL_DISASTER_DROUGHT', 'WB_140_AGRICULTURAL_WATER_MANAGEMENT', 'TAX_DISEASE_DEHYDRATION'] },
  { k: 'energy', ja: 'エネルギー', flow: 'モノ', t: ['POWER_OUTAGE', 'MANMADE_DISASTER_POWER_OUTAGE', 'MANMADE_DISASTER_POWER_OUTAGES', 'MANMADE_DISASTER_WITHOUT_ELECTRICITY', 'ECON_ELECTRICALGRID', 'ECON_ELECTRICALPRICE', 'ECON_ELECTRICALGENERATION', 'ECON_ELECTRICALDEMAND', 'FUELPRICES', 'WB_521_ENERGY_ACCESS'] },
  { k: 'disaster', ja: '自然災害', flow: 'モノ', p: ['NATURAL_DISASTER_'], t: ['DISASTER_FIRE'] },
  { k: 'health', ja: '感染症・医療', flow: 'ヒト', t: ['HEALTH_PANDEMIC', 'TAX_DISEASE_EPIDEMIC', 'TAX_DISEASE_OUTBREAK', 'WB_2165_HEALTH_EMERGENCIES', 'TAX_DISEASE_CONTAGIOUS', 'WB_1415_COMMUNICABLE_DISEASE'] },
  { k: 'move', ja: '避難・移住', flow: 'ヒト', t: ['REFUGEES', 'DISPLACED', 'EVACUATION', 'CRISISLEX_T09_DISPLACEDRELOCATEDEVACUATED', 'IMMIGRATION', 'WB_2837_IMMIGRATION'] },
  { k: 'money', ja: '物価・仕事・貧困', flow: 'カネ', t: ['ECON_INFLATION', 'WB_442_INFLATION', 'UNEMPLOYMENT', 'WB_2747_UNEMPLOYMENT', 'POVERTY', 'WB_695_POVERTY', 'ECON_HOUSING_PRICES', 'SHORTAGE'] },
  { k: 'info', ja: '検閲・偽情報', flow: '情報', t: ['MEDIA_CENSORSHIP', 'INTERNET_CENSORSHIP', 'FREESPEECH', 'PROPAGANDA', 'SURVEILLANCE', 'UNGP_PHONE_INTERNET_ACCESS_COST', 'UNGP_PHONE_INTERNET_ACCESS_SLOW', 'MISINFORMATION', 'DISINFORMATION'] },
  { k: 'block', ja: '封鎖・制裁・ストライキ', flow: '障害', t: ['BLOCKADE', 'SANCTIONS', 'STRIKE', 'SIEGE'] }
];
const CATSET = CATS.map(c => ({ ...c, set: new Set(c.t || []), p: c.p || [] }));

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(url, tries = 3) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'earth-observatory-collector' } });
      if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) {
      if (i >= tries || /HTTP 404/.test(e.message)) throw e;
      await sleep(4000 * i);
    }
  }
}

// ZIP の中の1ファイルを取り出す（GDELT の ZIP は1ファイルだけ入っている）
function unzip1(buf) {
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocd < 0) throw new Error('ZIP ではありません');
  const cd = buf.readUInt32LE(eocd + 16);
  const method = buf.readUInt16LE(cd + 10), size = buf.readUInt32LE(cd + 20), off = buf.readUInt32LE(cd + 42);
  const start = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28);
  const data = buf.subarray(start, start + size);
  return method === 8 ? inflateRawSync(data) : data;
}

// 座標 → 国（countries.json の国境で判定）
const geo = JSON.parse(await readFile(new URL('countries.json', ROOT), 'utf8'));
const SHAPES = geo.features.map(f => {
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  let x0 = 180, x1 = -180, y0 = 90, y1 = -90;
  for (const p of polys) for (const [x, y] of p[0]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return { iso: f.properties.iso, polys, box: [x0, y0, x1, y1] };
});
const inRing = (x, y, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
function isoAt(lat, lng) {
  for (const s of SHAPES) {
    const [x0, y0, x1, y1] = s.box;
    if (lng < x0 || lng > x1 || lat < y0 || lat > y1) continue;
    for (const p of s.polys) if (inRing(lng, lat, p[0]) && !p.slice(1).some(h => inRing(lng, lat, h))) return s.iso;
  }
  return '';
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const unent = s => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ENT[e.toLowerCase()] ?? m));
const isoTime = d => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}T${d.slice(8, 10)}:${d.slice(10, 12)}:00Z`;

// V2Themes は「テーマ,文字位置」の並びなので、同じテーマが何回出てきたかを数えられる。
// 1回だけ触れた記事（例：「コロナ前の水準に回復」）を拾わないよう、MIN_HITS 回以上を条件にする。
function catOf(v2themes) {
  const cnt = {};
  for (const x of v2themes.split(';')) { const t = x.split(',')[0]; if (t) cnt[t] = (cnt[t] || 0) + 1; }
  let best = null, bestN = 0;
  for (const c of CATSET) {
    let n = 0;
    for (const [t, k] of Object.entries(cnt)) if (c.set.has(t) || c.p.some(p => t.startsWith(p))) n += k;
    if (n > bestN) { best = c; bestN = n; }
  }
  return bestN >= MIN_HITS ? best : null;
}

// いちばん多く出てくる地域（州・県レベル）を、その記事の場所とする
function placeOf(v2loc) {
  const locs = v2loc.split(';').filter(Boolean).map(s => s.split('#')).filter(a => a[5] && a[6])
    .map(a => ({ type: +a[0], name: a[1], cc: a[2], adm1: a[3], lat: +a[5], lng: +a[6] }));
  if (!locs.length) return null;
  const cnt = {};
  for (const l of locs) { const k = l.adm1 || l.cc; cnt[k] = (cnt[k] || 0) + 1; }
  const top = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0][0];
  const xs = locs.filter(l => (l.adm1 || l.cc) === top);
  const l = xs.find(x => x.type === 2 || x.type === 5) || xs.find(x => x.type === 1) || xs[0];
  // 国全体の記事は名前を空にする（画面側で国名を日本語で出す。GDELT の国名は "American" のような形容詞のこともある）
  const name = (l.type === 1 ? '' : l.type === 3 || l.type === 4 ? l.name.split(',').slice(1).join(',').trim() : l.name).replace(/\s*\(General\)/, '');
  return { key: top, name, full: l.name, lat: l.lat, lng: l.lng };
}

function parse(text, feed) {
  const out = [];
  for (const line of text.split('\n')) {
    const r = line.split('\t');
    if (r.length < 27) continue;
    const cat = catOf(r[8] || '');
    const lang = feed === 'en' ? 'eng' : ((/srclc:(\w+)/.exec(r[25] || '') || [])[1] || '');
    outlets.see(r[3], lang, isoTime(r[1]), !!cat);
    if (!cat) continue;
    const place = placeOf(r[10] || '');
    if (!place) continue;
    const m = /<PAGE_TITLE>(.*?)<\/PAGE_TITLE>/.exec(r[26] || '');
    const title = m ? unent(m[1]).trim().slice(0, 120) : '';
    out.push({ cat, place, url: r[4], dom: r[3], lang, title, at: isoTime(r[1]), tone: +(r[15] || '0').split(',')[0] || 0 });
  }
  return out;
}

const read = async name => { try { return JSON.parse(await readFile(new URL(name, DATA), 'utf8')); } catch { return null; } };

const now = Date.now();
const checkedAt = new Date(now).toISOString();
const hourKey = t => Math.floor(new Date(t).getTime() / 3600e3);
await mkdir(DATA, { recursive: true });
const prev = await read('news.json');
const outlets = await openOutlets();
const done = new Set(prev?.files || []);
const clusters = new Map((prev?.clusters || []).map(c => [c.id, c]));
for (const c of clusters.values()) for (const x of c.arts) x.from = outlets.iso(x.dom) || '?';
let added = 0, rows = 0;
const errors = [];

for (const f of FEEDS) {
  try {
    const list = (await get(f.last)).toString();
    const m = /\/(\d{14})\.(translation\.)?gkg\.csv\.zip/.exec(list);
    if (!m) throw new Error('最新ファイルが見つかりません');
    // 最新と、その前の約3時間ぶんのうち、まだ読んでいないもの
    const t0 = Date.UTC(+m[1].slice(0, 4), +m[1].slice(4, 6) - 1, +m[1].slice(6, 8), +m[1].slice(8, 10), +m[1].slice(10, 12));
    for (let i = BACK - 1; i >= 0; i--) {
      const ts = new Date(t0 - i * 900e3).toISOString().replace(/\D/g, '').slice(0, 14);
      const id = `${f.id}:${ts}`;
      if (done.has(id)) continue;
      const url = `https://data.gdeltproject.org/gdeltv2/${ts}.${f.id === 'tr' ? 'translation.' : ''}gkg.csv.zip`;
      let text;
      try { text = unzip1(await get(url, 2)).toString('utf8'); } catch (e) {
        // まだ公開されていないだけなら次の回で読み直す。3時間たっても読めないものだけを記録する
        if (!/HTTP 404/.test(e.message) || i === BACK - 1) errors.push(`${id}: ${e.message}`);
        continue;
      }
      for (const a of parse(text, f.id)) {
        rows++;
        const id2 = `${a.cat.k}|${a.place.key}`;
        let c = clusters.get(id2);
        if (!c) {
          const iso = isoAt(a.place.lat, a.place.lng);
          c = { id: id2, cat: a.cat.k, place: a.place.name || (iso ? '' : a.place.full), lat: Math.round(a.place.lat * 100) / 100, lng: Math.round(a.place.lng * 100) / 100,
            iso, n: 0, tone: 0, first: a.at, last: a.at, langs: {}, hours: {}, arts: [] };
          clusters.set(id2, c);
        }
        if (c.arts.some(x => x.url === a.url)) continue;
        c.n++; added++;
        c.tone = Math.round(((c.tone * (c.n - 1)) + a.tone) / c.n * 10) / 10;
        if (a.at < c.first) c.first = a.at;
        if (a.at > c.last) c.last = a.at;
        c.langs[a.lang] = (c.langs[a.lang] || 0) + 1;
        // どの国の媒体が書いたか（わからなければ '?'）
        const from = outlets.iso(a.dom) || '?', local = !!c.iso && from === c.iso;
        (c.src ??= {})[from] = (c.src[from] || 0) + 1;
        const h = hourKey(a.at); c.hours[h] = (c.hours[h] || 0) + 1;
        if (!a.title) continue;
        const art = { title: a.title, url: a.url, dom: a.dom, lang: a.lang, at: a.at, from };
        if (c.arts.some(x => x.dom === a.dom)) continue;
        if (c.arts.length < MAX_ARTS) { c.arts.push(art); continue; }
        // 現地の媒体の記事を、少なくとも1件は残す
        const locals = c.arts.filter(x => x.from === c.iso);
        if (local && !locals.length) { c.arts[c.arts.indexOf([...c.arts].sort((p, q) => p.at.localeCompare(q.at))[0])] = art; continue; }
        // いっぱいなら、同じ言語が重なっている中でいちばん古い記事と入れ替える（言語の多様さを優先）
        const dup = c.arts.filter(x => local || locals.length !== 1 || x !== locals[0]).filter(x => c.arts.filter(y => y.lang === x.lang).length > 1 || x.lang === a.lang).sort((p, q) => p.at.localeCompare(q.at))[0];
        if (dup && (dup.lang !== a.lang || dup.at < a.at)) c.arts[c.arts.indexOf(dup)] = art;
      }
      done.add(id);
    }
  } catch (e) {
    errors.push(`${f.id}: ${e.message}`);
  }
}

// 24時間より古いものを落とし、記事の多い束から残す（言語が多いほど少し優先）
const catN = {}, landN = {};
const since = now - WINDOW_H * 3600e3, h0 = Math.floor(since / 3600e3);
const kept = [...clusters.values()].filter(c => new Date(c.last).getTime() >= since).map(c => {
  for (const h of Object.keys(c.hours)) if (+h < h0) delete c.hours[h];
  c.arts.sort((p, q) => q.at.localeCompare(p.at));
  return c;
}).filter(c => c.n >= 2 || c.arts.length)
  .sort((a, b) => b.n * (1 + 0.3 * (Object.keys(b.langs).length - 1)) - a.n * (1 + 0.3 * (Object.keys(a.langs).length - 1)))
  .filter(c => !c.iso || (landN[c.cat + c.iso] = (landN[c.cat + c.iso] || 0) + 1) <= PER_LAND)
  .filter(c => (catN[c.cat] = (catN[c.cat] || 0) + 1) <= PER_CAT)
  .slice(0, MAX_CLUSTERS);

const files = FEEDS.flatMap(f => [...done].filter(x => x.startsWith(f.id + ':')).sort().slice(-2 * BACK));
const ok = errors.length === 0 || added > 0;
await writeFile(new URL('news.json', DATA), JSON.stringify({
  source: 'GDELT Project（GKG 2.1：英語と65言語の機械翻訳）',
  sourceUrl: 'https://www.gdeltproject.org/',
  updatedAt: added > 0 ? checkedAt : (prev?.updatedAt || checkedAt),
  checkedAt,
  ok,
  errors: errors.slice(0, 5),
  windowHours: WINDOW_H,
  cats: CATS.map(({ k, ja, flow }) => ({ k, ja, flow })),
  files,
  count: kept.length,
  clusters: kept
}) + '\n');

let found = 0;
try { found = await outlets.lookup(); } catch (e) { console.error('Wikidata の照会に失敗（次の回で再試行）: ' + e.message); }
const os = await outlets.save(checkedAt);
console.log(`媒体: ${os.total}（新しく ${os.fresh}、国が不明 ${os.unknown}、Wikidata で判明 ${found}）`);
console.log(`GDELT: 記事 ${added} 件を追加（候補 ${rows} 件）、束 ${kept.length} 件${errors.length ? '、エラー ' + errors.length + ' 件' : ''}`);
if (errors.length) console.error(errors.join('\n'));
