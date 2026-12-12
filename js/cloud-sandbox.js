/* ===== AiWay Vercel Sandbox cloud execution integration ===== */
const CLOUD_CONFIG_KEY='aiway_cloud_sandbox_v1';
// /api/sandbox is no longer deployed (Phase 0): drop any stored sandbox secret from this browser.
try{localStorage.removeItem(CLOUD_CONFIG_KEY)}catch{}
const cloudData=()=>{try{return JSON.parse(localStorage.getItem(CLOUD_CONFIG_KEY)||'{}')}catch{return {}}};
const cloudStore=v=>localStorage.setItem(CLOUD_CONFIG_KEY,JSON.stringify(v));
const cloudWorkspaceKey=()=>String(S.ws?.cur||'default');
const cloudNames=()=>{try{return JSON.parse(localStorage.getItem('aiway_cloud_names_v1')||'{}')}catch{return {}}};
function cloudSetName(n){const o=cloudNames();if(o[cloudWorkspaceKey()]!==n)cloudInvalidateSync();o[cloudWorkspaceKey()]=n;localStorage.setItem('aiway_cloud_names_v1',JSON.stringify(o));}
let CLOUD_ATTEMPTS={};
const CLOUD_SYNC_CACHE=new Map();
const cloudInvalidateSync=()=>CLOUD_SYNC_CACHE.delete(cloudWorkspaceKey());
function cloudRounds(){const c=chat?.();const key=cloudWorkspaceKey()+'::'+(c?.id||S.cur||'chat')+'::'+(c?.msgs?.filter(x=>x.role==='user').length||0);return key;}
async function cloudAPI(action,data={}){
 const token=cloudData().secret;
 if(!token)throw Error('أضف مفتاح Cloud Sandbox في الإعدادات ← الأدوات أولاً.');
 const name=cloudNames()[cloudWorkspaceKey()];
 const r=await fetch('/api/sandbox',{method:'POST',headers:{'Content-Type':'application/json','x-aiway-secret':token},body:JSON.stringify({action,sandboxId:name,name,...data})});
 let out;try{out=await r.json()}catch{throw Error('Cloud API unavailable: HTTP '+r.status)}
 if(!r.ok||(out.ok===false&&typeof out.exitCode!=='number')){
  const msg=out.error||'Cloud API error',detail=out.detail?('\nالتفاصيل: '+String(out.detail).slice(0,400)):'';
  const err=new Error(msg+detail);err.status=r.status;err.code=out.code;err.detail=out.detail;
  if(r.status===401)err.message='مفتاح AIWAY_SANDBOX_SECRET غير صحيح أو غير مضاف لبيئة النشر.';
  if(r.status===429)err.message='حد الاستخدام في Vercel Sandbox (429). لا تعيد الإنشاء بصورة متكررة. '+msg+detail;
  throw err;
 }
 return out;
}
const cloudExpired=e=>[404,410,422].includes(e?.status)||/SANDBOX_STOPPED|SANDBOX_NOT_FOUND|SNAPSHOT_NOT_FOUND|INVALID_SANDBOX_ID/i.test(String(e?.code||'')+' '+String(e?.detail||''));
let CLOUD_CREATING=null;
async function cloudCreate(){
 if(CLOUD_CREATING)return CLOUD_CREATING;
 CLOUD_CREATING=(async()=>{const d=await cloudAPI('create');const id=d.name||d.sandboxId;
  if(!id||!d.probe||d.probe.exitCode!==0)throw Error('فشل اختبار Node أثناء إنشاء Sandbox');cloudSetName(id);return id;})();
 try{return await CLOUD_CREATING}finally{CLOUD_CREATING=null}
}
async function cloudEnsure(){
 const old=cloudNames()[cloudWorkspaceKey()];
 if(old){try{await cloudAPI('status');return old}catch(e){if(!cloudExpired(e))throw e;cloudSetName('');}}
 return cloudCreate();
}
const cloudFiles=async()=>{const all=await fsAll();return all.filter(f=>!/(^|\/)\.env(?:\.|$)/.test(f.path)&&!/(^|\/)(node_modules|\.git)\//.test(f.path)).map(f=>({path:f.path,content:f.content}));};
// Sync only when project files changed. Saves requests, bandwidth and Vercel Function duration.
async function cloudSync(force=false){
 const files=await cloudFiles(),id=await cloudEnsure();
 const digest=h32(files.map(f=>f.path+'\0'+f.content).join('\u0001'));
 const key=cloudWorkspaceKey(),entry=CLOUD_SYNC_CACHE.get(key);
 if(!force&&entry?.id===id&&entry?.digest===digest)return {ok:true,count:files.length,unchanged:true};
 if(!files.length){CLOUD_SYNC_CACHE.set(key,{id,digest});return {ok:true,count:0};}
 try{
  const result=await cloudAPI('sync',{files});CLOUD_SYNC_CACHE.set(key,{id,digest});return result;
 }catch(e){
  if(!cloudExpired(e))throw e;
  cloudSetName('');const replacement=await cloudCreate();
  const result=await cloudAPI('sync',{files});CLOUD_SYNC_CACHE.set(key,{id:replacement,digest});return result;
 }
}
// Never automatically replay an arbitrary shell command on 410/504: it may have
// partially executed already (npm install, migrations or file writes).
// Recover the sandbox and resync, then return a typed error for the agent.
async function cloudExecute(action,data={},sync=true){
 if(sync)await cloudSync();else await cloudEnsure();
 try{return await cloudAPI(action,data)}catch(e){
  if(!cloudExpired(e)||action==='stop')throw e;
  cloudSetName('');await cloudCreate();
  await cloudSync(true);
  const error=new Error('انتهت بيئة التنفيذ وتم إنشاء Sandbox جديد ومزامنة الملفات. لم أكرر الأمر تلقائياً لتجنب تنفيذ تغييرات مرتين. راجع حالة الملفات ثم أعد الأمر عند الحاجة.');
  error.code='SANDBOX_RECOVERED_RETRY_REQUIRED';error.status=409;
  throw error;
 }
}
TOOL_META.push(
 {id:'cloud_terminal',name:'Cloud Terminal — Bash',desc:'أوامر حقيقية داخل Vercel Sandbox. متاح فقط مع مفتاح السيرفر.',code:1},
 {id:'cloud_powershell',name:'PowerShell Linux',desc:'تشغيل pwsh حقيقي إذا كان مثبتاً داخل Sandbox.',code:1},
 {id:'cloud_test',name:'اختبار المشروع سحابياً',desc:'مزامنة ملفات Workspace وتشغيل البناء والاختبارات. بحد أقصى 3 جولات لكل طلب.',code:1},
 {id:'cloud_preview',name:'معاينة سحابية حقيقية',desc:'فتح سيرفر المشروع على منفذ 3000 في Sandbox.',code:1},
 {id:'cloud_chromium_install',name:'تثبيت Chromium (يدوي للوكيل)',desc:'تجهيز اختياري؛ chromium يقوم بالتجهيز تلقائياً.',code:1},
 {id:'cloud_chromium',name:'Chromium السحابي',desc:'فحص الصفحة بـ Playwright المثبت اختيارياً في نفس Sandbox.',code:1}
);
toolDefs.cloud_terminal=fd('cloud_terminal','Run real Bash command in a Vercel Linux Sandbox, synced workspace first. Server is isolated; shell commands must be limited to the project.',{command:{type:'string'}},['command']);
toolFn.cloud_terminal=async({command})=>{return cloudExecute('run',{command})};
toolDefs.cloud_powershell=fd('cloud_powershell','Run actual Linux PowerShell (pwsh) in Vercel Sandbox. Only if installed by administrator in prepared sandbox.',{script:{type:'string'},check_installation:{type:'boolean'}},[]);
toolFn.cloud_powershell=async({script,check_installation})=>{return cloudExecute('powershell',{script,install:!!check_installation})};
toolDefs.cloud_test=fd('cloud_test','Sync all workspace files and run real build/tests inside Vercel Linux Sandbox. Only THREE test/repair rounds per user request. Tool outcomes with ok:false or nonzero exitCode mean FAILED; stop on connection errors (504). On test failures edit workspace files before trying again; do not claim success without exitCode 0. Commands e.g. npm install && npm run build, or python3 -m unittest discover.',{command:{type:'string'}},['command']);
toolFn.cloud_test=async({command})=>{const k=cloudRounds(),n=CLOUD_ATTEMPTS[k]||0;if(n>=3)return {passed:false,limitReached:true,remaining:0,message:'وصلت للحد الأقصى 3 جولات اختبار/إصلاح للطلب الحالي'};CLOUD_ATTEMPTS[k]=n+1;const segments=String(command||'').split(/\s*&&\s*/).map(x=>x.trim()).filter(Boolean);
 const staged=segments.length===2&&/^(?:npm|pnpm|yarn)\s+(?:install|ci)(?:\s|$)/.test(segments[0])&&/^(?:npm|pnpm|yarn)\s+(?:run\s+build|build)(?:\s|$)/.test(segments[1]);
 let r;if(staged){const one=await cloudExecute('run',{command:segments[0]});if(one.exitCode!==0){r={...one,stage:'dependencies'}}else{const two=await cloudExecute('run',{command:segments[1]});r={...two,stage:'build',installStdout:String(one.stdout||'').slice(-900)}}}else r=await cloudExecute('run',{command});return {...r,passed:r.exitCode===0,attempt:n+1,remaining:2-n,hint:r.exitCode===0?'التنفيذ نجح؛ هذا لا يضمن نجاح UI بلا اختبار Chromium.':'راجع stderr وعدّل الملفات ثم استخدم جولة الاختبار التالية.'}};
toolDefs.cloud_preview=fd('cloud_preview','Start project web server on port 3000 inside the Vercel Sandbox and return public live preview URL. React/Vite: npm run dev -- --host 0.0.0.0 --port 3000; Python static: python3 -m http.server 3000 --bind 0.0.0.0. Sandbox expires.',{command:{type:'string'}},['command']);
toolFn.cloud_preview=async({command})=>{const r=await cloudExecute('preview',{command});if(r.ok&&r.ready&&r.url){cloudSavePreview(r.url,command);cloudShowPreview(r.url)}return r};
toolDefs.cloud_chromium_install=fd('cloud_chromium_install','Optional explicit browser preparation; normally NOT needed because cloud_chromium auto-prepares once. Do not repeatedly retry after setup errors.',{},[]);
toolFn.cloud_chromium_install=async()=>{return cloudExecute('chromium-install',{},false)};
toolDefs.cloud_chromium=fd('cloud_chromium','Browser audit once per test cycle. Captures screenshot, console errors, layout overflow, broken images and optional REAL clicks/fills/assertions. Inspect report.checks. For a broken app edit workspace files before retrying (max 2 repair cycles). Do not blindly click destructive buttons. Preview modal closure does not close headless Chromium. The model receives textual DOM diagnostics; visual screenshot is shown to the user, not automatically interpreted as vision by text-only models.',{steps:{type:'array',description:'Optional sequential browser interactions (max 8), choose exact selectors based on project HTML',maxItems:8,items:{type:'object',properties:{action:{type:'string',enum:['click','fill','check','assertVisible','assertText']},selector:{type:'string'},text:{type:'string'},value:{type:'string'}},required:['action']}}},[]);
let AIWAY_LAST_AUDIT_IMAGE='';
toolFn.cloud_chromium=async({steps=[]}={})=>{const preview=cloudPreviewList()[cloudWorkspaceKey()];const r=await cloudExecute('chromium',{url:'http://127.0.0.1:3000',steps,previewCommand:preview?.command||''},true);if(r.screenshot){AIWAY_LAST_AUDIT_IMAGE=r.screenshot;delete r.screenshot;const root=document.getElementById('chat');if(root){let old=document.getElementById('aiway-browser-audit');if(old)old.remove();const b=document.createElement('button');b.id='aiway-browser-audit';b.className='btn';b.style.margin='8px 16px';b.textContent='📷 عرض صورة اختبار Chromium';b.onclick=()=>{const w=document.createElement('div');w.className='cloud-preview-overlay';const panel=document.createElement('div');panel.style.cssText='background:var(--bg);padding:16px;border-radius:18px;max-height:85vh;overflow:auto;max-width:94vw';const x=document.createElement('button');x.className='btn';x.textContent='إغلاق ×';x.onclick=()=>w.remove();const img=document.createElement('img');img.src=AIWAY_LAST_AUDIT_IMAGE;img.alt='Chromium screenshot';img.style.cssText='max-width:100%;display:block;margin-top:12px';panel.append(x,img);w.append(panel);document.body.append(w)};root.append(b)}r.screenshotAvailable=true;}
 if(r.report){const host=document.getElementById('chat');if(host){const existing=document.getElementById('aiway-e2e-report');if(existing)existing.remove();const container=document.createElement('div');container.id='aiway-e2e-report';container.style.cssText='max-width:780px;margin:12px auto;padding:14px;border:1px solid var(--line);border-radius:16px;background:var(--bg)';const title=document.createElement('b');title.textContent='نتيجة اختبار Chromium — '+(r.ok?'نجاح':'يحتاج إصلاح');container.append(title);const table=document.createElement('table');table.style.cssText='width:100%;margin-top:10px;font-size:13px';const rows=[['الفحص','النتيجة'],...(r.report.checks||[]).map(c=>[c.label,(c.passed?'✓ ':'✗ ')+c.details])];for(const [a,b] of rows){const tr=document.createElement('tr');for(const v of [a,b]){const td=document.createElement('td');td.textContent=v;td.style.cssText='padding:8px;border-bottom:1px solid var(--line);overflow-wrap:anywhere';tr.append(td)}table.append(tr)}container.append(table);if(r.report.error||r.report.pageErrors?.length){const e=document.createElement('p');e.textContent=String(r.report.error||r.report.pageErrors.join('; ')).slice(0,600);e.style.cssText='color:var(--bad);font-size:12px;overflow-wrap:anywhere';container.append(e)}host.append(container)}}return r};
/* Cloud execution circuit breaker: scoped to ONE user request, never resets on a retry. */
let CLOUD_LOOP_GUARD=null;
const CLOUD_GUARDED=new Set(['cloud_test','cloud_terminal','cloud_powershell','cloud_preview','cloud_chromium','cloud_chromium_install']);
const _cloudGuardOriginal=runToolCall;
runToolCall=async function(tc){
 const name=tc?.function?.name;
 if(!CLOUD_GUARDED.has(name)||!ctrl)return _cloudGuardOriginal(tc);
 const g=CLOUD_LOOP_GUARD||(CLOUD_LOOP_GUARD={calls:0,tests:0,seen:new Map(),halt:'',failures:0,runtimeRevision:0});
 if(g.halt)throw Error(g.halt);
 const args=tc.function.arguments||'{}';
 // A repeated command is only meaningful after code changed. Count identical workspace snapshots once.
 const state=[...FSC.values()].filter(f=>vis(f)).map(f=>f.path+':'+h32(f.content||'')).sort().join('|');
 const sig=name+'|'+args+'|'+h32(state)+'|runtime='+g.runtimeRevision;
 const repeats=g.seen.get(sig)||0;
 if(repeats>=1){g.halt='تم إيقاف الاختبارات السحابية: تكرار نفس الأمر بدون تعديل الملفات. راجع نتيجة الاختبار السابقة وعدّل الكود أو ابدأ طلباً جديداً.';throw Error(g.halt)}
 if(g.calls>=6){g.halt='تم إيقاف التشغيل السحابي بعد 6 استدعاءات في نفس الطلب لحماية حدود Vercel Hobby. راجع النتائج وابدأ طلباً جديداً عند الحاجة.';throw Error(g.halt)}
 if(name==='cloud_test'&&g.tests>=3){g.halt='وصلت إلى 3 جولات اختبار سحابية لنفس الطلب. توقفت الاختبارات التلقائية.';throw Error(g.halt)}
 g.calls++;if(name==='cloud_test')g.tests++;g.seen.set(sig,repeats+1);
 try{
  const result=await _cloudGuardOriginal(tc);
  if(result?.ok===true&&result?.exitCode!==undefined&&result.exitCode===0&&name==='cloud_chromium_install')g.runtimeRevision++;
  if(result?.ok===false||result?.exitCode>0){g.failures++;if(g.failures>=2)g.halt='تم إيقاف الحلقة بعد فشل تنفيذ سحابي مرتين. أصلح سبب الفشل قبل إعادة الاختبار.'}
  else g.failures=0;
  return result;
 }catch(e){
  g.failures++;
  if(/\b504\b|Cloud API unavailable|gateway timeout|upstream.*timeout|SANDBOX_RECOVERED_RETRY_REQUIRED/i.test(String(e?.message||'')+' '+String(e?.code||''))){g.halt='تعطل اتصال Cloud API أو انتهت مهلة Vercel (HTTP 504). توقفت الأدوات السحابية في هذا الطلب لتفادي التكرار والتكلفة؛ افحص Vercel Logs وأعد المحاولة بطلب جديد بعد التأكد من سلامة الجلسة.'}
  else if(g.failures>=2)g.halt='فشل اتصال Sandbox مرتين. أوقفت التكرار التلقائي؛ راجع Vercel Logs.';
  throw e;
 }
};
// One last-known preview per workspace. URL is a short-lived runtime address, not a deployment.
const CLOUD_PREVIEW_KEY='aiway_project_preview_v2';
function cloudPreviewList(){try{return JSON.parse(localStorage.getItem(CLOUD_PREVIEW_KEY)||'{}')}catch{return {}}}
function cloudSavePreview(url,command){if(!/^https:\/\/[a-z0-9.-]+\.vercel\.run(?:[:/]|$)/i.test(url||''))return;const list=cloudPreviewList();list[cloudWorkspaceKey()]={url,command:String(command||'').slice(0,400),sandboxId:cloudNames()[cloudWorkspaceKey()]||'',savedAt:Date.now()};localStorage.setItem(CLOUD_PREVIEW_KEY,JSON.stringify(list))}
async function cloudOpenSavedPreview(){const item=cloudPreviewList()[cloudWorkspaceKey()];if(!item){toast('لا توجد معاينة سحابية محفوظة لهذا المشروع. اطلب من AI تشغيل cloud_preview أولاً.');return}
  const current=cloudNames()[cloudWorkspaceKey()];if(!current||current!==item.sandboxId){toast('تم تغيير Sandbox؛ سأحاول تشغيل معاينة جديدة من ملفات Workspace.')}
  try{
    const r=await cloudExecute('preview',{command:item.command});
    if(r.ok&&r.ready&&r.url){cloudSavePreview(r.url,item.command);cloudShowPreview(r.url)}
    else toast('فشل تشغيل سيرفر المعاينة: '+String(r.error||r.stderr||'المنفذ 3000 غير متاح').slice(0,130));
  }catch(e){toast('تعذر استعادة المعاينة: '+String(e.message||e).slice(0,130))}}
function cloudShowPreview(url){if(!/^https:\/\/[a-z0-9.-]+\.vercel\.run(?:[:/]|$)/i.test(url||''))return;
 let p=document.getElementById('cloud-preview-modal');if(!p){p=document.createElement('div');p.id='cloud-preview-modal';p.className='cloud-preview-overlay';document.body.append(p)}
 p.replaceChildren();const bar=document.createElement('div');bar.className='cloud-preview-bar';const name=document.createElement('b');name.textContent='معاينة المشروع';const link=document.createElement('a');link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.textContent='فتح خارجي ↗';const refresh=document.createElement('button');refresh.type='button';refresh.textContent='تحديث ↻';const close=document.createElement('button');close.type='button';close.textContent='إغلاق ×';close.onclick=()=>p.remove();bar.append(name,link,refresh,close);
 const frame=document.createElement('iframe');frame.src=url;frame.setAttribute('sandbox','allow-scripts allow-forms allow-same-origin allow-popups');frame.title='Live Vercel Sandbox Preview';refresh.onclick=()=>{frame.src=url};p.append(bar,frame)}
// Terminal is intentionally agent-only. The secret stays in local browser storage;
// project administrators still configure the same secret in Vercel environment variables.
const _cloudSettingsBase=setO;
setO=function(){
 _cloudSettingsBase();
 const parent=document.getElementById('to');if(!parent)return;
 const item=document.createElement('div');item.className='acc open';item.id='cloud-agent-settings';
 item.innerHTML=`<div class="acch"><b>☁ Vercel Sandbox — أدوات الوكيل</b></div>
  <div class="accb" style="display:flex">
  <div class="note">الـAI يستخدم Bash وPowerShell وChromium واختبارات Cloud مباشرة في وضع Coding فقط. لا توجد نافذة Terminal يدوية.</div>
  <label>مفتاح AIWAY_SANDBOX_SECRET<input type="password" id="cloud-settings-secret" autocomplete="off" placeholder="مفتاح Vercel Sandbox"></label>
  <div class="row"><button type="button" class="btn pri" id="cloud-settings-save">حفظ المفتاح محليًا</button><button type="button" class="btn" id="cloud-settings-clear">مسح المفتاح</button></div>
  <div class="note">يُحفظ المفتاح في localStorage على هذا المتصفح فقط، ولا يُضاف لملفات المشروع أو لطلبات النموذج. التخزين المحلي قابل للقراءة من JavaScript على نفس النطاق، فلا تستخدمه على جهاز مشترك.</div>
  <span id="cloud-settings-status" class="msg"></span></div>`;
 parent.append(item);
 const field=item.querySelector('#cloud-settings-secret'),status=item.querySelector('#cloud-settings-status');field.value=cloudData().secret||'';
 item.querySelector('#cloud-settings-save').onclick=()=>{const value=field.value.trim();if(value.length<24){status.textContent='المفتاح لازم يكون 24 حرفًا على الأقل';return}cloudStore({secret:value});status.textContent='تم حفظ المفتاح محليًا. الوكيل سيستخدمه عند طلب أدوات Cloud.'};
 item.querySelector('#cloud-settings-clear').onclick=()=>{cloudStore({});field.value='';status.textContent='تم مسح المفتاح من هذا المتصفح'};
};
