/* ---------- settings ---------- */
const META_MODELS=['muse-spark-1.3','muse-spark-1.1','muse-wonder','muse-ember'],isMeta=u=>/\/api\/meta\/|api\.meta\.ai/i.test(u||'');
const PRE=[['Meta (Muse)','/api/meta/v1'],['OpenAI','https://api.openai.com/v1'],['OpenRouter','https://openrouter.ai/api/v1'],['Groq','https://api.groq.com/openai/v1'],['Gemini','https://generativelanguage.googleapis.com/v1beta/openai']];
const ov=$('#ov');function openSet(){closeSb();ov.classList.add('on');setP();setS();setG();setO();setM();setA();mountSmartSettings();openSettingsTab(document.querySelector('.tabs button.on')?.dataset.t||'p')}$('#st').onclick=openSet;$('#cl').onclick=()=>ov.classList.remove('on');ov.onclick=e=>{if(e.target===ov)ov.classList.remove('on')};document.addEventListener('keydown',e=>{if(e.key==='Escape'){ov.classList.remove('on');closeSb()}});
function openSettingsTab(key){
  const map={p:'#tp',s:'#ts',g:'#tg',o:'#to',m:'#tm',a:'#ta'};
  document.querySelectorAll('.tabs button').forEach(x=>x.classList.toggle('on',x.dataset.t===key));
  document.querySelectorAll('.settings-section').forEach(x=>x.classList.remove('active'));
  const target=$(map[key]||'#tp');if(target)target.classList.add('active');
  const mb=document.querySelector('.mb');if(mb)mb.scrollTop=0;
}
document.querySelectorAll('.tabs button').forEach(b=>b.onclick=()=>openSettingsTab(b.dataset.t));
function searchSettingsHTML(){
  const sp=S.searchProvider||'jina',c=S[sp]||{},ph={jina:'jina_...',exa:'exa key...',tavily:'tvly-...'}[sp];
  const extra=sp==='tavily'?`<label>عمق البحث<select id="sd"><option value="basic"${c.depth!=='advanced'?' selected':''}>basic (أسرع)</option><option value="advanced"${c.depth==='advanced'?' selected':''}>advanced (أدق)</option></select></label>`:'';
  return `<div class="acc open"><div class="acch"><b>بحث الويب</b></div><div class="accb">
    <div class="seg" style="grid-template-columns:repeat(3,minmax(0,1fr))">${Object.entries(SEARCH_PROVIDERS).map(([k,v])=>`<button type="button" data-sp="${k}" class="${k===sp?'on':''}">${v}</button>`).join('')}</div>
    <label>${SEARCH_PROVIDERS[sp]} API Key<input type="password" id="sk" value="${esc(c.key||'')}" placeholder="${ph}"></label>
    <label>Search Endpoint<input type="text" id="se" value="${esc(c.endpoint||SEARCH_EP[sp])}"></label>${extra}
    <label>مواقع موثوقة تفضّلها (مفصولة بفاصلة)<input type="text" id="tl" value="${esc((S.agent?.trusted||[]).join(', '))}" placeholder="okx.com, binance.com"></label>
    <label>مواقع محظورة<input type="text" id="bl" value="${esc((S.agent?.blocked||[]).join(', '))}" placeholder="example-spam.com"></label>
    <div class="grid2"><label>نتائج لكل بحث<input type="number" id="jm" min="1" max="10" value="${esc(S.jina?.maxResults||4)}"></label><label>عدد استعلامات AI<input type="number" id="jq" min="1" max="4" value="${esc(S.jina?.queries||2)}"></label></div>
    <div class="row"><button class="btn pri" id="ssave">حفظ إعدادات البحث</button><button class="btn" id="stest">اختبار البحث</button><button class="btn" id="compatReset">إعادة ضبط توافق الموديل</button></div>
    <div class="msg" id="jmsg"></div>
  </div></div>`;
}
function collectSearch(){
  const sp=S.searchProvider||'jina',cfg=S[sp]||(S[sp]={});
  if($('#sk'))cfg.key=$('#sk').value.trim();
  if($('#se'))cfg.endpoint=$('#se').value.trim()||SEARCH_EP[sp];
  if($('#tl')){S.agent=S.agent||{sourceDepth:'fast'};S.agent.trusted=parseDoms($('#tl').value);S.agent.blocked=parseDoms($('#bl')?.value)}
  if(sp==='tavily'&&$('#sd'))cfg.depth=$('#sd').value;
  if($('#jm'))S.jina.maxResults=Math.max(1,Math.min(10,+$('#jm').value||4));
  if($('#jq'))S.jina.queries=Math.max(1,Math.min(4,+$('#jq').value||3));
  save();
}
function bindSearchSettings(){
  document.querySelectorAll('[data-sp]').forEach(b=>b.onclick=()=>{collectSearch();S.searchProvider=b.dataset.sp;save();paintSearch();setP();setO()});
  $('#ssave').onclick=()=>{collectSearch();toast('تم حفظ إعدادات '+spName())};
  $('#stest').onclick=async()=>{collectSearch();$('#jmsg').textContent='جارٍ الاختبار ('+spName()+')...';try{const x=await webSearch({query:'Bitcoin market news',max_results:2});$('#jmsg').textContent='نجح '+spName()+': '+(x.results?.length||0)+' نتيجة'}catch(e){$('#jmsg').textContent='فشل البحث: '+e.message}};
}
function setP(){
  const p=prov()||{id:'',name:'',url:'',key:'',models:[],model:''};
  $('#tp').innerHTML=`<label>المزوّد<select id="ps">${S.providers.map(x=>`<option value="${x.id}"${x.id===p.id?' selected':''}>${esc(x.name||x.url)}</option>`).join('')}<option value="">+ مزوّد جديد</option></select></label>
  <div class="pre">${PRE.map((x,i)=>`<button data-i="${i}">${x[0]}</button>`).join('')}</div>
  <label>الاسم<input type="text" id="pn" value="${esc(p.name)}"></label><label>Base URL<input type="text" id="pu" value="${esc(p.url)}"></label><label>API Key<input type="password" id="pk" value="${esc(p.key)}"></label>
  <div class="row"><button class="btn pri" id="pv">حفظ</button><button class="btn" id="pf">جلب النماذج</button><button class="btn" id="pt">اختبار النموذج</button><button class="btn" id="pd">حذف</button></div>
  <label>بحث في النماذج (${p.models.length})<input type="search" id="pq"></label><div id="ml"></div><div class="msg" id="pm"></div>
  ${searchSettingsHTML()}
  <div class="note">الإعدادات وسجل الرسائل محفوظان محلياً في IndexedDB. النسخ الاحتياطي والاستيراد موجودان في تبويب النسخ الاحتياطي.</div>`;
  const msg=t=>$('#pm').textContent=t,form=()=>{let q=S.providers.find(x=>x.id===($('#ps').value||'__'));if(!q){q={id:uid(),models:[],model:''};S.providers.push(q)}q.name=$('#pn').value.trim();q.url=$('#pu').value.trim();q.key=$('#pk').value.trim();if(isMeta(q.url)&&!q.models.length){q.models=[...META_MODELS];if(!q.model)q.model=META_MODELS[0]}S.active=q.id;save();return q};
  const models=()=>{const q=($('#pq').value||'').toLowerCase(),cur=prov();$('#ml').innerHTML='';(cur?.models||[]).filter(m=>m.toLowerCase().includes(q)).forEach(m=>{const d=document.createElement('div');d.textContent=m;if(m===cur.model)d.className='on';d.onclick=()=>{cur.model=m;save();head();models()};$('#ml').append(d)});if(!$('#ml').children.length)$('#ml').innerHTML='<div>لا توجد نماذج</div>'};models();$('#pq').oninput=models;
  $('#ps').onchange=e=>{S.active=e.target.value||null;save();head();setP()};document.querySelectorAll('.pre button').forEach(b=>b.onclick=()=>{$('#pu').value=PRE[b.dataset.i][1];if(!$('#pn').value)$('#pn').value=PRE[b.dataset.i][0]});
  $('#pv').onclick=()=>{form();head();setP();toast('تم الحفظ')};$('#pd').onclick=()=>{S.providers=S.providers.filter(x=>x.id!==S.active);S.active=S.providers[0]?.id||null;save();head();setP()};
  $('#pf').onclick=async()=>{const q=form();msg('جارٍ الجلب...');try{const r=await fetch(base(q.url)+'/models',{headers:{Authorization:'Bearer '+q.key}});if(!r.ok)throw Error(r.status+' '+(await r.text()).slice(0,150));const j=await r.json();const arr=j.data||j.models||j;q.models=arr.map(x=>typeof x==='string'?x:(x.id||x.name||'').replace(/^models\//,'')).filter(Boolean).sort();if(isMeta(q.url)&&q.models.some(m=>/muse/i.test(m)))q.models=q.models.filter(m=>/muse/i.test(m));save();setP();msg('تم جلب '+q.models.length+' نموذج')}catch(e){if(isMeta(q.url)){q.models=[...META_MODELS];if(!q.model)q.model=META_MODELS[0];save();setP();msg('تعذّر جلب القائمة ('+e.message.slice(0,80)+') — عرضت نماذج Muse المعروفة')}else msg('فشل الجلب: '+e.message)}};
  $('#pt').onclick=async()=>{const q=form();if(!q.model){msg('اختر نموذجاً');return}msg('جارٍ الاختبار...');try{const r=await fetch(base(q.url)+'/chat/completions',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+q.key},body:JSON.stringify({model:q.model,max_tokens:30,messages:[{role:'user',content:'قل: يعمل'}]})});if(!r.ok)throw Error(await r.text());const j=await r.json();msg('نجح: '+(j.choices?.[0]?.message?.content||'').slice(0,80))}catch(e){msg('فشل: '+e.message)}};
  bindSearchSettings();mountCostSettings();
  $('#compatReset').onclick=()=>{const q=prov();if(q){delete S.providerCompat[q.id];save();toast('تمت إعادة ضبط توافق الأدوات')}}
}
function setS(){
  const m='chat',rk=m==='code'?'rulesCode':'rules',DR=m==='code'?DEFAULT_RULES_CODE:DEFAULT_RULES;
  $('#ts').innerHTML=`
  <div class="note">شروط ومهارات المساعد الشخصي. تُرسل للنموذج مع كل محادثة.</div>
  <div class="acc open"><div class="acch"><b>الشروط الأساسية</b><button class="btn" id="rs">إعادة الافتراضي</button></div><div class="accb"><textarea class="edit" id="rulesEdit">${esc(S[rk])}</textarea><button class="btn pri" id="saveRules">حفظ الشروط</button></div></div>
  ${S.skills.map((s,i)=>(s.mode||'chat')!==m?'':`<div class="acc"><div class="acch"><button class="sw${s.off?'':' on'}" data-swi="${i}"></button><b>${esc(s.name)}</b><button data-open="${i}">فتح</button></div><div class="accb"><label>الاسم<input type="text" data-name="${i}" value="${esc(s.name)}"></label><label>الوصف<input type="text" data-desc="${i}" value="${esc(s.desc||'')}"></label><label>التعليمات<textarea class="edit" data-content="${i}">${esc(s.content)}</textarea></label><button class="btn pri" data-save="${i}">حفظ المهارة</button></div></div>`).join('')}
  <div class="row"><button class="btn" id="addSkill">+ مهارة</button><button class="btn" id="exportSkills">تصدير JSON</button><button class="btn" id="resetSkills">إعادة الافتراضي</button></div>`;
  document.querySelectorAll('[data-sm]').forEach(b=>b.onclick=()=>{S.ui.skillsMode=b.dataset.sm;setS()});
  $('#saveRules').onclick=()=>{S[rk]=$('#rulesEdit').value;save();toast('تم حفظ الشروط')};$('#rs').onclick=()=>{S[rk]=DR;save();setS()};
  document.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>b.closest('.acc').classList.toggle('open'));
  document.querySelectorAll('[data-swi]').forEach(b=>b.onclick=()=>{const s=S.skills[+b.dataset.swi];s.off=!s.off;save();b.classList.toggle('on')});
  document.querySelectorAll('[data-save]').forEach(b=>b.onclick=()=>{const i=+b.dataset.save;S.skills[i].name=document.querySelector(`[data-name="${i}"]`).value;S.skills[i].desc=document.querySelector(`[data-desc="${i}"]`).value;S.skills[i].content=document.querySelector(`[data-content="${i}"]`).value;save();toast('تم حفظ المهارة')});
  $('#addSkill').onclick=()=>{S.skills.push({id:uid(),mode:m,name:'مهارة جديدة',desc:'',content:''});save();setS()};
  $('#resetSkills').onclick=()=>{S.skills=S.skills.filter(s=>(s.mode||'chat')!==m).concat(structuredClone(DEFAULT_SKILLS.filter(s=>s.mode===m)));save();setS()};
  $('#exportSkills').onclick=()=>{const blob=new Blob([JSON.stringify({rules:S.rules,rulesCode:S.rulesCode,skills:S.skills},null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='assistant-skills-rules.json';a.click();URL.revokeObjectURL(a.href)}
}
function setO(){
  const A=S.agent||(S.agent={sourceDepth:'fast'});
  const F={memory_search:`<div class="note">الذكريات تُحفظ محلياً في IndexedDB على هذا الجهاز، ولا ترسل للنموذج إلا مقتطفات مرتبطة بالسؤال. يتطلب الاسترجاع تشغيل الأداة.</div><div class="toolcard"><div><b>استخلاص التفضيلات تلقائياً</b><small>استخلاص قواعد بسيطة بدون طلب إضافي للنموذج</small></div><button class="sw${memCfg().auto?' on':''}" data-memory-auto aria-label="استخلاص تلقائي"></button></div><label>الحد الأقصى للذكريات المتغيرة (Tokens)<input type="number" min="100" max="1200" data-memory-budget value="${memCfg().budget}"></label><div class="toolcard"><div><b>Smart Memory Cache</b><small>ملف تفضيلات ثابت في بداية الطلب، وذكريات متغيرة بعده؛ بدون حشو لزيادة الكاش</small></div><button class="sw${memCfg().smartCache!==false?' on':''}" data-memory-smart aria-label="ذاكرة مستقرة للكاش"></button></div><label>حد التفضيلات الثابتة التقريبي (Tokens)<input type="number" min="80" max="420" data-memory-stable value="${memCfg().stableBudget||240}"></label><div class="note">ذاكرة التفضيلات الثابتة لا يتغيّر ترتيبها عند تحديث وقت الاستعمال. تُعاد كتابة الكاش فقط إذا تغيّر النص. استخدام Cached Tokens يخضع لدعم المزوّد وحجم الـPrompt ومدة صلاحية الكاش.</div><button class="btn" id="memoryManage">عرض وإدارة الذكريات</button><div id="memoryList"></div><button class="btn" id="memoryExport">تصدير الذكريات JSON</button><button class="btn" id="memoryClear">مسح جميع الذكريات</button>`,sub_agent:subSettingsHTML(),web_search:`<label>مزوّد البحث<select data-sprov>${Object.entries(SEARCH_PROVIDERS).map(([k,v])=>`<option value="${k}"${S.searchProvider===k?' selected':''}>${v}</option>`).join('')}</select></label><div class="grid2"><label>نتائج لكل بحث<input type="number" min="1" max="10" data-jina="maxResults" value="${esc(S.jina?.maxResults||4)}"></label><label>عمق البحث<select data-agent="sourceDepth">${[['fast','سريع'],['balanced','متوازن'],['deep','عميق']].map(([v,l])=>`<option value="${v}"${A.sourceDepth===v?' selected':''}>${l}</option>`).join('')}</select></label></div><small class="msg">مفاتيح البحث (Jina / Exa / Tavily) في تبويب المزوّد. يعمل عند تفعيل زر الكرة الأرضية بجانب الكتابة.</small>`};
  $('#to').innerHTML=`<div class="note">الأداة المغلقة لا يستخدمها المساعد إطلاقاً.</div>`+TOOL_META.filter(t=>!t.code&&!t.id.startsWith('cloud_')&&t.id!=='chromium_check').map(t=>`<div class="tc${S.toolOff[t.id]?' off':''}"><div class="toolcard"><div><b>${esc(t.name)}${t.badge?'<i class="newb">جديد</i>':''}</b><small>${esc(t.desc)}</small></div><button class="ib ed" data-ed aria-label="تعديل"><b class="i i-edit"></b></button><button class="sw${S.toolOff[t.id]?'':' on'}" data-tool="${t.id}" aria-label="تفعيل"></button></div><div class="tcfg">${F[t.id]||''}</div></div>`).join('')+`<div class="acc"><div class="acch"><b>فحص الاتصال والتشخيص</b></div><div class="accb"><button class="btn" id="healthAll">فحص البحث</button><pre id="tout" style="white-space:pre-wrap;direction:ltr;text-align:left;background:var(--soft);padding:12px;border-radius:12px;max-height:240px;overflow:auto"></pre><div class="logbox">${esc((S.diagnostics||[]).slice(0,30).map(x=>x.ts+' ['+x.type+'] '+x.msg+(x.data?' '+JSON.stringify(x.data):'')).join('\n')||'لا توجد أخطاء مسجلة')}</div><button class="btn" id="clearDiag">مسح السجل</button></div></div>`;
  const R=$('#to');
  R.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>{const id=b.dataset.tool;S.toolOff[id]=!S.toolOff[id];save();b.classList.toggle('on',!S.toolOff[id]);b.closest('.tc').classList.toggle('off',!!S.toolOff[id])});
  R.querySelector('[data-memory-auto]')?.addEventListener('click',e=>{memCfg().auto=!memCfg().auto;e.currentTarget.classList.toggle('on',memCfg().auto);save()});
  R.querySelector('[data-memory-budget]')?.addEventListener('change',e=>{memCfg().budget=Math.max(100,Math.min(1200,+e.target.value||650));save()});
  R.querySelector('[data-memory-smart]')?.addEventListener('click',e=>{memCfg().smartCache=memCfg().smartCache===false;e.currentTarget.classList.toggle('on',memCfg().smartCache);save()});
  R.querySelector('[data-memory-stable]')?.addEventListener('change',e=>{memCfg().stableBudget=Math.max(80,Math.min(420,+e.target.value||240));save()});
  const renderMem=async()=>{const host=R.querySelector('#memoryList');if(!host)return;const all=(await memAll()).sort((a,b)=>b.updated-a.updated);host.innerHTML='<small class="msg">'+all.length+' ذاكرة محفوظة</small>'+all.map(m=>'<div class="toolcard"><div><small>'+esc(m.kind)+'</small><b style="font-size:13px;font-weight:400">'+esc(m.text)+'</b></div><button class="btn" data-mdel="'+esc(m.id)+'">حذف</button></div>').join('');host.querySelectorAll('[data-mdel]').forEach(b=>b.onclick=async()=>{await memDelete(b.dataset.mdel);renderMem()})};
  R.querySelector('#memoryManage')?.addEventListener('click',renderMem);
  R.querySelector('#memoryClear')?.addEventListener('click',async()=>{if(confirm('حذف جميع الذكريات المحلية نهائياً؟')){await memClear();renderMem();toast('تم مسح الذكريات')}});
  R.querySelector('#memoryExport')?.addEventListener('click',async()=>{const blob=new Blob([JSON.stringify(await memAll(),null,2)],{type:'application/json'}),u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download='aiway-memory.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)});
  R.querySelectorAll('[data-ed]').forEach(b=>b.onclick=()=>b.closest('.tc').classList.toggle('open'));
  R.querySelectorAll('[data-sprov]').forEach(el=>el.onchange=()=>{S.searchProvider=el.value;save();paintSearch();setP();toast('مزوّد البحث: '+spName())});
  R.querySelectorAll('[data-agent]').forEach(el=>el.onchange=()=>{S.agent[el.dataset.agent]=el.value;save();toast('تم الحفظ')});
  R.querySelectorAll('[data-sub]').forEach(el=>el.onchange=()=>{const k=el.dataset.sub,c=subCfg();if(el.type==='number'){c[k]=Math.max(+el.min,Math.min(+el.max,+el.value||SUBD[k]));el.value=c[k]}else c[k]=el.value;save();toast('تم الحفظ')});
  R.querySelectorAll('[data-subsw]').forEach(b=>b.onclick=e=>{e.stopPropagation();const c=subCfg(),k=b.dataset.subsw;c[k]=!c[k];b.classList.toggle('on',c[k]);save();toast('تم الحفظ')});
  R.querySelectorAll('[data-jina]').forEach(el=>el.onchange=()=>{S.jina[el.dataset.jina]=Math.max(1,Math.min(10,+el.value||4));save();toast('تم الحفظ')});
  R.querySelectorAll('.acch').forEach(h=>h.onclick=()=>h.closest('.acc').classList.toggle('open'));
  const out=x=>$('#tout').textContent=typeof x==='string'?x:JSON.stringify(x,null,2);
  $('#clearDiag').onclick=()=>{S.diagnostics=[];save();setO()};
  $('#healthAll').onclick=async()=>{out('Running checks...');try{const x=await webSearch({query:'test',max_results:1});out([{service:S.searchProvider,status:'OK',results:x.results?.length||0}])}catch(er){out([{service:S.searchProvider,status:'FAIL',error:er.message}])}}
}
function backupSafeState(state,includeSecrets=false){
 const obj=JSON.parse(JSON.stringify(state));
 if(!includeSecrets){
  (obj.providers||[]).forEach(p=>{if(p&&typeof p==='object')p.key=''});
  for(const k of ['jina','exa','tavily'])if(obj[k])obj[k].key='';
  if(obj.v){for(const k of ['wKey','key','apiKey','token'])if(k in obj.v)obj.v[k]=''}
  const redact=(node)=>{if(!node||typeof node!=='object')return;for(const [k,v] of Object.entries(node)){
   if(/^(?:apikey|api_key|access_token|secret|password|authorization|authToken|token|wKey)$/i.test(k)&&typeof v==='string')node[k]='';
   else if(typeof v==='object')redact(v);
  }};redact(obj);
 }
 return obj;
}
/* Merges a backup into the current state: chats by id (the imported copy wins only when it has more messages or is newer),
   providers and other settings only where missing here, so importing never wipes local work. */
function backupMerge(cur,v){
 const byId=new Map(cur.chats.map(c=>[c.id,c]));let added=0,updated=0;
 for(const c of v.chats||[]){if(!c||typeof c!=='object'||!c.id||!Array.isArray(c.msgs))continue;const mine=byId.get(c.id);
  if(!mine){cur.chats.push(c);byId.set(c.id,c);added++}
  else if(c.msgs.length>mine.msgs.length||(c.msgs.length===mine.msgs.length&&(c.updated||0)>(mine.updated||0))){Object.assign(mine,c);updated++}}
 const pIds=new Set(cur.providers.map(p=>p.id));for(const p of v.providers||[])if(p&&p.id&&!pIds.has(p.id))cur.providers.push(p);
 for(const k of Object.keys(v))if(!(k in cur)||cur[k]==null)cur[k]=v[k];
 return {added,updated}}
async function backupRestoreMemories(rows,merge=false){
 if(!Array.isArray(rows)||rows.length>20000)throw Error('قائمة الذكريات غير صالحة');
 const safe=rows.map(m=>{if(!m||typeof m!=='object'||typeof m.text!=='string'||typeof m.id!=='string'||m.id.length>180||m.text.length>2000)throw Error('سجل ذاكرة غير صالح');return {id:m.id,text:m.text.slice(0,400),topic:String(m.topic||'').slice(0,70),kind:['preference','fact','episode','procedure'].includes(m.kind)?m.kind:'fact',explicit:!!m.explicit,created:Number(m.created)||Date.now(),updated:Number(m.updated)||Date.now(),used:Number(m.used)||0}});
 const db=await openDB();await new Promise((resolve,reject)=>{const tx=db.transaction('memories','readwrite'),st=tx.objectStore('memories');if(!merge)st.clear();safe.forEach(m=>st.put(m));tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('فشل استرجاع الذكريات'))});
}
function setA(){
 $('#ta').innerHTML=`<div class="note">تصدير المحادثات والإعدادات والذاكرة المحلية. لأمانك لا تشمل النسخة مفاتيح API افتراضيًا.</div>
 <label style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" id="backupSecrets"> تضمين مفاتيح API والبيانات السرية (غير مُوصى به)</label>
 <div class="row"><button class="btn" id="exportAll">تصدير كل البيانات</button><button class="btn" id="importAll">استيراد نسخة</button></div><input type="file" id="importFile" accept=".json,application/json" hidden>
 <label style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" id="importReplace"> الاستيراد يستبدل كل البيانات الحالية (الافتراضي: دمج المحادثات حسب المعرّف)</label>
 <div class="note">نسخ احتياطي JSON؛ يشمل الذكريات، لا يشمل ملفات مساحة العمل. احتفظ بنسختك في مكان آمن.</div>
 <div id="rollbackBox" hidden><div class="note">التخزين اتحدّث لشكل جديد (كل محادثة ورسالة في سجل منفصل). النسخة القديمة لسه محفوظة على الجهاز لو احتجت ترجع لها؛ أي تغيير بعد التحديث هيضيع.</div><button class="btn" id="rollbackStore">استرجاع البيانات من قبل تحديث التخزين</button></div>`;
 storeMigration().then(m=>{const b=$('#rollbackBox');if(b&&m&&m.from!=='none')b.hidden=false}).catch(()=>{});
 $('#rollbackStore').onclick=async()=>{if(!confirm('هترجع المحادثات والإعدادات زي ما كانت قبل تحديث التخزين، وأي حاجة اتعملت بعده هتضيع. متأكد؟'))return;try{clearTimeout(saveTimer);await storeRollback();toast('تم الاسترجاع');setTimeout(()=>location.reload(),600)}catch(e){toast('فشل الاسترجاع: '+e.message)}};
 $('#exportAll').onclick=async()=>{try{const data={format:'aiway-backup',version:2,state:backupSafeState(S,$('#backupSecrets').checked),memories:await memAll()};const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),u=URL.createObjectURL(blob),x=document.createElement('a');x.href=u;x.download='aiway-backup-'+new Date().toISOString().slice(0,10)+'.json';x.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}catch(e){toast('فشل التصدير: '+e.message)}};
 $('#importAll').onclick=()=>$('#importFile').click();
 $('#importFile').onchange=async e=>{try{const file=e.target.files?.[0];if(!file)return;if(file.size>60*1024*1024)throw Error('الملف كبير للغاية');const obj=JSON.parse(await file.text()),v=obj?.format==='aiway-backup'?obj.state:obj;
 if(!v||!Array.isArray(v.chats)||!Array.isArray(v.providers))throw Error('ملف غير صالح');
 if(obj?.format==='aiway-backup'&&obj.version>=2)await backupRestoreMemories(obj.memories||[],!$('#importReplace').checked);
 const replace=$('#importReplace').checked;let msg='تم الاستيراد';
 if(replace)S=Object.assign(DEFAULT_STATE(),v);else{const r=backupMerge(S,v);msg=`تم الدمج: ${r.added} محادثة جديدة، ${r.updated} اتحدّثت`}
 clearTimeout(saveTimer);STORE.frozen=false;await dbSet(S);await STORE.queue;if(STORE.lastError)throw STORE.lastError;toast(msg);setTimeout(()=>location.reload(),600)
 }catch(err){toast('فشل الاستيراد: '+err.message)}finally{e.target.value=''}};
}
function syncGo(){const g=$('#go');if(g)g.classList.toggle('ready',!!($('#in').value.trim()||pend.length))}
const enabledToolIds=()=>TOOL_META.filter(t=>toolOn(t)&&!hiddenTool(t.id)).map(t=>t.id).concat(skillTool()?['load_skill']:[]).concat(mcpNames());
// v35: on-demand tool discovery and isolated, read-only programmatic tool runner.
// Scope loaded definitions to the current user turn. MCP authorization and enable flags remain enforced.
const lazyToolState={loaded:new Set()};
function lazyToolsConfig(){return S.lazyTools||(S.lazyTools={enabled:true})}
function lazyCatalog(){return enabledToolIds().filter(id=>id!=='tool_search'&&id!=='programmatic_tools'&&!!toolDefs[id]&&!!toolFn[id])}
toolDefs.tool_search=fd('tool_search','Search enabled built-in and MCP tools by purpose, name or description; load only matching schemas for the NEXT model round. Search again to load more.',{query:{type:'string',description:'Keywords for the capability needed; Arabic or English'},limit:{type:'integer',description:'1-8 results (default 5)'}},['query']);
toolFn.tool_search=async a=>{
 const q=String(a.query||'').trim().slice(0,250);if(!q)throw Error('اكتب وصف الأداة المطلوبة');
 const words=q.toLowerCase().split(/[\s,؛،]+/).filter(Boolean),limit=Math.max(1,Math.min(8,Number(a.limit)||5));
 const found=lazyCatalog().map(id=>{const f=toolDefs[id].function,desc=(id+' '+f.description+' '+Object.keys(f.parameters?.properties||{}).join(' ')).toLowerCase(),score=words.reduce((n,w)=>n+(id.toLowerCase().includes(w)?8:0)+(desc.includes(w)?2:0),0);return{id,score,description:f.description.slice(0,160)}}).filter(x=>x.score>0).sort((a,b)=>b.score-a.score).slice(0,limit);
 for(const x of found)lazyToolState.loaded.add(x.id);
 return {found,loaded:found.map(x=>x.id),note:'تعريفات الأدوات المختارة ستُتاح للنموذج في الطلب التالي، وسيستمر التحقق من صلاحية كل أداة عند التنفيذ.',catalogSize:lazyCatalog().length};
};
// A dedicated Worker owns model-authored JS. It has NO DOM, app state, network, or credentials.
// The host exposes only a fixed read-only allowlist and never evaluates received JS itself.
const PROGRAM_READ=new Set(['read_file','search_files','list_files']);
toolDefs.programmatic_tools=fd('programmatic_tools','Run short JavaScript in an isolated Worker to orchestrate up to 20 read-only workspace tool calls, filter results and return ONE compact JSON result. Use await tools.read_file({...}), tools.search_files({...}) or tools.list_files({...}); end with return value. No writes, MCP, network or browser access.',{code:{type:'string',description:'JavaScript body. Example: const a=await tools.list_files({}); return a;'},max_chars:{type:'integer',description:'Max result chars 300-10000'}},['code']);
toolFn.programmatic_tools=async a=>{
 if(!CODE()||!ROUTE.files)throw Error('Programmatic tool calling يعمل في وضع Coding مع الملفات فقط');
 const code=String(a.code||'');if(!code.trim()||code.length>10000)throw Error('طول الكود خارج الحدود');
 const max=Math.max(300,Math.min(10000,Number(a.max_chars)||4500)),source=`const pending=new Map();let seq=0;for(const k of ['fetch','XMLHttpRequest','WebSocket','EventSource','importScripts'])try{Object.defineProperty(self,k,{value:undefined,writable:false,configurable:false})}catch{}const tools=Object.freeze(Object.fromEntries(['read_file','search_files','list_files'].map(n=>[n,(args={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});postMessage({type:'call',id,name:n,args});})])));onmessage=async e=>{const m=e.data;if(m.type==='result'){const p=pending.get(m.id);if(p){pending.delete(m.id);m.ok?p.resolve(m.value):p.reject(Error(m.error));}return}if(m.type==='start'){try{const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;const fn=new AsyncFunction('tools','"use strict";\\n'+m.code);const out=await fn(tools);postMessage({type:'done',value:out===undefined?null:out});}catch(err){postMessage({type:'error',error:String(err.message||err)})}}};`;
 const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'})),worker=new Worker(url);URL.revokeObjectURL(url);
 return await new Promise(resolve=>{let calls=0,finished=false,chain=Promise.resolve();const finish=v=>{if(finished)return;finished=true;clearTimeout(timer);ctrl?.signal?.removeEventListener('abort',abort);worker.terminate();resolve(v)};const abort=()=>finish({error:'تم إيقاف تنفيذ الدفعة'});const timer=setTimeout(()=>finish({error:'انتهت مهلة تنفيذ JavaScript (20 ثانية)'}),20000);ctrl?.signal?.addEventListener('abort',abort,{once:true});
 worker.onmessage=e=>{const m=e.data||{};if(m.type==='done'||m.type==='error'){if(m.type==='error')return finish({error:String(m.error).slice(0,400),calls});let raw;try{raw=JSON.stringify(m.value)}catch{raw='null'}if(raw===undefined)raw='null';return finish({result:raw.length>max?raw.slice(0,max):m.value,truncated:raw.length>max,originalChars:raw.length,calls})}
 if(m.type!=='call')return;chain=chain.then(async()=>{if(finished)return;const id=m.id,name=m.name,args=m.args;let ok=false,value,error='';try{if(++calls>20)throw Error('تجاوز الحد الأقصى: 20 استدعاء');if(!PROGRAM_READ.has(name)||!enabledToolIds().includes(name)||!toolFn[name])throw Error('هذه الأداة غير مصرح بها ضمن التنفيذ البرمجي');if(!args||typeof args!=='object'||Array.isArray(args)||JSON.stringify(args).length>4000)throw Error('وسائط غير صالحة');value=await runToolCall({function:{name,arguments:JSON.stringify(args)}});const raw=JSON.stringify(value);if(raw.length>100000)throw Error('نتيجة الأداة كبيرة؛ استخدم نطاقات أو بحث أكثر تحديداً');ok=true}catch(ex){error=String(ex.message||ex).slice(0,400)}if(!finished)worker.postMessage({type:'result',id,ok,value:ok?value:null,error})}).catch(ex=>finish({error:String(ex),calls}));};worker.onerror=e=>finish({error:'Worker JavaScript: '+String(e.message).slice(0,300),calls});worker.postMessage({type:'start',code});});
};
TOOL_META.push({id:'tool_search',name:'البحث عن الأدوات',desc:'تحميل تعريفات الأدوات عند الحاجة بما فيها MCP'},{id:'programmatic_tools',name:'تنفيذ أدوات عبر JS',desc:'حلقة JavaScript آمنة للقراءة مع نتيجة مختصرة',code:1});
// User can disable lazy loading without changing any existing tools / MCP settings.
window.aiwayLazyTools=on=>{lazyToolsConfig().enabled=!!on;save();toast(on?'Tool Search مفعّل':'كل الأدوات ستُحمّل كالمعتاد')};

const toolLabel=id=>TOOL_META.find(t=>t.id===id)?.name||id;
const greet=()=>{const h=new Date().getHours();return h>=5&&h<12?'صباح الخير':h>=17?'مساء الخير':'أهلاً'};
(()=>{const d=$('#down');let last=box.scrollTop,t;const hide=()=>d.classList.remove('on');
box.addEventListener('scroll',()=>{const y=box.scrollTop,up=y<last-2;last=y;clearTimeout(t);
if(near()||!up){hide();return}
d.classList.add('on');t=setTimeout(hide,5000)},{passive:true})})();
$('#down').onclick=()=>box.scrollTo({top:box.scrollHeight,behavior:'smooth'});
(async()=>{
  await loadState();await fsLoad();
  document.documentElement.dataset.theme='light';
  if(!S.chats.find(c=>c.id===S.cur))S.cur=S.chats[0]?.id||null;
  paintSearch();
  bindChatSearch();
  draw();
  try{if(navigator.storage?.persist)await navigator.storage.persist()}catch{}
})();
(()=>{const inp=$('#in');
addEventListener('keydown',e=>{
 if((e.ctrlKey||e.metaKey)&&e.key==='k'){e.preventDefault();$('#nw').click()}
 if(e.key==='/'&&!/INPUT|TEXTAREA/.test(document.activeElement.tagName)){e.preventDefault();inp.focus()}});
document.addEventListener('pointerdown',e=>{const b=e.target.closest('button');if(!b)return;const r=b.getBoundingClientRect(),d=Math.max(r.width,r.height)*2,p=document.createElement('span');p.className='rp';p.style.cssText='width:'+d+'px;height:'+d+'px;left:'+(e.clientX-r.left-d/2)+'px;top:'+(e.clientY-r.top-d/2)+'px';b.append(p);setTimeout(()=>p.remove(),600)});
})();

/* permission-mode settings panel (moved from review.js: must wrap setO after it is declared) */
{const _p=setO;setO=function(){_p();const P=PERM(),txt=()=>P.on?['اسأل أولاً','الوكيل ينتظر موافقتك قبل حذف ملف أو استبدال ملف موجود كاملاً. الملفات الجديدة والتعديل الجزئي يُنفَّذان مباشرة.']:['نفّذ مباشرة','الوكيل يحذف ويكتب فوق الملفات دون سؤال. يمكنك التراجع دائماً من «مراجعة التغييرات».'];
  $('#to').insertAdjacentHTML('afterbegin','<div class="acc open" id="pacc"><div class="acch"><b>الصلاحيات</b></div><div class="accb"><div class="toolcard"><div><b>اسأل قبل الحذف والكتابة فوق ملف</b><small id="ptx"></small></div><button class="sw'+(P.on?' on':'')+'" id="psw" aria-label="وضع الصلاحيات"></button></div><div class="pmod"><span id="pmo1">اسأل قبل الحذف والكتابة فوق ملف</span><span id="pmo2">نفّذ مباشرة</span></div></div></div>');
  const a=$('#pacc'),up=()=>{const t=txt();$('#ptx').textContent=t[1];$('#pmo1').classList.toggle('on',P.on);$('#pmo2').classList.toggle('on',!P.on)};up();
  a.querySelector('.acch').onclick=()=>a.classList.toggle('open');$('#psw').onclick=e=>{P.on=!P.on;e.currentTarget.classList.toggle('on',P.on);up();save();toast(P.on?'وضع الصلاحيات: اسأل أولاً':'وضع الصلاحيات: نفّذ مباشرة')}}}
