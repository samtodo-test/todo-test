// K5 — pure config validator. No Firebase import, registration, token or network.
// Contract: install.expectedProject and install.push (null or {firebase,vapidKey}).
(function(root,factory){
  var api=factory();
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.PushConfig=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  function own(o,k){return !!o&&Object.prototype.hasOwnProperty.call(o,k);}
  function plain(o){return !!o&&typeof o==='object'&&!Array.isArray(o);}
  function project(v){return typeof v==='string'&&/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(v);}
  function vapid(v){
    // 65-byte uncompressed P-256 public point, base64url without padding.
    // Structural check only, not cryptographic curve validation or ownership proof.
    return typeof v==='string'&&/^B[A-P][A-Za-z0-9_-]{84}[AEIMQUYcgkosw048]$/.test(v);
  }
  function validate(install){
    if(!plain(install)||!own(install,'push')||install.push===null||!project(install.expectedProject))return null;
    var p=install.push,f=p&&p.firebase;
    if(!plain(p)||!plain(f)||!vapid(p.vapidKey)||!['projectId','apiKey','appId','messagingSenderId'].every(function(k){return own(f,k);}))return null;
    if(f.projectId!==install.expectedProject||
      typeof f.apiKey!=='string'||!/^AIza[A-Za-z0-9_-]{35}$/.test(f.apiKey)||
      typeof f.messagingSenderId!=='string'||!/^\d{6,20}$/.test(f.messagingSenderId)||
      typeof f.appId!=='string'||!/^1:\d{6,20}:web:[a-fA-F0-9]{8,64}$/.test(f.appId)||
      f.appId.split(':')[1]!==f.messagingSenderId)return null;
    // FCM requires only these keys. Do not propagate arbitrary custom URLs,
    // database endpoints, private config, or unknown fields.
    var result={firebase:Object.freeze({projectId:f.projectId,apiKey:f.apiKey,appId:f.appId,messagingSenderId:f.messagingSenderId}),vapidKey:p.vapidKey};
    return Object.freeze(result);
  }
  // Both page and SW callers must validate; disabled config never calls start.
  function whenEnabled(install,start){
    var v=validate(install);
    if(!v)return {enabled:false};
    if(typeof start!=='function')return {enabled:false};
    return {enabled:true,result:start(v)};
  }
  return Object.freeze({validate:validate,whenEnabled:whenEnabled});
});
