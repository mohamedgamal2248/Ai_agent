/* ===== v18: voice input (Web Speech + Whisper fallback) & read-aloud ===== */
(()=>{
const V=()=>S.voice||(S.voice={engine:'auto',lang:'auto',autoSend:false,autoRead:false,hands:false,rate:1,vAr:'',vEn:'',wUrl:'',wKey:'',wModel:''});
const SR=window.SpeechRecognition||window.webkitSpeechRecognition,TS=window.speechSynthesis;
const mic=$('#mic'),bar=$('#vbar'),inp=$('#in'),vtx=$('#vtx'),vl=$('#vlang'),LB={auto:'ع+EN','ar-EG':'ع','ar-SA':'ع','en-US':'EN'};
const canW=()=>!!(window.MediaRecorder&&navigator.mediaDevices?.getUserMedia);
let rec=null,eng='b',lang='auto',warned=false;
const ui=(on,t,c)=>{bar.hidden=!on;bar.className=c||'';mic.classList.toggle('on',!!on);if(t)vtx.textContent=t};
const setT=(b,a)=>{inp.value=b+(b&&a&&!/\s$/.test(b)?' ':'')+a;fit()};
const errT=x=>{x=String(x);toast(/not-allowed|NotAllowed|denied/i.test(x)?'إذن الميكروفون مرفوض — فعّله من إعدادات المتصفح':/audio-capture|NotFound/i.test(x)?'لا يوجد ميكروفون متاح':'تعذّر الإدخال الصوتي: '+x.slice(0,80))};
const fin=()=>{if(inp.value.trim()&&(V().autoSend||V().hands))send(inp.value)};
/* --- engine 1: browser recognition (instant, streaming) --- */
function startB(base){
  const r=new SR();r.lang=lang==='auto'?'ar-EG':lang;r.interimResults=true;r.continuous=!/Android/i.test(navigator.userAgent);
  let txt='',err='',cancel=false;const me={swap:false,stop:()=>r.stop(),cancel:()=>{cancel=true;r.abort()}};rec=me;
  r.onresult=e=>{txt=[...e.results].map(x=>x[0].transcript).join(' ').replace(/\s+/g,' ').trim();setT(base,txt)};
  r.onerror=e=>{err=e.error};
  r.onend=()=>{rec=null;if(me.swap)return begin(inp.value);ui(0);
    if(cancel){inp.value=base;fit();return}
    if((err==='network'||err==='service-not-allowed')&&!txt&&canW()){toast('التعرف الفوري غير متاح — التحويل إلى Whisper');return begin(base,'w')}
    if(err&&!/no-speech|aborted/.test(err))return errT(err);
    if(!txt)return toast('لم أسمع شيئاً');fin()};
  r.start()}
/* --- engine 2: Whisper (OpenAI-compatible /audio/transcriptions) with auto-stop on silence --- */
async function transcribe(blob,signal){
  const p=prov()||{},v=V(),u=base(v.wUrl||p.url),k=v.wKey||p.key,fd=new FormData(),
    model=v.wModel||(/groq/i.test(u)?'whisper-large-v3-turbo':'whisper-1'),ext=/mp4/.test(blob.type)?'m4a':/ogg/.test(blob.type)?'ogg':'webm';
  fd.append('file',new File([blob],'voice.'+ext,{type:blob.type}));fd.append('model',model);fd.append('response_format','json');fd.append('temperature','0');
  if(lang!=='auto')fd.append('language',lang.slice(0,2));
  fd.append('prompt',CODE()?'برمجة وتطوير: JavaScript, React, API, Python, HTML, CSS, function, bug, GitHub.':'محادثة بالعربية مع بعض الكلمات الإنجليزية. Arabic and English conversation.');
  const r=await fetch(u+'/audio/transcriptions',{method:'POST',headers:{Authorization:'Bearer '+k},body:fd,signal});
  if(!r.ok)throw Error(r.status+(r.status===404?' — المزوّد لا يدعم /audio/transcriptions، اضبط Whisper من الإعدادات':' '+(await r.text()).slice(0,80)));
  return((await r.json()).text||'').trim()}
async function startW(base){
  const st=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:1}});
  const mt=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus','audio/webm'].find(t=>MediaRecorder.isTypeSupported(t))||'',mr=new MediaRecorder(st,mt?{mimeType:mt}:undefined),
    ch=[],ac=new(window.AudioContext||window.webkitAudioContext)(),an=ac.createAnalyser(),buf=new Uint8Array(512);
  an.fftSize=512;ac.createMediaStreamSource(st).connect(an);
  let heard=false,last=0,fl=[],cancel=false,over=false;const t0=Date.now(),ctl=new AbortController();
  const me={swap:false,stop:()=>{if(!over){over=true;if(mr.state!=='inactive')mr.stop()}},cancel:()=>{cancel=true;ctl.abort();me.stop()}};rec=me;
  const tick=()=>{if(over)return;an.getByteTimeDomainData(buf);let s=0;for(const v of buf){const d=(v-128)/128;s+=d*d}
    const r=Math.sqrt(s/512),n=Date.now();bar.style.setProperty('--lv',Math.min(1,r*7));
    if(n-t0<400)fl.push(r);else if(r>Math.max(.025,fl.reduce((a,b)=>a+b,0)/(fl.length||1)*3)){heard=true;last=n}
    if((heard&&n-last>1700)||n-t0>120000)return me.stop();requestAnimationFrame(tick)};
  mr.ondataavailable=e=>e.data.size&&ch.push(e.data);
  mr.onstop=async()=>{st.getTracks().forEach(t=>t.stop());ac.close();
    if(cancel||!heard){rec=null;ui(0);if(!cancel)toast('لم أسمع شيئاً');return}
    ui(1,'جارٍ التحويل…','busy');
    try{const t=await transcribe(new Blob(ch,{type:mr.mimeType}),ctl.signal);rec=null;ui(0);if(t){setT(base,t);fin()}else toast('لم أفهم الكلام')}
    catch(e){rec=null;ui(0);if(e.name!=='AbortError')toast('فشل التحويل: '+String(e.message).slice(0,90))}};
  ui(1,'أستمع…','lv');mr.start(250);tick()}
async function begin(base,f){
  if(rec)return;stopSpeak();
  if(!(window.isSecureContext||location.protocol==='file:'))return toast('الميكروفون يحتاج HTTPS أو localhost');
  const v=V(),e=f||(v.engine==='whisper'?(canW()?'w':''):v.engine==='browser'?(SR?'b':''):(SR?'b':canW()?'w':''));
  if(!e)return toast('المتصفح لا يدعم الإدخال الصوتي — جرّب Chrome أو Safari');
  eng=e;lang=v.lang||'auto';if(e==='b'&&lang==='auto')lang='ar-EG';vl.textContent=LB[lang];ui(1,'أستمع…');
  try{e==='b'?startB(base):await startW(base)}catch(x){rec=null;ui(0);errT(x.name||x.message)}}
mic.onclick=()=>rec?rec.stop():begin(inp.value);
$('#vx').onclick=()=>rec&&rec.cancel();
vl.onclick=()=>{const L=eng==='w'?['auto','ar-EG','en-US']:['ar-EG','en-US'];lang=L[(L.indexOf(lang)+1)%L.length];V().lang=lang;save();vl.textContent=LB[lang];
  toast({auto:'تلقائي: عربي + English','ar-EG':'عربي','en-US':'English'}[lang]);if(rec&&eng==='b'){rec.swap=true;rec.stop()}};
/* --- read aloud: markdown-clean, sentence chunks, per-language voice --- */
const TT={id:0,btn:null};
const clean=t=>String(t||'').replace(/```[\s\S]*?```/g,' ').replace(/`([^`]*)`/g,'$1').replace(/!\[[^\]]*\]\([^)]*\)/g,'').replace(/\[([^\]]*)\]\([^)]*\)/g,'$1').replace(/https?:\/\/\S+/g,'')
  .replace(/^\s*\|?[-:| ]{3,}\|?\s*$/gm,'').replace(/\|/g,'، ').replace(/^#{1,6}\s*/gm,'').replace(/^\s*[-*+]\s+/gm,'').replace(/^\s*\d+[.)]\s+/gm,'').replace(/[*_~>#]+/g,'')
  .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F\u0640]/gu,'');
const segs=t=>{const o=[],re=/[A-Za-z][A-Za-z0-9'’_.\-]*(?:\s+[A-Za-z0-9][A-Za-z0-9'’_.\-]*)*/g,push=(s,l)=>{s=s.trim();if(/[\p{L}\p{N}]/u.test(s))o.push({s,l})};let i=0,m;
  while(m=re.exec(t)){if(m[0].length<6&&!/\s/.test(m[0]))continue;push(t.slice(i,m.index),'ar');push(m[0],'en');i=m.index+m[0].length}push(t.slice(i),'ar');
  if(!/[\u0600-\u06FF]/.test(t))return[{s:t.trim(),l:'en'}];return o};
const chunks=t=>{const ps=t.match(/[^.!?؟؛،,\n]+[.!?؟؛،,]*/g)||[],cs=[];let c='';for(const p of ps){if((c+p).length>170&&c){cs.push(c);c=''}c+=p}if(c.trim())cs.push(c);return cs.flatMap(segs)};
const sc=(a,l)=>(/google|natural|neural|online|enhanced|premium/i.test(a.name)?4:0)+(l==='ar'&&/-eg|-sa/i.test(a.lang)?2:0)+(l==='en'&&/en-us|en-gb/i.test(a.lang)?2:0)+(a.localService?0:1);
const pick=l=>{const vs=TS.getVoices(),w=V()[l==='ar'?'vAr':'vEn'];return vs.find(a=>a.voiceURI===w)||vs.filter(a=>a.lang.toLowerCase().startsWith(l)).sort((a,b)=>sc(b,l)-sc(a,l))[0]};
function stopSpeak(){TT.id++;if(TS)TS.cancel();TT.btn?.classList.remove('on');TT.btn=null}
function speak(text,btn){
  if(!TS)return toast('القراءة الصوتية غير مدعومة في هذا المتصفح');stopSpeak();
  const it=chunks(clean(text));if(!it.length)return;const id=++TT.id;TT.btn=btn;btn?.classList.add('on');let i=0;
  const end=()=>{if(id!==TT.id)return;stopSpeak();if(V().hands)begin(inp.value)};
  const next=()=>{if(id!==TT.id)return;if(i>=it.length)return end();const x=it[i++],u=new SpeechSynthesisUtterance(x.s),v=pick(x.l);
    if(!v&&x.l==='ar'&&!warned){warned=true;toast('لا يوجد صوت عربي على الجهاز — ثبّته من إعدادات النظام')}
    u.voice=v||null;u.lang=v?.lang||(x.l==='ar'?'ar-SA':'en-US');u.rate=+V().rate||1;u.onend=next;u.onerror=e=>{if(!/interrupted|canceled/.test(e.error))next()};TS.speak(u)};
  setTimeout(next,60)}
msgs.addEventListener('click',e=>{const b=e.target.closest('[data-act=speak]');if(!b)return;if(b.classList.contains('on'))return stopSpeak();
  const i=[...msgs.children].indexOf(b.closest('.m'));speak(chat()?.msgs?.[i]?.content,b)});
/* --- auto-read after reply --- */
const _send=send;send=async function(t,redo){stopSpeak();const n0=chat()?.msgs.length||0;await _send(t,redo);
  const c=chat(),m=c?.msgs.at(-1);if(m&&m.role==='assistant'&&m.content&&(c.msgs.length>n0||redo)&&(V().autoRead||V().hands)&&!/^تعذّر الاتصال/.test(m.content))speak(m.content,msgs.lastElementChild?.querySelector('[data-act=speak]'))};
/* --- settings (inside the Tools tab) --- */
const _setO=setO;setO=function(){_setO();const v=V(),vo=TS?TS.getVoices():[],
  opt=(a,c)=>a.map(([x,y])=>`<option value="${esc(x)}"${x==c?' selected':''}>${esc(y)}</option>`).join(''),
  vs=l=>opt([['','تلقائي (الأفضل)'],...vo.filter(x=>x.lang.toLowerCase().startsWith(l)).map(x=>[x.voiceURI,x.name+' · '+x.lang])],v[l==='ar'?'vAr':'vEn']),
  sw=(k,t,d)=>`<div class="toolcard"><div><b>${t}</b><small>${d}</small></div><button class="sw${v[k]?' on':''}" data-vb="${k}"></button></div>`;
  $('#to').insertAdjacentHTML('afterbegin',`<div class="acc open" id="vacc"><div class="acch"><b>الصوت: إدخال وقراءة</b></div><div class="accb">
  <label>محرّك التعرّف على الكلام<select data-vk="engine">${opt([['auto','تلقائي — فوري ثم Whisper عند الحاجة'],['browser','المتصفح (فوري ومجاني)'],['whisper','Whisper عبر المزوّد (الأدق عربي + English)']],v.engine)}</select></label>
  <label>لغة الكلام<select data-vk="lang">${opt([['auto','تلقائي عربي + English (Whisper)'],['ar-EG','عربي (مصر)'],['ar-SA','عربي (السعودية)'],['en-US','English']],v.lang)}</select></label>
  ${sw('autoSend','إرسال تلقائي','يُرسل الرسالة فور انتهاء الكلام')}${sw('autoRead','قراءة الرد تلقائياً','ينطق الرد بعد اكتماله')}${sw('hands','محادثة صوتية متواصلة','يستمع ← يرسل ← يقرأ الرد ← يستمع من جديد')}
  <label>سرعة القراءة<select data-vk="rate">${opt([[.8,'0.8×'],[.9,'0.9×'],[1,'1×'],[1.1,'1.1×'],[1.25,'1.25×'],[1.5,'1.5×']],v.rate)}</select></label>
  <label>الصوت العربي<select data-vk="vAr">${vs('ar')}</select></label><label>الصوت الإنجليزي<select data-vk="vEn">${vs('en')}</select></label>
  <button class="btn" id="vtest" type="button">تجربة الصوت</button>
  <div class="note">إعدادات Whisper (اختيارية): اتركها فارغة لاستخدام المزوّد الحالي. للحصول على أسرع نتيجة استخدم Groq بنموذج whisper-large-v3-turbo.</div>
  <label>Whisper Base URL<input type="text" data-vk="wUrl" value="${esc(v.wUrl)}" placeholder="https://api.groq.com/openai/v1"></label>
  <label>Whisper API Key<input type="password" data-vk="wKey" value="${esc(v.wKey)}" placeholder="افتراضي: مفتاح المزوّد الحالي"></label>
  <label>Whisper Model<input type="text" data-vk="wModel" value="${esc(v.wModel)}" placeholder="whisper-1"></label>
  <div class="note">الميكروفون يعمل على localhost أو أي رابط HTTPS، ولا يعمل على http عادي (مثل عنوان IP داخل الشبكة).</div></div></div>`);
  const a=$('#vacc');a.querySelector('.acch').onclick=()=>a.classList.toggle('open');
  a.querySelectorAll('[data-vk]').forEach(el=>el.onchange=()=>{v[el.dataset.vk]=el.dataset.vk==='rate'?+el.value:el.value.trim();save();toast('تم الحفظ')});
  a.querySelectorAll('[data-vb]').forEach(b=>b.onclick=()=>{v[b.dataset.vb]=!v[b.dataset.vb];b.classList.toggle('on',v[b.dataset.vb]);save()});
  $('#vtest').onclick=()=>speak('مرحباً، هذا اختبار الصوت. This is a voice test.')};
if(TS)TS.onvoiceschanged=()=>{};
})();
