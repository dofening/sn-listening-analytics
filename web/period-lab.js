/* Month comparison and a day-by-day listening diary. Uses the current range only. */
(function () {
  'use strict';
  const t = (zh,en) => window.ListenLocale?.isEnglish() ? en : zh;
  const selections = new WeakMap();
  const format = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 1 });
  const number = value => format.format(value);
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function duration(ms) {
    if (!ms) return t("0 分钟","0 min");
    if (ms < 60000) return number(ms / 1000) + t(" 秒"," sec");
    return ms < 3600000 ? number(ms / 60000) + t(" 分钟"," min") : number(ms / 3600000) + t(" 小时"," hr");
  }
  function group(records, from, to) {
    const months = new Map(), days = new Map();
    for (const x of records) {
      if (x.day < from || x.day > to) continue;
      const key = x.day.slice(0,7);
      if (!months.has(key)) months.set(key,{ms:0,plays:0,days:new Set(),artists:new Map(),tracks:new Set()});
      const month = months.get(key);
      month.ms += x.ms; month.plays++; month.days.add(x.day);
      if (x.kind === 'music' && x.by) month.artists.set(x.by, (month.artists.get(x.by) || 0) + x.ms);
      if (x.kind === 'music' && x.title) month.tracks.add(JSON.stringify([x.by,x.title]));
      if (!days.has(x.day)) days.set(x.day,[]);
      days.get(x.day).push(x);
    }
    return {months,days};
  }
  function option(values,selected) {
    return values.map(v => '<option'+(v===selected?' selected':'')+' value="'+v+'">'+v+'</option>').join('');
  }
  function boundaries(key, dataset, r) {
    const naturalStart = key + '-01';
    const end = new Date(Date.UTC(+key.slice(0,4),+key.slice(5,7),0)).toISOString().slice(0,10);
    const start = [naturalStart,dataset.minDate,r.from].sort().pop();
    const through = [end,dataset.maxDate,r.to].sort()[0];
    return start.slice(-2)+'–'+through.slice(-2)+t(" 日","")+(naturalStart===start && through===end?'':t(" · 部分月份"," · partial month"));
  }
  function monthMetric(name,a,b,print) {
    const max = Math.max(a,b,1);
    return '<div class="pl-metric"><strong>'+name+'</strong><div class="pl-pair">'+
      [a,b].map((v,i)=>'<div><span class="pl-line"><i style="width:'+number(v/max*100)+'%"></i></span><span><b>'+(i?'B':'A')+'</b> '+print(v)+'</span></div>').join('')+'</div></div>';
  }
  function renderComparison(panel, index, state, dataset, r) {
    const keys=Array.from(index.months.keys()).sort();
    if(keys.length<2) {
      panel.innerHTML=t("<h2>两个月对照</h2><p>当前区间有记录的月份不足两个。扩大日期范围即可对照。</p>","<h2>Compare two months</h2><p>Choose a wider date range to compare two months with listening history.</p>");return;
    }
    const a=index.months.get(state.a), b=index.months.get(state.b);
    const changes=Array.from(new Set([...a.artists.keys(),...b.artists.keys()])).map(name=>({name,
      delta:(b.artists.get(name)||0)-(a.artists.get(name)||0)})).sort((x,y)=>y.delta-x.delta);
    const up=changes.filter(x=>x.delta>0).slice(0,3);
    const down=changes.filter(x=>x.delta<0).reverse().slice(0,3);
    const shift=(label,rows)=>'<div><h3>'+label+'</h3>'+(rows.length?rows.map(x=>'<div class="pl-shift"><span>'+escape(x.name)+'</span><strong>'+(x.delta>0?'＋':'−')+duration(Math.abs(x.delta))+'</strong></div>').join(''):t("<p>没有相应变化。</p>","<p>No change in this direction.</p>"))+'</div>';
    panel.innerHTML=t("<header><div><h2>两个月对照</h2><p>选两个月，看时间花在了谁的音乐上。</p></div></header>","<header><div><h2>Compare two months</h2><p>Choose two months to see which artists gained or lost listening time.</p></div></header>")+
      '<div class="pl-controls">'+['a','b'].map((slot,i)=>'<label>'+ (i?t("B · 对照月","B · Comparison"):t("A · 基准月","A · Baseline"))+'<select data-period="'+slot+'">'+option(keys,state[slot])+'</select><small>'+boundaries(state[slot],dataset,r)+'</small></label>').join('')+'</div>'+
      monthMetric(t("累计聆听","Listening time"),a.ms,b.ms,duration)+monthMetric(t("每个活跃日平均","Average per active day"),a.ms/a.days.size,b.ms/b.days.size,duration)+
      monthMetric(t("有效播放","Counted plays"),a.plays,b.plays,n=>number(n)+t(" 次"," plays"))+monthMetric(t("不同歌曲","Distinct tracks"),a.tracks.size,b.tracks.size,n=>number(n)+t(" 首"," tracks"))+
      '<div class="pl-shifts">'+shift(t("B 月听得更多","More time in month B"),up)+shift(t("B 月听得更少","Less time in month B"),down)+'</div>'+
      t("<p class=\"pl-foot\">艺人变化按两个所选月份的音乐累计时长之差排序。只比较导出覆盖的日期，平均值的分母为有播放记录的天数。</p>","<p class=\"pl-foot\">Artists are ranked by the change in listening time. Dates are limited to the export. Daily averages use only days with plays.</p>");
  }
  function renderDiary(panel,index,state){
    const keys=Array.from(index.days.keys()).sort();
    if (!keys.length) {panel.innerHTML=t("<h2>单日时间线</h2><p>当前范围没有播放记录。</p>","<h2>One day in music</h2><p>No plays in the selected period.</p>");return;}
    const pos=keys.indexOf(state.day),rows=index.days.get(state.day);
    const total=rows.reduce((s,x)=>s+x.ms,0),hours=Array(24).fill(0);
    rows.forEach(x=>hours[x.hour]+=x.ms);
    const max=Math.max(...hours,1),peak=hours.indexOf(max);
    const playType=x=>x.kind==='podcast'?t("播客","Podcast"):x.kind==='book'?t("有声书","Audiobook"):x.video?t("视频","Video"):'';
    const pad=n=>String(n).padStart(2,'0');
    const shown=rows.slice(0,state.limit);
    panel.innerHTML=t("<h2>单日时间线</h2><p>沿着播放结束的时间，翻看一天里听过的作品。</p>","<h2>One day in music</h2><p>Follow the day in order of playback end time.</p>")+
      '<div class="pl-dates"><button type="button" data-day-step="-1" '+(pos?'':'disabled')+t(" aria-label=\"上一个有记录的日期\">‹</button><label>收听日期<select data-period=\"day\">"," aria-label=\"Previous active day\">‹</button><label>Listening date<select data-period=\"day\">")+option(keys,state.day)+'</select></label><button type="button" data-day-step="1" '+(pos<keys.length-1?'':'disabled')+t(" aria-label=\"下一个有记录的日期\">›</button></div>"," aria-label=\"Next active day\">›</button></div>")+
      '<div class="pl-day-stats"><strong>'+duration(total)+'</strong><span>'+rows.length+t(" 次有效播放 · "," counted plays · ")+pad(peak)+t(" 时结束的记录累计最久</span></div>",":00 had the most listening time by playback end hour</span></div>")+
      t("<div class=\"pl-spark\" role=\"img\" aria-label=\"各小时的聆听时长\">","<div class=\"pl-spark\" role=\"img\" aria-label=\"Listening time by hour\">")+hours.map((ms,h)=>'<i title="'+pad(h)+':00 · '+duration(ms)+'" style="height:'+Math.max(4,Math.round(ms/max*100))+'%;opacity:'+(ms?1:.18)+'"></i>').join('')+'</div>'+
      t("<div class=\"pl-times\"><span>00 时</span><span>12 时</span><span>23 时</span></div><ol class=\"pl-records\">","<div class=\"pl-times\"><span>00:00</span><span>12:00</span><span>23:00</span></div><ol class=\"pl-records\">")+shown.map(x=>{
        const when=new Date(x.when),sub=[x.by,playType(x)].filter(Boolean).join(' · ');
        return '<li><time>'+pad(when.getHours())+':'+pad(when.getMinutes())+'</time><div><strong>'+escape(x.title||t("未提供作品名","Untitled"))+'</strong><small>'+escape(sub)+'</small></div><em>'+duration(x.ms)+'</em></li>';
      }).join('')+'</ol>'+(rows.length>shown.length?t("<button type=\"button\" data-day-more class=\"button neutral\">再看 ","<button type=\"button\" data-day-more class=\"button neutral\">Show ")+Math.min(12,rows.length-shown.length)+t(" 条</button>"," more</button>"):'');
  }
  function mount(host,dataset,r) {
    if(!host || !dataset || !r) return;
    const index=group(dataset.records,r.from,r.to);
    const months=Array.from(index.months.keys()).sort(),days=Array.from(index.days.keys()).sort();
    const key=r.from+'|'+r.to;
    let saved=selections.get(dataset);
    if(!saved || saved.key!==key) { saved={key,state:{a:months.at(-2), b:months.at(-1),day:r.peakDay?.label || days.at(-1),limit:8}}; selections.set(dataset,saved); }
    const state=saved.state;
    host.innerHTML='<div class="pl-layout"><article class="card pl-card pl-month"></article><article class="card pl-card pl-diary"></article></div>';
    const left=host.querySelector('.pl-month'),right=host.querySelector('.pl-diary');
    renderComparison(left,index,state,dataset,r); renderDiary(right,index,state);
    host.onchange=event=>{
      const slot=event.target.dataset.period;
      if(slot==='day'){state.day=event.target.value;state.limit=8;renderDiary(right,index,state);right.querySelector('select')?.focus({preventScroll:true});}
      if(slot==='a'||slot==='b'){
        const previous=state[slot],other=slot==='a'?'b':'a';
        state[slot]=event.target.value;if(state[slot]===state[other])state[other]=previous;
        renderComparison(left,index,state,dataset,r);left.querySelector('[data-period="'+slot+'"]')?.focus({preventScroll:true});
      }
    };
    host.onclick=event=>{
      const button=event.target.closest('button');if(!button)return;
      if(button.dataset.dayStep){state.day=days[days.indexOf(state.day)+Number(button.dataset.dayStep)];state.limit=8;}
      else if(button.hasAttribute('data-day-more'))state.limit+=12;
      else return;
      renderDiary(right,index,state);
      (right.querySelector('[data-day-more]')||right.querySelector('select'))?.focus({preventScroll:true});
    };
  }
  window.PeriodLab=Object.freeze({mount});
})();
