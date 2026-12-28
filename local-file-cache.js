// In-memory object URLs and IndexedDB bytes are always scoped to the verified server and phone.
(()=>{'use strict';
 const urls=new Map(),pending=new Map(),versions=new Map();let warned=false,epoch=0;
 const same=(a,b)=>!!a&&!!b&&a.serverId===b.serverId&&a.phone===b.phone&&a.sourceNumberId===b.sourceNumberId;
 const valid=(scope)=>same(scope,window.SingleAccountContext?.snapshot());
 const key=(scope,kind,id)=>JSON.stringify([scope.serverId,scope.phone,kind,id]);
 function clear(){epoch++;for(const url of urls.values())URL.revokeObjectURL(url);urls.clear();pending.clear();versions.clear()}
 function forget(kind,id){const a=window.SingleAccountContext?.snapshot();if(!a)return;const k=key(a,kind,id),url=urls.get(k);versions.set(k,(versions.get(k)||0)+1);pending.delete(k);if(url)URL.revokeObjectURL(url);urls.delete(k)}
 function warn(error){if(warned)return;warned=true;window.toast?.('لم يُحفظ الملف على الجهاز: '+(error?.message||'التخزين غير متاح'))}
 async function resolve(scope,kind,id,url,{message,jid,download=true}={}){
  if(!valid(scope))throw Error('تغيّر رقم واتساب');
  if(kind==='media'&&(!message||message.revoked||message.viewOnce||message.type==='viewOnce'||message.type==='view-once'))return url;
  const k=key(scope,kind,id);if(urls.has(k))return urls.get(k);if(pending.has(k))return pending.get(k).then(value=>value||(download?resolve(scope,kind,id,url,{message,jid,download}):null));
  const generation=versions.get(k)||0,atEpoch=epoch;const alive=()=>valid(scope)&&atEpoch===epoch&&(versions.get(k)||0)===generation;
  const task=(async()=>{
   let blob=await window.LocalChatStore.readMedia(scope,kind,id).catch(()=>null);
   if(!blob&&download){
    const response=await fetch(url,{cache:'no-store',headers:{'x-webapp-token':sessionStorage.getItem('fw_token')||''}});
    if(!response.ok)throw Error('تعذر جلب الملف');
    const contentType=String(response.headers.get('content-type')||'');if(/^(application\/json|text\/html)/i.test(contentType))throw Error('الاستجابة ليست ملفاً');
    if(kind==='profile'&&!/^image\//i.test(contentType))throw Error('صورة البروفايل غير متاحة');
    blob=await response.blob();if(!blob.size)throw Error('الملف فارغ');if(!alive())throw Error('تغيّرت الرسالة أو رقم واتساب');
    try{if(kind==='media')await window.LocalChatStore.saveMessages(scope,jid,[message]);await window.LocalChatStore.saveMedia(scope,kind,id,blob,kind==='media'?{jid,messageId:String(message.id)}:undefined)}catch(error){warn(error)}
   }
   if(!blob)return null;if(!alive())throw Error('تغيّرت الرسالة أو رقم واتساب');
   const objectURL=URL.createObjectURL(blob);urls.set(k,objectURL);return objectURL;
  })();pending.set(k,task);task.finally(()=>{if(pending.get(k)===task)pending.delete(k)}).catch(()=>{});return task;
 }
 window.addEventListener('single-account-context',e=>{if(e.detail?.status==='blocked'||(e.detail?.status==='ready'&&e.detail?.changed))clear()});
 window.LocalFileCache=Object.freeze({resolve,forget,clear});
})();
