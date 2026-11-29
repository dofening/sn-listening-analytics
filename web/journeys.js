(() => {
  'use strict';
  const locale = window.ListenLocale || {get:()=>'zh-CN',t:value=>value};
  const {t: uiText} = locale;
  const contexts = new WeakMap();
  const slots = () => [uiText('凌晨 00–06 时'), uiText('上午 06–12 时'), uiText('下午 12–18 时'), uiText('夜晚 18–24 时')];
  const numericFormats = {en:new Intl.NumberFormat('en',{maximumFractionDigits:1}), 'zh-CN':new Intl.NumberFormat('zh-CN',{maximumFractionDigits:1})};
  const n = value => numericFormats[locale.get()].format(value);
  const html = text => String(text == null ? '' : text).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
  const stamp = ms => new Date(ms).toLocaleString(locale.get(), {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false
  });
  function duration(ms) {
    if (ms < 1000) return n(ms) + uiText(' 毫秒');
    if (ms < 60000) return n(ms / 1000) + uiText(' 秒');
    if (ms < 3600000) return n(ms / 60000) + uiText(' 分钟');
    return n(ms / 3600000) + uiText(' 小时');
  }
  function interval(ms) {
    if (ms === 0) return uiText('两个结束时间相同');
    if (ms < 60000) return uiText('不到 1 分钟');
    if (ms < 3600000) return n(ms / 60000) + uiText(' 分钟');
    if (ms < 86400000) return n(ms / 3600000) + uiText(' 小时');
    return n(ms / 86400000) + uiText(' 天');
  }
  function normalize(value) {
    return String(value || '').normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
  }
  function firstTwo(a, b, value) {
    if (value < a) return [value, a];
    if (value < b) return [a, value];
    return [a, b];
  }

  // 艺人按署名、歌曲按标题和艺人匹配，沿用整个应用的排行口径。
  // 只扫描当前详情所需的行，不复制系统文件对象，也不保存播放记录。
  function analyze(records, { from, to }, selection) {
    if (!selection || !selection.name || !['track', 'artist'].includes(selection.type)) return null;
    let first = Infinity, second = Infinity, last = -Infinity, totalMs = 0, plays = 0;
    const dates = new Set(), months = new Map(), periodMs = [0, 0, 0, 0];
    const titles = new Map();
    for (const r of records || []) {
      if (r.kind !== 'music' || r.day < from || r.day > to || !r.day ||
          !Number.isFinite(r.ms) || r.ms <= 0 || !Number.isFinite(r.when)) continue;
      const hit = selection.type === 'artist' ? r.by === selection.name :
        r.title === selection.name && (r.by || '') === (selection.by || '');
      if (!hit) continue;
      [first, second] = firstTwo(first, second, r.when);
      last = Math.max(last, r.when);
      totalMs += r.ms;
      plays++;
      dates.add(r.day);
      const key = r.day.slice(0, 7);
      const month = months.get(key) || { key, ms: 0, plays: 0 };
      month.ms += r.ms;
      month.plays++;
      months.set(key, month);
      if (Number.isInteger(r.hour) && r.hour >= 0 && r.hour < 24) periodMs[Math.floor(r.hour / 6)] += r.ms;
      if (selection.type === 'artist' && r.title) titles.set(r.title, (titles.get(r.title) || 0) + r.ms);
    }
    if (!plays) return null;
    const monthsSorted = [...months.values()].sort((a, b) => a.key.localeCompare(b.key));
    return { first, last, nextGapMs: Number.isFinite(second) ? second - first : null,
      totalMs, plays, activeDays: dates.size, activeMonths: months.size, periodMs, months: monthsSorted,
      works: [...titles].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3)
    };
  }

  function renderResults(host, state) {
    const all = state.list[state.type], query = normalize(state.query);
    const found = [];
    for (let i = 0; i < all.length; i++) if (!query || all[i].search.includes(query)) found.push(i);
    const shown = found.slice(0, state.limit);
    const wrap = host.querySelector('[data-j-list]');
    wrap.innerHTML = shown.map(i => {
      const e = all[i];
      return '<button type="button" class="j-result" data-j-index="' + i + '" aria-pressed="' +
        (i === state.selected) + '"><span><strong>' + html(e.name) + '</strong>' +
        (e.by ? '<small>' + html(e.by) + '</small>' : '') + '</span><em>' + n(e.plays) + uiText(' 次</em></button>');
    }).join('');
    host.querySelector('[data-j-count]').textContent = found.length
      ? uiText('按收听时长排列，显示 ') + n(shown.length) + ' / ' + n(found.length) + uiText(' 项')
      : uiText('没有匹配的') + (state.type === 'artist' ? uiText('艺人') : uiText('歌曲')) + uiText('，可以缩短关键词试试。');
    host.querySelector('[data-j-more]').hidden = found.length <= shown.length;
  }

  function drawMonths(host, state) {
    const detail = state.detail, months = new Map(detail.months.map(m => [m.key, m]));
    const chosen = state.month;
    const year = chosen.slice(0, 4), list = [];
    for (let i = 1; i <= 12; i++) {
      const key = year + '-' + String(i).padStart(2, '0');
      if (key >= state.from.slice(0, 7) && key <= state.to.slice(0, 7)) {
        list.push(months.get(key) || { key, ms: 0, plays: 0 });
      }
    }
    const peak = Math.max(1, ...list.map(m => m.ms));
    const chart = host.querySelector('[data-j-chart]');
    chart.style.setProperty('--j-cols', list.length);
    chart.innerHTML = list.map(m => {
      const label = m.key + ' · ' + duration(m.ms) + ' · ' + n(m.plays) + uiText(' 次');
      return '<button class="j-month" type="button" data-j-month="' + m.key + '" aria-label="' + label +
        '" aria-pressed="' + (m.key === chosen) + '" title="' + label + '"><span class="j-stick"><i style="--j-h:' +
        (m.ms / peak * 100).toFixed(3) + '%" class="' + (m.ms ? '' : 'j-zero') + '"></i></span>' +
        '<span>' + Number(m.key.slice(-2)) + '</span></button>';
    }).join('');
    const m = months.get(chosen);
    host.querySelector('[data-j-month-reading]').textContent = chosen + ' · ' + duration(m ? m.ms : 0) +
      ' · ' + n(m ? m.plays : 0) + uiText(' 次');
  }

  function renderDetail(host, state) {
    const area = host.querySelector('[data-j-detail]');
    const row = state.list[state.type][state.selected];
    state.detail = row ? analyze(state.records, state, { type: state.type, name: row.name, by: row.by }) : null;
    if (!state.detail) {
      area.innerHTML = uiText('<p class="soft-note">所选范围里还没有具名音乐记录可供查看。</p>');
      return;
    }
    const d = state.detail, title = state.type === 'artist' ? uiText('艺人足迹') : uiText('歌曲履历');
    state.month = d.months[d.months.length - 1].key;
    const years = [...new Set(d.months.map(m => m.key.slice(0, 4)))].reverse();
    const year = state.month.slice(0, 4);
    const stats = [
      [uiText('累计收听'), duration(d.totalMs)], [uiText('播放记录'), n(d.plays) + uiText(' 次')],
      [uiText('活跃天数'), n(d.activeDays) + uiText(' 天')], [uiText('活跃月份'), n(d.activeMonths) + uiText(' 个月')]
    ];
    area.innerHTML = '<div class="j-detail-title"><span class="j-type">' + title + '</span><h3>' +
      html(row.name) + '</h3>' + (row.by ? '<p>' + html(row.by) + '</p>' : '') + '</div>' +
      '<div class="j-stats">' + stats.map(([label, v]) => '<div><small>' + label + '</small><strong>' + v + '</strong></div>').join('') +
      uiText('</div><div class="j-dates"><div><small>首次记录</small><strong>') + html(stamp(d.first)) + '</strong></div>' +
      uiText('<div><small>最近一次</small><strong>') + html(stamp(d.last)) + '</strong></div>' +
      uiText('<div><small>首次到下一次的间隔</small><strong>') +
      (d.nextGapMs == null ? uiText('仅 1 条，暂无法计算') : interval(d.nextGapMs)) + '</strong></div></div>' +
      uiText('<div class="j-chart-head"><h4>每月收听时长</h4>') +
      (years.length > 1 ? uiText('<label>年份 <select data-j-year aria-label="选择有收听记录的年份">') +
        years.map(y => '<option' + (y === year ? ' selected' : '') + '>' + y + '</option>').join('') +
        '</select></label>' : '<span>' + year + uiText(' 年</span>')) +
      '</div><div class="j-months" data-j-chart></div><p class="j-readout" data-j-month-reading aria-live="polite"></p>' +
      uiText('<h4 class="j-slot-title">常听时段</h4><div class="j-slots">') + slots().map((name, i) => {
        const share = d.periodMs[i] / d.totalMs * 100;
        return '<div><span>' + name + '</span><i><b style="width:' + share.toFixed(3) + '%"></b></i><em>' +
          n(share) + '%</em></div>';
      }).join('') + '</div>' + (d.works.length ? uiText('<div class="j-works"><h4>听得最久的作品</h4>') +
        d.works.map(([name, ms]) => '<div><span>' + html(name) + '</span><strong>' +
          duration(ms) + '</strong></div>').join('') + '</div>' : '') +
      uiText('<p class="j-source">仅统计 ') + html(state.from) + uiText(' 至 ') + html(state.to) +
      uiText(' 导出中时长大于零的音乐记录。“首次”“最近”和回听间隔均以本机时区的播放结束时间为准，反映当前范围内可见的历史。</p>');
    drawMonths(host, state);
  }

  function setType(host, state, type, index) {
    state.type = type;
    state.selected = index == null ? 0 : index;
    state.query = '';
    state.limit = 6;
    for (const b of host.querySelectorAll('[data-j-type]')) b.setAttribute('aria-pressed', String(b.dataset.jType === type));
    const search = host.querySelector('[data-j-search]');
    search.value = '';
    search.placeholder = type === 'artist' ? uiText('搜索艺人名称') : uiText('搜索歌曲或艺人名称');
    search.setAttribute('aria-label', search.placeholder);
    renderResults(host, state);
    renderDetail(host, state);
  }

  function select(host, selection) {
    const state = contexts.get(host);
    if (!state || !selection || !state.list[selection.type]) return false;
    const index = state.list[selection.type].findIndex(r => r.name === selection.name &&
      (selection.type === 'artist' || (r.by || '') === (selection.by || '')));
    if (index < 0) return false;
    setType(host, state, selection.type, index);
    // 外部排行中点选较靠后的作品时，仍在搜索结果中标出当前选择。
    if (index >= state.limit) {
      state.query = selection.name;
      host.querySelector('[data-j-search]').value = state.query;
      const term = normalize(state.query);
      state.limit = Math.max(state.limit, state.list[state.type].slice(0, index + 1).filter(r => r.search.includes(term)).length);
      renderResults(host, state);
    }
    return true;
  }

  function mount(host, dataset, report, initial) {
    if (!host || !dataset || !report) return;
    const buildList = rows => (rows || []).map(r => ({
      name: r.name, by: r.by || '', plays: r.plays, search: normalize(r.name + ' ' + (r.by || ''))
    }));
    const s = { records: dataset.records, from: report.from, to: report.to,
      list: { track: buildList(report.topTracks), artist: buildList(report.topArtists) } };
    contexts.set(host, s);
    host.innerHTML = uiText('<div class="card-head"><div><h2>歌曲履历与艺人足迹</h2><p>选一首歌或一位艺人，看看你们从哪天相遇，又在什么时候重逢。</p></div></div>') +
      uiText('<div class="j-layout"><div class="j-picker"><div class="j-switch" role="group" aria-label="履历类型">') +
      uiText('<button type="button" data-j-type="track">歌曲</button><button type="button" data-j-type="artist">艺人</button></div>') +
      '<input class="j-search" data-j-search type="search" autocomplete="off" maxlength="300">' +
      '<p class="j-count" data-j-count aria-live="polite"></p><div class="j-list" data-j-list></div>' +
      uiText('<button class="j-more" data-j-more type="button" hidden>显示更多</button></div>') +
      '<div class="j-detail" data-j-detail></div></div>';
    host.oninput = e => {
      if (!e.target.hasAttribute('data-j-search')) return;
      s.query = e.target.value;
      s.limit = 6;
      renderResults(host, s);
    };
    host.onchange = e => {
      if (!e.target.hasAttribute('data-j-year') || !s.detail) return;
      const year = e.target.value;
      const m = s.detail.months.filter(item => item.key.slice(0, 4) === year).pop();
      if (m) { s.month = m.key; drawMonths(host, s); }
    };
    host.onclick = e => {
      const b = e.target.closest('button');
      if (!b || !host.contains(b)) return;
      if (b.dataset.jType) setType(host, s, b.dataset.jType);
      else if (b.dataset.jIndex !== undefined) {
        const index = Number(b.dataset.jIndex);
        s.selected = index;
        renderResults(host, s);
        renderDetail(host, s);
        host.querySelector('[data-j-index="' + index + '"]')?.focus({ preventScroll: true });
      } else if (b.hasAttribute('data-j-more')) {
        s.limit += 12;
        renderResults(host, s);
      } else if (b.dataset.jMonth) {
        s.month = b.dataset.jMonth;
        drawMonths(host, s);
        host.querySelector('[data-j-month="' + s.month + '"]')?.focus({ preventScroll: true });
      }
    };
    if (!initial || !select(host, initial)) setType(host, s, s.list.track.length ? 'track' : 'artist');
  }
  function snapshot(host) {
    const s = contexts.get(host);
    if (!s) return null;
    const row=s.list[s.type][s.selected];
    return {type:s.type,name:row?.name,by:row?.by,query:s.query,limit:s.limit,month:s.month};
  }
  function restore(host,previous) {
    if (!previous || !select(host,previous)) return;
    const s=contexts.get(host);
    s.query=previous.query; s.limit=previous.limit;
    host.querySelector('[data-j-search]').value=s.query;
    renderResults(host,s);
    if (previous.month && previous.month>=s.from.slice(0,7) && previous.month<=s.to.slice(0,7)) {
      s.month=previous.month; drawMonths(host,s);
      const yearControl=host.querySelector('[data-j-year]');if(yearControl)yearControl.value=previous.month.slice(0,4);
    }
  }
  window.ListenJourneys = Object.freeze({ analyze, mount, select, snapshot, restore });
})();
