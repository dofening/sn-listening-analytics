// 仅用固定流派查询 Wikimedia 的公开索引，不访问用户历史。标签证据来自
// haswbstatement:P136=Q… + haswbstatement:P1902，输出仅包含命中的指定流派。
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
const run = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../build/genre-cache');
const cache = path.join(root, 'api-search');
await fs.mkdir(cache, { recursive: true });
const agent = 'SN-Music-Analysis/1.1 (Wikidata CC0 offline artist genre research)';
const chineseGroups = ['Q973150','Q853873','Q1192110','Q278409'];
const base = JSON.parse(await fs.readFile(path.join(root, 'combined.json'), 'utf8'));
const artists = new Map(base.artists.map(([id,names,ids]) => [id, { names: new Set(names), tags: new Set(ids) }]));
const found = new Map();
async function request(params) {
  const u = new URL('https://www.wikidata.org/w/api.php');
  for (const [k,v] of Object.entries({format:'json',maxlag:'5',...params})) u.searchParams.set(k,v);
  const digest = createHash('sha256').update(u.href).digest('hex').slice(0,18);
  const save = path.join(cache, digest+'.json');
  try { return JSON.parse(await fs.readFile(save,'utf8')); } catch(err) { if(err.code!=='ENOENT') throw err; }
  const response = await run((process.platform === 'win32' ? 'curl.exe' : 'curl'), ['-fsSL','--compressed','--max-time','18','--retry','1','--retry-all-errors',
    '--retry-delay','2','-A',agent,u.href],{encoding:'utf8',maxBuffer:4*1024*1024});
  const json=JSON.parse(response.stdout);
  if(json.error) throw Error('Public API error: '+json.error.code);
  await fs.writeFile(save,response.stdout);
  return json;
}
async function persist() {
  const value = { artists: [...artists].map(([id,a])=>[id,[...a.names],[...a.tags]]),styles:base.styles };
  const out = path.join(root, 'expanded-fallback.json');
  await fs.writeFile(out+'.tmp',JSON.stringify(value));
  await fs.rename(out+'.tmp',out);
}
async function discover(id, predicate) {
  const query = 'haswbstatement:P136='+id+' haswbstatement:'+predicate;
  for(let offset=0; offset<1000; offset+=500){
    let json;
    try { json = await request({action:'query',list:'search',srnamespace:'0',srlimit:'500',
      srprop:'',srsearch:query,sroffset:String(offset)}); }
    catch { console.warn('Deferred public index:',id,predicate,offset); break; }
    const list = json.query?.search || [];
    for(const r of list){
      if(!/^Q\d+$/.test(r.title)) continue;
      if(!found.has(r.title)) found.set(r.title,new Set());
      found.get(r.title).add(id);
    }
    if(!json.continue) break;
  }
  console.log('Public index',id,predicate,'discovered',found.size);
}
const processed=new Set();
async function resolveNames(){
const ids=[...found.keys()].filter(id=>!processed.has(id));
for(let at=0;at<ids.length;at+=50) {
  const group=ids.slice(at,at+50);
  let data;
  try {data=await request({action:'wbgetentities',ids:group.join('|'),props:'labels',
    languages:'en|zh|zh-hans|zh-hant|zh-cn|zh-tw|ja|ko'});}
  catch {console.warn('Deferred public labels at',at); continue;}
  for(const [id,record] of Object.entries(data.entities||{})){
    const names=Object.values(record.labels||{}).map(item=>item.value).filter(Boolean);
    if(!found.has(id)||!names.length) continue;
    const a=artists.get(id)||{names:new Set(),tags:new Set()};
    names.forEach(name=>a.names.add(name));
    found.get(id).forEach(tag=>a.tags.add(tag));
    artists.set(id,a);
    processed.add(id);
  }
  if(at%200===0||at+50>=ids.length) {
    await persist();
    console.log('Available fallback',Math.min(at+50,ids.length),'/',ids.length,'; distinct artists',artists.size);
  }
}
// Later discovery may supply another supported P136 for an already known artist.
for(const [id, tags] of found){
  const artist=artists.get(id);
  if(artist) tags.forEach(tag=>artist.tags.add(tag));
}
await persist();
}
for(const id of chineseGroups) await discover(id,'P1902');
await resolveNames();
for(const id of chineseGroups) for(const predicate of ['P31=Q5','P31=Q215380','P434']) await discover(id,predicate);
await resolveNames();
// 国籍约束仅用于选择搜集人群，流派仍取 P136 原始直接声明。
for(const genre of ['Q37073','Q11399','Q11401']) for(const country of ['Q148','Q865','Q334','Q833']) {
  await discover(genre,'P27='+country);
}
await resolveNames();
for(const id of ['Q213665','Q131578']) await discover(id,'P1902');
await resolveNames();
