// 明細を読む・引き落としを拾う。画面から切り離してあり、scripts/check-hikiotoshi.mjs でも同じものを試す
export const nk = s => String(s ?? '').normalize('NFKC').replace(/[\u200b\ufeff]/g, '').trim();
const DAY = 864e5, MONTH = 30.44, days = (a, b) => Math.round((b - a) / DAY);
const mk = (y, m, d) => { const t = Date.UTC(y, m - 1, d), x = new Date(t); return y > 1988 && y < 2100 && x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? t : null; };
export const iso = t => new Date(t).toISOString().slice(0, 10);

export function parseDate(v, now = Date.now()) {
  const s = nk(v).replace(/\([日月火水木金土]\)/, '').replace(/\s+\d{1,2}:\d{2}(:\d{2})?$/, '').trim(); let m;
  if ((m = /^(\d{4})[\/\-.年]\s?(\d{1,2})[\/\-.月]\s?(\d{1,2})日?$/.exec(s))) return mk(+m[1], +m[2], +m[3]);
  if ((m = /^(20\d{2})(\d{2})(\d{2})$/.exec(s))) return mk(+m[1], +m[2], +m[3]);
  if ((m = /^(?:令和|R)\s?(\d{1,2}|元)[\/\-.年]\s?(\d{1,2})[\/\-.月]\s?(\d{1,2})日?$/i.exec(s))) return mk(2018 + (m[1] === '元' ? 1 : +m[1]), +m[2], +m[3]);
  if ((m = /^(\d{2})[\/\-.](\d{1,2})[\/\-.](\d{1,2})$/.exec(s)) || (m = /^([23]\d)([01]\d)([0-3]\d)$/.exec(s))) return mk(2000 + +m[1], +m[2], +m[3]);
  // 年がない日付は、今日より先にならない、いちばん近い年とみなす
  if ((m = /^(\d{1,2})[\/月](\d{1,2})日?$/.exec(s))) { const y = new Date(now).getUTCFullYear(), t = mk(y, +m[1], +m[2]); return t && t > now + DAY ? mk(y - 1, +m[1], +m[2]) : t; }
  return null;
}
export function parseYen(v) {
  let s = nk(v).replace(/[¥\\,\s円]/g, ''); if (!s) return null;
  const neg = /^[-−–▲△]|^\(.*\)$/.test(s); s = s.replace(/^[-−–▲△+]|[()]/g, '');
  return /^\d+(\.\d+)?$/.test(s) ? (neg ? -1 : 1) * Math.round(+s) : null;
}
export function decode(buf) {
  const b = new Uint8Array(buf);
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0x50 && b[1] === 0x4b) throw Error('Excel のファイルは読めません。Excel で開いて「CSV」で保存し直すか、表をコピーして貼り付けてください。');
  if (b[0] === 0x25 && b[1] === 0x50) throw Error('PDF は読めません。明細のページで「CSV」を選んで保存するか、文字をコピーして貼り付けてください。');
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('shift_jis').decode(b); }
}
export function parseTable(text) {
  text = text.replace(/^\ufeff/, ''); const head = text.slice(0, 5000), n = c => head.split(c).length, sep = n('\t') > n(',') ? '\t' : n(';') > n(',') * 2 ? ';' : ',';
  const out = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"' && !cur.trim()) { q = true; cur = ''; } else if (c === sep) { row.push(cur.trim()); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur.trim()); if (row.some(Boolean)) out.push(row); row = []; cur = ''; } else cur += c; }
  row.push(cur.trim()); if (row.some(Boolean)) out.push(row); return out;
}

// 見出しから、どの列が何かを当てる。先に書いたものを優先する
const H = {
  skip: /ID$|番号|区分|方法|回数|手数料|残高|差引|高\(|貸付\)高|メモ|ラベル|利用者|本人|備考|時刻|順番|繰越|通貨|レート|枝番|支払月|お支払い?開始/i,
  desc: [/摘要|内容|店名|商品名|利用先|詳細|支払先|取引名|ご利用場所|明細/],
  date: [/利用日/, /取引日|取扱日|操作日|年月日|日付/, /^日$|計上日|処理日/],
  in: [/入金|預入|お?預か?り|受入|貸方/],
  out: [/利用金額|利用額/, /出金|引き?出し?|払出|借方/, /支払い?金額|支払い?額|支払い?総額/],
  net: [/入出金額?(\(円\))?$/, /金額|^額$/],
};
function byHeader(row) {
  const h = row.map(nk), used = new Set(), pick = (rs, not) => { for (const r of rs) { const i = h.findIndex((x, j) => !used.has(j) && r.test(x) && !H.skip.test(x) && !(not && not.test(x))); if (i >= 0) { used.add(i); return i; } } return -1; };
  const y = h.findIndex(x => /日\(年\)$/.test(x)), ymd = y >= 0 && /日\(月\)$/.test(h[y + 1] || '') && /日\(日\)$/.test(h[y + 2] || '') ? [y, y + 1, y + 2] : null;
  const desc = h.flatMap((x, j) => H.desc[0].test(x) && !/ID$|番号|金額/i.test(x) ? [j] : []); desc.forEach(j => used.add(j)); ymd?.forEach(j => used.add(j));
  const date = ymd || pick(H.date), net0 = h.findIndex((x, j) => !used.has(j) && /入出金/.test(x) && !H.skip.test(x)); if (net0 >= 0) used.add(net0);
  let out = net0 >= 0 ? -1 : pick(H.out), inn = net0 >= 0 ? -1 : pick(H.in), net = net0; if (out < 0 && net < 0) net = pick([H.net[1]]);
  return (ymd || date >= 0) && (out >= 0 || net >= 0) && desc.length ? { date, desc, out, in: inn, net } : null;
}
function byBody(rows, now) {
  const w = Math.max(...rows.map(r => r.length)), R = rows.slice(0, 200), col = f => [...Array(w).keys()].map(j => R.filter(r => f(r[j] ?? '')).length);
  const D = col(v => parseDate(v, now) !== null), date = D.indexOf(Math.max(...D)); if (D[date] < Math.max(1, R.length * .4)) return null;
  const good = R.filter(r => parseDate(r[date] ?? '', now) !== null), score = j => new Set(good.map(r => nk(r[j])).filter(v => v && parseYen(v) === null && parseDate(v, now) === null)).size, T = [...Array(w).keys()].map(j => j === date ? 0 : score(j)), desc = T.indexOf(Math.max(...T)); if (!T[desc]) return null;
  const num = j => good.filter(r => parseYen(r[j]) !== null).length; let net = -1; for (let j = desc + 1; j < w && net < 0; j++) if (num(j) >= good.length * .5) net = j; for (let j = 0; j < desc && net < 0; j++) if (j !== date && num(j) >= good.length * .5) net = j;
  return net < 0 ? null : { date, desc: [desc], out: -1, in: -1, net };
}
export function guess(rows, now) { for (let i = 0; i < Math.min(rows.length, 40); i++) { const m = byHeader(rows[i]); if (m) return { ...m, head: i }; } const m = byBody(rows, now); return m && { ...m, head: -1 }; }

export function toTx(rows, map, now) {
  const tx = []; let skipped = 0; const body = rows.slice(map.head + 1), val = r => { const d = map.date; return Array.isArray(d) ? mk(+nk(r[d[0]]), +nk(r[d[1]]), +nk(r[d[2]])) : parseDate(r[d] ?? '', now); };
  const minus = map.net >= 0 && body.some(r => (parseYen(r[map.net]) ?? 0) < 0), nets = map.net >= 0 ? body.filter(r => val(r) !== null).map(r => parseYen(r[map.net]) ?? 0) : [];
  // 金額の列が1つだけのとき：マイナスが多ければ「マイナス＝出金」の口座、少なければ「プラス＝利用、マイナス＝返金」のカードとみなす
  const signed = minus && (map.signed ?? nets.filter(x => x < 0).length > nets.length * .3);
  for (const r of body) { const t = val(r), desc = [...new Set(map.desc.map(j => nk(r[j])).filter(Boolean))].join(' ').replace(/\s+/g, ' ');
    if (t === null) { skipped++; continue; }
    let a = map.net >= 0 ? parseYen(r[map.net]) : parseYen(r[map.out]); if (map.net >= 0 && signed && a !== null) a = -a; if (a === null && map.in >= 0) { const b = parseYen(r[map.in]); a = b === null ? null : -b; } if (a === 0 && map.in >= 0) a = -(parseYen(r[map.in]) ?? 0);
    if (a === null || !desc) { skipped++; continue; } tx.push({ t, desc, amt: a }); }
  return { tx, skipped };
}
// 表になっていない文字（画面からのコピー）：日付から次の日付までを1件とみなし、最初の金額を使う
export function fromText(text, now) {
  const tx = [], re = /(\d{4}[\/\-.年]\s?\d{1,2}[\/\-.月]\s?\d{1,2}日?|(?<![\d\/])\d{1,2}(?:\/|月)\d{1,2}日?(?![\d\/]))/g, s = text.normalize('NFKC'), ms = [...s.matchAll(re)].filter(m => parseDate(m[0], now) !== null && !/^\s*(分|~|から|まで)/.test(s.slice(m.index + m[0].length)));
  ms.forEach((m, i) => { const part = s.slice(m.index + m[0].length, ms[i + 1]?.index), a = /([-−▲+]?\s?[¥\\]?\s?\d{1,3}(?:,\d{3})+|[-−▲+]?\s?[¥\\]\s?\d+|[-−▲+]?\s?\d+)\s?円|([-−▲+]?\s?[¥\\]?\s?\d{1,3}(?:,\d{3})+|[-−▲+]?\s?[¥\\]\s?\d+)|(?<=\s)([-−▲+]?\d{2,7})(?=\s|$)/.exec(part); if (!a) return;
    const desc = nk((part.slice(0, a.index) + ' ' + (part.slice(0, a.index).trim() ? '' : part.slice(a.index + a[0].length).split('\n').find(x => x.trim() && parseYen(x) === null) || '')).replace(/\([日月火水木金土]\)/, '').replace(/\s+/g, ' ')), y = parseYen((a[1] ?? a[2] ?? a[3]).replace(/\s/g, '')); if (!desc || !y) return;
    tx.push({ t: parseDate(m[0], now), desc: desc.replace(/(お?(引出し?|支払い?|出金|入金|預入))$/, '').trim() || desc, amt: /入金|お?預入|振込入金|給与|\+/.test(part.slice(0, a.index + a[0].length)) ? -Math.abs(y) : Math.abs(y) }); });
  return { tx, skipped: 0 };
}
export function read(text, now = Date.now(), map) {
  const rows = parseTable(text), m = map || (rows.some(r => r.length > 2) ? guess(rows, now) : null); let r = m ? toTx(rows, m, now) : { tx: [], skipped: rows.length };
  if (!r.tx.length && !map) { const f = fromText(text, now); if (f.tx.length) return { ...f, rows, map: null, how: 'text' }; }
  return { ...r, rows, map: m, how: 'table' };
}

// ── 引き落としを拾う ──
const GEN = /口座振替|口座振込|口振|自動払込み?|自動引き?落と?し?|自払|引き?落と?し|振替|デビット|リヨウダイ|ご利用|代金|\b(VISA|JCB|MASTER)\b/g, ATM = /^(ATM|CD|現金|カ-ド|カード|お?引き?出し?|払出|出金|キャッシング)*(ATM)?$/;
const BILL = /口座振替|口振|自動払込|引落|引き落|自払|年会費|月会費|会費|月額|利用料|サブスク|SUBSCR/i;
export const KINDS = [['card', 'カードの支払い', /(クレジ|カ[ーｰ\-]ド|ニコス|オリコ|セゾン|セデイナ|セディナ|ジヤツクス|ジャックス|アメツクス|アメックス|AMEX|ミツイスミトモC|ラクテンC|ビユ[ーｰ\-]|(^|\s)JCB|ダイナ[ーｰ\-]ス|エポス|アプラス)/i],
  ['util', '電気・ガス・水道', /電力|電気|デンリヨク|デンリョク|デンキ|ガス|水道|スイドウ|エネルギ/i], ['tel', '電話・ネット', /ドコモ|DOCOMO|NTT|KDDI|(^|\W)AU(\W|$)|ソフトバンク|SOFTBANK|ワイモバ|UQ|モバイル(?!SUICA)|MOBILE|IIJ|MINEO|マイネオ|光回線|光電話|フレツツ|フレッツ|ヒカリ|NURO|BIGLOBE|ビツグロ|ニフテ|NIFTY|SO-?NET|プロバイダ|J:?COM|ジエイコム|インタ[ーｰ]ネット/i],
  ['sub', '動画・音楽・ネットのサービス', /NETFLIX|SPOTIFY|YOUTUBE|DISNEY|HULU|U-?NEXT|DAZN|ABEMA|WOWOW|APPLE|ICLOUD|GOOGLE|AMAZON\s?プライム|プライム会費|PRIME|KINDLE UNLIMITED|AUDIBLE|OPENAI|CHATGPT|CLAUDE|ANTHROPIC|MICROSOFT|ADOBE|DROPBOX|NOTION|CANVA|EVERNOTE|NINTENDO|PLAYSTATION|ニコニコ|クツクパツド|クックパッド|(^|\s)DMM|dアニメ|ダアニメ|サブスク|SUBSCR/i],
  ['ins', '保険', /保険|ホケン|生命|セイメイ|共済|キヨウサイ|キョウサイ|損保|ソンポ|アフラツク|アフラック|海上/i], ['home', '家賃・ローン', /家賃|ヤチン|賃料|管理費|ローン|ロ[ーｰ]ン|住宅|ジユウタク|UR都市/i], ['pub', '税・年金・受信料', /年金|ネンキン|税|ゼイ|NHK|エヌエイチケイ|市役所|区役所|国保|保育|給食/i],
  ['fee', '会費・習い事', /会費|カイヒ|ジム|フイツトネス|フィットネス|スポ[ーｰ]ツ|塾|ジユク|教室|スク[ーｰ]ル|ゼミ|新聞|シンブン/i]];
const kindOf = d => /年会費/.test(d) ? 'fee' : KINDS.find(k => k[2].test(d))?.[0] || 'etc';
export const keyOf = d => { const s = nk(d).toUpperCase().replace(/[ーｰ−–‐]/g, '-'), k = s.replace(GEN, ' ').replace(/\d+\s?-?\s?\d*\s?(月分?|ガツ(ブン)?|ネン|年度?|期)/g, ' ').replace(/[\d#*\/:()._,]+/g, ' ').replace(/\s+/g, ' ').trim(); return k || s; };
const PER = [1, 2, 3, 6, 12], TOL = { 1: 7, 2: 9, 3: 10, 6: 12, 12: 16 };
function rhythm(xs) { // 同じ間隔で続いているか
  if (xs.length < 2) return null; const g = xs.slice(1).map((x, i) => days(xs[i].t, x.t)), med = [...g].sort((a, b) => a - b)[g.length >> 1], p = PER.find(p => Math.abs(med - p * MONTH) <= TOL[p]); if (!p) return null;
  const ok = g.filter(d => { const k = Math.round(d / (p * MONTH)); return k >= 1 && k <= 3 && Math.abs(d - k * p * MONTH) <= TOL[p]; }).length; return ok === g.length || (g.length >= 5 && ok / g.length >= .8) ? { p, miss: g.length - ok } : null;
}
const spread = xs => { const v = xs.map(x => new Date(x.t).getUTCDate()); let best = 31; for (const c of v) best = Math.min(best, Math.max(...v.map(d => Math.min(Math.abs(d - c), 31 - Math.abs(d - c))))); return best; };
function series(key, xs, end) {
  const r = rhythm(xs), last = xs.at(-1), desc = last.desc, kind = kindOf(nk(desc)), bill = BILL.test(xs.map(x => nk(x.desc)).join(' ')), n = xs.length;
  if (!r) { if (n === 1 && /年会費/.test(nk(desc))) return { key, desc, kind, p: 12, sure: false, xs, fixed: true, once: true }; return null; }
  const am = xs.map(x => x.amt), cnt = {}; am.forEach(a => cnt[a] = (cnt[a] || 0) + 1); const steps = am.slice(1).filter((a, i) => a !== am[i]).length, fixed = steps <= Math.max(1, (n - 1) * .25), known = bill || kind !== 'etc', sp = spread(xs), ratio = Math.max(...am) / Math.min(...am);
  if (n === 2 && !(fixed && am[0] === am[1]) && !known) return null;
  if (!fixed && !known && (ratio > 6 || sp > 6)) return null;
  const sure = r.p === 12 ? n >= 2 && (known || (fixed && sp <= 3 && am[0] === am.at(-1))) : n >= 3 && (known || (fixed && sp <= 6) || (n >= 5 && sp <= 4));
  return { key, desc, kind, p: r.p, sure, xs, fixed };
}
export function detect(sources) {
  const seen = new Map(), all = [];
  for (const s of sources) { const mine = new Map(), end = Math.max(...s.tx.map(x => x.t)); // 期間が重なる明細を2つ入れても、同じ取引を2回数えない
    for (const x of s.tx) { const k = x.t + '|' + nk(x.desc) + '|' + x.amt, c = (mine.get(k) || 0) + 1; mine.set(k, c); if (c > (seen.get(k) || 0)) { seen.set(k, c); all.push({ ...x, src: s.id, end }); } } }
  const groups = new Map(); for (const x of all) if (x.amt > 0 && !ATM.test(nk(x.desc).toUpperCase().replace(/\s/g, ''))) { const k = keyOf(x.desc); groups.has(k) ? groups.get(k).push(x) : groups.set(k, [x]); }
  const ends = {}; for (const s of sources) ends[s.id] = Math.max(...s.tx.map(x => x.t));
  const out = [];
  for (const [key, xs0] of groups) { const xs = xs0.sort((a, b) => a.t - b.t || a.amt - b.amt), one = series(key, xs);
    if (one) { out.push(one); continue; }
    // 同じ相手から何種類も落ちるとき（Apple など）は、金額ごとに分けて見る
    const by = new Map(); xs.forEach(x => by.has(x.amt) ? by.get(x.amt).push(x) : by.set(x.amt, [x])); let parts = [], rest = [];
    for (const [a, ys] of by) { const s = ys.length >= 2 && series(key, ys); s ? parts.push(s) : rest.push(...ys); }
    parts.sort((a, b) => a.xs[0].t - b.xs[0].t);
    // 途中で値段が変わったもの：前のが終わった次の回から、別の金額で始まる
    for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) { const a = parts[i], b = parts[j], d = days(a.xs.at(-1).t, b.xs[0].t), q = b.xs[0].amt / a.xs.at(-1).amt; if (a.p === b.p && d > 0 && Math.abs(d - a.p * MONTH) <= TOL[a.p] && q > .5 && q < 2) { const m = series(key, [...a.xs, ...b.xs]); if (m) { parts[i] = m; parts.splice(j, 1); j = i; } } }
    if (rest.length >= 3) { const s = series(key, rest.sort((a, b) => a.t - b.t)); if (s) parts.push(s); }
    // よく行く店で、たまたま同じ金額が並んだだけのものを確かとは言わない
    const inPart = parts.reduce((n, p) => n + p.xs.length, 0); if (inPart < xs.length * .5) parts = parts.filter(p => p.kind !== 'etc' || p.xs.length >= 5).map(p => p.kind === 'etc' ? { ...p, sure: false } : p);
    parts.forEach(p => out.push(parts.length > 1 ? { ...p, split: true } : p)); }
  return out.map(s => finish(s, ends)).sort((a, b) => b.year - a.year);
}
function finish(s, ends) {
  const last = s.xs.at(-1), end = Math.max(...s.xs.map(x => ends[x.src] ?? x.t)), am = s.xs.map(x => x.amt), recent = am.slice(-Math.min(am.length, Math.max(1, Math.round(12 / s.p)))), per = s.fixed ? last.amt : Math.round(recent.reduce((a, b) => a + b, 0) / recent.length);
  const nx = new Date(last.t), want = new Date(Date.UTC(nx.getUTCFullYear(), nx.getUTCMonth() + s.p + 1, 0)).getUTCDate(), next = Date.UTC(nx.getUTCFullYear(), nx.getUTCMonth() + s.p, Math.min(nx.getUTCDate(), want));
  const ch = s.fixed ? s.xs.slice(1).map((x, i) => [s.xs[i].amt, x.amt, x.t]).filter(c => c[0] !== c[1]).at(-1) || null : null;
  return { id: s.key + (s.split ? '|' + s.p + '|' + last.amt : ''), name: nk(s.desc).replace(/^(口座振替|口振|自動払込み?|自払|自動引落|引落|振替|デビット)\s*[\d*]*\s*(?=\S)/, ''), raw: s.desc, kind: s.kind, p: s.p, sure: s.sure, fixed: s.fixed, once: !!s.once, amt: per, year: Math.round(per * 12 / s.p), last: last.t, next, stopped: next + (TOL[s.p] + 8) * DAY < end, change: ch, hist: s.xs.map(x => [x.t, x.amt]) };
}
