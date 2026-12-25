// 商品・サービスの違い（data/gaps.json）の形と、出典のページが開けるかを確かめる。使い方: node scripts/check-gaps.mjs [--offline]
import { readFile } from 'node:fs/promises';
const rd = async f => JSON.parse(await readFile(new URL('../data/' + f, import.meta.url), 'utf8')), j = await rd('gaps.json'), N = await rd('nations.json'), err = [], warn = [];
const ST = ['ある', '一部だけ', 'ない', 'これから'], CK = ['法律・制度', '習慣・考え方', 'お金・採算', '設備・技術', '地理・災害', '業界のしくみ'], SURE = ['資料あり', 'よく言われる説', '推測'], DG = ['電子空間だけで解ける', '一部は解ける', '現物や制度が要る'];
const one = (v, l, w) => { if (!l.includes(v)) err.push(`${w}: ${l.join('・')} のどれか（${v}）`); }, str = (v, w) => { if (typeof v !== 'string' || !v.trim()) err.push(w + ' が空'); }, ids = new Set();
for (const x of j.items) { if (ids.has(x.id)) err.push(x.id + ' が2回ある'); ids.add(x.id);
  for (const k of ['title', 'field', 'what']) str(x[k], x.id + '.' + k); one(x.kind, ['商品', 'サービス'], x.id + '.kind');
  if (!Object.values(x.status).some(s => s.v === 'ある' || s.v === '一部だけ')) err.push(x.id + ': ある国が1つもない');
  for (const [i, s] of Object.entries(x.status)) { if (!N[i]) err.push(x.id + ': 知らない国 ' + i); one(s.v, ST, x.id + '.' + i); if (s.v !== 'ある') str(s.note, `${x.id}.${i}（ある以外は説明が要る）`); }
  if (!x.sources.length || !x.causes.length) err.push(x.id + ': 出典と要因は1つ以上');
  for (const c of x.causes) { one(c.kind, CK, x.id + '.causes'); one(c.sure, SURE, x.id + '.causes'); str(c.text, x.id + '.causes'); if (c.sure === '資料あり' && !x.sources[c.src]) err.push(x.id + ': 「資料あり」には出典の番号が要る：' + c.text); }
  for (const k of ['idea', 'first', 'wall']) str(x.seed[k], x.id + '.seed.' + k); one(x.seed.digital, DG, x.id + '.seed.digital');
  for (const s of x.sources) if (!/^https:\/\/\S+$/.test(s.url) || typeof s.read !== 'boolean') err.push(x.id + ': 出典の形がおかしい ' + s.url); }
if (!process.argv.includes('--offline')) await Promise.all(j.items.flatMap(x => x.sources.map(async s => { try { const r = await fetch(s.url, { headers: { 'user-agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(30000) }); r.body?.cancel(); if ([404, 410].includes(r.status)) err.push(`${x.id}: ページがない ${s.url}`); else if (!r.ok) warn.push(`${x.id}: 機械では開けない（${r.status}）${s.url}`); } catch (e) { warn.push(`${x.id}: つながらない ${s.url}`); } })));
if (warn.length) console.log('手で開いて確かめる所:\n- ' + warn.join('\n- '));
if (err.length) { console.error('直す所:\n- ' + err.join('\n- ')); process.exit(1); }
console.log(`商品・サービスの違い ${j.items.length} 件：形は問題なし`);
