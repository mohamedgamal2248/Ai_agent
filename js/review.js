/* ---------- animated cards ---------- */
const PA_LAB={create_document:'تم إنشاء ملف',python:'تشغيل Python',reminders:'التذكيرات',weather:'الطقس',generate_image:'توليد صورة'};
const ACT={write_file:['i-plus','الكتابة'],edit_file:['i-edit','التعديل'],insert_lines:['i-edit','الإدراج'],read_file:['i-eye','قراءة'],search_files:['i-search','بحث'],list_files:['i-folder','عرض الملفات'],delete_file:['i-x','حذف'],move_file:['i-folder','نقل'],load_skill:['i-eye','مهارة'],verify_code:['i-check','فحص الكود'],run_code:['i-code','تشغيل'],web_search:['i-globe','بحث'],open_page:['i-eye','قراءة صفحة'],sub_agent:['i-agents','وكلاء فرعيون']};
const STREAMING=new Set(['write_file','edit_file','insert_lines']);
const CHECK='<span class="ck"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7"/></svg></span>';
const snip=s=>nl(s||'').split('\n').slice(0,4).map(x=>x.slice(0,96));
const argsOf=tc=>{try{return JSON.parse(tc.function.arguments||'{}')}catch{return{}}};
function mkRec(name,args,ok,out){if(name.startsWith('mcp_')&&MCPMAP[name])return{n:name,p:MCPMAP[name].sv.name+' › '+MCPMAP[name].t.name,ok,e:ok?'':out.error,wn:''};if(name==='sub_agent')return mkSub(args,ok,out);const r={n:name,p:args.path||args.from||args.pattern||args.name||args.query||args.url||'',ok,e:ok?'':out.error,wn:ok&&out.syntax_errors?out.syntax_errors.join(' · '):''};
  if(ok){if(name==='run_code'){r.wn=out.passed?'':((out.stderr||'').split('\n').filter(Boolean).slice(-2).join(' · ')||'فشل');r.p=args.path||'tests'}else if(name==='verify_code'){r.wn=out.passed?'':(out.errors||[]).slice(0,3).join(' · ');r.p=out.path||''}else if(name==='write_file'){if(out.files){const w=out.files.filter(x=>!x.error),h=w.find(x=>/\.html?$/i.test(x.path))||w[0]||{};r.p=h.path||r.p;r.xf=Math.max(0,out.files.length-1);r.t=w.some(x=>x.action==='created')?'created':'updated';r.l=w.reduce((s,x)=>s+(x.lines||0),0);r.wn=out.files.map(x=>x.error?x.path+': '+x.error:(x.syntax_errors?x.path+': '+x.syntax_errors.join(' · '):'')).filter(Boolean).join(' | ')}else{r.t=out.action;r.l=out.lines}}else if(name==='edit_file'){r.o=snip(args.old_string??args.edits?.[0]?.old_string);r.w=snip(args.new_string??args.edits?.[0]?.new_string??args.text);r.l=out.at_line??out.inserted_at}else if(name==='insert_lines'){r.w=snip(args.text);r.l=out.inserted_at}else if(name==='read_file'){if(out.results){r.l=out.results.filter(x=>x.from).map(x=>x.from+'–'+x.to).join('، ')||'—';r.p=[...new Set(out.results.map(x=>x.path).filter(Boolean))].slice(0,3).join(', ')||r.p}else r.l=out.from?out.from+'–'+out.to:'هيكل'}else if(name==='search_files'||name==='list_files'||name==='web_search')r.l=out.count;else if(name==='move_file')r.p=out.from+' ← '+out.to}return r}
function actHTML(r,key,st){const m=ACT[r.n]||(r.n.startsWith('mcp_')?['i-plug','']:['i-code',r.n]),c=r.ok?(r.wn?'wn':'ok'):'er';let lab=({write_file:r.t==='created'?'تم إنشاء ملف':'تم تحديث ملف',edit_file:'تم تعديل ملف',insert_lines:'تم الإدراج في ملف',read_file:'قراءة ملف',search_files:'نتائج البحث',list_files:'عرض الملفات',delete_file:'تم حذف ملف',move_file:'تم نقل ملف',load_skill:'تحميل مهارة',verify_code:r.wn?'الفحص: وُجدت أخطاء':'اجتاز فحص الكود',run_code:r.wn?'التشغيل: فشل':'نجح التشغيل',web_search:'بحث في الويب',open_page:'قراءة صفحة',sub_agent:r.ok?'عمل الوكلاء الفرعيون':'تعذّر تشغيل الوكلاء'})[r.n]||PA_LAB[r.n]||(r.n.startsWith('mcp_')?'أداة خارجية':r.n);if(!r.ok)lab='فشل: '+(ACT[r.n]?.[1]||(r.n.startsWith('mcp_')?'أداة خارجية':r.n));
  let body=r.sa?subChips(r.sa):'';
  if(!r.ok)body+='<div class="emsg">'+esc(r.e)+'</div>';else if(r.wn)body+='<div class="emsg">⚠ '+esc(r.wn)+'</div>';
  const cnt=r.n==='sub_agent'?(r.l||''):r.ok?((r.n==='write_file'&&r.l?r.l+' سطر':'')||(r.n==='search_files'||r.n==='list_files'||r.n==='web_search'?r.l+' نتيجة':'')||(r.n==='read_file'?(/^\d/.test(r.l)?'سطر '+r.l:(r.l||'')):'')||(r.l&&r.n!=='move_file'?'عند سطر '+r.l:'')):'';
  const pv=r.ok&&/\.html?$/i.test(r.p)&&(r.n==='write_file'||r.n==='edit_file')?'<button class="pvb" data-fpv="'+esc(r.p)+'">معاينة</button>':'';
  return '<div class="act '+c+(st?' st':'')+'" data-k="'+key+'"><span class="ai"><b class="i '+m[0]+'"></b></span><div class="at"><b>'+lab+'</b><code>'+esc(r.p)+(r.xf?' +'+r.xf:'')+'</code>'+body+'</div><span class="cnt">'+esc(cnt)+pv+(r.ok?CHECK:'')+'</span></div>'}
function actRun(host,calls,turn){if(!host)return;calls.forEach((tc,i)=>{const n=tc.function.name;if(!STREAMING.has(n))return;const k=turn+'-'+i,a=tc.function.arguments||'',p=(a.match(/"path"\s*:\s*"((?:[^"\\]|\\.)*)/)||[])[1]||'…',ln=(a.match(/\\n/g)||[]).length+1;let nd=host.querySelector('[data-k="'+k+'"]');
  if(!nd){host.insertAdjacentHTML('beforeend','<div class="act run" data-k="'+k+'"><span class="ai"><b class="i '+ACT[n][0]+'"></b></span><div class="at"><b>جارٍ '+ACT[n][1]+'</b><code></code><div class="klines"><i style="--w:86%;--n:0"></i><i style="--w:62%;--n:1"></i><i style="--w:74%;--n:2"></i></div></div><span class="cnt"></span></div>');nd=host.querySelector('[data-k="'+k+'"]')}
  nd.querySelector('code').textContent=p.replace(/\\\//g,'/');nd.querySelector('.cnt').textContent=ln+' سطر'})}
function actDone(host,rec,k){if(!host)return;const h=actHTML(rec,k),nd=host.querySelector('[data-k="'+k+'"]');if(nd)nd.outerHTML=h;else host.insertAdjacentHTML('beforeend',h)}
const TLM=new Map();let tlId=0,tlMsg=null;
const tlInfo=l=>{const n=l.length,d=l.filter(t=>t.status==='done').length,c=l.find(t=>t.status==='in_progress')||l.find(t=>t.status==='pending');return{n,d,fin:d===n,txt:d===n?'اكتملت الخطة':(c?c.text:'')}};
function todoHTML(list,prev,anim,msg){const f=tlInfo(list),id=++tlId,p=Math.round(f.d/f.n*100);TLM.set(id,msg);return '<button class="tl '+(f.fin?'fin':'run')+'" data-tl="'+id+'" style="--p:'+p+'%"><span class="tlic"><b class="i i-check"></b></span><span class="tlt"><small>خطة العمل <span class="tlactivity-count">'+(msg?.acts?.length?' · '+msg.acts.length+' عمليات':'')+'</span></small><span class="tlx">'+esc(f.txt)+'</span><span class="tlactivity" aria-live="polite">'+esc(todoActivity(msg).label)+'</span></span><em>'+f.d+'/'+f.n+'</em><i class="tlc"></i><span class="tlbar"><i></i></span></button>'}
function paintTodo(el,a,prev){const h=el.querySelector('.todohost');if(!h||!a.todos?.length)return;const b=h.querySelector('.tl');if(!b){h.innerHTML=todoHTML(a.todos,prev,true,a);return}
  const f=tlInfo(a.todos);TLM.set(+b.dataset.tl,a);b.classList.add('swp');
  setTimeout(()=>{b.querySelector('.tlx').textContent=f.txt;b.querySelector('em').textContent=f.d+'/'+f.n;b.style.setProperty('--p',Math.round(f.d/f.n*100)+'%');b.classList.toggle('fin',f.fin);b.classList.toggle('run',!f.fin);b.classList.remove('swp');if(tlMsg===a)tlRender(a)},230)}
const actName=r=>ACT[r.n]?.[1]||(r.n.startsWith('mcp_')?'أداة خارجية':r.n);
const compactToolIcon=n=>({read_file:'i-eye',write_file:'i-plus',edit_file:'i-edit',insert_lines:'i-edit',search_files:'i-search',list_files:'i-folder',cloud_terminal:'i-code',cloud_test:'i-check',cloud_preview:'i-eye',cloud_chromium:'i-globe',cloud_chromium_install:'i-down',cloud_powershell:'i-code',verify_code:'i-check',run_code:'i-code'})[n]||'i-code';
const compactToolText=n=>({read_file:'قراءة',write_file:'كتابة',edit_file:'تعديل',insert_lines:'إدراج',search_files:'بحث',list_files:'ملفات',cloud_terminal:'Terminal',cloud_test:'اختبار',cloud_preview:'معاينة',cloud_chromium:'Chromium',cloud_chromium_install:'تثبيت المتصفح',cloud_powershell:'PowerShell',verify_code:'فحص',run_code:'تشغيل'})[n]||actName({n});
function todoActivity(msg){const a=msg?.acts||[];const last=a[a.length-1];if(!last)return{label:'جارٍ تجهيز الخطوات…',ok:true,count:0};return{label:compactToolText(last.n)+(last.p?' · '+String(last.p).slice(0,45):''),ok:last.ok&&!last.wn,count:a.length};}
function refreshTodoActivity(msg){if(!msg)return;for(const [id,m] of TLM){if(m!==msg)continue;const b=document.querySelector('[data-tl="'+id+'"]');if(!b)continue;const a=todoActivity(msg),lab=b.querySelector('.tlactivity');if(lab){lab.textContent=a.label;lab.classList.toggle('bad',!a.ok)}const no=b.querySelector('.tlactivity-count');if(no)no.textContent=a.count?' · '+a.count+' عمليات':'';}if(tlMsg===msg)tlRender(msg)}

function tlRender(m){const L=m.todos||[],A=m.acts||[],N=m.notes||[],f=L.length?tlInfo(L):null,rows=[],CK='<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const sub=r=>'<div class="sb compact '+(r.ok&&!r.wn?'ok':'bad')+'"><b class="i '+compactToolIcon(r.n)+'"></b><span>'+esc(compactToolText(r.n))+(r.p?' <code>'+esc(String(r.p).slice(0,70))+'</code>':'')+'</span><b class="i '+(r.ok&&!r.wn?'i-check':'i-x')+' sbmark"></b></div>';
  if(f){rows.push('<div class="tsum"><div class="tn"><b>'+f.d+'</b>/'+f.n+'</div><div class="tm"><div class="tbr"><i style="width:'+Math.round(f.d/f.n*100)+'%"></i></div><small>'+(f.fin?'اكتملت الخطة بنجاح':'جارٍ التنفيذ: '+esc(f.txt))+'</small></div></div>');
    const pre=A.filter(r=>!(r.ti>=0));
    if(pre.length)rows.push('<div class="tp sd"><span class="dt"></span><div class="tt"><div class="tx">تحضير</div>'+pre.map(sub).join('')+'</div></div>');
    L.forEach((t,i)=>{const st={pending:'sp',in_progress:'sr',done:'sd'}[t.status],mine=A.filter(r=>r.ti===i);
      rows.push('<div class="tp '+st+'"><span class="dt">'+(t.status==='done'?CK:'')+'</span><div class="tt"><div class="tx">'+esc(t.text)+'</div>'+(t.status==='in_progress'&&!mine.length?'<div class="sb run"><span class="spn"></span><span>جارٍ العمل…</span></div>':'')+mine.map(sub).join('')+'</div></div>')});
    if(f.fin)rows.push('<div class="tp sd"><span class="dt">'+CK+'</span><div class="tt"><div class="tx">تم التسليم</div></div></div>')
  }else{if(N.length){rows.push('<div class="tsec">التفكير</div>');N.forEach(t=>rows.push('<div class="tp sd"><span class="dt">'+CK+'</span><div class="tt"><div class="tx">'+esc(t)+'</div></div></div>'))}
    if(A.length){rows.push('<div class="tsec">خطوات التنفيذ</div>');A.forEach(r=>rows.push('<div class="tp '+(r.ok?'sd':'sp')+'"><span class="dt">'+(r.ok?CK:'')+'</span><div class="tt"><div class="tx">'+esc(actName(r))+'</div>'+(r.p?'<code class="pp">'+esc(r.p)+'</code>':'')+'</div></div>'))}}
  const box=$('#tlb');box.innerHTML=rows.map((x,i)=>x.replace(/^<div class="(tp|tsum|tsec)/,'<div style="--n:'+Math.min(i,12)+'" class="$1')).join('');
  const k=[...box.querySelectorAll('.tp')];if(k.length)k[k.length-1].classList.add('last')}
document.body.insertAdjacentHTML('beforeend','<div class="tls" id="tls"><div class="tsx" id="tsx"><div class="tlh"></div><div class="tlhd"><span>خطة العمل</span><button id="tlx" aria-label="إغلاق">×</button></div><div class="tlb" id="tlb"></div></div></div>');
const tlClose=()=>{$('#tls').classList.remove('on');tlMsg=null};
document.addEventListener('click',e=>{const b=e.target.closest('[data-tl]');if(b){const m=TLM.get(+b.dataset.tl);if(m){tlMsg=m;tlRender(m);$('#tls').classList.add('on')}return}if(e.target.id==='tls'||e.target.closest('#tlx'))tlClose()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&tlMsg)tlClose()});
{const sx=$('#tsx'),bd=$('#tlb');let y0=null,dy=0,t0=0,on=false;
  sx.addEventListener('touchstart',e=>{y0=e.touches[0].clientY;dy=0;on=false;t0=Date.now()},{passive:true});
  sx.addEventListener('touchmove',e=>{if(y0===null)return;const d=e.touches[0].clientY-y0,fromBody=bd.contains(e.target);
    if(!on){if(d>6&&(!fromBody||bd.scrollTop<=0)){on=true;y0=e.touches[0].clientY;sx.classList.add('drag')}else return}
    dy=Math.max(0,e.touches[0].clientY-y0);sx.style.transform='translateY('+dy+'px)';if(e.cancelable)e.preventDefault()},{passive:false});
  const end=()=>{if(y0===null)return;const was=on;y0=null;on=false;if(!was)return;sx.classList.remove('drag');sx.style.transform='';if(dy>90||dy/(Date.now()-t0+1)>0.6)tlClose()};
  sx.addEventListener('touchend',end);sx.addEventListener('touchcancel',end)}

/* ===== v32: change review + restore points ===== */
let CPA=null,CPW=null;const RVM=new Map(),RV={rec:null,m:null,open:new Set()};
const PA={run:false},PERM=()=>S.perm||(S.perm={on:true});
const cpBegin=()=>{CPA=new Map();CPW=S.ws.cur;PA.run=false;MCPA.run=false};
const lns=t=>t==null?[]:t.split('\n');
function myers(a,b){const N=a.length,M=b.length,max=Math.min(N+M,1200),off=max+1,v=new Int32Array(2*max+3),tr=[];let f=-1;
  for(let d=0;d<=max&&f<0;d++){tr.push(v.slice());for(let k=-d;k<=d;k+=2){let x=(k===-d||(k!==d&&v[off+k-1]<v[off+k+1]))?v[off+k+1]:v[off+k-1]+1,y=x-k;while(x<N&&y<M&&a[x]===b[y]){x++;y++}v[off+k]=x;if(x>=N&&y>=M){f=d;break}}}
  if(f<0)return null;const o=[];let x=N,y=M;
  for(let d=f;d>0;d--){const vv=tr[d],k=x-y,pk=(k===-d||(k!==d&&vv[off+k-1]<vv[off+k+1]))?k+1:k-1,px=vv[off+pk],py=px-pk;while(x>px&&y>py){o.push(['=',a[x-1]]);x--;y--}if(x===px)o.push(['+',b[y-1]]);else o.push(['-',a[x-1]]);x=px;y=py}
  while(x>0&&y>0){o.push(['=',a[x-1]]);x--;y--}return o.reverse()}
function diffOps(bf,af){const x=lns(bf),y=lns(af);let i=0;while(i<x.length&&i<y.length&&x[i]===y[i])i++;let j=0;while(j<x.length-i&&j<y.length-i&&x[x.length-1-j]===y[y.length-1-j])j++;
  const xm=x.slice(i,x.length-j),ym=y.slice(i,y.length-j);let mid;
  if(!xm.length)mid=ym.map(l=>['+',l]);else if(!ym.length)mid=xm.map(l=>['-',l]);else mid=myers(xm,ym)||[...xm.map(l=>['-',l]),...ym.map(l=>['+',l])];
  return [...x.slice(0,i).map(l=>['=',l]),...mid,...x.slice(x.length-j).map(l=>['=',l])]}
function hunksOf(ops){const H=[];let cur=null,gap=0;ops.forEach((o,k)=>{if(o[0]==='='){gap++;return}if(!cur||gap>6){cur={s:k,e:k};H.push(cur)}cur.e=k;gap=0;o[2]=H.length-1});return H}
const revHunk=(ops,h)=>ops.reduce((r,o)=>{if(o[0]==='=')r.push(o[1]);else if(o[2]===h){if(o[0]==='-')r.push(o[1])}else if(o[0]==='+')r.push(o[1]);return r},[]).join('\n');
const dstat=f=>{const o=diffOps(f.before,f.after);f.a=o.filter(x=>x[0]==='+').length;f.d=o.filter(x=>x[0]==='-').length};
const cpSum=(id,fl,st)=>{const v=fl.filter(f=>vis({path:f.p}));return{id,n:v.length,add:v.reduce((t,f)=>t+f.a,0),del:v.reduce((t,f)=>t+f.d,0),ok:v.filter(f=>st[f.p]==='ok').length,rej:v.filter(f=>st[f.p]==='rej').length}};
async function cpEnd(a){const m=CPA;CPA=null;if(!m||!m.size)return;const files=[];for(const[p,b]of m){const f=FSC.get(p),af=f?f.content:null;if(b!==af){const r={p,before:b,after:af};dstat(r);files.push(r)}}
  if(!files.length||!files.some(f=>vis({path:f.p})))return;const id=uid();
  await rq((await fsStr('files2','readwrite')).put({key:'__cp::'+id,ws:'__cp',id,wsId:CPW,t:Date.now(),files,st:{}}));a.cp=cpSum(id,files,{});cpPrune()}
async function cpPrune(){try{const all=(await rq((await fsStr('files2','readonly')).getAll())).filter(f=>f.ws==='__cp').sort((x,y)=>y.t-x.t);for(const f of all.slice(60))await rq((await fsStr('files2','readwrite')).delete(f.key))}catch{}}
const rvLoad=async id=>{try{return await rq((await fsStr('files2','readonly')).get('__cp::'+id))||null}catch{return null}};
const rvSave=async r=>rq((await fsStr('files2','readwrite')).put(r));
async function revFile(r){if(r.before===null){if(FSC.has(r.p))await fsDel(r.p)}else await fsPut({path:r.p,content:r.before,prev:FSC.get(r.p)?.content??null,updated:Date.now()});SEEN.delete(r.p);if($('#fmov')){fmCur=null;fmDraw()}}
function rvSync(rec,m){const c=cpSum(rec.id,rec.files,rec.st);Object.assign(m.cp,c);save();rvRepaint(rec.id);if(RV.rec&&RV.rec.id===rec.id)rvRender()}
function rvRepaint(id){const m=RVM.get(id);if(!m)return;document.querySelectorAll('[data-rvc="'+id+'"]').forEach(e=>{const t=document.createElement('div');t.innerHTML=rvCard(m,true);e.replaceWith(t.firstChild)})}
function rvCard(m,re){const c=m.cp,left=c.n-c.ok-c.rej,dn=left<=0,t=(c.add+c.del)||1;RVM.set(c.id,m);
  return '<div class="rvc'+(dn?' dn':'')+(re?' re':'')+'" data-rvc="'+c.id+'"><button class="rvm" data-rvo="'+c.id+'"><span class="rvic"><b class="i '+(dn?'i-check':'i-edit')+'"></b></span><span class="rvtx"><small>'+(dn?'تمت المراجعة':'مراجعة التغييرات')+'</small><b>'+c.n+(c.n===1?' ملف':' ملفات')+'</b></span><span class="rvst"><u>+'+c.add+'</u><s>−'+c.del+'</s></span><i class="tlc"></i></button><div class="rvbar"><i style="--w:'+Math.round(c.add/t*100)+'%"></i></div>'+(dn?'<div class="rvdn">قُبل '+c.ok+(c.rej?' · تراجع '+c.rej:'')+'</div>':'<div class="rvq"><button class="rvbtn pri" data-rvq="ok:'+c.id+'">قبول الكل</button><button class="rvbtn" data-rvq="rej:'+c.id+'">تراجع عن الكل</button></div>')+'</div>'}
async function rvAll(id,mode){const rec=await rvLoad(id),m=RVM.get(id);if(!rec||!m)return toast('نقطة الاسترجاع لم تعد متاحة');if(rec.wsId!==S.ws.cur&&mode==='rej')return toast('هذه التغييرات تخص مشروعاً آخر');
  for(const f of rec.files){if(rec.st[f.p])continue;if(mode==='rej')await revFile(f);rec.st[f.p]=mode}await rvSave(rec);rvSync(rec,m)}
async function rvRestore(id){const m=RVM.get(id),rec=await rvLoad(id);if(!rec||!m)return toast('نقطة الاسترجاع لم تعد متاحة');if(rec.wsId!==S.ws.cur)return toast('هذا الرد يخص مشروعاً آخر');
  const ms=(chat()?.msgs||[]).filter(x=>x.cp),k=ms.indexOf(m);if(k<0)return;
  for(let j=ms.length-1;j>=k;j--){const r=await rvLoad(ms[j].cp.id);if(!r)continue;for(const f of r.files){await revFile(f);r.st[f.p]='rej'}await rvSave(r);Object.assign(ms[j].cp,cpSum(r.id,r.files,r.st));if(RV.rec?.id===r.id)RV.rec=r;rvRepaint(r.id)}
  save();toast('تم استرجاع المشروع لما قبل هذا الرد');if(RV.rec)rvRender()}
async function rvOpen(id){const rec=await rvLoad(id),m=RVM.get(id);if(!rec||!m)return toast('نقطة الاسترجاع لم تعد متاحة');RV.rec=rec;RV.m=m;RV.open=new Set();const v=rec.files.findIndex(f=>vis({path:f.p}));if(v>=0)RV.open.add(v);rvRender();$('#rvs').classList.add('on')}
const rvClose=()=>{$('#rvs').classList.remove('on');RV.rec=null};
function diffHTML(f,canH){const ops=diffOps(f.before,f.after),H=hunksOf(ops);if(!H.length)return '<div class="rvem">لا فروقات</div>';let bn=0,an=0;const num=ops.map(o=>{if(o[0]!=='+')bn++;if(o[0]!=='-')an++;return[bn,an]});let out='',shown=0;
  H.forEach((h,hi)=>{const s=Math.max(0,h.s-3),e=Math.min(ops.length-1,h.e+3);let rows='';for(let k=s;k<=e&&shown<500;k++,shown++){const o=ops[k],n=o[0]==='-'?num[k][0]:num[k][1];rows+='<div class="dl '+(o[0]==='+'?'p':o[0]==='-'?'m':'c')+'"><i>'+n+'</i><em>'+(o[0]==='+'?'+':o[0]==='-'?'−':'')+'</em><code>'+esc(o[1]||' ')+'</code></div>'}
    out+='<div class="hk"><div class="hkh"><span>الجزء '+(hi+1)+' من '+H.length+'</span>'+(canH&&H.length>0&&f.before!==null&&f.after!==null?'<button data-rvh="'+RV.rec.files.indexOf(f)+':'+hi+'">تراجع عن هذا الجزء</button>':'')+'</div><div class="hkb">'+rows+'</div></div>'});
  return out+(shown>=500?'<div class="rvem">عُرض أول 500 سطر فقط</div>':'')}
function rvRender(){const rec=RV.rec,m=RV.m;if(!rec)return;const fl=rec.files.map((f,i)=>({f,i})).filter(x=>vis({path:x.f.p})),c=m.cp,left=c.n-c.ok-c.rej,t=(c.add+c.del)||1,later=(chat()?.msgs||[]).filter(x=>x.cp).length-1-(chat()?.msgs||[]).filter(x=>x.cp).indexOf(m);
  let h='<div class="rvsum" style="--n:0"><div><b>'+c.n+'</b><small>'+(c.n===1?'ملف':'ملفات')+'</small></div><div class="rvsb"><div class="rvbar big"><i style="--w:'+Math.round(c.add/t*100)+'%"></i></div><div class="rvsl"><u>+'+c.add+' سطر</u><s>−'+c.del+' سطر</s></div></div></div>';
  fl.forEach(({f,i},q)=>{const st=rec.st[f.p],cur=FSC.get(f.p)?.content??null,stale=!st&&cur!==f.after,op=RV.open.has(i),kind=f.before===null?['جديد','nw']:f.after===null?['محذوف','dl']:['معدّل','md'];
    h+='<div class="rvfl'+(st?' '+st:'')+(op?' op':'')+'" style="--n:'+Math.min(q+1,10)+'"><div class="rvfh" data-rvf="'+i+'"><span class="rvk '+kind[1]+'">'+kind[0]+'</span><code>'+esc(f.p)+'</code><span class="rvs2"><u>+'+f.a+'</u><s>−'+f.d+'</s></span><i class="tlc"></i></div><div class="rvfb"><div class="rvin">'+
    (st?'<div class="rvfa"><span class="rvtag '+st+'">'+(st==='ok'?'تم القبول':'تم التراجع')+'</span></div>':'<div class="rvfa"><button class="rvbtn pri" data-rvfa="'+i+'">قبول</button><button class="rvbtn" data-rvfr="'+i+'">تراجع عن الملف</button></div>')+(stale?'<div class="rvwarn">الملف تغيّر بعد هذا الرد، لذلك التراجع الجزئي متوقف.</div>':'')+(op?diffHTML(f,!st&&!stale):'')+'</div></div></div>'});
  h+='<div class="rvrs" style="--n:'+Math.min(fl.length+1,10)+'"><div><b>نقطة استرجاع</b><small>أرجع المشروع كله لما قبل هذا الرد'+(later>0?'، مع إلغاء تغييرات '+later+(later===1?' رد لاحق':' ردود لاحقة'):'')+'.</small></div><button class="rvbtn" data-rvr="1">استرجاع</button></div>';
  const bd=$('#rvb'),sc=bd.scrollTop;bd.innerHTML=h;bd.scrollTop=sc;
  $('#rvf').innerHTML=left>0?'<button class="rvbtn pri" data-rvaa="ok">قبول الكل ('+left+')</button><button class="rvbtn" data-rvaa="rej">تراجع عن الكل</button>':'<span class="rvtag ok">تمت مراجعة كل الملفات</span><button class="rvbtn" id="rvdone">تم</button>'}
document.body.insertAdjacentHTML('beforeend','<div class="rvs" id="rvs"><div class="rvx" id="rvx"><div class="tlh"></div><div class="rvhd"><span>مراجعة التغييرات</span><button id="rvcl" aria-label="إغلاق">×</button></div><div class="rvb" id="rvb"></div><div class="rvf" id="rvf"></div></div></div>');
document.addEventListener('click',async e=>{const T=e.target;let x;
  try{
  if(x=T.closest('[data-rvo]'))return rvOpen(x.dataset.rvo);
  if(x=T.closest('[data-rvq]')){const[md,id]=x.dataset.rvq.split(':');return rvAll(id,md)}
  if(T.id==='rvs'||T.closest('#rvcl')||T.id==='rvdone')return rvClose();
  if(!RV.rec||!T.closest('#rvx'))return;const rec=RV.rec;
  if(x=T.closest('[data-rvaa]'))return rvAll(rec.id,x.dataset.rvaa);
  if(x=T.closest('[data-rvfa]')){rec.st[rec.files[+x.dataset.rvfa].p]='ok';await rvSave(rec);return rvSync(rec,RV.m)}
  if(x=T.closest('[data-rvfr]')){const f=rec.files[+x.dataset.rvfr];await revFile(f);rec.st[f.p]='rej';await rvSave(rec);return rvSync(rec,RV.m)}
  if(x=T.closest('[data-rvh]')){const[i,hi]=x.dataset.rvh.split(':').map(Number),f=rec.files[i];if((FSC.get(f.p)?.content??null)!==f.after)return toast('الملف تغيّر بعد هذا الرد');
    const ops=diffOps(f.before,f.after);hunksOf(ops);const nw=revHunk(ops,hi);await fsPut({path:f.p,content:nw,prev:f.after,updated:Date.now()});SEEN.delete(f.p);f.after=nw;dstat(f);if(nw===f.before)rec.st[f.p]='rej';await rvSave(rec);return rvSync(rec,RV.m)}
  if(x=T.closest('[data-rvr]')){if(!x.classList.contains('arm')){x.classList.add('arm');x.textContent='اضغط للتأكيد';setTimeout(()=>{if(x.isConnected){x.classList.remove('arm');x.textContent='استرجاع'}},3200);return}return rvRestore(rec.id)}
  if(x=T.closest('[data-rvf]')){const i=+x.dataset.rvf;RV.open.has(i)?RV.open.delete(i):RV.open.add(i);return rvRender()}
  }catch(er){toast(er.message)}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&RV.rec)rvClose()});
{const sx=$('#rvx'),bd=$('#rvb');let y0=null,dy=0,t0=0,on=false;
  sx.addEventListener('touchstart',e=>{y0=e.touches[0].clientY;dy=0;on=false;t0=Date.now()},{passive:true});
  sx.addEventListener('touchmove',e=>{if(y0===null)return;const d=e.touches[0].clientY-y0;if(!on){if(d>6&&(!bd.contains(e.target)||bd.scrollTop<=0)){on=true;y0=e.touches[0].clientY;sx.classList.add('drag')}else return}
    dy=Math.max(0,e.touches[0].clientY-y0);sx.style.transform='translateY('+dy+'px)';if(e.cancelable)e.preventDefault()},{passive:false});
  const end=()=>{if(y0===null)return;const was=on;y0=null;on=false;if(!was)return;sx.classList.remove('drag');sx.style.transform='';if(dy>90||dy/(Date.now()-t0+1)>.6)rvClose()};
  sx.addEventListener('touchend',end);sx.addEventListener('touchcancel',end)}

/* ===== v33: permission mode (ask before delete / overwrite) ===== */
document.body.insertAdjacentHTML('beforeend','<div class="pms" id="pms"><div class="pmc" role="alertdialog" aria-modal="true"><div class="pmi"><svg viewBox="0 0 24 24"><path d="M12 3l9.5 17h-19z"/><path d="M12 10v4.5M12 17.6v.1"/></svg></div><h3 id="pmt"></h3><p id="pmd"></p><div class="pmf" id="pmf"></div><label class="pmr"><input type="checkbox" id="pmall"><span class="pmk"></span>سماح لباقي هذا الرد دون سؤال</label><div class="pmb"><button class="rvbtn pri" id="pmok">سماح</button><button class="rvbtn" id="pmno">رفض</button></div></div></div>');
function permAsk(kind,paths){const P=PERM();if(!P.on||PA.run)return Promise.resolve();const sig=typeof ctrl!=='undefined'&&ctrl?ctrl.signal:null;
  return new Promise((res,rej)=>{const o=$('#pms'),del=kind==='delete',n=paths.length;
    $('#pmt').textContent=del?(n>1?'حذف '+n+' ملفات؟':'حذف ملف؟'):(n>1?'استبدال '+n+' ملفات؟':'استبدال ملف؟');
    $('#pmd').textContent=del?'الوكيل يريد حذف '+(n>1?'هذه الملفات':'هذا الملف')+' من المشروع.':'الوكيل يريد الكتابة فوق '+(n>1?'ملفات موجودة':'ملف موجود')+' واستبدال محتواه كاملاً.';
    $('#pmf').innerHTML=paths.slice(0,6).map(p=>'<code>'+esc(p)+'</code>').join('')+(n>6?'<code class="mo">+'+(n-6)+' أخرى</code>':'');
    $('#pmall').checked=false;o.classList.add('on');const ok=$('#pmok');setTimeout(()=>ok.focus(),50);
    const end=v=>{o.classList.remove('on');ok.onclick=$('#pmno').onclick=null;document.removeEventListener('keydown',kd);sig?.removeEventListener('abort',ab);if(v){if($('#pmall').checked)PA.run=true;res()}else rej(Error(del?'رفض المستخدم حذف الملف. لا تحاول حذفه مجدداً؛ تابع بدونه أو اشرح البديل.':'رفض المستخدم استبدال الملف كاملاً. استخدم edit_file لتعديل جزء منه أو اسأل المستخدم عمّا يفضّل.'))},
      kd=e=>{if(e.key==='Escape')end(false)},ab=()=>end(false);
    ok.onclick=()=>end(true);$('#pmno').onclick=()=>end(false);document.addEventListener('keydown',kd);sig?.addEventListener('abort',ab)})}
{const wf=toolFn.write_file,df=toolFn.delete_file;
  toolFn.write_file=async a=>{const L=Array.isArray(a?.files)&&a.files.length?a.files:[a],ex=[];for(const x of L){try{const p=normPath(x?.path),f=FSC.get(p);if(f&&vis(f)&&f.content!==x.content)ex.push(p)}catch{}}if(ex.length)await permAsk('overwrite',ex);return wf(a)};
  toolFn.delete_file=async a=>{let p=null;try{p=normPath(a?.path)}catch{}if(p&&FSC.has(p))await permAsk('delete',[p]);return df(a)}}

/* ===== v34: ask_user tool (choice buttons before building) ===== */
toolDefs.ask_user=fd('ask_user','Ask the user 1-3 short multiple-choice questions (2-5 options each, in the user\'s language) when the request has a real decision you cannot infer: visual style, colors, app type, key features. Call it ONCE, before todo_write and before any code. Never ask when the request is already specific or when you can decide yourself. The user may type a custom answer or skip; if skipped, decide yourself and state your assumptions in one line.',{questions:{type:'array',items:{type:'object',properties:{question:{type:'string'},options:{type:'array',items:{type:'string'}},multi:{type:'boolean',description:'true to allow several choices'}},required:['question','options']}}},['questions']);
document.body.insertAdjacentHTML('beforeend','<div class="aqs" id="aqs"><div class="aqc"><div class="aqt"><div class="aqi"><svg viewBox="0 0 24 24"><path d="M9.2 9a3 3 0 1 1 4.6 2.5c-.9.6-1.8 1.2-1.8 2.5M12 17.6v.1"/><circle cx="12" cy="12" r="9.5"/></svg></div><div class="aqd" id="aqd"></div><button class="aqsk" id="aqsk">قرر أنت</button></div><div class="aqm" id="aqm"></div><div class="aqn" id="aqn"></div></div></div>');
function askUser(qs){const sig=typeof ctrl!=='undefined'&&ctrl?ctrl.signal:null;
  return new Promise(res=>{const o=$('#aqs'),m=$('#aqm'),nb=$('#aqn'),out=[];let i=0,sel=[],oth=false,fin=false;
    const done=sk=>{if(fin)return;fin=true;o.classList.remove('on');sig?.removeEventListener('abort',ab);$('#aqsk').onclick=null;res({answers:out,skipped:sk})},ab=()=>done(true);
    const next=()=>{const q=qs[i],a=q.multi?sel.slice():sel[0];out.push({question:q.question,answer:a});(CUR?.a&&((CUR.a.asks=CUR.a.asks||[]).push({q:q.question,a:Array.isArray(a)?a.join('، '):a})));i++;sel=[];oth=false;i>=qs.length?done(false):show(true)};
    const show=sw=>{const q=qs[i];$('#aqd').innerHTML=qs.map((_,k)=>'<i class="'+(k<i?'dn':k===i?'on':'')+'"></i>').join('');
      m.classList.remove('in');void m.offsetWidth;
      m.innerHTML='<h3>'+esc(q.question)+'</h3>'+(q.multi?'<small class="aqh">يمكنك اختيار أكثر من إجابة</small>':'')+'<div class="aqo">'+q.options.map((t,k)=>'<button class="aqb" data-k="'+k+'" style="--n:'+k+'"><span class="'+(q.multi?'bx':'rd')+'"></span><span class="tx">'+esc(t)+'</span></button>').join('')+'<button class="aqb ot" data-k="o" style="--n:'+q.options.length+'"><span class="'+(q.multi?'bx':'rd')+'"></span><span class="tx">غير ذلك…</span></button></div><input class="aqi2" id="aqin" placeholder="اكتب إجابتك" maxlength="120">';
      nb.innerHTML='';m.classList.add('in');
      const inp=$('#aqin'),btn=()=>{nb.innerHTML='<button class="rvbtn pri" id="aqok">'+(i===qs.length-1?'تأكيد':'التالي')+'</button>';$('#aqok').onclick=()=>{const v=inp.value.trim();if(oth&&v){if(q.multi)sel.push(v);else sel=[v]}if(!sel.length)return;next()}};
      if(q.multi)btn();
      m.querySelectorAll('.aqb').forEach(b=>b.onclick=()=>{const k=b.dataset.k;
        if(k==='o'){oth=!oth;if(!q.multi){sel=[];m.querySelectorAll('.aqb').forEach(x=>x!==b&&x.classList.remove('on'))}b.classList.toggle('on',oth);inp.classList.toggle('on',oth);if(oth)setTimeout(()=>inp.focus(),120);if(!q.multi){oth?btn():(nb.innerHTML='')}return}
        const t=q.options[+k];
        if(q.multi){b.classList.toggle('on');sel=b.classList.contains('on')?[...sel,t]:sel.filter(x=>x!==t);return}
        m.querySelectorAll('.aqb').forEach(x=>x.classList.remove('on'));b.classList.add('on');oth=false;inp.classList.remove('on');nb.innerHTML='';sel=[t];setTimeout(next,260)})};
    $('#aqsk').onclick=()=>done(true);sig?.addEventListener('abort',ab);show();o.classList.add('on')})}
toolFn.ask_user=async a=>{const qs=(Array.isArray(a?.questions)?a.questions:[]).slice(0,3).map(q=>({question:String(q?.question||'').slice(0,160),options:(Array.isArray(q?.options)?q.options:[]).map(x=>String(x?.label??x).slice(0,70)).filter(Boolean).slice(0,6),multi:!!q?.multi})).filter(q=>q.question&&q.options.length>=2);
  if(!qs.length)throw Error('questions غير صالحة: أرسل 1-3 أسئلة، لكل سؤال 2-5 خيارات نصية.');
  const r=await askUser(qs);return r.skipped&&!r.answers.length?{skipped:true,note:'تخطى المستخدم الأسئلة: قرر بنفسك واذكر افتراضاتك في سطر.'}:{answers:r.answers.map(x=>({question:x.question,answer:x.answer})),...(r.skipped?{note:'تخطى المستخدم باقي الأسئلة: قرر بنفسك فيما تبقى.'}:{})}};
const askSum=m=>'<div class="aqx"><div class="aqxh"><b class="i i-check"></b>اختياراتك</div>'+m.asks.map((x,k)=>'<div class="aqr" style="--n:'+k+'"><small>'+esc(x.q)+'</small><b>'+esc(x.a)+'</b></div>').join('')+'</div>';
function previewFile(p){try{p=normPath(p);openPreview(bundleHTML(p))}catch(e){toast(e.message)}}
function bundleHTML(path){const f=FSC.get(path);if(!f)throw Error('الملف غير موجود');const dir=path.includes('/')?path.slice(0,path.lastIndexOf('/')+1):'',ext=u=>/^(https?:)?\/\/|^data:/.test(u),res=h=>{try{return FSC.get(normPath(dir+h.replace(/^\.\//,'')))||FSC.get(normPath(h))}catch{return null}};
  return f.content.replace(/<link\b[^>]*>/gi,m=>{if(!/rel=["']?stylesheet/i.test(m))return m;const u=(m.match(/href=["']?([^"'\s>]+)/i)||[])[1];if(!u||ext(u))return m;const x=res(u);return x?'<style>\n'+x.content+'\n</style>':m}).replace(/<script\b([^>]*?)\bsrc=["']([^"']+)["']([^>]*)><\/script>/gi,(m,a,u,b)=>{if(ext(u))return m;const x=res(u);return x?'<script'+a+b+'>'+x.content.replace(/<\/script/gi,'<\\/script')+'<\/script>':m})}
document.addEventListener('click',e=>{const b=e.target.closest('[data-fpv]');if(b)previewFile(b.dataset.fpv)});
/* ---------- zip (store + inflate import) ---------- */
const CRC=(()=>{const t=[];for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return b=>{let c=-1;for(let i=0;i<b.length;i++)c=t[(c^b[i])&255]^(c>>>8);return(c^-1)>>>0}})();
function zipMake(files){const enc=new TextEncoder(),parts=[],cd=[];let off=0;for(const f of files){const nm=enc.encode(f.path),d=enc.encode(f.content),crc=CRC(d),h=new DataView(new ArrayBuffer(30));h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);h.setUint16(12,0x21,true);h.setUint32(14,crc,true);h.setUint32(18,d.length,true);h.setUint32(22,d.length,true);h.setUint16(26,nm.length,true);parts.push(h.buffer,nm,d);
  const c=new DataView(new ArrayBuffer(46));c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);c.setUint16(14,0x21,true);c.setUint32(16,crc,true);c.setUint32(20,d.length,true);c.setUint32(24,d.length,true);c.setUint16(28,nm.length,true);c.setUint32(42,off,true);cd.push(c.buffer,nm);off+=30+nm.length+d.length}
  const sz=cd.reduce((s,x)=>s+x.byteLength,0),e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,sz,true);e.setUint32(16,off,true);return new Blob([...parts,...cd,e.buffer],{type:'application/zip'})}
async function zipRead(buf){const v=new DataView(buf),u=new Uint8Array(buf),dec=new TextDecoder();let e=-1;for(let i=buf.byteLength-22;i>=Math.max(0,buf.byteLength-66000);i--)if(v.getUint32(i,true)===0x06054b50){e=i;break}if(e<0)throw Error('ملف ZIP غير صالح');const n=v.getUint16(e+10,true);let p=v.getUint32(e+16,true);const out=[];
  for(let i=0;i<n&&v.getUint32(p,true)===0x02014b50;i++){const me=v.getUint16(p+10,true),cs=v.getUint32(p+20,true),nl_=v.getUint16(p+28,true),el=v.getUint16(p+30,true),cl=v.getUint16(p+32,true),lo=v.getUint32(p+42,true),name=dec.decode(u.subarray(p+46,p+46+nl_));p+=46+nl_+el+cl;if(name.endsWith('/'))continue;const ds=lo+30+v.getUint16(lo+26,true)+v.getUint16(lo+28,true);let d=u.subarray(ds,ds+cs);if(me===8)d=new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());else if(me!==0)continue;out.push({path:name,bytes:d})}return out}
function dl(blob,name){const u=URL.createObjectURL(blob),l=document.createElement('a');l.href=u;l.download=name;l.click();setTimeout(()=>URL.revokeObjectURL(u),2e3)}
