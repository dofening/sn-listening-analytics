import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import zlib from 'node:zlib';
const web = new URL('../web/',import.meta.url);
const box = vm.createContext({TextDecoder, Uint8Array, DataView, Blob, setTimeout});
for (const name of ['vendor/pako_inflate.min.js','engine.js']) vm.runInContext(fs.readFileSync(new URL(name, web), 'utf8'),box);
const api = box.ListeningEngine;
const file = (name, value) => new File([value],name);
const json = (name, rows) => file(name,JSON.stringify(rows));
const day = new Date('2026-01-01T16:00:00Z');
const local = [day.getFullYear(),String(day.getMonth()+1).padStart(2,'0'),String(day.getDate()).padStart(2,'0')].join('-');
const a = {ts:'2026-01-01T16:00:00Z',ms_played:1500,master_metadata_track_name:'A < &',master_metadata_album_artist_name:'M',shuffle:true,skipped:false,ip_addr:'SHOULD_NEVER_BE_STORED'};
const b = {...a,master_metadata_track_name:'B',ts:'2026-01-01T16:08:30Z'};
const basic = {endTime:'2026-01-01 16:08',msPlayed:1500,artistName:'M',trackName:'B'};
const one = json('Streaming_History_Audio_0.json',[a,a,b,{...a,ms_played:0},{...a,ts:'2026-02-30T11:10:00Z'}]);
const two = json('Streaming_History_Audio_1.json',[b]);
const both = await api.importFiles([one,two,json('StreamingHistory0.json',[basic])]);
const r = api.report(both);
assert.equal(r.totalMs,4500); assert.equal(r.plays,3);
assert.equal(both.stats.duplicateRows,2); assert.equal(both.stats.invalidRows,1); assert.equal(both.stats.zeroRows,1);
assert.equal(both.minDate,local); assert.equal(r.streak,1);
assert.equal(r.topTracks[0].name,'A < &'); assert.equal(r.topTracks[0].plays,2);
assert.equal(r.metrics.shuffleShare,1); assert.equal(r.metrics.skipShare,0); assert.equal(r.mbti.code,'—');
assert.ok(!JSON.stringify(both).includes('SHOULD_NEVER_BE_STORED'));
const empty = api.report(both,{from:'2018-01-01',to:'2018-01-30'});
assert.equal(empty.plays,0); assert.equal(empty.peakDay,null); assert.equal(empty.mbti.code,'—');
const pod = await api.importFiles([json('StreamingHistory_podcast_0.json',[{...basic,podcastName:'Show',episodeName:'Episode',artistName:null,trackName:null}])]);
assert.equal(api.report(pod).media[0].label,'播客'); assert.equal(api.report(pod).artistCount,0);
assert.equal(api.report(pod).metrics.shuffleShare,null);
async function zipEntry(emptyContents, name, {store=false, noDirectory=false, corrupt=false}={}) {
  const raw = Buffer.from(emptyContents), packed = store ? raw : zlib.deflateRawSync(raw);
  const crc = zlib.crc32(raw), path = Buffer.from(name);
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50); local.writeUInt16LE(20,4); local.writeUInt16LE(8,6);
  local.writeUInt16LE(store ? 0 : 8,8); local.writeUInt16LE(path.length,26);
  const desc = Buffer.alloc(16); desc.writeUInt32LE(0x08074b50); desc.writeUInt32LE(crc,4); desc.writeUInt32LE(packed.length,8); desc.writeUInt32LE(raw.length,12);
  const member = Buffer.concat([local,path,packed,desc]);
  if (noDirectory) return file('Spotify.zip',member);
  const central = Buffer.alloc(46); central.writeUInt32LE(0x02014b50); central.writeUInt16LE(20,6); central.writeUInt16LE(8,8);
  central.writeUInt16LE(store ? 0 : 8,10); central.writeUInt32LE((crc+(corrupt?1:0))>>>0,16); central.writeUInt32LE(packed.length,20);
  central.writeUInt32LE(raw.length,24); central.writeUInt16LE(path.length,28);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50); end.writeUInt16LE(1,8); end.writeUInt16LE(1,10);
  end.writeUInt32LE(central.length+path.length,12); end.writeUInt32LE(member.length,16);
  return file('Spotify.zip',Buffer.concat([member,central,path,end]));
}
for (const opt of [{},{store:true},{noDirectory:true}]) {
  const z = await zipEntry(JSON.stringify([a,b]),'History/endsong_0.json',opt);
  const data = await api.importFiles([z]); assert.equal(api.report(data).plays,2); assert.equal(data.warnings.length,opt.noDirectory?1:0);
  const extracted = await api.readHistoryJsonFiles(z);
  assert.equal(extracted.length,1); assert.equal(JSON.parse(await extracted[0].blob.text()).length,2);
}
const broken = await zipEntry(JSON.stringify([a]),'StreamingHistory0.json',{corrupt:true});
for(const name of ['YourLibrary.json','Playlists1.json','SearchQueries.csv','Follow.json','Streaming_History_Audio_2026.csv']) {
  const archive=await api.readArchiveFiles(await zipEntry('[]','MyData/'+name));
  assert.equal(archive.length,1);assert.equal(await archive[0].blob.text(),'[]');assert.notEqual(archive[0].kind,'other');
}
for(const name of ['Userdata.json','Payments.csv','Messages.json','Library-private.json','arbitrary.json','..__test.json']) {
  const archive=await api.readArchiveFiles(await zipEntry('[1]','MyData/'+name),()=>true,'en');
  assert.equal(archive[0].kind,'other');assert.equal(archive[0].blob,undefined);assert.equal(archive[0].size,3);
}
const excluded=await api.readArchiveFiles(await zipEntry('[]','YourLibrary.json'),()=>false);
assert.equal(excluded[0].blob,undefined);
for (const name of ['StreamingHistory.json','endsong.json']) {
  const simple = await zipEntry(JSON.stringify([b]),name);
  assert.equal((await api.importFiles([simple])).stats.files,1);
}
await assert.rejects(()=>api.importFiles([broken]), /校验/);
await assert.rejects(()=>api.importFiles([json('Library.json',{tracks:[]})]), /未找到/);
await assert.rejects(()=>api.importFiles([file('bad.json','[{')]), /无法解析/);
const demo = api.report(api.demo()); assert.equal(demo.mbti.code.length,4); assert.ok(demo.artistCount>=8); assert.ok(demo.genres.length>=5);
const demoEn=api.report(api.demo(),{},'en');
assert.equal(demoEn.totalMs,demo.totalMs);assert.equal(demoEn.mbti.code,demo.mbti.code);
assert.ok(demoEn.mbti.axes.every(a=>!/[\u4e00-\u9fff]/.test(a.reason+a.label)));
assert.ok(demoEn.fun.every(a=>!/[\u4e00-\u9fff]/.test(a.text+a.unit)));
assert.ok(demoEn.tags.every(a=>!/[\u4e00-\u9fff]/.test(a.name)));
assert.equal(demoEn.weekdays[0].label,'Mon');assert.equal(demoEn.deep.sessions.count,demo.deep.sessions.count);
assert.ok(demoEn.deep.flags.every(f=>!/[\u4e00-\u9fff]/.test(f.label)));
assert.ok(demoEn.deep.regions.rows.every(f=>!/[\u4e00-\u9fff]/.test(f.label)));
assert.equal(demoEn.topTracks[0].name,demo.topTracks[0].name);
assert.equal(api.report(pod,{},'en').media[0].label,'Podcast');
assert.ok(api.report(pod,{},'en').mbti.description.includes('eight music plays'));
const bilingualRows=Array.from({length:10},(_,i)=>({...a,master_metadata_album_artist_name:'原文艺人',master_metadata_track_name:i%3===0?'一首中文歌 (Live)':'另一首',ts:new Date(Date.UTC(2025,11,1,0,i,0)).toISOString()}));
box.ListenLocale={get:()=>'en'};
const importUpdates=[], bilingual=await api.importFiles([json('history.json',bilingualRows)],e=>importUpdates.push(e.message));
assert.ok(importUpdates.every(v=>!/[\u4e00-\u9fff]/.test(v)));
const enRange=api.report(bilingual);
assert.equal(enRange.topArtists[0].name,'原文艺人');assert.ok(enRange.style.description.includes('原文艺人'));
assert.equal(enRange.tags[0].name,'Live recordings');
assert.deepEqual(enRange.mbti.axes.map(a=>a.score),api.report(bilingual,{},'zh-CN').mbti.axes.map(a=>a.score));
await assert.rejects(()=>api.importFiles([]), /Choose a ZIP/);
await assert.rejects(()=>api.importFiles([broken]), /ZIP integrity check/);
await assert.rejects(()=>api.readArchiveFiles(broken), /ZIP integrity check/);
assert.throws(()=>api.report(bilingual,{from:'bad'}), /Select a valid date/);
const recovered=await api.importFiles([await zipEntry(JSON.stringify(bilingualRows),'StreamingHistory.json',{noDirectory:true})]);
assert.match(api.message(recovered.warnings[0]), /end of this ZIP is missing/);
box.ListenLocale={get:()=>'zh-CN'};
assert.equal(api.report(bilingual).tags[0].name,'现场录音');assert.equal(api.message(recovered.warnings[0]),recovered.warnings[0]);
assert.equal(demo.hours.reduce((a,v)=>a+v.ms,0),demo.totalMs); assert.equal(demo.media.reduce((a,v)=>a+v.ms,0),demo.totalMs);
assert.equal(demo.weekdays.reduce((a,v)=>a+v.plays,0),demo.plays);
assert.equal(demo.heatmap.flat().reduce((a,v)=>a+v,0),demo.totalMs);
const dayRow = (date,minutes,title,more={})=>({...a,ts:date,ms_played:minutes*60000,master_metadata_track_name:title,...more});
const extendedRows=[
  dayRow('2026-02-03T03:05:00Z',5,'A',{platform:'Android 14 PHONE-PRIVATE',reason_start:'clickrow',reason_end:'trackdone',offline:false,incognito_mode:false,conn_country:'cn',spotify_track_uri:'spotify:track:'+'a'.repeat(22)}),
  dayRow('2026-02-03T03:40:00Z',5,'B',{platform:'Windows 11 DESKTOP-PRIVATE',reason_start:'trackdone',reason_end:'fwdbtn',skipped:true,shuffle:false,offline:true,incognito_mode:null}),
  dayRow('2026-02-03T04:15:01Z',5,'A',{reason_start:'unknown',skipped:false,offline:null,incognito_mode:true,spotify_track_uri:'spotify:track:'+'b'.repeat(22),conn_country:'JP'}),
  dayRow('2026-02-03T04:16:00Z',3,'C',{platform:'raw-name-PRIVATE',reason_start:'user-PRIVATE',reason_end:'nonsense-PRIVATE',shuffle:null,skipped:null,spotify_track_uri:'spotify:local:PRIVATE',conn_country:'PRIVATE'}),
  dayRow('2026-03-01T01:10:00Z',10,'A',{platform:'iOS',reason_end:'endplay'}),
  dayRow('2026-03-01T01:11:00Z',0,'A',{skipped:true,reason_end:'fwdbtn'}),
  dayRow('2026-03-01T01:12:00Z',0,'Z',{skipped:null,reason_end:null})
];
const deepData=await api.importFiles([json('endsong.json',extendedRows),json('endsong_copy.json',extendedRows)]);
const dr=api.report(deepData).deep;
assert.ok(!JSON.stringify(deepData).includes('PRIVATE'));
assert.equal(dr.coverage.platform.known,4); assert.equal(dr.coverage.platform.total,5);
assert.equal(dr.devices.find(d=>d.label==='Windows').skipShare,1);
assert.equal(dr.flags.find(f=>f.key==='offline').known,2); assert.equal(dr.flags.find(f=>f.key==='offline').yes,1);
assert.equal(dr.flags.find(f=>f.key==='incognito').known,2); assert.equal(dr.flags.find(f=>f.key==='incognito').yes,1);
assert.equal(dr.ends.find(x=>x.label==='曲目自然结束').plays,1);
assert.equal(dr.coverage.reasonEnd.known,4); assert.equal(dr.zero.count,2); assert.equal(dr.zero.skipYes,1); assert.equal(dr.zero.skipKnown,1);
assert.equal(dr.sessions.count,3); assert.equal(dr.sessions.longest.plays,2);
assert.equal(dr.sessions.longest.ms,600000); assert.equal(dr.sessions.longest.spanMs,2400000); // exact 30 minutes stays grouped
assert.equal(dr.sessions.medianMs,600000);
assert.equal(dr.discovery.firstPlays,3); assert.equal(dr.discovery.returnPlays,2);
assert.equal(dr.identities.trackIds,2); assert.equal(dr.identities.musicWithId,2);assert.equal(dr.identities.sameNameGroups,1);
assert.equal(dr.identities.examples[0].title,'A');assert.equal(dr.identities.examples[0].variants,2);
assert.equal(dr.regions.coverage.known,2);assert.equal(dr.regions.rows[0].share,.5);
assert.equal(dr.comparisons[0].rows[1].share,1);assert.equal(dr.comparisons[1].rows[0].known,2);
const march=api.report(deepData,{from:'2026-03-01',to:'2026-03-31'}).deep;
assert.equal(march.discovery.newTracks,0); assert.equal(march.discovery.returnPlays,1); assert.equal(march.discovery.newArtists,0);
assert.equal(march.zero.count,2); assert.equal(march.sessions.count,1);
assert.equal(march.discovery.months.length,1); assert.equal(march.discovery.months[0].returnPlays,1);
assert.ok(march.highlights.some(h=>h.text.includes('2026-02-03')));
const incomplete=api.report(pod).deep;
assert.equal(incomplete.coverage.platform.known,0); assert.equal(incomplete.devices.length,0);
assert.ok(incomplete.flags.every(f=>f.known===0 && f.share===null));
assert.equal(empty.deep.sessions.longest,null); assert.equal(empty.deep.sessions.count,0); assert.equal(empty.deep.discovery.namedPlays,0);
const crossing=await api.importFiles([json('endsong.json',[
  dayRow('2026-02-03T00:00:00Z',3,'one'),
  dayRow('2026-02-03T00:33:00Z',1,'two'),
  dayRow('2026-02-03T00:34:00Z',35,'bridge')
])]);
assert.equal(api.report(crossing).deep.sessions.count,1); // the later-ending long interval bridges the gap
assert.equal(api.report(crossing).deep.sessions.longest.ms,39*60000);
assert.equal(api.report(crossing).deep.sessions.longest.spanMs,37*60000);
console.log('Verified discovery across range boundaries, per-device skip flags, coverage, session gap/overlap, reason and privacy normalization, zero-duration dedup and no-data fallbacks.');
console.log('Verified JSON, canonical/stored/recovered ZIP, CRC mismatch, zero duration, invalid dates, local UTC conversion, repeated inputs, no private fields, mixed schemas, podcast, sparse music, empty period, demo checks.');
