// 1回ぶんの分析（JSON）を確かめて data/analysis.json に足す。形が崩れていたら何も書かずに終わる。
// 使い方: node scripts/add-analysis.mjs 分析.json
// 形は docs/analysis-guide.md を参照。
import { readFile, writeFile } from 'node:fs/promises';
const OUT = new URL('../data/analysis.json', import.meta.url);
const KEEP_ITEMS = 90, KEEP_RUNS = 30;
const FLOWS = ['ヒト', 'モノ', 'カネ', '情報'];
const NEEDS = ['物質の過剰', '物質の不足', '情報の過剰', '情報の不足'];
const CATS = { 構造: ['制度', '文化', '地理'], 資源: ['食糧', '水', 'エネルギー', '資本', '人的資本'] };
const WALLS = ['構造・資源の壁', '心と文脈の壁', '利害の壁'];
const VERDICTS = ['滞り', '滞りではない', '判断できない'];
const file = process.argv[2];
if (!file) { console.error('使い方: node scripts/add-analysis.mjs 分析.json'); process.exit(1); }
const run = JSON.parse(await readFile(file, 'utf8'));
const errs = [];
const str = (v, at) => { if (typeof v !== 'string' || !v.trim()) errs.push(`${at} が空です`); };
const url = (v, at) => { try { if (!/^https?:$/.test(new URL(v).protocol)) throw 0; } catch { errs.push(`${at} が URL ではありません: ${v}`); } };
const one = (v, list, at) => { if (!list.includes(v)) errs.push(`${at} は ${list.join('・')} のどれかにしてください: ${v}`); };
const arr = (v, at, min = 1) => { if (!Array.isArray(v) || v.length < min) { errs.push(`${at} が ${min} 件以上必要です`); return []; } return v; };

if (Number.isNaN(Date.parse(run.at))) errs.push('at が日時ではありません');
arr(run.judged, 'judged').forEach((j, i) => { const at = `judged[${i}]`; arr(j.clusterIds, at + '.clusterIds'); str(j.title, at + '.title'); one(j.verdict, VERDICTS, at + '.verdict'); str(j.why, at + '.why'); });
arr(run.items, 'items').forEach((x, i) => {
  const at = `items[${i}]`;
  for (const k of ['id', 'title', 'place', 'summary', 'stuck', 'why', 'confidence', 'next']) str(x[k], `${at}.${k}`);
  arr(x.clusterIds, at + '.clusterIds');
  if (!(Math.abs(x.lat) <= 90 && Math.abs(x.lng) <= 180)) errs.push(`${at} の緯度・経度がおかしいです`);
  arr(x.flows, at + '.flows').forEach(f => one(f, FLOWS, at + '.flows'));
  one(x.need, NEEDS, at + '.need'); one(x.wall, WALLS, at + '.wall');
  const [l, c] = String(x.cause).split('：'); if (!CATS[l]?.includes(c)) errs.push(`${at}.cause は「構造：制度」のような形にしてください: ${x.cause}`);
  arr(x.context, at + '.context', 2).forEach((c, k) => { str(c.when, `${at}.context[${k}].when`); str(c.what, `${at}.context[${k}].what`); url(c.url, `${at}.context[${k}].url`); });
  arr(x.voices, at + '.voices').forEach((c, k) => { str(c.who, `${at}.voices[${k}].who`); str(c.says, `${at}.voices[${k}].says`); url(c.url, `${at}.voices[${k}].url`); });
  arr(x.frames, at + '.frames').forEach((c, k) => { str(c.name, `${at}.frames[${k}].name`); str(c.how, `${at}.frames[${k}].how`); });
  // 手がかりに url がないものは、画面で「一般的な知識」と表示する
  arr(x.leads, at + '.leads').forEach((c, k) => { one(c.kind, ['資源', '道具', '情報'], `${at}.leads[${k}].kind`); str(c.name, `${at}.leads[${k}].name`); str(c.how, `${at}.leads[${k}].how`); if (c.url) url(c.url, `${at}.leads[${k}].url`); });
  const e = x.equation || {};
  if (e.applies === true) { for (const k of ['formula', 'reading', 'limits', 'story']) str(e[k], `${at}.equation.${k}`); arr(e.vars, at + '.equation.vars').forEach((v, k) => { str(v.s, `${at}.equation.vars[${k}].s`); str(v.d, `${at}.equation.vars[${k}].d`); if (v.url) url(v.url, `${at}.equation.vars[${k}].url`); }); }
  else if (e.applies === false) str(e.why, `${at}.equation.why`);
  else errs.push(`${at}.equation.applies を true か false にしてください`);
});
if (errs.length) { console.error('分析の形に直すところがあります（何も書いていません）:\n- ' + errs.join('\n- ')); process.exit(1); }

let prev = { items: [], runs: [] };
try { prev = JSON.parse(await readFile(OUT, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
const ids = new Set(run.items.map(x => x.id));
const items = [...run.items.map(x => ({ ...x, at: run.at })), ...prev.items.filter(x => !ids.has(x.id))].slice(0, KEEP_ITEMS);
const runs = [{ at: run.at, model: run.model || '', judged: run.judged, itemIds: [...ids] }, ...prev.runs.filter(r => r.at !== run.at)].slice(0, KEEP_RUNS);
await writeFile(OUT, JSON.stringify({ updatedAt: run.at, items, runs }) + '\n');
console.log(`分析: 判定 ${run.judged.length} 件、深掘り ${run.items.length} 件を追加（合計 ${items.length} 件）`);
