import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.resolve(dir, '../web/journeys.js'), 'utf8'), ctx);
const analyze = ctx.window.ListenJourneys.analyze;
const record = (day, hour, ms, title, by, kind = 'music') => ({
  day, hour, ms, title, by, kind, when: Date.parse(day + 'T' + String(hour).padStart(2, '0') + ':00:00Z')
});
const records = [
  record('2025-03-03', 18, 1000, '回声', '甲'),
  record('2025-01-12', 5, 2000, '回声', '甲'),
  record('2025-01-12', 8, 3000, '回声', '甲'),
  record('2025-02-10', 11, 4000, '回声', '乙'),
  record('2025-01-12', 15, 5000, '其他歌曲', '甲'),
  record('2025-01-13', 18, 9000, '回声', '甲', 'podcast'),
  record('2024-12-31', 18, 9000, '回声', '甲'),
  record('2025-01-13', 18, 0, '回声', '甲')
];
const range = { from:'2025-01-01', to:'2025-03-31' };
const track = analyze(records, range, { type:'track', name:'回声', by:'甲' });
assert.equal(track.first, records[1].when);
assert.equal(track.last, records[0].when);
assert.equal(track.plays, 3);
assert.equal(track.activeDays, 2);
assert.equal(track.activeMonths, 2);
assert.equal(track.totalMs, 6000);
assert.equal(track.nextGapMs, 3 * 3600000);
assert.deepEqual(Array.from(track.periodMs), [2000,3000,0,1000]);
assert.deepEqual(Array.from(track.months, v => [v.key, v.plays, v.ms]), [['2025-01',2,5000],['2025-03',1,1000]]);
const artist = analyze(records, range, { type:'artist', name:'甲' });
assert.equal(artist.plays, 4);
assert.deepEqual(Array.from(artist.works, v => Array.from(v)), [['回声',6000],['其他歌曲',5000]]);
assert.equal(analyze(records, range, {type:'artist',name:'乙'}).nextGapMs, null);
assert.equal(analyze([records[1],records[1]], range, {type:'artist',name:'甲'}).nextGapMs, 0);
assert.equal(analyze(records, range, {type:'artist',name:'未知'}), null);
console.log('Journey checks passed: time filters, media boundaries, same-name tracks, daily counts, chronology, ties, time slots, months, artist works and missing profiles.');
