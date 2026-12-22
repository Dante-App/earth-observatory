// ReliefWeb（国連人道問題調整事務所 OCHA が運営する人道情報サイト）の RSS から、
// 新しい報告書（国連機関・NGO・各国政府の状況報告）と、進行中の災害の一覧を集め、
// data/reliefweb.json に書き出す。報告書は1回に20件しか届かないので、直近14日ぶんを貯めていく。
// ReliefWeb の API は事前の申請が要るため、申請不要の RSS を使っている。
// 登録・APIキー・課金は不要。Node 18 以上で、追加のパッケージなしに動く。
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const ROOT = new URL('../', import.meta.url);
const DATA = new URL('data/', ROOT);
const FEEDS = { reports: 'https://reliefweb.int/updates/rss.xml', disasters: 'https://reliefweb.int/disasters/rss.xml' };
const KEEP_DAYS = 14, MAX_REPORTS = 200, MAX_DISASTERS = 60;

async function getText(url, tries = 3) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'earth-observatory-collector' } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.text();
    } catch (e) {
      if (i >= tries) throw e;
      await new Promise(res => setTimeout(res, 4000 * i));
    }
  }
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const unent = s => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ENT[e.toLowerCase()] ?? m));
const tag = (s, t) => { const m = new RegExp(`<${t}>([\\s\\S]*?)</${t}>`).exec(s); return m ? unent(m[1]).trim() : ''; };

// 国名 → ISO3（countries.json の英語名と、ReliefWeb 独自の呼び方）
const geo = JSON.parse(await readFile(new URL('countries.json', ROOT), 'utf8'));
const ISO = {};
for (const f of geo.features) ISO[f.properties.en.toLowerCase()] = f.properties.iso;
Object.assign(ISO, {
  'occupied palestinian territory': 'PSE', 'syrian arab republic': 'SYR', "democratic people's republic of korea": 'PRK',
  'republic of korea': 'KOR', 'iran (islamic republic of)': 'IRN', 'venezuela (bolivarian republic of)': 'VEN',
  'bolivia (plurinational state of)': 'BOL', 'united republic of tanzania': 'TZA', 'democratic republic of the congo': 'COD',
  'congo': 'COG', "lao people's democratic republic (the)": 'LAO', "lao people's democratic republic": 'LAO',
  'viet nam': 'VNM', 'russian federation': 'RUS', 'türkiye': 'TUR', 'republic of moldova': 'MDA', 'czechia': 'CZE',
  "côte d'ivoire": 'CIV', 'myanmar': 'MMR', 'south sudan': 'SSD', 'central african republic': 'CAF', 'eswatini': 'SWZ',
  'united states of america': 'USA', 'united kingdom of great britain and northern ireland': 'GBR', 'north macedonia': 'MKD',
  'bosnia and herzegovina': 'BIH', 'timor-leste': 'TLS', 'dominican republic': 'DOM', 'equatorial guinea': 'GNQ',
  'solomon islands': 'SLB', 'micronesia (federated states of)': 'FSM', 'cabo verde': 'CPV', 'sao tome and principe': 'STP'
});
const isoOf = name => ISO[name.toLowerCase().trim()] || '';

function items(xml) {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m => {
    const it = m[1], desc = tag(it, 'description');
    const field = re => { const x = re.exec(desc); return x ? unent(x[1]).trim() : ''; };
    const countries = field(/class="tag country">(?:Affected )?[Cc]ountr(?:y|ies): ([^<]*)</).split(/\s*,\s*/).filter(Boolean);
    const glide = field(/class="tag glide">Glide: ([^<]*)</);
    return {
      title: tag(it, 'title').slice(0, 200),
      url: tag(it, 'link'),
      date: new Date(tag(it, 'pubDate')).toISOString(),
      countries,
      iso: [...new Set([...countries.map(isoOf), (/-([A-Z]{3})$/.exec(glide) || [])[1] || ''].filter(Boolean))],
      src: field(/class="tag source">Sources?: ([^<]*)</).slice(0, 120),
      glide
    };
  });
}

const read = async name => { try { return JSON.parse(await readFile(new URL(name, DATA), 'utf8')); } catch { return null; } };
const checkedAt = new Date().toISOString();
await mkdir(DATA, { recursive: true });
const prev = await read('reliefweb.json');
const errors = [];
let reports = prev?.reports || [], disasters = prev?.disasters || [];

try {
  const fresh = items(await getText(FEEDS.reports));
  const seen = new Set(fresh.map(x => x.url));
  const since = new Date(Date.now() - KEEP_DAYS * 864e5).toISOString();
  reports = [...fresh, ...reports.filter(x => !seen.has(x.url))].filter(x => x.date >= since)
    .sort((a, b) => b.date.localeCompare(a.date)).slice(0, MAX_REPORTS).map(({ glide, ...x }) => x);
} catch (e) { errors.push('reports: ' + e.message); }
try {
  const fresh = items(await getText(FEEDS.disasters));
  const seen = new Set(fresh.map(x => x.url));
  disasters = [...fresh, ...disasters.filter(x => !seen.has(x.url))]
    .sort((a, b) => b.date.localeCompare(a.date)).slice(0, MAX_DISASTERS).map(({ src, ...x }) => x);
} catch (e) { errors.push('disasters: ' + e.message); }

const changed = !prev || JSON.stringify(prev.reports) !== JSON.stringify(reports) || JSON.stringify(prev.disasters) !== JSON.stringify(disasters);
await writeFile(new URL('reliefweb.json', DATA), JSON.stringify({
  source: 'ReliefWeb（国連人道問題調整事務所 OCHA）',
  sourceUrl: 'https://reliefweb.int/',
  updatedAt: changed ? checkedAt : prev.updatedAt,
  checkedAt,
  ok: errors.length < 2,
  errors,
  reports,
  disasters
}, null, 0) + '\n');
console.log(`ReliefWeb: 報告書 ${reports.length} 件、災害 ${disasters.length} 件${changed ? '（更新あり）' : '（変化なし）'}${errors.length ? '、エラー: ' + errors.join(' / ') : ''}`);
