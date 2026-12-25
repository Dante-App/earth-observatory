// 手続き一覧（tools/after-death.json）の形と、出典のページ・法律の名前を確かめる。使い方: node scripts/check-after-death.mjs [--offline]
import { readFile } from 'node:fs/promises';
const j = JSON.parse(await readFile(new URL('../tools/after-death.json', import.meta.url), 'utf8')), err = [], warn = [], Q = Object.fromEntries(j.questions.map(q => [q.id, q])), ids = new Set();
for (const x of j.items) { if (ids.has(x.id)) err.push(x.id + ' が2回ある'); ids.add(x.id);
  for (const k of ['title', 'limit', 'where']) if (!x[k]) err.push(`${x.id}.${k} が空`);
  if (x.when ? !(x.when[0] > 0 && 'dm'.includes(x.when[1]) && ['know', 'death'].includes(x.when[2])) : !(x.order >= 0)) err.push(x.id + ': 期限か順番がない');
  if (x.when && !x.src.length) err.push(x.id + ': 期限には出典が要る');
  for (const [k, v] of Object.entries(x.if || {})) { if (!Q[k]) err.push(`${x.id}: 知らない質問 ${k}`); else if (Q[k].type === 'pick') for (const o of [v].flat()) if (!Q[k].opt.some(p => p[0] === o)) err.push(`${x.id}: 知らない選択肢 ${o}`); } }
for (const q of j.questions) if (!j.items.some(x => x.if && q.id in x.if)) err.push('どの手続きにもつながらない質問 ' + q.id);
if (!process.argv.includes('--offline')) await Promise.all([...new Map(j.items.flatMap(x => x.src).map(s => [s[0], s])).values()].map(async ([u, n]) => { try {
  const l = u.match(/laws\.e-gov\.go\.jp\/law\/(\w+)/);
  if (l) { const d = await (await fetch(`https://laws.e-gov.go.jp/api/2/laws?law_id=${l[1]}`, { signal: AbortSignal.timeout(30000) })).json(), t = d.laws?.[0]?.revision_info?.law_title || '', a = n.split(' ')[0]; if (!t) err.push('法律が見つからない ' + u); else if (t !== a) (err).push(`法律の名前を確かめる：${a} ／ ${t}`); return; }
  const r = await fetch(u, { headers: { 'user-agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(30000) }); r.body?.cancel(); if ([404, 410].includes(r.status)) err.push('ページがない ' + u); else if (!r.ok) warn.push(`機械では開けない（${r.status}）${u}`); } catch (e) { warn.push('つながらない ' + u); } }));
if (warn.length) console.log('手で確かめる所:\n- ' + warn.join('\n- '));
if (err.length) { console.error('直す所:\n- ' + err.join('\n- ')); process.exit(1); }
console.log(`手続き ${j.items.length} 件：問題なし（確かめた日 ${j.checkedAt}）`);
