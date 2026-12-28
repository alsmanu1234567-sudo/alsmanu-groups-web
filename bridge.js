// Discover only an address; credentials never appear in the public repository.
(() => {
  'use strict';
  if (window.MULTI_SERVER_ACTIVE) return;
  const rawFetch=window.fetch.bind(window), NativeEventSource=window.EventSource;
  const address='https://raw.githubusercontent.com/alsmanu1234567-sudo/alsmanu-groups-web/main/bot-address.json';
  const baseKey='bot_web_api_origin', tokenKey='fw_token', savedKey='bot_device_token_v1';
  const saved=localStorage.getItem(savedKey);
  if (saved) sessionStorage.setItem(tokenKey,saved); else sessionStorage.removeItem(tokenKey);
  sessionStorage.removeItem(baseKey);
  let discovery=null;
  function valid(value) {
    try {const u=new URL(value);return u.protocol==='https:' && /^[a-z0-9-]+\.trycloudflare\.com$/i.test(u.hostname) && !u.username && !u.password && !u.port && u.pathname==='/' && !u.search && !u.hash ? u.origin : ''; } catch {return '';}
  }
  function origin(){return valid(sessionStorage.getItem(baseKey)||'');}
  async function discover() {
    try {
      // Once multi-server discovery exists, a legacy bearer must not be sent to
      // whichever server most recently overwrote the old single-origin file.
      if(window.MultiServers && (await window.MultiServers.list()).length) {
        sessionStorage.removeItem(baseKey); return '';
      }
      const r=await rawFetch(address+'?v='+Date.now(),{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)});
      if(!r.ok) throw Error('no address');
      const d=await r.json(), base=valid(d.origin), expiry=Date.parse(d.expiresAt);
      if(!base || !Number.isFinite(expiry) || expiry<=Date.now()) throw Error('no address');
      sessionStorage.setItem(baseKey,base); return base;
    } catch {sessionStorage.removeItem(baseKey);return '';}
  }
  function ensureDiscovery(){return discovery ||= discover().finally(()=>{discovery=null;});}
  function apiUrl(value){const text=String(value||'');return text.startsWith('/api/') ? (origin()?origin()+text:'#') : text;}
  window.BOT_API_URL=apiUrl;
  // XHR uploads need the same asynchronous discovery that fetch already has.
  window.BOT_RESOLVE_API_URL=async value=>{
    const text=String(value||'');if(!text.startsWith('/api/'))return text;
    const base=origin()||await ensureDiscovery();
    if(!base)throw Error('تعذّر العثور على رابط البوت حالياً؛ المحرر والملف ما زالا محفوظين هنا');
    return base+text;
  };
  window.fetch=async (input,init) => {
    if(typeof input!=='string'||!input.startsWith('/api/')) return rawFetch(input,init);
    const base=origin()||await ensureDiscovery();
    if(!base) {const error=Error('مافي رابط موجود حالياً؛ شغّل البوت وانتظر إعادة المحاولة');error.code='BOT_ORIGIN_UNAVAILABLE';throw error;}
    return rawFetch(base+input,init);
  };
  if(NativeEventSource) window.EventSource=class extends NativeEventSource {constructor(url,options){super(apiUrl(url),options);}};
  let panelEl, noticeEl, noticeTimer, checking=false, firstCheck=true;
  function makePanel(){
    if(panelEl)return;
    const style=document.createElement('style');style.textContent=`#bot-connect-dialog{position:fixed;inset:0;z-index:999999;display:none;place-items:center;padding:20px;background:#050a13ef;color:#edf3ff;font-family:system-ui;direction:rtl}#bot-connect-dialog>div{width:min(480px,100%);box-sizing:border-box;background:#141d30;border:1px solid #344865;border-radius:20px;padding:24px;line-height:1.8}#bot-connect-dialog input{box-sizing:border-box;width:100%;padding:13px;border:1px solid #526986;border-radius:10px;background:#0b1220;color:white}#bot-connect-dialog button{border:0;border-radius:10px;background:#34d399;color:#052719;padding:11px 18px;font-weight:700;cursor:pointer;margin-top:12px}#bot-connect-toast{position:fixed;z-index:1000000;bottom:max(18px,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);width:max-content;max-width:calc(100vw - 32px);box-sizing:border-box;padding:10px 15px;border:1px solid var(--line,#45546e);border-radius:12px;background:var(--card,#141d30);color:var(--txt,#edf3ff);box-shadow:0 8px 28px #0004;font:600 13px/1.5 system-ui;text-align:center;direction:rtl;pointer-events:none}`;
    document.head.appendChild(style);
    panelEl=document.createElement('div');panelEl.id='bot-connect-dialog';panelEl.innerHTML='<div role="dialog" aria-modal="true"><h2>🔐 الاتصال بالبوت</h2><p id="bot-connect-result" role="status"></p><form id="bot-password-form"><label>كلمة المرور في ملف bol/باسوورد.txt</label><input id="bot-password" type="password" autocomplete="current-password" required><button>دخول</button></form><button id="bot-retry" type="button">إعادة المحاولة</button> <button data-install-app type="button">📲 تثبيت التطبيق</button></div>';
    document.body.appendChild(panelEl);
    noticeEl=document.createElement('div');noticeEl.id='bot-connect-toast';noticeEl.setAttribute('role','status');noticeEl.setAttribute('aria-live','polite');noticeEl.hidden=true;document.body.appendChild(noticeEl);
    panelEl.querySelector('#bot-retry').onclick=()=>check(true);
    panelEl.querySelector('form').onsubmit=async e=>{
      e.preventDefault();const input=panelEl.querySelector('#bot-password');
      const base=origin()||await ensureDiscovery();if(!base){notice('مافي رابط شغال حالياً. ستُعاد المحاولة تلقائياً.');return;}
      passwordPanel('جارٍ تسجيل الدخول…');
      try {const r=await rawFetch(base+'/api/webapp/password-login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:input.value}),signal:AbortSignal.timeout(15000)});const d=await r.json();if(!r.ok||!d.ok||!/^[a-f0-9]{64}$/.test(d.token||''))throw Error(d.error||'تعذر تسجيل الدخول');localStorage.setItem(savedKey,d.token);sessionStorage.setItem(tokenKey,d.token);input.value='';location.reload();}
      catch(err){passwordPanel(String(err?.message||'تعذر الاتصال'));}
    };
  }
  function notice(message){
    makePanel();clearTimeout(noticeTimer);noticeEl.textContent=message;noticeEl.hidden=false;
    noticeTimer=setTimeout(()=>{noticeEl.hidden=true;},3500);
  }
  function passwordPanel(message){
    makePanel();noticeEl.hidden=true;panelEl.querySelector('#bot-connect-result').textContent=message;panelEl.style.display='grid';
  }
  async function check(force=false){
    makePanel();if(checking || (!force && panelEl.style.display==='grid'))return;
    checking=true;
    if(firstCheck){notice('جارٍ البحث عن رابط البوت…');firstCheck=false;}
    try {
      const base=await ensureDiscovery();if(!base){notice('مافي رابط شغال حالياً. ستُعاد المحاولة تلقائياً.');return;}
      try {const probe=await rawFetch(base+'/healthz',{cache:'no-store',signal:AbortSignal.timeout(12000)});const info=await probe.json();if(!probe.ok || info.ok!==true)throw Error('offline');}
      catch {notice('مافي رابط شغال حالياً. ستُعاد المحاولة تلقائياً.');return;}
      const token=localStorage.getItem(savedKey);
      if(!token){passwordPanel('أدخل كلمة المرور مرة واحدة على هذا الجهاز.');return;}
      try {
        const r=await rawFetch(base+'/api/webapp/whoami',{headers:{'x-webapp-token':token},signal:AbortSignal.timeout(12000)});
        if(r.status===401||r.status===403){localStorage.removeItem(savedKey);sessionStorage.removeItem(tokenKey);passwordPanel('انتهى تسجيل الدخول أو تغيرت كلمة المرور.');return;}
        if(!r.ok)throw Error('offline');
        const d=await r.json();if(d.tokenValid===false){localStorage.removeItem(savedKey);sessionStorage.removeItem(tokenKey);passwordPanel('انتهى تسجيل الدخول أو تغيرت كلمة المرور.');return;}
        if(d.tokenValid!==true)throw Error('invalid response');
        panelEl.style.display='none';noticeEl.hidden=true;
      } catch {notice('تعذّر الاتصال مؤقتاً. ستُعاد المحاولة تلقائياً.');}
    } finally {checking=false;}
  }
  function init(){makePanel();check();setInterval(check,60000);}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
