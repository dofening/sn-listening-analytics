// 从固定公开艺人样本的 Wikidata P136 声明生成。更新入口为 tools/build-genres.mjs。
// 结构化资料 CC0，https://www.wikidata.org/wiki/Wikidata:Licensing
(function () {
  'use strict';
  const data = __LISTENLENS_GENRE_DATA__;
  const styles = new Map(data.styles);
  const englishStyles = new Map(data.englishStyles);
  const entries = new Map();
  const exact = new Map();
  const loose = new Map();

  function canonical(name) {
    return String(name || '').normalize('NFKC').replace(/\s+/g, ' ').trim();
  }

  function key(name) {
    return canonical(name).toLowerCase().replace(/[\s.·・'’‐‑-]/g, '');
  }

  // 简写、大小写或标点折叠发生碰撞时保留歧义，避免把不同艺人混为一人。
  function register(index, spelling, id) {
    if (!spelling) return;
    if (!index.has(spelling)) index.set(spelling, id);
    else if (index.get(spelling) !== id) index.set(spelling, null);
  }

  for (const [qid, names, styleIds] of data.artists) {
    entries.set(qid, { qid, styleIds });
    for (const name of names) {
      register(exact, canonical(name), qid);
      register(loose, key(name), qid);
    }
  }

  function lookup(name) {
    const asTyped = canonical(name);
    const id = exact.has(asTyped) ? exact.get(asTyped) : loose.get(key(asTyped));
    return entries.get(id);
  }

  function analyze(artistRows, musicMs, lang) {
    const en=String(lang || window.ListenLocale?.get?.() || 'zh-CN').toLowerCase().startsWith('en');
    const totalMs = Math.max(0, Number(musicMs) || 0);
    const bucket = new Map();
    const matched = new Set();
    let matchedMs = 0;
    for (const row of artistRows || []) {
      const entry = lookup(row.name);
      if (!entry || !Number.isFinite(row.ms) || row.ms <= 0 || !totalMs) continue;
      matchedMs += row.ms;
      matched.add(entry.qid);
      for (const styleId of entry.styleIds) {
        if (!bucket.has(styleId)) {
          bucket.set(styleId, { qid: styleId, name: (en?englishStyles:styles).get(styleId), ms: 0, artists: new Map() });
        }
        const style = bucket.get(styleId);
        const amount = row.ms / entry.styleIds.length;
        style.ms += amount;
        const artist = style.artists.get(entry.qid) || {
          name: row.name, qid: entry.qid, ms: 0, sourceUrl: 'https://www.wikidata.org/wiki/' + entry.qid + '#P136'
        };
        artist.ms += amount;
        style.artists.set(entry.qid, artist);
      }
    }
    const genres = Array.from(bucket.values(), style => ({
      qid: style.qid, name: style.name, ms: style.ms, share: style.ms / totalMs,
      artists: Array.from(style.artists.values()).sort((a, b) => b.ms - a.ms)
    })).sort((a, b) => b.ms - a.ms || a.qid.localeCompare(b.qid));
    return {
      totalMs, matchedMs, matchedArtists: matched.size, coverage: totalMs ? matchedMs / totalMs : 0,
      unmatchedMs: Math.max(0, totalMs - matchedMs), genres, source: en?'Wikidata · P136 (artist genre)':'Wikidata · P136（艺人曲风）'
    };
  }

  window.ListenGenres = Object.freeze({ analyze, dictionarySize: entries.size });
}());
