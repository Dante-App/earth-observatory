// scripts/local-feeds.txt（現地メディアの RSS の一覧）を読む。fetch-local.mjs と outlets.mjs から使う。
import { readFile } from 'node:fs/promises';
export const FEEDS = (await readFile(new URL('./local-feeds.txt', import.meta.url), 'utf8')).split('\n')
  .map(l => l.trim()).filter(l => l && l[0] !== '#').map(l => { const [iso, dom, lang, kind, url, skip] = l.split(/\s+/); return { iso, dom, lang, kind: kind === '-' ? '' : kind, url, skip }; });
