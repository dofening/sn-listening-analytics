/* The detail view preserves raw event counts, including zero-duration and overlapping exports. */
(() => {
  'use strict';
  function parseCSV(text) {
    const rows = [];
    let row = [], field = '', quoted = false;
    for (let i=0; i<text.length; i++) {
      const c=text[i];
      if(c==='"') {
        if(quoted && text[i+1]==='"') { field+='"'; i++; }
        else if(quoted || !field) quoted=!quoted;
        else field+=c;
      } else if(!quoted && c===',') { row.push(field); field=''; }
      else if(!quoted && (c==='\n'||c==='\r')) {
        if(c==='\r' && text[i+1]==='\n') i++;
        row.push(field); if(row.some(v=>v!==''))rows.push(row); row=[]; field='';
      } else field+=c;
    }
    if(quoted)throw Error('csv');
    row.push(field); if(row.some(v=>v!==''))rows.push(row);
    const header=rows.shift()||[];
    return rows.map(cells=>Object.fromEntries(header.map((key,i)=>[key.trim(),cells[i]||''])));
  }
  const first=(...values)=>values.find(x=>typeof x==='string' && x.trim())||'';
  function normalize(x,name) {
    const stamp=first(x.ts,x.endTime,x.end_time,x.ended_at);
    const dt=stamp.replace(' ','T');
    const date=stamp?new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(dt)?dt:dt+'Z'):null;
    const raw=x.ms_played??x.msPlayed??x.duration_ms;
    const duration=raw===null||raw===''||raw===undefined?NaN:Number(raw);
    const book=first(x.audiobook_chapter_title,x.audiobook_title),episode=first(x.episode_name,x.episodeName);
    let kind=book||x.audiobook_uri?'book':episode||x.podcastName||x.spotify_episode_uri?'podcast':x.videoTitle||/[_-]Video[_.-]/i.test(name)?'video':x.trackName||x.master_metadata_track_name||x.spotify_track_uri?'music':'other';
    if(['music','podcast','book','video','other'].includes(x.type))kind=x.type;
    return {when:date&&Number.isFinite(+date)?+date:null,ms:Number.isFinite(duration)&&duration>=0?duration:null,kind,
      title:first(book,episode,x.master_metadata_track_name,x.trackName,x.videoTitle,x.title),by:first(x.audiobook_title,x.episode_show_name,x.podcastName,x.master_metadata_album_artist_name,x.artistName,x.creatorName,x.artist_or_show),
      album:first(x.master_metadata_album_album_name,x.albumName,x.album), skipped:x.skipped===true||x.skipped==='true'?true:x.skipped===false||x.skipped==='false'?false:null};
  }
  function collectionItems(value, kind, add, group='') {
    if (!value || typeof value!=='object')return;
    if(Array.isArray(value)){ for(const item of value)collectionItems(item,kind,add,group); return; }
    if(kind==='follow'){
      for(const key of ['followerCount','followingUsersCount','followingArtistsCount']){
        if(Number.isSafeInteger(value[key])&&value[key]>=0)add({kind,group,title:key,by:'',count:value[key]});
      }
    }
    if(Array.isArray(value.items) && typeof value.name==='string'){
      add({kind:'playlist',group:'',title:value.name,by:'',count:value.items.length});
      collectionItems(value.items,'playlist',add,value.name); return;
    }
    const nested=[value.track,value.episode,value.audiobook,value.localTrack].find(v=>v && typeof v==='object');
    const item=nested||value;
    const title=first(item.trackName,item.episodeName,item.chapterName,item.searchQuery,item.query,item.searchTerm,item.artistName&&kind==='follow'?item.artistName:'',item.name,typeof item.track==='string'?item.track:'',typeof item.album==='string'&&group==='albums'?item.album:'',typeof item.artist==='string'?item.artist:'',typeof item.album==='string'?item.album:'',item.show);
    const by=first(item.artistName,item.albumArtistName,item.showName,typeof item.artist==='string'?item.artist:'');
    if(title)add({kind,group,title,by:by===title?'':by});
    for(const key of ['playlists','items','tracks','albums','artists','shows','episodes','books','audiobooks','following','followingArtists','searches']) {
      if(Array.isArray(value[key])) collectionItems(value[key],kind,add,group||key);
    }
  }
  function directKind(name) {
    const stem=name.toLowerCase();
    if(/account|payment|address|voice|identity|message|sensitive|inference|user.?data|login|password|token|credential/.test(stem))return 'other';
    if(/playlist/.test(stem))return 'playlist';
    if(/library|liked|saved|collection/.test(stem))return 'library';
    if(/search/.test(stem))return 'search';
    if(/follow/.test(stem))return 'follow';
    return /\.(json|csv)$/i.test(name)?'candidate':'other';
  }
  function inspect(value,entry,result) {
    const list=Array.isArray(value)?value:null;
    const history=entry.kind==='history'||(entry.kind==='candidate'&&list?.some(x=>x && typeof x==='object' && ('ms_played' in x||'msPlayed' in x||'duration_ms' in x)));
    if(history && list) {
      entry.kind='history'; entry.count=list.length;
      for(const item of list) {
        if(!item||typeof item!=='object'){result.rows.push(normalize({},entry.name));continue;}
        for(const [key,val] of Object.entries(item)) {
          const count=entry.fields.get(key)||[0,0];
          count[0]++; if(val!==null && val!==undefined && val!=='')count[1]++;
          entry.fields.set(key,count);
        }
        result.rows.push(normalize(item,entry.name));
      }
    } else if(['library','playlist','search','follow'].includes(entry.kind)) {
      let n=0;
      collectionItems(value,entry.kind,x=>{result.items.push(x);n++;});
      entry.count=n;
      for(const key of Object.keys(list?.find(x=>x&&typeof x==='object')||(!list&&value)||{}))entry.fields.set(key,null);
    } else entry.kind='other';
  }
  async function read(files) {
    const result={files:[],rows:[],items:[],warnings:[]};
    let expanded=0;
    for(const file of files){
      const zip=/\.zip$/i.test(file.name);
      const entries=zip?await window.ListeningEngine.readArchiveFiles(file,undefined,'zh-CN'):[{name:file.name,size:file.size,kind:directKind(file.name),blob:file}];
      result.warnings.push(...(entries.warnings||[]));
      for(const item of entries){
        const entry={name:item.name,size:item.size,kind:item.kind||'other',incomplete:!!item.incomplete,fields:new Map()};
        result.files.push(entry);
        if(!item.blob || entry.kind==='other')continue;
        expanded+=item.blob.size;
        if(item.blob.size>160*1024*1024 || expanded>600*1024*1024)throw Error('limit');
        try {
          const content=(await item.blob.text()).replace(/^\uFEFF/,'');
          inspect(/\.csv$/i.test(item.name)?parseCSV(content):JSON.parse(content),entry,result);
        } catch(_) { entry.unreadable=true; }
      }
    }
    result.rows.sort((a,b)=>(b.when??-Infinity)-(a.when??-Infinity));
    return result;
  }
  window.ListenArchiveData=Object.freeze({read});
})();
