/* 深度洞察只读取当前报告；来源和分母随日期筛选一起更新。 */
(() => {
  'use strict';
  const {t: uiText, template: localizedTemplate} = window.ListenLocale;
  const numericFormats = {en:new Intl.NumberFormat('en', {maximumFractionDigits:1}), 'zh-CN':new Intl.NumberFormat('zh-CN', {maximumFractionDigits:1})};
  const number = n => numericFormats[window.ListenLocale.get()].format(Number(n) || 0);
  const safe = value => String(value ?? '').replace(/[&<>"']/g, ch => (
    {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[ch]
  ));
  function percent(value) {
    if (value === null || value === undefined || !Number.isFinite(value)) return uiText('未记录');
    if (value > 0 && value < .001) return uiText('低于 0.1%');
    return number(Math.max(0, Math.min(1, value)) * 100) + '%';
  }
  function width(value) {
    return Math.min(100, Math.max(0, 100 * (Number(value) || 0))).toFixed(3) + '%';
  }
  function duration(ms) {
    if (!ms) return uiText('0 分钟');
    if (ms < 60000) return number(ms / 1000) + uiText(' 秒');
    if (ms < 3600000) return number(ms / 60000) + uiText(' 分钟');
    return number(ms / 3600000) + uiText(' 小时');
  }
  function timeText(epoch) {
    return new Intl.DateTimeFormat(window.ListenLocale.get(), {year:'numeric', month:'short', day:'numeric', hour:'2-digit', minute:'2-digit', hourCycle:'h23'}).format(new Date(epoch));
  }
  const empty = msg => `<p class="di-empty">${safe(msg)}</p>`;
  const bar = (share, tone = '') => `<span class="di-meter ${tone}" aria-hidden="true"><i style="width:${width(share)}"></i></span>`;
  const header = (heading, text) => `<header class="card-head"><div><h2>${safe(heading)}</h2><p>${safe(text)}</p></div></header>`;
  const stat = (label, value) => `<div class="di-stat"><span>${safe(label)}</span><b>${safe(value)}</b></div>`;
  function coverage(cov) {
    return localizedTemplate`已记录 ${number(cov.known)} / ${number(cov.total)} 次（${percent(cov.share)}）`;
  }
  function preview(r) {
    const best = r.deep?.highlights?.[0];
    const lead = best ? best.text : uiText('查看设备、切歌、发现新歌和连续聆听时段。');
    return localizedTemplate`<section class="deep-teaser">
      <span class="di-mark" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
      <div><h2>深度洞察</h2><p>${safe(lead)}</p></div>
      <button type="button" data-page="insights">查看洞察 <span aria-hidden="true">↗</span></button>
    </section>`;
  }
  function digest(d) {
    const findings = d.highlights || [];
    return localizedTemplate`<section class="di-lead"><div class="di-kicker">本期聆听发现</div>
      <div class="di-digest">${findings.length ? findings.map(x =>
        `<article><h2>${safe(x.title)}</h2><p>${safe(x.text)}</p></article>`
      ).join('') : uiText('<p>当前时间段的有效记录不足，尚未生成听歌发现。</p>')}</div>
      ${findings.length>2 ? localizedTemplate`<button type="button" data-di-findings aria-expanded="false" class="di-findings-more">再看 ${findings.length-2} 条发现</button>`:''}</section>`;
  }
  function devices(d) {
    const rows = d.devices || [];
    return localizedTemplate`<section class="card di-card" id="di-devices" tabindex="-1">
      ${header(uiText('哪台设备陪你最久'), uiText('比例按有平台字段的记录时长计算。展开设备可查看切歌与随机播放标记。'))}
      ${rows.length ? rows.map(row => localizedTemplate`<details class="di-device">
        <summary><div><b>${safe(row.label)}</b><small>${number(row.plays)} 次 · ${duration(row.ms)}</small></div>
          <span class="di-device-share">${percent(row.share)}</span>${bar(row.share)}</summary>
        <div class="di-evidence">${row.skipKnown ? uiText('跳过 ')+number(row.skipYes)+' / '+number(row.skipKnown)+uiText(' 次（')+percent(row.skipShare)+uiText('）') : uiText('此平台缺少跳过标记。')}
        <br>${row.shuffleKnown ? uiText('随机播放 ')+number(row.shuffleYes)+' / '+number(row.shuffleKnown)+uiText(' 次（')+percent(row.shuffleShare)+uiText('）') : uiText('此平台缺少随机播放标记。')}</div>
      </details>`).join('') : empty(uiText('这份导出在当前范围内没有平台信息。'))}
      <p class="source-note">平台字段 · ${coverage(d.coverage.platform)}</p>
    </section>`;
  }
  function reasonRows(rows) {
    return rows.length ? rows.map(row=>localizedTemplate`<div class="di-row">
      <div class="di-row-title"><b>${safe(row.label)}</b><small>${number(row.plays)} 次 · ${percent(row.share)}</small></div>
      ${bar(row.share,'clay')}</div>`).join('') : empty(uiText('当前范围没有提供这项原因。'));
  }
  function reasonBody(d, mode) {
    const start = mode === 'starts';
    const field = start ? 'reasonStart' : 'reasonEnd';
    return localizedTemplate`<div class="di-reasons" aria-live="polite">${reasonRows(start ? d.starts : d.ends)}</div>
      <p class="source-note">${start?uiText('开始'):uiText('结束')}原因字段 · ${coverage(d.coverage[field])}。比例仅基于有原因的播放。</p>`;
  }
  function reasons(d) {
    return localizedTemplate`<section class="card di-card" id="di-reasons" tabindex="-1">
      ${header(uiText('一首歌如何开始或结束'), uiText('自动接续、主动切换和播放结束由导出文件的原因字段区分。'))}
      <div class="switcher di-reason-tabs" aria-label="播放原因">
        <button type="button" data-reason="ends" class="selected" aria-pressed="true">结束原因</button>
        <button type="button" data-reason="starts" aria-pressed="false">开始原因</button>
      </div><div id="diReasonBody">${reasonBody(d,'ends')}</div></section>`;
  }
  function behaviorComparisons(groups) {
    if (!groups?.length) return '';
    return localizedTemplate`<section class="di-comparison"><h3>哪一组记录更常跳过</h3>
      <p class="soft-note">按已知跳过标记分别计算各组比例。这些差异反映本档案中的行为关联。</p>
      <div class="di-sessions-grid">${groups.map(group => `<div>
        <h4>${safe(group.label)}</h4>${group.rows.map(row=>localizedTemplate`<div class="di-row">
          <div class="di-row-title"><b>${safe(row.label)}</b><small>${row.known ? number(row.yes)+' / '+number(row.known)+uiText(' 次 · ')+percent(row.share) : uiText('跳过标记未记录')}</small></div>
          ${bar(row.share)}<small class="di-group-foot">${number(row.plays)} 次有效播放 · 平均 ${duration(row.avgMs)}</small>
        </div>`).join('')}</div>`).join('')}</div></section>`;
  }
  function flags(d) {
    const z = d.zero;
    return `<section class="card section-gap" id="di-flags" tabindex="-1">
      ${header(uiText('播放里的小动作'), uiText('每个比例使用该标记已知的有效播放次数，缺失值单独列出。'))}
      <div class="di-flags">${d.flags.map((f,i)=>localizedTemplate`<article class="di-flag di-tone-${i}">
        <h3>${safe(f.label)}</h3><strong>${percent(f.share)}</strong>${bar(f.share)}
        <p>${f.known ? uiText('有标记 ')+number(f.yes)+' / '+number(f.known)+uiText(' 次') : uiText('该字段没有可用记录')}</p>
        <small>字段覆盖 ${percent(f.coverage)} · 未知 ${number(f.total-f.known)} 次</small>
      </article>`).join('')}</div>
      ${behaviorComparisons(d.comparisons)}
      ${z ? localizedTemplate`<details class="di-rule"><summary>零时长操作 · ${number(z.count)} 条</summary>
        <p>这些操作不计入有效播放或时长。已知跳过标记 ${number(z.skipKnown)} 条，其中 ${number(z.skipYes)} 条标记为跳过。</p>
        ${z.ends.length ? `<div class="di-zero-list">${z.ends.map(x=>localizedTemplate`<span>${safe(x.label)} · ${number(x.plays)} 条</span>`).join('')}</div>` : ''}</details>` : ''}
    </section>`;
  }
  function geography(d) {
    const group = d.regions;
    if (!group) return '';
    return localizedTemplate`<section class="card" id="di-regions" tabindex="-1">
      ${header(uiText('连接地区'), uiText('Spotify 在播放时记录的连接国家或地区。'))}
      ${group.rows.length ? group.rows.map(row=>`<div class="di-row">
        <div class="di-row-title"><b>${safe(row.label)} · ${safe(row.code)}</b><small>${duration(row.ms)} · ${percent(row.share)}</small></div>${bar(row.share,'clay')}</div>`).join('') : empty(uiText('这份文件未提供可识别的连接地区。'))}
      <p class="source-note">地区字段 · ${coverage(group.coverage)}。比例按已知地区的累计时长计算；网络出口会影响地区记录。</p></section>`;
  }
  function recordingIds(d) {
    const ids = d.identities;
    if (!ids) return '';
    return localizedTemplate`<section class="card" id="di-recordings" tabindex="-1">
      ${header(uiText('同名歌曲的不同条目'), uiText('用 Spotify 条目标识检查歌名与艺人相同的曲目条目。'))}
      <div class="di-stats small">${stat(uiText('音乐曲目 ID'),number(ids.trackIds)+uiText(' 个'))}${stat(uiText('同名多 ID 组合'),number(ids.sameNameGroups)+uiText(' 组'))}</div>
      <p class="soft-note">有曲目 ID 的音乐播放 ${number(ids.musicWithId)} / ${number(ids.musicTotal)} 次。播客单集 ID ${number(ids.episodeIds)} 个，有声书章节 ID ${number(ids.chapterIds)} 个。</p>
      ${ids.examples?.length ? localizedTemplate`<details class="di-rule"><summary>查看同名条目实例</summary>${ids.examples.map(x=>localizedTemplate`<p><b>${safe(x.title)}</b> · ${safe(x.by)}<br>${number(x.variants)} 个 ID · ${number(x.plays)} 次播放</p>`).join('')}</details>`:''}
      <p class="source-note">不同 ID 表示不同平台条目，可能来自不同发行版；排行榜仍按歌名与艺人合并。</p></section>`;
  }
  function monthReadout(months, at) {
    if (!months.length) return empty(uiText('这段时间没有可按月分析的歌曲。'));
    const m = months[at], previous = months[at-1];
    let comparison = uiText('这是所选时间范围的第一个月。');
    if (previous) {
      const diff = m.newTracks - previous.newTracks;
      comparison = diff === 0 ? uiText('新歌数量与上个月相同。') : localizedTemplate`本月新歌比上个月${diff>0?uiText('多'):uiText('少')} ${number(Math.abs(diff))} 首。`;
      if (window.ListenLocale.isEnglish() && diff) {
        const count = Math.abs(diff);
        comparison = (diff > 0 ? 'Up ' : 'Down ') + number(count) + (count === 1 ? ' new track' : ' new tracks') + ' from the previous month.';
      }
    }
    return `<div class="di-month-head"><b>${safe(m.label)}</b><span>${safe(comparison)}</span></div>
      <div class="di-stats small">${stat(uiText('初次听到'), number(m.newTracks)+uiText(' 首歌'))}${stat(uiText('新遇见'),number(m.newArtists)+uiText(' 位艺人'))}
      ${stat(uiText('回访播放'),number(m.returnPlays)+uiText(' 次'))}${stat(uiText('可识别播放'),number(m.namedPlays)+uiText(' 次'))}</div>`;
  }
  function discovery(d) {
    const disc = d.discovery, months = disc.months, max = Math.max(1,...months.map(m=>m.namedPlays));
    const initial = months.length-1;
    return localizedTemplate`<section class="card section-gap" id="di-discovery" tabindex="-1">
      ${header(uiText('发现新歌，还是回到熟悉的旋律'), uiText('每根柱代表一个月。暖红色为档案内首次播放，深褐色为再次播放。点击月份可查看数量和环比。'))}
      <div class="di-stats">${stat(uiText('新歌'),number(disc.newTracks)+uiText(' 首'))}${stat(uiText('新艺人'),number(disc.newArtists)+uiText(' 位'))}
      ${stat(uiText('回访播放'),number(disc.returnPlays)+uiText(' 次'))}</div>
      ${months.length?localizedTemplate`<div class="di-month-scroll"><div class="di-month-chart" style="--months:${months.length}">
        ${months.map((m,i)=>localizedTemplate`<button type="button" class="di-month ${i===initial?'current':''}" data-di-month="${i}" aria-pressed="${i===initial}" title="${safe(m.label)} · 初听 ${number(m.firstPlays)} 次 · 回访 ${number(m.returnPlays)} 次">
          <span class="di-column"><i class="di-return" style="height:${width(m.returnPlays/max)}"></i><i class="di-first" style="height:${width(m.firstPlays/max)}"></i></span>
          <small>${safe(m.label.slice(2).replace('-','.'))}</small></button>`).join('')}</div></div>
        <div class="di-key"><span>首次播放</span><span>回访播放</span></div>`:''}
      <div id="diMonthBody" aria-live="polite">${monthReadout(months,initial)}</div>
      <p class="source-note">首次以本次导入的完整历史为基准。筛选日期后，过去听过的歌仍计为回访。环比按筛选范围内的实际记录计算，首尾月份可能只涵盖部分日期。</p>
    </section>`;
  }
  function sessions(d) {
    const s = d.sessions, top = s.top || [];
    return localizedTemplate`<section class="card section-gap" id="di-sessions" tabindex="-1">
      ${header(uiText('一坐下来，通常会听多久'), uiText('将间隔不超过 30 分钟的播放连成一个时段，观察每段聆听的长度。'))}
      <div class="di-stats">${stat(uiText('聆听时段'),number(s.count)+uiText(' 段'))}
        ${stat(uiText('时长中位数'),s.count ? duration(s.medianMs) : '—')}${stat(uiText('每段播放中位数'),s.count ? number(s.medianPlays)+uiText(' 次') : '—')}</div>
      <div class="di-sessions-grid"><div><h3>时段长度分布</h3>
      ${s.count ? s.buckets.map(b=>localizedTemplate`<div class="di-row"><div class="di-row-title"><b>${safe(b.label)}</b><small>${number(b.plays)} 段 · ${percent(b.share)}</small></div>${bar(b.share,'clay')}</div>`).join('') : empty(uiText('当前范围内没有可合并的正时长播放。'))}</div>
      <div><h3>陪伴最久的时段</h3>${top.length?top.map((t,i)=>localizedTemplate`<details class="di-session"><summary><div><b>${safe(timeText(t.start))}</b><small>${number(t.plays)} 次播放</small></div><strong>${duration(t.ms)}</strong></summary>
        <p>结束于 ${safe(timeText(t.end))}。首尾跨度 ${duration(t.spanMs)}，累计播放 ${duration(t.ms)}。</p>
      </details>`).join(''):empty(uiText('有正时长播放后，这里会显示最长的几个时段。'))}</div></div>
      <details class="di-rule"><summary>查看时段的计算方法</summary><p>按本机时间选择结束日期落入范围的记录，以结束时间减实际播放时长估算开始时间。相邻播放间隔超过 30 分钟时开启新时段，跨午夜可连续计算。累计时长会保留重叠播放，首尾跨度则包含间隔；筛选日期可能截短边界处的时段。</p></details>
    </section>`;
  }
  function mount(host, report) {
    if (!host) return;
    const d = report.deep;
    if (!d) { host.innerHTML = empty(uiText('当前报告暂未生成深度统计。')); return; }
    host.innerHTML = digest(d) + localizedTemplate`<nav class="di-jump" aria-label="跳转至洞察">
      <button data-di-jump="di-devices">设备与操作</button><button data-di-jump="di-discovery">发现与回访</button>
      <button data-di-jump="di-sessions">聆听时段</button><button data-di-jump="periodLab">月度对照与单日明细</button><button data-act="archive" type="button">歌单、收藏与 CSV 工具 ↗</button></nav>
      <div class="grid equal">${devices(d)}${reasons(d)}</div>${flags(d)}${discovery(d)}${sessions(d)}<div class="grid equal section-gap">${geography(d)}${recordingIds(d)}</div>`;
    host.onclick = e => {
      const button = e.target.closest('button');
      if (!button) return;
      if (button.hasAttribute('data-di-findings')) {
        const expanded = button.closest('.di-lead').classList.toggle('expanded');
        button.setAttribute('aria-expanded', String(expanded));
        button.textContent = expanded ? uiText('收起') : uiText('再看 ') + (d.highlights.length-2) + uiText(' 条发现');
      } else if (button.dataset.diJump) {
        const target = document.getElementById(button.dataset.diJump);
        if (target) {
          target.scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
          target.focus({preventScroll:true});
        }
      } else if (button.dataset.reason) {
        const which = button.dataset.reason;
        host.querySelector('#diReasonBody').innerHTML = reasonBody(d, which);
        host.querySelectorAll('[data-reason]').forEach(b => {
          b.classList.toggle('selected', b===button);
          b.setAttribute('aria-pressed', String(b === button));
        });
      } else if (button.dataset.diMonth !== undefined) {
        const selected = +button.dataset.diMonth;
        host.querySelector('#diMonthBody').innerHTML = monthReadout(d.discovery.months, selected);
        host.querySelectorAll('[data-di-month]').forEach(b=>{
          b.classList.toggle('current', b===button);
          b.setAttribute('aria-pressed',String(b===button));
        });
      }
    };
  }
  window.ListenInsights = Object.freeze({preview,mount});
})();
