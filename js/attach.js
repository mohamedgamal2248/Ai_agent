/* ===== Attachments outside the state blob =====
   The whole app state S is saved as one IndexedDB record on every save(). Attachments (images as data URLs,
   text files) used to live inside it, so each save rewrote megabytes. Now, on save, any attachment larger than
   ATT_MIN is written once to its own store ('AiWayAttach') and the saved message keeps only a `ref`.
   In memory nothing changes: f.data is still there, so the rest of the code reads attachments as before.
   On load, refs are filled back in. Old states with inline data move out on their first save. */
const ATT_MIN=4096;
const ATT={p:null,stored:new Set(),
  db(){return this.p||(this.p=new Promise((res,rej)=>{const r=indexedDB.open('AiWayAttach',1);r.onupgradeneeded=()=>r.result.createObjectStore('a',{keyPath:'id'});r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)}))},
  async tx(mode,fn){const db=await this.db();return new Promise((res,rej)=>{const t=db.transaction('a',mode),st=t.objectStore('a'),out=fn(st);t.oncomplete=()=>res(out);t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error)})},
  put(items){return this.tx('readwrite',st=>items.forEach(x=>st.put(x)))},
  async get(ids){const got={};await this.tx('readonly',st=>ids.forEach(id=>{const q=st.get(id);q.onsuccess=()=>{if(q.result)got[id]=q.result.data}}));return got},
  async keys(){let k=[];await this.tx('readonly',st=>{const q=st.getAllKeys();q.onsuccess=()=>{k=q.result||[]}});return k},
  del(ids){return this.tx('readwrite',st=>ids.forEach(id=>st.delete(id)))}};
const attBig=f=>f&&typeof f.data==='string'&&f.data.length>=ATT_MIN;
const attFiles=v=>(v?.chats||[]).flatMap(c=>(c.msgs||[]).flatMap(m=>m.files||[]));

{const _set=dbSet;dbSet=async function(v){
  if(!v||!Array.isArray(v.chats)||!attFiles(v).some(attBig))return _set(v);
  const todo=[];
  const strip=f=>{if(!attBig(f))return f;if(!f.ref)f.ref='a'+uid()+Date.now().toString(36);if(!ATT.stored.has(f.ref))todo.push(f);const{data,...rest}=f;return rest};
  const copy={...v,chats:v.chats.map(c=>!(c.msgs||[]).some(m=>(m.files||[]).some(attBig))?c:{...c,msgs:c.msgs.map(m=>(m.files||[]).some(attBig)?{...m,files:m.files.map(strip)}:m)})};
  if(todo.length){try{await ATT.put(todo.map(f=>({id:f.ref,data:f.data,ts:Date.now()})));todo.forEach(f=>ATT.stored.add(f.ref))}
    catch(e){console.warn('attachment store failed, saving inline',e);return _set(v)}}
  return _set(copy)}}

{const _get=dbGet;dbGet=async function(){
  const v=await _get();if(!v)return v;
  const need=attFiles(v).filter(f=>f.ref&&f.data==null);
  if(need.length){let got={};try{got=await ATT.get([...new Set(need.map(f=>f.ref))])}catch(e){console.warn('attachment load failed',e)}
    for(const f of need){if(got[f.ref]!=null){f.data=got[f.ref];ATT.stored.add(f.ref)}else{f.data='';f.missing=true}}}
  attFiles(v).forEach(f=>{if(f.ref&&f.data)ATT.stored.add(f.ref)});
  // drop attachments of deleted chats, a little after start-up
  setTimeout(async()=>{try{const live=new Set(attFiles(S).map(f=>f.ref).filter(Boolean)),dead=(await ATT.keys()).filter(k=>!live.has(k));if(dead.length)await ATT.del(dead)}catch{}},8000);
  return v}}
