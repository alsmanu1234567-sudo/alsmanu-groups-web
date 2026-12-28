// Best-effort foreground sync of direct-chat recent logs. Group messages use targeted new-ID sync.
// Nothing runs when the browser has suspended/closed the WebAPK.
(()=>{'use strict';
 let busy=false,warned=false,timer=null;
 const same=(a,b)=>!!a&&!!b&&a.serverId===b.serverId&&a.phone===b.phone&&a.sourceNumberId===b.sourceNumberId;
 async function sync(){
  if(busy||document.hidden)return;const scope=window.SingleAccountContext?.snapshot();if(!scope)return;void window.GroupChatList?.syncBackground?.();busy=true;
  const alive=()=>!document.hidden&&same(scope,window.SingleAccountContext?.snapshot());
  const headers={'x-webapp-token':sessionStorage.getItem('fw_token')||new URLSearchParams(location.search).get('token')||window.TOKEN||''};
  try{
   let offset=0,pages=0;do{
    const query=new URLSearchParams({sourceNumberId:scope.sourceNumberId,offset:String(offset),kind:'direct'}),r=await fetch('/api/wa/chat/local-sync?'+query,{headers,cache:'no-store'}),data=await r.json();
    if(!r.ok||data.error)throw Error(data.error||'فشلت مزامنة السجل');if(!alive()||data.sourceNumberId!==scope.sourceNumberId)return;
    if(!Array.isArray(data.batches))throw Error('استجابة السجل غير صالحة');
    for(const batch of data.batches){if(!alive())return;if(!batch?.jid||!Array.isArray(batch.messages))continue;await window.LocalChatStore.saveMessages(scope,batch.jid,batch.messages)}
    offset=data.nextOffset;pages++;if(pages>100)throw Error('توقفت المزامنة: صفحات كثيرة');
   }while(offset!==null&&Number.isSafeInteger(offset)&&alive());
   if(!alive())return;
   const r=await fetch('/api/wa/chats?'+new URLSearchParams({sourceNumberId:scope.sourceNumberId}),{headers,cache:'no-store'}),data=await r.json();
   if(!r.ok||data.error)throw Error(data.error||'تعذرت مزامنة جهات الاتصال');
   if(alive()&&Array.isArray(data.chats))await window.LocalChatStore.saveChatList(scope,data.chats.filter(c=>/@(?:s\.whatsapp\.net|lid)$/i.test(String(c.jid||''))));
   if(alive()){warned=false;window.dispatchEvent(new CustomEvent('local-chat-sync',{detail:{status:'saved'}}));}
  }catch(error){if(alive()){window.dispatchEvent(new CustomEvent('local-chat-sync',{detail:{status:'error',message:error.message}}));if(!warned){warned=true;window.toast?.('لم تكتمل مزامنة الجهاز: '+error.message)}}}
  finally{busy=false;}
 }
 window.addEventListener('single-account-context',e=>{if(e.detail?.status==='ready'&&e.detail?.changed){warned=false;void sync()}});
 timer=setInterval(sync,30000);window.LocalChatSync=Object.freeze({sync});
})();
