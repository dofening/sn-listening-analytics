// 将本地已取回的公开证据合并为可离线重建的源快照。完全独立于 Spotify 用户导出。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const cache = path.resolve(here, '../build/genre-cache');
const paths = process.argv.slice(2);
if (!paths.length) throw Error('Supply one or more public Wikidata snapshots to merge');
const artists = new Map(), styles = new Map(), labels = new Map();
for (const source of paths) {
  const data = JSON.parse(fs.readFileSync(source, 'utf8'));
  for (const [id, names, genreIds] of data.artists) {
    if (!/^Q\d+$/.test(id)) throw Error('Invalid artist QID');
    const item = artists.get(id) || { names: new Set(), tags: new Set() };
    names.forEach(name => item.names.add(name));
    genreIds.forEach(tag => item.tags.add(tag));
    artists.set(id, item);
  }
  for (const [id, pair] of data.styles) if (!styles.has(id)) styles.set(id, pair);
}
for (const name of fs.readdirSync(cache).filter(s=>/^styles-.*\.json$/.test(s))) {
  const rows = JSON.parse(fs.readFileSync(path.join(cache, name), 'utf8')).results.bindings;
  rows.forEach(b=>labels.set(b.item.value.split('/').pop(), b.itemLabel.value));
}
for(const [id,[en,zh]] of styles) if(!labels.has(id)) labels.set(id,zh || en);
const sort = items => [...items].sort(([a], [b]) => a.localeCompare(b, 'en'));
const value = {
  source: 'Wikidata CC0 · P136. Fixed cross-region roster and publicly indexed artists matching selected music genre statements; genre listings can be partial.',
  artists: sort(artists).map(([id,a])=>[id,[...a.names].sort(),[...a.tags].sort()]),
  styles: sort(styles), styleLabels: sort(labels)
};
fs.writeFileSync(path.join(here, 'public-genres-snapshot.json'), JSON.stringify(value));
console.log('Public snapshot frozen:', artists.size, 'artists');
