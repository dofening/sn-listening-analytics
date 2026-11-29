import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const here = path.dirname(fileURLToPath(import.meta.url));
const cache = path.resolve(here, '../build/genre-cache');
const sourceArgument = process.argv.find(arg => arg.startsWith('--source='));
const snapshot = path.join(here, 'public-genres-snapshot.json');
const source = sourceArgument ? path.resolve(sourceArgument.slice('--source='.length)) :
  fs.existsSync(snapshot) ? snapshot : path.join(cache, 'combined.json');
const combined = JSON.parse(fs.readFileSync(source, 'utf8'));
const excluded = new Set(['orchestra', 'music of Sweden', 'Impressionism']);
const eligible = combined.styles.filter(([, [en]]) => !excluded.has(en)).sort(([a], [b]) => a.localeCompare(b));
const translated = new Map(combined.styleLabels || []);
for (let first = 0; first < eligible.length; first += 60) {
  if (eligible.slice(first, first + 60).every(([id]) => translated.has(id))) continue;
  const ids = eligible.slice(first, first + 60).map(([id]) => 'wd:' + id).join(' ');
  const query = `SELECT ?item ?itemLabel WHERE { VALUES ?item { ${ids} } SERVICE wikibase:label { bd:serviceParam wikibase:language "zh-hans,zh-cn,zh,en". } }`;
  const digest = createHash('sha256').update(query).digest('hex').slice(0, 16);
  const output = path.join(cache, 'styles-' + digest + '.json');
  if (!fs.existsSync(output)) {
    if (process.argv.includes('--cached-labels')) continue;
    const url = new URL('https://query.wikidata.org/sparql');
    url.searchParams.set('format', 'json');
    url.searchParams.set('query', query);
    const raw = execFileSync((process.platform === 'win32' ? 'curl.exe' : 'curl'), ['-fLsS', '--compressed', '--max-time', '45', '--retry', '2',
      '-A', 'ListenLens/1.0 (educational offline music metadata)', url.href], { encoding: 'utf8' });
    if (!Array.isArray(JSON.parse(raw).results?.bindings)) throw Error('Missing label data');
    fs.writeFileSync(output, raw);
  }
  for (const b of JSON.parse(fs.readFileSync(output, 'utf8')).results.bindings) {
    translated.set(b.item.value.split('/').at(-1), b.itemLabel.value);
  }
}
const display = new Map([
  ['mandopop', '国语流行'], ['C-pop', '华语流行'], ['cantopop', '粤语流行'], ['Hokkien pop', '闽南语流行'],
  ['K-pop', '韩国流行'], ['J-pop', '日本流行'], ['R&B', '节奏布鲁斯'], ['rhythm and blues', '节奏布鲁斯'],
  ['contemporary R&B', '当代 R&B'], ['pop music', '流行音乐'], ['film score', '影视配乐'],
  ['video game music', '电子游戏音乐'], ['hip-hop', '嘻哈'], ['jazz', '爵士'], ['rock music', '摇滚'],
  ['soul', '灵魂乐'], ['dance-pop', '流行舞曲'], ['classical music', '古典音乐'], ['anime song', '动画歌曲'],
  ['electronic music', '电子音乐'], ['electronic dance music', '电子舞曲'], ['ambient music', '氛围音乐'],
  ['chill-out music', '弛放音乐'], ['kayōkyoku', '歌谣曲'], ['instrumental rock', '器乐摇滚'],
]);
const labelMap = new Map(eligible.map(([id, [english, chinese]]) => [
  id, display.get(english) || translated.get(id) || chinese || english
]));
const artists = combined.artists.map(([id, names, ids]) => [id, names, ids.filter(s => labelMap.has(s)).sort()])
  .filter(([, , ids]) => ids.length).sort(([a], [b]) => a.localeCompare(b));
const content = { styles: [...labelMap], englishStyles: eligible.map(([id,[english]])=>[id,english]), artists };
const template = fs.readFileSync(path.join(here, 'genre-runtime.js'), 'utf8');
const script = template.replace('__LISTENLENS_GENRE_DATA__', () => JSON.stringify(content));
fs.writeFileSync(path.resolve(here, '../web/genres.js'), script);
console.log('Offline dictionary: ' + artists.length + ' artists, ' + labelMap.size + ' genre statements labels.');
