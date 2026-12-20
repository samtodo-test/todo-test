var SCOPE=self.registration.scope,SP=new URL(SCOPE).pathname; // e.g. https://…github.io/todo-test/ and /todo-test/ (review #180)
// No signal the very first time and nothing saved yet: a small page that says so, instead of a blank screen (review #176)
function offlinePage(){ /* universal: name and phone from the company's public brand that company.js saved (Cache 'co-public'); none saved → neutral page */
  function esc(v){return String(v||'').replace(/[&<>"']/g,function(c){return '&#'+c.charCodeAt(0)+';';});}
  return caches.open('co-public').then(function(c){return c.match('./__co_public.json');}).then(function(r){return r?r.json():{};}).catch(function(){return {};}).then(function(co){var nm=esc(co.appName||'App'),ph=String(co.phone||''),dg=ph.replace(/\D/g,'');
  return new Response('<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+nm+'</title></head>'+
  '<body style="margin:0;font-family:system-ui,sans-serif;background:#e6f6f1;color:#0b2f29;display:flex;min-height:100vh;align-items:center;justify-content:center"><div style="max-width:360px;padding:28px;text-align:center">'+
  '<h1 style="font-size:24px;margin:0 0 10px">'+nm+'</h1><p style="font-size:18px;font-weight:700;margin:0 0 6px">No internet connection</p><p style="margin:0 0 14px">The app needs internet the first time it opens. Turn on Wi-Fi or data and tap Try again.</p>'+
  '<p style="font-size:18px;font-weight:700;margin:0 0 6px">Sin conexión a internet</p><p style="margin:0 0 18px">La app necesita internet la primera vez que se abre. Activa el Wi-Fi o los datos y toca Intentar otra vez.</p>'+
  '<button onclick="location.reload()" style="font:inherit;font-weight:800;font-size:17px;padding:14px 22px;border:0;border-radius:14px;background:#1b8f7b;color:#fff;width:100%">Try again · Intentar otra vez</button>'+
  (dg.length>=10&&dg.length<=15?'<p style="margin:18px 0 0"><a href="tel:+'+(dg.length===10?'1'+dg:dg)+'" style="color:#0e6b5c;font-weight:700">Call the office · Llamar a la oficina<br>'+esc(ph)+'</a></p>':'')+'</div></body></html>',{headers:{'content-type':'text/html; charset=utf-8'}});});}
// Phone ↔ app (the owner, Dec 6): a notification swiped away (or tapped) on the phone also closes its card in the app.
/* ChatGPT idea 805: two notifications closed at the same moment are saved one after the other, so neither is lost */
var NCQ=Promise.resolve();function ncSave(n){NCQ=NCQ.then(function(){return ncSave0(n);},function(){return ncSave0(n);});return NCQ;}
function ncSave0(n){var d=n.data||{},f=d.FCM_MSG||{},nt=f.notification||{},rec={t:n.title||nt.title||'',tag:n.tag||'',at:Date.now()};
  return caches.open('sam-notif').then(function(c){return c.match('closed').then(function(r){return r?r.json():[];}).catch(function(){return [];}).then(function(a){a=(a||[]).filter(function(x){return Date.now()-x.at<3*864e5;});a.push(rec);a=a.slice(-80);return c.put('closed',new Response(JSON.stringify(a),{headers:{'content-type':'application/json'}}));});})
    .then(function(){return self.clients.matchAll({type:'window',includeUncontrolled:true});}).then(function(l){l.forEach(function(c){c.postMessage({type:'nclosed',t:rec.t,tag:rec.tag});});}).catch(function(){});}
self.addEventListener('notificationclose',function(e){e.waitUntil(ncSave(e.notification));});
// Tapping a notification opens the app right on the thing it is about (registered before Firebase so it runs first).
self.addEventListener('notificationclick',function(e){
  var d=e.notification.data||{},f=d.FCM_MSG||{},go=d.go||(f.data&&f.data.go)||'',gt=d.gt||(f.data&&f.data.gt)||'',gm=d.gm||(f.data&&f.data.gm)||'';
  if(!go){try{go=new URL((f.fcmOptions&&f.fcmOptions.link)||(f.notification&&f.notification.click_action)||'x:').searchParams.get('go')||'';}catch(x){}}
  e.stopImmediatePropagation();e.notification.close();e.waitUntil(ncSave(e.notification));
  /* Dec 17 notifications: opening one notification = that thing is seen – the other notifications about the same thing (same chat / task / estimate) close too */
  if(/:/.test(go))e.waitUntil(self.registration.getNotifications().then(function(ns){return Promise.all(ns.map(function(n){var x=n.data||{},y=x.FCM_MSG||{};if((x.go||(y.data&&y.data.go)||'')===go){n.close();return ncSave(n);}}));}).catch(function(){})); /* Dec 17 bug fix: n.close() fires no notificationclose, so each one closed here is saved as closed too (closes its card in the app) */
  var url=SCOPE+(go?'?go='+encodeURIComponent(go)+(gt?'&gt='+encodeURIComponent(gt):'')+(gm?'&gm='+encodeURIComponent(gm):''):'');
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(function(list){
    for(var i=0;i<list.length;i++){if(list[i].url.indexOf(SCOPE)===0&&!/\/sign\.html/.test(new URL(list[i].url).pathname)&&'focus' in list[i]){ /* Dec 17 bug fix: a customer signing page open in a tab is not the app */list[i].postMessage({type:'go',go:go,gt:gt,gm:gm});return list[i].focus();}}
    return self.clients.openWindow(url);
  }));
});
/* Dec 17 the owner (Q17): a silent 'close' push – the person saw it on another phone: close the same notifications here and show nothing.
   Registered before Firebase, so Firebase never handles it (data-only: {kind:'close', close:'[{tag,go}]'}). */
function swGoOf(n){var d=n.data||{},f=d.FCM_MSG||{};return String(d.go||(f.data&&f.data.go)||'');}
function swTagHit(tg,go){var p=String(go).split(':'),k=p[0],id=p.slice(1).join(':');if(!id||!tg)return false;if(k==='chat')return tg==='chat-'+id||tg.indexOf(id+'-')===0;if(k==='task')return tg.indexOf(id+'-')===0||tg.indexOf('rem-'+id+'-')===0;if(k==='est')return tg==='est-'+id||tg==='sign-'+id;return false;}
self.addEventListener('push',function(e){var p=null;try{p=e.data?e.data.json():null;}catch(x){return;}var d=(p&&p.data)||p||{};if(!d||d.kind!=='close')return;
  e.stopImmediatePropagation();var L=[];try{L=JSON.parse(d.close||'[]')||[];}catch(x){}if(!Array.isArray(L))L=[];
  e.waitUntil(self.registration.getNotifications().then(function(ns){return Promise.all(ns.map(function(n){var g=swGoOf(n),tg=String(n.tag||'');if(L.some(function(x){return x&&((x.tag&&x.tag===tg)||(x.go&&(x.go===g||swTagHit(tg,x.go))));})){n.close();return ncSave(n);}}));}).catch(function(){})
    .then(function(){return self.clients.matchAll({type:'window',includeUncontrolled:true});}).then(function(cl){cl.forEach(function(c){c.postMessage({type:'nclose',close:L});});}).catch(function(){}));});
/* Push: ONLY this installation's own Firebase project, from its install.js (same folder; public settings, no secrets).
   No push settings -> no Firebase at all. The shared file never names any company's project. */
try { importScripts('install.js'); } catch (x) {}
var SWPUSH = (function () { var i = self.SAMW_INSTALL || {}, p = i.push, f = p && p.firebase;
  if (!f || typeof f !== 'object') return null;
  if (!/^[a-z0-9-]{4,40}$/.test(String(f.projectId)) || !/^AIza[A-Za-z0-9_-]{35}$/.test(String(f.apiKey)) || !/^\d{6,20}$/.test(String(f.messagingSenderId)) ||
    !/^1:\d{6,20}:web:[a-f0-9]{6,40}$/.test(String(f.appId)) || String(f.appId).split(':')[1] !== String(f.messagingSenderId)) return null;
  if (i.expectedProject && i.expectedProject !== f.projectId) return null;
  return f; })();
if (SWPUSH) {
  importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
  importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');
  firebase.initializeApp({ apiKey: SWPUSH.apiKey, authDomain: SWPUSH.projectId + '.firebaseapp.com', projectId: SWPUSH.projectId, storageBucket: SWPUSH.projectId + '.firebasestorage.app', messagingSenderId: SWPUSH.messagingSenderId, appId: SWPUSH.appId });
  firebase.messaging();
}
/* Dec 17 speed: the app is in parts (index.html + app.js + es.js + wn.js, each with ?v=<its own version>). A page is saved only together with its app.js and es.js,
   so the saved app always opens with no signal. These files never change under the same ?v=, so the saved copy is used at once. */
var ASSET_RE=/(?:app|es|wn)\.js\?v=[0-9a-z]+/g;
function assetsOf(tx,all){return (String(tx).match(ASSET_RE)||[]).filter(function(u,i,a){return a.indexOf(u)===i&&(all||!/^wn\./.test(u));}).map(function(u){return SCOPE+u;});}
var INFL={}; /* one download per file, even when the page and the saving ask for it at the same moment */
function getAsset(c,url){if(INFL[url])return INFL[url];var p=INFL[url]=c.match(url,{ignoreVary:true}).then(function(m){if(m)return;return fetch(url,{credentials:'same-origin'}).then(function(r){if(!r||!r.ok)throw new Error('asset '+url);return c.put(url,r);});});p.then(function(){delete INFL[url];},function(){delete INFL[url];});return p;}
function saveAssets(c,tx){return Promise.all(assetsOf(tx).map(function(url){return getAsset(c,url);}));}
function dropOldAssets(c,keep){return c.keys().then(function(ks){return Promise.all(ks.filter(function(k){return /\/(app|es|wn)\.js\?v=/.test(k.url)&&keep.indexOf(k.url)<0;}).map(function(k){return c.delete(k);}));}).catch(function(){});}
self.addEventListener('install',function(e){self.skipWaiting();e.waitUntil(caches.open(CACHE).then(function(c){return c.match(SP).then(function(have){if(have)return have.text().then(function(tx){return saveAssets(c,tx);});return fetch(SCOPE,{cache:'no-cache',credentials:'same-origin'}).then(function(r){if(r&&r.ok){var cp=r.clone();return r.text().then(function(tx){return saveAssets(c,tx).then(function(){return c.put(SP,cp);});});}});});}).catch(function(){}));});
self.addEventListener('activate',function(e){e.waitUntil(caches.keys().then(function(ks){return Promise.all(ks.filter(function(k){return /^sam-test-v/.test(k)&&k!==CACHE;}).map(function(k){return caches.delete(k);}));}).catch(function(){}).then(function(){return self.clients.claim();}));}); // old saved copies are removed when the cache name changes (the shared-PDF cache stays)
// Keep the app on the phone so it opens right away: try the network, but if it is slow (bad signal) show the saved copy after 2 seconds.
// The network answer still updates the saved copy, and the app reloads itself when a new version is out.
var CACHE='sam-test-v5'; /* Dec 17 speed: the app is in parts now */ /* Dec 17 the owner: bumped */ /* Dec 17 bug fix: bumped */ /* Dec 17 notifications: bumped with the notification change */
self.addEventListener('fetch',function(e){
  var r=e.request;if(r.method!=='GET')return;var u=new URL(r.url);
  if(u.origin!==self.location.origin||u.pathname.indexOf(SP)!==0||/version\.json/.test(u.pathname))return;
  if(u.pathname.indexOf('/todo/beta')===0)return; // the TEST app has its own
  if(/\/sign\.html$/.test(u.pathname))return; // Dec 10: the customer signing page is never the app (and never cached as the app)
  if(u.searchParams.has('swskip'))return; // client-core #36: the app fetches a new version straight from the network before reloading
  var app=u.pathname===SP||u.pathname===SP+'index.html';if(r.mode==='navigate'&&!app)return; /* Dec 17 bug fix: only the app page itself is saved as the app; other pages go straight to the network */
  var nav=app,key=nav?SP:r;
  if(!nav&&/\/(app|es|wn)\.js$/.test(u.pathname)&&u.searchParams.has('v')){ /* Dec 17 speed: app.js / es.js / wn.js – the saved copy at once (a new version has a new ?v=) */
    e.respondWith(caches.open(CACHE).then(function(c){return c.match(r,{ignoreVary:true}).then(function(m){if(m)return m;return getAsset(c,u.href).then(function(){return c.match(u.href,{ignoreVary:true});}).then(function(m2){return m2||fetch(r);});});}).catch(function(){return fetch(r);}));return;}
  if(!nav&&/\.(png|jpe?g|svg|ico|webp|webmanifest)$|\/pdf(\.worker)?\.min\.js$|\/manifest\.json$/i.test(u.pathname)){ /* icons, pdf.js, manifest: the saved copy at once; refreshed in the background once a day */
    e.respondWith(caches.match(r).then(function(m){function get(){return fetch(r).then(function(res){if(res&&res.ok){var cp=res.clone();caches.open(CACHE).then(function(c){return c.put(r,cp);}).catch(function(){});}return res;});}
      if(m){var age=Date.now()-(Date.parse(m.headers.get('date')||'')||0);if(age>864e5)e.waitUntil(get().catch(function(){}));return m;}
      return get();}).catch(function(){return fetch(r);}));return;}
  var net=(nav?fetch(u.origin+u.pathname,{cache:'no-cache',credentials:'same-origin'}):fetch(r)).then(function(res){if(res&&res.ok){var cp=res.clone(),ct=nav?res.clone():null;e.waitUntil(caches.open(CACHE).then(function(c){return c.match(key).then(function(old){var vo=function(x){return x&&x.headers?(x.headers.get('etag')||x.headers.get('last-modified')||''):'';},a=vo(old),b=vo(cp);if(a&&b&&a===b)return;
      if(!nav)return c.put(key,cp);
      /* Dec 17 speed: the new page is saved only after its app.js / es.js are saved; the parts of this page and the one before are kept, older ones are removed */
      return Promise.all([ct.text(),old?old.text():'']).then(function(t){return saveAssets(c,t[0]).then(function(){return c.put(key,cp);}).then(function(){return dropOldAssets(c,assetsOf(t[0],1).concat(assetsOf(t[1],1)));});});}).catch(function(){});}));}return res;}); /* client-core #48: the same file is not written again */
  e.waitUntil(net.catch(function(){}));
  var saved=caches.match(key);
  e.respondWith(new Promise(function(done){var over=false;function give(x){if(!over&&x){over=true;done(x);}}
    net.then(function(res){if(res&&res.ok)give(res);else saved.then(function(m){give(m||res);});} /* a GitHub error page (404/500 while it updates) never replaces the working saved copy (one-pass review) */,function(){saved.then(function(m){give(m);if(!over){if(nav)caches.match(SP).then(function(m2){give(m2||offlinePage());});else give(Response.error());}}); /* client-core #47: only a page request may get the saved app page */});
    setTimeout(function(){saved.then(give);},nav?400:1500); /* Dec 8 list: a saved file is used after 1.5 s of weak signal (was 4 s) */})); /* weak signal: the saved app opens after 0.4 s (was 2 s); the new one still loads in the background and the app reloads itself when a new version is out */
});


// A PDF shared into the app (Share → SAM TEST): keep it, then open the app to pick the estimate
self.addEventListener('fetch',function(e){var u=new URL(e.request.url);if(e.request.method!=='POST'||u.pathname.slice(-13)!=="/share-target")return;
  e.respondWith(e.request.formData().then(function(fd){var f=fd.get('file');if(!f||typeof f==='string')return false;
    return caches.open('sam-share').then(function(c){return c.put('shared-file',new Response(f,{headers:{'content-type':f.type||'application/pdf','x-name':encodeURIComponent(f.name||'Estimate.pdf')}}));}).then(function(){return true;});
  }).catch(function(){return false;}).then(function(ok){return Response.redirect(new URL(ok?'./?share=1':'./?share=0',self.registration.scope).href,303);}));}); // review #179: not saved → share=0 and the app says so
