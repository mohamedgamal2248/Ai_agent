/* ===== v19: token economy panel ===== */
{const _s=send;send=async function(t,r){await _s(t,r);TK.o+=((chat()?.msgs.at(-1)?.content)||'').length/3};
const _o=setO;setO=function(){_o();const E=ECO(),k=n=>n>=1000?(n/1000).toFixed(1)+'k':Math.round(n),
 sw=(f,t,d)=>`<div class="toolcard"><div><b>${t}</b><small>${d}</small></div><button class="sw${E[f]?' on':''}" data-eco="${f}"></button></div>`;
 $('#to').insertAdjacentHTML('afterbegin',`<div class="acc open" id="eacc"><div class="acch"><b>توفير التوكن (توجيه ذكي)</b></div><div class="accb">
 <div class="note" id="estat">هذه الجلسة: ${TK.n} طلب · مُرسَل ≈ ${k(TK.i)} توكن · مُستلَم ≈ ${k(TK.o)} · وفّره التوجيه ≈ ${k(TK.s)} توكن (تقديري)</div>
 ${sw('search','بحث ويب ذكي','يبحث فقط عند الأسئلة الزمنية أو عند طلب مصدر؛ وإلا يترك للنموذج استدعاء الأداة عند الحاجة')}
 ${sw('tools','أدوات الملفات عند الحاجة','في وضع Coding: تُرسل الأدوات وقواعد الوكيل فقط للطلبات التنفيذية، وتُفعَّل تلقائياً لو ظهر كود طويل')}
 ${sw('skills','مهارات بالطلب (كشف تدريجي)','يرسل فهرساً مختصراً فقط، ويحمّل النموذج المهارة كاملة بأداة load_skill عند الحاجة')}
 ${sw('hist','AutoCompact 400K','نافذة مستهدفة 400,000 توكن لكل محادثة؛ يبدأ الضغط تلقائياً عند 80%، ويحتفظ بالملخص والمحادثة الأصلية محلياً. يلزم نموذج يدعم هذا الحجم.')}
 ${sw('cache','Prompt caching صريح','يضع علامات cache على الجزء الثابت لنماذج Claude/Gemini عبر OpenRouter؛ بقية النماذج تعتمد على التخزين التلقائي لثبات بداية الطلب')}
 <button class="btn" id="ereset" type="button">تصفير العدّاد</button></div></div>`);
 const a=$('#eacc');a.querySelector('.acch').onclick=()=>a.classList.toggle('open');
 a.querySelectorAll('[data-eco]').forEach(b=>b.onclick=()=>{E[b.dataset.eco]=!E[b.dataset.eco];b.classList.toggle('on',E[b.dataset.eco]);save()});
 $('#ereset').onclick=()=>{TK.i=TK.o=TK.s=TK.n=0;setO()}}}
