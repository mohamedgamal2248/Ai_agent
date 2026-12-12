/* ===== AiWay storage: rows instead of one big record =====
   The app keeps using the in-memory object S exactly as before. Only persistence changes:
   - AiWayData/kv       'settings' (S without chats and secrets), 'secrets', 'migration'
   - AiWayData/chats    one row per chat (without its messages)
   - AiWayData/messages one row per message, key "<chatId>#<000123>"
   On every save each row is compared with what was last written, and only changed rows are written,
   in one transaction. The shapes mirror docs/schema.sql so a server database can sync them later.
   The old single record (TradeChatLocalDB/state/app) is read once to migrate and is never written again:
   it stays as the rollback copy ("restore data from before the storage update" in Settings → backup). */
const STORE_DB='AiWayData',STORE_VER=1;
const STORE={p:null,cache:{settings:null,secrets:null,chats:new Map(),msgs:new Map()},queue:Promise.resolve(),stats:{writes:0,deletes:0,saves:0},
  db(){return this.p||(this.p=new Promise((res,rej)=>{const r=indexedDB.open(STORE_DB,STORE_VER);
    r.onupgradeneeded=()=>{const d=r.result;if(!d.objectStoreNames.contains('kv'))d.createObjectStore('kv');
      if(!d.objectStoreNames.contains('chats'))d.createObjectStore('chats',{keyPath:'id'});
      if(!d.objectStoreNames.contains('messages')){const m=d.createObjectStore('messages',{keyPath:'key'});m.createIndex('chat_id','chat_id')}};
    r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);r.onblocked=()=>rej(Error('storage blocked by another tab'))}))}};
const msgKey=(chatId,i)=>chatId+'#'+String(i).padStart(6,'0');

/* ---- secrets live in their own record: provider keys, search keys, tokens ---- */
const SECRET_RE=/^(?:apikey|api_key|access_token|refresh_token|secret|client_secret|password|authorization|authToken|token|wKey)$/i;
function splitSecrets(settings){
  const copy=JSON.parse(JSON.stringify(settings)),out={};
  const take=(obj,k,path)=>{if(obj&&typeof obj[k]==='string'&&obj[k]){out[path]=obj[k];obj[k]=''}};
  (copy.providers||[]).forEach(p=>p&&take(p,'key','providers#'+p.id+'.key'));
  for(const k of ['jina','exa','tavily'])take(copy[k],'key',k+'.key');
  if(copy.v)for(const k of ['wKey','key','apiKey','token'])take(copy.v,k,'v.'+k);
  const walk=(node,path)=>{if(!node||typeof node!=='object')return;
    for(const [k,v] of Object.entries(node)){
      const seg=Array.isArray(node)?(v&&typeof v==='object'&&v.id!=null?'#'+v.id:'['+k+']'):(path?'.':'')+k;
      if(typeof v==='string'&&v&&SECRET_RE.test(k))take(node,k,path+seg);else if(v&&typeof v==='object')walk(v,path+seg)}};
  walk(copy,'');
  return{settings:copy,secrets:out}}
function applySecrets(state,secrets){
  for(const [path,val] of Object.entries(secrets||{})){
    const parts=path.match(/(#[^.[\]#]+|\[\d+\]|[^.[\]#]+)/g)||[];let node=state;
    for(let i=0;i<parts.length-1&&node;i++){const s=parts[i];
      node=s[0]==='#'?(Array.isArray(node)?node.find(x=>x&&String(x.id)===s.slice(1)):undefined)
        :s[0]==='['?node[+s.slice(1,-1)]:node[s]}
    const last=parts[parts.length-1];if(node&&typeof node==='object'&&last&&!/^[#[]/.test(last)&&!node[last])node[last]=val}}

/* ---- write: only rows that changed since the last write ---- */
async function storeWrite(v,{full=false}={}){
  const db=await STORE.db(),C=STORE.cache,now=Date.now();
  const {chats,...rest}=v;const sp=splitSecrets({...rest,chatOrder:(chats||[]).map(c=>c.id)});
  const plan={kv:[],chats:[],msgs:[],delChats:[],delMsgs:[]},next={chats:new Map(),msgs:new Map()};
  const sj=JSON.stringify(sp.settings),xj=JSON.stringify(sp.secrets);
  if(full||sj!==C.settings)plan.kv.push(['settings',sp.settings]);
  if(full||xj!==C.secrets)plan.kv.push(['secrets',sp.secrets]);
  for(const c of chats||[]){if(!c||c.id==null)continue;
    const {msgs,...meta}=c,list=msgs||[];meta.msg_count=list.length;
    const mj=JSON.stringify(meta),prev=C.chats.get(c.id);
    next.chats.set(c.id,mj);
    if(full||mj!==prev?.json)plan.chats.push({...meta,created_at:prev?.created||now,updated_at:now});
    for(let i=0;i<list.length;i++){const k=msgKey(c.id,i),j=JSON.stringify(list[i]??null);next.msgs.set(k,j);
      if(full||j!==C.msgs.get(k))plan.msgs.push({key:k,chat_id:c.id,seq:i,data:list[i]??null,updated_at:now})}}
  for(const id of C.chats.keys())if(!next.chats.has(id))plan.delChats.push(id);
  for(const k of C.msgs.keys())if(!next.msgs.has(k))plan.delMsgs.push(k);
  if(!plan.kv.length&&!plan.chats.length&&!plan.msgs.length&&!plan.delChats.length&&!plan.delMsgs.length)return plan;
  await new Promise((ok,no)=>{const tx=db.transaction(['kv','chats','messages'],'readwrite'),kv=tx.objectStore('kv'),ch=tx.objectStore('chats'),ms=tx.objectStore('messages');
    plan.kv.forEach(([k,val])=>kv.put(val,k));plan.chats.forEach(r=>ch.put(r));plan.msgs.forEach(r=>ms.put(r));
    plan.delChats.forEach(id=>ch.delete(id));plan.delMsgs.forEach(k=>ms.delete(k));
    tx.oncomplete=ok;tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error||Error('save aborted'))});
  // remember what is now on disk
  C.settings=sj;C.secrets=xj;
  const created=new Map([...C.chats].map(([id,x])=>[id,x.created]));C.chats=new Map();
  for(const [id,json] of next.chats)C.chats.set(id,{json,created:created.get(id)||now});
  C.msgs=next.msgs;
  STORE.stats.saves++;STORE.stats.writes+=plan.kv.length+plan.chats.length+plan.msgs.length;STORE.stats.deletes+=plan.delChats.length+plan.delMsgs.length;
  return plan}

/* ---- read: assemble the same object the old single record held ---- */
async function storeRead(){
  const db=await STORE.db();
  const [settings,secrets,chatRows,msgRows]=await new Promise((ok,no)=>{const tx=db.transaction(['kv','chats','messages']),r={};
    const kv=tx.objectStore('kv');const a=kv.get('settings'),b=kv.get('secrets'),c=tx.objectStore('chats').getAll(),d=tx.objectStore('messages').getAll();
    tx.oncomplete=()=>ok([a.result,b.result,c.result||[],d.result||[]]);tx.onerror=()=>no(tx.error)});
  if(!settings)return null;
  const byChat=new Map();for(const m of msgRows){if(!byChat.has(m.chat_id))byChat.set(m.chat_id,[]);byChat.get(m.chat_id).push(m)}
  const C=STORE.cache;C.chats=new Map();C.msgs=new Map();
  const chats=new Map();
  for(const row of chatRows){const {created_at,updated_at,msg_count,...meta}=row;
    const list=(byChat.get(row.id)||[]).sort((x,y)=>x.seq-y.seq);
    const msgs=list.map(m=>m.data);msgs.forEach((m,i)=>C.msgs.set(msgKey(row.id,i),JSON.stringify(m??null)));
    C.chats.set(row.id,{json:JSON.stringify({...meta,msg_count:msgs.length}),created:created_at||Date.now()});
    chats.set(row.id,{...meta,msgs})}
  const order=settings.chatOrder||[];
  const ordered=order.filter(id=>chats.has(id)).map(id=>chats.get(id)).concat([...chats.values()].filter(c=>!order.includes(c.id)));
  const state={...settings,chats:ordered};delete state.chatOrder;
  applySecrets(state,secrets);
  // settings cache must match what storeWrite would produce for this state, so an unchanged state writes nothing
  const sp=splitSecrets({...state,chats:undefined,chatOrder:ordered.map(c=>c.id)});delete sp.settings.chats;
  C.settings=JSON.stringify(sp.settings);C.secrets=JSON.stringify(sp.secrets);
  return state}

async function storeMigration(){const db=await STORE.db();return new Promise(ok=>{const q=db.transaction('kv').objectStore('kv').get('migration');q.onsuccess=()=>ok(q.result||null);q.onerror=()=>ok(null)})}
async function storeSetMigration(info){const db=await STORE.db();return new Promise((ok,no)=>{const tx=db.transaction('kv','readwrite');tx.objectStore('kv').put(info,'migration');tx.oncomplete=ok;tx.onerror=()=>no(tx.error)})}

/* ---- replace the old single-record functions ---- */
const legacyDbGet=dbGet,legacyDbSet=dbSet;
dbGet=async function(){
  try{
    const cur=await storeRead();
    if(cur){if(!await storeMigration())await storeSetMigration({from:'none',at:Date.now()});return cur}
    const old=await legacyDbGet();
    if(!old){await storeSetMigration({from:'none',at:Date.now()});return null}
    const chats=(old.chats||[]).length,msgs=(old.chats||[]).reduce((n,c)=>n+(c.msgs||[]).length,0);
    await storeWrite(old,{full:true});
    const back=await storeRead();
    const ok=back&&(back.chats||[]).length===chats&&(back.chats||[]).reduce((n,c)=>n+(c.msgs||[]).length,0)===msgs;
    if(!ok)throw Error('migration check failed');
    await storeSetMigration({from:'TradeChatLocalDB/state/app',at:Date.now(),chats,msgs});
    console.info('AiWay storage migrated:',chats,'chats,',msgs,'messages');
    return back}
  catch(e){console.warn('new storage unavailable, using the old record',e);STORE.failed=true;return legacyDbGet()}};
dbSet=function(v){
  if(STORE.frozen)return Promise.resolve();
  if(STORE.failed)return legacyDbSet(v);
  // saves run one after another so the "last written" cache always matches the disk
  const run=STORE.queue.then(()=>{STORE.lastError=null;return storeWrite(v)}).catch(e=>{STORE.lastError=e;console.warn('save failed',e);if(typeof toast==='function')toast('تعذر حفظ البيانات على الجهاز: '+(e?.message||e))});
  STORE.queue=run;return run};

/* Restores the data exactly as it was before the storage update (the untouched old record). */
async function storeRollback(){
  const old=await legacyDbGet();if(!old)throw Error('مفيش نسخة قديمة على الجهاز ده');
  STORE.frozen=true;await STORE.queue.catch(()=>{}); // no save from this page may overwrite the restored data; the caller reloads
  STORE.cache={settings:null,secrets:null,chats:new Map(),msgs:new Map()};
  const db=await STORE.db();
  await new Promise((ok,no)=>{const tx=db.transaction(['kv','chats','messages'],'readwrite');['chats','messages'].forEach(s=>tx.objectStore(s).clear());tx.objectStore('kv').delete('settings');tx.objectStore('kv').delete('secrets');tx.oncomplete=ok;tx.onerror=()=>no(tx.error)});
  await storeWrite(old,{full:true});return old}
