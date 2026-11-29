import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const context = { window: {} };
vm.runInNewContext(fs.readFileSync(path.resolve(root, '../web/genres.js'), 'utf8'), context);
const genres = context.window.ListenGenres;
assert.ok(genres.dictionarySize > 200);
const test = genres.analyze([
  { name: 'Jay Chou', ms: 1000 }, { name: '周杰伦', ms: 1000 },
  { name: 'An intentionally unknown artist', ms: 8000 }
], 10000);
assert.equal(test.matchedArtists, 1);
assert.equal(test.matchedMs, 2000);
assert.equal(test.unmatchedMs, 8000);
assert.equal(test.coverage, 0.2);
assert.ok(test.genres.length > 0);
assert.ok(Math.abs(test.genres.reduce((a, g) => a + g.share, 0) - 0.2) < 1e-10);
assert.ok(test.genres.every(g => /^Q\d+$/.test(g.qid) && g.artists[0].qid === 'Q238819'));
assert.equal(genres.analyze([{ name: 'Gibberish', ms: 10000 }], 10000).genres.length, 0);
assert.equal(genres.analyze([], 0).coverage, 0);
context.window.ListenLocale={get:()=>'en'};
const en=genres.analyze([{name:'周杰伦',ms:2000}],10000);
assert.equal(en.coverage,test.coverage);assert.deepEqual(en.genres.map(g=>g.qid),test.genres.map(g=>g.qid));
assert.ok(en.genres.every(g=>!/[\u4e00-\u9fff]/.test(g.name)));assert.ok(en.genres.every(g=>g.artists[0].name==='周杰伦'));
assert.equal(en.source,'Wikidata · P136 (artist genre)');
assert.equal(genres.analyze([{name:'Jay Chou',ms:2000}],10000,'zh-CN').genres[0].name,test.genres[0].name);
console.log('Verified disjoint artists, aliases, coverage, time allocation, evidence IDs and empty input.');
