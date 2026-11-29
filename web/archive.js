/* Local archive explorer. Imported material is kept in memory and rendered as text. */
(() => {
  'use strict';
  const t=(zh,en)=>window.ListenLocale?.isEnglish()?en:zh;
  const enc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const n=value=>Number(value).toLocaleString(window.ListenLocale?.get()||'zh-CN');
  const android=/Android/i.test(navigator.userAgent)&&location.hostname==='listenlens.invalid';
  let selected=[], data=null, dialog, focusBefore, epoch=0, pending=false, error='', tab='rows', limit=50;
  const filters={query:'',from:'',to:'',type:'',zone:'local'};
  const kinds={music:['音乐','Music'],video:['视频','Video'],book:['有声书','Audiobook'],podcast:['播客','Podcast'],other:['其他','Other'],history:['播放历史','Streaming history'],playlist:['歌单','Playlist'],library:['收藏','Library'],search:['搜索','Search'],follow:['关注','Following']};
  const kind=k=>t(...(kinds[k]||kinds.other));
  const fmtTime=(stamp,zone)=>{
    if(stamp==null)return '';
    const date=new Date(stamp);
    if(zone==='utc')return date.toISOString().slice(0,16).replace('T',' ');
    const p=v=>String(v).padStart(2,'0');
    return date.getFullYear()+'-'+p(date.getMonth()+1)+'-'+p(date.getDate())+' '+p(date.getHours())+':'+p(date.getMinutes());
  };
  function filtered(){
    const needle=filters.query.toLocaleLowerCase().trim();
    return (data?.rows||[]).filter(x=>{
      if(filters.type&&x.kind!==filters.type)return false;
      if(needle&&![x.title,x.by,x.album].some(v=>v.toLocaleLowerCase().includes(needle)))return false;
      if(!filters.from&&!filters.to)return true;
      const day=fmtTime(x.when,filters.zone).slice(0,10);
      return day&&(!filters.from||day>=filters.from)&&(!filters.to||day<=filters.to);
    });
  }
  const option=(val,label,selected)=>'<option value="'+enc(val)+'"'+(val===selected?' selected':'')+'>'+enc(label)+'</option>';
  const btn=(op,label)=>'<button type="button" data-arc="'+op+'">'+label+'</button>';
  const sentence=(zh,en)=>'<p class="ar-hint">'+t(zh,en)+'</p>';
  function filtersUI(){
    return '<div class="ar-filters"><label>'+t('搜索作品或艺人','Search titles or artists')+'<input data-af="query" type="search" value="'+enc(filters.query)+'"></label>'+
      [['from',t('开始日期','From')],['to',t('结束日期','To')]].map(([key,label])=>'<label>'+label+'<input data-af="'+key+'" type="date" value="'+enc(filters[key])+'"></label>').join('')+
      '<label>'+t('媒体','Media')+'<select data-af="type">'+option('',t('全部','All'),filters.type)+['music','video','podcast','book','other'].map(k=>option(k,kind(k),filters.type)).join('')+'</select></label>'+
      '<label>'+t('时区','Time zone')+'<select data-af="zone">'+option('local',t('设备时区','Device time'),filters.zone)+option('utc','UTC',filters.zone)+'</select></label></div>';
  }
  function playback(){
    const rows=filtered(), shown=rows.slice(0,limit);
    const sum=rows.reduce((total,x)=>total+(x.ms||0),0);
    return '<div class="ar-out-head"><strong>'+n(rows.length)+' '+t('条匹配事件','matching events')+'</strong><span>'+n(Math.round(sum/60000))+' '+t('分钟','min')+'</span></div>'+
      (shown.length?'<ol class="ar-rows">'+shown.map(x=>'<li><time>'+enc(fmtTime(x.when,filters.zone)||'—')+'</time><div><strong>'+enc(x.title||'—')+'</strong><small>'+enc([x.by,x.album].filter(Boolean).join(' · '))+'</small></div><span>'+kind(x.kind)+'</span><b>'+ (x.ms===null?'—':n(Math.round(x.ms/1000))+' s')+'</b></li>').join('')+'</ol>':sentence('此筛选下没有播放事件。','No plays match these filters.'))+
      (rows.length>shown.length?btn('more',t('再显示 50 条','Show 50 more')):'')+
      (rows.length&&!android?'<div class="ar-export">'+btn('csv',t('导出筛选结果 CSV','Export filtered CSV'))+btn('print',t('打印当前视图','Print current view'))+'</div>':'');
  }
  function collection(){
    if(!data?.items.length)return sentence('本档案中没有可读取的歌单、收藏、搜索或关注记录。可单独导入对应 JSON 或 CSV。','This export contains no readable playlists, library, searches or follows. You can open their JSON or CSV files separately.');
    const rows=data.items.slice(0,limit);
    return '<div class="ar-out-head"><strong>'+n(data.items.length)+' '+t('项记录','entries')+'</strong></div><ol class="ar-rows ar-items">'+rows.map(x=>'<li><span>'+kind(x.kind)+'</span><div><strong>'+enc(x.title)+'</strong><small>'+enc([x.by,x.group].filter(Boolean).join(' · '))+'</small></div><b>'+(x.count==null?'':n(x.count)+' '+t('项','items'))+'</b></li>').join('')+'</ol>'+(rows.length<data.items.length?btn('more',t('再显示 50 项','Show 50 more')):'');
  }
  function audit(){
    return sentence('展开文件，查看实际出现的字段。播放历史的两列为有值的行数和含该字段的行数。私密账户类文件只显示文件名。','Expand a file to inspect its fields. Streaming-history counts show rows with a value and rows containing the field. Private account files are listed by name only.')+
      (data?.files||[]).map(x=>'<details class="ar-file"><summary><strong>'+enc(x.name)+'</strong><small>'+kind(x.kind)+' · '+(x.size==null?'—':n(x.size)+' B')+'</small></summary>'+
        (x.incomplete?sentence('该成员不完整。','This member is incomplete.'):x.unreadable?sentence('无法解析该成员。','This member could not be parsed.'):x.count!=null?'<p>'+n(x.count)+' '+t('项记录','entries')+'</p>':'')+
        Array.from(x.fields).map(([key,value])=>'<div><code>'+enc(key)+'</code><span>'+(value?n(value[1])+' / '+n(value[0]):'')+'</span></div>').join('')+'</details>').join('');
  }
  function results(){
    const target=dialog.querySelector('#ar-results');
    if(target)target.innerHTML=tab==='rows'?playback():tab==='collection'?collection():audit();
  }
  function render(){
    if(!dialog?.open)return;
    const tabs=[['rows',t('逐条播放','Playback log')],['collection',t('歌单与收藏','Collections')],['audit',t('文件与字段','Files and fields')]];
    const reason=error==='limit'?t('所选文件超出单次读取上限。','The selection exceeds the archive size limit.'):window.ListeningEngine?.message?.(error)||error;
    dialog.innerHTML='<div class="ar-shell"><header class="ar-head"><div><h1 id="ar-title">'+t('聆听档案','Listening archive')+'</h1></div><div>'+btn('locale',t('EN','中文'))+btn('back',t('返回分析','Back to report'))+'</div></header>'+
      '<div class="ar-actions">'+btn('pick',t('选择 ZIP、JSON 或 CSV','Open ZIP, JSON or CSV'))+'<input type="file" accept=".zip,.json,.csv" multiple hidden id="ar-input"><span role="status">'+
      (pending?t('正在读取文件…','Reading files…'):reason?enc(reason):data?n(data.rows.length)+' '+t('条原始事件','raw events')+' · '+n(data.files.length)+' '+t('个文件','files'):t('选择 Spotify 导出文件即可开始。','Open a Spotify export to get started.'))+'</span></div>'+
      (data?.warnings||[]).map(w=>'<p class="ar-hint">'+enc(window.ListeningEngine.message(w))+'</p>').join('')+
      '<nav class="ar-tabs" aria-label="'+t('档案视图','Archive views')+'">'+tabs.map(([key,label])=>'<button type="button" data-archive-tab="'+key+'" aria-pressed="'+(tab===key)+'">'+label+'</button>').join('')+'</nav>'+
      (tab==='rows'?filtersUI():'')+'<section id="ar-results"></section></div>';
    results();
  }
  function setFiles(files){selected=Array.from(files||[]);epoch++;data=null;error='';pending=false;tab='rows';limit=50;Object.assign(filters,{query:'',from:'',to:'',type:'',zone:'local'});if(dialog?.open)load();}
  async function load(){
    if(!selected.length){render();return;}
    const generation=++epoch;pending=true;error='';render();
    try {const next=await window.ListenArchiveData.read(selected);if(generation===epoch)data=next;}
    catch(e){if(generation===epoch)error=e.message;}
    finally{if(generation===epoch){pending=false;render();}}
  }
  function csv(){
    const cell=value=>{
      let s=String(value??'');
      // Quote text that spreadsheet programs might interpret as a formula.
      if(/^[\s]*[=+\-@]/.test(s))s="'"+s;
      return '"'+s.replace(/"/g,'""')+'"';
    };
    const lines=[['ended_at','display_time_zone','type','title','artist_or_show','album','duration_ms','skipped'],...filtered().map(x=>[x.when==null?'':new Date(x.when).toISOString(),filters.zone==='utc'?'UTC':Intl.DateTimeFormat().resolvedOptions().timeZone,x.kind,x.title,x.by,x.album,x.ms,x.skipped])];
    const url=URL.createObjectURL(new Blob(['\uFEFF',lines.map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a');link.href=url;link.download='S-N-playback.csv';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  function open(){
    if(!dialog){
      dialog=document.createElement('dialog');dialog.id='archive-dialog';dialog.setAttribute('aria-labelledby','ar-title');document.body.append(dialog);
      dialog.addEventListener('close',()=>focusBefore?.focus?.());
      dialog.addEventListener('click',event=>{
        const button=event.target.closest('button');if(!button)return;
        if(button.dataset.archiveTab){tab=button.dataset.archiveTab;limit=50;render();dialog.querySelector('[data-archive-tab="'+tab+'"]').focus();return;}
        switch(button.dataset.arc){
          case 'back': close();break;
          case 'locale': window.ListenLocale.set(t('en','zh-CN'));dialog.querySelector('[data-arc=locale]')?.focus();break;
          case 'pick': dialog.querySelector('#ar-input').click();break;
          case 'more': limit+=50;results();break;
          case 'csv':csv();break;
          case 'print':window.print();break;
        }
      });
      dialog.addEventListener('input',event=>{const field=event.target.dataset.af;if(field){filters[field]=event.target.value;limit=50;results();}});
      dialog.addEventListener('change',event=>{if(event.target.id==='ar-input'&&event.target.files?.length)setFiles(event.target.files);});
    }
    if(dialog.open)return;
    focusBefore=document.activeElement;dialog.showModal();if(!data&&!pending)load();else render();
  }
  function close(){if(dialog?.open)dialog.close();}
  window.addEventListener('listenlocalechange',render);
  window.addEventListener('listenlensback',event=>{if(dialog?.open){event.preventDefault();event.stopImmediatePropagation();close();}},true);
  function openParsed(files,parsed,initialTab){
    setFiles([]);
    selected=Array.from(files);data=parsed;tab=initialTab==='collection'?'collection':'rows';
    if(dialog?.open)render();else open();
  }
  window.ListenArchive=Object.freeze({open,close,setFiles,openParsed});
})();
