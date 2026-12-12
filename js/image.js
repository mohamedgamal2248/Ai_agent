/* ===== Images: Meta Muse Image generation, a live "painting" placeholder, image cards with Open / Download, and a viewer ===== */
const MUSE_IMG_MODEL='muse-image-1.0',MUSE_IMG_PRICE=PRICING.museImagePerImage;
const RATIO_SIZE={'1:1':'1024x1024','16:9':'1792x1024','9:16':'1024x1792','4:3':'1536x1152','3:4':'1152x1536'};
const slugName=t=>String(t||'image').normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-+|-+$/g,'').slice(0,40)||'image';

/* the tool now also takes a short Arabic/any-language title for the file name */
{const d=toolDefs.generate_image?.function;if(d){d.description='Generate an image (picture, drawing, logo, poster, wallpaper, illustration) from a text description. The image appears in the chat automatically with Open and Download buttons. Call it right away whenever the user asks for an image; write a detailed English prompt (subject, style, lighting, colors, composition, text to render if any).';
  d.parameters.properties.title={type:'string',description:'Short name for the file, in the user\'s language'};d.parameters.properties.aspect_ratio.description='1:1 default; 16:9 wide/desktop wallpaper/banner; 9:16 phone wallpaper/story; 4:3 or 3:4 for photos/posters'}}

/* ---------- live placeholder while the image is being made ---------- */
function imgPlaceholder(prompt,ratio){const row=msgs.lastElementChild;if(!row)return null;const anchor=row.querySelector('.ctext')||row.querySelector('.bub');if(!anchor)return null;
  const [w,h]=(ratio||'1:1').split(':').map(Number),id='ph'+uid();
  anchor.insertAdjacentHTML('beforebegin',`<figure class="imgph" id="${id}" style="aspect-ratio:${w||1}/${h||1}" role="status" aria-live="polite">
    <div class="imgph-a"></div><div class="imgph-b"></div><div class="imgph-c"></div><div class="imgph-s"></div>
    <figcaption><b class="i i-spark"></b><span class="imgph-t">بيرسم الصورة…</span><small class="imgph-n">0 ث</small><em>${esc(String(prompt).slice(0,90))}</em></figcaption></figure>`);
  const el=document.getElementById(id),t0=Date.now(),steps=['بيرسم الصورة…','بيضبط الألوان والإضاءة…','بيضيف التفاصيل…','لمسات أخيرة…'];
  const iv=setInterval(()=>{const s=Math.round((Date.now()-t0)/1000),n=el?.querySelector('.imgph-n'),t=el?.querySelector('.imgph-t');if(!n){clearInterval(iv);return}n.textContent=s+' ث';t.textContent=steps[Math.min(steps.length-1,Math.floor(s/6))]},1000);
  return{done:()=>{clearInterval(iv);if(!el)return;el.classList.add('out');setTimeout(()=>el.remove(),260)}}}

/* ---------- Meta Muse Image ---------- */
async function museImage(a){
  const p=metaImgProv();if(!p)throw Error('توليد الصور بـ Muse Image يحتاج مزوّد Meta بمفتاح في الإعدادات');
  const prompt=String(a.prompt||'').trim().slice(0,4000);if(!prompt)throw Error('اكتب وصف الصورة');
  const ratio=RATIO_SIZE[a.aspect_ratio]?a.aspect_ratio:'1:1',body={model:MUSE_IMG_MODEL,prompt,n:1,size:RATIO_SIZE[ratio],response_format:'b64_json'};
  const post=b=>fetch(base(p.url)+'/images/generations',{method:'POST',signal:ctrl?.signal,headers:{'Content-Type':'application/json',Authorization:'Bearer '+p.key},body:JSON.stringify(b)});
  let r=await post(body);
  if(r.status===400||r.status===422){const t=await r.text();if(/size/i.test(t)){delete body.size;r=await post(body)}else if(/response_format/i.test(t)){delete body.response_format;r=await post(body)}else throw Error('فشل توليد الصورة ('+r.status+'): '+t.slice(0,200))}
  const j=await r.json().catch(()=>({}));
  if(!r.ok)throw Error((r.status===400&&/safety|policy|moderat/i.test(JSON.stringify(j))?'الطلب اترفض من فلتر الأمان عند Meta. جرّب وصف مختلف. ':'فشل توليد الصورة ('+r.status+'): ')+String(j.error?.message||'').slice(0,200));
  const d=(j.data||[])[0]||{};let blob=null;
  if(d.b64_json)blob=b64Blob(d.b64_json,/^\/9j\//.test(d.b64_json)?'image/jpeg':/^UklGR/.test(d.b64_json)?'image/webp':'image/png');
  else if(d.url){try{blob=await (await fetch(d.url)).blob()}catch{throw Error('الصورة اتعملت لكن المتصفح مقدرش ينزّلها من رابط Meta')}}
  if(!blob)throw Error('النموذج لم يُرجع صورة');
  const ext=(blob.type.split('/')[1]||'png').replace('jpeg','jpg'),file=await outPut('muse-'+slugName(a.title||prompt.split(/[,.]/)[0])+'.'+ext,blob.type||'image/png',blob);
  const rec={ts:Date.now(),agent:'image',model:MUSE_IMG_MODEL,provider:p.url,in:0,out:0,cr:0,cw:0,queries:1,estimatedCost:MUSE_IMG_PRICE,costSource:'estimate'};
  const am=CUR?.a;if(am){(am.reqs=am.reqs||[]).push(rec);save()}else logUsage(rec);
  return withFiles({ok:true,images:1,model:MUSE_IMG_MODEL,aspect_ratio:ratio,revised_prompt:d.revised_prompt||undefined,note:'الصورة ظهرت للمستخدم في المحادثة بأزرار فتح وتنزيل. رد بسطر واحد قصير بس، ولا توصف الصورة ولا تحط روابط.'},[file])}

{const _g=toolFn.generate_image;toolFn.generate_image=async a=>{const ph=imgPlaceholder(a.prompt||'',a.aspect_ratio);
  try{return imgEngine()==='meta'?await museImage(a):await _g(a)}finally{ph?.done()}}}

/* ---------- image card (chat + My files) ---------- */
function imgCard(f){return `<figure class="ofimg gimg" data-oview="${esc(f.id)}"><div class="gimg-f"><img data-oimg="${esc(f.id)}" alt="${esc(f.name)}" loading="lazy"><span class="gimg-r" hidden></span></div>
  <figcaption><button type="button" class="gbtn" data-oview="${esc(f.id)}"><b class="i i-eye"></b>فتح</button><button type="button" class="gbtn pri" data-odl="${esc(f.id)}"><b class="i i-dl"></b>تنزيل</button></figcaption></figure>`}
/* reveal animation + real resolution badge once the image loads */
document.addEventListener('load',e=>{const im=e.target;if(!(im instanceof HTMLImageElement)||!im.closest('.gimg'))return;const fig=im.closest('.gimg');fig.classList.add('ready');
  const b=fig.querySelector('.gimg-r');if(b&&im.naturalWidth){b.textContent=im.naturalWidth+'×'+im.naturalHeight;b.hidden=false}},true);

/* ---------- viewer ---------- */
async function openViewer(id){const o=await outGet(id);if(!o){toast('الصورة لم تعد موجودة على هذا الجهاز');return}
  let v=$('#imgview');if(!v){document.body.insertAdjacentHTML('beforeend',`<div id="imgview" class="imgview" role="dialog" aria-label="عرض الصورة"><div class="ivbar"><button type="button" class="ib" data-ivx aria-label="إغلاق"><b class="i i-x"></b></button><span class="ivn"></span><span class="sp"></span><button type="button" class="gbtn pri" data-ivdl><b class="i i-dl"></b>تنزيل بالدقة الكاملة</button></div><div class="ivs"><img alt=""></div></div>`);v=$('#imgview');
    const close=()=>{v.classList.remove('on','zoom');const u=v.dataset.u;if(u)setTimeout(()=>URL.revokeObjectURL(u),400)};v.querySelector('[data-ivx]').onclick=close;
    v.querySelector('.ivs').onclick=e=>{if(e.target.tagName==='IMG')v.classList.toggle('zoom');else close()};
    v.querySelector('[data-ivdl]').onclick=()=>{const a=document.createElement('a');a.href=v.dataset.u;a.download=v.dataset.n;document.body.append(a);a.click();a.remove()};
    addEventListener('keydown',e=>{if(e.key==='Escape'&&v.classList.contains('on'))close()})}
  const u=URL.createObjectURL(o.blob),im=v.querySelector('img');v.dataset.u=u;v.dataset.n=o.name;im.src=u;im.alt=o.name;
  im.onload=()=>{v.querySelector('.ivn').textContent=im.naturalWidth+'×'+im.naturalHeight+' · '+fmtBytes(o.blob.size)};v.classList.remove('zoom');v.classList.add('on')}
document.addEventListener('click',e=>{const b=e.target.closest('[data-oview]');if(!b||e.target.closest('[data-odl]'))return;e.preventDefault();e.stopPropagation();openViewer(b.dataset.oview)},true);
