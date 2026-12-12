/* ---------- robust local clipboard ---------- */
async function copyLocal(text){
  text=String(text??'');
  try{
    if(navigator.clipboard && window.isSecureContext){await navigator.clipboard.writeText(text);return true}
  }catch{}
  const ta=document.createElement('textarea');
  ta.value=text;ta.setAttribute('readonly','');ta.style.cssText='position:fixed;opacity:0;pointer-events:none;inset:0;z-index:-1';
  document.body.appendChild(ta);ta.focus();ta.select();ta.setSelectionRange(0,ta.value.length);
  let ok=false;try{ok=document.execCommand('copy')}catch{}
  ta.remove();return ok;
}
function logDiag(type,msg,data){
  S.diagnostics.unshift({ts:new Date().toISOString(),type,msg,data:data||null});
  S.diagnostics=S.diagnostics.slice(0,100);save();
}
/* ---------- markdown ---------- */
function inl(s){s=esc(s).replace(/`([^`]+)`/g,'<code>$1</code>').replace(/!\[([^\]]*)\]\((https?:[^)\s]+)\)/g,(_,alt,u)=>remoteImg(u,alt)).replace(/\*\*([^*]+)\*\*/g,'<b>$1</b>').replace(/__([^_]+)__/g,'<b>$1</b>').replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g,'<a href="$2" target="_blank" rel="noopener">$1</a>');return s.replace(/\*/g,'')}
/* Remote images in model output are not fetched until the user asks: loading one tells that server your IP and when you read the chat. */
function remoteImg(u,alt){let host='';try{host=new URL(u.replace(/&amp;/g,'&')).host}catch{return alt}
 return '<span class="rimg" data-src="'+u+'" data-alt="'+alt+'"><button type="button" data-act="loadimg"><span>عرض صورة من '+esc(host)+'</span></button></span>'}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act=loadimg]');if(!b)return;const w=b.parentElement,src=w.dataset.src;if(!/^https?:/i.test(src))return;
 const im=document.createElement('img');im.src=src;im.alt=w.dataset.alt||'';im.referrerPolicy='no-referrer';im.loading='lazy';im.onerror=()=>{w.textContent='تعذّر تحميل الصورة'};w.replaceChildren(im)});
/* Second line of defence: md() escapes its input, and the result also goes through DOMPurify with remote images removed. */
const PURIFY_CFG={ADD_ATTR:['target'],FORBID_TAGS:['style','form','input','textarea','select','iframe','object','embed','svg','math'],FORBID_ATTR:['style','srcset']};
if(window.DOMPurify){DOMPurify.addHook('afterSanitizeAttributes',n=>{
 if(n.tagName==='IMG'){const src=n.getAttribute('src')||'';if(!/^(data:image\/|blob:)/i.test(src))n.remove()}
 if(n.tagName==='A'){const h=n.getAttribute('href')||'';if(!/^(https?:|mailto:|#)/i.test(h))n.removeAttribute('href');n.setAttribute('rel','noopener noreferrer')}})}
function sanitizeHTML(h){return window.DOMPurify?DOMPurify.sanitize(h,PURIFY_CFG):h}
function md(src){return sanitizeHTML(mdRaw(src))}
function mdRaw(src){
  const L=(src||'').split('\n'),o=[];let i=0;const cells=l=>l.trim().replace(/^\||\|$/g,'').split('|').map(x=>inl(x.trim()));
  while(i<L.length){const l=L[i];
if(/^\s*```/.test(l)){let info=l.trim().slice(3).trim().split(/\s+/),lang=(info[0]||'').toLowerCase(),fn=info.slice(1).join(' ').replace(/^(title|file)=/,'').replace(/^["']|["']$/g,''),b=[];if(lang.includes(':')){const q=lang.split(':');lang=q[0];fn=fn||q.slice(1).join(':')}i++;while(i<L.length&&!/^\s*```/.test(L[i]))b.push(L[i++]);i++;o.push(codeBlock(lang,fn,b.join('\n')));continue}
    if(/^\s*\|.*\|\s*$/.test(l)&&i+1<L.length&&/^\s*\|?\s*:?-{2,}/.test(L[i+1])){const h=cells(l);i+=2;const r=[];while(i<L.length&&/^\s*\|.*\|\s*$/.test(L[i]))r.push(cells(L[i++]));o.push('<div class="tw"><table><thead><tr>'+h.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+r.map(c=>'<tr>'+c.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>');continue}
    let m=l.match(/^(#{1,4})\s+(.*)/);if(m){o.push('<h'+m[1].length+'>'+inl(m[2])+'</h'+m[1].length+'>');i++;continue}
    if(/^\s*(---+|___+)\s*$/.test(l)){o.push('<hr>');i++;continue}
    if(/^>\s?/.test(l)){const b=[];while(i<L.length&&/^>\s?/.test(L[i]))b.push(inl(L[i++].replace(/^>\s?/,'')));o.push('<blockquote>'+b.join('<br>')+'</blockquote>');continue}
    m=l.match(/^\s*([-•]|\d+[.)])\s+/);if(m){const ord=/\d/.test(m[1]),b=[];while(i<L.length&&(m=L[i].match(/^\s*([-•]|\d+[.)])\s+(.*)/))&&/\d/.test(m[1])===ord){b.push('<li>'+inl(m[2])+'</li>');i++}o.push((ord?'<ol>':'<ul>')+b.join('')+(ord?'</ol>':'</ul>'));continue}
    if(!l.trim()){i++;continue}
    const b=[];while(i<L.length&&L[i].trim()&&!/^(\s*```|#{1,4}\s|>|\s*([-•]|\d+[.)])\s|\s*\|.*\|)/.test(L[i]))b.push(inl(L[i++]));if(!b.length)b.push(inl(L[i++]));o.push('<p>'+b.join('<br>')+'</p>');
  }return o.join('')
}
function codeBlock(lang,fn,code){
  const html=/^(html?|xhtml)$/.test(lang)||/\.html?$/i.test(fn)||(!lang&&/^\s*<(!doctype html|html)/i.test(code));
  return '<div class="cb"><div class="cbh"><span class="cbl"><b class="i i-code"></b><span>'+esc(lang||'code')+'</span>'+(fn?'<em>'+esc(fn)+'</em>':'')+'</span><span class="cba">'+(html?'<button type="button" data-cb="preview"><b class="i i-eye"></b><span>معاينة</span></button>':'')+'<button type="button" data-cb="copy"><b class="i i-copy"></b><span>نسخ</span></button></span></div><pre><code>'+esc(code)+'</code></pre></div>';
}
/* ---------- UI ---------- */
const msgs=$('#msgs'),box=$('#chat'),SUGG={
  chat:['اعمل لي ملف PDF فيه خطة مذاكرة أسبوعية','ذكّرني أشرب مية بعد ساعة','الطقس في القاهرة النهارده وبكرة','اعمل جدول Excel لمصاريف الشهر'],
  code:['ابنِ صفحة هبوط عصرية بـ HTML وCSS في ملف واحد','اكتب لعبة الثعبان (Snake) بـ HTML وJavaScript','اكتب سكربت Python يعيد تسمية ملفات مجلد دفعة واحدة','اشرح الفرق بين Promise وasync/await مع أمثلة']
};
function bubble(m){
  const d=document.createElement('div');d.className='m '+(m.role==='user'?'u':'a');
  if(m.role==='user'){
    d.innerHTML='<div class="fs"></div><div class="bub"></div><div class="umeta"><button class="copyu" data-act="copy" aria-label="نسخ" title="نسخ"><span class="copyico"></span></button></div>';
    const fs=d.firstChild;
    (m.files||[]).forEach(f=>{if(f.type==='image'&&f.data){const im=document.createElement('img');im.src=f.data;fs.append(im)}else{const s=document.createElement('span');s.className='fc';s.textContent=f.name;fs.append(s)}});
    if(!fs.children.length)fs.remove();
    if(m.content)d.querySelector('.bub').textContent=m.content;else d.querySelector('.bub').remove();
  }else{
    d.innerHTML='<div class="tchips" style="display:'+(m.todos?.length?'none':'none')+'">'+(m.tools?.length&&!m.acts?.length?[...new Map(m.tools.map(t=>[t.name,t])).values()].map(t=>'<span class="tchip'+(t.ok?'':' bad')+'"><b class="i '+(t.ok?'i-check':'i-x')+'"></b>'+esc(toolLabel(t.name))+'</span>').join(''):'')+'</div>'+planHTML(m)+(m.todos?.length?todoHTML(m.todos,null,false,m):'')+(m.asks?.length?askSum(m):'')+(m.acts?.length?'<div class=\"acthost\">'+m.acts.map((r,i)=>actHTML(r,'s'+i,true)).join('')+'</div>':'')+'<div class=\"bub\"></div>'+(m.cp?rvCard(m):'')+'<div class="acts"><button data-act="copy" aria-label="نسخ" title="نسخ"><span class="copyico"></span></button><button data-act="speak" aria-label="قراءة الرد" title="قراءة الرد"></button><button data-act="redo" aria-label="إعادة" title="إعادة"></button>'+(m.reqs?.length?'<button data-act="usage" aria-label="الاستهلاك" title="الاستهلاك"></button>':'')+'</div>';
    const row=sourceRow(m.sources,m.searchNote);if(row)d.querySelector('.bub').after(row);
  }
  return d
}
function extractSources(text){
  const t=String(text||'').replace(/```[\s\S]*?```/g,' ').replace(/`[^`]*`/g,' ');
  const out=[],seen=new Set();
  const add=(url,title)=>{const d=domainOf(url);if(!d||seen.has(d))return;seen.add(d);out.push({title:title||d,url,query:''})};
  for(const m of t.matchAll(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g))add(m[2],m[1]);
  for(const m of t.matchAll(/https?:\/\/[^\s)\]>"'،؛]+/g))add(m[0].replace(/[.,;:!؟]+$/,''));
  for(const m of t.matchAll(/(?<![@\w.\/-])((?:[a-z0-9-]+\.)+(?:com|org|net|io|ai|gov|edu|co|info|app|dev|xyz|me|tv|eg|sa|ae|uk|us))(?![\w-])(\/[^\s)\]،]*)?/gi))add('https://'+m[1].toLowerCase()+(m[2]||''));
  return out.slice(0,12);
}
function sourceRow(sources,note){
  if(!sources?.length){
    if(!note)return null;
    const r=document.createElement('div');r.className='srcrow';
    const l=document.createElement('span');l.className='sourcelabel';l.textContent=note;r.append(l);return r;
  }
  const groups={};
  sources.forEach(s=>{const dom=domainOf(s.url)||'source';(groups[dom]||(groups[dom]=[])).push(s)});
  const ents=Object.entries(groups),row=document.createElement('div');row.className='srcrow';
  const stack=document.createElement('div');stack.className='srcstack';
  ents.slice(0,5).forEach(([dom,items])=>{
    const b=document.createElement('button');b.type='button';b.className='sorb';b.title=dom;
    const fav=faviconFor(items[0].url),L=esc((dom[0]||'S').toUpperCase());
    b.innerHTML=(fav?`<img src="${esc(fav)}" alt="" loading="lazy" onerror="this.remove()">`:'')+`<span class="sl">${L}</span>`;
    b.onclick=e=>{e.stopPropagation();openSourcePop(b,dom,items)};
    stack.append(b);
  });
  if(ents.length>5){const more=document.createElement('button');more.type='button';more.className='sorb more';more.textContent='+'+(ents.length-5);more.onclick=e=>{e.stopPropagation();openSourcePop(more,'المصادر',sources.map(x=>({...x,title:x.title||domainOf(x.url)})))};stack.append(more)}
  const lb=document.createElement('span');lb.className='sourcelabel';lb.textContent='المصادر ('+sources.length+')';
  row.append(stack,lb);return row;
}
function closeSourcePop(){document.querySelector('.sourcepop')?.remove()}
function openSourcePop(anchor,domain,items){
  closeSourcePop();
  const p=document.createElement('div');p.className='sourcepop';
  const fav=faviconFor(items[0]?.url||'');
  p.innerHTML=`<div class="sphead">${fav?`<img src="${esc(fav)}" alt="">`:''}<div><b>${esc(domain)}</b><div class="spdomain">${esc(domain)}</div></div></div>`;
  items.forEach(s=>{
    const a=document.createElement('a');a.href=s.url;a.target='_blank';a.rel='noopener';
    a.innerHTML=`<div class="sptitle">${esc(s.title||domain)}</div><div class="spurl">${esc(s.url)}</div>`;
    p.append(a)
  });
  document.body.append(p);
  const r=anchor.getBoundingClientRect(),w=p.offsetWidth,h=p.offsetHeight;
  let left=Math.min(innerWidth-w-10,Math.max(10,r.left+r.width/2-w/2));
  let top=r.bottom+8;if(top+h>innerHeight-10)top=Math.max(10,r.top-h-8);
  p.style.left=left+'px';p.style.top=top+'px';
}
document.addEventListener('click',e=>{if(!e.target.closest('.sourcepop')&&!e.target.closest('.sourceorb'))closeSourcePop()});
window.addEventListener('resize',closeSourcePop);
const homeExtra=()=>{const p=prov();return p&&p.model?'':'<button class="cta" onclick="openSet()">اضبط المزوّد والنموذج للبدء</button>'};
function draw(){
  const c=chat();applyMode();msgs.innerHTML='';
  if(!c||!c.msgs.length){
    const code=CODE();
    msgs.innerHTML='<div class="empty"><span class="logo xl"><b></b><b></b><b></b></span><h1><span>'+greet()+'،</span> <span>'+(code?'ماذا نبني اليوم؟':'كيف أقدر أساعدك اليوم؟')+'</span></h1>'+homeExtra()+'<div class="sg">'+SUGG[CODE()?'code':'chat'].map(s=>'<button><span>'+s+'</span><b class="i i-arrow"></b></button>').join('')+'</div></div>';
    msgs.querySelectorAll('.sg button').forEach(b=>b.onclick=()=>send(b.textContent));
  }
  else c.msgs.forEach(m=>{const d=bubble(m);msgs.append(d);if(m.role!=='user')d.querySelector('.bub').innerHTML=md(m.content)});
  list();head();contextRefresh();$('#effort').value=smartCfg().effort
}
function normSearch(s=''){
  return String(s).toLowerCase()
    .normalize('NFKD')
    .replace(/[\u064B-\u065F\u0670]/g,'')
    .replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي')
    .replace(/[^\p{L}\p{N}]+/gu,' ')
    .trim();
}
function chatSearchScore(c,q){
  if(!q)return 1;
  const nq=normSearch(q),tokens=nq.split(/\s+/).filter(Boolean);
  const title=normSearch(c.title||'');
  const body=normSearch((c.msgs||[]).map(m=>m.content||'').join(' '));
  let score=0;
  if(title===nq)score+=100;
  if(title.startsWith(nq))score+=60;
  if(title.includes(nq))score+=40;
  if(body.includes(nq))score+=20;
  for(const t of tokens){
    if(title.includes(t))score+=10;
    if(body.includes(t))score+=3;
  }
  return score;
}
function highlightTitle(title,q){
  if(!q)return esc(title);
  const nq=normSearch(q),tokens=nq.split(/\s+/).filter(Boolean);
  let safe=esc(title);
  for(const t of tokens){
    if(t.length<2)continue;
    try{
      const re=new RegExp('('+t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+')','ig');
      safe=safe.replace(re,'<mark>$1</mark>');
    }catch{}
  }
  return safe;
}
function list(){
  const host=$('#list');host.innerHTML='';
  const q=(S.ui?.chatQuery||'').trim();
  const ranked=S.chats
    .map((c,i)=>({c,score:chatSearchScore(c,q),idx:i}))
    .filter(x=>!q||x.score>0)
    .sort((a,b)=>q?(b.score-a.score||a.idx-b.idx):a.idx-b.idx);
  if(!ranked.length){
    host.innerHTML='<div class="chat-search-empty">لا توجد محادثات مطابقة</div>';
    return;
  }
  ranked.forEach(({c})=>{
    const d=document.createElement('div');d.className='ci'+(c.id===S.cur?' on':'');
    d.innerHTML='<span class="cit">'+'<span>'+highlightTitle(c.title,q)+'</span></span><i title="حذف">✕</i>';
    d.onclick=e=>{
      if(e.target.tagName==='I'){
        S.chats=S.chats.filter(x=>x.id!==c.id);
        if(S.cur===c.id)S.cur=S.chats[0]?.id||null;
      }else{S.cur=c.id;closeSb()}
      save();draw()
    };
    host.append(d);
  })
}
function head(){const p=prov();$('#mt').textContent=p&&p.model?p.model:'اختر نموذجاً';$('#dt').className='dot'+(p&&p.model?' ok':'')}
const near=()=>box.scrollHeight-box.scrollTop-box.clientHeight<120,closeSb=()=>{$('#sb').classList.remove('on');$('#bd').classList.remove('on')};
$('#mn').onclick=()=>{$('#sb').classList.add('on');$('#bd').classList.add('on')};$('#sx').onclick=closeSb;$('#bd').onclick=closeSb;
function bindChatSearch(){
  const q=$('#chatq');if(!q)return;
  q.value=S.ui?.chatQuery||'';
  q.oninput=e=>{S.ui.chatQuery=e.target.value;save();list()};
  q.onsearch=e=>{S.ui.chatQuery=e.target.value;save();list()};
}
/* ===== Smart commands, local document retrieval and bounded browser jobs ===== */
const SMART_COMMANDS=['compact','context','rewind','plan','review'];
const smartCfg=()=>S.smart||(S.smart={commands:{review:'راجع الكود الحالي: الأخطاء والأمان والأداء ثم اقترح تحسينات عملية.'},effort:'off',jobs:[]});
const smartStore='smart_documents';
async function docStore(mode='readonly'){const db=await openDB();return db.transaction(smartStore,mode).objectStore(smartStore)}
async function docsAll(){try{const st=await docStore();return await new Promise((ok,fail)=>{const r=st.getAll();r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)})}catch{return []}}
async function docsPut(doc){const st=await docStore('readwrite');return new Promise((ok,fail)=>{const r=st.put(doc);r.onsuccess=ok;r.onerror=()=>fail(r.error)})}
async function docsDel(id){const st=await docStore('readwrite');return new Promise((ok,fail)=>{const r=st.delete(id);r.onsuccess=ok;r.onerror=()=>fail(r.error)})}
function docChunks(raw){const t=String(raw).replace(/\s+/g,' ').trim(),out=[];for(let i=0;i<t.length&&out.length<600;i+=1250)out.push(t.slice(i,i+1550));return out}
function rankDocs(question,docs){const terms=(question.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu)||[]).filter(x=>x.length>2);return docs.flatMap(d=>(d.chunks||[]).map((v,i)=>({name:d.name,idx:i,text:v,score:terms.reduce((n,w)=>n+(v.toLowerCase().includes(w)?1:0),0)}))).filter(x=>x.score>0).sort((a,b)=>b.score-a.score).slice(0,5)}
async function pdfText(file){if(!window.pdfjsLib){await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='/vendor/pdfjs/pdf.min.js';script.onload=resolve;script.onerror=reject;document.head.append(script)})}pdfjsLib.GlobalWorkerOptions.workerSrc='/vendor/pdfjs/pdf.worker.min.js';const pdf=await pdfjsLib.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise;let text='';for(let n=1;n<=Math.min(pdf.numPages,200);n++){const page=await pdf.getPage(n),c=await page.getTextContent();text+='\n[صفحة '+n+'] '+c.items.map(x=>x.str).join(' ');if(text.length>750000)break}return text}
async function addDocument(f){if(f.size>18*1024*1024)throw Error('الملف أكبر من 18MB');const body=/\.pdf$/i.test(f.name)||f.type==='application/pdf'?await pdfText(f):await f.text();if(!body.trim())throw Error('لا يوجد نص قابل للاستخراج (PDF مصور قد يحتاج OCR)');const d={id:uid(),name:f.name,created:Date.now(),chunks:docChunks(body),length:body.length};await docsPut(d);return d}
function smartPanel(html){if(!ov.classList.contains('on')){openSet();openSettingsTab('o')}const p=$('#smartPanel');p.innerHTML=html;p.hidden=false}
function contextSize(){const c=chat();if(!c)return 0;const cut=Math.max(0,Math.min(c.cut||0,c.msgs.length));return c.msgs.slice(cut).reduce((n,m)=>n+compactCost(m),0)+compactTokens(c.compactSummary||'')}
function contextRefresh(){const n=contextSize(),e=$('#ctxMini');if(e)e.textContent=(n/1000).toFixed(1)+'K / '+Math.round(autoContextTokens()/1000)+'K';return n}
function smartInfo(){const c=chat(),n=contextRefresh(),L=autoContextTokens(),pct=(n/L*100).toFixed(1);smartPanel('<div class="smartTitle">استهلاك السياق — تقديري</div><div class="contextTrack"><i style="width:'+Math.min(100,n/L*100)+'%"></i></div><p>'+n.toLocaleString('ar-EG')+' / '+L.toLocaleString('ar-EG')+' توكن ('+esc(ctxModel()||'النموذج')+') · '+pct+'% · الرسائل الأصلية '+(c?.msgs.length||0)+' · دورات الضغط '+(c?.compactCount||0)+'</p><small>هذا تقدير لحجم السجل وليس قيمة عداد التوكن لدى المزوّد؛ يبدأ AutoCompact تلقائياً حول '+Math.round(L*.8/1000)+'K.</small><button class="miniAction" id="smartClose">إغلاق</button>');$('#smartClose').onclick=()=>$('#smartPanel').hidden=true}
async function doCompact(){const c=chat();if(!c||c.msgs.length<3){toast('لا توجد رسائل كافية للضغط');return}const end=Math.max(0,c.msgs.length-8);if(end<1){toast('نحتفظ بالرسائل الحديثة');return}c.compactSummary=compactDigest(c.msgs.slice(c.cut||0,end),c.compactSummary||'');c.cut=end;c.compactAt=Date.now();c.compactCount=(c.compactCount||0)+1;save();smartInfo();toast('تم ضغط السياق المُرسل؛ التاريخ الأصلي محفوظ')}
function doRewind(){const c=chat();if(!c?.msgs?.length){toast('لا توجد محادثة للتراجع');return}if(ctrl){toast('أوقف الرد أولاً');return}let i=c.msgs.length-1;while(i>=0&&c.msgs[i].role!=='user')i--;if(i<0)return;const msg=c.msgs[i];if(!confirm('العودة إلى ما قبل آخر طلب؟ سيتم حذف آخر دورة من سجل المحادثة.'))return; c.msgs.splice(i);c.cut=Math.min(c.cut||0,c.msgs.length);save();draw();$('#in').value=msg.content||'';fit();toast('تمت العودة إلى آخر نقطة مستخدم')}
function smartCommandList(){const cfg=smartCfg(),names=[...new Set([...SMART_COMMANDS,...Object.keys(cfg.commands)])];smartPanel('<div class="smartTitle">الأوامر السريعة <button class="miniAction" id="addCmd">+ أمر مخصص</button></div>'+names.map(n=>'<button class="smartCmd" data-cmd="'+esc(n)+'"><b>/'+esc(n)+'</b><span>'+esc(({compact:'ضغط سياق المحادثة',context:'عرض التوكن والسياق',rewind:'العودة لآخر رسالة مستخدم',plan:'تخطيط المهمة قبل التنفيذ',review:'مراجعة الكود'}[n]||'أمر مخصص'))+'</span></button>').join(''));document.querySelectorAll('[data-cmd]').forEach(b=>b.onclick=()=>{$('#smartPanel').hidden=true;chooseSlashCommand(b.dataset.cmd)});$('#addCmd').onclick=()=>{const name=prompt('اسم الأمر بالإنجليزية بدون / (حروف وأرقام وشرطة سفلية)');if(!name||!/^[a-z][a-z0-9_]{1,30}$/i.test(name)||SMART_COMMANDS.includes(name))return toast('اسم غير صالح أو محجوز');const promptText=prompt('تعليمات هذا الأمر');if(!promptText)return;cfg.commands[name]=promptText;save();smartCommandList()}}
async function smartDocs(){const docs=await docsAll();smartPanel('<div class="smartTitle">مكتبة PDF / RAG محلية <button id="smartUpload" class="miniAction">+ إضافة PDF / نص</button></div><small>تُحفظ النصوص في IndexedDB على هذا المتصفح؛ البحث بالكلمات المفتاحية محلي، دون embeddings أو إرسال المكتبة كاملة.</small>'+docs.map(d=>'<div class="docLine">▤ '+esc(d.name)+' · '+d.chunks.length+' مقطع <button data-del-doc="'+esc(d.id)+'" class="miniAction">حذف</button></div>').join('')+'<button id="smartClose" class="miniAction">إغلاق</button>');$('#smartUpload').onclick=()=>{const x=document.createElement('input');x.type='file';x.accept='.pdf,.txt,.md,.csv,application/pdf';x.multiple=true;x.onchange=async()=>{for(const f of x.files){try{await addDocument(f);toast('تمت فهرسة '+f.name)}catch(e){toast(e.message)}}smartDocs()};x.click()};document.querySelectorAll('[data-del-doc]').forEach(b=>b.onclick=async()=>{await docsDel(b.dataset.delDoc);smartDocs()});$('#smartClose').onclick=()=>$('#smartPanel').hidden=true}
function smartJobs(){const jobs=smartCfg().jobs;smartPanel('<div class="smartTitle">المهام المحلية</div><small>تعمل فقط ما دامت الصفحة مفتوحة. الإشعارات تتطلب إذن المتصفح؛ ليست مهام خادم مستقلة.</small>'+jobs.slice(-8).reverse().map(j=>'<div class="docLine">'+esc(j.title)+' — '+esc(j.status)+'</div>').join('')+'<button id="addJob" class="miniAction">+ تذكير مؤقت</button>');$('#addJob').onclick=()=>{const title=prompt('نص التذكير'),mins=Number(prompt('بعد كم دقيقة؟','10'));if(!title||!Number.isFinite(mins)||mins<1||mins>120)return;const job={id:uid(),title,status:'مجدول محليًا',due:Date.now()+mins*60000};jobs.push(job);save();if(Notification.permission==='default')Notification.requestPermission();toast('التذكير يعمل أثناء فتح هذه الصفحة');smartJobs()}}
setInterval(()=>{for(const j of smartCfg().jobs||[])if(j.status==='مجدول محليًا'&&Date.now()>=j.due){j.status='اكتمل';save();toast('اكتملت المهمة: '+j.title);if('Notification'in window&&Notification.permission==='granted')new Notification('AiWay', {body:j.title})}},10000);
$('#slashBtn').onclick=smartCommandList;$('#ctxBtn').onclick=smartInfo;$('#ragBtn').onclick=smartDocs;$('#jobsBtn').onclick=smartJobs;
$('#effort').onchange=e=>{smartCfg().effort=e.target.value;save()};
const SLASH_DESCRIPTIONS={compact:'ضغط المحادثة',context:'استهلاك السياق',rewind:'الرجوع لآخر طلب',plan:'تخطيط المهمة',review:'مراجعة الكود'};
function updateSlashSuggestions(){
 const input=$('#in'),panel=$('#slashSuggestions'),value=input.value;
 const match=value.match(/^\/([a-z0-9_]*)$/i);
 if(!match){panel.hidden=true;panel.replaceChildren();return}
 const term=match[1].toLowerCase(),names=[...new Set([...SMART_COMMANDS,...Object.keys(smartCfg().commands)])].filter(n=>n.startsWith(term));
 panel.replaceChildren();panel.hidden=!names.length;
 names.forEach(name=>{const b=document.createElement('button');b.type='button';b.dataset.command=name;b.setAttribute('role','option');const label=document.createElement('b');label.textContent='/'+name;const desc=document.createElement('small');desc.textContent=SLASH_DESCRIPTIONS[name]||'أمر مخصص';b.append(label,desc);b.onmousedown=e=>e.preventDefault();b.onclick=()=>chooseSlashCommand(name);panel.append(b)});
}
function chooseSlashCommand(name){const input=$('#in');input.value='/'+name+' ';$('#slashSuggestions').hidden=true;$('#slashSuggestions').replaceChildren();fit();input.focus()}
$('#in').addEventListener('input',updateSlashSuggestions);
$('#in').addEventListener('keydown',e=>{if(!$('#slashSuggestions').hidden&&(e.key==='Tab'||e.key==='ArrowDown')){e.preventDefault();const first=$('#slashSuggestions button');if(first)chooseSlashCommand(first.dataset.command)}else if(e.key==='Escape')$('#slashSuggestions').hidden=true});
function mountSmartSettings(){const host=$('#to');if(!host)return;let block=$('#smart-settings-block');if(!block){block=document.createElement('div');block.id='smart-settings-block';block.className='acc open';block.innerHTML='<div class="acch"><b>أدوات المحادثة والسياق</b></div><div class="accb" id="smart-settings-body"></div>'}host.append(block);const body=$('#smart-settings-body');body.append($('#smartbar')||document.querySelector('.smartbar'),$('#reasonPanel'),$('#smartPanel'));$('#effort').value=smartCfg().effort||'off';}
async function resolveSmartCommand(text){const m=text.match(/^\/([a-z][\w]*)(?:\s+([\s\S]*))?$/i);if(!m)return {text};const name=m[1].toLowerCase(),args=(m[2]||'').trim();if(name==='context'){smartInfo();return {handled:true}}if(name==='compact'){await doCompact();return {handled:true}}if(name==='rewind'){doRewind();return {handled:true}}if(name==='plan')return{text:'اكتب خطة عملية واضحة أولاً، ثم ابدأ بتنفيذ المهمة مرحلة بمرحلة، وتحقق من النتائج. المهمة: '+(args||'ضع خطة للمشروع الحالي')};const p=smartCfg().commands[name];if(p)return{text:p+'\n\n'+args};toast('أمر غير معروف: /'+name);smartCommandList();return {handled:true}}
