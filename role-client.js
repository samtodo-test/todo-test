// K3 — UI display helpers only. Never authorize a server action with these.
(function(root,factory){
  var api=factory();
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.RoleClient=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  var fields=['owner','pricing','office'];
  function key(v){return typeof v==='string'&&v.length>0&&v.length<=128&&v.trim()===v&&!/[\x00-\x1f\x7f]/.test(v);}
  function normalize(roles){
    if(!roles||typeof roles!=='object'||Array.isArray(roles)||
      !fields.every(function(k){return Object.prototype.hasOwnProperty.call(roles,k)&&key(roles[k]);}))return null;
    return {owner:roles.owner,pricing:roles.pricing,office:roles.office};
  }
  function create(){
    var roles=null,scope=null,pending=null;
    function clear(){roles=null;scope=null;pending=null;}
    // Call on successful sign-in and installation/endpoint change. Scope is an
    // opaque fresh local reference, not a session token or persistent ID.
    function startSession(){clear();scope=Object.freeze({});return scope;}
    function beginList(session){
      if(!scope||scope!==session)return null;
      pending=Object.freeze({});return pending;
    }
    // Only feed the authenticated server's completed list response here;
    // never pass user/editable form data. Last request wins, logout invalidates.
    function applyList(session,request,response){
      if(!scope||scope!==session||!pending||pending!==request)return false;
      pending=null;
      roles=response&&Object.prototype.hasOwnProperty.call(response,'roles')?normalize(response.roles):null;
      return roles!==null;
    }
    function failedList(session,request){
      if(scope&&scope===session&&pending&&pending===request){roles=null;pending=null;}
    }
    function match(name,v){return !!roles&&key(v)&&roles[name]===v;}
    return Object.freeze({startSession:startSession,beginList:beginList,applyList:applyList,failedList:failedList,clear:clear,
      isOwnerKey:function(v){return match('owner',v);},
      isPricingKey:function(v){return match('pricing',v);},
      isOfficeSecKey:function(v){return match('office',v);}});
  }
  return Object.freeze({create:create});
});
