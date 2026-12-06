// Phone ↔ app (Yossi, Dec 6): a notification swiped away (or tapped) on the phone also closes its card in the app.
function ncSave(n){var d=n.data||{},f=d.FCM_MSG||{},nt=f.notification||{},rec={t:n.title||nt.title||'',tag:n.tag||'',at:Date.now()};
  return caches.open('sam-notif').then(function(c){return c.match('closed').then(function(r){return r?r.json():[];}).catch(function(){return [];}).then(function(a){a=(a||[]).filter(function(x){return Date.now()-x.at<3*864e5;});a.push(rec);a=a.slice(-80);return c.put('closed',new Response(JSON.stringify(a),{headers:{'content-type':'application/json'}}));});})
    .then(function(){return self.clients.matchAll({type:'window',includeUncontrolled:true});}).then(function(l){l.forEach(function(c){c.postMessage({type:'nclosed',t:rec.t,tag:rec.tag});});}).catch(function(){});}
self.addEventListener('notificationclose',function(e){e.waitUntil(ncSave(e.notification));});
// Tapping a notification opens the app right on the thing it is about (registered before Firebase so it runs first).
self.addEventListener('notificationclick',function(e){
  var d=e.notification.data||{},f=d.FCM_MSG||{},go=d.go||(f.data&&f.data.go)||'',gt=d.gt||(f.data&&f.data.gt)||'';
  if(!go){try{go=new URL((f.fcmOptions&&f.fcmOptions.link)||(f.notification&&f.notification.click_action)||'x:').searchParams.get('go')||'';}catch(x){}}
  e.stopImmediatePropagation();e.notification.close();e.waitUntil(ncSave(e.notification));
  var url='https://samtodo-test.github.io/todo-test/'+(go?'?go='+encodeURIComponent(go)+(gt?'&gt='+encodeURIComponent(gt):''):'');
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(function(list){
    for(var i=0;i<list.length;i++){if(list[i].url.indexOf('/todo-test/')>=0&&'focus' in list[i]){list[i].postMessage({type:'go',go:go,gt:gt});return list[i].focus();}}
    return self.clients.openWindow(url);
  }));
});
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');
firebase.initializeApp({apiKey:"AIzaSyC_2FSwxf4zIPNoT_VGQ5NpgG7-YZ0CiGU",authDomain:"sam-to-do.firebaseapp.com",projectId:"sam-to-do",storageBucket:"sam-to-do.firebasestorage.app",messagingSenderId:"853325320603",appId:"1:853325320603:web:053bfc903ff3ccb4f2513e"});
firebase.messaging();
self.addEventListener('install',function(){self.skipWaiting();});
self.addEventListener('activate',function(e){e.waitUntil(caches.keys().then(function(ks){return Promise.all(ks.filter(function(k){return /^sam-test-v/.test(k)&&k!==CACHE;}).map(function(k){return caches.delete(k);}));}).catch(function(){}).then(function(){return self.clients.claim();}));}); // old saved copies are removed when the cache name changes (the shared-PDF cache stays)
// Keep the app on the phone so it opens right away: try the network, but if it is slow (bad signal) show the saved copy after 2 seconds.
// The network answer still updates the saved copy, and the app reloads itself when a new version is out.
var CACHE='sam-test-v1';
self.addEventListener('fetch',function(e){
  var r=e.request;if(r.method!=='GET')return;var u=new URL(r.url);
  if(u.origin!==self.location.origin||u.pathname.indexOf('/todo-test/')!==0||/version\.json/.test(u.pathname))return;
  if(u.pathname.indexOf('/todo/beta')===0)return; // the TEST app has its own
  var nav=r.mode==='navigate'||/\/todo-test\/(index\.html)?$/.test(u.pathname),key=nav?'/todo-test/':r;
  var net=(nav?fetch(u.origin+u.pathname,{cache:'no-cache',credentials:'same-origin'}):fetch(r)).then(function(res){if(res&&res.ok){var cp=res.clone();e.waitUntil(caches.open(CACHE).then(function(c){return c.put(key,cp);}));}return res;});
  e.waitUntil(net.catch(function(){}));
  var saved=caches.match(key);
  e.respondWith(new Promise(function(done){var over=false;function give(x){if(!over&&x){over=true;done(x);}}
    net.then(function(res){if(res&&res.ok)give(res);else saved.then(function(m){give(m||res);});} /* a GitHub error page (404/500 while it updates) never replaces the working saved copy (one-pass review) */,function(){saved.then(function(m){give(m);if(!over)caches.match('/todo-test/').then(function(m2){give(m2||Response.error());});});});
    setTimeout(function(){saved.then(give);},nav?400:4000);})); /* weak signal: the saved app opens after 0.4 s (was 2 s); the new one still loads in the background and the app reloads itself when a new version is out */
});


// A PDF shared into the app (Share → SAM TEST): keep it, then open the app to pick the estimate
self.addEventListener('fetch',function(e){var u=new URL(e.request.url);if(e.request.method!=='POST'||u.pathname.slice(-13)!=="/share-target")return;
  e.respondWith(e.request.formData().then(function(fd){var f=fd.get('file');if(!f||typeof f==='string')return null;
    return caches.open('sam-share').then(function(c){return c.put('shared-file',new Response(f,{headers:{'content-type':f.type||'application/pdf','x-name':encodeURIComponent(f.name||'Estimate.pdf')}}));});
  }).catch(function(){}).then(function(){return Response.redirect(new URL('./?share=1',self.registration.scope).href,303);}));});
