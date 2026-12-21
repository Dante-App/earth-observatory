// GDACS（国連とEUの世界災害警報・調整システム）から最新の災害警報を集め、
// data/gdacs.json（警報の一覧）と data/status.json（最後に確かめた時刻）に書き出す。
// 登録・APIキー・課金は不要。Node 18 以上で、追加のパッケージなしに動く。
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const SOURCE = 'https://www.gdacs.org/gdacsapi/api/events/geteventlist/EVENTS4APP';
const DATA = new URL('../data/', import.meta.url);

const TYPES = { EQ: '地震', TC: '熱帯低気圧', FL: '洪水', VO: '火山', DR: '干ばつ', WF: '森林火災', TS: '津波' };
const ALERT = { Red: 3, Orange: 2, Green: 1 };

async function fetchJson(url, tries = 3) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'earth-observatory-collector' } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) {
      if (i >= tries) throw e;
      await new Promise(res => setTimeout(res, 5000 * i));
    }
  }
}

function toEvent(f) {
  const p = f.properties || {};
  const [lng, lat] = (f.geometry && f.geometry.coordinates) || [];
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;
  return {
    id: `${p.eventtype}-${p.eventid}`,
    type: p.eventtype,
    typeJa: TYPES[p.eventtype] || p.eventtype,
    alert: p.alertlevel || 'Green',
    name: p.name || p.eventname || '',
    country: p.country || '',
    iso3: p.iso3 || '',
    lat: Math.round(lat * 100) / 100,
    lng: Math.round(lng * 100) / 100,
    from: p.fromdate || '',
    to: p.todate || '',
    current: String(p.iscurrent) === 'true',
    severity: (p.severitydata && p.severitydata.severitytext) || '',
    url: (p.url && p.url.report) || ''
  };
}

const read = async name => {
  try { return JSON.parse(await readFile(new URL(name, DATA), 'utf8')); } catch { return null; }
};

const checkedAt = new Date().toISOString();
await mkdir(DATA, { recursive: true });
let status;
try {
  const json = await fetchJson(SOURCE);
  const events = (json.features || []).map(toEvent).filter(Boolean)
    .sort((a, b) => (ALERT[b.alert] || 0) - (ALERT[a.alert] || 0) || b.from.localeCompare(a.from));
  const prev = await read('gdacs.json');
  const changed = !prev || JSON.stringify(prev.events) !== JSON.stringify(events);
  if (changed) {
    await writeFile(new URL('gdacs.json', DATA), JSON.stringify({
      source: 'GDACS (Global Disaster Alert and Coordination System)',
      sourceUrl: 'https://www.gdacs.org/',
      updatedAt: checkedAt,
      count: events.length,
      events
    }, null, 1) + '\n');
  }
  status = { checkedAt, ok: true, changed, count: events.length, updatedAt: changed ? checkedAt : (prev && prev.updatedAt) };
  console.log(`GDACS: ${events.length} 件${changed ? '（更新あり）' : '（変化なし）'}`);
} catch (e) {
  const prev = await read('status.json');
  status = { checkedAt, ok: false, error: String(e.message || e), count: prev ? prev.count : 0, updatedAt: prev ? prev.updatedAt : null };
  console.error('GDACS の取得に失敗:', e);
}
await writeFile(new URL('status.json', DATA), JSON.stringify(status) + '\n');
