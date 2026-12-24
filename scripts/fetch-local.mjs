// 報道の一覧（GDELT）に現地の媒体が現れにくい国について、現地メディアの RSS（scripts/local-feeds.txt）を直接読み、
// 直近7日の見出しを国ごとに data/local.json に書き出す。
// 主題（食料・水など）は、英語・フランス語・スペイン語・ポルトガル語の見出しと要約に出てくる語で大まかに分ける。ほかの言語は分けない。
// 記事の本文や要約は保存しない（見出し・リンク・媒体名・言語・日時・主題だけ）。
// 登録・APIキー・課金は不要。Node 18 以上で、追加のパッケージなしに動く。
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { FEEDS } from './local-feeds.mjs';
import { openOutlets } from './outlets.mjs';

const DATA = new URL('../data/', import.meta.url);
const KEEP_DAYS = 7;      // 残す日数
const PER_LAND = 24;      // 国ごとに残す記事の数
const PER_DOM = 10;       // そのうち1つの媒体から残す数（投稿の多い媒体に偏らないように）
const FLOOR = 2;          // どの媒体からも、まずここまでは残す（投稿の少ない媒体が押し出されないように）
const PARALLEL = 12;      // 同時に読むサイトの数（1つのサイトには1回に1度だけ）
const SPAM = /\b(casinos?|1win|1xbet|mostbet|melbet|sportsbook|slot games?|bonus senza deposito|sin dep[oó]sito|free spins)\b/i;

// 主題の語。語の頭だけで比べる（drought → droughts）。\b はアクセント付きの文字で切れるため使わない
const W = s => new RegExp(`(?<![\\p{L}\\p{N}])(?:${s})`, 'giu');
const TOPICS = {
  food: W('food (?:security|insecurity|crisis|shortage|aid|price)|famine|hunger|malnutrition|harvest|crop failure|farmers|faim|famine|insécurité alimentaire|sécurité alimentaire|malnutrition|récolte|agriculteurs|vivres|hambre|desnutrici|seguridad alimentaria|cosecha|agricultores|fome|desnutriç|segurança alimentar|colheita|camponeses'),
  water: W('water (?:supply|shortage|crisis|woes|tank|access|scarcity|rationing)|drinking water|clean water|sanitation|drought|borehole|eau potable|pénurie d.eau|accès à l.eau|assainissement|sécheresse|forage|agua potable|escasez de agua|sequía|saneamiento|água potável|falta de água|seca prolongada|saneamento'),
  energy: W('power (?:outage|cut|supply|crisis)|blackout|load.?shedding|electricity|fuel (?:price|shortage|crisis|suppl)|diesel|solar power|électricité|délestage|carburant|pénurie de gaz|coupures? de courant|electricidad|apag[oó]n|combustible|eletricidade|electricidade|energia eléctrica|combustíve'),
  disaster: W('flood|cyclone|hurricane|earthquake|landslide|wildfire|severe storm|el ni[nñ]o|inondation|séisme|glissement de terrain|incendie|catastrophe naturelle|inundaci|terremoto|huracán|deslizamiento|cheias|inundaç|sismo|ciclone|deslizamento'),
  health: W('cholera|measles|malaria|mpox|ebola|outbreak|epidemic|epidemi|hospitals?(?![\\p{L}])|vaccin|dengue|hiv|health workers|choléra|rougeole|paludisme|épidémi|hôpital|sarampión|c[oó]lera|epidemia|hospitales|vacuna|malária|vacinaç|hospitais'),
  move: W('refugee|displaced|asylum|migrant|migration|deport(?:ed|ing|ation|ee|ad|aci)|repatriat|evacuat|réfugié|déplacés|asile|rapatri|expulsés|refugiad|desplazad|migraci|migraç|exiliad|deslocad|repatriad'),
  money: W('inflation|cost of living|unemploy|jobless|poverty|price hike|unpaid (?:salar|wage)|pension|imf|vie chère|chômage|pauvreté|hausse des prix|salaires? impayé|arriérés|fmi|inflaci|desempleo|pobreza|costo de vida|inflaç|desemprego|custo de vida|salários em atraso'),
  info: W('press freedom|censorship|journalist|internet shutdown|disinformation|misinformation|fake news|free speech|liberté de la presse|liberté d.expression|censure|désinformation|coupure d.internet|libertad de (?:prensa|expresión)|censura|periodista|desinformaci|liberdade de (?:imprensa|expressão)|jornalista|desinformaç'),
  block: W('blockade|sanctions|strike action|go on strike|on strike|border closure|protest|siege|grève|blocus|fermeture de la frontière|manifestation|huelga|bloqueo|sanciones|protesta|greve|bloqueio|sanções|cierre de frontera')
};
const TOPIC_LANGS = new Set(['eng', 'fra', 'spa', 'por']);
// 見出しに出てくる主題のうち、見出しと要約を合わせていちばん多く出てくるもの（要約だけに出てくる語では、見当違いが増えるため決めない）
function topicOf(title, text, lang) {
  if (!TOPIC_LANGS.has(lang)) return '';
  let best = '', n = 0;
  for (const [k, re] of Object.entries(TOPICS)) {
    const t = (title.match(re) || []).length, s = t * 2 + (text.match(re) || []).length;
    if (t && s > n) { best = k; n = s; }
  }
  return best;
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', laquo: '«', raquo: '»', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', hellip: '…' };
const unent = s => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
  if (e[0] !== '#') return ENT[e] ?? ENT[e.toLowerCase()] ?? m;
  const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1);
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
});
const raw = (s, t) => { const m = new RegExp(`<${t}(?:\\s[^>]*)?>([\\s\\S]*?)</${t}>`, 'i').exec(s); return m ? m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim() : ''; };
// 二重に書き換えられた文字（&amp;#8217; など）があるので2回戻し、タグを除く
const text = s => unent(unent(s)).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

// 1つの媒体が複数の言語で書くことがあるので、見出しの文字の種類が媒体の言語と違えば、文字のほうに合わせる
const SCRIPTS = [[/\p{Script=Arabic}/gu, 'ara'], [/\p{Script=Ethiopic}/gu, 'amh'], [/\p{Script=Khmer}/gu, 'khm'], [/\p{Script=Lao}/gu, 'lao']];
function langOf(title, f) {
  const all = (title.match(/\p{L}/gu) || []).length;
  for (const [re, l] of SCRIPTS) if ((title.match(re) || []).length > all / 2) return l === 'amh' && f.iso === 'ERI' ? 'tir' : l;
  return SCRIPTS.some(x => x[1] === f.lang) && (title.match(/\p{Script=Latin}/gu) || []).length > all / 2 ? 'eng' : f.lang;
}

function parse(xml, f, now) {
  const items = [...xml.matchAll(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi)].map(m => m[0]);
  if (!items.length) throw new Error('記事が見つかりません');
  const out = [];
  for (const it of items) {
    const title = text(raw(it, 'title')).slice(0, 160);
    let link = unent(raw(it, 'link'));
    if (!link) { const ls = [...it.matchAll(/<link\s[^>]*>/gi)].map(m => m[0]); const l = ls.find(x => /rel=["']alternate/i.test(x)) || ls.find(x => !/rel=/i.test(x)) || ''; link = unent((/href=["']([^"']+)/i.exec(l) || [])[1] || ''); }
    let u; try { u = new URL(link, f.url); } catch { continue; }
    // よそのサイトへのリンクや、賭け事の広告（乗っ取りのしるし）は載せない
    if (!/^https?:$/.test(u.protocol) || !(u.hostname === f.dom || u.hostname.endsWith('.' + f.dom)) || !title || SPAM.test(title)) continue;
    if (f.skip && [...it.matchAll(/<category[^>]*>([\s\S]*?)<\/category>/gi)].some(m => text(m[1].replace(/<!\[CDATA\[|\]\]>/g, "")) === f.skip)) continue;   // 世界の話題の欄は除く
    const t = Date.parse(raw(it, 'pubDate') || raw(it, 'published') || raw(it, 'dc:date') || raw(it, 'updated'));
    if (!t) continue;   // 日時のない記事は、新しいかどうかわからないので載せない
    if (t > now + 864e5) continue;
    const desc = text(raw(it, 'description') || raw(it, 'summary')).slice(0, 600);
    const lang = langOf(title, f), cat = topicOf(title, title + ' ' + desc, lang);
    out.push({ title, url: u.href, dom: f.dom, lang, at: new Date(Math.min(t, now)).toISOString(), ...(cat && { cat }) });
  }
  return out;
}

async function get(url) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'earth-observatory-collector', Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' }, signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.text();
    } catch (e) {
      if (i >= 2 || /HTTP 4/.test(e.message)) throw new Error(e.cause?.code || (e.name === 'TimeoutError' ? '時間切れ' : e.message));
      await new Promise(r => setTimeout(r, 3000));
    }
  }
}

const now = Date.now(), checkedAt = new Date(now).toISOString(), since = new Date(now - KEEP_DAYS * 864e5).toISOString();
let prev = null;
try { prev = JSON.parse(await readFile(new URL('local.json', DATA), 'utf8')); } catch (e) { if (e.code !== 'ENOENT') console.error('前回の local.json を読めません: ' + e.message); }
await mkdir(DATA, { recursive: true });
const before = Object.fromEntries((prev?.feeds || []).map(f => [f.dom, f]));
const known = new Set(FEEDS.map(f => f.iso + f.dom));
const arts = new Map();   // 国 → URL → 記事
for (const [iso, xs] of Object.entries(prev?.countries || {})) for (const a of xs) if (known.has(iso + a.dom)) (arts.has(iso) ? arts : arts.set(iso, new Map())).get(iso).set(a.url, a);

const got = [], state = [], queue = [...FEEDS];
await Promise.all(Array.from({ length: PARALLEL }, async () => {
  for (let f; (f = queue.shift());) {
    const s = { iso: f.iso, dom: f.dom, lang: f.lang, kind: f.kind, ok: true, okAt: before[f.dom]?.okAt || '', last: before[f.dom]?.last || '' };
    state.push(s);
    try {
      const xs = parse(await get(f.url), f, now);
      s.okAt = checkedAt;
      const m = arts.get(f.iso) || arts.set(f.iso, new Map()).get(f.iso);
      for (const a of xs) { if (a.at > s.last) s.last = a.at; m.set(a.url, a); }
      if (f.kind !== 'x') got.push(...xs);
    } catch (e) { s.ok = false; s.error = e.message.slice(0, 80); }
  }
}));

const countries = {};
for (const iso of [...new Set(FEEDS.map(f => f.iso))].sort()) {
  const per = {}, titles = new Set(), first = new Set();
  countries[iso] = [...(arts.get(iso)?.values() || [])].filter(a => a.at >= since)
    .sort((a, b) => !!b.cat - !!a.cat || (a.at < b.at ? 1 : a.at > b.at ? -1 : a.url < b.url ? -1 : 1))   // 主題のわかる記事を先に残す
    .filter(a => { const k = a.dom + a.title; if (titles.has(k)) return false; titles.add(k); per[a.dom] = (per[a.dom] || 0) + 1; if (per[a.dom] <= FLOOR) first.add(a.url); return per[a.dom] <= PER_DOM; })
    .sort((a, b) => first.has(b.url) - first.has(a.url))   // 並びは保ったまま、媒体ごとの FLOOR 件を前に出す
    .slice(0, PER_LAND).sort((a, b) => a.at < b.at ? 1 : -1);
}
const had = new Set(Object.values(prev?.countries || {}).flat().map(a => a.url));
const added = Object.values(countries).flat().filter(a => !had.has(a.url)).length;
const order = new Map(FEEDS.map((f, i) => [f.dom, i]));
state.sort((a, b) => order.get(a.dom) - order.get(b.dom));
const bad = state.filter(s => !s.ok);
await writeFile(new URL('local.json', DATA), JSON.stringify({
  source: '各国の現地メディアの RSS', updatedAt: added ? checkedAt : (prev?.updatedAt || checkedAt), checkedAt, ok: bad.length < state.length,
  windowDays: KEEP_DAYS, feeds: state, countries
}) + '\n');

// 読めた媒体を、現地メディアの一覧にも加える
const outlets = await openOutlets();
for (const a of got) if (a.at >= since) outlets.see(a.dom, a.lang, a.at, !!a.cat);
await outlets.save(checkedAt);

const n = Object.values(countries);
console.log(`現地のRSS: ${state.length - bad.length}／${state.length} 媒体を読み、新しく載せた記事 ${added} 件。記事のある国 ${n.filter(x => x.length).length}／${n.length}、残した記事 ${n.reduce((s, x) => s + x.length, 0)} 件（主題あり ${n.flat().filter(a => a.cat).length} 件）`);
if (bad.length) console.error('読めなかった媒体: ' + bad.map(s => `${s.dom}（${s.error}）`).join('、'));
