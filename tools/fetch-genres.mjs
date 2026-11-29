// 更新公开艺人词典。唯一输入是固定通用样本表，脚本不接受或打开 Spotify 导出文件。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';

const run = promisify(execFile);
const here = path.dirname(fileURLToPath(import.meta.url));
const cache = path.resolve(here, '../build/genre-cache');
fs.mkdirSync(cache, { recursive: true });
const roster = fs.readFileSync(path.join(here, 'genre-roster.txt'), 'utf8')
  .split(/\r?\n/).map(s => s.trim()).filter(s => s && !s.startsWith('#')).map(s => s.split('|'));
const articleUrl = title => 'https://en.wikipedia.org/wiki/' + title.replaceAll(' ', '_');
const articles = new Map(roster.map(([page, ...aliases]) => [articleUrl(page), aliases]));
const pages = [...articles.keys()];
const items = new Map();
const styles = new Map();
const chunkSize = 30;
for (let start = 0; start < pages.length; start += chunkSize) {
  const batch = pages.slice(start, start + chunkSize);
  const uris = batch.map(url => '<' + url + '>').join(' ');
  const query = `SELECT DISTINCT ?page ?artist ?style ?en ?zh ?cn ?ja ?ko ?styleEn ?styleZh WHERE {
    VALUES ?page { ${uris} }
    ?page schema:about ?artist . ?artist wdt:P136 ?style .
    ?style rdfs:label ?styleEn . FILTER(LANG(?styleEn)="en")
    OPTIONAL { ?style rdfs:label ?styleZh . FILTER(LANG(?styleZh)="zh-hans") }
    OPTIONAL { ?artist rdfs:label ?en . FILTER(LANG(?en)="en") }
    OPTIONAL { ?artist rdfs:label ?zh . FILTER(LANG(?zh)="zh") }
    OPTIONAL { ?artist rdfs:label ?cn . FILTER(LANG(?cn)="zh-hans") }
    OPTIONAL { ?artist rdfs:label ?ja . FILTER(LANG(?ja)="ja") }
    OPTIONAL { ?artist rdfs:label ?ko . FILTER(LANG(?ko)="ko") }
  }`;
  const digest = createHash('sha256').update(query).digest('hex').slice(0, 16);
  const output = path.join(cache, digest + '.json');
  if (!fs.existsSync(output)) {
    const url = new URL('https://query.wikidata.org/sparql');
    url.searchParams.set('format', 'json');
    url.searchParams.set('query', query);
    const { stdout } = await run((process.platform === 'win32' ? 'curl.exe' : 'curl'), ['-fLsS', '--compressed', '--max-time', '60',
      '--retry', '2', '--retry-delay', '2', '-A', 'ListenLens/1.0 (educational offline music metadata)',
      url.href], { encoding: 'utf8', maxBuffer: 6 * 1024 * 1024 });
    const json = JSON.parse(stdout);
    if (!Array.isArray(json.results?.bindings)) throw Error('Invalid SPARQL result');
    fs.writeFileSync(output, stdout);
  }
  const bindings = JSON.parse(fs.readFileSync(output, 'utf8')).results.bindings;
  for (const row of bindings) {
    const id = row.artist.value.split('/').at(-1);
    const style = row.style.value.split('/').at(-1);
    const title = row.page.value.slice('https://en.wikipedia.org/wiki/'.length).replaceAll('_', ' ');
    const artist = items.get(id) || { id, names: new Set(), styleIds: new Set() };
    const names = [row.en?.value, row.zh?.value, row.cn?.value, row.ja?.value, row.ko?.value, title,
      ...(articles.get(row.page.value) || [])];
    names.filter(Boolean).forEach(s => artist.names.add(s));
    artist.styleIds.add(style);
    items.set(id, artist);
    styles.set(style, [row.styleEn.value, row.styleZh?.value || '']);
  }
  console.log('Wikidata ' + Math.min(start + chunkSize, pages.length) + '/' + pages.length + '; artists ' + items.size);
}
const dictionary = [...items.values()].map(a => [a.id, [...a.names], [...a.styleIds]]);
fs.writeFileSync(path.join(cache, 'combined.json'), JSON.stringify({artists:dictionary, styles:[...styles]}));
