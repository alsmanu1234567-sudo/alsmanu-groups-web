// Multi-server connection layer. Legacy bridge remains available until migration.
(() => {
 'use strict';
 const lib=window.ServerDirectory, store=lib.createStore(localStorage);
 const selected=store.selected(), tokenKey='fw_token', baseKey='bot_web_api_origin';
 const directoryUrl='https://raw.githubusercontent.com/alsmanu1234567-sudo/alsmanu-groups-web/main/bot-servers.json';
 const rawFetch=window.fetch.bind(window), NativeEventSource=window.EventSource;
 let pending=null, panel=null, activeOrigin='', checking=false, failures=0, retryTimer=null, checkingPaused=false;
 let verifiedOrigin='', connectionWasLost=false, wakePending=false;
 const pendingNamePrefix='bot_server_pending_name_v1:';
 async function listPublished(){
  const response=await rawFetch(directoryUrl+'?v='+Date.now(),{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)});
  if(response.status===404)return [];
  if(!response.ok)throw Error('تعذّر تحميل قائمة السيرفرات');
  return lib.parse(await response.json());
 }
 function noteSavedName(id,name){
  if(!/^[a-f0-9]{32}$/.test(String(id))||typeof name!=='string'||!name.trim()||name.length>80)return;
  try{sessionStorage.setItem(pendingNamePrefix+id,JSON.stringify({name:name.trim(),at:Date.now()}))}catch{}
 }
 async function list(){
  const rows=await listPublished();
  return rows.map(row=>{
   try{
    const key=pendingNamePrefix+row.id, raw=sessionStorage.getItem(key);if(!raw)return row;
    const pending=JSON.parse(raw);
    if(!pending||typeof pending.name!=='string'||!Number.isFinite(pending.at)||Date.now()-pending.at>120000||Date.now()<pending.at){sessionStorage.removeItem(key);return row;}
    if(pending.name===row.name){sessionStorage.removeItem(key);return row;}
    return {...row,name:pending.name,namePending:true};
   }catch{return row;}
  });
 }
 const currentToken=()=>selected?store.token(selected):'';
 function display(message){const el=panel?.querySelector('[data-message]');if(el)el.textContent=message;}
 function removePanel(){panel?.remove();panel=null;}
 async function chooser({message='',target='',recovery=false}={}){
  removePanel();
  panel=document.createElement('div');panel.id='multi-server-dialog';if(recovery)panel.dataset.autoReconnect='1';
  panel.innerHTML=`<div role="dialog" aria-modal="true" aria-labelledby="multi-title"><h2 id="multi-title">🔐 حسابات السيرفرات</h2><p data-message role="status" aria-live="polite"></p><div data-list>جارٍ تحميل القائمة…</div><div data-login hidden><label>كلمة المرور للسيرفر المختار<input data-password type="password" autocomplete="current-password"></label><button data-submit type="button">دخول</button><button data-back type="button">رجوع للقائمة</button></div><div><button data-refresh type="button">تحديث القائمة</button> <button data-wait type="button">انتظار / إغلاق</button></div></div>`;
  document.body.appendChild(panel);display(message);
  const thisPanel=panel, holder=panel.querySelector('[data-list]'),login=panel.querySelector('[data-login]'),pass=panel.querySelector('[data-password]'),submit=panel.querySelector('[data-submit]');
  panel.querySelector('[data-wait]').onclick=()=>{removePanel();if(selected){checkingPaused=false;failures=0;schedule(15000)}};
  panel.querySelector('[data-refresh]').onclick=()=>chooser({message:'جارٍ تحديث القائمة…'});
  panel.querySelector('[data-back]').onclick=()=>{pass.value='';login.hidden=true;holder.hidden=false;display('اختر السيرفر الذي تريد الدخول إليه.');};
  let choices;
  try {choices=await list()}catch{if(panel===thisPanel)holder.textContent='تعذّر جلب القائمة. تحقق من الإنترنت ثم حدّث القائمة.';return;}
  if(panel!==thisPanel)return;
  holder.textContent='';
  if(!choices.length){holder.textContent='لا يوجد سيرفر منشور بعد. حدّث البوت وشغّله على كل سيرفر.';return;}
  function choose(row){
   if(!row.available){display('السيرفر غير متاح حالياً.');return;}
   thisPanel.dataset.autoReconnect='0';holder.hidden=true;login.hidden=false;pass.value='';display('السيرفر المختار: '+row.name+' — أدخل كلمة مروره فقط.');
   pass.focus();
   submit.onclick=async()=>{
    if(!pass.value){display('أدخل كلمة المرور أولاً.');return;}
    submit.disabled=true;const password=pass.value;pass.value='';display('جارٍ تسجيل الدخول…');
    try{
     // Refresh the trusted directory before sending a credential; never test other servers.
     const fresh=(await list()).find(x=>x.id===row.id && x.available);
     if(!fresh)throw Error('السيرفر غير متاح حالياً');
     const r=await rawFetch(fresh.origin+'/api/webapp/password-login',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({password}),signal:AbortSignal.timeout(15000)});
     const d=await r.json();if(!r.ok||!d.ok||!/^[a-f0-9]{64}$/.test(d.token||''))throw Error(d.error||'تعذر تسجيل الدخول');
     store.saveLogin(fresh.id,d.token);
     if(fresh.id!==selected){localStorage.removeItem('wa_groups_cache');sessionStorage.removeItem('wa_token');localStorage.removeItem('fw_token');}
     location.reload();
    }catch(e){display(String(e?.message||'تعذر تسجيل الدخول'));submit.disabled=false;}
   };
   pass.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();submit.click()}};
  }
  for(const row of choices){
   const btn=document.createElement('button');btn.type='button';btn.className='multi-option';btn.textContent=row.name+(row.id===selected?' — الحالي':'')+(row.namePending?' — الاسم ينتظر النشر':'')+(row.available?'':' — غير متاح');btn.disabled=!row.available;btn.addEventListener('click',()=>choose(row));holder.appendChild(btn);
  }
  if(target){const row=choices.find(x=>x.id===target);if(row?.available)choose(row);else display('السيرفر المحفوظ غير متاح. اختر آخر أو انتظر.');}
 }
 function schedule(ms){clearTimeout(retryTimer);retryTimer=setTimeout(check,ms);}
 async function resolve(){
  if(!selected)return '';
  if(pending)return pending;
  pending=(async()=>{try{const row=(await list()).find(x=>x.id===selected);activeOrigin=row?.available?row.origin:'';if(activeOrigin)sessionStorage.setItem(baseKey,activeOrigin);else sessionStorage.removeItem(baseKey);return activeOrigin}catch{activeOrigin='';sessionStorage.removeItem(baseKey);return ''}})().finally(()=>{pending=null});return pending;
 }
 async function check(){
  if(checking||checkingPaused||!selected)return;checking=true;
  try{
   const base=await resolve();if(!base)throw Error('offline');
   const health=await rawFetch(base+'/healthz',{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});
   const info=await health.json();if(!health.ok||info.ok!==true)throw Error('offline');
   const token=currentToken();
   if(!token){checkingPaused=true;await chooser({message:'أدخل كلمة مرور السيرفر المحفوظ.',target:selected});return;}
   const r=await rawFetch(base+'/api/webapp/whoami',{headers:{'x-webapp-token':token},redirect:'error',signal:AbortSignal.timeout(10000)});
   // A 401 can also come from a misdirected/stale endpoint. Never delete a
   // saved session automatically; replace it only after a successful login.
   if(r.status===401||r.status===403){checkingPaused=true;await chooser({message:'تعذّر تأكيد الجلسة. لم نحذفها؛ يمكنك تسجيل الدخول مجدداً.',target:selected});return;}
   if(!r.ok)throw Error('offline');const d=await r.json();
   if(d.tokenValid===false){checkingPaused=true;await chooser({message:'تعذّر تأكيد الجلسة. لم نحذفها؛ يمكنك تسجيل الدخول مجدداً.',target:selected});return;}
   if(d.tokenValid!==true)throw Error('offline');
   const changed=!!verifiedOrigin && verifiedOrigin!==base;
   const restored=connectionWasLost;
   verifiedOrigin=base;connectionWasLost=false;
   if(changed||restored)window.dispatchEvent(new CustomEvent('bot-server-reconnected',{detail:{changed}}));
   failures=0;const notice=document.getElementById('multi-retry-notice');if(notice)notice.hidden=true;if(panel?.dataset.autoReconnect==='1')removePanel();schedule(60000);
  }catch{
   connectionWasLost=true;activeOrigin='';sessionStorage.removeItem(baseKey);failures++;
   if(failures>=5){const notice=document.getElementById('multi-retry-notice');if(notice)notice.hidden=true;if(!panel)await chooser({message:'السيرفر المحفوظ غير متاح بعد خمس محاولات. تستمر المحاولة تلقائياً، أو اختر سيرفراً آخر.',recovery:true});schedule(15000);}
   else {const notice=document.getElementById('multi-retry-notice');if(notice){notice.hidden=false;notice.textContent='السيرفر غير متاح؛ محاولة '+failures+' من 5…';}schedule(5000);}
  }finally{checking=false;if(wakePending&&!checkingPaused){wakePending=false;schedule(0);}}
 }
 function wakeConnection(){
  if(!selected||checkingPaused)return;
  if(checking){wakePending=true;return;}
  schedule(0);
 }
 window.addEventListener('online',wakeConnection);
 window.addEventListener('bot-network-stalled',wakeConnection);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)wakeConnection()});
 const style=document.createElement('style');style.textContent=`#multi-server-dialog{position:fixed;inset:0;z-index:1000001;display:grid;place-items:center;background:#050a13ef;padding:18px;color:#edf3ff;direction:rtl;font:14px/1.7 system-ui}#multi-server-dialog>div{width:min(480px,100%);max-height:90vh;overflow:auto;box-sizing:border-box;background:#141d30;border:1px solid #344865;border-radius:20px;padding:24px}#multi-server-dialog button{border:0;border-radius:9px;padding:10px 14px;margin:5px;background:#34d399;color:#052719;font:700 14px system-ui;cursor:pointer}#multi-server-dialog button:disabled{opacity:.45;cursor:not-allowed}#multi-server-dialog .multi-option{display:block;width:100%;text-align:right;margin:7px 0}#multi-server-dialog input{display:block;width:100%;box-sizing:border-box;padding:12px;margin-top:6px;border:1px solid #526986;border-radius:10px;background:#0b1220;color:#fff}#multi-retry-notice{position:fixed;bottom:18px;left:50%;transform:translateX(-50%);z-index:1000000;background:#141d30;color:white;padding:10px 15px;border-radius:10px;font:14px system-ui}`;document.head.appendChild(style);
 window.MultiServers={selected,open:chooser,list,listPublished,noteSavedName,forgetCurrentToken(){if(selected)store.removeToken(selected);else localStorage.removeItem('bot_device_token_v1');sessionStorage.removeItem(tokenKey);},active:!!selected};
 if(selected){
  window.MULTI_SERVER_ACTIVE=true;
  // Never let an old token in the URL override the selected server's token.
  try { const url=new URL(location.href); let changed=false; if(url.searchParams.has('token')) { url.searchParams.delete('token'); changed=true; } const hash=new URLSearchParams(url.hash.slice(1)); if(hash.has('token')) { hash.delete('token'); url.hash=hash.toString(); changed=true; } if(changed)history.replaceState(history.state,'',url.href); } catch {}
  const token=currentToken();if(token)sessionStorage.setItem(tokenKey,token);else sessionStorage.removeItem(tokenKey);
  sessionStorage.removeItem(baseKey);
  window.BOT_API_URL=value=>{const text=String(value||'');return text.startsWith('/api/')?(activeOrigin?activeOrigin+text:'#'):text};
  window.BOT_RESOLVE_API_URL=async value=>{const text=String(value||'');if(!text.startsWith('/api/'))return text;const base=activeOrigin||await resolve();if(!base)throw Error('السيرفر المحفوظ غير متاح');return base+text;};
  window.fetch=async(input,init)=>{
   if(typeof input!=='string'||!input.startsWith('/api/'))return rawFetch(input,init);
   const base=activeOrigin||await resolve();if(!base){if(!checkingPaused&&!checking)schedule(0);throw Error('السيرفر المحفوظ غير متاح')}
   try{return await rawFetch(base+input,{...init,redirect:'error'})}
   catch(error){if(init?.signal?.aborted)throw error;connectionWasLost=true;if(activeOrigin===base){activeOrigin='';sessionStorage.removeItem(baseKey)}if(!checkingPaused&&!checking)schedule(0);throw error}
  };
  if(NativeEventSource)window.EventSource=class extends NativeEventSource{constructor(url,opts){super(window.BOT_API_URL(url),opts)}};
 }
 function init(){if(selected){const notice=document.createElement('div');notice.id='multi-retry-notice';notice.hidden=true;document.body.appendChild(notice);check();}else{list().then(rows=>{if(rows.length)chooser({message:'اختر السيرفر أولاً ثم أدخل كلمة مروره. قد تحتاج لتسجيل الدخول مرة واحدة بعد التحديث.'})}).catch(()=>{});}}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
