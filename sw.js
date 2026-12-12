/* AiWay service worker: offline app shell (network-first, so updates arrive immediately) + notification clicks.
   API calls and other sites are never cached. */
const V='aiway-v11',SHELL=['/','/index.html','/manifest.webmanifest','/icons/icon-192.png',"/css/fonts.css","/css/base.css","/css/layout.css","/css/agent.css","/css/features.css","/js/prices.js","/js/config.js","/core/caps.js","/core/context.js","/core/provider.js","/core/registry.js","/core/run.js","/core/loop.js","/js/store.js","/js/attach.js","/js/memory.js","/vendor/dompurify/purify.min.js","/js/ui.js","/js/search.js","/js/llm.js","/js/workspace.js","/js/review.js","/js/files-ui.js","/js/agents.js","/js/mcp.js","/js/settings.js","/js/voice.js","/js/economy.js","/js/cloud-sandbox.js","/js/personal.js","/js/extras.js",'/js/plus.js','/js/ask.js','/js/image.js','/js/app.js'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll([...new Set(SHELL)]).catch(()=>{})).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);
  if(r.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/api/'))return;
  e.respondWith(fetch(r).then(res=>{if(res.ok&&res.type==='basic'){const cp=res.clone();caches.open(V).then(c=>c.put(r,cp))}return res})
    .catch(()=>caches.match(r,{ignoreSearch:true}).then(m=>m||(r.mode==='navigate'?caches.match('/index.html'):Response.error()))))});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{for(const c of cs)if('focus'in c)return c.focus();return self.clients.openWindow('/')}))});
