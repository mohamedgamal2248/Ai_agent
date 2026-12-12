/* ===== ask_user: when a request is ambiguous or missing key details, the agent asks with suggested answers,
   the user picks (or types their own), and the same reply continues. ===== */
TOOL_META.push({id:'ask_user',name:'أسئلة توضيحية',desc:'لو طلبك غامض أو ناقصه معلومة مهمة، المساعد يسألك ويقترح إجابات تختار منها، وبعدها يكمّل الرد.',badge:1,pa:1});
toolDefs.ask_user=fd('ask_user',
 'Ask the user clarifying question(s) with suggested answers they can pick, then continue the SAME reply with their choice. Use ONLY when the request is genuinely ambiguous or misses information that would change the result (audience, city, format, length, budget, which option, tone…) and a sensible default does not exist. Do not ask about things you can reasonably assume, and never for confirmation of a clear request. Ask everything you need in ONE call (max 3 questions). Put the recommended option first and add " (مقترح)" to its label. Options: 2-4 short labels (≤ 6 words) with an optional one-line description. The user can always type a different answer. Write questions and options in the user\'s language.',
 {questions:{type:'array',minItems:1,maxItems:3,items:{type:'object',properties:{
   question:{type:'string',description:'The full question, ending with ?'},
   header:{type:'string',description:'Very short tag (≤ 3 words), e.g. "المدينة"'},
   options:{type:'array',minItems:2,maxItems:4,items:{type:'object',properties:{label:{type:'string'},description:{type:'string'}},required:['label']}},
   multi_select:{type:'boolean',description:'true if several options can be chosen together'}},required:['question','options']}}},['questions']);

let ASK=null;
function askClose(){$('#askPanel')?.remove();ASK=null;document.body.classList.remove('asking')}
toolFn.ask_user=async a=>{
  if(CUR&&++CUR.aq>2)throw Error('سألت المستخدم مرتين في هذا الرد بالفعل. كمّل بأفضل افتراض واذكره باختصار.');
  const qs=(Array.isArray(a.questions)?a.questions:[a]).slice(0,3).map(q=>({question:String(q.question||'').trim(),header:String(q.header||'').trim().slice(0,24),multi:!!q.multi_select,
    options:(Array.isArray(q.options)?q.options:[]).slice(0,4).map(o=>typeof o==='string'?{label:o}:{label:String(o?.label||'').trim(),description:String(o?.description||'').trim()}).filter(o=>o.label)})).filter(q=>q.question);
  if(!qs.length)throw Error('اكتب سؤالاً واحداً على الأقل مع اختيارات');
  if(ASK)askClose();
  return new Promise((resolve,reject)=>{
    const sig=ctrl?.signal,onAbort=()=>{askClose();reject(new DOMException('Stopped','AbortError'))};sig?.addEventListener('abort',onAbort,{once:true});
    const st={qs,i:0,ans:qs.map(()=>({sel:new Set(),other:''})),done:(res)=>{sig?.removeEventListener('abort',onAbort);askClose();
      const a0=CUR?.a;if(a0){(a0.asks=a0.asks||[]).push(...(res.answers||[{question:qs.map(q=>q.question).join(' / '),answer:'تركت الاختيار للمساعد'}]).map(x=>({q:x.question,a:x.answer})));save()}resolve(res)}};ASK=st;askPaint()})};

function askResult(st,skipped){
  if(skipped)return{skipped:true,note:'المستخدم ترك القرار لك: اختر الافتراض الأنسب، واذكره في سطر واحد، وكمّل الرد مباشرة.'};
  const answers=st.qs.map((q,i)=>{const x=st.ans[i],picked=[...x.sel].sort().map(k=>q.options[k].label.replace(/\s*\((مقترح|موصى به|Recommended)\)\s*$/i,''));
    return{question:q.question,answer:[...picked,...(x.other?[x.other]:[])].join('، ')||'(بدون إجابة — اختر الأنسب)'}});
  return{answers,note:'كمّل الرد الآن مباشرة بناءً على اختيارات المستخدم. لا تعِد السؤال ولا تكرر الاختيارات.'}}

function askPaint(){const st=ASK;if(!st)return;const q=st.qs[st.i],x=st.ans[st.i],n=st.qs.length,last=st.i===n-1;
  let el=$('#askPanel');if(!el){$('#tray').insertAdjacentHTML('beforebegin','<div id="askPanel" class="askp" role="dialog" aria-label="سؤال توضيحي"></div>');el=$('#askPanel');document.body.classList.add('asking')}
  const rec=o=>/\((مقترح|موصى به|Recommended)\)\s*$/i.test(o.label),clean=o=>esc(o.label.replace(/\s*\((مقترح|موصى به|Recommended)\)\s*$/i,''));
  el.innerHTML=`<div class="askh"><b class="i i-spark"></b><span>${q.header?esc(q.header):'سؤال قبل ما أكمل'}</span>${n>1?`<span class="askn">${st.i+1} من ${n}</span>`:''}<span class="sp"></span><button type="button" class="askskip" data-skip>تخطّي، اختار إنت</button></div>
   <div class="askq">${esc(q.question)}</div>${q.multi?'<div class="askm">تقدر تختار أكتر من إجابة</div>':''}
   <div class="asko" role="${q.multi?'group':'radiogroup'}">${q.options.map((o,k)=>`<button type="button" class="askopt${x.sel.has(k)?' on':''}" data-k="${k}" role="${q.multi?'checkbox':'radio'}" aria-checked="${x.sel.has(k)}"><span class="askk">${k+1}</span><span class="askt"><b>${clean(o)}${rec(o)?'<em>مقترح</em>':''}</b>${o.description?`<small>${esc(o.description)}</small>`:''}</span><span class="askc"></span></button>`).join('')}</div>
   <div class="askother"><input type="text" placeholder="أو اكتب إجابة تانية…" value="${esc(x.other)}" aria-label="إجابة أخرى"></div>
   <div class="askf">${st.i>0?'<button type="button" class="btn" data-back>رجوع</button>':''}<span class="sp"></span><button type="button" class="btn pri" data-next ${x.sel.size||x.other?'':'disabled'}>${last?'إرسال وكمّل':'التالي'}</button></div>`;
  const inp=el.querySelector('.askother input'),nextB=el.querySelector('[data-next]'),sync=()=>{nextB.disabled=!(x.sel.size||x.other.trim())};
  const next=()=>{if(!(x.sel.size||x.other.trim()))return;if(last)st.done(askResult(st));else{st.i++;askPaint()}};
  el.querySelectorAll('.askopt').forEach(b=>b.onclick=()=>{const k=+b.dataset.k;
    if(q.multi){x.sel.has(k)?x.sel.delete(k):x.sel.add(k);b.classList.toggle('on');b.setAttribute('aria-checked',x.sel.has(k));sync()}
    else{x.sel.clear();x.sel.add(k);x.other='';askPaint();setTimeout(next,180)}});
  inp.oninput=()=>{x.other=inp.value;if(!q.multi&&x.other.trim()&&x.sel.size){x.sel.clear();el.querySelectorAll('.askopt').forEach(b=>{b.classList.remove('on');b.setAttribute('aria-checked','false')})}sync()};
  inp.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();next()}};
  nextB.onclick=next;el.querySelector('[data-back]')?.addEventListener('click',()=>{st.i--;askPaint()});
  el.querySelector('[data-skip]').onclick=()=>st.done(askResult(st,true));
  el.classList.remove('in');void el.offsetWidth;el.classList.add('in');
  (el.querySelector('.askopt.on')||el.querySelector('.askopt'))?.focus({preventScroll:true});box.scrollTop=box.scrollHeight}

/* keyboard: 1-4 pick an option, Esc = let the assistant decide */
document.addEventListener('keydown',e=>{if(!ASK||e.target.closest?.('input,textarea'))return;
  const k=+e.key;if(k>=1&&k<=4){const b=$('#askPanel .askopt[data-k="'+(k-1)+'"]');if(b){e.preventDefault();b.click()}}
  else if(e.key==='Escape'){e.preventDefault();ASK.done(askResult(ASK,true))}});
/* typing in the main box while a question is open answers it, instead of stopping the reply */
{const inBox=$('#in'),go=$('#go'),take=()=>{const t=inBox.value.trim();if(!ASK||!t)return false;const st=ASK;st.ans[st.i].other=t;st.ans[st.i].sel.clear();inBox.value='';fit?.();
    if(st.i<st.qs.length-1){st.i++;askPaint()}else st.done(askResult(st));return true};
  inBox?.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&take()){e.preventDefault();e.stopImmediatePropagation()}},true);
  go?.addEventListener('click',e=>{if(take()){e.preventDefault();e.stopImmediatePropagation()}},true)}

/* always available (tiny schema), plus a rule in the system prompt */
{const _r=route;route=function(t,c){const o=_r(t,c);if(typeof lazyToolState!=='undefined'&&enabledToolIds().includes('ask_user'))lazyToolState.loaded.add('ask_user');if(CUR)CUR.aq=0;return o}}
{const _pr=paRules;paRules=function(){const s=_pr();if(!enabledToolIds().includes('ask_user'))return s;
  return s+'\n### الأسئلة التوضيحية\n- لو الطلب غامض أو ناقصه معلومة مهمة هتغيّر النتيجة، ومفيش افتراض معقول، اسأل بـ ask_user بدل ما تخمّن: كل الأسئلة في استدعاء واحد (حتى 3)، و2–4 اختيارات قصيرة، والمقترح أولاً.\n- ما تسألش لو الطلب واضح أو تقدر تفترض افتراض منطقي (اذكره في سطر). ما تكتبش السؤال في الرد كنص؛ استخدم الأداة.\n- بعد الإجابة كمّل الرد على طول.'}}
Object.assign(ACT,{ask_user:['i-check','سؤال توضيحي']});
Object.assign(PA_LAB,{ask_user:'سؤال توضيحي'});
