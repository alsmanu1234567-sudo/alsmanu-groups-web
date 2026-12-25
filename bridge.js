// Discover only an address; credentials never appear in the public repository.
(() => {
  'use strict';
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
  window.fetch=async (input,init) => {
    if(typeof input!=='string'||!input.startsWith('/api/')) return rawFetch(input,init);
    const base=origin()||await ensureDiscovery();
    if(!base) throw Error('مافي رابط موجود حالياً؛ شغّل البوت وانتظر إعادة المحاولة');
    return rawFetch(base+input,init);
  };
  if(NativeEventSource) window.EventSource=class extends NativeEventSource {constructor(url,options){super(apiUrl(url),options);}};
  let panelEl;
  function show(message,needsPassword=false){
    if(!panelEl){
      const style=document.createElement('style');style.textContent=`#bot-connect-dialog{position:fixed;inset:0;z-index:999999;display:grid;place-items:center;padding:20px;background:#050a13ef;color:#edf3ff;font-family:system-ui;direction:rtl}#bot-connect-dialog>div{width:min(480px,100%);box-sizing:border-box;background:#141d30;border:1px solid #344865;border-radius:20px;padding:24px;line-height:1.8}#bot-connect-dialog input{box-sizing:border-box;width:100%;padding:13px;border:1px solid #526986;border-radius:10px;background:#0b1220;color:white}#bot-connect-dialog button,#bot-logout{border:0;border-radius:10px;background:#34d399;color:#052719;padding:11px 18px;font-weight:700;cursor:pointer;margin-top:12px}#bot-logout{position:fixed;z-index:9999;bottom:12px;left:12px}`;
      document.head.appendChild(style);
      panelEl=document.createElement('div');panelEl.id='bot-connect-dialog';panelEl.innerHTML='<div role="dialog" aria-modal="true"><h2>🔐 الاتصال بالبوت</h2><p id="bot-connect-result" role="status"></p><form id="bot-password-form"><label>كلمة المرور في ملف bol/باسوورد.txt</label><input id="bot-password" type="password" autocomplete="current-password" required><button>دخول</button></form><button id="bot-retry" type="button">إعادة المحاولة</button></div>';
      document.body.appendChild(panelEl);
      panelEl.querySelector('#bot-retry').onclick=check;
      panelEl.querySelector('form').onsubmit=async e=>{
        e.preventDefault();const input=panelEl.querySelector('#bot-password');
        const base=origin()||await ensureDiscovery();if(!base){show('مافي رابط موجود حالياً. البوت يحاول إنشاء الرابط.',false);return;}
        show('جارٍ تسجيل الدخول…',true);
        try {const r=await rawFetch(base+'/api/webapp/password-login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:input.value}),signal:AbortSignal.timeout(15000)});const d=await r.json();if(!r.ok||!d.ok||!/^[a-f0-9]{64}$/.test(d.token||''))throw Error(d.error||'تعذر تسجيل الدخول');localStorage.setItem(savedKey,d.token);sessionStorage.setItem(tokenKey,d.token);input.value='';location.reload();}
        catch(err){show(String(err?.message||'تعذر الاتصال'),true);}
      };
    }
    panelEl.style.display='grid';panelEl.querySelector('#bot-connect-result').textContent=message;panelEl.querySelector('form').style.display=needsPassword?'block':'none';
  }
  async function check(){
    show('جارٍ البحث عن رابط البوت…',false);
    const base=await ensureDiscovery();if(!base){show('مافي رابط موجود حالياً. شغّل البوت وانتظر إعادة المحاولة.',false);return;}
    try {const probe=await rawFetch(base+'/healthz',{cache:'no-store',signal:AbortSignal.timeout(12000)});const info=await probe.json();if(!probe.ok || info.ok!==true)throw Error('offline');}
    catch {show('مافي رابط شغال حالياً. ستُعاد المحاولة تلقائياً.',false);return;}
    const token=localStorage.getItem(savedKey);
    if(!token){show('أدخل كلمة المرور مرة واحدة على هذا الجهاز.',true);return;}
    try {const r=await rawFetch(base+'/api/webapp/whoami',{headers:{'x-webapp-token':token},signal:AbortSignal.timeout(12000)});const d=await r.json();if(!r.ok||!d.tokenValid){localStorage.removeItem(savedKey);sessionStorage.removeItem(tokenKey);show('انتهى تسجيل الدخول أو تغيرت كلمة المرور.',true);return;}panelEl.style.display='none';}
    catch {show('مافي رابط شغال حالياً. ستُعاد المحاولة تلقائياً.',false);}
  }
  function init(){
    const logout=document.createElement('button');logout.id='bot-logout';logout.textContent='🔒 تسجيل الخروج';logout.onclick=()=>{localStorage.removeItem(savedKey);sessionStorage.removeItem(tokenKey);location.reload();};document.body.appendChild(logout);
    check();setInterval(check,60000);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
