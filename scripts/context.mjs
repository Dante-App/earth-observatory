// 日ごとの記録（data/history/日付.json）を作る。集めた記事は7日ほどで画面から消えるので、国ごとの要約と数を残し、あとで変化や見通しを確かめる材料にする。
// 使い方: node scripts/context.mjs list [国の数=45]     … 国ごとに見出しを並べる（AI が読んで要約する）
//         node scripts/context.mjs url 記号…            … 一覧の #記号 の URL を出す
//         node scripts/context.mjs add 一時フォルダ/day.json … 形を確かめて保存する。数は AI ではなく、このスクリプトが数える
// 書き方は docs/context-guide.md。
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
const DATA = new URL('../data/', import.meta.url), DIR = new URL('history/', DATA);
const read = async (f, base = DATA) => { try { return JSON.parse(await readFile(new URL(f, base), 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };
const [news, local, relief, gdacs] = await Promise.all(['news.json', 'local.json', 'reliefweb.json', 'gdacs.json'].map(f => read(f)));
if (!news || !local || !relief || !gdacs) { console.error('data/ のファイルがそろっていません'); process.exit(1); }
const days = ((await readdir(DIR).catch(() => []))).filter(f => /^\d{4}-\d\d-\d\d\.json$/.test(f)).sort();
const today = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);   // 日本時間の日付
const prevFile = days.filter(f => f < today + '.json').at(-1), prev = prevFile && await read(prevFile, DIR);
const since = new Date(Date.now() - 864e5).toISOString();
const kind = Object.fromEntries(local.feeds.map(f => [f.dom, { s: '・国営', x: '・国外発信の可能性' }[f.kind] || '']));
const catJa = Object.fromEntries(news.cats.map(k => [k.k, k.ja]));

// 記事を短い記号で呼べるようにする（長い URL を写し間違えないため）
const sign = u => createHash('sha1').update(u).digest('hex').slice(0, 7);
const urls = new Map([...news.clusters.flatMap(c => c.arts), ...Object.values(local.countries).flat(), ...relief.reports, ...gdacs.events].map(a => [sign(a.url), a.url]));

// 国ごとにまとめる
const lands = new Map();
const land = iso => lands.get(iso) || lands.set(iso, { iso, n: 0, clusters: [], local: [], relief: [], alerts: [] }).get(iso);
for (const c of news.clusters) if (c.iso) { const l = land(c.iso); l.n += c.n; l.clusters.push(c); }
for (const [iso, xs] of Object.entries(local.countries)) { const ys = xs.filter(a => a.at >= since || a.cat); if (ys.length) land(iso).local.push(...ys); }
for (const r of relief.reports) if (r.date >= since) for (const i of r.iso.slice(0, 3)) land(i).relief.push(r);
for (const e of gdacs.events) if (e.alert !== 'Green' && e.iso3) land(e.iso3).alerts.push(e);

if (process.argv[2] === 'list') {
  const max = Math.max(1, Number(process.argv[3]) || 45);
  const all = [...lands.values()];
  // 報道の量だけで選ぶと大きな国に偏るので、報道の多い国・人道機関の報告がある国・現地の RSS だけに出る国から順番に取る
  const lists = [all.filter(l => l.clusters.length).sort((a, b) => b.n - a.n), all.filter(l => l.relief.length).sort((a, b) => b.relief.length - a.relief.length),
    all.filter(l => l.local.length).sort((a, b) => b.local.filter(x => x.cat).length - a.local.filter(x => x.cat).length)];
  const out = new Set();
  for (let i = 0; out.size < max && lists.some(l => l[i]); i++) for (const l of lists) if (l[i] && out.size < max) out.add(l[i]);
  console.log(`# ${today} の材料：${out.size} か国（材料のある国は ${all.length}）${prev ? `／前の記録は ${prev.day}` : '／前の記録はない'}`);
  for (const l of out) {
    console.log(`\n[${l.iso}] 報道 ${l.n} 件`);
    const p = prev?.lands.find(x => x.iso === l.iso); if (p) console.log(`  前の記録：${p.what}`);
    for (const c of l.clusters.slice(0, 4)) for (const a of [...c.arts].sort((a, b) => (b.from === l.iso) - (a.from === l.iso)).slice(0, 3)) console.log(`- ${catJa[c.cat] || c.cat}(${a.lang}${a.from === l.iso ? '・現地' : ''}) ${(a.title || a.dom).slice(0, 130)} #${sign(a.url)}`);
    for (const a of [...l.local].sort((a, b) => !!b.cat - !!a.cat).slice(0, 5)) console.log(`- RSS${a.cat ? '・' + catJa[a.cat] : ''}(${a.lang}${kind[a.dom] || ''}) ${a.title.slice(0, 130)} #${sign(a.url)}`);
    for (const r of l.relief.slice(0, 3)) console.log(`- 報告(${r.src.slice(0, 40)}) ${r.title.slice(0, 130)} #${sign(r.url)}`);
    for (const e of l.alerts.slice(0, 2)) console.log(`- 警報 ${e.typeJa}・${e.alert} ${e.severity} #${sign(e.url)}`);
  }
} else if (process.argv[2] === 'url') {
  for (const k of process.argv.slice(3)) console.log(k, urls.get(k.replace('#', '')) || '見つからない');
} else if (process.argv[2] === 'add' && process.argv[3]) {
  const run = JSON.parse(await readFile(process.argv[3], 'utf8')), err = [];
  const CHANGE = ['新しい', '悪化', '改善', '続いている', 'わからない'], BASIS = ['見出し', '本文'], FLOWS = ['ヒト', 'モノ', 'カネ', '情報'];
  const str = (v, n, w) => { if (typeof v !== 'string' || !v.trim() || v.length > n) err.push(`${w}: 1〜${n}文字で書く`); };
  if (!Date.parse(run.at)) err.push('at: 日時がない');
  str(run.model, 60, 'model'); str(run.world, 500, 'world');
  if (!Array.isArray(run.lands) || !run.lands.length) err.push('lands: 国がない');
  const seen = new Set();
  for (const [i, x] of (run.lands || []).entries()) {
    const w = `lands[${i}] ${x.iso}`;
    if (!/^[A-Z]{3}$/.test(x.iso || '')) err.push(`${w}: iso は3文字`);
    if (seen.has(x.iso)) err.push(`${w}: 同じ国が2回ある`); seen.add(x.iso);
    str(x.place, 40, w + '.place'); str(x.what, 220, w + '.what');
    if (!CHANGE.includes(x.change)) err.push(`${w}.change: ${CHANGE.join('・')}`);
    if (!BASIS.includes(x.basis)) err.push(`${w}.basis: ${BASIS.join('・')}`);
    if (!Array.isArray(x.flows) || x.flows.some(f => !FLOWS.includes(f))) err.push(`${w}.flows: ${FLOWS.join('・')}（なければ空）`);
    if (!Array.isArray(x.refs) || !x.refs.length || x.refs.length > 4) err.push(`${w}.refs: 1〜4本`);
    else x.refs = x.refs.map(k => urls.get(String(k).replace('#', '')) || (err.push(`${w}.refs: 一覧にない記号 ${k}`), k));
  }
  if (!Array.isArray(run.unseen) || !run.unseen.length) err.push('unseen: 見えていないことを1つ以上書く'); else run.unseen.forEach((s, i) => str(s, 200, `unseen[${i}]`));
  if (err.length) { console.error('保存していません。直す所:\n- ' + err.join('\n- ')); process.exit(1); }
  const count = xs => Object.fromEntries(Object.entries(xs.reduce((m, k) => (m[k] = (m[k] || 0) + 1, m), {})).sort((a, b) => b[1] - a[1]));
  const cats = {}, byLand = {}, langs = {};
  for (const c of news.clusters) {
    const k = cats[c.cat] ??= { n: 0, tone: 0 }; k.n += c.n; k.tone += c.tone * c.n;
    if (c.iso) (byLand[c.iso] ??= {})[c.cat] = (byLand[c.iso][c.cat] || 0) + c.n;
    for (const [l, n] of Object.entries(c.langs)) langs[l] = (langs[l] || 0) + n;
  }
  for (const k of Object.values(cats)) k.tone = +(k.tone / k.n).toFixed(2);
  const day = {
    day: today, at: run.at, model: run.model, world: run.world, lands: run.lands.map(({ iso, place, what, change, flows, basis, refs }) => ({ iso, place, what, change, flows, basis, refs })), unseen: run.unseen,
    numbers: {
      newsAt: news.checkedAt, windowHours: news.windowHours, cats, byLand, langs: Object.fromEntries(Object.entries(langs).sort((a, b) => b[1] - a[1])),
      alerts: count(gdacs.events.map(e => e.type + '|' + e.alert)), reports: count(relief.reports.filter(r => r.date >= since).flatMap(r => r.iso)),
      feeds: { ok: local.feeds.filter(f => f.ok).length, all: local.feeds.length, failed: local.feeds.filter(f => !f.ok).map(f => f.dom) }
    }
  };
  await mkdir(DIR, { recursive: true });
  await writeFile(new URL(today + '.json', DIR), JSON.stringify(day) + '\n');
  await writeFile(new URL('index.json', DIR), JSON.stringify({ days: [...new Set([...days.map(f => f.slice(0, 10)), today])].sort() }) + '\n');
  console.log(`${today} の記録を保存：${day.lands.length} か国、要約の根拠 ${day.lands.reduce((s, x) => s + x.refs.length, 0)} 本`);
} else { console.error('使い方: node scripts/context.mjs list [国の数] ／ node scripts/context.mjs add ファイル'); process.exit(1); }
