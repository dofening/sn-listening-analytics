(() => {
    'use strict';
  const {t: uiText, template: localizedTemplate} = window.ListenLocale;
    const $ = (selector, host = document) => host.querySelector(selector);
    const main = $('#main');
    const overlay = $('#overlay');
    const dialogContent = $('#dialogContent');
    const engine = window.ListeningEngine;
    const icons = {
        insights: '<path d="M3 19h18M5 15l5-6 4 3 5-8"/><circle cx="10" cy="9" r="1"/><circle cx="14" cy="12" r="1"/><path d="M16 4h3v3"/>',
        grid: '<rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/>',
        rhythm: '<path d="M3 10v4m4-8v12m5-16v20m5-16v12m4-8v4"/>',
        ranks: '<path d="M4 20h17M5 16v-4h3v4m3 0V4h3v12m3 0V8h3v8"/>',
        persona: '<circle cx="12" cy="12" r="8.4"/><path d="m9 15 1.8-5.2L16 8l-1.9 5.1Z"/>',
        shield: '<path d="M12 3 4 6v6c0 4 3.4 7.2 8 9 4.6-1.8 8-5 8-9V6Z"/><path d="m8.5 12 2.4 2.5 4.9-5.3"/>',
        upload: '<path d="M12 16V3m-5 5 5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
        calendar: '<rect x="3.5" y="5.5" width="17" height="15" rx="2.5"/><path d="M7.5 3v5m9-5v5M4 10.3h16"/>',
        chevron: '<path d="m7.5 10 4.5 4.5 4.5-4.5"/>', right: '<path d="m9 5 7 7-7 7"/>', left: '<path d="m15 5-7 7 7 7"/>',
        close: '<path d="m6 6 12 12M6 18 18 6"/>', headphone: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="12" width="4.5" height="8" rx="2"/><rect x="16.5" y="12" width="4.5" height="8" rx="2"/>',
        artist: '<circle cx="11" cy="8" r="3.5"/><path d="M4.5 20a6.5 6.5 0 0 1 13 0m1-13a3 3 0 0 1 0 5.5"/>',
        play: '<circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4Z"/>',
        note: '<path d="M10 18V6l10-2v12m-10-5 10-2"/><ellipse cx="7" cy="18" rx="3" ry="2.5"/><ellipse cx="17" cy="16" rx="3" ry="2.5"/>',
        info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>', file: '<path d="M6 3h8l4 4v14H6Z"/><path d="M14 3v5h4m-9 5h6m-6 3h4"/>',
        search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>', fire: '<path d="M13 2c.8 5.2 6 7.2 6 12.6A7.1 7.1 0 0 1 5 14.5c0-2.3 1.3-5.1 4.5-7.8-.2 2.3.4 3.3 1.3 4.2C12.5 8.4 13.3 6 13 2Z"/>'
    };
    const icon = key => `<svg class="ico" aria-hidden="true" viewBox="0 0 24 24">${icons[key] || ''}</svg>`;
    document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon); });
    const pages = {
        overview: { get name() { return uiText('聆听总览'); }, get short() { return uiText('总览'); }, en: 'Listening overview', icon: 'grid' },
        insights: { get name() { return uiText('深度洞察'); }, get short() { return uiText('洞察'); }, en: 'Listening insights', icon: 'insights' },
        rhythm: { get name() { return uiText('聆听节奏'); }, get short() { return uiText('节奏'); }, en: 'Listening rhythm', icon: 'rhythm' },
        ranks: { get name() { return uiText('作品排行'); }, get short() { return uiText('排行'); }, en: 'Your listening charts', icon: 'ranks' },
        persona: { get name() { return uiText('音乐人格'); }, get short() { return uiText('人格'); }, en: 'Listening identity', icon: 'persona' }
    };
    const rankTypes = { get topArtists() {return uiText('艺人')}, get topTracks() {return uiText('歌曲')}, get topAlbums() {return uiText('专辑')} };
    const state = { dataset: null, report: null, demo: true, page: 'overview', filter: {}, rangeName: 'all', trend: 'months', trendIndex: null, rank: 'topArtists', query: '', limit: 25, dialog: null, loading: false };
    let priorFocus = null, toastTimer, importStatus = '', dragDepth = 0;
    const escape = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const fmt = value => new Intl.NumberFormat(window.ListenLocale.get(), { maximumFractionDigits: 1 }).format(Number(value) || 0);
    const pct = v => `${Math.round(Math.max(0, Math.min(1, Number(v) || 0)) * 100)}%`;
    function duration(ms) {
        if (!ms)
            return uiText('0 分钟');
        if (ms < 60000)
            return localizedTemplate`${fmt(ms / 1000)} 秒`;
        if (ms < 3600000)
            return localizedTemplate`${fmt(ms / 60000)} 分钟`;
        return localizedTemplate`${fmt(ms / 3600000)} 小时`;
    }
    function labelRange(key) {
        if (key === 'all') return uiText('全部时间');
        if (key === 'custom') return uiText('自定义');
        return window.ListenLocale.isEnglish() ? String(key) : key + ' 年';
    }
    const dateShort = value => {
        if (!value) return '';
        if (!window.ListenLocale.isEnglish()) return String(value).replace(/-/g, '.');
        return new Intl.DateTimeFormat('en-US', {month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(value + 'T00:00:00Z'));
    };
    const dayTime = d => Date.parse(String(d).slice(0, 10) + 'T00:00:00Z');
    const isoDay = ms => new Date(ms).toISOString().slice(0, 10);
    const dayMs = 86400000;
    const dayNames = () => [uiText('周一'), uiText('周二'), uiText('周三'), uiText('周四'), uiText('周五'), uiText('周六'), uiText('周日')];
    const colors = ['#e9e6db', '#f2d5bf', '#e8aa88', '#d77457', '#b44a3c', '#792d2a'];
    function heatColor(value, max) { return colors[value > 0 && max > 0 ? Math.min(colors.length - 1, Math.ceil(Math.sqrt(value / max) * (colors.length - 1))) : 0]; }
    function toast(message) { const el = $('#notice'); el.textContent = message; el.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 3600); }
    function navHTML(mobile) { return Object.keys(pages).map(id => { const p = pages[id]; return `<button class="nav-btn ${state.page === id ? 'active' : ''}" data-page="${id}" type="button" aria-label="${p.name}" title="${p.name}" ${state.page === id ? 'aria-current="page"' : ''}>${icon(p.icon)}<span class="nav-text">${mobile ? p.short : p.name}</span></button>`; }).join(''); }
    function updateNav() {
        $('.desktop-nav').innerHTML = navHTML(false);
        $('.mobile-nav').innerHTML = navHTML(true);
        $('#crumbName').textContent = pages[state.page].name;
        $('#rangeLabel').textContent = labelRange(state.rangeName);
        $('#rangeOpen').setAttribute('aria-label', uiText('选择时间范围，当前为') + labelRange(state.rangeName));
    }
    function go(page, record = true) {
        if (!pages[page] || state.loading)
            return;
        const changed = state.page !== page;
        state.page = page;
        if (record && location.hash !== '#' + page) {
            try {
                history.pushState({ page }, '', '#' + page);
            }
            catch (_) { }
        }
        render();
        if (changed) {
            window.scrollTo(0, 0);
            main.focus({ preventScroll: true });
        }
    }
    function cardHead(title, sub = '', action = '') { return `<div class="card-head"><div><h2>${escape(title)}</h2>${sub ? `<p>${escape(sub)}</p>` : ''}</div>${action}</div>`; }
    function link(page, label) { return `<button type="button" class="head-link" data-page="${page}">${label}${icon('right')}</button>`; }
    function kpi(label, value, unit, key) { return `<div class="kpi"><div class="kpi-label">${icon(key)}${label}</div><div class="kpi-line"><strong>${escape(value)}</strong><small>${unit}</small></div></div>`; }
    function rankName(item, long) {
        if (!long || state.rank === 'topAlbums' || !window.ListenJourneys)
            return `<div class="rank-name" title="${escape(item.name)}">${escape(item.name)}</div>`;
        const kind = state.rank === 'topArtists' ? 'artist' : 'track';
        return localizedTemplate`<button type="button" class="rank-name journey-link" data-journey="${kind}" data-title="${escape(item.name)}" data-by="${escape(item.by)}" title="查看聆听足迹" aria-label="查看${escape(item.name)}的聆听足迹">${escape(item.name)} <span aria-hidden="true">↗</span></button>`;
    }
    function rowList(items, limit, long = false, offset = 0) {
        if (!items.length)
            return uiText('<div class="empty">这段时间没有可展示的记录。</div>');
        const max = Math.max(1, ...items.slice(0, limit).map(x => x.ms));
        return `<div class="rank-list ${long ? 'long-ranks' : ''}">${items.slice(0, limit).map((item, i) => `<div class="rank-row"><span class="rank-pos">${String(item.position || i + offset + 1).padStart(2, '0')}</span><div class="rank-main">${rankName(item,long)}${item.by ? `<div class="rank-by" title="${escape(item.by)}">${escape(item.by)}</div>` : ''}<div class="bar-track"><i class="bar-fill" style="width:${pct(item.ms / max)}"></i></div></div><span class="rank-value">${duration(item.ms)}${long ? localizedTemplate`<small>${fmt(item.plays)} 次</small>` : ''}</span></div>`).join('')}</div>`;
    }
    function hero(r) {
        const useMinutes = r.totalMs > 0 && r.totalMs < 3600000;
        const minutes = r.totalMs / 60000;
        const msg = minutes >= 2880 ? localizedTemplate`把散落在日常里的耳机时光接起来，足足有约 ${fmt(minutes / 1440)} 个昼夜。` : minutes >= 45 ? localizedTemplate`按一杯咖啡 15 分钟，这段时间够你慢慢喝完约 ${fmt(Math.floor(minutes / 15))} 杯咖啡。` : minutes > 0 ? localizedTemplate`戴上耳机的这段时间，相当于约 ${fmt(minutes / 5)} 次五分钟的小憩。` : uiText('选一段有播放记录的日子，再来看看音乐陪伴了你多久。');
        const wave = Array.from({ length: 115 }, (_, i) => `<i style="height:${Math.round(9 + Math.abs(Math.sin(i * .35) * Math.cos(i * .074)) * 85)}%"></i>`).join('');
        return localizedTemplate`<section class="hero" aria-label="累计聆听时间"><div class="hero-copy"><div class="hero-cap">${icon('headphone')}声音陪了你</div><div class="hero-value"><span class="big-number">${fmt(useMinutes ? minutes : minutes / 60)}</span><span class="unit">${useMinutes ? uiText('分钟') : uiText('小时')}</span></div><p class="hero-comment">${msg}</p><p class="hero-period">${dateShort(r.from)} — ${dateShort(r.to)}<span class="hero-music">其中音乐 ${duration(r.musicMs)}</span></p></div><div class="hero-wave" aria-hidden="true">${wave}</div><div class="disc-art" aria-hidden="true"><div class="vinyl"></div><div class="groove-mark"></div><div class="disc-label"><b>S-N</b><i></i><small>STEREO • 33⅓</small></div></div></section>`;
    }
    function trend() { return `<article class="card">${cardHead(uiText('聆听趋势'), uiText('每个点代表这段时间的播放时长。'), localizedTemplate`<div class="switcher" aria-label="趋势粒度"><button data-trend="months" aria-pressed="${state.trend === 'months'}" class="${state.trend === 'months' ? 'selected' : ''}">月</button><button data-trend="days" aria-pressed="${state.trend === 'days'}" class="${state.trend === 'days' ? 'selected' : ''}">日</button></div>`)}<div id="trendArea" class="trend-wrap"></div></article>`; }
    function fun(r) {
        if (!r.fun.length)
            return '';
        return `<section class="card section-gap">${cardHead(uiText('把时间换个说法'), uiText('用一些熟悉的小事，量一量这段聆听时光。'))}<div class="fun-grid">${r.fun.map(x => `<div class="fun-tile"><strong>${escape(typeof x.value === 'number' ? fmt(x.value) : x.value)}</strong><span class="fun-unit">${escape(x.unit)}</span><p>${escape(x.text)}</p></div>`).join('')}</div></section>`;
    }
    function overview(r) {
        const traits = r.style.traits || [];
        return hero(r) + localizedTemplate`<section class="kpis" aria-label="聆听统计">${kpi(uiText('有效播放'), fmt(r.plays), uiText('次'), 'play')}${kpi(uiText('活跃天数'), fmt(r.activeDays), uiText('天'), 'calendar')}${kpi(uiText('听过的艺人'), fmt(r.artistCount), uiText('位'), 'artist')}${kpi(uiText('听过的歌曲'), fmt(r.trackCount), uiText('首'), 'note')}</section>${window.ListenInsights.preview(r)}<div class="grid main-grid">${trend()}<article class="card">${cardHead(uiText('常听艺人'), uiText('按累计播放时长排序。'), link('ranks', uiText('完整排行')))}${rowList(r.topArtists, 4)}</article></div>${fun(r)}<div class="grid equal section-gap"><article class="card">${cardHead(uiText('你的听歌风格'), r.style.title, link('persona', uiText('查看解读')))}<p class="soft-note">${escape(r.style.description)}</p>${traits.length ? `<div class="chips" style="margin-top:12px">${traits.slice(0, 3).map(x => `<span class="chip">${escape(x.title)}</span>`).join('')}</div>` : ''}</article><article class="card">${cardHead(uiText('音乐 MBTI'), uiText('基于播放行为的趣味画像。'), link('persona', uiText('查看依据')))}<div class="mini-persona"><span class="mbti-code">${escape(r.mbti.code)}</span><div><h3>${escape(r.mbti.title)}</h3></div></div></article></div>`;
    }
    function trendData(r) {
        if (state.trend === 'months')
            return r.months;
        const start = Math.max(dayTime(r.from), dayTime(r.to) - 29 * dayMs), end = dayTime(r.to), slots = new Map(r.calendar.map(x => [x.label, x]));
        const result = [];
        if (!Number.isFinite(start + end))
            return result;
        for (let t = start; t <= end; t += dayMs) {
            const key = isoDay(t);
            result.push(slots.get(key) || { label: key, ms: 0, plays: 0 });
        }
        return result;
    }
    function trendDisplay(index) {
        const host = $('#trendArea');
        if (!host)
            return;
        const list = trendData(state.report);
        if (!list.length) {
            host.innerHTML = uiText('<p class="empty">当前范围没有可绘制的记录。</p>');
            return;
        }
        const W = 500, H = 156, padX = 7, padY = 11, baseline = H - 9, max = Math.max(...list.map(x => x.ms), 1);
        const points = list.map((v, i) => [list.length === 1 ? W / 2 : padX + i * (W - padX * 2) / (list.length - 1), baseline - v.ms / max * (H - padY - 13)]);
        const selected = Number.isInteger(index) ? Math.max(0, Math.min(index, list.length - 1)) : Math.max(0, list.length - 1);
        state.trendIndex = selected;
        const point = points[selected], item = list[selected], coords = points.map(p => p.map(v => v.toFixed(2)).join(',')).join(' ');
        const ticks = [.05, .35, .65, 1].map(v => `<line x1="0" y1="${v * baseline}" x2="500" y2="${v * baseline}" stroke="#e8e5da" stroke-dasharray="3 4"/>`).join('');
        host.innerHTML = localizedTemplate`<div class="plot-frame"><div class="plot-y" aria-hidden="true"><span>${duration(max === 1 ? 0 : max)}</span><span>${duration(max === 1 ? 0 : max / 2)}</span><span>0</span></div><svg id="trendPlot" class="trend-graph" role="slider" aria-label="按日期查看聆听时长" aria-valuemin="1" aria-valuemax="${list.length}" aria-valuenow="${selected + 1}" aria-valuetext="${escape(item.label)}，${duration(item.ms)}" tabindex="0" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><defs><linearGradient id="areaColor" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="#d64c37" stop-opacity=".26"/><stop offset="100%" stop-color="#d64c37" stop-opacity=".025"/></linearGradient></defs>${ticks}<polygon points="${points[0][0]},${baseline} ${coords} ${points[points.length - 1][0]},${baseline}" fill="url(#areaColor)"/><polyline points="${coords}" fill="none" stroke="#c74534" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/><line x1="${point[0]}" x2="${point[0]}" y1="${point[1]}" y2="${baseline}" stroke="#a75f48" stroke-dasharray="3 4"/><circle cx="${point[0]}" cy="${point[1]}" r="4" fill="#ba3c2e" stroke="#fffaf1" stroke-width="2"/></svg></div><div class="chart-axis">${[...new Set([0, Math.floor((list.length - 1) / 2), list.length - 1])].map(i => `<span>${escape(list[i].label)}</span>`).join('')}</div><div class="plot-footer"><span class="chart-readout">${escape(item.label)} · ${duration(item.ms)} · ${fmt(item.plays)} 次</span><div class="chart-controls"><button data-step="-1" aria-label="上一个数据点">${icon('left')}</button><button data-step="1" aria-label="下一个数据点">${icon('right')}</button></div></div>${state.trend === 'days' ? uiText('<p class="soft-note">展示所选范围末尾最多 30 天。</p>') : ''}`;
    }
    function legend() { return localizedTemplate`<div class="heat-legend" aria-hidden="true">少 ${colors.map(c => `<i style="background:${c}"></i>`).join('')} 多</div>`; }
    function hourlyHeat(r) {
        const matrix = r.heatmap, max = Math.max(0, ...matrix.flat());
        const head = '<span></span>' + Array.from({ length: 24 }, (_, i) => `<span class="heat-label">${i % 4 === 0 ? String(i).padStart(2, '0') : ''}</span>`).join('');
        const rows = matrix.map((row, d) => `<span class="heat-label">${dayNames()[d]}</span>${row.map((x, h) => {
            const desc = `${dayNames()[d]} ${String(h).padStart(2, '0')}:00–${String(h).padStart(2, '0')}:59 · ${duration(x)}`;
            return `<button class="heat-cell" style="background:${heatColor(x, max)}" data-heat="${escape(desc)}" title="${escape(desc)}" aria-label="${escape(desc)}"></button>`;
        }).join('')}`).join('');
        return `<article class="card">${cardHead(uiText('每周的聆听时钟'), uiText('选中任意色块，查看当天该小时的累计时长。'))}<div class="heat-scroll"><div class="heat-grid">${head}${rows}</div></div>${legend()}<p class="heat-report" aria-live="polite">${max ? uiText('最深的格子是你最常驻足的时段。') : uiText('当前范围还没有播放记录。')}</p></article>`;
    }
    function calendarCard(r) {
        const end = dayTime(r.to);
        if (!Number.isFinite(end))
            return '';
        const first = Math.max(dayTime(r.from), end - 364 * dayMs);
        if (!Number.isFinite(first))
            return '';
        const calMap = new Map(r.calendar.map(x => [x.label, x]));
        const pads = (new Date(first).getUTCDay() + 6) % 7;
        const cells = [];
        let max = 0;
        for (let t = first; t <= end; t += dayMs) {
            const key = isoDay(t), v = calMap.get(key) || { label: key, ms: 0, plays: 0 };
            cells.push(v);
            max = Math.max(max, v.ms);
        }
        return localizedTemplate`<article class="card section-gap">${cardHead(uiText('聆听日历'), uiText('每格一天，按列从周一到周日排列。'))}<div class="calendar-wrap"><div class="calendar-grid">${'<i></i>'.repeat(pads)}${cells.map(v => { const hint = localizedTemplate`${v.label} · ${duration(v.ms)} · ${fmt(v.plays)} 次`; return `<button class="cal-day" data-heat="${escape(hint)}" aria-label="${escape(hint)}" title="${escape(hint)}" style="background:${heatColor(v.ms, max)}"></button>`; }).join('')}</div></div><div class="calendar-period">${dateShort(isoDay(first))} — ${dateShort(r.to)} · 显示所选范围末尾最多 365 天</div>${legend()}<p class="heat-report" aria-live="polite">选择一天查看详细记录。</p></article>`;
    }
    function rhythm(r) {
        const max = Math.max(1, ...r.weekdays.map(x => x.ms));
        return `<div class="kpis" style="margin-top:0">${kpi(uiText('连续聆听'), fmt(r.streak), uiText('天'), 'fire')}${kpi(uiText('活跃天均'), duration(r.totalMs / Math.max(1, r.activeDays)), '', 'clock')}${kpi(uiText('周末时长占比'), pct(r.metrics.weekendShare), '', 'calendar')}${kpi(uiText('最长的一天'), duration(r.peakDay ? r.peakDay.ms : 0), '', 'headphone')}</div><div class="rhythm-grid">${hourlyHeat(r)}<article class="card">${cardHead(uiText('一周分布'), uiText('按当地时间累计播放时长。'))}<div class="weekday-list">${r.weekdays.map(x => `<div class="week-row"><span>${escape(x.label)}</span><span class="bar-track"><i class="bar-fill" style="width:${pct(x.ms / max)}"></i></span><span>${duration(x.ms)}</span></div>`).join('')}</div></article></div>${calendarCard(r)}<div class="grid equal section-gap">${trend()}<article class="card">${cardHead(uiText('播放内容构成'), uiText('依照导出记录中的媒体类型统计。'))}${r.media.length ? r.media.map(x => `<div class="media-row"><span>${escape(x.label)}</span><div class="bar-track"><i class="bar-fill" style="width:${pct(x.ms / r.totalMs)}"></i></div><span>${duration(x.ms)}</span></div>`).join('') : uiText('<p class="empty">暂无内容记录。</p>')}${r.peakDay ? localizedTemplate`<p class="soft-note">播放最久的一天是 ${escape(r.peakDay.label)}，累计 ${duration(r.peakDay.ms)}。</p>` : ''}</article></div>`;
    }
    function ranks() {
        return localizedTemplate`<section class="card">${cardHead(uiText('我的排行榜'), uiText('按累计播放时长排序，同一作品的多次播放会合并统计。'))}<div class="rank-toolbar"><div class="switcher" aria-label="排行类别">${Object.keys(rankTypes).map(key => `<button data-rank="${key}" class="${state.rank === key ? 'selected' : ''}" aria-pressed="${state.rank === key}">${rankTypes[key]}</button>`).join('')}</div><label class="search">${icon('search')}<input type="search" id="rankSearch" aria-label="搜索排行" placeholder="搜索名称或艺人" value="${escape(state.query)}"></label></div><div id="ranksBody"></div></section><section class="card section-gap" id="journeyPanel" tabindex="-1"></section>`;
    }
    function drawRanks() {
        const host = $('#ranksBody');
        if (!host)
            return;
        const needle = state.query.trim().toLocaleLowerCase(), source = state.report[state.rank] || [];
        const rows = source.map((v, i) => Object.assign({ position: i + 1 }, v)).filter(x => !needle || `${x.name} ${x.by || ''}`.toLocaleLowerCase().includes(needle));
        host.innerHTML = rows.length ? rowList(rows, state.limit, true) + localizedTemplate`<div class="more-row"><span class="soft-note">已显示 ${Math.min(state.limit, rows.length)} / ${fmt(rows.length)} 项</span> ${rows.length > state.limit ? uiText('<button class="text-btn" data-act="more">显示更多</button>') : ''}</div>` : `<div class="empty">${needle ? uiText('没有匹配的名称。') : uiText('当前文件没有这类可识别的记录。')}</div>`;
    }
    function genreCard(r) {
        const genre = window.ListenGenres && window.ListenGenres.analyze(r.topArtists, r.musicMs);
        const explicit = r.genres || [], tags = r.tags || [];
        const source = genre && genre.source ? genre.source : 'Wikidata · P136';
        return localizedTemplate`<section class="card section-gap">${cardHead(uiText('艺人代表曲风'), uiText('根据离线艺人资料，估算常听艺人所关联的音乐类型。'))}${genre && genre.genres.length ? `<div class="rank-list">${genre.genres.slice(0, 8).map((v, i) => `<div class="rank-row"><span class="rank-pos">${String(i + 1).padStart(2, '0')}</span><div class="rank-main"><div class="rank-name">${escape(v.name)}</div><div class="rank-by">${(v.artists || []).slice(0, 3).map(a => escape(a.name)).join(" · ")}</div><div class="bar-track"><i class="bar-fill" style="width:${pct(v.share)}"></i></div></div><span class="rank-value">${pct(v.share)}</span></div>`).join('')}</div>` : uiText('<p class="soft-note">当前记录中的艺人尚未匹配到离线曲风资料。下方仍可根据实际播放行为解读你的偏好。</p>')}<p class="source-note">来源为 ${escape(source)}。匹配 ${fmt(genre ? genre.matchedArtists : 0)} 位艺人，覆盖音乐时长的 ${pct(genre ? genre.coverage : 0)}。同一艺人的多种风格均分时长，百分比按全部音乐时长计算。此处是艺人层面的估算。</p>${explicit.length ? localizedTemplate`<div class="block-head"><h2>文件中的曲风标签</h2></div><div class="chips">${explicit.slice(0, 12).map(x => `<span class="chip">${escape(x.name)} · ${duration(x.ms)}</span>`).join('')}</div>` : ''}${tags.length ? localizedTemplate`<div class="block-head"><h2>作品标题线索</h2><p>来自标题中的现场、混音等版本标记。</p></div><div class="chips">${tags.slice(0, 10).map(x => localizedTemplate`<span class="chip">${escape(x.name)} · ${fmt(x.plays)} 次</span>`).join('')}</div>` : ''}</section>`;
    }
    function personality(r) {
        const m = r.mbti, s = r.style;
        return `<article class="persona"><div><div class="eyebrow">Music personality</div><div class="mbti-code">${escape(m.code)}</div></div><div><h2>${escape(m.title)}</h2><p>${escape(m.description)}</p></div></article><section class="card section-gap">${cardHead(uiText('四个字母怎么来的'), uiText('这些分值描述当前时间段的听歌行为，仅供娱乐，不用于心理测评。'))}<div class="axis-grid">${m.axes.map(a => `<article class="axis-card"><div class="axis-head"><h3>${escape(a.letter)} / ${escape(a.opposite)} · ${escape(a.label)}</h3><strong>${fmt(a.score)}</strong></div><div class="axis-track"><i class="axis-fill" style="width:${pct(a.score / 100)}"></i></div><p>${escape(a.reason)}</p></article>`).join('') || uiText('<p class="soft-note">需要有音乐播放记录才能生成四维画像。</p>')}</div></section>${genreCard(r)}<section class="card section-gap">${cardHead(s.title, s.description)}<div class="trait-grid">${s.traits.map(x => `<div class="trait"><h3>${escape(x.title)}</h3><p>${escape(x.text)}</p></div>`).join('')}</div></section>`;
    }
    function render() {
        updateNav();
        if (!state.report)
            return;
        const r = state.report, p = pages[state.page];
        const warnings = state.dataset.warnings || [];
        const warning = warnings.length ? `<div class="warning">${icon('info')}<div>${warnings.map(w => escape(engine.message ? engine.message(w) : w)).join('<br>')}</div></div>` : '';
        main.innerHTML = localizedTemplate`<div class="page-enter"><div class="mast"><div><p class="eyebrow">${p.en}</p><h1>${p.name}</h1></div><span class="source-pill ${state.demo ? '' : 'live'}">${state.demo ? uiText('演示数据') : uiText('已导入档案')}</span></div>${warning}${({ overview, insights: () => '<div id="deepPanel"></div><div id="periodLab" class="section-gap" tabindex="-1"></div>', rhythm, ranks, persona: personality }[state.page])(r)}<footer class="data-foot"><span>本地时区 · ${escape(Intl.DateTimeFormat().resolvedOptions().timeZone || uiText('设备时间'))}<br>${r.stats ? localizedTemplate`有效播放按大于零的时长统计。完整档案共 ${fmt(r.stats.rawRows)} 条原始记录 · 零时长 ${fmt(r.stats.zeroRows)} 条 · 无效 ${fmt(r.stats.invalidRows)} 条 · 重复 ${fmt(r.stats.duplicateRows)} 条` : ''}</span><b>S-N听歌数据分析</b></footer></div>`;
        trendDisplay(state.trendIndex);
        drawRanks();
        if (state.page === 'insights') {
            window.ListenInsights.mount(document.querySelector('#deepPanel'), r);
            if (window.PeriodLab) window.PeriodLab.mount(document.querySelector('#periodLab'), state.dataset, r);
        }
        if (state.page === 'ranks' && window.ListenJourneys)
            window.ListenJourneys.mount(document.querySelector('#journeyPanel'), state.dataset, r);
    }
    function applyDataset(dataset, isDemo) {
        const report = engine.report(dataset, {});
        Object.assign(state, { dataset, report, demo: isDemo, filter: {}, rangeName: 'all', page: 'overview', query: '', limit: 25, trend: 'months', trendIndex: null, rank: 'topArtists' });
        try {
            history.replaceState({ page: 'overview' }, '', '#overview');
        }
        catch (_) { }
        render();
        window.scrollTo(0, 0);
    }
    function refreshLanguage() {
        if (!state.dataset) return;
        const y=window.scrollY;
        const journey=window.ListenJourneys?.snapshot($('#journeyPanel'));
        const deep=$('#deepPanel');
        const reason=deep?.querySelector('[data-reason][aria-pressed="true"]')?.dataset.reason;
        const month=deep?.querySelector('[data-di-month][aria-pressed="true"]')?.dataset.diMonth;
        const openDetails=deep ? [...deep.querySelectorAll('details')].map(d=>d.open) : [];
        const allFindings=!!deep?.querySelector('.di-lead.expanded');
        const compare = [...main.querySelectorAll('#periodLab select[data-period]')].map(el=>[el.dataset.period,el.value]);
        const diaryRows=main.querySelectorAll('#periodLab .pl-records li').length;
        const dialog=state.dialog, from=$('#dateFrom')?.value, to=$('#dateTo')?.value;
        state.report=engine.report(state.dataset,state.filter);
        render();
        if(journey)window.ListenJourneys.restore($('#journeyPanel'),journey);
        if(deep) {
            const panel=$('#deepPanel');
            if(reason)panel.querySelector('[data-reason="'+reason+'"]')?.click();
            if(month!==undefined)panel.querySelector('[data-di-month="'+month+'"]')?.click();
            if(allFindings)panel.querySelector('[data-di-findings]')?.click();
            panel.querySelectorAll('details').forEach((el,i)=>{el.open=!!openDetails[i];});
            for(const [slot,value] of compare) {
                const el=main.querySelector('#periodLab [data-period="'+slot+'"]');
                if(el && el.value!==value){el.value=value;el.dispatchEvent(new Event('change',{bubbles:true}));}
            }
            while(main.querySelectorAll('#periodLab .pl-records li').length<diaryRows) {
                const expand=main.querySelector('#periodLab [data-day-more]');
                if(!expand)break;
                const before=main.querySelectorAll('#periodLab .pl-records li').length;expand.click();
                if(main.querySelectorAll('#periodLab .pl-records li').length===before)break;
            }
        }
        if(dialog && !state.loading) {
            showDialog(dialog);
            if(dialog==='range'){if(from)$('#dateFrom').value=from;if(to)$('#dateTo').value=to;}
        }
        $('#notice').hidden=true;
        window.scrollTo(0,y);
    }
    window.addEventListener('listenlocalechange', refreshLanguage);
    $('#languageButton').addEventListener('click', () => window.ListenLocale.set(window.ListenLocale.isEnglish() ? 'zh-CN' : 'en'));
    function showDialog(kind) {
        if (!state.dataset || state.loading)
            return;
        if (overlay.hidden) {
            priorFocus = document.activeElement;
            document.body.style.overflow = 'hidden';
        }
        importStatus = '';
        state.dialog = kind;
        overlay.hidden = false;
        if (kind === 'import') {
            dialogContent.innerHTML = localizedTemplate`<p class="eyebrow">Local import</p><h2 class="dialog-title" id="dialogTitle">导入聆听档案</h2><p class="dialog-text">选择 Spotify ZIP、JSON 或 CSV。播放历史会生成报告，CSV 或仅含歌单与收藏的文件会打开档案工具。文件在本机处理。</p><div class="dropzone">${icon('file')}<strong>选择或拖入 Spotify 文件</strong><small>支持标准数据与扩展播放历史</small></div><div class="progress-track" hidden><i></i></div><p id="importStatus" class="status-text" role="status"></p><div class="dialog-actions">${state.demo ? '' : uiText('<button type="button" class="button neutral" data-act="demo">查看演示</button>')}<button type="button" class="button primary file-choose" data-act="choose">${icon('upload')}选择文件</button></div><p class="source-note">导入播放历史会替换当前报告。查看 CSV 或收藏档案时，当前报告会保留。</p><button class="archive-btn" data-act="archive" type="button">歌单、收藏与 CSV 工具 →</button>`;
        }
        else {
            const d = state.dataset;
            dialogContent.innerHTML = localizedTemplate`<p class="eyebrow">Time range</p><h2 class="dialog-title" id="dialogTitle">选择时间范围</h2><p class="dialog-text">调整日期后，所有图表和音乐人格都会重新计算。</p><div class="range-options">${['all', ...(d.years || [])].map(v => `<button type="button" data-year="${escape(v)}" class="year-btn ${state.rangeName === String(v) ? 'selected' : ''}">${escape(labelRange(v))}</button>`).join('')}</div><div class="date-pair"><label>开始日期<input id="dateFrom" type="date" value="${escape(state.filter.from || d.minDate)}"></label><label>结束日期<input id="dateTo" type="date" value="${escape(state.filter.to || d.maxDate)}"></label></div><p class="status-text" id="rangeStatus" role="alert"></p><div class="dialog-actions"><button type="button" class="button primary" data-act="apply-range">应用日期</button></div>`;
        }
        setTimeout(() => { if (!overlay.hidden)
            $('.modal').focus(); }, 0);
    }
    function closeDialog(force = false) { if (overlay.hidden || state.loading && !force)
        return; state.dialog = null; overlay.hidden = true; document.body.style.overflow = ''; if (priorFocus && document.contains(priorFocus))
        priorFocus.focus({ preventScroll: true }); priorFocus = null; }
    function progress(info) {
        const p = $('#importStatus'), track = $('.progress-track');
        if (p)
            p.textContent = String(info.message || uiText('正在读取文件…'));
        if (track) {
            track.hidden = false;
            $('i', track).style.width = pct(info.fraction);
        }
    }
    async function openArchiveImport(files) {
        if (!window.ListenArchiveData || !window.ListenArchive) return false;
        const data=await window.ListenArchiveData.read(files);
        const hasRows=data.rows.length>0;
        const hasCollection=data.items.length>0 || data.files.some(f=>
            !f.unreadable && ['library','playlist','search','follow'].includes(f.kind) && f.fields.size>0);
        if (!hasRows && !hasCollection) return false;
        state.loading=false;
        closeDialog(true);
        if (window.ListenArchive.openParsed) window.ListenArchive.openParsed(files,data,hasRows?'rows':'collection');
        else {window.ListenArchive.setFiles(files);window.ListenArchive.open();}
        return true;
    }
    async function importFiles(files) {
        if (!files || !files.length || state.loading)
            return;
        if (overlay.hidden || state.dialog !== 'import')
            showDialog('import');
        state.loading = true;
        overlay.querySelectorAll('button').forEach(b => { b.disabled = true; });
        progress({ fraction: .02, message: uiText('正在打开文件…') });
        const chosen=Array.from(files);
        const hasCSV=chosen.some(f=>/\.csv$/i.test(f.name));
        try {
            await new Promise(resolve => setTimeout(resolve, 25));
            if(hasCSV) {
                if(await openArchiveImport(chosen))return;
                throw Error(uiText('未识别到播放明细或收藏内容，请检查 CSV 的表头和文件内容。'));
            }
            let ds;
            try {ds=await engine.importFiles(chosen, progress);}
            catch (historyError) {
                if (await openArchiveImport(chosen)) return;
                throw historyError;
            }
            applyDataset(ds, false);
            if (window.ListenArchive)
                window.ListenArchive.setFiles(chosen);
            state.loading = false;
            closeDialog(true);
            toast(uiText('聆听报告已生成'));
        }
        catch (err) {
            const p = $('#importStatus');
            if (p)
                p.textContent = err?.message==='limit' ? uiText('所选文件超过档案读取大小限制。') : String(err && err.message ? err.message : uiText('导入失败，请确认选择的是 Spotify 播放历史文件。'));
            const t = $('.progress-track');
            if (t)
                t.hidden = true;
        }
        finally {
            state.loading = false;
            overlay.querySelectorAll('button').forEach(b => { b.disabled = false; });
            $('#fileInput').value = '';
        }
    }
    function applyRange(filter, name) {
        try {
            const next = engine.report(state.dataset, filter);
            Object.assign(state, { report: next, filter, rangeName: name, trendIndex: null, limit: 25 });
            closeDialog();
            render();
            if (!next.plays)
                toast(uiText('这段时间内没有正时长播放记录'));
        }
        catch (e) {
            const p = $('#rangeStatus');
            if (p)
                p.textContent = String(e.message || uiText('无法应用日期'));
        }
    }
    function back() { if (state.loading)
        return true; if (!overlay.hidden) {
        closeDialog();
        return true;
    } if (state.page !== 'overview') {
        go('overview', false);
        try {
            history.replaceState({ page: 'overview' }, '', '#overview');
        }
        catch (_) { }
        return true;
    } return false; }
    window.addEventListener('listenlensback', e => { if (!e.defaultPrevented && back())
        e.preventDefault(); });
    window.addEventListener('popstate', () => { if (!overlay.hidden)
        closeDialog(); go((location.hash || '').slice(1) || 'overview', false); });
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && !overlay.hidden) {
            e.preventDefault();
            closeDialog();
            return;
        }
        if (!overlay.hidden && e.key === 'Tab') {
            const focusable = Array.from(overlay.querySelectorAll('button:not(:disabled),input:not(:disabled)')).filter(x => x.offsetParent !== null);
            if (!focusable.length) {
                e.preventDefault();
                return;
            }
            if (e.shiftKey && (document.activeElement === focusable[0] || document.activeElement === $('.modal'))) {
                e.preventDefault();
                focusable[focusable.length - 1].focus();
            }
            else if (!e.shiftKey && document.activeElement === focusable[focusable.length - 1]) {
                e.preventDefault();
                focusable[0].focus();
            }
        }
        if (e.target.id === 'trendPlot' && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
            e.preventDefault();
            let ix = state.trendIndex + (e.key === 'ArrowLeft' ? -1 : 1);
            if (e.key === 'Home')
                ix = 0;
            if (e.key === 'End')
                ix = trendData(state.report).length - 1;
            trendDisplay(ix);
            $('#trendPlot').focus({ preventScroll: true });
        }
    });
    document.addEventListener('input', e => { if (e.target.id === 'rankSearch') {
        state.query = e.target.value;
        state.limit = 25;
        drawRanks();
    } });
    document.addEventListener('click', e => {
        if (e.target === overlay) {
            closeDialog();
            return;
        }
        const b = e.target.closest('button');
        if (!b)
            return;
        if (b.id === 'importOpen') {
            showDialog('import');
            return;
        }
        if (b.id === 'rangeOpen') {
            showDialog('range');
            return;
        }
        if (b.dataset.page) {
            go(b.dataset.page);
            return;
        }
        if (b.dataset.journey && window.ListenJourneys) {
            const host = $('#journeyPanel');
            window.ListenJourneys.select(host, {type:b.dataset.journey, name:b.dataset.title, by:b.dataset.by});
            host.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block:'start'});
            host.focus({preventScroll:true});
            return;
        }
        if (b.dataset.trend) {
            state.trend = b.dataset.trend;
            state.trendIndex = null;
            render();
            return;
        }
        if (b.dataset.step) {
            trendDisplay(state.trendIndex + Number(b.dataset.step));
            const next = document.querySelector('[data-step="' + b.dataset.step + '"]');
            if (next)
                next.focus({ preventScroll: true });
            return;
        }
        if (b.dataset.heat) {
            const label = $('.heat-report', b.closest('.card'));
            if (label)
                label.textContent = b.dataset.heat;
            return;
        }
        if (b.dataset.rank) {
            state.rank = b.dataset.rank;
            state.limit = 25;
            state.query = '';
            render();
            return;
        }
        if (b.dataset.year) {
            const y = b.dataset.year;
            if (y === 'all')
                applyRange({}, y);
            else
                applyRange({ from: [state.dataset.minDate, y + '-01-01'].sort()[1], to: [state.dataset.maxDate, y + '-12-31'].sort()[0] }, y);
            return;
        }
        switch (b.dataset.act) {
            case 'close':
                closeDialog();
                break;
            case 'choose':
                $('#fileInput').click();
                break;
            case 'archive':
                closeDialog();
                if (window.ListenArchive)
                    window.ListenArchive.open();
                else
                    toast(uiText('档案工具尚未就绪'));
                break;
            case 'demo':
                closeDialog();
                if (window.ListenArchive)
                    window.ListenArchive.setFiles([]);
                applyDataset(engine.demo(), true);
                toast(uiText('已切换至演示数据'));
                break;
            case 'more':
                state.limit += 25;
                drawRanks();
                break;
            case 'apply-range': {
                const from = $('#dateFrom').value, to = $('#dateTo').value;
                if (!from || !to || from > to) {
                    $('#rangeStatus').textContent = uiText('请选择完整的起止日期，开始日期需早于或等于结束日期。');
                    break;
                }
                if (from < state.dataset.minDate || to > state.dataset.maxDate) {
                    $('#rangeStatus').textContent = localizedTemplate`当前档案覆盖 ${state.dataset.minDate} 至 ${state.dataset.maxDate}，请选择范围内的日期。`;
                    break;
                }
                applyRange({ from, to }, 'custom');
                break;
            }
        }
    });
    document.addEventListener('click', e => { const plot = e.target.closest('#trendPlot'); if (!plot)
        return; const bounds = plot.getBoundingClientRect(), n = trendData(state.report).length; trendDisplay(Math.round((e.clientX - bounds.left) / bounds.width * (n - 1))); });
    $('#fileInput').addEventListener('change', e => importFiles(e.target.files));
    function filesDragged(e) { return e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files'); }
    window.addEventListener('dragenter', e => { if (!filesDragged(e))
        return; e.preventDefault(); dragDepth++; if (!state.loading) {
        if (overlay.hidden || state.dialog !== 'import')
            showDialog('import');
        $('.modal').classList.add('drag');
    } });
    window.addEventListener('dragover', e => { if (filesDragged(e)) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
    } });
    window.addEventListener('dragleave', e => { if (!filesDragged(e))
        return; dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth)
        $('.modal').classList.remove('drag'); });
    window.addEventListener('drop', e => { if (!filesDragged(e))
        return; e.preventDefault(); dragDepth = 0; $('.modal').classList.remove('drag'); importFiles(e.dataTransfer.files); });
    try {
        if (!engine)
            throw new Error(uiText('找不到本地分析引擎。'));
        applyDataset(engine.demo(), true);
    }
    catch (err) {
        main.innerHTML = localizedTemplate`<section class="card"><h1>无法打开聆听报告</h1><p>${escape(err.message)}</p></section>`;
    }
})();
