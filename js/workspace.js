/* ---------- v16 workspace FS (IndexedDB 'files2', cached per workspace) ---------- */
const FS_MAX=600000,SEEN=new Set(),RD=new Map(),LAST=[],FSC=new Map(),fmOpen=new Set();let fmCur=null,CUR=null;
const rq=r=>new Promise((a,b)=>{r.onsuccess=()=>a(r.result);r.onerror=()=>b(r.error)});
const fsStr=async(n,m)=>(await openDB()).transaction(n,m).objectStore(n);
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),vis=f=>!f.path.endsWith('/.keep')&&f.path!=='.keep';
const wsName=()=>S.ws.list.find(w=>w.id===S.ws.cur)?.name||'';
async function fsLoad(){
  if(!S.ws||!S.ws.list?.length)S.ws={cur:'default',list:[{id:'default',name:'المشروع الأول'}]};
  if(!S.ws.list.some(w=>w.id===S.ws.cur))S.ws.cur=S.ws.list[0].id;
  try{const old=await rq((await fsStr('files','readonly')).getAll());if(old.length){for(const f of old)await rq((await fsStr('files2','readwrite')).put({...f,ws:'default',key:'default::'+f.path}));await rq((await fsStr('files','readwrite')).clear())}}catch{}
  FSC.clear();SEEN.clear();for(const f of await rq((await fsStr('files2','readonly')).getAll()))if(f.ws===S.ws.cur)FSC.set(f.path,f)
}
const fsAll=async()=>[...FSC.values()].filter(vis),fsGet=async p=>FSC.get(p);
async function fsPut(f){if(CPA&&!CPA.has(f.path))CPA.set(f.path,FSC.has(f.path)?FSC.get(f.path).content:null);f={...f,ws:S.ws.cur,key:S.ws.cur+'::'+f.path};FSC.set(f.path,f);await rq((await fsStr('files2','readwrite')).put(f))}
async function fsDel(p){if(CPA&&!CPA.has(p))CPA.set(p,FSC.has(p)?FSC.get(p).content:null);FSC.delete(p);await rq((await fsStr('files2','readwrite')).delete(S.ws.cur+'::'+p))}
async function fsDelWs(id){const st=await fsStr('files2','readonly'),all=await rq(st.getAll());for(const f of all)if(f.ws===id)await rq((await fsStr('files2','readwrite')).delete(f.key))}
function normPath(p){const a=[];for(const s of String(p||'').replace(/\\/g,'/').split('/')){if(!s||s==='.')continue;if(s==='..')throw Error('المسار غير مسموح');a.push(s)}if(!a.length)throw Error('path مطلوب');return a.join('/')}
async function fsSave(path,content){if(content.length>FS_MAX)throw Error('الملف كبير جداً');const o=FSC.get(path);await fsPut({path,content,prev:o?o.content:null,updated:Date.now()});SEEN.add(path);if($('#fmov')&&!fmCur)fmDraw()}
async function fsMove(a,b){const f=FSC.get(a);if(!f)throw Error('غير موجود: '+a);if(FSC.has(b))throw Error('الوجهة موجودة: '+b);await fsPut({...f,path:b});try{await fsDel(a)}catch(e){try{await fsDel(b)}catch(_){}throw e}if(SEEN.delete(a))SEEN.add(b)}
const nl=s=>String(s??'').replace(/\r\n/g,'\n');
async function needFile(p,seen=true){p=normPath(p);const f=FSC.get(p);if(!f)throw Error('الملف غير موجود: '+p+' — راجع قائمة ملفات المشروع في السياق');if(seen&&!SEEN.has(p))throw Error('اقرأ الملف بـ read_file أولاً قبل تعديله');return f}
function nearest(src,old){const sl=src.split('\n'),ol=old.split('\n').map(x=>x.trim()).filter(x=>x.length>=6).sort((a,b)=>b.length-a.length);for(const k of ol.slice(0,3))for(const w of[40,24,12]){const i=sl.findIndex(x=>x.includes(k.slice(0,w)));if(i>=0){const s=Math.max(0,i-1),e=Math.min(sl.length,i+4);return 'أقرب مقطع (سطر '+(i+1)+'):\n'+sl.slice(s,e).map((x,j)=>(s+j+1)+'\t'+x).join('\n').slice(0,600)+'\nانسخ old_string حرفياً من هنا.'}}return 'اقرأ الملف مجدداً وانسخ النص حرفياً.'}
function findLoose(src,old){const sl=src.split('\n'),ol=old.split('\n');while(ol.length&&!ol[ol.length-1].trim())ol.pop();const hits=[];if(ol.length)for(let i=0;i+ol.length<=sl.length;i++){let ok=true;for(let j=0;j<ol.length;j++)if(sl[i+j].trim()!==ol[j].trim()){ok=false;break}if(ok)hits.push(i)}return{hits,len:ol.length}}
/* ---------- syntax lint after write/edit ---------- */
const lintJS=s=>{if(/^\s*(import|export)\s/m.test(s))return null;try{new Function(s);return null}catch(e){return e.message}};
function lintCSS(s){s=s.replace(/\/\*[\s\S]*?\*\//g,'').replace(/(["'])(?:\\.|(?!\1).)*\1/g,'');const o=(s.match(/\{/g)||[]).length,c=(s.match(/\}/g)||[]).length;return o===c?null:'أقواس CSS غير متوازنة ({ '+o+' مقابل } '+c+')'}
function lintHTML(s){const er=[],tr=new Set('div span section main header footer nav ul ol table form button a select textarea aside article h1 h2 h3 h4 h5 h6'.split(' '));
  let i=0;s.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi,(m,at,code)=>{i++;if(/\bsrc\s*=/i.test(at)||/type\s*=\s*["'](?!text\/javascript|application\/javascript)/i.test(at)||!code.trim())return m;const e=lintJS(code);if(e)er.push('JS في <script> رقم '+i+': '+e);return m});
  (s.match(/<style\b[^>]*>[\s\S]*?<\/style>/gi)||[]).forEach(b=>{const e=lintCSS(b.replace(/<\/?style[^>]*>/gi,''));if(e)er.push(e)});
  const t=s.replace(/<!--[\s\S]*?-->/g,'').replace(/<(script|style)\b[\s\S]*?<\/\1>/gi,'<$1></$1>'),st=[];
  t.replace(/<(\/?)([a-zA-Z][\w-]*)[^>]*?(\/?)>/g,(m,cl,n,sf)=>{n=n.toLowerCase();if(!tr.has(n)||sf)return m;if(!cl)st.push(n);else if(st[st.length-1]===n)st.pop();else if(st.includes(n)){er.push('الوسم <'+st[st.length-1]+'> غير مغلق قبل </'+n+'>');while(st.pop()!==n);}else er.push('وسم إغلاق زائد </'+n+'>');return m});
  if(st.length)er.push('وسوم غير مغلقة: '+st.slice(-3).map(x=>'<'+x+'>').join(' '));return er.slice(0,3)}
function lint(path,src){let e=[];if(/\.(m?js|cjs)$/i.test(path)){const x=lintJS(src);if(x)e=[x]}else if(/\.json$/i.test(path)){try{JSON.parse(src)}catch(x){e=['JSON: '+x.message]}}else if(/\.css$/i.test(path)){const x=lintCSS(src);if(x)e=[x]}else if(/\.html?$/i.test(path))e=lintHTML(src);return e}
const withLint=(o,path,src)=>{LASTCODE=path;const e=lint(path,src);return e.length?{...o,syntax_errors:e,hint:'الملف حُفظ لكن فيه أخطاء صياغة؛ أصلحها الآن.'}:o};
/* ---------- tool schemas ---------- */
const fd=(name,description,properties,required)=>({type:'function',function:{name,description,parameters:{type:'object',properties,required}}});
const P={path:{type:'string',description:'مسار الملف مثل src/app.js'}};
Object.assign(toolDefs,{
list_files:fd('list_files','List all files in the workspace with line counts. Optional path prefix filter.',{path:{type:'string'}},[]),
read_file:fd('read_file','Read file code with line numbers (default 80 lines, max 200 per range). start_line/end_line pick a range; symbol:"name" returns the WHOLE function/class/variable/CSS rule in one call (instead of search_files then read_file); ranges:[{path?,start_line?,end_line?,symbol?}] reads several ranges/files in ONE call. Without a range large files return only an outline.',{...P,start_line:{type:'integer'},end_line:{type:'integer'},symbol:{type:'string',description:'function/class/variable name or CSS selector (.cls or #id)'},ranges:{type:'array',items:{type:'object',properties:{path:{type:'string'},start_line:{type:'integer'},end_line:{type:'integer'},symbol:{type:'string'}}}}},[]),
write_file:fd('write_file','Create a file or fully overwrite it (existing files must be read first). For multi-file projects pass files:[{path,content}] to write all of them in ONE call. Returns syntax errors. Use edit_file for small changes; a near-identical rewrite of a 40+ line file is refused once.',{...P,content:{type:'string'},files:{type:'array',items:{type:'object',properties:{path:{type:'string'},content:{type:'string'}},required:['path','content']}}},[]),
edit_file:fd('edit_file','Edit a file (read it first). Replace old_string with new_string (must match exactly once; add context lines or use replace_all). Put ALL changes to the file in ONE call via edits:[{old_string,new_string,replace_all?}] (atomic). Or insert text after line N with after_line+text (0 = top).',{...P,old_string:{type:'string'},new_string:{type:'string'},replace_all:{type:'boolean'},edits:{type:'array',items:{type:'object',properties:{old_string:{type:'string'},new_string:{type:'string'},replace_all:{type:'boolean'}},required:['old_string','new_string']}},after_line:{type:'integer'},text:{type:'string'}},['path']),
insert_lines:fd('insert_lines','Insert text after a given line number (0 = top of file). Read the file first.',{...P,after_line:{type:'integer'},text:{type:'string'}},['path','after_line','text']),
search_files:fd('search_files','Search file contents (case-insensitive regex or text). Returns path:line matches (max 60). context:N (1-3) adds N lines around each match (max 20 matches) so you often can skip read_file.',{pattern:{type:'string'},path:{type:'string',description:'optional path prefix'},context:{type:'integer'}},['pattern']),
delete_file:fd('delete_file','Delete a file from the workspace.',P,['path']),
move_file:fd('move_file','Move or rename a file (creates folders automatically).',{from:{type:'string'},to:{type:'string'}},['from','to']),
todo_write:fd('todo_write','Create/update the checklist for jobs of 4+ steps. Always send the FULL list; status: pending|in_progress|done; exactly one in_progress.',{todos:{type:'array',items:{type:'object',properties:{text:{type:'string'},status:{type:'string',enum:['pending','in_progress','done']}},required:['text','status']}}},['todos'])});
const OUT_RE=/^\s*(?:(?:async\s+)?function\b|class\b|(?:export\s+)?(?:const|let|var)\s+[\w$]+\s*=\s*(?:async\s*)?(?:\(|function|[\w$]+\s*=>)|def\s|<(?:header|main|footer|section|nav|aside|form|script|style|template)\b|<div\s+id=|@media|\/\*\s*[-=#]|\/\/\s*[-=#]{2,}|#{1,3}\s|[.#][\w-]+[^{]*\{\s*$)/;
function outlineOf(L){const o=[];L.forEach((x,i)=>{if(OUT_RE.test(x))o.push((i+1)+': '+x.trim().slice(0,70))});if(o.length>70){const k=o.length/70;return Array.from({length:70},(_,j)=>o[Math.floor(j*k)])}return o}
/* ---------- v33 helpers: rewrite guard, symbol lookup ---------- */
const REWR=new Set();
function simLines(a,b){const m=new Map();let na=0,nb=0,sh=0;for(const x of a){const s=x.trim();if(s.length>2){na++;m.set(s,(m.get(s)||0)+1)}}for(const x of b){const s=x.trim();if(s.length<3)continue;nb++;const k=m.get(s);if(k>0){m.set(s,k-1);sh++}}const mx=Math.max(na,nb);return mx?sh/mx:0}
function symDefs(sym){
  const s=sym.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),B='(?<![\\w$.])',R=(x,nb)=>[new RegExp(x),nb];
  if(/^[.#]/.test(sym))return[R('^\\s*[^{};]*'+s+'(?![\\w-])[^{};]*\\{',true)];
  return[
    R(B+'(?:async\\s+)?function\\s*\\*?\\s*'+s+'\\s*\\(',true),
    R(B+'class\\s+'+s+'(?![\\w$])',true),
    R('^\\s*(?:async\\s+)?def\\s+'+s+'\\s*\\(',true),
    R(B+'(?:export\\s+)?(?:const|let|var)\\s+'+s+'\\s*[=:]',false),
    R('^\\s*(?:(?:async|static|get|set|public|private|protected|override)\\s+)*\\*?'+s+'\\s*\\([^)]*\\)\\s*(?::\\s*[\\w<>\\[\\]|., ]+)?\\s*\\{',true),
    R('(?<![\\w$])'+s+'\\s*[:=]\\s*(?:async\\s*)?(?:function\\b|\\([^)]*\\)\\s*=>|[\\w$]+\\s*=>)',false)]}
function defEnd(L,i,c,path,nb){
  if(/\.py$/i.test(path)){const ind=x=>x.length-x.trimStart().length,b=ind(L[i]);let e=i;for(let j=i+1;j<L.length;j++){if(!L[j].trim())continue;if(ind(L[j])<=b&&!/^\s*[)\]}]/.test(L[j]))break;e=j}return e}
  const st=[];let body=false,q='',cm=false,pv='(';
  for(let li=i;li<Math.min(L.length,i+400);li++){
    const s=L[li];
    for(let x=li===i?c:0;x<s.length;x++){
      const ch=s[x],n=s[x+1];
      if(cm){if(ch==='*'&&n==='/'){cm=false;x++}continue}
      if(q){if(ch==='\\')x++;else if(ch===q){q='';pv=ch}continue}
      if(ch==='/'&&n==='/')break;
      if(ch==='/'&&n==='*'){cm=true;x++;continue}
      if(ch==='"'||ch==="'"||ch==='`'){q=ch;continue}
      if(ch==='/'&&(/[(,=:[!&|?{};]/.test(pv)||/(?:^|[^\w$])(?:return|typeof|case|throw|void|delete|in|of|else|do|new)\s*$/.test(s.slice(Math.max(0,x-12),x)))){let y=x+1,cl=false;for(;y<s.length;y++){const z=s[y];if(z==='\\')y++;else if(z==='[')cl=true;else if(z===']')cl=false;else if(z==='/'&&!cl)break}if(y<s.length){x=y;pv=')';continue}}
      if(ch==='('||ch==='[')st.push(ch);
      else if(ch==='{'){if(st.includes('(')||st.includes('['))st.push('x');else{st.push('{');body=true}}
      else if(ch===')'||ch===']')st.pop();
      else if(ch==='}'){const z=st.pop();if(z==='{'&&!st.length)return li}
      if(ch.trim())pv=ch}
    if(q==='"'||q==="'")q='';
    if(!nb&&!body&&!q&&!cm&&!st.length&&!/[=>,+\-*\/&|?:(\[{]\s*$/.test(s))return li}
  return -1}
function findSym(L,sym,path){
  for(const [re,nb] of symDefs(sym)){
    const hits=[];for(let i=0;i<L.length&&hits.length<6;i++){const m=re.exec(L[i]);if(m)hits.push([i,m.index])}
    if(!hits.length)continue;
    const [i,c]=hits[0];return{i,e:defEnd(L,i,c,path,nb),also:hits.slice(1).map(h=>h[0]+1)}}
  return null}
const fmtL=(L,s,e)=>L.slice(s-1,e).map((x,i)=>(s+i)+'\t'+x).join('\n');
async function readOne({path,start_line,end_line,symbol}){
  const f=await needFile(path,false),L=nl(f.content).split('\n'),total=f.content?L.length:0;SEEN.add(f.path);
  if(!total)return{path:f.path,content:''};
  const hv=h32(f.content);
  if(symbol){
    const sy=String(symbol).trim(),r=sy&&findSym(L,sy,f.path);
    if(!r)throw Error('الرمز «'+sy+'» غير موجود في '+f.path+' — جرّب search_files أو اقرأ نطاقاً بـ start_line/end_line.');
    let s=r.i+1;if(/\.py$/i.test(f.path))while(s>1&&L[s-2].trim().startsWith('@'))s--;
    let e=r.e<0?Math.min(total,s+79):r.e+1,more=false;if(e-s>199){e=s+199;more=true}
    const rk=f.path+'|#'+sy+'|'+s+'|'+e;if(RD.get(rk)===hv)return{path:f.path,symbol:sy,from:s,to:e,unchanged:true,note:'نفس الرمز قرأته سابقاً ولم يتغيّر الملف؛ استخدم ما قرأته.'};RD.set(rk,hv);
    return{path:f.path,symbol:sy,from:s,to:e,...(more?{more:true}:{}),...(r.also.length?{also_at:r.also}:{}),content:fmtL(L,s,e)}}
  let s=Math.max(1,start_line|0||1),e=Math.min(total,end_line|0||s+79);if(e-s>199)e=s+199;
  if(!start_line&&!end_line&&total>120)return{path:f.path,total_lines:total,partial:true,note:'ملف كبير ('+total+' سطر): لم يُعرض كاملاً توفيراً للتوكن. حدّد الموضع بـ search_files أو اقرأ دالة كاملة بـ symbol أو نطاقاً صغيراً (≤ 80 سطراً) ثم edit_file.',outline:outlineOf(L)};
  if(s>total)throw Error('start_line أكبر من عدد الأسطر ('+total+')');
  const rk=f.path+'|'+s+'|'+e;if(RD.get(rk)===hv)return{path:f.path,from:s,to:e,unchanged:true,note:'نفس النطاق قرأته سابقاً ولم يتغيّر الملف؛ استخدم ما قرأته.'};RD.set(rk,hv);
  return{path:f.path,from:s,to:e,...(e<total?{more:true,total_lines:total}:{}),content:fmtL(L,s,e)}}
async function writeOne(path,content){
  path=normPath(path);const ex=FSC.get(path);
  if(ex&&!SEEN.has(path))throw Error('الملف موجود: اقرأه بـ read_file أولاً أو استخدم edit_file');
  content=String(content??'');
  if(ex){
    const o=nl(ex.content),n=nl(content);
    if(o===n)return{path,action:'unchanged',lines:n.split('\n').length};
    const oL=o.split('\n');
    if(oL.length>40&&!REWR.has(path)){const r=simLines(oL,n.split('\n'));if(r>=.7){REWR.add(path);const er=Error('الملف موجود ('+oL.length+' سطر) والمحتوى الجديد يطابق '+Math.round(r*100)+'% من القديم؛ إعادة كتابته كاملاً تُهدر التوكن ولم يُحفظ شيء. استخدم edit_file بـ edits:[{old_string,new_string}] للأجزاء المتغيرة فقط. إن كانت الإعادة الكاملة مقصودة فكرّر الاستدعاء وسيُقبل.');er.rewrite=true;throw er}}}
  await fsSave(path,content);
  return withLint({path,action:ex?'overwritten':'created',lines:content.split('\n').length},path,content)}
Object.assign(toolFn,{
async list_files({path}={}){const pre=path?normPath(path):'',l=(await fsAll()).filter(f=>f.path.startsWith(pre)).sort((a,b)=>a.path.localeCompare(b.path));return{count:l.length,files:l.map(f=>({path:f.path,lines:f.content?f.content.split('\n').length:0,chars:f.content.length}))}},
async read_file(a){
const rs=Array.isArray(a?.ranges)&&a.ranges.length?a.ranges:null;if(!rs)return readOne(a||{});
if(rs.length>8)throw Error('الحد الأقصى 8 نطاقات في الاستدعاء الواحد');
const out=[];let used=0;
for(const it of rs){const x={...(it||{}),path:it?.path||a.path};
  if(used>=400){out.push({path:String(x.path||''),skipped:true,note:'تجاوزت حد 400 سطر في الاستدعاء؛ اطلبه باستدعاء منفصل'});continue}
  try{const r=await readOne(x);if(r.from)used+=r.to-r.from+1;out.push(r)}catch(e){out.push({path:String(x.path||''),error:e.message})}}
if(out.every(r=>r.error))throw Error(out.map(r=>r.path+': '+r.error).join(' | '));
return{results:out}},
async write_file({path,content,files}){
const L=Array.isArray(files)&&files.length?files:null;
if(!L)return writeOne(path,content);
if(L.length===1)return writeOne(L[0]?.path,L[0]?.content);
if(L.length>12)throw Error('الحد الأقصى 12 ملفاً في الاستدعاء الواحد');
const paths=L.map(it=>normPath(it?.path));if(new Set(paths).size!==paths.length)throw Error('مسارات مكررة في write_file');for(let i=0;i<L.length;i++){const it=L[i],p=paths[i],existing=FSC.get(p);if(typeof it?.content!=='string')throw Error('content مطلوب: '+p);if(it.content.length>FS_MAX)throw Error('الملف كبير جداً: '+p);if(existing&&!SEEN.has(p))throw Error('اقرأ الملف أولاً: '+p)}
const out=[],bad=[];
for(const it of L){try{out.push(await writeOne(it?.path,it?.content))}catch(e){bad.push({path:String(it?.path||''),error:e.message})}}
if(!out.length)throw Error(bad.map(x=>x.path+': '+x.error).join(' | '));
const h=out.find(x=>/\.html?$/i.test(x.path));if(h)LASTCODE=h.path;
return{passed:bad.length===0,partial:bad.length>0,files:out.concat(bad)}},
async edit_file({path,old_string,new_string,replace_all,edits,after_line,text}){
if(after_line!=null&&old_string===undefined&&!edits){if(S.toolOff.insert_lines)throw Error('الإدراج بالسطر معطّل في الإعدادات');return toolFn.insert_lines({path,after_line,text})}
const f=await needFile(path);let src=nl(f.content);const list=Array.isArray(edits)&&edits.length?edits:[{old_string,new_string,replace_all}];
if(list.length>40)throw Error('الحد الأقصى 40 تعديلاً في الاستدعاء الواحد');
let line,total=0;
for(let i=0;i<list.length;i++){const e=list[i]||{},old=nl(e.old_string??''),nw=nl(e.new_string??''),tg=list.length>1?'[تعديل '+(i+1)+'] ':'';
if(!old)throw Error(tg+'old_string فارغ');if(old===nw)throw Error(tg+'old_string و new_string متطابقان');
const n=src.split(old).length-1;
if(n===1||(n>1&&e.replace_all)){total+=n;if(line===undefined)line=src.slice(0,src.indexOf(old)).split('\n').length;src=src.split(old).join(nw)}
else if(n>1)throw Error(tg+'وُجد '+n+' تطابقات؛ أضف أسطراً محيطة لتصبح فريدة أو استخدم replace_all');
else throw Error(tg+'old_string غير موجود حرفياً. '+nearest(src,old))}
await fsSave(f.path,src);const o={path:f.path,at_line:line};if(total>1)o.replaced=total;if(list.length>1)o.edits=list.length;return withLint(o,f.path,src)},
async insert_lines({path,after_line,text}){const f=await needFile(path),L=nl(f.content).split('\n'),n=after_line;if(!Number.isInteger(n)||n<0||n>L.length)throw Error('after_line خارج النطاق (0-'+L.length+')');L.splice(n,0,...nl(text).replace(/\n$/,'').split('\n'));const out=L.join('\n');await fsSave(f.path,out);return withLint({path:f.path,inserted_at:n+1},f.path,out)},
async search_files({pattern,path,context}){let re;try{re=new RegExp(pattern,'i')}catch{re=new RegExp(String(pattern).replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'i')}const pre=path?normPath(path):'',cx=Math.min(3,Math.max(0,context|0)),cap=cx?20:60,m=[];let total=0;for(const f of await fsAll()){if(!f.path.startsWith(pre))continue;const L=nl(f.content).split('\n');L.forEach((x,i)=>{if(re.test(x)){total++;if(m.length>=cap)return;const o={path:f.path,line:i+1,text:x.trim().slice(0,140)};if(cx){const s=Math.max(0,i-cx);o.ctx=L.slice(s,i+cx+1).map((y,j)=>(s+j+1)+'\t'+y.slice(0,160)).join('\n')}m.push(o)}})}return{count:total,returned:m.length,truncated:total>cap,matches:m}},
async delete_file({path}){const f=await needFile(path,false);await fsDel(f.path);if($('#fmov')){fmCur=null;fmDraw()}return{deleted:f.path}},
async move_file({from,to}){from=normPath(from);to=normPath(to);await fsMove(from,to);if($('#fmov')&&!fmCur)fmDraw();return{from,to}},
async todo_write({todos}){const L=(Array.isArray(todos)?todos:[]).slice(0,30).map(t=>({text:String(t?.text||'').slice(0,160),status:['pending','in_progress','done'].includes(t?.status)?t.status:'pending'})).filter(t=>t.text);if(!L.length)throw Error('todos فارغة');if(L.filter(t=>t.status==='in_progress').length!==(L.every(t=>t.status==='done')?0:1))throw Error('يجب أن توجد مهمة واحدة فقط in_progress أثناء العمل، ولا شيء بعد اكتمال كل المهام');if(CUR){CUR.prev=CUR.a.todos||CUR.c.todos||null;CUR.c.todos=L;CUR.a.todos=structuredClone(L)}return{done:L.filter(t=>t.status==='done').length,total:L.length}}});
/* ---------- verify_code: runtime test in sandboxed iframe ---------- */
let LASTCODE=null;
const LOCALREF=u=>!/^(https?:|data:|blob:|\/\/)/i.test(u);
function inlineLocal(html,pagePath='index.html'){
  const folder=pagePath.includes('/')?pagePath.slice(0,pagePath.lastIndexOf('/')+1):'';
  const resolve=u=>{try{return normPath(folder+decodeURIComponent(u.split(/[?#]/)[0]))}catch{return null}};
  return html.replace(/<link\b[^>]*rel=["']?stylesheet["']?[^>]*>/gi,m=>{const h=(m.match(/href=["']([^"']+)["']/i)||[])[1],x=h&&LOCALREF(h)&&FSC.get(resolve(h));return x?'<style>'+x.content+'</style>':m})
    .replace(/<script\b([^>]*?)\bsrc=["']([^"']+)["']([^>]*)>\s*<\/script>/gi,(m,a,s,b)=>{const x=LOCALREF(s)&&FSC.get(resolve(s));return x?'<script'+a+b+'>'+x.content.replace(/<\/script/gi,'<\\/script')+'<\/script>':m})}
function sandboxRun(html,ms=4000){return new Promise(res=>{
  const id='v'+uid(),out={errors:[],warnings:[]},fr=document.createElement('iframe');
  fr.setAttribute('sandbox','allow-scripts allow-modals');fr.style.cssText='position:fixed;left:-9999px;top:0;width:1024px;height:768px;border:0;visibility:hidden';
  const probe='<script>(function(){var id='+JSON.stringify(id)+',send=function(t,m){try{parent.postMessage({vc:id,t:t,m:String(m).slice(0,300)},"*")}catch(e){}};'
  +'window.addEventListener("error",function(e){var t=e.target;if(t&&t!==window&&(t.src||t.href))send("res",t.src||t.href);else send("err",(e.message||"error")+(e.lineno?" (line "+e.lineno+")":""))},true);'
  +'window.addEventListener("unhandledrejection",function(e){send("err","Promise: "+(e.reason&&e.reason.message||e.reason))});'
  +'console.error=function(){send("err","console.error: "+[].slice.call(arguments).join(" "))};window.alert=window.confirm=window.prompt=function(){return null};'
  +'window.addEventListener("load",function(){setTimeout(function(){var miss=[];'
  +'document.querySelectorAll("[onclick],[onchange],[oninput],[onsubmit]").forEach(function(el){["onclick","onchange","oninput","onsubmit"].forEach(function(a){var v=el.getAttribute(a),m=v&&v.match(/^\\s*([A-Za-z_$][\\w$]*)\\s*\\(/);if(m&&typeof window[m[1]]!=="function"&&miss.indexOf(m[1])<0)miss.push(m[1])})});'
  +'if(miss.length)send("err","Undefined handler functions: "+miss.join(", "));'
  +'var d={},dup=[];document.querySelectorAll("[id]").forEach(function(e){d[e.id]=(d[e.id]||0)+1;if(d[e.id]===2)dup.push(e.id)});if(dup.length)send("warn","Duplicate ids: "+dup.join(", "));'
  +'send("done",document.body?document.body.innerText.trim().length:0)},700)});})()<\/script>';
  let fin=false;const end=()=>{if(fin)return;fin=true;removeEventListener('message',on);fr.remove();res(out)};
  const on=e=>{const d=e.data;if(!d||d.vc!==id)return;
    if(d.t==='err')out.errors.push(d.m);else if(d.t==='warn')out.warnings.push(d.m);
    else if(d.t==='res'){(LOCALREF(d.m)?out.errors:out.warnings).push((LOCALREF(d.m)?'Missing local resource: ':'External resource failed to load: ')+d.m)}
    else if(d.t==='done'){if(!+d.m)out.warnings.push('Page rendered empty (no visible text)');setTimeout(end,150)}};
  addEventListener('message',on);setTimeout(end,ms);
  fr.srcdoc=/<head[^>]*>/i.test(html)?html.replace(/<head[^>]*>/i,m=>m+probe):probe+html;document.body.append(fr)})}
function idRefs(html){const ids=new Set([...html.matchAll(/\bid=["']([^"']+)["']/g)].map(m=>m[1])),miss=new Set();
  [...html.matchAll(/getElementById\(\s*["']([^"']+)["']\s*\)/g)].forEach(m=>{if(!ids.has(m[1]))miss.add(m[1])});
  [...html.matchAll(/querySelector\(\s*["']#([\w-]+)["']\s*\)/g)].forEach(m=>{if(!ids.has(m[1]))miss.add(m[1])});
  return miss.size?['Script references ids missing from HTML: '+[...miss].slice(0,6).join(', ')]:[]}
toolDefs.verify_code=fd('verify_code','Lint a file and, for HTML, run it in a sandbox: reports runtime errors, undefined handlers, missing ids/resources. The system also runs it automatically after code changes; call it yourself only to re-check. path optional (default: last edited file).',{path:{type:'string',description:'optional file path'}},[]);
const VC=new Map();
const vSkel=h=>h.replace(/<!--[\s\S]*?-->/g,'').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,'').replace(/(^|[\s;{}>])\/\*[\s\S]*?\*\//g,'$1').replace(/(^|[^:"'\\\w\/])\/\/[^\n]*/g,'$1').replace(/\s+/g,' ').replace(/\s*([<>{}();,=:])\s*/g,'$1').trim();
function vPack(path,errors,warnings,checked,cached){const passed=!errors.length,o={path,passed};if(!passed){o.checked=checked;o.errors=errors.slice(0,8)}if(warnings.length)o.warnings=warnings.slice(0,6);if(!passed){o.hint='أصلح كل الأخطاء بـ edit_file ثم أعد verify_code قبل التسليم.';if(cached)o.cached=true}return o}
toolFn.verify_code=async({path}={})=>{
  let f;if(path)f=await needFile(path,false);else{const all=await fsAll();f=(LASTCODE&&FSC.get(LASTCODE))||all.find(x=>x.path==='index.html')||all.find(x=>/\.html?$/i.test(x.path))||all.find(x=>/\.(m?js|css|json)$/i.test(x.path))}
  if(!f)throw Error('لا يوجد ملف للفحص');
  const src=nl(f.content),isH=/\.html?$/i.test(f.path),isPy=/\.py$/i.test(f.path);
  let inl=src;if(isH){try{inl=inlineLocal(src,f.path)}catch{inl=src}}
  const all=isPy?await fsAll():null,key=h32(isPy?all.map(x=>x.path+'\u0001'+x.content).join('\u0002'):inl)+':'+(isPy?all.length:inl.length),c=VC.get(f.path);
  if(c&&c.key===key){logDiag('agent','verify cache hit',f.path);return vPack(f.path,c.errors,c.warnings,c.checked,true)}
  const errors=[...lint(f.path,src)],warnings=[],checked=['syntax'];let rt=null,sk='',keep=true;
  if(isH&&!errors.length){
    checked.push('runtime');sk=vSkel(inl);
    if(false&&c&&c.rt&&c.sk===sk){logDiag('agent','verify: only css/comments changed, runtime reused',f.path);rt=c.rt;errors.push(...rt.errors);warnings.push(...rt.warnings,...idRefs(src))}
    else{const r=await sandboxRun(inl);rt={errors:r.errors,warnings:r.warnings};errors.push(...r.errors);warnings.push(...r.warnings,...idRefs(src))}}
  else if(isPy){checked.push('python');const r=await pyRun({files:all.map(x=>({path:x.path,content:x.content})),mode:'check'},25000+(PYREADY?0:45000));if(r.syntaxErrors?.length)errors.push(...r.syntaxErrors);else if(r.ok===false){keep=false;errors.push('تعذّر إكمال فحص Python: '+(r.err||'').slice(0,140))}if(r.tests&&r.tests[1]>0)errors.push(r.tests[1]+' اختبار فاشل من '+r.tests[0]+' — شغّل run_code(test:true) للتفاصيل')}
  else if(/\.(m?js|cjs)$/i.test(f.path))warnings.push('فحص صياغة JavaScript فقط؛ استخدم run_code للتحقق من التنفيذ.');
  else if(!/\.(html?|css|json)$/i.test(f.path))warnings.push('هذا النوع لا يمكن تشغيله داخل المتصفح؛ رُوجعت صياغته فقط، راجع المنطق يدوياً.');
  if(keep)VC.set(f.path,{key,sk:rt?sk:'',rt,errors:[...errors],warnings:[...warnings],checked});
  return vPack(f.path,errors,warnings,checked,false)};
function elideArgs(tc,ok,out,rw){if(!ok&&!rw)return;const n=tc.function.name;if(!/^(write_file|insert_lines|edit_file)$/.test(n))return;try{const j=JSON.parse(tc.function.arguments||'{}');
if(n==='edit_file'){let ch=false;const cut=o=>{for(const k of['old_string','new_string','text'])if(typeof o[k]==='string'&&o[k].length>400){o[k]=o[k].slice(0,120)+' …(مُختصر؛ التعديل محفوظ في الملف)';ch=true}};cut(j);(j.edits||[]).forEach(e=>e&&typeof e==='object'&&cut(e));if(ch)tc.function.arguments=JSON.stringify(j);return}
const REJ='[لم يُحفظ هذا المحتوى (رُفض)؛ راجع رسالة الخطأ واستخدم edit_file]',sv=(c,p)=>'[تم حفظ '+c.split('\n').length+' سطر في '+p+' — لا يُعاد إرسالها؛ استخدم read_file/search_files عند الحاجة]',k=n==='write_file'?'content':'text';let ch=false;
if(typeof j[k]==='string'&&j[k].length>600){j[k]=rw?REJ:sv(j[k],j.path);ch=true}
if(n==='write_file'&&Array.isArray(j.files)){const bad=new Set((out?.files||[]).filter(x=>x&&x.error).map(x=>x.path));j.files.forEach(x=>{if(x&&typeof x.content==='string'&&x.content.length>600){x.content=(rw||bad.has(x.path))?REJ:sv(x.content,x.path);ch=true}})}
if(ch)tc.function.arguments=JSON.stringify(j)}catch{}}
function vTrack(V,n,args,ok,out){
 if(!ok)return;V.pending=V.pending||new Set();V.failed=V.failed||new Set();
 if(['write_file','edit_file','insert_lines'].includes(n)){
  const rows=out?.files||[{path:out?.path||args.path,action:out?.action}];
  for(const r of rows)if(!r.error&&r.action!=='unchanged'&&/\.(html?|[cm]?js|css|json|py)$/i.test(r.path||''))V.pending.add(r.path);
 }else if(n==='verify_code'&&out?.path){V.pending.delete(out.path);if(out.passed)V.failed.delete(out.path);else V.failed.add(out.path)}
 V.dirty=V.pending.size>0;V.bad=V.failed.size>0;
}
async function verifyPending(V){
 const paths=[...new Set([...(V.pending||[]),...(V.failed||[])])],results=[];
 for(const path of paths){try{const r=await toolFn.verify_code({path});vTrack(V,'verify_code',{path},true,r);results.push(r)}catch(e){results.push({path,passed:false,errors:[e.message]})}}
 return {passed:results.every(r=>r.passed),path:paths.join(', '),errors:results.flatMap(r=>(r.errors||[]).map(e=>r.path+': '+e)),warnings:results.flatMap(r=>r.warnings||[])};
}
/* ===== USD cost accounting and user-configurable agent budget ===== */
// Prices are editable USD / million tokens. Third-party routing fees, image/search charges,
// long-context tiers and external tools may differ: do not present estimates as invoices.
const COST_PRICES={
 'gpt-5.5':[5,30,.5], 'gpt-5.4':[2.5,15,.25], 'gpt-5.4-mini':[.75,4.5,.075],
 'gpt-5.2':[1.75,14,.175], 'gemini-2.5-pro':[1.25,10,.125],
 'gemini-2.5-flash':[.30,2.5,.03], 'gemini-2.5-flash-lite':[.10,.40,.01],
 'claude-opus-5-5':[4,20,.2], 'claude-sonnet-5-5':[2,10,.1]
};
function costCfg(){return S.cost||(S.cost={enabled:false,limit:0,scope:'chat',prices:{}})}
function costKey(provider,model){return String(provider?.url||'').replace(/\/+$/,'').toLowerCase()+'|'+String(model||provider?.model||'').toLowerCase()}
function costPrice(provider,model){const key=costKey(provider,model),custom=costCfg().prices?.[key];if(custom&&[custom.input,custom.output].every(x=>Number.isFinite(+x)&&+x>=0))return {input:+custom.input,output:+custom.output,cached:+(custom.cached??custom.input),source:'custom'};
 const m=String(model||provider?.model||'').toLowerCase().split('/').pop();const direct=COST_PRICES[m];const x=direct;return x?{input:x[0],output:x[1],cached:x[2],source:'reference'}:null}
function costOf(r){if(Number.isFinite(r?.cost)&&r.cost>=0)return r.cost;return Number.isFinite(r?.estimatedCost)?r.estimatedCost:null}
function costSum(rows){return (rows||[]).reduce((total,r)=>total+(costOf(r)||0),0)}
function costTotals(c){return (c?.msgs||[]).reduce((v,m)=>v+costSum(m.reqs),0)}
function costSpent(){return costCfg().scope==='all'?(S.chats||[]).reduce((v,c)=>v+costTotals(c),0):costTotals(chat())}
function costEstimate(rec,p,model){const price=costPrice(p,model);if(!price||rec?.in==null||rec?.out==null)return null;let input=Math.max(0,rec.in),cached=Math.min(input,Math.max(0,rec.cr||0));
 // Cache creation fees / special tiers may not be included in this approximation.
 return ((input-cached)*price.input+cached*price.cached+Math.max(0,rec.out)*price.output)/1e6}
function costReserve(messages,p,model){const price=costPrice(p,model);if(!price)return null;
 // Input reserve is deliberately conservative and output reserve is configurable.
 const chars=JSON.stringify(messages||[]).length;const prompt=Math.ceil(chars/2)+8000;
 return (prompt*price.input+Math.max(256,Math.min(65536,Number(costCfg().reserveTokens)||8192))*price.output)/1e6}
let costPendingUSD=0;
function costCheck(messages,p,model){const cfg=costCfg();if(!cfg.enabled||!(Number(cfg.limit)>0))return 0;
 const reserve=costReserve(messages,p,model);if(reserve===null)throw Error('تم إيقاف الوكيل: لا يوجد سعر لهذا النموذج. أضف أسعار الإدخال والإخراج من الإعدادات قبل المتابعة.');
 const unknown=(cfg.scope==='all'?S.chats:[chat()]).filter(Boolean).some(c=>(c.msgs||[]).some(m=>(m.reqs||[]).some(r=>costOf(r)==null)));if(unknown)throw Error('أوقف سقف الإنفاق الوكيل: توجد طلبات سابقة لا تتوفر تكلفتها. احسبها يدويًا أو ابدأ محادثة جديدة بسقف مستقل.');const spent=costSpent();if(spent+costPendingUSD+reserve>+cfg.limit+1e-10)throw Error('تم إيقاف الوكيل بسبب سقف الإنفاق بالدولار. المستخدم: '+fmtUSD(spent)+' / '+fmtUSD(+cfg.limit)+'؛ الحجز التقديري للطلب التالي '+fmtUSD(reserve)+'. عدّل السقف من الإعدادات.');
 costPendingUSD+=reserve;return reserve;
}
function costSettingsUI(){const cfg=costCfg(),p=prov(),model=p?.model||'',pr=costPrice(p,model),scope=cfg.scope||'chat',spent=costSpent();
 const rows=(S.chats||[]).map(c=>({title:c.title||'محادثة',amount:costTotals(c)})).filter(x=>x.amount>0);
 return `<div class="acc open" id="cost-settings"><div class="acch"><b>💵 تكلفة النماذج وسقف الإنفاق (USD)</b></div><div class="accb">
 <div class="note">الأسعار لكل مليون توكن، قابلة للتعديل لكل مزوّد ونموذج. التكلفة الفعلية من API لها الأولوية؛ الباقي تقديري. السقف محلي في هذا المتصفح، ولا يفرض قيوداً لدى المزوّد ولا يضمن منع جميع الرسوم (مثل أدوات البحث أو المحاولات التي لا ترسل usage).</div>
 <label><input type="checkbox" id="cost-enable" ${cfg.enabled?'checked':''}> تفعيل سقف الإنفاق وإيقاف طلبات الوكيل عند الحد</label>
 <div class="grid2"><label>سقف الإنفاق بالدولار<input id="cost-limit" type="number" min="0" step="0.01" value="${Number(cfg.limit)||0}"></label><label>تطبيق السقف على<select id="cost-scope"><option value="chat" ${scope==='chat'?'selected':''}>المحادثة الحالية</option><option value="all" ${scope==='all'?'selected':''}>كل المحادثات محلياً</option></select></label></div>
 <label>احتياطي الإخراج لكل استدعاء (توكن) <input id="cost-reserve" type="number" min="256" max="65536" step="256" value="${cfg.reserveTokens||8192}"></label>
 <div class="note">المصروف المسجل في النطاق الحالي: <b>${fmtUSD(spent)}</b> ${cfg.enabled&&cfg.limit?' · المتبقي: '+fmtUSD(Math.max(0,cfg.limit-spent)):''}. الحجز تقديري لمنع بداية استدعاء متوقع تجاوزه، وليس حداً صارماً أثناء بث التوكنات.</div>
 <b>سعر النموذج الحالي: ${esc(model||'لم يتم اختيار نموذج')}</b>
 <div class="grid2"><label>Input ($/M)<input id="cost-input" type="number" min="0" step="0.0001" value="${pr?.input??''}" placeholder="مطلوب"></label><label>Output ($/M)<input id="cost-output" type="number" min="0" step="0.0001" value="${pr?.output??''}" placeholder="مطلوب"></label></div>
 <label>Cached Input ($/M)<input id="cost-cached" type="number" min="0" step="0.0001" value="${pr?.cached??''}" placeholder="اختياري"></label>
 <div class="row"><button class="btn pri" id="cost-save" type="button">حفظ السقف والأسعار</button><button class="btn" id="cost-reset-model" type="button">إعادة السعر الافتراضي</button></div>
 <div class="note">جدول الأسعار المرجعية (دولار / 1M توكن):</div>
 <div style="overflow:auto;max-height:240px"><table style="width:100%;font-size:12px;text-align:start"><thead><tr><th>Model</th><th>Input</th><th>Output</th><th>Cached</th></tr></thead><tbody>${Object.entries(COST_PRICES).map(([name,r])=>`<tr><td>${esc(name)}</td><td>$${r[0]}</td><td>$${r[1]}</td><td>$${r[2]}</td></tr>`).join('')}</tbody></table></div>
 <div class="note">${rows.length?'المحادثات المسجلة: '+rows.slice(0,10).map(r=>esc(r.title)+' ('+fmtUSD(r.amount)+')').join(' · '):'لا توجد تكاليف مسجلة بعد.'}</div>
 </div></div>`}
function mountCostSettings(){const host=document.getElementById('tp');if(!host)return;document.getElementById('cost-settings')?.remove();host.insertAdjacentHTML('beforeend',costSettingsUI());
 document.getElementById('cost-save').onclick=()=>{const cfg=costCfg(),price=costPrice(prov(),prov()?.model);const limit=+document.getElementById('cost-limit').value, i=+document.getElementById('cost-input').value,o=+document.getElementById('cost-output').value,c=+document.getElementById('cost-cached').value;
 if(!Number.isFinite(limit)||limit<0){toast('أدخل سقفاً صحيحاً');return}const enabled=document.getElementById('cost-enable').checked;if(enabled&&limit<=0){toast('حدّد سقفًا أكبر من صفر');return}
 if([i,o].some(x=>!Number.isFinite(x)||x<0)||!document.getElementById('cost-input').value||!document.getElementById('cost-output').value){toast('أدخل سعر الإدخال والإخراج');return}
 cfg.limit=limit;cfg.enabled=enabled;cfg.scope=document.getElementById('cost-scope').value;cfg.reserveTokens=Math.max(256,Math.min(65536,+document.getElementById('cost-reserve').value||8192));
 if(prov()?.model){cfg.prices[costKey(prov(),prov().model)]={input:i,output:o,cached:document.getElementById('cost-cached').value?c:i}}save();mountCostSettings();toast('تم حفظ ميزانية الإنفاق وأسعار النموذج')};
 document.getElementById('cost-reset-model').onclick=()=>{const p=prov();if(p)delete costCfg().prices[costKey(p,p.model)];save();mountCostSettings()};
}
/* ---------- v24: real usage metrics (from API usage field) ---------- */
const NOUSAGE=new Set();let LASTU=null,UCTX={t0:0,t1:0,U:null};
function normUsage(c){const now=performance.now(),U=c.U,pd=U?.prompt_tokens_details||{},inp=U?(U.prompt_tokens??U.input_tokens):null;
  return{in:inp??null,out:U?(U.completion_tokens??U.output_tokens??null):null,cr:U?(pd.cached_tokens??U.cache_read_input_tokens??U.prompt_cache_hit_tokens??0):null,cw:U?(pd.cache_write_tokens??U.cache_creation_input_tokens??0):null,ttft:c.t1?c.t1-c.t0:null,gen:c.t1?Math.max(1,now-c.t1):null,ms:now-c.t0,nou:!U||inp==null,cost:U?(typeof U.cost==='number'&&(U.cost>0||!(U.cost_details?.upstream_inference_cost>0))?U.cost:(typeof U.cost_details?.upstream_inference_cost==='number'?U.cost_details.upstream_inference_cost:null)):null,gid:c.gid||null,api:U?.completion_time>0?{gen:U.completion_time*1000,tc:U.completion_tokens,src:'usage'}:null}}
async function callModel(...a){const p=a[5]?.prov||prov(),model=a[5]?.model||p?.model;
 const reserved=costCheck(a[0],p,model);UCTX={t0:performance.now(),t1:0,U:null,gid:null};LASTU=null;
 try{const result=await _callModel(...a);if(AGENT_RUN)AGENT_RUN.tokens+=Number(UCTX.U?.completion_tokens??UCTX.U?.output_tokens)||Math.ceil(JSON.stringify(result).length/3);return result}finally{costPendingUSD=Math.max(0,costPendingUSD-reserved);LASTU=normUsage(UCTX);LASTU.model=model;LASTU.provider=p?.url||'';LASTU.estimatedCost=costEstimate(LASTU,p,model);LASTU.costSource=LASTU.cost!=null?'provider':LASTU.estimatedCost!=null?'estimate':'unknown';}}
function reqTps(r){const a=r.api;if(a&&a.gen>0){const t=a.tc??r.out;if(t!=null)return{v:t/(a.gen/1000),s:'api',t:t,ms:a.gen}}if(r.gen&&r.out!=null)return{v:r.out/(r.gen/1000),s:'cl',t:r.out,ms:r.gen};return null}
function usageStats(rs){const sum=k=>rs.reduce((a,r)=>a+(r[k]||0),0),g=rs.filter(r=>r.gen&&r.out!=null),gt=g.reduce((a,r)=>a+r.gen,0),tf=rs.filter(r=>r.ttft!=null),tp=rs.map(reqTps).filter(Boolean),la=rs.filter(r=>r.api&&r.api.lat>0);
  return{n:rs.length,inp:rs.some(r=>r.in!=null)?sum('in'):null,out:rs.some(r=>r.out!=null)?sum('out'):null,cr:sum('cr'),cw:sum('cw'),cost:rs.some(r=>costOf(r)!=null)?costSum(rs):null,nocost:rs.filter(r=>costOf(r)==null).length,tps:tp.length?(()=>{const T=tp.reduce((a,x)=>a+x.t,0),M=tp.reduce((a,x)=>a+x.ms,0);return M>0?T/(M/1000):null})():null,tsrc:tp.length?(tp.every(x=>x.s==='api')?'api':tp.every(x=>x.s==='cl')?'cl':'mix'):null,lat:la.length?la.reduce((a,r)=>a+r.api.lat,0)/la.length:null,ttft:tf.length?tf.reduce((a,r)=>a+r.ttft,0)/tf.length:null,total:sum('ms'),nou:rs.some(r=>r.nou)}}
const fmtUSD=c=>c==null?'-':'$'+c.toFixed(c===0?2:c<0.01?5:c<1?4:2),fmtN=n=>n==null?'—':n>=1e4?(n/1e3).toFixed(1)+'k':Math.round(n).toLocaleString('en'),fmtMs=ms=>ms==null?'—':ms<1000?Math.round(ms)+' ms':(ms/1000).toFixed(2)+' s';
let UPOP=null;
function closeUPop(){if(UPOP){UPOP.p.remove();UPOP.b.classList.remove('on');UPOP=null}}
function openUsagePop(btn,m){const same=UPOP&&UPOP.b===btn;closeUPop();if(same)return;const st=usageStats(m.reqs),hit=st.inp?Math.min(100,(st.cr||0)/st.inp*100):0;
  const row=(k,v)=>'<div class="ur"><span>'+k+'</span><b>'+v+'</b></div>';
  const p=document.createElement('div');p.className='upop';p.setAttribute('role','dialog');
  p.innerHTML='<div class="uph"><i></i><b>استهلاك هذا الرد</b></div>'+row('الإدخال (Input)',fmtN(st.inp))+row('الإخراج (Output)',fmtN(st.out))+'<div class="ur"><span>إجمالي التكلفة (USD)</span><b>'+fmtUSD(st.cost)+'</b>'+(st.cost!=null&&st.nocost?'<small>تكلفة '+st.nocost+' من '+st.n+' طلب غير متوفرة؛ الرقم ناقص</small>':'')+'</div>'
   +'<div class="ur"><span>الكاش (Cache)</span><b>'+fmtN(st.cr)+'</b><small>'+(st.inp?hit.toFixed(0)+'% من الإدخال':'—')+(st.cw?' · كتابة '+fmtN(st.cw):'')+'</small></div><div class="ubar"><i style="width:'+hit+'%"></i></div>'
   +row('تكلفة الرسالة (تقديري إذا لم يرسلها المزود)',fmtUSD(st.cost))+row('تكلفة المحادثة',fmtUSD(costTotals(chat())))+row('عدد الطلبات للـ AI',st.n)+'<div class="ur"><span>السرعة (TPS)'+(st.n>1?' (متوسط)':'')+'</span><b>'+(st.tps==null?'—':st.tps.toFixed(1)+' <em>tok/s</em>')+'</b>'+(st.tsrc?'<small>'+({api:'بيانات المزوّد (حقيقية)',cl:'قياس المتصفح (المزوّد لم يرسل السرعة)',mix:'مختلط: بعض الطلبات من المزوّد وبعضها من المتصفح'})[st.tsrc]+'</small>':'')+'</div>'+row('زمن أول توكن'+(st.n>1?' (متوسط)':''),fmtMs(st.ttft))+(st.lat!=null?row('Latency (المزوّد)',fmtMs(st.lat)):'')+row('الزمن الكلي',fmtMs(st.total))
   +(st.nou?'<div class="unote">بعض الطلبات لم يرسل المزوّد فيها بيانات usage، فالأرقام ناقصة.</div>':'');
  document.body.append(p);const r=btn.getBoundingClientRect(),w=p.offsetWidth,h=p.offsetHeight;
  p.style.left=Math.min(Math.max(8,r.left+r.width/2-w/2),innerWidth-w-8)+'px';let y=r.top-h-8;if(y<8)y=r.bottom+8;p.style.top=y+'px';btn.classList.add('on');UPOP={p,b:btn}}
document.addEventListener('pointerdown',e=>{if(UPOP&&!UPOP.p.contains(e.target)&&!e.target.closest('[data-act=usage]'))closeUPop()},true);
addEventListener('keydown',e=>{if(e.key==='Escape')closeUPop()});
/* ---------- v24: run_code (Python via Pyodide in a Worker, JS in a Worker) ---------- */
function pyWorkerMain(){let py=null;
  onmessage=async e=>{const{id,files,mode,path}=e.data;let out='',err='';
    try{
      if(!py){importScripts('https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js');py=await loadPyodide()}
      py.setStdout({batched:s=>{out+=s+'\n'}});py.setStderr({batched:s=>{err+=s+'\n'}});
      py.globals.set('WS_FILES',py.toPy(files.map(f=>[f.path,f.content])));py.globals.set('RUN_PATH',path||'');
      py.runPython(`
import os,sys,shutil
shutil.rmtree('/ws',ignore_errors=True)
for p,c in WS_FILES:
    fp='/ws/'+p
    os.makedirs(os.path.dirname(fp),exist_ok=True)
    open(fp,'w',encoding='utf-8').write(c)
os.chdir('/ws')
if '/ws' not in sys.path: sys.path.insert(0,'/ws')
for k in [k for k,v in list(sys.modules.items()) if str(getattr(v,'__file__','') or '').startswith('/ws')]: del sys.modules[k]
`);
      try{await py.loadPackagesFromImports(files.filter(f=>/\.py$/i.test(f.path)).map(f=>f.content).join('\n'))}catch(_){}
      let syntaxErrors=[],tests=null;
      if(mode==='check'){syntaxErrors=py.runPython(`
import json
_e=[]
for p,c in WS_FILES:
    if p.endswith('.py'):
        try: compile(c,p,'exec')
        except SyntaxError as x: _e.append(p+':'+str(x.lineno)+': '+str(x.msg))
json.dumps(_e)
`);syntaxErrors=JSON.parse(syntaxErrors)}
      if(mode==='run')py.runPython(`
import runpy,sys
sys.argv=[RUN_PATH]
runpy.run_path('/ws/'+RUN_PATH,run_name='__main__')
`);
      if(mode==='test'||(mode==='check'&&!syntaxErrors.length))tests=py.runPython(`
import unittest,sys,re
_s=unittest.TestSuite()
_has=any(re.search(r'(^|/)(test_[^/]*|[^/]*_test)\\.py$',p) for p,c in WS_FILES)
if _has:
    for _pat in ('test*.py','*_test.py'):
        _s.addTests(unittest.defaultTestLoader.discover('/ws',pattern=_pat,top_level_dir='/ws'))
_r=unittest.TextTestRunner(stream=sys.stderr,verbosity=1).run(_s)
[_r.testsRun,len(_r.failures)+len(_r.errors)]
`).toJs();
      postMessage({id,ok:true,out,err,tests,syntaxErrors,loaded:true})
    }catch(ex){postMessage({id,ok:false,out,err:err+String(ex&&ex.message||ex),loaded:!!py})}}}
let PYW=null,PYREADY=false;
function pyRun(req,ms){return new Promise(res=>{if(!PYW)PYW=new Worker(URL.createObjectURL(new Blob(['('+pyWorkerMain.toString()+')()'],{type:'text/javascript'})));const w=PYW,id=uid();let t;
  const on=e=>{if(e.data.id!==id)return;clearTimeout(t);w.removeEventListener('message',on);if(e.data.loaded)PYREADY=true;res(e.data)};
  w.addEventListener('message',on);w.onerror=e=>{clearTimeout(t);w.terminate();PYW=null;res({ok:false,out:'',err:'تعذّر تشغيل Worker: '+(e.message||'')})};
  t=setTimeout(()=>{w.removeEventListener('message',on);w.terminate();PYW=null;res({ok:false,timeout:true,out:'',err:'انتهت المهلة ('+Math.round(ms/1000)+'ث): حلقة لا نهائية أو تحميل Pyodide بطيء.'})},ms);
  w.postMessage({...req,id})})}
function jsRun(src,ms){return new Promise(res=>{
  const code="const __o=[];const __s=x=>typeof x==='string'?x:(()=>{try{return JSON.stringify(x)}catch(e){return String(x)}})();console.log=console.info=console.debug=(...a)=>__o.push(a.map(__s).join(' '));console.error=console.warn=(...a)=>__o.push('[err] '+a.map(__s).join(' '));"
   +"function assert(c,m){if(!c)throw new Error(m||'Assertion failed')}assert.equal=(a,b,m)=>{if(a!=b)throw new Error(m||'expected '+__s(b)+' got '+__s(a))};assert.strictEqual=(a,b,m)=>{if(a!==b)throw new Error(m||'expected '+__s(b)+' got '+__s(a))};assert.deepEqual=assert.deepStrictEqual=(a,b,m)=>{if(__s(a)!==__s(b))throw new Error(m||'expected '+__s(b)+' got '+__s(a))};assert.throws=(f,m)=>{try{f()}catch(e){return}throw new Error(m||'expected a throw')};\n"
   +"(async()=>{let ok=true,er='';try{\n"+src+"\n}catch(e){ok=false;er=String(e&&e.stack||e)}postMessage({ok,out:__o.join('\\n'),err:er})})();";
  const w=new Worker(URL.createObjectURL(new Blob([code],{type:'text/javascript'})));let t;const end=r=>{clearTimeout(t);w.terminate();res(r)};
  w.onmessage=e=>end(e.data);w.onerror=e=>end({ok:false,out:'',err:'خطأ: '+(e.message||'syntax error')+(e.lineno?' (سطر '+(e.lineno-2)+')':'')});
  t=setTimeout(()=>end({ok:false,timeout:true,out:'',err:'انتهت المهلة ('+Math.round(ms/1000)+'ث)'}),ms)})}
toolDefs.run_code=fd('run_code','Run Python (Pyodide, stdlib+numpy/pandas, no input()/network) or JavaScript (.js, no import/require) and return stdout/stderr. test:true runs all Python unittest files (test_*.py). timeout_s default 20, max 60.',{path:{type:'string',description:'file to run (.py/.js); omit when test:true'},test:{type:'boolean'},timeout_s:{type:'integer'}},[]);
const cutTxt=(s,n=2500)=>s.length>n?'…(مقتطع)\n'+s.slice(-n):s;
toolFn.run_code=async({path,test,timeout_s}={})=>{const ms=Math.min(60,Math.max(3,timeout_s|0||20))*1000,all=await fsAll(),f=path?await needFile(path,false):null,t0=performance.now();
  if(!f&&!test)throw Error('حدّد path للملف أو استخدم test:true لتشغيل اختبارات Python');
  let r;if(test||(f&&/\.py$/i.test(f.path)))r=await pyRun({files:all.map(x=>({path:x.path,content:x.content})),mode:test?'test':'run',path:f?.path},ms+(PYREADY?0:45000));
  else if(f&&/\.m?js$/i.test(f.path))r=await jsRun(nl(f.content),ms);
  else throw Error('نوع غير مدعوم للتشغيل (Python وJavaScript فقط). لصفحات HTML استخدم verify_code.');
  const tests=r.tests?{run:r.tests[0],failed:r.tests[1]}:undefined,passed=!!r.ok&&!r.timeout&&(!tests||tests.failed===0)&&(!test||(tests&&tests.run>0));
  const o={passed};if(tests)o.tests=tests;if(r.out)o.stdout=cutTxt(r.out);if(r.err)o.stderr=cutTxt(r.err);if(!passed){o.ms=Math.round(performance.now()-t0);o.hint=test&&tests&&tests.run===0?'لم يُعثر على اختبارات؛ أنشئ ملفاً باسم test_*.py (unittest).':'راجع stderr وأصلح السبب ثم أعد التشغيل.'}return o};
/* ---------- loop guard + project map ---------- */
const RO_TOOLS=new Set(['read_file','search_files','list_files']);
const MUT=new Set(['write_file','edit_file','insert_lines','delete_file','move_file']);
// Per-user-request governor. Tool-name changes and no-op writes do not reset it.
let AGENT_RUN=null;
function newAgentRun(){return {requests:0,tools:0,tokens:0,stalled:0,errors:0,seen:new Map(),halt:'',limits:{requests:10,tools:32,tokens:100000,stalled:6}}}
function agentStop(g,reason){if(!g.halt)g.halt='توقف تلقائي لتوفير الطلبات والتوكن: '+reason+' راجع النتائج الحالية؛ لم يُفترض اكتمال المهمة.';const e=Error(g.halt);e.name='AgentLimitError';throw e}
function agentRequest(g,body){if(!g)return;if(g.halt)agentStop(g,g.halt);const tokens=Math.ceil(new TextEncoder().encode(JSON.stringify(body)).length/3);if(g.requests>=g.limits.requests)agentStop(g,'وصل الطلب إلى حد '+g.limits.requests+' اتصالات بالموديل.');if(g.tokens+tokens>g.limits.tokens)agentStop(g,'وصل الطلب إلى ميزانية التوكن التقديرية.');g.requests++;g.tokens+=tokens}
function stableArgs(raw){try{const sort=x=>Array.isArray(x)?x.map(sort):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,sort(x[k])])):x;return JSON.stringify(sort(JSON.parse(raw||'{}')))}catch{return String(raw)}}
function agentSnapshot(){return JSON.stringify([...FSC.values()].filter(vis).map(f=>[f.path,f.content]).sort((a,b)=>a[0].localeCompare(b[0])))}
const _run=runToolCall;
runToolCall=async function(tc){
 const g=AGENT_RUN;if(!g)return _run(tc);
 if(g.halt)agentStop(g,g.halt);
 if(g.tools>=g.limits.tools)agentStop(g,'وصل الطلب إلى حد استدعاءات الأدوات.');
 const before=agentSnapshot(),sig=tc.function.name+'|'+stableArgs(tc.function.arguments)+'|'+h32(before)+':'+before.length;
 if((g.seen.get(sig)||0)>=2)agentStop(g,'تكررت نفس الأداة على نفس الملفات بدون تقدم.');
 g.seen.set(sig,(g.seen.get(sig)||0)+1);g.tools++;
 try{const result=await _run(tc);
  const failed=!!(result?.error||result?.ok===false||result?.passed===false||result?.exitCode>0);
  g.errors=failed?g.errors+1:0;
  if(g.errors>=3)agentStop(g,'فشلت 3 عمليات متتالية.');
  return result;
 }catch(e){if(e.name==='AgentLimitError')throw e;g.errors++;if(g.errors>=3)agentStop(g,'فشلت 3 عمليات متتالية.');throw e}
};
/* ===== Harness vNext: durable task state + safe orchestrated reads + optional Chromium ===== */
const TASK_PHASES=new Set(['planned','in_progress','blocked','completed','failed']);
const TASK_MAX_BYTES=40000;
const taskKey=id=>String(S.ws?.cur||'default')+'::'+String(id||'main').trim();
function taskDB(mode='readonly'){return openDB().then(db=>db.transaction('task_states',mode).objectStore('task_states'))}
function taskRequest(r){return new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
async function taskGet(id='main'){return await taskRequest((await taskDB()).get(taskKey(id)))||null}
async function taskSave(input){
 const id=String(input.id||'main').trim();if(!/^[\w-]{1,64}$/.test(id))throw Error('معرف المهمة غير صالح');
 const old=await taskGet(id),phase=input.phase||old?.phase||'in_progress';if(!TASK_PHASES.has(phase))throw Error('حالة مهمة غير معروفة');
 const fields=['goal','summary','nextAction'];const o={key:taskKey(id),id,workspace:String(S.ws?.cur||'default'),phase,created:old?.created||Date.now(),updated:Date.now()};
 for(const f of fields)o[f]=String(input[f]??old?.[f]??'').slice(0,f==='summary'?5000:2000);
 for(const f of ['completed','remaining','changedFiles','tests','decisions','blockers']){
  const v=input[f]??old?.[f]??[];if(!Array.isArray(v))throw Error(f+' يجب أن تكون مصفوفة');o[f]=v.slice(0,100).map(x=>String(x).slice(0,400));
 }
 o.fileSignatures={};for(const path of o.changedFiles){const f=FSC.get(path);if(f)o.fileSignatures[path]=h32(f.content||'')}
 if(JSON.stringify(o).length>TASK_MAX_BYTES)throw Error('حالة المهمة كبيرة جدًا');
 await taskRequest((await taskDB('readwrite')).put(o));return {saved:true,id,phase,updated:o.updated,completed:o.completed.length,remaining:o.remaining.length};
}
async function taskList(){const all=await taskRequest((await taskDB()).getAll());return all.filter(x=>x.workspace===String(S.ws?.cur||'default')).sort((a,b)=>b.updated-a.updated).slice(0,30).map(x=>({id:x.id,goal:x.goal,phase:x.phase,updated:x.updated,nextAction:x.nextAction}))}
async function taskLoad(id='main'){
 const t=await taskGet(id);if(!t)return {found:false,id};let changed=[];for(const [p,sig] of Object.entries(t.fileSignatures||{}))if(!FSC.has(p)||h32(FSC.get(p).content||'')!==sig)changed.push(p);
 return {found:true,...t,staleFiles:changed,warning:changed.length?'تغيّرت ملفات منذ حفظ حالة المهمة؛ اقرأها وأعد الاختبارات قبل المتابعة':undefined};
}
toolDefs.task_state=fd('task_state','Persistent task checkpoint scoped to the current workspace. action save/load/list. Save progress after important steps and load when resuming. Never store secrets.',{action:{type:'string',enum:['save','load','list']},id:{type:'string'},phase:{type:'string',enum:['planned','in_progress','blocked','completed','failed']},goal:{type:'string'},summary:{type:'string'},nextAction:{type:'string'},completed:{type:'array',items:{type:'string'}},remaining:{type:'array',items:{type:'string'}},changedFiles:{type:'array',items:{type:'string'}},tests:{type:'array',items:{type:'string'}},decisions:{type:'array',items:{type:'string'}},blockers:{type:'array',items:{type:'string'}}},['action']);
toolFn.task_state=async a=>{if(a.action==='save')return taskSave(a);if(a.action==='load')return taskLoad(a.id);if(a.action==='list')return {tasks:await taskList()};throw Error('action غير مدعوم')};
const BATCH_SAFE=new Set(['read_file','search_files','list_files']);
toolDefs.tool_batch=fd('tool_batch','Execute up to 8 independent READ-ONLY workspace tool calls in one orchestrated step; no writes, network, nesting, or arbitrary code. Results truncated per step with explicit truncation flags.',{calls:{type:'array',minItems:1,maxItems:8,items:{type:'object',properties:{tool:{type:'string',enum:['read_file','search_files','list_files']},args:{type:'object'}},required:['tool']}},max_chars:{type:'integer',description:'Max characters returned per result, 200-4000'}},['calls']);
toolFn.tool_batch=async a=>{
 if(!CODE()||!ROUTE.files)throw Error('يتطلب وضع البرمجة');const calls=a.calls;if(!Array.isArray(calls)||!calls.length||calls.length>8)throw Error('1-8 عمليات فقط');
 const max=Math.max(200,Math.min(4000,Number(a.max_chars)||1600));
 // Validation before any call: no partial dispatch from malformed batches.
 for(const c of calls)if(!c||!BATCH_SAFE.has(c.tool)||!toolFn[c.tool]||S.toolOff[c.tool]||!enabledToolIds().includes(c.tool)||c.args!=null&&(typeof c.args!=='object'||Array.isArray(c.args)))throw Error('عملية غير مسموحة في دفعة القراءة');
 const results=[];for(let i=0;i<calls.length;i++){
  if(ctrl?.signal?.aborted)throw new DOMException('Stopped','AbortError');const c=calls[i];
  try{const output=await runToolCall({function:{name:c.tool,arguments:JSON.stringify(c.args||{})}}),raw=JSON.stringify(output);results.push({index:i,tool:c.tool,ok:!output?.error,result:raw.length>max?raw.slice(0,max):output,truncated:raw.length>max,originalChars:raw.length})}
  catch(e){results.push({index:i,tool:c.tool,ok:false,error:String(e.message).slice(0,300)})}
 }
 return {results,count:results.length,policy:'read-only, sequential, bounded; truncated outputs are incomplete evidence'};
};
const CHROMIUM_PREF_KEY='aiway_chromium_local_v1';
function chromiumPref(){try{return JSON.parse(localStorage.getItem(CHROMIUM_PREF_KEY)||'{}')}catch{return {}}}
function chromiumConfig(){const o=chromiumPref();return {endpoint:o.endpoint||'http://127.0.0.1:4178/check',token:o.token||''}}
toolDefs.chromium_check=fd('chromium_check','OPTIONAL: browser-based HTML interaction check using a user-installed local Playwright Chromium companion. The companion must be explicitly configured. Blocks external resources by default. Returns console/runtime errors and basic button interaction evidence; not a full E2E test.',{path:{type:'string',description:'Workspace HTML file to check'},click_selector:{type:'string',description:'Optional CSS selector to click once (not arbitrary JS)'},timeout_ms:{type:'integer'}},['path']);
toolFn.chromium_check=async a=>{
 if(!CODE())throw Error('يتطلب وضع Coding');const cfg=chromiumConfig();if(!cfg.token)throw Error('Chromium غير موصول: افتح أداة إعداد Chromium وحدد عنوان الخدمة والتوكن');
 const path=normPath(a.path),f=await needFile(path,false);if(!/\.html?$/i.test(path))throw Error('يدعم HTML فقط');
 const html=inlineLocal(f.content,path);if(html.length>350000)throw Error('حجم الصفحة يتجاوز الحد');
 const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),Math.min(20000,Math.max(1500,Number(a.timeout_ms)||10000)));const abort=()=>ac.abort();ctrl?.signal?.addEventListener('abort',abort,{once:true});
 try{const r=await fetch(cfg.endpoint,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+cfg.token},body:JSON.stringify({html,click_selector:String(a.click_selector||'').slice(0,240)}),signal:ac.signal});const j=await r.json();if(!r.ok)throw Error('Chromium HTTP '+r.status+': '+String(j.error||'').slice(0,160));return {engine:'chromium/playwright',...j}}
 finally{clearTimeout(timer);ctrl?.signal?.removeEventListener('abort',abort)}
};
// Persist lightweight progress after successful file mutations when a tracked task exists.
const _runWithHarness=runToolCall;
runToolCall=async function(tc){
 const result=await _runWithHarness(tc),name=tc?.function?.name;
 if(['write_file','edit_file','insert_lines','move_file','delete_file'].includes(name)&&!result?.error){
  try{const t=await taskGet('main');if(t){const args=JSON.parse(tc.function.arguments||'{}'),p=[args.path,args.from,args.to,...(Array.isArray(args.files)?args.files.map(x=>x?.path):[])].filter(Boolean),changed=[...new Set([...t.changedFiles,...p])].slice(0,100);await taskSave({...t,id:'main',changedFiles:changed,phase:t.phase==='completed'?'in_progress':t.phase})}}catch(e){console.warn('task progress save skipped',e)}
 }
 return result;
};
// Local-only connection settings. Never send companion token to model messages.
window.aiwayChromiumSetup=function(){const current=chromiumConfig();const endpoint=prompt('Chromium companion URL (localhost only)',current.endpoint);if(endpoint===null)return;let u;try{u=new URL(endpoint);if(!['127.0.0.1','localhost','[::1]'].includes(u.hostname)||u.protocol!=='http:'||u.pathname!=='/check')throw Error();}catch{alert('يجب استخدام http://127.0.0.1:4178/check أو عنوان localhost مماثل');return}
 const token=prompt('Companion token (stored locally on this device)',current.token);if(token===null)return;localStorage.setItem(CHROMIUM_PREF_KEY,JSON.stringify({endpoint:u.href,token}));toast('تم حفظ إعداد Chromium محلياً');};
window.aiwayTaskInspector=async function(){try{const list=await taskList();alert(list.length?list.map(x=>x.id+' · '+x.phase+' · '+x.goal.slice(0,70)).join('\n'):'لا توجد مهام محفوظة في مساحة العمل الحالية')}catch(e){alert('تعذرت قراءة حالة المهام: '+e.message)}};

function projectMap(){const fs=[...FSC.values()].filter(vis).sort((a,b)=>a.path.localeCompare(b.path)),ag=FSC.get('AGENTS.md')||[...FSC.values()].find(f=>vis(f)&&/^agents\.md$/i.test(f.path)),td=(chat()?.todos||[]).filter(x=>!['تحضير وتنفيذ الملف','فحص النتيجة','تسليم الملف النهائي'].includes(x.text));
  let t='\n\n### مساحة العمل: '+wsName()+'\n'+(fs.length?fs.slice(0,80).map(f=>'- '+f.path+' ('+(f.content?f.content.split('\n').length:0)+' سطر)').join('\n')+(fs.length>80?'\n… و'+(fs.length-80)+' ملف آخر':''):'(فارغة)');
  if(ag)t+='\n\n### '+ag.path+' (تعليمات المشروع — محمّلة تلقائياً، لا تقرأها مرة أخرى)\n'+String(ag.content||'').slice(0,6000)+(String(ag.content||'').length>6000?'\n… (مقتطع؛ اقرأ الباقي بـ read_file عند الحاجة)':'');
  if(td?.length)t+='\n\n### قائمة المهام الحالية\n'+td.map(x=>'- ['+x.status+'] '+x.text).join('\n');return t}
/* ---------- v33: project map sent once, then a one-line delta ---------- */
const MAPST={msg:null,snap:null,len:0},lcOf=f=>f&&f.content?f.content.split('\n').length:0;
function mapSig(){const m=new Map();for(const f of FSC.values())if(vis(f))m.set(f.path,(f.updated||0)+'|'+(f.content||'').length);return m}
function mapDelta(){const now=mapSig(),old=MAPST.snap||new Map(),ch=[];
  for(const [p,s] of now){if(!old.has(p))ch.push('+'+p+' ('+lcOf(FSC.get(p))+')');else if(old.get(p)!==s)ch.push('~'+p+' ('+lcOf(FSC.get(p))+')')}
  for(const p of old.keys())if(!now.has(p))ch.push('-'+p);
  if(!ch.length)return'';
  return '[تحديث خريطة المشروع (+ جديد، ~ معدّل، - محذوف، وبين القوسين عدد الأسطر): '+ch.slice(0,15).join(' · ')+(ch.length>15?' … و'+(ch.length-15)+' غيرها':'')+']'}
function mapSync(ms){
  if(!ROUTE.fm){ROUTE.tail='';return}
  if(!MAPST.msg||!ms.includes(MAPST.msg)){
    const full=projectMap();MAPST.snap=mapSig();MAPST.len=full.length;
    MAPST.msg={role:'user',content:'[سياق المشروع الحالي — تلقائي وليس من المستخدم؛ يُرسل مرة واحدة ثم يصلك سطر بالتغييرات فقط]'+full};
    ms.push(MAPST.msg);ROUTE.tail='';return}
  const d=mapDelta();ROUTE.tail=d;if(d&&MAPST.len>d.length)TK.s+=(MAPST.len-d.length)/3}
