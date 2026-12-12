// Bridge for the AiWay Android app (window.AiWayNative exists only inside the app).
(()=>{
const NB=window.AiWayNative;if(!NB)return;
// App 1.1+ requires the per-session token the app injects into this page; 1.0 has no token argument.
const LEGACY=(()=>{try{return String(NB.version())==='1.0'}catch{return true}})();
const tok=async()=>{for(let i=0;i<40&&!window.__AIWAY_TOK;i++)await new Promise(r=>setTimeout(r,75));return window.__AIWAY_TOK||''};
const N={save:async(...a)=>LEGACY?NB.save(...a):NB.save(await tok(),...a),toast:async t=>LEGACY?NB.toast(t):NB.toast(await tok(),t),share:async t=>LEGACY?NB.share(t):NB.share(await tok(),t)};
document.documentElement.classList.add('in-app');
const BLOBS=new Map(),mk=URL.createObjectURL.bind(URL),rv=URL.revokeObjectURL.bind(URL);
URL.createObjectURL=o=>{const u=mk(o);if(o instanceof Blob)BLOBS.set(u,o);return u};
// pages revoke quickly after a.click(); keep the blob a bit longer so the bridge can read it
URL.revokeObjectURL=u=>{setTimeout(()=>{BLOBS.delete(u);rv(u)},60000)};
const b64=blob=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(String(r.result).split(',')[1]||'');r.onerror=no;r.readAsDataURL(blob)});
async function blobOf(u){if(BLOBS.has(u))return BLOBS.get(u);return (await fetch(u)).blob()}
async function save(u,name,open){try{const b=await blobOf(u);N.save(name||'download',b.type||'application/octet-stream',await b64(b),!!open)}catch(e){N.toast('تعذر حفظ الملف')}}
window.AiWaySave=save;
const click=HTMLAnchorElement.prototype.click;
HTMLAnchorElement.prototype.click=function(){const h=this.href||'';if(/^(blob|data):/.test(h)&&(this.hasAttribute('download')||h.startsWith('blob:'))){save(h,this.getAttribute('download'),false);return}return click.call(this)};
document.addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('a[href]');if(!a)return;const h=a.href;if(/^(blob|data):/.test(h)){e.preventDefault();save(h,a.getAttribute('download'),!a.hasAttribute('download'))}},true);
// window.open(blob:…) would replace the app page: open the file with an Android app instead
const op=window.open;window.open=function(u,...r){if(typeof u==='string'&&/^(blob|data):/.test(u)){save(u,'',true);return null}return op.call(window,u,...r)};
if(navigator.share==null)navigator.share=async d=>N.share([d?.title,d?.text,d?.url].filter(Boolean).join('\n'));
// Back button: close the top overlay if one is open
window.AiWayBack=()=>{const els=[...document.querySelectorAll('.on,.open,dialog[open]')].filter(e=>{const s=getComputedStyle(e);return(s.position==='fixed'||e.tagName==='DIALOG')&&s.display!=='none'&&s.visibility!=='hidden'&&e.offsetWidth>0});if(!els.length)return'none';
 const top=els.sort((a,b)=>(parseInt(getComputedStyle(b).zIndex)||0)-(parseInt(getComputedStyle(a).zIndex)||0))[0];
 document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
 setTimeout(()=>{if(top.isConnected&&top.matches('.on,.open,dialog[open]')&&top.offsetWidth){const x=top.querySelector('[data-ivx],[aria-label="إغلاق"],[data-close],.close');if(x)x.click();else{top.classList.remove('on','open');top.tagName==='DIALOG'&&top.close()}}},80);return'closed'};
})();
