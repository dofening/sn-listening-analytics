/* Offline Spotify history reader and report calculations. Times are grouped by local stream end. */
(function (host) {
  'use strict';
  const MiB = 1024 * 1024;
  const ENTRY_LIMIT = 160 * MiB, FILE_LIMIT = 512 * MiB, IMPORT_LIMIT = 600 * MiB;
  const DAY = 86400000;
  const utf8 = new TextDecoder('utf-8');
  const weekdayNames = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  const pad = n => String(n).padStart(2, '0');
  const dayKey = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const present = v => typeof v === 'string' ? v.trim() : '';
  const pct = v => Math.round(v * 100) + '%';
  const waitFrame = () => new Promise(resolve => setTimeout(resolve, 0));
  const isEn = lang => String(lang || host.ListenLocale?.get?.() || 'zh-CN').toLowerCase().startsWith('en');
  // Only application-owned messages and labels pass through this map. Imported names stay verbatim.
  const englishMessages = {
    '压缩包不完整，未找到可恢复的播放记录。':'The ZIP is incomplete and contains no recoverable listening history.',
    '压缩包末尾不完整。已恢复通过长度和 CRC 校验的播放记录，其余内容可能缺失。':'The end of this ZIP is missing. We recovered listening history that passed size and CRC checks. Other data may be missing.',
    '此文件使用 ZIP64 或分卷格式。请解压后选择播放记录 JSON。':'This is a ZIP64 or multi-part archive. Extract it first, then select the history JSON files.',
    'ZIP 目录损坏，请解压后选择 JSON。':'The ZIP directory is damaged. Extract the archive and select the JSON files.',
    'ZIP 目录长度异常。':'The ZIP directory has an invalid length.',
    'ZIP 播放记录的文件头损坏。':'A listening-history entry has a damaged ZIP header.',
    '压缩包中的播放记录不完整。':'A listening-history entry in the ZIP is incomplete.',
    '播放记录已加密，请先在本机解密并选择 JSON。':'The listening history is encrypted. Decrypt it on your device and select the JSON files.',
    '单份 JSON 超过 160 MB，请拆分后导入。':'A JSON file exceeds 160 MB. Split it into smaller files before importing.',
    '本地解压组件未加载，请重新打开程序。':'The offline ZIP reader did not load. Reopen the app.',
    'JSON 解压后超过声明大小。':'The expanded JSON exceeds its declared size.',
    '压缩包内的播放记录损坏，解压长度校验失败。':'A listening-history entry failed the decompressed size check.',
    '暂不支持此压缩方法，请解压后导入播放记录 JSON。':'This compression method is unsupported. Extract the archive and import the history JSON files.',
    '播放记录未通过 ZIP 完整性校验。':'The listening history failed its ZIP integrity check.',
    '数据量超出单次导入上限，请按年份分别导入。':'This import is too large. Import one year at a time.',
    '播放记录 JSON 无法解析，请检查文件是否完整。':'The history JSON could not be read. Check that the file is complete.',
    '这份历史中没有时间有效且时长大于零的播放记录。':'This history contains no plays with a valid timestamp and a positive duration.',
    '未找到 Spotify 播放历史。请选择 StreamingHistory、Streaming_History、endsong 的 JSON 或官方 ZIP。':'No Spotify listening history was found. Select StreamingHistory, Streaming_History or endsong JSON files, or the official ZIP.',
    '无法读取所选文件，请检查文件访问权限。':'The selected file could not be read. Check file access on your device.',
    '请选择不超过 512 MB 的 Spotify ZIP 文件。':'Select a Spotify ZIP file no larger than 512 MB.',
    '请先选择 ZIP 或播放记录 JSON。':'Choose a ZIP or listening-history JSON file first.',
    '单个文件超过 512 MB，请先解压再分年导入。':'A file exceeds 512 MB. Extract it first and import one year at a time.',
    '请选择 Spotify 的 ZIP 压缩包或播放记录 JSON。':'Select a Spotify ZIP archive or a listening-history JSON file.',
    '正在读取文件':'Reading files', '正在核对时间和重复记录':'Checking timestamps and duplicates',
    '播放历史已整理好':'Listening history is ready', '请选择有效日期。':'Select a valid date.',
    '网页播放器':'Web player', '电视与投屏':'TV and casting', '游戏主机':'Game console', '音箱':'Speaker',
    '手表':'Watch', '其他连接设备':'Other connected device', '其他平台':'Other platform', '记录标为未知':'Marked unknown',
    '上条自然结束后续播':'Previous item ended', '曲目自然结束':'Item ended naturally', '切到下一首':'Next button',
    '回到上一首':'Previous button', '点选条目':'Selected an item', '播放键':'Play button', '停止播放':'Playback stopped',
    '载入应用':'App loaded', '远程控制':'Remote control', '打开内容链接':'Content link opened', '播放出错':'Playback error',
    '退出账号':'Signed out', '意外退出':'Unexpected exit', '暂停时意外退出':'Unexpected exit while paused',
    '弹窗操作':'Popup action', '自动播放':'Autoplay', '侧栏操作':'Sidebar action', '电台操作':'Radio action',
    '曲风页操作':'Genre page action', '专辑页操作':'Album page action', '继续播放':'Resume', '暂停':'Pause',
    '播放器重置':'Player reset', '其他已记录原因':'Other recorded reason',
    '音乐':'Music', '音乐视频':'Music video', '播客':'Podcast', '视频播客':'Video podcast', '视频':'Video', '有声书':'Audiobook', '其他内容':'Other content',
    '周一':'Mon','周二':'Tue','周三':'Wed','周四':'Thu','周五':'Fri','周六':'Sat','周日':'Sun',
    '现场录音':'Live recordings','混音版本':'Remixes','原声演绎':'Acoustic versions','纯音乐版本':'Instrumental versions','影视与游戏配乐':'Film, TV and game soundtracks','重制版本':'Remastered versions',
    '不足 15 分钟':'Under 15 min','15–不足 60 分钟':'15 to under 60 min','1–不足 3 小时':'1 to under 3 hours','3 小时及以上':'3 hours or more',
    '随机开启':'Shuffle on','随机关闭':'Shuffle off','导出中首次播放':'First play in this export','再次播放':'Repeat play',
    '随机模式与跳过':'Shuffle and skips','初听、复听与跳过':'First plays, repeats and skips',
    '随机播放':'Shuffle','标记为跳过':'Marked as skipped','离线播放':'Offline playback','隐身播放':'Private session',
    '独立流行':'Indie pop','电子':'Electronic','梦幻流行':'Dream pop','民谣':'Folk','爵士':'Jazz','氛围电子':'Ambient electronic','器乐':'Instrumental','摇滚':'Rock'
  };
  function message(text,lang) {
    if(!isEn(lang)) return text;
    if(Object.prototype.hasOwnProperty.call(englishMessages,text)) return englishMessages[text];
    const progress=/^正在整理第 (\d+) 份播放历史$/.exec(text);
    return progress?'Processing listening-history file '+progress[1]:text;
  }
  async function localized(operation,lang) {
    try { return await operation(); }
    catch(error) {
      const translated=message(error.message,lang);
      if(translated!==error.message) throw Error(translated);
      throw error;
    }
  }
  function zipView(bytes) { return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); }
  const crcTable = Uint32Array.from({length: 256}, (_, n) => {
    for (let b = 0; b < 8; b++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n >>> 0;
  });
  function crc32(bytes) {
    let value = -1;
    for (const b of bytes) value = crcTable[(value ^ b) & 255] ^ (value >>> 8);
    return (value ^ -1) >>> 0;
  }
  function basename(path) { return path.split(/[\\/]/).pop(); }
  function historyName(path) {
    if (/(?:^|\/)__MACOSX\//i.test(path)) return false;
    return /^(?:Streaming[ _-]*History|endsong)(?:[\d _.-].*)?\.json$/i.test(basename(path));
  }
  // In damaged downloads we accept a signed descriptor only when its compressed size
  // exactly spans this member. Every recovered history also passes its size and CRC checks.
  function localMembers(bytes,include,inventory) {
    const v = zipView(bytes), result = [];
    let pos = 0;
    while (pos + 30 <= bytes.length && v.getUint32(pos, true) === 0x04034b50) {
      const flags = v.getUint16(pos + 6, true), method = v.getUint16(pos + 8, true);
      const n = v.getUint16(pos + 26, true), start = pos + 30 + n + v.getUint16(pos + 28, true);
      if (start > bytes.length) break;
      const name = utf8.decode(bytes.subarray(pos + 30, pos + 30 + n));
      let crc = v.getUint32(pos + 14, true), compressed = v.getUint32(pos + 18, true);
      let size = v.getUint32(pos + 22, true), next = start + compressed;
      if (flags & 8) {
        let cursor = start;
        while ((cursor = bytes.indexOf(0x50, cursor)) >= 0 && cursor + 16 <= bytes.length) {
          if (v.getUint32(cursor, true) === 0x08074b50 && v.getUint32(cursor + 8, true) === cursor - start) break;
          cursor++;
        }
        if (cursor < 0 || cursor + 16 > bytes.length) {
          if(inventory && include(name)) result.push({name,size:null,incomplete:true});
          break;
        }
        crc = v.getUint32(cursor + 4, true);
        compressed = cursor - start;
        size = v.getUint32(cursor + 12, true);
        next = cursor + 16;
      }
      if (next > bytes.length) {
        if(inventory && include(name)) result.push({name,size,incomplete:true});
        break;
      }
      if (include(name)) result.push({name, start, flags, method, crc, compressed, size});
      pos = next;
    }
    return result;
  }
  function archiveMembers(bytes, warnings, include=historyName, inventory=false) {
    const v = zipView(bytes);
    let eocd = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
      if (bytes[i] === 80 && v.getUint32(i, true) === 0x06054b50 &&
          i + 22 + v.getUint16(i + 20, true) === bytes.length) { eocd = i; break; }
    }
    if (eocd < 0) {
      const found = localMembers(bytes,include,inventory);
      if (!found.length) throw Error('压缩包不完整，未找到可恢复的播放记录。');
      warnings.push('压缩包末尾不完整。已恢复通过长度和 CRC 校验的播放记录，其余内容可能缺失。');
      return found;
    }
    const count = v.getUint16(eocd + 10, true);
    let pos = v.getUint32(eocd + 16, true);
    if (count === 65535 || pos === 0xffffffff || v.getUint16(eocd + 4, true) || v.getUint16(eocd + 6, true))
      throw Error('此文件使用 ZIP64 或分卷格式。请解压后选择播放记录 JSON。');
    const result = [];
    for (let i = 0; i < count; i++) {
      if (pos + 46 > eocd || v.getUint32(pos, true) !== 0x02014b50) throw Error('ZIP 目录损坏，请解压后选择 JSON。');
      const n = v.getUint16(pos + 28, true);
      const next = pos + 46 + n + v.getUint16(pos + 30, true) + v.getUint16(pos + 32, true);
      if (next > eocd) throw Error('ZIP 目录长度异常。');
      const name = utf8.decode(bytes.subarray(pos + 46, pos + 46 + n));
      if (include(name)) {
        const at = v.getUint32(pos + 42, true);
        if (at + 30 > eocd || v.getUint32(at, true) !== 0x04034b50) throw Error('ZIP 播放记录的文件头损坏。');
        const start = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
        const compressed = v.getUint32(pos + 20, true);
        if (start + compressed > eocd) throw Error('压缩包中的播放记录不完整。');
        result.push({name, start, compressed, flags: v.getUint16(pos + 8, true), method: v.getUint16(pos + 10, true),
          crc: v.getUint32(pos + 16, true), size: v.getUint32(pos + 24, true)});
      }
      pos = next;
    }
    return result;
  }
  function extract(bytes, entry) {
    if (entry.flags & 1) throw Error('播放记录已加密，请先在本机解密并选择 JSON。');
    if (entry.size > ENTRY_LIMIT) throw Error('单份 JSON 超过 160 MB，请拆分后导入。');
    const packed = bytes.subarray(entry.start, entry.start + entry.compressed);
    let raw;
    if (entry.method === 0) raw = packed;
    else if (entry.method === 8) {
      if (!host.pako) throw Error('本地解压组件未加载，请重新打开程序。');
      const stream = new host.pako.Inflate({raw: true, chunkSize: 65536});
      const chunks = [];
      let byteCount = 0;
      stream.onData = chunk => {
        byteCount += chunk.length;
        if (byteCount > entry.size || byteCount > ENTRY_LIMIT) throw Error('JSON 解压后超过声明大小。');
        chunks.push(chunk);
      };
      stream.push(packed, true);
      if (stream.err || byteCount !== entry.size) throw Error('压缩包内的播放记录损坏，解压长度校验失败。');
      raw = new Uint8Array(byteCount);
      let offset = 0;
      for (const chunk of chunks) { raw.set(chunk, offset); offset += chunk.length; }
    } else throw Error('暂不支持此压缩方法，请解压后导入播放记录 JSON。');
    if (raw.length !== entry.size || crc32(raw) !== entry.crc) throw Error('播放记录未通过 ZIP 完整性校验。');
    return raw;
  }
  function timestamp(text) {
    if (typeof text !== 'string') return NaN;
    // Both Spotify schemas record UTC. A zone-less legacy endTime has minute precision.
    const match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|[+-]\d{2}:?\d{2})?$/i.exec(text.trim());
    if (!match) return NaN;
    const [, y, m, d, h, min, s, f, zone] = match;
    const maxDay = new Date(Date.UTC(+y, +m, 0)).getUTCDate();
    if (+m < 1 || +m > 12 || +d < 1 || +d > maxDay || +h > 23 || +min > 59 || +(s || 0) > 59) return NaN;
    return Date.parse(y + '-' + m + '-' + d + 'T' + h + ':' + min + ':' + (s || '00') + (f ? '.' + f : '') + (zone || 'Z'));
  }
  // Normalize detailed client strings to families. No device names, addresses or identifiers are retained.
  function deviceFamily(value) {
    const text = present(value).toLowerCase();
    if (!text) return null;
    if (text==='unknown' || text==='not_applicable') return '记录标为未知';
    const families = [
      [/web[ _-]?player|browser/,'网页播放器'],[/android[ _-]?tv|smart[ _-]?tv|tizen|webos|tv_os|tvos|chromecast/,'电视与投屏'],
      [/android/,'Android'],[/iphone|ipad|\bios\b/,'iPhone / iPad'],[/windows|win32|win64/,'Windows'],
      [/macintosh|macos|mac os|osx|os x/,'macOS'],[/linux/,'Linux'],[/playstation|xbox/,'游戏主机'],
      [/sonos|speaker|alexa|echo|bose|castaudio/,'音箱'],[/watch|wearable/,'手表'],[/partner|embedded|librespot/,'其他连接设备']
    ];
    for (const [pattern,label] of families) if (pattern.test(text)) return label;
    return '其他平台';
  }
  const reasonLabels = new Map(Object.entries({
    trackdone:'曲目自然结束', fwdbtn:'切到下一首', backbtn:'回到上一首', clickrow:'点选条目', playbtn:'播放键',
    endplay:'停止播放', appload:'载入应用', remote:'远程控制', uriopen:'打开内容链接',
    trackerror:'播放出错', logout:'退出账号', unexpected_exit:'意外退出',
    unexpected_exit_while_paused:'暂停时意外退出', popup:'弹窗操作', autoplay:'自动播放',
    clickside:'侧栏操作', clickradio:'电台操作', clickgenre:'曲风页操作', clickalbum:'专辑页操作',
    resume:'继续播放', pause:'暂停', reset:'播放器重置', unknown:'记录标为未知'
  }));
  function playbackReason(value) {
    const text = present(value).toLowerCase().replace(/-/g,'_');
    return text ? reasonLabels.get(text) || '其他已记录原因' : null;
  }
  function contentId(uri,kind) {
    const matched=/^spotify:(track|episode|chapter):([A-Za-z0-9]{22})$/.exec(present(uri));
    return matched && matched[1]===kind ? matched[2] : null;
  }
  function connectionCode(value) {
    const code=present(value).toUpperCase();
    return /^[A-Z]{2}$/.test(code) && code!=='ZZ' && code!=='XX' ? code : null;
  }
  function regionNames(lang) {
    try { return new Intl.DisplayNames([lang],{type:'region'}); } catch (_) { return null; }
  }
  const boolOrNull = value => typeof value === 'boolean' ? value : null;
  function rowOf(raw, filename) {
    if (!raw || typeof raw !== 'object') return null;
    const extended = raw.ts != null;
    const when = timestamp(extended ? raw.ts : raw.endTime);
    const ms = extended ? raw.ms_played : raw.msPlayed;
    if (!Number.isFinite(when) || !Number.isSafeInteger(ms) || ms < 0) return null;
    const video = /(?:^|[ _-])video(?:[ _.-]|$)/i.test(filename);
    let title = present(raw.master_metadata_track_name) || present(raw.trackName);
    let by = present(raw.master_metadata_album_artist_name) || present(raw.artistName);
    let kind = title || by || raw.spotify_track_uri ? 'music' : 'unknown';
    const episode = present(raw.episode_name) || present(raw.episodeName);
    const show = present(raw.episode_show_name) || present(raw.podcastName);
    const book = present(raw.audiobook_title), chapter = present(raw.audiobook_chapter_title);
    if (episode || show || raw.spotify_episode_uri) { kind = 'podcast'; title = episode; by = show; }
    else if (book || chapter || raw.audiobook_uri) { kind = 'book'; title = chapter || book; by = book; }
    else if (raw.videoTitle && !title) { title = present(raw.videoTitle); by = present(raw.creatorName); kind = 'video'; }
    const genreData = raw.genres || raw.genre;
    const genres = (Array.isArray(genreData) ? genreData : [genreData]).map(present).filter(Boolean);
    return {when, ms, kind, title, by, album: present(raw.master_metadata_album_album_name) || present(raw.albumName),
      video, extended, shuffle: boolOrNull(raw.shuffle), skipped: boolOrNull(raw.skipped), genres,
      platform:deviceFamily(raw.platform), reasonStart:raw.reason_start==='trackdone'?'上条自然结束后续播':playbackReason(raw.reason_start), reasonEnd:playbackReason(raw.reason_end),
      connectionRegion:connectionCode(raw.conn_country), contentId:kind==='music'?contentId(raw.spotify_track_uri,'track'):
        kind==='podcast'?contentId(raw.spotify_episode_uri,'episode'):kind==='book'?contentId(raw.audiobook_chapter_uri,'chapter'):null,
      offline:boolOrNull(raw.offline), incognito:boolOrNull(raw.incognito_mode)};
  }
  function emptyImport() {
    return {records: [], zeroEvents: [], warnings: [], stats: {rawRows: 0, zeroRows: 0, invalidRows: 0, duplicateRows: 0, files: 0},
      seen: new Map(), expanded: 0};
  }
  async function addJson(bytes, filename, state) {
    state.expanded += bytes.length;
    if (state.expanded > IMPORT_LIMIT || bytes.length > ENTRY_LIMIT) throw Error('数据量超出单次导入上限，请按年份分别导入。');
    let data;
    try { data = JSON.parse(utf8.decode(bytes).replace(/^\uFEFF/, '')); }
    catch (_) { throw Error('播放记录 JSON 无法解析，请检查文件是否完整。'); }
    if (!Array.isArray(data) || !data.some(row => row && typeof row === 'object' &&
      (('ts' in row && 'ms_played' in row) || ('endTime' in row && 'msPlayed' in row)))) return false;
    state.stats.files++;
    const counts = new Map();
    for (let i = 0; i < data.length; i++) {
      if (i && i % 10000 === 0) await waitFrame();
      state.stats.rawRows++;
      const item = rowOf(data[i], filename);
      if (!item) { state.stats.invalidRows++; continue; }
      if (!item.ms) state.stats.zeroRows++;
      const key = JSON.stringify([item.extended,item.when,item.ms,item.kind,item.title,item.by,item.album,item.video,item.shuffle,item.skipped]);
      const occur = (counts.get(key) || 0) + 1;
      counts.set(key, occur);
      if (occur <= (state.seen.get(key) || 0)) { if (item.ms) state.stats.duplicateRows++; }
      else (item.ms ? state.records : state.zeroEvents).push(item);
    }
    for (const [key, n] of counts) if (n > (state.seen.get(key) || 0)) state.seen.set(key, n);
    return true;
  }
  function mergeLegacy(records, onDuplicate) {
    // Account and extended exports can cover the same playback. Match legacy rows
    // one-to-one by their shared minute, title, creator and exact played duration.
    if (records.some(x => !x.extended) && records.some(x => x.extended)) {
      const available = new Map();
      const coarse = x => JSON.stringify([Math.floor(x.when / 60000), x.ms, x.kind, x.title, x.by, x.video]);
      for (const x of records) if (x.extended) { const key = coarse(x); available.set(key, (available.get(key) || 0) + 1); }
      return records.filter(x => {
        if (x.extended) return true;
        const key = coarse(x), n = available.get(key) || 0;
        if (!n) return true;
        available.set(key, n - 1); if (onDuplicate) onDuplicate(); return false;
      });
    }
    return records;
  }
  function finish(state) {
    state.records = mergeLegacy(state.records, () => state.stats.duplicateRows++);
    const zeroEvents = mergeLegacy(state.zeroEvents).map(x=>({day:dayKey(new Date(x.when)),reasonEnd:x.reasonEnd,skipped:x.skipped}));
    if (!state.records.length) throw Error(state.stats.files ? '这份历史中没有时间有效且时长大于零的播放记录。' : '未找到 Spotify 播放历史。请选择 StreamingHistory、Streaming_History、endsong 的 JSON 或官方 ZIP。');
    state.records.sort((a, b) => a.when - b.when);
    const lastSongDay = new Map(), seenArtists = new Set();
    for (const r of state.records) {
      const date = new Date(r.when);
      r.day = dayKey(date); r.hour = date.getHours(); r.weekday = (date.getDay() + 6) % 7;
      if (r.kind === 'music' && r.title) {
        const songKey = JSON.stringify([r.title,r.by]);
        r.previousTrackDay = lastSongDay.get(songKey) || null;
        r.firstTrack = !r.previousTrackDay; lastSongDay.set(songKey,r.day);
      }
      if (r.kind === 'music' && r.by) { r.firstArtist = !seenArtists.has(r.by); seenArtists.add(r.by); }
      delete r.extended;
    }
    const years = Array.from(new Set(state.records.map(r => r.day.slice(0, 4)))).sort().reverse();
    return {records: state.records, zeroEvents, warnings: Array.from(new Set(state.warnings)), stats: state.stats, years,
      minDate: state.records[0].day, maxDate: state.records[state.records.length - 1].day};
  }
  async function readFile(file) {
    if (typeof file.arrayBuffer === 'function') return new Uint8Array(await file.arrayBuffer());
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(new Uint8Array(reader.result));
      reader.onerror = () => reject(Error('无法读取所选文件，请检查文件访问权限。'));
      reader.readAsArrayBuffer(file);
    });
  }
  // The archive-detail screen uses the same recovery and checksum checks as the report.
  async function readHistoryJsonFiles(file) {
    if (!file || file.size > FILE_LIMIT) throw Error('请选择不超过 512 MB 的 Spotify ZIP 文件。');
    const bytes = await readFile(file);
    const entries = archiveMembers(bytes,[]);
    const results = [];
    let expanded = 0;
    for (const entry of entries) {
      expanded += entry.size;
      if (expanded > IMPORT_LIMIT) throw Error('数据量超出单次导入上限，请按年份分别导入。');
      await waitFrame();
      results.push({name:entry.name,blob:new Blob([extract(bytes,entry)],{type:'application/json'})});
    }
    return results;
  }
  function archiveKind(path) {
    const normal=path.replace(/\\/g,'/');
    const filename=basename(normal);
    if(!/\.(json|csv)$/i.test(filename) || /(?:^|\/)__MACOSX\//i.test(normal) || /(?:^|\/)\.\.(?:\/|$)/.test(normal)) return 'other';
    // Never promote an arbitrary JSON by its contents. Sensitive categories stay inventory-only.
    const stem=filename.replace(/\.(json|csv)$/i,'').replace(/[\s_.()-]/g,'').toLowerCase();
    if(/^(streaminghistory|endsong)(?:audio|video|music|podcasts?|[0-9])*$/.test(stem)) return 'history';
    if(/^(?:yourlibrary|mylibrary|library|savedtracks|savedalbums|savedaudiobooks|savede(?:pisodes)?|liked(songs|tracks))(?:[0-9]+)?$/.test(stem)) return 'library';
    if(/^(?:playlists?|yourplaylists?)(?:[0-9]+)?$/.test(stem)) return 'playlist';
    if(/^(?:searchquer(?:y|ies)|searchhistory|recentsearches)(?:[0-9]+)?$/.test(stem)) return 'search';
    if(/^(?:follow|following|followers|followedartists|followedusers)(?:[0-9]+)?$/.test(stem)) return 'follow';
    return 'other';
  }
  async function readArchiveFiles(file,predicate) {
    if (!file || file.size > FILE_LIMIT) throw Error('请选择不超过 512 MB 的 Spotify ZIP 文件。');
    const bytes=await readFile(file), warnings=[];
    const entries=archiveMembers(bytes,warnings,name=>!!basename(name),true);
    const result=[];
    let expanded=0;
    for(const entry of entries) {
      const kind=archiveKind(entry.name), item={name:entry.name,size:entry.size,kind};
      if(entry.incomplete) item.incomplete=true;
      else if(kind!=='other' && (!predicate || predicate(entry.name))) {
        expanded+=entry.size;
        if(expanded>IMPORT_LIMIT) throw Error('数据量超出单次导入上限，请按年份分别导入。');
        await waitFrame();
        item.blob=new Blob([extract(bytes,entry)],{type:/\.csv$/i.test(entry.name)?'text/csv':'application/json'});
      }
      result.push(item);
    }
    result.warnings=warnings;
    return result;
  }
  async function importFiles(selected, onProgress) {
    const files = Array.from(selected || []), state = emptyImport();
    if (!files.length) throw Error('请先选择 ZIP 或播放记录 JSON。');
    for (let i = 0; i < files.length; i++) {
      const file = files[i], name = basename(file.name || '');
      if (file.size > FILE_LIMIT) throw Error('单个文件超过 512 MB，请先解压再分年导入。');
      if (onProgress) onProgress({fraction: i / files.length, message: '正在读取文件'});
      await waitFrame();
      const bytes = await readFile(file);
      if (/\.zip$/i.test(name) || (bytes[0] === 80 && bytes[1] === 75)) {
        const entries = archiveMembers(bytes, state.warnings);
        for (let j = 0; j < entries.length; j++) {
          const member = entries[j];
          if (onProgress) onProgress({fraction: (i + (j + 0.2) / entries.length) / files.length, message: '正在整理第 ' + (j + 1) + ' 份播放历史'});
          await waitFrame();
          await addJson(extract(bytes, member), basename(member.name), state);
        }
      } else if (/\.json$/i.test(name)) await addJson(bytes, name, state);
      else throw Error('请选择 Spotify 的 ZIP 压缩包或播放记录 JSON。');
    }
    if (onProgress) onProgress({fraction: 0.98, message: '正在核对时间和重复记录'});
    await waitFrame();
    const dataset = finish(state);
    if (onProgress) onProgress({fraction: 1, message: '播放历史已整理好'});
    return dataset;
  }
  function bucket(label) { return {label, ms: 0, plays: 0}; }
  function add(target, ms) { target.ms += ms; target.plays++; }
  function tally(map, key, label, by, ms) {
    if (!map.has(key)) map.set(key, {name: label, by, ms: 0, plays: 0});
    add(map.get(key), ms);
  }
  function ranking(map) {
    return Array.from(map.values()).sort((a, b) => b.ms - a.ms || b.plays - a.plays || a.name.localeCompare(b.name, 'zh'));
  }
  const titleTags = [
    ['现场录音', /(?:[（(\[【–—\-:]\s*(?:live\b|现场|現場)|\blive (?:at|in|from|version|session)\b|现场版|現場版)/i],
    ['混音版本', /\b(?:re-?mix(?:ed)?|club mix)\b|混音版/i],
    ['原声演绎', /\b(?:acoustic|unplugged)\b|不插电|不插電/i],
    ['纯音乐版本', /\b(?:instrumental|karaoke)\b|纯音乐|純音樂|伴奏版/i],
    ['影视与游戏配乐', /\b(?:ost|original soundtrack|original motion picture soundtrack)\b|电影原声|電影原聲|影视原声|遊戲原聲|游戏原声|主题曲|主題曲|片尾曲/i],
    ['重制版本', /\bremaster(?:ed)?\b|重制版|重製版/i]
  ];
  function axis(left, right, names, value, threshold, evidence) {
    const first = value >= threshold;
    const distance = first ? (value - threshold) / (1 - threshold) : (threshold - value) / threshold;
    return {letter: first ? left : right, opposite: first ? right : left, label: names[first ? 0 : 1],
      score: Math.round(50 + 50 * Math.min(1, distance)), reason: evidence};
  }
  function persona(r, counters,en) {
    if (r.musicPlays < 8 || r.trackCount < 2) return {code: '—', title: en?'A little more listening':'再听一会儿', description: en?'The music type needs at least eight music plays and two identifiable songs.':'至少需要 8 次音乐播放和 2 首可识别歌曲，才生成趣味音乐类型。', axes: []};
    const top = r.metrics.topArtistShare;
    // The letters describe the four rules of this music game and never a psychological assessment.
    const axes = [];
    if (r.artistCount) {
      axes.push(axis('E','I',en?['Artist explorer','Artist regular']:['歌手漫游','歌手驻留'],1 - top,0.75,
        en?'Your top artist accounts for '+pct(top)+' of listening time with a known artist. At 25% or less, this gives E.':'第一名歌手占已知歌手播放时长的 ' + pct(top) + '。低于或等于 25% 时，取漫游 E。'));
    } else {
      const topTrack = (r.topTracks[0]?.ms || 0) / Math.max(1,counters.namedMs);
      axes.push(axis('E','I',en?['Track explorer','Track regular']:['曲目漫游','曲目驻留'],1 - topTrack,0.75,
        en?'Artist information is missing. Your top song accounts for '+pct(topTrack)+' of listening time on identifiable songs. At 25% or less, this gives E.':'缺少歌手字段，改看单曲。时长最高的歌曲占已识别歌曲的 ' + pct(topTrack) + '，占比不超过 25% 取 E。'));
    }
    const variety = 1 - r.metrics.repeatShare;
    axes.push(axis('N','S',en?['Song discovery','Familiar favourites']:['发现新曲','重返熟曲'],variety,0.35,
      en?'First plays within this date range make up '+pct(variety)+' of identifiable song plays. At 35% or more, this gives N.':'已识别歌曲中，区间内每首的第一次播放占 ' + pct(variety) + '。达到 35% 取发现 N。'));
    const longShare = counters.twoMin / r.musicPlays;
    axes.push(axis('T','F',en?['Longer listens','Shorter listens']:['长段聆听','短段切换'],longShare,0.60,
      en?pct(longShare)+' of music plays lasted at least two minutes. At 60% or more, this gives T.':'音乐记录里有 ' + pct(longShare) + ' 的单次时长达到 2 分钟。达到 60% 取长段 T。'));
    if (counters.shuffleMusicN) {
      const mix = counters.shuffleMusic / counters.shuffleMusicN;
      axes.push(axis('P','J',en?['Shuffle listener','Sequential listener']:['随机漫步','顺序行进'],mix,0.5,
        en?'Of music plays with a shuffle flag, '+pct(mix)+' had shuffle on. At 50% or more, this gives P.':'标有播放模式的音乐中，' + pct(mix) + ' 开启了随机播放。达到 50% 取随机 P。'));
    } else {
      const largest = Math.max(...counters.quarters) / r.musicMs;
      axes.push(axis('J','P',en?['Regular hours','Flexible hours']:['固定时段','自由时段'],largest,0.5,
        en?'Your busiest six-hour block accounts for '+pct(largest)+' of music listening time. At 50% or more, this gives J.':'按每 6 小时分组，最常听的时段占音乐时长 ' + pct(largest) + '。达到 50% 取固定 J。'));
    }
    const code = axes.map(x => x.letter).join('');
    const titles = en?{EN:'Sound explorer',ES:'Song collector',IN:'Hidden-track hunter',IS:'Record keeper'}:{EN:'声波探路人',ES:'旧歌收藏家',IN:'深巷寻声人',IS:'唱片守夜人'};
    return {code, title: titles[code.slice(0,2)], axes,
      description: en?'Your listening traits are '+axes.map(x=>x.label.toLowerCase()).join(', ')+'. This playful music type reflects the selected history. It is not a personality assessment.':'你更偏向「' + axes.map(x => x.label).join('、') + '」。这是按本段播放习惯生成的音乐 MBTI 趣味角色，不用于推断真实人格。'};
  }
  function listeningStyle(r, counters,en) {
    if (!r.plays) return {title: en?'A quiet stretch':'这段时间静悄悄', description: en?'Choose a date range with listening history.':'换一个有播放记录的时间范围看看。', traits: []};
    const traits = [];
    if (!r.musicPlays) {
      return {title: en?'Stories in sound':'声音里的故事', description: en?'This period contains time spent on podcasts, books or other media.':'这一段的时长来自节目、书籍或其他媒体。', traits:[
        {title: en?'Media preference':'内容偏好', text: en?'Your top media type by time was '+r.media[0].label+'.':'时长最多的内容类型为' + r.media[0].label + '。'}]};
    }
    const lead = r.topArtists[0];
    const focus = r.metrics.topFiveShare;
    if (lead) traits.push({title: en?(focus>=.5?'A familiar circle of artists':'A wide range of artists'):(focus >= .5 ? '有一圈常听的歌手' : '歌手分布广'),
      text: en?'Your top five artists account for '+pct(focus)+' of listening time with a known artist. '+lead.name+' leads the list.':'时长排前五的歌手占已知歌手时长 ' + pct(focus) + '。其中「' + lead.name + '」排在首位。'});
    if (r.trackCount) traits.push({title: en?(r.metrics.repeatShare>=.5?'Worth another listen':'Room for new songs'):(r.metrics.repeatShare >= .5 ? '喜欢再听一遍' : '给不同歌曲留位置'),
      text: en?'You played '+r.trackCount.toLocaleString('en-US')+' identifiable songs. Repeat plays within this period accounted for '+pct(r.metrics.repeatShare)+'.':'听到 ' + r.trackCount.toLocaleString() + ' 首可识别歌曲，区间内首播之后的再次播放占 ' + pct(r.metrics.repeatShare) + '。'});
    const periods = en?['Overnight (00:00–05:59)','Morning (06:00–11:59)','Afternoon (12:00–17:59)','Evening (18:00–23:59)']:['凌晨（0–5 时）','上午（6–11 时）','午后（12–17 时）','夜晚（18–23 时）'];
    const peak = Math.max(...counters.quarters);
    traits.push({title: en?'Your busiest listening hours':'听歌的黄金时段', text: en?periods[counters.quarters.indexOf(peak)]+' accounted for '+pct(peak/r.musicMs)+' of music time, grouped by when each play ended.':periods[counters.quarters.indexOf(peak)] + '留下 ' + pct(peak / r.musicMs) + ' 的音乐时长，按每条记录的结束时间归类。'});
    if (r.genres.length) {
      traits.push({title: en?'Genre clues':'曲风线索', text: en?'Among songs with genre tags, '+r.genres[0].name+' had the most play time. A song with multiple tags counts towards each genre.':'带有曲风字段的歌曲中，「' + r.genres[0].name + '」累计时长最高。多标签歌曲可同时归入多个曲风。'});
    } else if (r.tags.length) {
      traits.push({title: en?'Clues in track titles':'作品版本线索', text: en?'Of the versions identified in track titles, '+r.tags[0].name+' had the most play time. The export has no genre tags.':'在能由标题识别的版本中，「' + r.tags[0].name + '」时长最多。导出未标明曲风，版本仅供参考。'});
    } else traits.push({title: en?'Genre information':'曲风资料', text: en?'This history has no genre tags. Repeat plays, favourite artists and listening hours describe your habits here.':'这份记录没有曲风标签。这里从复听、常听歌手和播放时段描绘你的听歌风格。'});
    const title = en?(r.genres.length?r.genres[0].name+' listener':r.metrics.repeatShare>=.5?'Familiar-track listener':'Catalogue explorer'):r.genres.length ? r.genres[0].name + '听众' :
      (r.metrics.repeatShare >= .5 ? '熟曲回访' : '曲库漫游') + '型听众';
    if(en) return {title,traits,description:lead?lead.name+' spent the most time in your headphones. '+(r.metrics.repeatShare>=.5?'Some melodies kept bringing you back.':'You left plenty of space for the next unfamiliar song.'):'Your listening history traces the rhythm of this period.'};
    return {title, traits, description: lead
      ? '「' + lead.name + '」陪你最久。' + (r.metrics.repeatShare >= .5 ? '你的曲库里，有些旋律值得一次次重逢。' : '你为下一首陌生的旋律，留出了不少时间。')
      : '你的播放记录勾勒出这段日子的聆听节奏。'};
  }
  function dateNumber(key) { return Date.parse(key + 'T00:00:00Z') / DAY; }
  function durationIdeas(ms,en) {
    return [
      {unit:en?'films':'部电影', divisor: 120, text:en?'At two hours per film, this is how many screenings would fit into your listening time.':'按每部电影 2 小时换算，这段收听时光足够陪你看这么多场。'},
      {unit:en?'walks':'次散步', divisor: 30, text:en?'At 30 minutes per walk, your listening time could take you around the neighbourhood this many times.':'按每次散步 30 分钟换算，熟悉的街道可以再走这些回。'},
      {unit:en?'focus sessions':'个番茄钟', divisor: 25, text:en?'At 25 minutes each, this many focus sessions would fit into your listening time.':'按每轮专注 25 分钟换算，把收听时光折成这一叠小小的专注时段。'}
    ].map(x => ({unit: x.unit, text: x.text, value: Math.round(ms / 60000 / x.divisor * 10) / 10}));
  }
  function median(values) {
    if (!values.length) return 0;
    values.sort((a,b)=>a-b);
    const middle=Math.floor(values.length/2);
    return values.length%2 ? values[middle] : (values[middle-1]+values[middle])/2;
  }
  function sessionReport(rows) {
    // Estimated intervals occasionally overlap across devices. Sort by start time and compare
    // against the latest end in the cluster so an earlier, longer interval still bridges a gap.
    const intervals=rows.map(x=>({start:x.when-x.ms,end:x.when,ms:x.ms})).sort((a,b)=>a.start-b.start || a.end-b.end);
    const all=[];
    let current;
    for (const x of intervals) {
      if (!current || x.start-current.end > 1800000) {
        current={start:x.start,end:x.end,plays:0,ms:0,spanMs:0}; all.push(current);
      }
      current.end=Math.max(current.end,x.end); current.plays++; current.ms+=x.ms;
      current.spanMs=current.end-current.start;
    }
    const labels=['不足 15 分钟','15–不足 60 分钟','1–不足 3 小时','3 小时及以上'];
    const buckets=labels.map(label=>({label,plays:0,share:0}));
    for (const group of all) {
      const m=group.ms/60000;
      buckets[m<15?0:m<60?1:m<180?2:3].plays++;
    }
    for (const b of buckets) b.share=b.plays/(all.length || 1);
    const top=all.slice().sort((a,b)=>b.ms-a.ms || a.start-b.start).slice(0,5);
    return {count:all.length,medianMs:median(all.map(x=>x.ms)),medianPlays:median(all.map(x=>x.plays)),top,
      longest:top[0] || null,buckets};
  }
  function deepReport(data,r,rows,lang) {
    const en=isEn(lang);
    const fields=[['shuffle','随机播放'],['skipped','标记为跳过'],['offline','离线播放'],['incognito','隐身播放']];
    const flags=fields.map(([key,label])=>({key,label,yes:0,known:0,total:rows.length,share:null,coverage:0,ms:0}));
    const devices=new Map(), starts=new Map(), ends=new Map(), zeroEnds=new Map(), countries=new Map();
    const ids={music:new Set(),podcast:new Set(),book:new Set()}, editions=new Map();
    const identities={trackIds:0,episodeIds:0,chapterIds:0,musicWithId:0,musicTotal:0,episodeWithId:0,episodeTotal:0,sameNameGroups:0,examples:[]};
    const coverage={};
    for (const key of ['platform','reasonStart','reasonEnd','connectionRegion']) coverage[key]={known:0,total:rows.length,share:0};
    const monthMap=new Map(r.months.map(x=>[x.label,{label:x.label,newTracks:0,newArtists:0,firstPlays:0,returnPlays:0,namedPlays:0}]));
    const visits = new Map();
    const skipGroup=label=>({label,plays:0,known:0,yes:0,share:null,ms:0,avgMs:0});
    const modeGroups=[skipGroup('随机开启'),skipGroup('随机关闭')];
    const visitGroups=[skipGroup('导出中首次播放'),skipGroup('再次播放')];
    function addSkipGroup(group,x) {
      add(group,x.ms);
      if(typeof x.skipped==='boolean'){group.known++; if(x.skipped) group.yes++;}
    }
    let longestReturn=null;
    for (const x of rows) {
      for (const f of flags) {
        if (typeof x[f.key] !== 'boolean') continue;
        f.known++;
        if (x[f.key]) { f.yes++; f.ms+=x.ms; }
      }
      if(typeof x.shuffle==='boolean') addSkipGroup(modeGroups[x.shuffle?0:1],x);
      if (x.platform) {
        coverage.platform.known++;
        if (!devices.has(x.platform)) devices.set(x.platform,{label:x.platform,ms:0,plays:0,skipYes:0,skipKnown:0,shuffleYes:0,shuffleKnown:0});
        const d=devices.get(x.platform); add(d,x.ms);
        if (typeof x.skipped==='boolean') {d.skipKnown++; if (x.skipped) d.skipYes++;}
        if (typeof x.shuffle==='boolean') {d.shuffleKnown++; if (x.shuffle) d.shuffleYes++;}
      }
      if (x.reasonStart) {coverage.reasonStart.known++; tally(starts,x.reasonStart,x.reasonStart,'',x.ms);}
      if (x.reasonEnd) {coverage.reasonEnd.known++; tally(ends,x.reasonEnd,x.reasonEnd,'',x.ms);}
      if (x.connectionRegion) {
        coverage.connectionRegion.known++;
        tally(countries,x.connectionRegion,x.connectionRegion,'',x.ms);
      }
      if (x.contentId && ids[x.kind]) ids[x.kind].add(x.contentId);
      if (x.kind==='podcast') {identities.episodeTotal++; if (x.contentId) identities.episodeWithId++;}
      if (x.kind !== 'music') continue;
      identities.musicTotal++;
      if (x.contentId) identities.musicWithId++;
      const m=monthMap.get(x.day.slice(0,7));
      if (x.firstArtist) m.newArtists++;
      if (!x.title) continue;
      addSkipGroup(visitGroups[x.firstTrack?0:1],x);
      m.namedPlays++;
      if (x.firstTrack) {m.firstPlays++;m.newTracks++;}
      else m.returnPlays++;
      const key=JSON.stringify([x.title,x.by]);
      if (x.contentId) {
        if (!editions.has(key)) editions.set(key,{title:x.title,by:x.by,ids:new Set(),plays:0});
        const e=editions.get(key); e.ids.add(x.contentId); e.plays++;
      }
      if (!visits.has(key)) visits.set(key,{title:x.title,by:x.by,days:0,last:'',plays:0,ms:0});
      const song=visits.get(key); add(song,x.ms);
      if (x.day!==song.last){song.days++; song.last=x.day;}
      if (x.previousTrackDay && x.previousTrackDay!==x.day) {
        const gap=dateNumber(x.day)-dateNumber(x.previousTrackDay);
        if (!longestReturn || gap>longestReturn.days) longestReturn={title:x.title,by:x.by,days:gap,previous:x.previousTrackDay,date:x.day};
      }
    }
    for (const c of Object.values(coverage)) c.share=c.total?c.known/c.total:0;
    identities.trackIds=ids.music.size; identities.episodeIds=ids.podcast.size; identities.chapterIds=ids.book.size;
    const multi=Array.from(editions.values()).filter(e=>e.ids.size>1).sort((a,b)=>b.plays-a.plays);
    identities.sameNameGroups=multi.length;
    identities.examples=multi.slice(0,5).map(e=>({title:e.title,by:e.by,plays:e.plays,variants:e.ids.size}));
    const netNames=regionNames(lang), regionMs=Array.from(countries.values()).reduce((s,x)=>s+x.ms,0);
    const regions={coverage:coverage.connectionRegion,rows:ranking(countries).map(x=>({code:x.name,
      label:netNames?netNames.of(x.name):x.name,plays:x.plays,ms:x.ms,share:x.ms/regionMs}))};
    for (const f of flags) {f.share=f.known?f.yes/f.known:null; f.coverage=f.total?f.known/f.total:0;}
    const deviceMs=Array.from(devices.values()).reduce((sum,x)=>sum+x.ms,0);
    const deviceRows=Array.from(devices.values()).sort((a,b)=>b.ms-a.ms || b.plays-a.plays).map(d=>Object.assign(d,{
      share:deviceMs?d.ms/deviceMs:0, skipShare:d.skipKnown?d.skipYes/d.skipKnown:null,
      shuffleShare:d.shuffleKnown?d.shuffleYes/d.shuffleKnown:null}));
    function reasonRows(map) {
      const items=Array.from(map.values()).sort((a,b)=>b.plays-a.plays || b.ms-a.ms);
      const total=items.reduce((sum,x)=>sum+x.plays,0);
      return items.map(x=>({label:x.name,ms:x.ms,plays:x.plays,share:x.plays/total}));
    }
    const months=Array.from(monthMap.values());
    const discovery={newTracks:0,newArtists:0,firstPlays:0,returnPlays:0,namedPlays:0,months};
    for (const m of months) for (const key of ['newTracks','newArtists','firstPlays','returnPlays','namedPlays']) discovery[key]+=m[key];
    const zero={count:0,skipYes:0,skipKnown:0,ends:[]};
    for (const z of (data.zeroEvents || [])) if(z.day>=r.from && z.day<=r.to) {
      zero.count++;
      if(typeof z.skipped==='boolean'){zero.skipKnown++; if(z.skipped) zero.skipYes++;}
      if(z.reasonEnd) tally(zeroEnds,z.reasonEnd,z.reasonEnd,'',0);
    }
    zero.ends=reasonRows(zeroEnds);
    let anchor=null;
    for (const x of visits.values()) if(!anchor || x.days>anchor.days || (anchor.days===x.days && x.ms>anchor.ms)) anchor=x;
    const sessions=sessionReport(rows), highlights=[];
    const comparisons=[{key:'mode',label:'随机模式与跳过',rows:modeGroups},{key:'discovery',label:'初听、复听与跳过',rows:visitGroups}];
    for(const pair of comparisons) for(const group of pair.rows) {
      group.share=group.known?group.yes/group.known:null; group.avgMs=group.plays?group.ms/group.plays:0;
    }
    if (anchor && anchor.days>1) highlights.push({title:en?'The song you heard on the most days':'最常在日历上重逢的歌',
      text:en?'“'+anchor.title+'” appeared on '+anchor.days+' different days, with '+anchor.plays+' plays in total.':'《'+anchor.title+'》在 '+anchor.days+' 个不同日期响起，共 '+anchor.plays+' 次。'});
    if (longestReturn && longestReturn.days>=2) highlights.push({title:en?'The longest wait for a replay':'隔了最久的一次重逢',
      text:en?'“'+longestReturn.title+'” returned on '+longestReturn.date+', '+longestReturn.days+' days after its previous play on '+longestReturn.previous+'.':'《'+longestReturn.title+'》上次出现在 '+longestReturn.previous+'，'+longestReturn.days+' 天后于 '+longestReturn.date+' 再次播放。'});
    const peak=months.slice().sort((a,b)=>b.newArtists-a.newArtists || b.newTracks-a.newTracks)[0];
    if (peak && peak.newArtists) highlights.push({title:en?'The month you met the most artists':'认识新艺人最多的月份',
      text:en?'During the selected portion of '+peak.label+', '+peak.newArtists+(peak.newArtists===1?' artist':' artists')+' appeared in this export for the first time.':peak.label+' 的所选时段有 '+peak.newArtists+' 位艺人在这份导出中首次出现。'});
    if (deviceRows.length) highlights.push({title:en?'Your most-used platform':'最常用的播放平台',
      text:en?message(deviceRows[0].label,lang)+' accounted for '+pct(deviceRows[0].share)+' of listening time with a recorded platform, across '+deviceRows[0].plays.toLocaleString('en-US')+' positive-duration plays.':deviceRows[0].label+' 占已标记设备播放时长的 '+pct(deviceRows[0].share)+'，有 '+deviceRows[0].plays.toLocaleString()+' 条正时长记录。'});
    if(visitGroups.every(x=>x.known>=10)) highlights.push({title:en?'Skipping on first and repeat listens':'初听和重听时，你怎样切歌',
      text:en?'Among song plays with a skip flag, '+pct(visitGroups[0].share)+' of first plays and '+pct(visitGroups[1].share)+' of repeats were marked as skipped.':'在有跳过标记的歌曲播放中，初听有 '+pct(visitGroups[0].share)+' 标记为跳过，复听有 '+pct(visitGroups[1].share)+'。'});
    const startRows=reasonRows(starts),endRows=reasonRows(ends);
    if(en) {
      for(const list of [deviceRows,startRows,endRows,flags,sessions.buckets,zero.ends,comparisons,modeGroups,visitGroups])
        for(const row of list) row.label=message(row.label,lang);
    }
    return {devices:deviceRows,starts:startRows,ends:endRows,flags,coverage,regions,identities,discovery,sessions,zero,comparisons,highlights};
  }
  function report(data, range, language) {
    const en=isEn(language),lang=en?'en':'zh-CN';
    const {from = data.minDate, to = data.maxDate} = range || {};
    if (!/^\d{4}-\d\d-\d\d$/.test(from) || !/^\d{4}-\d\d-\d\d$/.test(to) || !Number.isFinite(dateNumber(from)) || !Number.isFinite(dateNumber(to))) throw Error(message('请选择有效日期。',lang));
    const artists = new Map(), tracks = new Map(), albums = new Map(), dayMap = new Map(), types = new Map();
    const selected=[];
    const genreMap = new Map(), tagMap = new Map(), monthMap = new Map();
    const r = {from,to,plays:0,totalMs:0,musicMs:0,musicPlays:0,stats:data.stats,
      daysInRange:Math.max(0,dateNumber(to)-dateNumber(from)+1),
      weekdays:weekdayNames.map(v=>bucket(message(v,lang))),hours:Array.from({length:24},(_,i)=>bucket(pad(i) + ':00')),
      heatmap:Array.from({length:7},()=>Array(24).fill(0))};
    const c = {artistMs:0,namedMs:0,named:0,night:0,weekend:0,shuffleN:0,shuffled:0,skipN:0,skipped:0,
      shuffleMusicN:0,shuffleMusic:0,twoMin:0,quarters:[0,0,0,0]};
    const startMonth = new Date(from.slice(0,7) + '-01T00:00:00Z');
    const endMonth = new Date(to.slice(0,7) + '-01T00:00:00Z');
    for (let d = startMonth; d <= endMonth; d.setUTCMonth(d.getUTCMonth()+1)) {
      const label = d.toISOString().slice(0,7);
      monthMap.set(label,bucket(label));
    }
    for (const x of data.records) {
      if (x.day < from || x.day > to) continue;
      selected.push(x);
      r.totalMs += x.ms; r.plays++;
      const month = x.day.slice(0,7);
      if (!dayMap.has(x.day)) dayMap.set(x.day,bucket(x.day));
      add(dayMap.get(x.day),x.ms); add(monthMap.get(month),x.ms);
      add(r.weekdays[x.weekday],x.ms); add(r.hours[x.hour],x.ms); r.heatmap[x.weekday][x.hour] += x.ms;
      if (x.hour < 6 || x.hour >= 22) c.night += x.ms;
      if (x.weekday >= 5) c.weekend += x.ms;
      if (x.shuffle !== null) { c.shuffleN++; if (x.shuffle) c.shuffled++; }
      if (x.skipped !== null) { c.skipN++; if (x.skipped) c.skipped++; }
      const mediaName = {music:x.video?'音乐视频':'音乐',podcast:x.video?'视频播客':'播客',book:'有声书',video:'视频',unknown:x.video?'视频':'其他内容'}[x.kind];
      tally(types,mediaName,mediaName,'',x.ms);
      if (x.kind !== 'music') continue;
      r.musicMs += x.ms; r.musicPlays++; c.quarters[Math.floor(x.hour/6)] += x.ms;
      if (x.ms >= 120000) c.twoMin++;
      if (x.shuffle !== null) { c.shuffleMusicN++; if (x.shuffle) c.shuffleMusic++; }
      if (x.by) { tally(artists,x.by,x.by,'',x.ms); c.artistMs += x.ms; }
      if (x.title) {
        tally(tracks,JSON.stringify([x.title,x.by]),x.title,x.by,x.ms);
        c.named++; c.namedMs += x.ms;
        for (const [tag,pattern] of titleTags) if (pattern.test(x.title)) tally(tagMap,tag,tag,'',x.ms);
      }
      if (x.album) tally(albums,JSON.stringify([x.album,x.by]),x.album,x.by,x.ms);
      for (const genre of new Set(x.genres)) tally(genreMap,genre,genre,'',x.ms);
    }
    r.topArtists = ranking(artists); r.topTracks = ranking(tracks); r.topAlbums = ranking(albums);
    r.artistCount = artists.size; r.trackCount = tracks.size; r.albumCount = albums.size;
    r.genres = ranking(genreMap); r.tags = ranking(tagMap);
    if(en){
      for(const tag of r.tags) tag.name=message(tag.name,lang);
      if(data.isDemo) for(const genre of r.genres) genre.name=message(genre.name,lang);
    }
    r.media = ranking(types).map(item => ({label:message(item.name,lang),ms:item.ms,plays:item.plays}));
    r.calendar = Array.from(dayMap.values()).sort((a,b) => a.label.localeCompare(b.label));
    r.months = Array.from(monthMap.values()); r.activeDays = dayMap.size;
    r.streak = 0; r.peakDay = null;
    let previous = -Infinity, streak = 0;
    for (const day of r.calendar) {
      const serial = dateNumber(day.label);
      streak = serial === previous + 1 ? streak + 1 : 1;
      previous = serial; r.streak = Math.max(r.streak,streak);
      if (!r.peakDay || day.ms > r.peakDay.ms) r.peakDay = day;
    }
    r.metrics = {repeatShare:c.named ? 1 - tracks.size/c.named : 0,
      topArtistShare:(r.topArtists[0]?.ms || 0)/(c.artistMs || 1),
      topFiveShare:r.topArtists.slice(0,5).reduce((a,x)=>a+x.ms,0)/(c.artistMs || 1),
      nightShare:c.night/(r.totalMs || 1),weekendShare:c.weekend/(r.totalMs || 1),
      shuffleShare:c.shuffleN ? c.shuffled/c.shuffleN : null,skipShare:c.skipN ? c.skipped/c.skipN : null};
    r.style = listeningStyle(r,c,en); r.mbti = persona(r,c,en); r.fun = durationIdeas(r.totalMs,en);
    r.deep=deepReport(data,r,selected,lang);
    return r;
  }
  // A deterministic fictional library lets every chart work before a personal import.
  function demo() {
    const state = emptyImport();
    const catalog = [
      ['林间来信','天光之前','独立流行',['晚风邮局','下一站海岸','城市慢镜头','路灯亮起之前']],
      ['北纬三十度','回声胶片','电子',['湖面上的霓虹','倒带至周五','潮线 (Remix)','留白']],
      ['潮汐电台','今天是蓝色','梦幻流行',['远处的蓝','交换日落','玻璃之海','夜航札记']],
      ['许木','纸上的晴天','民谣',['会呼吸的纸','一封未寄的信','楼下的小店 (Live)','中途下车']],
      ['雾岛三重奏','夜班列车','爵士',['午夜站台','五点以前','慢慢穿过街口','雨巷即兴']],
      ['星尘工坊','失重时刻','氛围电子',['月球漫步','低空飞行','风的背面','零点倒数']],
      ['南岸放映室','留声以后','器乐',['片尾曲','遇见以前 (Instrumental)','日光的速度','春汛']],
      ['松针乐队','长夏','摇滚',['再见，盛夏','奔向山顶','凌晨三点的风','山路 (Acoustic)']]
    ];
    let seed = 107243;
    const random = () => (seed = Math.imul(seed,1664525) + 1013904223 >>> 0) / 4294967296;
    for (let day = 0; day < 210; day++) {
      if (random() < .13) continue;
      const n = 3 + Math.floor(random() * 22) + Math.floor(day / 40);
      for (let i = 0; i < n; i++) {
        const performer = catalog[Math.floor(Math.pow(random(),1.85) * catalog.length)];
        const hour = random() < .58 ? 18 + Math.floor(random() * 6) : Math.floor(random() * 19);
        const when = new Date(2026,3,1 + day,hour,Math.floor(random()*60),Math.floor(random()*60)).valueOf();
        const podcast = random() < .035;
        state.records.push({when,ms:podcast ? 420000+Math.floor(random()*1200000) : 36000+Math.floor(random()*230000),
          kind:podcast?'podcast':'music',title:podcast?'和夜风散步':performer[3][Math.floor(random()*4)],
          by:podcast?'窗边放映':performer[0],album:podcast?'':performer[1],video:false,extended:true,
          shuffle:random()<.62,skipped:random()<.09,genres:podcast?[]:[performer[2]]});
      }
    }
    for (let i=0;i<state.records.length;i++) {
      const x=state.records[i];
      x.platform=['Android','Windows','iPhone / iPad','网页播放器'][i%11<6?0:i%11<9?1:i%11===9?2:3];
      x.reasonStart=i%5?'上条自然结束后续播':'点选条目';
      x.reasonEnd=x.skipped?'切到下一首':i%8?'曲目自然结束':'停止播放';
      x.offline=i%27===0; x.incognito=i%19===0;
      x.connectionRegion=['CN','JP','GB'][i%23===0?2:i%7===0?1:0];
      // Fictional 22-character IDs belong only to this deterministic demonstration.
      const nameKey=x.title+'|'+x.by+(i%193===0?'-alt':'');
      let code=17;
      for (const char of nameKey) code=(Math.imul(code,31)+char.charCodeAt(0))>>>0;
      x.contentId='Demo'+code.toString(36).padStart(18,'0');
    }
    state.stats.rawRows = state.records.length; state.stats.files = 1;
    const dataset = finish(state); dataset.isDemo = true;
    return dataset;
  }
  const importLocalized=(files,progress,lang)=>localized(()=>importFiles(files,progress?event=>progress({
    ...event,message:message(event.message,lang)
  }):undefined),lang);
  host.ListeningEngine = Object.freeze({importFiles:importLocalized,report,demo,message,
    readArchiveFiles:(file,predicate,lang)=>localized(()=>readArchiveFiles(file,typeof predicate==='function'?predicate:null),typeof predicate==='string'?predicate:lang),
    readHistoryJsonFiles:(file,lang)=>localized(()=>readHistoryJsonFiles(file),lang)});
})(typeof window === 'undefined' ? globalThis : window);
