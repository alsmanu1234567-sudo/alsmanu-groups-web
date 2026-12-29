// One verified WhatsApp number per server. Fail closed on ambiguity; never choose the first of several.
(function(root){
 'use strict';
 let epoch=0,current=null,pending=null;
 const same=(a,b)=>!!a&&!!b&&a.serverId===b.serverId&&a.phone===b.phone&&a.sourceNumberId===b.sourceNumberId;
 const token=()=>sessionStorage.getItem('fw_token')||(!root.MultiServers?.selected?(new URLSearchParams(location.search).get('token')||root.TOKEN||''):'');
 const phoneOf=value=>{const v=String(value||'').trim();return /^\+?\d{6,20}$/.test(v)?v.replace(/^\+/,''):''};
 const idOf=value=>/^[A-Za-z0-9_-]{1,128}$/.test(String(value||''))?String(value):'';
 function emit(state){root.dispatchEvent(new CustomEvent('single-account-context',{detail:state}));}
 function snapshot(){return current?{...current}:null;}
 async function api(path){
  const credential=token();if(!credential)throw Error('سجّل الدخول للسيرفر أولاً');
  let response;
  try{response=await root.fetch(path,{headers:{'x-webapp-token':credential},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});}
  catch{const error=Error('انقطع الاتصال بالسيرفر؛ جارٍ انتظار عودته');error.code='NETWORK_UNAVAILABLE';throw error;}
  if(!response.ok){const error=Error('تعذّر التحقق من حساب السيرفر');if(response.status>=500)error.code='NETWORK_UNAVAILABLE';throw error;}
  return response.json();
 }
 async function refresh(){
  if(pending)return pending;
  const sequence=++epoch,previous=current;if(!current)emit({status:'checking'});
  const request=(async()=>{
   try{
    const [server,all]=await Promise.all([api('/api/webapp/account'),api('/api/wa/chat/numbers')]);
    if(sequence!==epoch)return null;
    const serverId=String(server?.id||''),selected=String(root.MultiServers?.selected||'');
    if(server?.ok!==true||!/^[a-f0-9]{32}$/.test(serverId)||(selected&&selected!==serverId))throw Error('هوية السيرفر غير مؤكدة؛ لم تُعرض البيانات');
    if(!Array.isArray(all?.numbers)||all.autoSelectionSafe!==true||all.singleAccountVerified!==true)throw Error('تعذر التحقق من أرقام واتساب دون لبس');
    const connected=all.numbers.filter(n=>n?.connected===true);
    if(connected.length>1){const error=Error('السيرفر متصل بأكثر من رقم؛ افصل الأرقام الإضافية دون حذف جلساتها');error.code='MULTIPLE_CONNECTED';throw error;}
    if(!connected.length){const error=Error('لا يوجد رقم واتساب متصل بهذا السيرفر');error.code='NO_CONNECTED_NUMBER';throw error;}
    const row=connected[0],phone=phoneOf(row.number),sourceNumberId=idOf(row.id);
    if(!phone||!sourceNumberId)throw Error('هوية رقم واتساب غير مؤكدة؛ لم تُعرض البيانات');
    current=Object.freeze({serverId,phone,sourceNumberId,connected:true});emit({status:'ready',account:snapshot(),changed:!same(previous,current)});return snapshot();
   }catch(error){if(sequence===epoch){current=null;emit({status:'blocked',code:error.code||'VERIFY_FAILED',message:error.message||'تعذر التحقق من الرقم'});}throw error;}
  })();pending=request;request.finally(()=>{if(pending===request)pending=null}).catch(()=>{});return request;
 }
 function invalidate(){epoch++;current=null;pending=null;emit({status:'checking'});}
 // Fence all chat fetches made by this WebAPK. The marker contains no
 // credential; the server checks the live registry before handling each request.
 const previousFetch=root.fetch.bind(root);
 root.fetch=async(input,init)=>{
  if(typeof input!=='string')return previousFetch(input,init);
  let target=input,scoped=false;
  try{const u=new URL(input,location.href),apiOrigin=new URL(typeof root.BOT_API_URL==='function'?root.BOT_API_URL('/api/wa/chat/marker'):'/api/wa/chat/marker',location.href).origin;
   const allowed=u.origin===location.origin||u.origin===apiOrigin;
   if(allowed&&/^\/api\/wa\/(?:chat|chats)(?:\/|$)/.test(u.pathname)&&u.pathname!=='/api/wa/chat/numbers'&&u.pathname!=='/api/wa/chat/languages'){
    u.searchParams.set('singleAccount','1');target=input.startsWith('/')?u.pathname+u.search+u.hash:u.href;scoped=true;
   }
  }catch{}
  const response=await previousFetch(target,init);
  if(scoped&&response.status===409)void refresh().catch(()=>{});
  return response;
 };
 let timer=null;
 function start(){if(timer)return;const run=()=>{if(!document.hidden&&token())void refresh().catch(()=>{})};timer=setInterval(run,5000);document.addEventListener('visibilitychange',run);root.addEventListener('online',run);run();}
 root.SingleAccountContext=Object.freeze({refresh,snapshot,invalidate,start});
})(window);
