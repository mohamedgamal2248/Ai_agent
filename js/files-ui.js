/* ---------- file manager UI ---------- */
const fmtSize=n=>n<1024?n+' حرف':(n/1024).toFixed(1)+' ألف';
function fmClose(){$('#fmov')?.remove();fmCur=null}
function treeHTML(files){const root={d:{},f:[]};for(const f of [...FSC.values()]){const ps=f.path.split('/');let n=root;for(let i=0;i<ps.length-1;i++)n=n.d[ps[i]]??={d:{},f:[]};if(vis(f))n.f.push({...f,name:ps[ps.length-1]})}
  const rn=(n,pre,lv)=>Object.keys(n.d).sort().map(k=>{const p=pre+k,op=fmOpen.has(p);return '<div class="fmrow dir" data-d="'+esc(p)+'" style="margin-inline-start:'+lv*14+'px"><b class="i i-folder"></b><b>'+esc(k)+'/</b><button class="ib" data-ren="'+esc(p)+'" data-dir="1" aria-label="إعادة تسمية"><b class="i i-edit"></b></button><button class="ib" data-delf="'+esc(p)+'" aria-label="حذف"><b class="i i-x"></b></button></div>'+(op?rn(n.d[k],p+'/',lv+1):'')}).join('')+n.f.sort((a,b)=>a.name.localeCompare(b.name)).map(f=>'<div class="fmrow" data-p="'+esc(f.path)+'" style="margin-inline-start:'+lv*14+'px"><b>'+esc(f.name)+'</b><small>'+fmtSize(f.content.length)+'</small><button class="ib" data-ren="'+esc(f.path)+'" aria-label="إعادة تسمية"><b class="i i-edit"></b></button></div>').join('');
  return rn(root,'',0)}
async function fmDraw(){
  const o=$('#fmov');if(!o)return;const b=o.querySelector('.mb'),t=o.querySelector('.mh span');
  if(fmCur){const f=FSC.get(fmCur);if(!f){fmCur=null;return fmDraw()}
    t.textContent=f.path;t.style.cssText='direction:ltr;font-family:IBM Plex Mono,monospace;font-size:14px';
    b.innerHTML='<div class="fmbar"><button class="btn" data-a="back">رجوع</button><button class="btn pri" data-a="save">حفظ</button>'+(f.prev!=null?'<button class="btn" data-a="undo">تراجع</button>':'')+(/\.html?$/i.test(f.path)?'<button class="btn" data-a="pv">معاينة</button>':'')+'<button class="btn" data-a="dl">تنزيل</button><button class="btn" data-a="del">حذف</button></div><textarea class="fmed" spellcheck="false">'+esc(f.content)+'</textarea>';return}
  t.textContent='إدارة الملفات';t.style.cssText='';const n=[...FSC.values()].filter(vis).length;
  b.innerHTML='<div class="wsbar"><select id="wsSel">'+S.ws.list.map(w=>'<option value="'+w.id+'"'+(w.id===S.ws.cur?' selected':'')+'>'+esc(w.name)+'</option>').join('')+'</select><button class="btn" data-a="wsnew">مشروع جديد</button><button class="btn" data-a="wsren">تسمية</button><button class="btn" data-a="wsdel">حذف</button></div>'+
  '<div class="fmbar"><button class="btn" data-a="project-preview" title="فتح معاينة المشروع كاملة"><b class="i i-eye"></b> معاينة المشروع</button><button class="btn pri" data-a="new"><b class="i i-plus"></b>ملف</button><button class="btn" data-a="dirnew">مجلد</button><button class="btn" data-a="up">رفع</button><button class="btn" data-a="zipx">تصدير ZIP</button><button class="btn" data-a="zipi">استيراد ZIP</button></div>'+(FSC.size?treeHTML():'<div class="note">لا توجد ملفات في هذا المشروع. اطلب من وكيل البرمجة (وضع Coding) إنشاء ملف، أو أنشئ واحداً من هنا. أنشئ AGENTS.md لكتابة تعليمات دائمة للوكيل.</div>')
}
function openFM(){
  fmClose();const o=document.createElement('div');o.className='ov on';o.id='fmov';
  o.innerHTML='<div class="md"><div class="mh"><span></span><div class="sp"></div><button class="ib" data-a="x" aria-label="إغلاق"><b class="i i-x"></b></button></div><div class="mb" style="display:flex;flex-direction:column;gap:10px"></div></div>';
  document.body.append(o);
  o.onchange=async e=>{if(e.target.id==='wsSel'){S.ws.cur=e.target.value;save();await fsLoad();fmCur=null;fmDraw()}};
  o.onclick=async e=>{
    if(e.target===o)return fmClose();
    const x=e.target.closest('[data-a],[data-p],[data-d],[data-ren],[data-delf]');if(!x||x.tagName==='SELECT')return;const a=x.dataset.a;
    try{
    if(x.dataset.ren){const old=x.dataset.ren,to=prompt('المسار الجديد',old);if(!to||to===old)return;const nw=normPath(to);if(x.dataset.dir){for(const f of [...FSC.values()])if(f.path.startsWith(old+'/'))await fsMove(f.path,nw+f.path.slice(old.length))}else await fsMove(old,nw);return fmDraw()}
    if(x.dataset.delf){if(!confirm('حذف المجلد '+x.dataset.delf+' وكل ما فيه؟'))return;for(const f of [...FSC.values()])if(f.path.startsWith(x.dataset.delf+'/'))await fsDel(f.path);return fmDraw()}
    if(x.dataset.d){const p=x.dataset.d;fmOpen.has(p)?fmOpen.delete(p):fmOpen.add(p);return fmDraw()}
    if(x.dataset.p){fmCur=x.dataset.p;return fmDraw()}
    if(a==='x')return fmClose();
    if(a==='project-preview'){await cloudOpenSavedPreview();return}
    if(a==='back'){fmCur=null;return fmDraw()}
    if(a==='new'){const n=prompt('اسم الملف (مثال: src/app.js)');if(!n)return;const q=normPath(n);if(FSC.has(q))throw Error('الملف موجود');await fsSave(q,'');fmCur=q;return fmDraw()}
    if(a==='dirnew'){const n=prompt('اسم المجلد (مثال: src/utils)');if(!n)return;const q=normPath(n);await fsPut({path:q+'/.keep',content:'',prev:null});fmOpen.add(q);return fmDraw()}
    if(a==='up'){const i=document.createElement('input');i.type='file';i.multiple=true;i.onchange=async()=>{for(const f of i.files){try{await fsSave(normPath(f.name),(await f.text()).slice(0,FS_MAX))}catch(er){toast(er.message)}}fmDraw()};i.click();return}
    if(a==='zipx'){const l=[...FSC.values()].filter(vis);if(!l.length)throw Error('لا توجد ملفات');return dl(zipMake(l),wsName().replace(/[^\w\u0600-\u06FF-]+/g,'_')+'.zip')}
    if(a==='zipi'){const i=document.createElement('input');i.type='file';i.accept='.zip';i.onchange=async()=>{try{const zf=i.files[0];let L=(await zipRead(await zf.arrayBuffer())).filter(z=>z.path&&!z.path.endsWith('/'));if(new Set(L.map(z=>z.path.split('/')[0])).size===1&&L.every(z=>z.path.includes('/')))L=L.map(z=>({...z,path:z.path.split('/').slice(1).join('/')}));
      if(confirm('استيراد «'+zf.name+'» كمشروع جديد؟\nموافق = مشروع جديد، إلغاء = دمج في المشروع الحالي')){const w={id:uid(),name:zf.name.replace(/\.zip$/i,'').slice(0,40)};S.ws.list.push(w);S.ws.cur=w.id;save();await fsLoad()}
      let c=0,sk=0;for(const z of L){if(/(^|\/)(node_modules|\.git)\//.test(z.path)||z.bytes.length>FS_MAX||z.bytes.subarray(0,1000).includes(0)){sk++;continue}try{await fsSave(normPath(z.path),new TextDecoder().decode(z.bytes));c++}catch{sk++}}
      toast('تم استيراد '+c+' ملف'+(sk?' (تخطّي '+sk+' ملف ثنائي/كبير)':''));fmDraw()}catch(er){toast(er.message)}};i.click();return}
    if(a==='wsnew'){const n=prompt('اسم المشروع');if(!n)return;const w={id:uid(),name:n.slice(0,40)};S.ws.list.push(w);S.ws.cur=w.id;save();await fsLoad();fmCur=null;return fmDraw()}
    if(a==='wsren'){const n=prompt('الاسم الجديد',wsName());if(!n)return;S.ws.list.find(w=>w.id===S.ws.cur).name=n.slice(0,40);save();return fmDraw()}
    if(a==='wsdel'){if(S.ws.list.length<2)throw Error('لا يمكن حذف المشروع الوحيد');if(!confirm('حذف مشروع «'+wsName()+'» بكل ملفاته؟'))return;const id=S.ws.cur;S.ws.list=S.ws.list.filter(w=>w.id!==id);S.ws.cur=S.ws.list[0].id;save();await fsDelWs(id);await fsLoad();return fmDraw()}
    const f=fmCur&&FSC.get(fmCur);if(!f)return;const ta=o.querySelector('.fmed');
    if(a==='save'){await fsSave(f.path,ta.value);toast('تم الحفظ');fmDraw()}
    if(a==='undo'){await fsPut({path:f.path,content:f.prev,prev:f.content,updated:Date.now()});fmDraw()}
    if(a==='pv'){await fsSave(f.path,ta.value);previewFile(f.path)}
    if(a==='dl')dl(new Blob([ta.value]),f.path.split('/').pop());
    if(a==='del'&&confirm('حذف '+f.path+'؟')){await fsDel(f.path);fmCur=null;fmDraw()}
    }catch(er){toast(er.message)}
  };
  fmDraw();
}
$('#fmBtn').onclick=()=>{closeSb();openFM()};
$('#nw').onclick=()=>{S.cur=null;save();draw();closeSb();$('#in').focus()};
/* ---------- mode switch / model picker / html preview ---------- */
const MODES=[
  {id:'chat',name:'Chat',desc:'محادثة عامة: أسئلة، كتابة، تلخيص وتحليل',ic:'i-chat'},
  {id:'code',name:'Coding',desc:'وكيل برمجة: كتابة وتصحيح الكود ومعاينة HTML',ic:'i-code'},
  {id:'multi',name:'Multi Agent',desc:'مخطِّط قوي يضع الخطة + منفّذ أرخص ينفّذها بكل أدوات Coding',ic:'i-agents'}
];
function applyMode(){
  const m=['code','multi'].includes(S.mode)?S.mode:'chat',M=MODES.find(x=>x.id===m),cd=m!=='chat';
  document.documentElement.dataset.mode=cd?'code':'chat';$('#modeLb').textContent=M.name;$('#modeIc').className='i '+M.ic;$('#modeBtn').classList.toggle('code',cd);
  $('#in').placeholder=m==='multi'?'صف المهمة: المخطِّط يضع الخطة والمنفّذ ينفّذها…':cd?'صف ما تريد برمجته أو الصق الكود…':'اكتب رسالتك…';
}
function setMode(m){S.mode=m;const c=chat();if(c)c.mode=m;save();applyMode();if(!ctrl&&(!c||!c.msgs.length))draw()}
let popEl=null,popBtn=null;
function closePop(){popEl?.remove();popEl=null;popBtn?.setAttribute('aria-expanded','false');popBtn=null}
function openPop(btn,cls,html,center){
  const same=popBtn===btn;closePop();if(same)return null;
  const p=document.createElement('div');p.className='pop '+cls;p.innerHTML=html;document.body.append(p);popEl=p;popBtn=btn;btn.setAttribute('aria-expanded','true');
  const r=btn.getBoundingClientRect(),w=p.offsetWidth,top=r.bottom+8;
  p.style.left=Math.min(innerWidth-w-10,Math.max(10,center?r.left+r.width/2-w/2:r.left))+'px';p.style.top=top+'px';p.style.maxHeight=Math.max(220,innerHeight-top-12)+'px';
  return p;
}
const radio='<span class="rd"><b class="i i-check"></b></span>';
$('#modeBtn').onclick=e=>{
  const p=openPop(e.currentTarget,'mode',MODES.map(m=>`<button class="pi${S.mode===m.id?' on':''}" data-m="${m.id}"><span class="pic"><b class="i ${m.ic}"></b></span><span class="pt"><b>${m.name}</b><small>${m.desc}</small></span>${radio}</button>`).join(''));
  if(p)p.onclick=ev=>{const b=ev.target.closest('.pi');if(!b)return;p.querySelectorAll('.pi').forEach(x=>x.classList.toggle('on',x===b));setMode(b.dataset.m);setTimeout(closePop,220)};
};
const hlm=(s,q)=>{const i=q?s.toLowerCase().indexOf(q):-1;return i<0?esc(s):esc(s.slice(0,i))+'<mark>'+esc(s.slice(i,i+q.length))+'</mark>'+esc(s.slice(i+q.length))};
function modelRows(q){
  q=(q||'').trim().toLowerCase();const multi=S.providers.length>1;let n=0,h='';
  S.providers.forEach(p=>{
    const all=p.models||[],ms=all.filter(m=>!q||m.toLowerCase().includes(q));n+=ms.length;
    if(multi&&ms.length)h+=`<div class="pg"><span>${esc(p.name||domainOf(p.url)||'Provider')}</span><em>${ms.length}</em></div>`;
    h+=ms.map(m=>`<button class="pi mi${p.id===S.active&&m===p.model?' on':''}" data-p="${p.id}" data-m="${esc(m)}"><span class="mn"><bdi>${hlm(m,q)}</bdi></span>${radio}</button>`).join('');
  });
  if(!n)h='<div class="pempty">'+(!S.providers.length?'لم تضف أي مزوّد بعد':q?'لا توجد نماذج مطابقة':'لا توجد نماذج — اجلبها من الإعدادات')+'</div>';
  return{h,n};
}
$('#mc').onclick=e=>{
  const p=openPop(e.currentTarget,'models','<div class="psearch"><b class="i i-search"></b><input type="search" id="mq" placeholder="ابحث عن نموذج…" autocomplete="off" spellcheck="false"></div><div class="plist" id="mlist"></div><div class="pfoot"><button type="button" data-go><b class="i i-sliders"></b>إدارة المزوّدين والنماذج</button><span id="mcnt"></span></div>',true);
  if(!p)return;
  const list=p.querySelector('#mlist'),mq=p.querySelector('#mq');
  const render=()=>{const r=modelRows(mq.value);list.innerHTML=r.h;p.querySelector('#mcnt').textContent=r.n+' نموذج'};
  render();const on=list.querySelector('.on');if(on)list.scrollTop=on.offsetTop-list.clientHeight/2+on.offsetHeight/2;
  mq.oninput=render;mq.onkeydown=ev=>{if(ev.key==='Enter')list.querySelector('.mi')?.click()};
  if(matchMedia('(hover:hover)').matches)mq.focus();
  p.onclick=ev=>{
    if(ev.target.closest('[data-go]')){closePop();openSet();return}
    const b=ev.target.closest('.mi');if(!b)return;
    const pr=S.providers.find(x=>x.id===b.dataset.p);if(!pr)return;
    pr.model=b.dataset.m;S.active=pr.id;save();head();
    list.querySelectorAll('.mi').forEach(x=>x.classList.toggle('on',x===b));setTimeout(closePop,260);
  };
};
document.addEventListener('click',e=>{if(popEl&&!e.target.closest('.pop,#modeBtn,#mc'))closePop()});
addEventListener('resize',()=>{if(!popEl)return;if(popEl.contains(document.activeElement)){const t=parseFloat(popEl.style.top)||0;popEl.style.maxHeight=Math.max(160,innerHeight-t-8)+'px'}else closePop()});
addEventListener('keydown',e=>{if(e.key==='Escape'){closePop();closePreview()}});

const SHIM='<script>(function(){function M(){var d={};return{getItem:function(k){return k in d?d[k]:null},setItem:function(k,v){d[k]=String(v)},removeItem:function(k){delete d[k]},clear:function(){d={}},key:function(i){return Object.keys(d)[i]||null},get length(){return Object.keys(d).length}}}["localStorage","sessionStorage"].forEach(function(n){try{void window[n]}catch(e){try{Object.defineProperty(window,n,{value:M(),configurable:true})}catch(_){}}})})()<\/script>';
function previewDoc(h){for(const re of [/<head(?:\s[^>]*)?>/i,/<html(?:\s[^>]*)?>/i,/^\s*<!doctype[^>]*>/i])if(re.test(h))return h.replace(re,m=>m+SHIM);return SHIM+h}
function closePreview(){document.querySelector('.ov.pv')?.remove()}
function openPreview(code){
  closePreview();const doc=previewDoc(code),o=document.createElement('div');o.className='ov on pv';
  o.innerHTML='<div class="md pvm"><div class="mh"><b class="i i-eye"></b><span>معاينة</span><div class="sp"></div><button class="ib" data-pv="reload" aria-label="تحديث"><b class="i i-redo"></b></button><button class="ib" data-pv="full" aria-label="ملء الشاشة"><b class="i i-expand"></b></button><button class="ib" data-pv="close" aria-label="إغلاق"><b class="i i-x"></b></button></div><div class="pvb"><iframe sandbox="allow-scripts allow-forms allow-modals allow-popups"></iframe></div></div>';
  const fr=o.querySelector('iframe');fr.srcdoc=doc;
  o.onclick=e=>{
    if(e.target===o)return closePreview();
    const b=e.target.closest('[data-pv]');if(!b)return;const a=b.dataset.pv;
    if(a==='close')closePreview();if(a==='reload'){fr.srcdoc='';fr.srcdoc=doc}if(a==='full')o.classList.toggle('full');
  };
  document.body.append(o);
}
