/* ---------- sub-agents: read-only research workers with isolated context ---------- */
const SUBD={turns:4,par:2,chars:1800,web:true,files:true,model:'',saved:0,runs:0,maxTools:8,maxResultChars:5500};
const subCfg=()=>{const c=S.sub||(S.sub={});for(const k in SUBD)if(c[k]===undefined)c[k]=SUBD[k];return c};
const SUBL={web_search:'يبحث',open_page:'يقرأ صفحة',read_file:'يقرأ',search_files:'يبحث في الملفات',list_files:'يستعرض الملفات'};
const subIds=()=>{const c=subCfg(),o=[];if(c.web&&S.searchOn)o.push('web_search','open_page');if(c.files&&CODE()&&ROUTE.files)o.push('read_file','search_files','list_files');return o.filter(id=>toolDefs[id]&&toolFn[id]&&!S.toolOff[id])};
const SUBRULES=`### Sub-agents (sub_agent)
sub_agent runs read-only workers (search/read only, they cannot modify anything) in isolated contexts and returns only short reports, which keeps this conversation's context small. Use it for broad research, cross-checking several sources, or exploring many files. Pass 1-N independent, self-contained tasks: workers cannot see this chat, so each task must carry all the context it needs. Do NOT use it for simple questions, a single lookup, or any write/edit; do the writing yourself using their reports.`;
toolDefs.sub_agent=fd('sub_agent','Delegate research to read-only sub-agents that run in parallel in isolated contexts (web search/page reading, and file reading/searching in code mode). Returns one compact report per task, so the raw search results never enter your context. Each task must be self-contained.',{tasks:{type:'array',items:{type:'string'},description:'1-N independent, self-contained research tasks, each with all needed context and the expected output'}},['tasks']);
const fmtK=n=>n>=1000?(n/1000).toFixed(1).replace(/\.0$/,'')+'k':String(n);
function subChips(sa){return '<div class="subrow">'+sa.map((x,i)=>'<span style="animation-delay:'+i*.08+'s">'+(x.ok?'✓ ':'✕ ')+esc(String(x.g).slice(0,60))+' · '+x.t+' أداة</span>').join('')+'</div>'}
function mkSub(args,ok,out){const A=(ok&&out.agents)||[];return{n:'sub_agent',p:A.map(x=>x.task).join(' · ')||(Array.isArray(args.tasks)?args.tasks.join(' · '):''),ok,e:ok?'':out.error,wn:A.length&&A.every(x=>!x.ok)?'فشلت كل المهام':'',l:ok?A.length+(A.length>1?' وكلاء':' وكيل'):'',sa:A.map(x=>({g:x.task,ok:x.ok,t:x.tools}))}}
function subPanel(host,T){if(!host)return null;
  host.insertAdjacentHTML('beforeend','<div class="subp"><div class="subh"><span class="subhub"><i></i><i></i><i></i><b></b></span><div class="at"><b>وكلاء فرعيون يعملون بالتوازي</b><small>للبحث والقراءة فقط — بمعزل عن سياق الوكيل الرئيسي</small></div><span class="subc">'+T.length+'</span></div>'+T.map((g,i)=>'<div class="sar" data-i="'+i+'" style="--d:'+(i*.12)+'s"><span class="sai">'+(i+1)+'</span><div class="sat"><b>'+esc(g.slice(0,90))+'</b><span class="ss">يبدأ…</span><div class="sbar"><i></i></div></div><span class="sck"></span></div>').join('')+'</div>');
  return host.lastElementChild}
async function runSub(goal,i,ids,panel){
  const c=subCfg(),row=panel?.querySelector('[data-i="'+i+'"]'),ss=row?.querySelector('.ss');
  const st=t=>{if(ss&&ss.textContent!==t){ss.style.animation='none';void ss.offsetWidth;ss.style.animation='';ss.textContent=t}};
  const prog=n=>row?.style.setProperty('--p',Math.min(92,8+n/c.turns*84)+'%');
  const mo=(prov()?.models||[]).includes(c.model)?c.model:'',X={tools:ids.map(id=>cleanSchema(toolDefs[id])),model:mo};
  const msgs=[{role:'system',content:'You are a read-only research sub-agent working for a main agent. You can only search and read; you cannot modify anything. Finish the task with as few tool calls as possible (at most '+c.turns+' rounds). Then answer with a compact report in Arabic (unless the task is in another language): key findings first, exact figures/facts, source URLs or file paths with line numbers, and any uncertainty. No preamble, no filler, at most '+c.chars+' characters. Today is '+new Date().toISOString().slice(0,10)+'.'},{role:'user',content:goal}];
  let used=0,raw=0,report='',ok=true;const maxTools=Math.max(1,Math.min(30,Number(c.maxTools)||8));
  try{
    for(let t=0;t<c.turns;t++){
      if(ctrl?.signal?.aborted)throw new DOMException('Stopped','AbortError');
      st(t?'يحلّل النتائج…':'يخطّط للبحث…');prog(t);
      const m=await _callModel(msgs,true,false,()=>{},()=>{},X);
      if(!m.tool_calls?.length){report=(m.content||'').trim();break}
      msgs.push({role:'assistant',content:m.content||null,tool_calls:m.tool_calls});
      for(const tc of m.tool_calls){
        const n=tc.function.name,ar=argsOf(tc);let out;
        if(used>=maxTools){msgs.push({role:'tool',tool_call_id:tc.id,name:n,content:JSON.stringify({error:'Tool-call budget reached; summarize current evidence'})});continue}
        if(ctrl?.signal?.aborted)throw new DOMException('Stopped','AbortError');
        st((SUBL[n]||n)+': '+String(ar.query||ar.url||ar.path||ar.pattern||'').slice(0,50));
        try{if(!ids.includes(n))throw Error('أداة غير مسموحة للوكيل الفرعي (للقراءة والبحث فقط): '+n);
          if(n==='web_search'&&typeof CUR==='object'&&CUR)CUR.su=0;
          out=await toolFn[n](ar)}catch(e){if(e.name==='AbortError')throw e;out={error:e.message}}
        let r=JSON.stringify(out);used++;if(r.length>(c.maxResultChars||5500))r=r.slice(0,c.maxResultChars||5500)+'…[مقتطع]';raw+=r.length;
        msgs.push({role:'tool',tool_call_id:tc.id,name:n,content:r})}
    }
    if(!report){st('يكتب التقرير…');msgs.push({role:'user',content:'اكتب التقرير النهائي الآن بدون استدعاء أدوات.'});const m=await _callModel(msgs,false,false,()=>{},()=>{},{tools:[],model:mo});report=(m.content||'').trim()}
    if(!report)throw Error('لم يصل تقرير')
  }catch(e){if(e.name==='AbortError')throw e;ok=false;report='فشل الوكيل الفرعي: '+e.message}
  report=report.slice(0,c.chars);
  if(row){row.style.setProperty('--p','100%');row.classList.add(ok?'d':'x');st(ok?'اكتمل · '+used+' أداة':'تعذّر الإكمال');row.querySelector('.sck').innerHTML=ok?CHECK:''}
  return{task:goal,ok,report,tools:used,contextCharsAvoided:ok?Math.max(0,raw-report.length):0,saved:0}
}
toolFn.sub_agent=async a=>{
  const c=subCfg(),ids=subIds();if(!ids.length)throw Error('لا توجد أدوات قراءة/بحث متاحة للوكلاء الفرعيين (فعّل البحث أو وضع Coding)');
  const T=(Array.isArray(a?.tasks)?a.tasks:[a?.task]).map(x=>String(x?.goal||x||'').trim()).filter(Boolean).slice(0,c.par);
  if(!T.length)throw Error('tasks مطلوبة: مهمة بحث واحدة على الأقل');
  const panel=subPanel([...document.querySelectorAll('.acthost')].pop(),T);
  try{const res=await Promise.all(T.map((g,i)=>runSub(g,i,ids,panel))),saved=res.reduce((x,r)=>x+r.saved,0);
    c.runs+=res.length;save();
    return{agents:res.map(r=>({task:r.task,ok:r.ok,report:r.report,tools:r.tools})),saved:0,contextCharsAvoided:res.reduce((x,r)=>x+r.contextCharsAvoided,0),note:'تقارير مختصرة تقلل سياق المدير، لكن لا تعني انخفاض إجمالي توكنات أو تكلفة النظام.'}}
  finally{if(panel){panel.classList.add('fin');setTimeout(()=>panel.remove(),450)}}
};
function subSettingsHTML(){const c=subCfg(),ms=prov()?.models||[];
  return `<svg class="subhero" viewBox="0 0 280 110" aria-hidden="true"><g class="sh-l"><path d="M140 36L50 77"/><path d="M140 36V77"/><path d="M140 36L230 77"/></g><circle class="sh-m" cx="140" cy="24" r="13"/><g class="sh-n"><circle cx="50" cy="88" r="9"/><circle cx="140" cy="88" r="9"/><circle cx="230" cy="88" r="9"/></g></svg>
  <small class="msg">يفوّض الوكيل الرئيسي المهام الثقيلة (بحث متعدد المصادر، استكشاف ملفات كثيرة) لوكلاء فرعيين يعملون بالتوازي للبحث والقراءة فقط ولا يعدّلون أي شيء. تبقى نتائجهم الوسيطة خارج سياق الوكيل الرئيسي، ويصله تقرير مختصر فقط.</small>
  <div class="grid2"><label>أقصى عدد وكلاء بالتوازي<input type="number" min="1" max="6" data-sub="par" value="${c.par}"></label><label>أقصى خطوات لكل وكيل<input type="number" min="2" max="14" data-sub="turns" value="${c.turns}"></label></div>
  <label>أقصى طول للتقرير (حرف)<input type="number" min="400" max="6000" step="100" data-sub="chars" value="${c.chars}"></label>
  <label>نموذج الوكلاء الفرعيين<select data-sub="model"><option value="">نفس نموذج الوكيل الرئيسي</option>${ms.map(m=>`<option value="${esc(m)}"${c.model===m?' selected':''}>${esc(m)}</option>`).join('')}</select></label>
  <div class="subsw"><button class="sw${c.web?' on':''}" data-subsw="web" aria-label="الويب"></button><span><b>بحث الويب وقراءة الصفحات</b><small>يعمل عند تفعيل زر الكرة الأرضية</small></span></div>
  <div class="subsw"><button class="sw${c.files?' on':''}" data-subsw="files" aria-label="الملفات"></button><span><b>قراءة الملفات والبحث فيها</b><small>وضع Coding فقط — بدون أي كتابة أو تعديل</small></span></div>
  <div class="substat">نفّذ الوكلاء الفرعيون <b>${(c.runs||0).toLocaleString('ar-EG')}</b> مهمة. لا يُعرض توفير توكنات إلا عند قياس usage الفعلي.</div>`}


/* ---------- multi agent: strong planner + cheaper executor ---------- */
const MD={pp:'',pm:'',ep:'',em:'',rp:'',rm:'',sp:'',sm:'',turns:4,context:8,parallelReads:true,preset:'balanced',router:true,review:true,aiReview:true,codeReview:false,securityReview:true,retries:1,parallel:2,budget:24000,taskMemory:true,structured:true};
const mcfg=()=>{const c=S.multi||(S.multi={});for(const k in MD)if(c[k]===undefined)c[k]=MD[k];return c};
function mres(r){const c=mcfg(),p=S.providers.find(x=>x.id===c[r+'p'])||prov();return{p,model:c[r+'m']||p?.model||''}}
const XE=()=>S.mode==='multi'&&MX.e?{tools:enabledTools(),model:MX.e.model,prov:MX.e.p}:null;
/* Smart orchestration: local router, structured DAG, task memory, inexpensive deterministic review. */
const MA_RUN={active:null};
async function maPauseGate(a){
  while(a?.ma?.paused){if(ctrl?.signal?.aborted)throw new DOMException('Stopped','AbortError');await new Promise(resolve=>{
    const timer=setTimeout(resolve,160);ctrl?.signal?.addEventListener('abort',()=>{clearTimeout(timer);resolve()},{once:true});
  })}
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button[data-ma-pause]');if(!b||!MA_RUN.active||!ctrl)return;
 const a=MA_RUN.active;a.ma.paused=!a.ma.paused;maTrace(a,'Control',a.ma.paused?'running':'done',a.ma.paused?'إيقاف مؤقت عند نهاية الاستدعاء الحالي':'استكمال التنفيذ');
});
function maRoute(query,c=mcfg()){
 const text=String(query||'');const code=/(اكتب|ابن[يِ]|أنشئ|عدل|عدّل|أصلح|اختبر|راجع|نفذ|نفّذ|refactor|implement|fix|create|build|test|edit|debug)/i.test(text);
 const complex=/(كامل|جميع|كل الملفات|المشروع|multi.agent|متوازي|architecture|performance|security|الأداء|الأمان|الشامل|ترحيل|migration|authentication|قاعدة البيانات)/i.test(text)||text.length>1100;
 const level=!c.router?'full':!code?'direct':complex?'full':text.length>290?'quick':'direct';return {level,reason:level==='direct'?'طلب بسيط لا يحتاج تخطيط':level==='quick'?'تخطيط مختصر لتقليل الاستهلاك':'مهمة متعددة الأجزاء'};
}
function maParsePlan(plan){
 const steps=[];let k=0;
 for(const line of String(plan||'').split('\n')){const m=line.match(/^\s*(?:[-*]\s*)?(?:\d+[.)]|-\s*\[[ x]\])\s+(.+)/);if(!m)continue;steps.push({id:'step-'+(++k),title:m[1].slice(0,210),dependencies:k>1?['step-'+(k-1)]:[],files:[],acceptanceCriteria:'فحص التنفيذ والتأكد من عدم وجود أخطاء',status:'pending'});if(steps.length>=16)break}
 return steps.length?steps:[{id:'step-1',title:'نفّذ المطلوب وتحقق من النتيجة',dependencies:[],files:[],acceptanceCriteria:'التحقق من الناتج',status:'pending'}];
}
function maTaskContext(query){try{const key='aiway-task-context-v1',v=JSON.parse(localStorage.getItem(key)||'[]');const terms=new Set(String(query).toLowerCase().match(/[\p{L}\p{N}]{4,}/gu)||[]);return v.filter(x=>x&&Array.isArray(x.tags)&&x.tags.some(t=>terms.has(t))).slice(-2).map(x=>String(x.summary).slice(0,500)).join('\n')}catch{return ''}}
function maTaskStore(text,summary){try{const key='aiway-task-context-v1',v=JSON.parse(localStorage.getItem(key)||'[]');const tags=[...new Set(String(text).toLowerCase().match(/[\p{L}\p{N}]{4,}/gu)||[])].slice(0,24);v.push({tags,summary:String(summary).slice(0,700),at:Date.now()});localStorage.setItem(key,JSON.stringify(v.slice(-24)))}catch(e){logDiag('multi','task memory unavailable',e.message)}}
function maTrace(a,phase,status,detail=''){
 const r=a.ma||(a.ma={events:[],usage:[],start:Date.now()});r.events.push({phase,status,detail:String(detail).slice(0,180),at:Date.now()});if(r.events.length>45)r.events.shift();
 const host=document.querySelector('.m.gen:last-child .matimeline');if(host)host.innerHTML=maTimeline(a);
}
function maTimeline(a){const r=a.ma;if(!r)return '';const events=r.events||[];const latest=events.slice(-7);return '<div class="matimeline" role="status" aria-live="polite"><div class="matop"><b>سير عمل الوكلاء</b><small>'+esc(r.route||'')+'</small>'+(r.end?'':'<button type="button" class="mapause" data-ma-pause aria-label="إيقاف أو استكمال المهمة">'+(r.paused?'استكمال':'إيقاف مؤقت')+'</button>')+'</div>'+latest.map((e,i)=>'<div class="mastage '+esc(e.status)+'"><span class="madot"></span><span>'+esc(e.phase)+'</span><small>'+esc(e.detail||e.status)+'</small></div>').join('')+'<details><summary>إحصائيات المهمة</summary><div class="mastats">'+esc('المدة: '+Math.round(((r.end||Date.now())-r.start)/1000)+' ثانية · المحاولات: '+(r.retries||0)+' · طلبات: '+(a.reqs?.length||0))+'</div></details></div>'}
function maReview(a,vs){const failed=(a.tools||[]).filter(t=>!t.ok),modified=(a.tools||[]).filter(t=>t.ok&&['write_file','edit_file','insert_lines'].includes(t.name));const warnings=[];if(failed.length)warnings.push(failed.length+' أداة فشلت');if(vs.dirty)warnings.push('تعديل كود بدون فحص ناجح');if(vs.bad)warnings.push('فحص الكود اكتشف أخطاء');if(!modified.length&&a.ma?.route==='full')warnings.push('لم يُسجّل تعديل ملفات');return {ok:!warnings.length,warnings,modified:modified.length}}

function maSecurityRisk(query,a){return /auth|token|password|secret|credential|api.key|permission|login|oauth|sql|inject|xss|security|أمان|كلمة مرور|صلاحيات|تسجيل الدخول|مفتاح/i.test(query+' '+(a.tools||[]).map(x=>x.path||'').join(' '))}
/* Review gate for Coding mode: a (usually stronger) reviewer model reads the changed files and returns
   blocking issues as JSON; the executor gets one repair round before it may deliver. */
async function codeReviewGate(a,query,summary){
  const R=mres('r');if(!R?.p?.key||!R.model)return null;
  const paths=[...new Set((a.tools||[]).filter(x=>x.ok&&/^(write_file|edit_file|insert_lines)$/.test(x.name)).map(x=>x.path).filter(Boolean))].slice(0,6);
  if(!paths.length)return null;
  const files=paths.map(path=>{const f=FSC.get(path);return{path,content:(f?.content||'').slice(0,7000)}});
  const system='You are a senior code reviewer for an AI coding agent. Read-only. Check the changed files against the user request: correctness bugs, missing requirements, runtime errors, broken UI logic, security holes. Ignore style and personal preference. Reply with JSON only: {"verdict":"pass"|"fix","issues":[{"file":"","problem":"","fix":""}]} with at most 5 issues, only issues you are confident are real. Write problem/fix in the user\'s language.';
  const m=await _callModel([{role:'system',content:system},{role:'user',content:JSON.stringify({request:String(query||'').slice(0,1500),files,agentSummary:String(summary||'').slice(0,800)}).slice(0,40000)}],false,false,()=>{},()=>{},{tools:[],model:R.model,prov:R.p,effort:'high'});
  if(UCTX.U)(a.reqs=a.reqs||[]).push({...normUsage(UCTX),agent:'reviewer',model:R.model,estimatedCost:costEstimate(normUsage(UCTX),R.p,R.model)});
  const raw=String(m.content||'').replace(/^```(?:json)?\s*|\s*```$/g,'').trim();let j=null;try{j=JSON.parse(raw.slice(raw.indexOf('{'),raw.lastIndexOf('}')+1))}catch{}
  if(!j)return{verdict:'pass',issues:[],note:'unparsable'};
  const issues=(Array.isArray(j.issues)?j.issues:[]).filter(x=>x&&x.problem).slice(0,5).map(x=>({file:String(x.file||'').slice(0,120),problem:String(x.problem).slice(0,400),fix:String(x.fix||'').slice(0,400)}));
  return{verdict:j.verdict==='fix'&&issues.length?'fix':'pass',issues};
}
async function maIndependentAudit(a,query,role){
  const model=mres(role==='security'?'s':'r');
  if(!model?.p?.key||!model.model)return{ok:false,report:'لم يُضبط نموذج المراجعة أو مفتاح API؛ لم تتم مراجعة AI.'};
  const paths=[...new Set((a.tools||[]).filter(x=>x.ok&&/^(write_file|edit_file|insert_lines)$/.test(x.name)).map(x=>x.path).filter(Boolean))].slice(0,8);
  const snippets=paths.map(path=>{const f=FSC.get(path);return{path,excerpt:f?.content?.slice(0,3500)||'غير متوفر'}});
  const system=role==='security'?'You are an independent security auditor. Read-only. Identify concrete exploitable flaws, secrets, trust boundaries and unsafe tool behavior; distinguish verified issues from possibilities. Never claim you executed tests. Respond in Arabic concisely.':'You are an independent code reviewer. Read-only. Look for correctness bugs, regressions, missing tests and false claims. Only report actionable findings and uncertainty. Never claim you executed tests. Respond in Arabic concisely.';
  maTrace(a,role==='security'?'Security AI':'Review AI','running','فحص مستقل محدود السياق');
  try{
    const msg=[{role:'system',content:system},{role:'user',content:JSON.stringify({task:query.slice(0,1000),plan:String(a.plan||'').slice(0,1400),files:snippets,tools:(a.tools||[]).slice(-18),localChecks:a.ma.review,finalSummary:String(a.content||'').slice(0,1500)}).slice(0,17000)}];
    const m=await _callModel(msg,false,false,()=>{},()=>{},{tools:[],model:model.model,prov:model.p});
    const report=String(m.content||'').slice(0,2400).trim();
    const usage=UCTX.U;if(usage)(a.reqs=a.reqs||[]).push({...normUsage(UCTX),agent:role,model:MX.cur?.model||prov()?.model,estimatedCost:costEstimate(normUsage(UCTX),MX.cur?.p||prov(),MX.cur?.model||prov()?.model)});
    maTrace(a,role==='security'?'Security AI':'Review AI','done','مراجعة استشارية (ليست اختبار تنفيذ)');
    return{ok:true,report};
  }catch(e){maTrace(a,role==='security'?'Security AI':'Review AI','failed',String(e.message).slice(0,90));return{ok:false,report:'تعذّرت مراجعة '+role+': '+e.message}}
}

function maRetryAllowed(name,err,c=mcfg()){return c.retries>0&&/^(read_file|search_files|list_files|verify_code|web_search|open_page)$/.test(name)&&/timeout|network|temporar|503|502|429|failed to fetch|انتهت|اتصال/i.test(String(err||''))}
const PLAN_RULES=`You are the PLANNER (lead agent) of a two-agent team. A cheaper EXECUTOR agent will carry out your plan with file tools (write_file, edit_file, verify_code, run_code...). You cannot modify anything. Think carefully; inspect the project with your read-only tools (read_file, search_files, list_files, web_search) only as much as needed; then output ONLY the final plan, in the user's language (Arabic if they wrote Arabic), with these sections:
## الهدف (1-2 lines)
## المنهج (key decisions and why, short)
## الخطوات (numbered; each = exact file/function, what to change or create, how (short snippets only for tricky parts), and a check that proves it works)
## التحقق (what to run/verify before delivering)
The executor is weaker: be explicit, leave no design decision open, never write whole files. Max 3500 characters. If the request is only a question that needs no file changes, write a single step "أجب مباشرة" with the key points of the answer.`;
const execBrief=p=>'### خطة الوكيل المخطِّط (أنت وكيل التنفيذ)\n'+p+'\n\nنفّذ هذه الخطة بالترتيب بأدوات الملفات دون إعادة تخطيط أو شرح طويل. اقرأ قبل التعديل، وشغّل التحقق في النهاية. إن تعارض جزء منها مع الواقع في الملفات فنفّذ أقرب بديل سليم واذكره في سطر. اختم بسطرين.';
const planHTML=m=>(m.ma?maTimeline(m):'')+(m.plan?'<details class="planp"><summary><b class="i i-agents"></b><span>خطة المخطِّط'+(m.planBy?' · '+esc(m.planBy):'')+'</span><span class="planstatus done">مكتمل</span></summary><div class="pb">'+md(m.plan)+'</div></details>':m.planError?'<div class="planwarn" role="status">تعذّر التخطيط: '+esc(m.planError)+' — تم الانتقال للتنفيذ المباشر.</div>':'');
// Keep the planner context bounded; the executor retains the full conversation.
function plannerHistory(messages,limit){
  const history=messages.filter(m=>m.role==='user'||m.role==='assistant');
  const recent=history.slice(-Math.max(2,Math.min(20,Number(limit)||10)));
  if(history.length&&history.at(-1)?.role==='user'&&!recent.some(x=>x===history.at(-1)))recent.push(history.at(-1));
  return recent;
}
async function runPlanner(messages,el,a){
  const P=mres('p'),c=mcfg(),E=MX.cur;P.role='planner';MX.cur=P;maTrace(a,'Planner','running','تجهيز الخطة');
  const ph=document.createElement('details');ph.className='planp run';ph.open=true;
  ph.innerHTML='<summary><b class="i i-agents"></b><span class="pl" aria-live="polite"></span><span class="planstatus">تخطيط</span></summary><div class="pb"><div class="planprogress"><span></span></div><div class="plansteps" role="status" aria-live="polite">تجهيز السياق…</div></div>';
  (el.querySelector('.todohost')||el).before(ph);
  const sl=ph.querySelector('.pl'),pb=ph.querySelector('.pb'),label=ph.querySelector('.planstatus'),steps=ph.querySelector('.plansteps');
  let callsUsed=0;
  const st=t=>{sl.textContent='المخطِّط · '+P.model;steps.textContent=t;label.textContent='خطوة '+Math.min(c.turns,callsUsed+1)+' / '+c.turns};
  const ids=['read_file','search_files','list_files','web_search','open_page'].filter(id=>toolDefs[id]&&toolFn[id]&&!S.toolOff[id]&&(/web|page/.test(id)?S.searchOn:ROUTE.files));
  const X={tools:ids.map(id=>cleanSchema(toolDefs[id])),model:P.model,prov:P.p};
  const ms=[{role:'system',content:PLAN_RULES+'\nToday is '+new Date().toISOString().slice(0,10)+'.'},...plannerHistory(messages,c.context)];
  let plan='';
  try{
    for(let t=0;t<c.turns;t++){
      if(ctrl?.signal.aborted)throw new DOMException('Stopped','AbortError');
      callsUsed=t;st(t?'تحليل نتائج الاستكشاف…':'قراءة المهمة وبناء الخطة…');
      const m=await callModel(ms,true,false,()=>{},()=>{},X);if(LASTU){(a.reqs=a.reqs||[]).push({...LASTU,agent:'planner'});a.ma.usage.push({agent:'planner',...LASTU})}
      if(!m.tool_calls?.length){plan=(m.content||'').trim();break}
      ms.push({role:'assistant',content:m.content||null,tool_calls:m.tool_calls});
      const execute=async tc=>{
        const n=tc.function.name,ar=argsOf(tc);
        if(ctrl?.signal.aborted)throw new DOMException('Stopped','AbortError');
        if(!ids.includes(n))return{error:'أداة غير مسموحة للمخطِّط: '+n};
        try{const result=await toolFn[n](ar);return result}catch(e){if(e.name==='AbortError'||ctrl?.signal.aborted)throw e;return{error:e.message}}
      };
      const calls=m.tool_calls;
      steps.textContent='قراءة '+calls.length+' مصدر/ملف '+(c.parallelReads?'بالتوازي':'بالتتابع')+'…';
      // Planner tools here are strictly read-only; parallel execution is safe for independent calls.
      const results=c.parallelReads?await Promise.all(calls.map(execute)):(await (async()=>{const out=[];for(const tc of calls)out.push(await execute(tc));return out})());
      for(let i=0;i<calls.length;i++){
        let r=JSON.stringify(results[i]);if(r.length>9000)r=r.slice(0,9000)+'…[مقتطع]';
        ms.push({role:'tool',tool_call_id:calls[i].id,name:calls[i].function.name,content:r});
      }
    }
    if(!plan){st('صياغة الخطة النهائية…');ms.push({role:'user',content:'اكتب الخطة النهائية الآن بدون استدعاء أدوات.'});plan=((await callModel(ms,false,false,()=>{},()=>{},{tools:[],model:P.model,prov:P.p})).content||'').trim();if(LASTU){(a.reqs=a.reqs||[]).push({...LASTU,agent:'planner'});a.ma.usage.push({agent:'planner',...LASTU})}}
    if(ctrl?.signal.aborted)throw new DOMException('Stopped','AbortError');
    if(!plan)throw Error('لم تصل خطة');
    MX.cur=E;a.plan=plan.slice(0,6000);a.planBy=P.model;a.ma.planSteps=maParsePlan(a.plan);maTrace(a,'Planner','done',a.ma.planSteps.length+' خطوات');pb.innerHTML=md(a.plan);
    sl.textContent='خطة المخطِّط · '+P.model+' ← المنفّذ · '+E.model;label.textContent='مكتمل';label.classList.add('done');ph.classList.remove('run');ph.open=false;
    return a.plan;
  }catch(e){
    if(e.name==='AbortError'||ctrl?.signal.aborted)throw e;
    logDiag('multi','planner failed',e.message);
    a.planError=String(e.message||'خطأ غير معروف').slice(0,180);maTrace(a,'Planner','failed',a.planError);
    sl.textContent='تعذّر التخطيط · '+P.model;label.textContent='تعذّر';label.classList.add('failed');
    steps.textContent=a.planError+' — سينتقل المنفّذ للتنفيذ المباشر';ph.classList.remove('run');ph.open=true;
    return '';
  }finally{MX.cur=E}
}
function setG(){
  const c=mcfg(),R=$('#tg'),a=mres('p'),b=mres('e');
  const role=(r,t,d)=>{const p=mres(r).p,ms=[...new Set([...(p?.models||[]),c[r+'m']].filter(Boolean))];
    return `<div class="acc open"><div class="acch"><b>${t}</b></div><div class="accb"><small class="msg">${d}</small><label>المزوّد<select data-mp="${r}"><option value="">المزوّد النشط${prov()?' ('+esc(prov().name||domainOf(prov().url))+')':''}</option>${S.providers.map(x=>`<option value="${x.id}"${c[r+'p']===x.id?' selected':''}>${esc(x.name||x.url)}</option>`).join('')}</select></label><label>النموذج<select data-mm="${r}"><option value="">الافتراضي للمزوّد (${esc(p?.model||'—')})</option>${ms.map(m=>`<option value="${esc(m)}"${c[r+'m']===m?' selected':''}>${esc(m)}</option>`).join('')}</select></label></div></div>`};
  R.innerHTML=`<div class="note">وضع Multi Agent يستخدم كل أدوات وضع Coding. المخطِّط (الوكيل الرئيسي) يفكر ويقرأ المشروع ويضع الخطة، ثم يرسلها إلى المنفّذ الأرخص الذي ينفّذها ويفحص الكود. اختر النموذجين من مزوّد واحد أو من مزوّدين مختلفين.</div>
  ${role('p','المخطِّط — الوكيل الرئيسي (الأقوى)','يفكر ويضع الخطة؛ يقرأ ويبحث فقط ولا يعدّل أي ملف.')}
  ${role('e','كاتب الكود — Executor','ينفّذ الخطة بأدوات الكتابة والتعديل والفحص والتشغيل.')}
  ${role('r','Reviewer — مراجعة مستقلة','يُستدعى فقط للتغييرات الكبيرة أو عند فشل الفحص المحلي؛ قراءة فقط.') }
  ${role('s','Security — مراجعة الأمان','يُستدعى عند وجود ملفات أو مهام حساسة؛ قراءة فقط ولا ينفّذ الكود.') }
  ${a.p===b.p&&a.model===b.model?'<div class="note">⚠ النموذجان متطابقان؛ قد تزيد التكلفة بسبب مرحلة التخطيط. اختر نموذجاً أرخص للمنفّذ إن توفر.</div>':''}
  <div class="grid2"><label>أقصى خطوات استكشاف للمخطِّط<input type="number" min="1" max="12" data-mt value="${c.turns}"></label><label>آخر رسائل يراجعها المخطِّط<input type="number" min="2" max="20" data-mctx value="${c.context}"></label></div>
  <div class="note"><b>Smart Multi-Agent</b> — Router محلي، خطة منظمة، مراجعة محلية، إعادة المحاولة للقراءات الآمنة، ذاكرة مهمة، وTimeline. التوازي في القراءة فقط لتجنب تعارض كتابة الملفات.</div>
  <label>وضع التشغيل<select data-mapreset><option value="economy" ${c.preset==='economy'?'selected':''}>اقتصادي</option><option value="balanced" ${c.preset==='balanced'?'selected':''}>متوازن</option><option value="quality" ${c.preset==='quality'?'selected':''}>جودة عالية</option></select></label>
  <div class="grid2"><label>ميزانية تقديرية للمهمة (Tokens)<input type="number" min="2000" max="200000" step="1000" data-mabudget value="${c.budget}"></label><label>حد إعادة المحاولة للقراءات<input type="number" min="0" max="3" data-maretries value="${c.retries}"></label></div>
  <div class="sk"><div><b>Smart Router</b><small>يتجاوز التخطيط في المهام البسيطة</small></div><button class="sw${c.router?' on':''}" data-masw="router" aria-pressed="${!!c.router}"></button></div>
  <div class="sk"><div><b>Local Reviewer</b><small>فحص النتائج والأدوات محليًا بدون طلب AI إضافي</small></div><button class="sw${c.review?' on':''}" data-masw="review" aria-pressed="${!!c.review}"></button></div>
  <div class="sk"><div><b>AI Reviewer مشروط</b><small>طلب إضافي فقط للتعديلات الكبيرة أو فشل التحقق المحلي</small></div><button class="sw${c.aiReview?' on':''}" data-masw="aiReview" aria-pressed="${!!c.aiReview}"></button></div>
  <div class="sk"><div><b>مراجِع أقوى في وضع Coding</b><small>بعد أي تعديل، نموذج المراجِع (المحدد هنا) يفحص الملفات؛ لو لقى أخطاء حقيقية يرجّعها للوكيل يصلحها قبل التسليم. طلب إضافي واحد لكل مهمة.</small></div><button class="sw${c.codeReview?' on':''}" data-masw="codeReview" aria-pressed="${!!c.codeReview}"></button></div>
  <div class="sk"><div><b>Security AI مشروط</b><small>طلب إضافي فقط للمهام الحساسة؛ مراجعة استشارية وليست ضمان أمان</small></div><button class="sw${c.securityReview?' on':''}" data-masw="securityReview" aria-pressed="${!!c.securityReview}"></button></div>
  <div class="sk"><div><b>Shared Task Memory</b><small>ملخصات محلية قصيرة للمهام المنجزة</small></div><button class="sw${c.taskMemory?' on':''}" data-masw="taskMemory" aria-pressed="${!!c.taskMemory}"></button></div>
  <div class="sk"><div><b>قراءة المصادر بالتوازي</b><small>تسريع استدعاءات الملفات والويب المستقلة في مرحلة التخطيط</small></div><button type="button" class="sw${c.parallelReads?' on':''}" data-mpar aria-label="القراءة بالتوازي" aria-pressed="${!!c.parallelReads}"></button></div>`;
  R.querySelector('[data-mapreset]').onchange=e=>{c.preset=e.target.value;Object.assign(c,e.target.value==='economy'?{router:true,review:true,retries:1,parallel:1,budget:12000,turns:2,context:5,aiReview:false,securityReview:true}:e.target.value==='quality'?{router:true,review:true,retries:2,parallel:3,budget:60000,turns:7,context:12,aiReview:true,securityReview:true}:{router:true,review:true,retries:2,parallel:2,budget:24000,turns:4,context:8,aiReview:true,securityReview:true});save();setG()};
  R.querySelector('[data-mabudget]').onchange=e=>{c.budget=Math.max(2000,Math.min(200000,+e.target.value||24000));save()};
  R.querySelector('[data-maretries]').onchange=e=>{c.retries=Math.max(0,Math.min(3,+e.target.value||0));save()};
  R.querySelectorAll('[data-masw]').forEach(e=>e.onclick=()=>{c[e.dataset.masw]=!c[e.dataset.masw];save();setG()});
  R.querySelectorAll('[data-mp]').forEach(e=>e.onchange=()=>{c[e.dataset.mp+'p']=e.value;c[e.dataset.mp+'m']='';save();setG();toast('تم الحفظ')});
  R.querySelectorAll('[data-mm]').forEach(e=>e.onchange=()=>{c[e.dataset.mm+'m']=e.value;save();setG();toast('تم الحفظ')});
  R.querySelector('[data-mt]').onchange=e=>{c.turns=Math.max(1,Math.min(12,+e.target.value||6));e.target.value=c.turns;save();toast('تم الحفظ')};R.querySelector('[data-mctx]').onchange=e=>{c.context=Math.max(2,Math.min(20,+e.target.value||10));e.target.value=c.context;save();toast('تم الحفظ')};R.querySelector('[data-mpar]').onclick=e=>{c.parallelReads=!c.parallelReads;e.currentTarget.classList.toggle('on',c.parallelReads);e.currentTarget.setAttribute('aria-pressed',String(c.parallelReads));save()}}
