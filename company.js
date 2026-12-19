/* Universal company configuration. ES2017; no dependencies.
 * Public branding only. Never pass private settings, sessions or secrets here.
 */
(function (global) {
  'use strict';
  var KEY = 'co_v1', SCHEMA = 1, MAX_AGE = 7 * 24 * 60 * 60 * 1000;
  var fields = ['appName','companyName','brandName','legalName','legalNameFull','phone','email',
    'website','addressLine','tagline','language','tz','logoUrl'];
  var state = Object.freeze({ready:false, schema:SCHEMA, appName:'Not configured'});
  var generation = 0, endpoint = '', source = 'none';
  function httpsUrl(value) {
    if (typeof value !== 'string' || !value) return '';
    try {
      var u = new URL(value);
      return u.protocol === 'https:' && !u.username && !u.password ? u.href : '';
    } catch (_) { return ''; }
  }
  function serverKey(value) {
    var url = httpsUrl(value);
    if (!url) throw new Error('Invalid HTTPS server URL');
    var u = new URL(url);
    if (u.hash || u.search) throw new Error('Use the deployment URL without a query or fragment');
    return u.href;
  }
  function safeText(v) { return typeof v === 'string' ? v.slice(0, 4096) : ''; }
  function color(v) { return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : ''; }
  function clean(raw) {
    if (!raw || raw.schema !== SCHEMA || raw.ready !== true ||
        typeof raw.companyName !== 'string' || !raw.companyName.trim() ||
        typeof raw.appName !== 'string' || !raw.appName.trim()) return null;
    var out = {ready:true, schema:SCHEMA};
    fields.forEach(function (k) { out[k] = safeText(raw[k]); });
    out.website = httpsUrl(raw.website);
    out.logoUrl = httpsUrl(raw.logoUrl);
    // Only business contact email; no arbitrary mailto parameters.
    if (!/^[^\s@?&#;]+@[^\s@?&#;]+\.[^\s@?&#;]+$/.test(out.email)) out.email = '';
    out.colors = {};
    var c = raw.colors;
    if (c && typeof c === 'object') {
      ['primary','secondary','accent','theme','themeColor','background','text'].forEach(function (k) {
        var v = color(c[k]); if (v) out.colors[k] = v;
      });
    }
    Object.freeze(out.colors);
    return Object.freeze(out);
  }
  function storageGet() {
    try { return JSON.parse(global.localStorage.getItem(KEY) || 'null'); }
    catch (_) { return null; }
  }
  function storageSet(v) {
    try { global.localStorage.setItem(KEY, JSON.stringify(v)); } catch (_) {}
  }
  function eraseMatching(url) {
    var x = storageGet();
    if (x && x.endpoint === url) {
      try { global.localStorage.removeItem(KEY); } catch (_) {}
    }
  }
  function readCache(url) {
    var x = storageGet(), age = x && Date.now() - x.savedAt;
    if (!x || x.endpoint !== url || !Number.isFinite(age) || age < 0 || age > MAX_AGE) return null;
    return clean(x.data);
  }
  function neutral() {
    state = Object.freeze({ready:false,schema:SCHEMA,appName:'Not configured'});
    source = 'none';
  }
  function publish(raw, from) {
    state = raw; source = from; return state;
  }
  // A transport error or 5xx allows fallback. A deliberate NOT_CONFIGURED,
  // 4xx, malformed response, or schema mismatch does NOT.
  async function loadCompany(serverUrl) {
    var seq = ++generation, url;
    neutral();
    try { url = serverKey(serverUrl); }
    catch (_) { endpoint = ''; if (global.document) applyBranding(global.document); return state; }
    endpoint = url;
    /* Claude: show a valid cached brand for this exact server at once (no 'Not configured' flash); the network answer below still wins. Branding only – never authorization. */
    var early = readCache(url); if (early) publish(early, 'cache');
    if (global.document) applyBranding(global.document);
    var controller = typeof global.AbortController === 'function' ? new global.AbortController() : null;
    var timeout;
    function current() { return seq === generation; }
    function stale() { return Object.freeze({ready:false,schema:SCHEMA,appName:'Not configured',superseded:true}); }
    function offline() {
      if (!current()) return stale();
      var cached = readCache(url);
      return cached ? publish(cached,'cache') : state;
    }
    function rejected() {
      if (!current()) return stale();
      eraseMatching(url); neutral(); return state;
    }
    try {
      // text/plain avoids a JSON Content-Type CORS preflight for Apps Script.
      var options = {method:'POST', headers:{'Content-Type':'text/plain;charset=UTF-8'},
        body:JSON.stringify({action:'publicConfig'}), credentials:'omit', cache:'no-store',
        redirect:'follow', referrerPolicy:'no-referrer'};
      if (controller) options.signal = controller.signal;
      var request = (async function () {
        var r = await global.fetch(url, options);
        if (r.status >= 500) return {transient:true};
        if (!r.ok) return {invalid:true};
        try { return {payload:await r.json()}; } catch (_) { return {invalid:true}; }
      })();
      var r = await Promise.race([request,new Promise(function (_, reject) {
        timeout = global.setTimeout(function () {
          if (controller) controller.abort();
          reject(new Error('Configuration request timed out'));
        }, 8000);
      })]);
      if (!current()) return stale();
      if (r.transient) return offline();
      var data = !r.invalid && r.payload && r.payload.ok === true && clean(r.payload.data);
      if (!data) return rejected();
      storageSet({endpoint:url,savedAt:Date.now(),data:data});
      try { if (global.caches) global.caches.open('co-public').then(function (c) { return c.put('./__co_public.json', new Response(JSON.stringify({appName:data.appName, phone:data.phone}), {headers:{'content-type':'application/json'}})); }).catch(function () {}); } catch (_) {}
      return publish(data,'network');
    } catch (_) { return offline(); }
    finally { global.clearTimeout(timeout); }
  }
  function t(k) {
    return fields.indexOf(k) !== -1 ? safeText(state[k]) : '';
  }
  function telLink() {
    var p = t('phone').trim();
    // No extensions, URI parameters or arbitrary scheme injection.
    if (!/^\+?[0-9().\s-]+$/.test(p)) return '';
    var digits = p.replace(/\D/g,'');
    return digits.length >= 7 && digits.length <= 15 ? 'tel:' + (p[0]==='+'?'+':'') + digits : '';
  }
  var CO = {
    t:t, fmtPhone:function () { return t('phone'); },
    addressLine:function () { return t('addressLine'); }, telLink:telLink,
    get ready(){return state.ready;}, get schema(){return SCHEMA;},
    get source(){return source;}, get endpoint(){return endpoint;},
    get data(){return state;}
  };
  Object.freeze(CO);
  function coFill(template) {
    // TEXT ONLY. For HTML templates escape the result or use textContent.
    return String(template).replace(/\{([A-Za-z][A-Za-z0-9]*)\}/g,function (all,k) {
      return fields.indexOf(k) !== -1 ? t(k) : all;
    });
  }
  function select(root, selector, fn) {
    if (root.matches && root.matches(selector)) fn(root);
    Array.prototype.forEach.call(root.querySelectorAll(selector),fn);
  }
  function applyBranding(root) {
    var doc = global.document;
    root = root || doc;
    if (!root || !doc) return state.ready;
    select(root,'[data-co]',function (el) { el.textContent = t(el.getAttribute('data-co')); });
    select(root,'[data-co-href]',function (el) {
      var type = el.getAttribute('data-co-href'), href = '';
      if (type === 'tel') href = telLink();
      if (type === 'mailto' && t('email')) href = 'mailto:' + t('email');
      if (type === 'website') href = t('website');
      if (href && state.ready) el.setAttribute('href',href);
      else el.removeAttribute('href');
    });
    select(root,'[data-co-src="logoUrl"]',function (el) {
      if (state.ready && t('logoUrl') && el.tagName === 'IMG') el.setAttribute('src',t('logoUrl'));
      else el.removeAttribute('src');
    });
    doc.title = t('appName') || 'Not configured';
    var c = state.colors || {};
    var primary = c.primary || '#16836d';
    var theme = c.themeColor || c.theme || primary;
    var meta = doc.querySelector('meta[name="theme-color"]');
    if (!meta && doc.head) {
      meta = doc.createElement('meta'); meta.setAttribute('name','theme-color'); doc.head.appendChild(meta);
    }
    if (meta) meta.setAttribute('content',theme);
    if (doc.documentElement) {
      var style = doc.documentElement.style;
      style.setProperty('--co-primary',primary);
      ['secondary','accent','background','text'].forEach(function (k) {
        if (c[k]) style.setProperty('--co-'+k,c[k]); else style.removeProperty('--co-'+k);
      });
      // The app's name for CSS text (e.g. the tab-bar title): a quoted CSS string.
      if (state.ready && t('appName')) style.setProperty('--co-app-name', JSON.stringify(t('appName'))); else style.removeProperty('--co-app-name');
      // App must keep all private views hidden until auth succeeds independently.
      doc.documentElement.setAttribute('data-company-ready',String(state.ready));
    }
    select(root,'[data-co-ready]',function (el) { el.hidden = !state.ready; });
    select(root,'[data-co-unconfigured]',function (el) {
      el.hidden = state.ready;
      if (!state.ready) el.textContent = 'Not configured. Contact your administrator.';
    });
    if (!state.ready && root === doc && !doc.querySelector('[data-co-unconfigured]') && doc.body) {
      var banner = doc.createElement('div');
      banner.setAttribute('data-co-unconfigured','');
      banner.setAttribute('role','alert');
      banner.textContent = 'Not configured. Contact your administrator.';
      doc.body.insertBefore(banner,doc.body.firstChild);
    }
    return state.ready;
  }
  global.loadCompany = loadCompany;
  global.CO = CO;
  global.coFill = coFill;
  global.applyBranding = applyBranding;
}(typeof window !== 'undefined' ? window : globalThis));

/* Universal display names (L20). The app's texts, Spanish words (es.js) and What's new cards were written with the first
   company's names and keep them as their lookup keys. An installation lists its own names in install.js, e.g.
   names: { "Yossi": "Dana", "SAM Works": "Crewboard" }. T() passes every shown text through coName. No list = texts unchanged. */
(function (global) {
  'use strict';
  var M = null, RX = null, C = Object.create(null), N = 0;
  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function init() {
    if (M !== null) return; M = Object.create(null);
    var n = (global.SAMW_INSTALL || {}).names;
    if (n && typeof n === 'object' && !Array.isArray(n)) Object.keys(n).forEach(function (k) {
      if (typeof n[k] === 'string' && k.length >= 2 && k.length <= 60 && n[k] !== k) M[k] = n[k].slice(0, 60);
    });
    var ks = Object.keys(M).sort(function (a, b) { return b.length - a.length; });
    RX = ks.length ? new RegExp('(^|[^A-Za-z0-9_])(' + ks.map(esc).join('|') + ')(?![A-Za-z0-9_])', 'g') : null;
  }
  global.coName = function (s) {
    init(); if (!RX || typeof s !== 'string' || !s) return s;
    if (s in C) return C[s];
    var r = s.replace(RX, function (a, p, k) { return p + M[k]; });
    if (N < 5000) { C[s] = r; N++; }
    return r;
  };
})(typeof window !== 'undefined' ? window : this);

/* Universal page title: install.js title (e.g. "Crewboard TEST"), else the saved public app name; the page itself only says "App". */
(function (global) {
  try {
    var d = global.document; if (!d) return;
    var t = (global.SAMW_INSTALL || {}).title;
    if (typeof t !== 'string' || !t) { try { var c = JSON.parse(global.localStorage.getItem('co_v1') || 'null'), srv = (global.SAMW_INSTALL || {}).server; t = c && c.endpoint === srv && c.data && c.data.appName; } catch (e) {} /* only this installation's saved name */ }
    if (typeof t !== 'string' || !t) return; t = t.replace(/[<>"\n]/g, '').slice(0, 40);
    d.title = t; var m = d.querySelector('meta[name="apple-mobile-web-app-title"]'); if (m) m.setAttribute('content', t);
  } catch (e) {}
})(typeof window !== 'undefined' ? window : this);
