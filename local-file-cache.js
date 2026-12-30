// Device blobs are scoped to the verified phone; running work is fenced by server and session.
(()=>{'use strict';
 const urls=new Map(),pending=new Map(),versions=new Map(),refreshing=new Map(),lastRefresh=new Map();let warned=false,epoch=0,activeRefreshes=0;const refreshQueue=[];
 function pumpRefresh(){while(activeRefreshes<4&&refreshQueue.length){const job=refreshQueue.shift();activeRefreshes++;Promise.resolve().then(job.run).then(job.resolve,job.reject).finally(()=>{activeRefreshes--;pumpRefresh()})}}
 function enqueueRefresh(run){return new Promise((resolve,reject)=>{refreshQueue.push({run,resolve,reject});pumpRefresh()})}
 const same=(a,b)=>!!a&&!!b&&a.serverId===b.serverId&&a.phone===b.phone&&a.sourceNumberId===b.sourceNumberId;
 const valid=scope=>same(scope,window.SingleAccountContext?.snapshot());
 const key=(scope,kind,id)=>JSON.stringify([scope.serverId,scope.phone,kind,id]);
 function clear(){epoch++;for(const url of urls.values())URL.revokeObjectURL(url);urls.clear();pending.clear();versions.clear();refreshing.clear();lastRefresh.clear()}
 function forget(kind,id){const a=window.SingleAccountContext?.snapshot();if(!a)return;const k=key(a,kind,id),url=urls.get(k);versions.set(k,(versions.get(k)||0)+1);pending.delete(k);refreshing.delete(k);lastRefresh.delete(k);if(url)URL.revokeObjectURL(url);urls.delete(k)}
 function warn(error){if(warned)return;warned=true;window.toast?.('لم يُحفظ الملف على الجهاز: '+(error?.message||'التخزين غير متاح'))}
 async function fetchBlob(url,kind){
  const response=await fetch(url,{cache:'no-store',headers:{'x-webapp-token':sessionStorage.getItem('fw_token')||''},signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error('تعذر جلب الملف');
  const type=String(response.headers.get('content-type')||'');if(/^(application\/json|text\/html)/i.test(type)||(kind==='profile'&&!/^image\//i.test(type)))throw Error('الاستجابة ليست صورة صالحة');
  if(kind==='profile'&&Number(response.headers.get('content-length'))>4*1024*1024)throw Error('الصورة كبيرة جداً');
  const blob=await response.blob();if(!blob.size||(kind==='profile'&&blob.size>4*1024*1024))throw Error('الملف غير صالح');return blob;
 }
 function refreshProfile(scope,id,url,k,alive,onUpdate){
  let task=refreshing.get(k);
  if(!task){
   if(Date.now()-(lastRefresh.get(k)||0)<60000)return;
   lastRefresh.set(k,Date.now());
   task=enqueueRefresh(async()=>{if(!alive())return null;const blob=await fetchBlob(url,'profile');if(!alive())return null;
    await window.LocalChatStore.saveMedia(scope,'profile',id,blob).catch(warn);if(!alive())return null;
    const next=URL.createObjectURL(blob),old=urls.get(k);urls.set(k,next);
    if(old)setTimeout(()=>URL.revokeObjectURL(old),30000);return next;
   });refreshing.set(k,task);task.finally(()=>{if(refreshing.get(k)===task)refreshing.delete(k)}).catch(()=>{});
  }
  if(typeof onUpdate==='function')task.then(value=>{if(value&&alive())onUpdate(value)}).catch(()=>{});else task.catch(()=>{});
 }
 async function resolve(scope,kind,id,url,{message,jid,download=true,onUpdate}={}){
  if(!valid(scope))throw Error('تغيّر رقم واتساب');
  if(kind==='media'&&(!message||message.revoked||message.viewOnce||message.type==='viewOnce'||message.type==='view-once'))return url;
  const k=key(scope,kind,id),generation=versions.get(k)||0,atEpoch=epoch;
  const alive=()=>valid(scope)&&atEpoch===epoch&&(versions.get(k)||0)===generation;
  let task=pending.get(k);
  if(!task){task=(async()=>{
   if(urls.has(k))return {url:urls.get(k),cached:true};
   let blob=await window.LocalChatStore.readMedia(scope,kind,id).catch(()=>null),cached=!!blob;
   if(!blob&&download){blob=await fetchBlob(url,kind);if(!alive())throw Error('تغيّرت الرسالة أو رقم واتساب');
    try{if(kind==='media')await window.LocalChatStore.saveMessages(scope,jid,[message]);await window.LocalChatStore.saveMedia(scope,kind,id,blob,kind==='media'?{jid,messageId:String(message.id)}:undefined)}catch(error){warn(error)}
    if(kind==='profile')lastRefresh.set(k,Date.now());
   }
   if(!blob)return {url:null,cached:false};if(!alive())throw Error('تغيّرت الرسالة أو رقم واتساب');
   const objectURL=URL.createObjectURL(blob);urls.set(k,objectURL);return {url:objectURL,cached};
  })();pending.set(k,task);task.finally(()=>{if(pending.get(k)===task)pending.delete(k)}).catch(()=>{});}
  let result=await task;if(!alive())throw Error('تغيّر رقم واتساب');
  if(!result.url&&download)return resolve(scope,kind,id,url,{message,jid,download,onUpdate});
  if(kind==='profile'&&result.cached&&download)refreshProfile(scope,id,url,k,alive,onUpdate);
  return result.url;
 }
 window.addEventListener('single-account-context',e=>{if(e.detail?.status==='blocked'||(e.detail?.status==='ready'&&e.detail?.changed))clear()});
 window.LocalFileCache=Object.freeze({resolve,forget,clear});
})();
