/* Local WebAPK storage foundation. Data stays on this browser; no credentials or URLs are stored.
   The active server is verified; device records are shared only for the same verified WhatsApp phone. */
(function(root){
 'use strict';
 const DB_NAME='alsmanu-local-chat-v1',DB_VERSION=1,stores=['messages','chats','media','config'];
 let dbPromise;const migratedPhones=new Set(),migratingPhones=new Map();
 const validId=value=>typeof value==='string'&&value.length>0&&value.length<=256&&!/[\u0000-\u001f\u007f]/.test(value);
 function scopeOf(input){
  const server=String(input?.serverId||''),phone=String(input?.phone||'').replace(/^\+/,'');
  if(!/^[a-f0-9]{32}$/.test(server)||!/^\d{6,20}$/.test(phone))throw Error('هوية السيرفر أو الرقم غير مؤكدة؛ لم تُحفظ بيانات');
  return {serverId:server,phone,key:JSON.stringify(['phone-v2',phone])};
 }
 function open(){
  if(dbPromise)return dbPromise;
  dbPromise=new Promise((resolve,reject)=>{
   if(!root.indexedDB){reject(Error('التخزين المحلي غير مدعوم في هذا المتصفح'));return;}
   const request=root.indexedDB.open(DB_NAME,DB_VERSION);
   request.onupgradeneeded=()=>{const db=request.result;for(const name of stores){const st=db.objectStoreNames.contains(name)?request.transaction.objectStore(name):db.createObjectStore(name,{keyPath:'key'});if(!st.indexNames.contains('scope'))st.createIndex('scope','scope',{unique:false})}};
   request.onsuccess=()=>{const db=request.result;db.onversionchange=()=>{db.close();dbPromise=null;migratedPhones.clear();migratingPhones.clear()};resolve(db)};
   request.onerror=()=>reject(request.error||Error('تعذّر فتح التخزين المحلي'));
   request.onblocked=()=>reject(Error('التخزين المحلي مشغول في نافذة أخرى'));
  });
  dbPromise.catch(()=>{dbPromise=null});return dbPromise;
 }
 // Copy/merge older per-server data only after a verified phone is selected.
 // One atomic transaction makes migration crash-safe; source records are
 // removed only when merged replacements and migration marker commit together.
 async function scopedOpen(scope){
  const db=await open(),marker=JSON.stringify([scope.key,'phone-migration-v2']);
  if(migratedPhones.has(scope.phone))return db;
  if(migratingPhones.has(scope.phone)){await migratingPhones.get(scope.phone);return db;}
  const migration=new Promise((resolve,reject)=>{
   const tx=db.transaction(stores,'readwrite'),config=tx.objectStore('config');let finished=0;
   const maps={messages:new Map(),chats:new Map(),media:new Map()},sources={messages:[],chats:[],media:[],config:[]};let mediaLimit=0;
   const legacy=x=>{try{const a=JSON.parse(x);return Array.isArray(a)&&a.length===2&&/^[a-f0-9]{32}$/.test(a[0])&&a[1]===scope.phone}catch{return false}};
   const markerRequest=config.get(marker);
   markerRequest.onsuccess=()=>{
    if(markerRequest.result)return;
    for(const name of stores){const st=tx.objectStore(name),request=st.openCursor();request.onsuccess=()=>{
     const cursor=request.result;
     if(cursor){const row=cursor.value,old=legacy(row?.scope),current=row?.scope===scope.key;
      if(old||current){
       if(name==='config'){
        if(old&&row.key===row.scope&&Number.isSafeInteger(row.mediaLimit)&&row.mediaLimit>0){mediaLimit=mediaLimit?Math.min(mediaLimit,row.mediaLimit):row.mediaLimit;sources.config.push(row.key)}
       }else{
        let parts;try{parts=JSON.parse(row.key)}catch{}
        if(Array.isArray(parts)&&parts[0]===row.scope){
         const key=JSON.stringify([scope.key,...parts.slice(1)]),prior=maps[name].get(key);
         if(!prior||(name==='messages'&&row.tombstone&&!prior.tombstone)||(!(name==='messages'&&prior.tombstone)&&Number(row.updatedAt||0)>Number(prior.updatedAt||0))){
          const chosen={...row,key,scope:scope.key};
          if(name==='chats'&&prior?.data&&chosen.data){chosen.data={...chosen.data};for(const f of ['archived','favorite','unreadTracking','unreadCursor','unreadCount','unreadMention','unreadReply','unreadGap'])if(chosen.data[f]===undefined&&prior.data[f]!==undefined)chosen.data[f]=prior.data[f];chosen.size=byteSize(chosen.data)}
          maps[name].set(key,chosen);
         }else if(name==='chats'&&prior.data&&row.data){for(const f of ['archived','favorite','unreadTracking','unreadCursor','unreadCount','unreadMention','unreadReply','unreadGap'])if(prior.data[f]===undefined&&row.data[f]!==undefined)prior.data[f]=row.data[f];prior.size=byteSize(prior.data)}
         if(old)sources[name].push(row.key);
        }
       }
      }cursor.continue();return;}
     if(++finished!==stores.length)return;
     for(const [key,row] of maps.messages)tx.objectStore('messages').put(row);
     for(const [key,row] of maps.chats)tx.objectStore('chats').put(row);
     for(const [key,row] of maps.media){
      if(row.kind==='media'){const m=maps.messages.get(JSON.stringify([scope.key,row.jid,row.messageId]));if(!m||m.tombstone||!m.data){tx.objectStore('media').delete(key);continue;}}
      tx.objectStore('media').put(row);
     }
     if(mediaLimit){const q=config.get(scope.key);q.onsuccess=()=>{if(!q.result?.mediaLimit)config.put({key:scope.key,scope:scope.key,mediaLimit})};}
     for(const name of stores)for(const key of sources[name])tx.objectStore(name).delete(key);
     config.put({key:marker,scope:scope.key,migrated:true});
    };}
   };
   tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error||Error('تعذّر نقل البيانات المحفوظة'));tx.onabort=()=>reject(tx.error||Error('أُلغي نقل البيانات المحفوظة'));
  });
  migratingPhones.set(scope.phone,migration);
  try{await migration;migratedPhones.add(scope.phone)}finally{migratingPhones.delete(scope.phone)}
  return db;
 }
 function transaction(db,names,mode,setup){
  return new Promise((resolve,reject)=>{
   let tx,value,settled=false;
   try{tx=db.transaction(names,mode);setup(tx,v=>{value=v});}
   catch(error){try{tx?.abort()}catch{}reject(error);return;}
   tx.oncomplete=()=>{if(!settled){settled=true;resolve(value)}};
   tx.onerror=()=>{if(!settled){settled=true;reject(tx.error||Error('تعذّر حفظ البيانات على الجهاز'))}};
   tx.onabort=()=>{if(!settled){settled=true;reject(tx.error||Error('أُلغي حفظ البيانات على الجهاز'))}};
  });
 }
 function cursorAll(index,key,cb){const req=index.openCursor(IDBKeyRange.only(key));req.onsuccess=()=>{const c=req.result;if(c){cb(c.value,c);c.continue()}};}
 function byteSize(value){return new TextEncoder().encode(JSON.stringify(value)).length;}
 const allowedMessage=['id','jid','senderKey','ts','timestampSource','fromMe','name','participant','participantAlt','remoteJidAlt','type','text','rich','silent','fileName','mimetype','fileLength','seconds','hasMedia','reactions','revoked','revokedAt','edited','editedAt','originalText','translated','translatedAt','mentions','replyTo','replyPreview','ack','ackVersion','messageOrder','transcript','transcriptAt'];
 function stripSecrets(key,value){if(/^(?:raw|token|authorization|password|mediaKey|directPath|url)$/i.test(key))return undefined;return value;}
 function safeMessage(message,jid){
  if(!message||!validId(String(message.id||'')))throw Error('معرّف الرسالة غير صالح');
  const out={id:String(message.id),jid};for(const key of allowedMessage)if(key!=='id'&&key!=='jid'&&message[key]!==undefined)out[key]=message[key];
  const text=JSON.stringify(out,stripSecrets);if(!text||text.length>300000)throw Error('الرسالة أكبر من حد التخزين المحلي');return JSON.parse(text);
 }
 async function saveMessages(input,jid,messages){
  const scope=scopeOf(input);jid=String(jid||'');if(!validId(jid)||!Array.isArray(messages)||messages.length>1000)throw Error('بيانات الرسائل غير صالحة');
  const db=await scopedOpen(scope),items=messages.map(m=>{
   if(!m||!validId(String(m.id||'')))throw Error('معرّف الرسالة غير صالح');
   return {id:String(m.id),remove:m.revoked===true||m.viewOnce===true||m.type==='view-once'||m.type==='viewOnce',value:m.revoked||m.viewOnce||m.type==='view-once'||m.type==='viewOnce'?null:safeMessage(m,jid)};
  });
  return transaction(db,['messages','media'],'readwrite',(tx,done)=>{
   const st=tx.objectStore('messages'),removed=new Set(),result={written:0,skipped:0};for(const item of items){const key=JSON.stringify([scope.key,jid,item.id]);if(item.remove){st.put({key,scope:scope.key,jid,id:item.id,tombstone:true,size:0,updatedAt:Date.now()});removed.add(item.id)}else{const req=st.get(key);req.onsuccess=()=>{if(req.result?.tombstone){result.skipped++;return;}let data=item.value;const prior=req.result?.data;if(prior?.ackVersion===2&&(data.ackVersion!==2||Number(prior.ack)>Number(data.ack)))data=safeMessage({...data,ack:prior.ack,ackVersion:2},jid);if(prior&&JSON.stringify(prior)===JSON.stringify(data)){result.skipped++;return}st.put({key,scope:scope.key,jid,id:item.id,data,size:byteSize(data),updatedAt:Date.now()});result.written++}}}
   if(removed.size)cursorAll(tx.objectStore('media').index('scope'),scope.key,(record,cursor)=>{if(record.kind==='media'&&record.jid===jid&&removed.has(record.messageId))cursor.delete()});
   done(result);
  });
 }
 async function readMessages(input,jid){
  const scope=scopeOf(input);jid=String(jid||'');if(!validId(jid))throw Error('معرّف المحادثة غير صالح');const db=await scopedOpen(scope);
  return transaction(db,['messages'],'readonly',(tx,done)=>{const result=[];cursorAll(tx.objectStore('messages').index('scope'),scope.key,r=>{if(r.jid===jid&&!r.tombstone&&r.data)result.push(r.data)});done(result);});
 }
 async function storedMessageIds(input,jid,ids){
  const scope=scopeOf(input);jid=String(jid||'');if(!validId(jid)||!Array.isArray(ids)||ids.length>60||ids.some(id=>!validId(String(id||''))))throw Error('معرّفات الرسائل غير صالحة');
  const db=await scopedOpen(scope);return new Promise((resolve,reject)=>{const tx=db.transaction('messages','readonly'),store=tx.objectStore('messages'),found=[];for(const id of new Set(ids)){const key=JSON.stringify([scope.key,jid,String(id)]),req=store.getKey(key);req.onsuccess=()=>{if(req.result!==undefined)found.push(String(id))}}tx.oncomplete=()=>resolve(found);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('تعذّر فحص الرسائل المحفوظة'))});
 }
 async function saveChatList(input,chats){
  const scope=scopeOf(input);if(!Array.isArray(chats)||chats.length>5000)throw Error('قائمة المحادثات غير صالحة');
  const whitelist=['jid','name','number','preview','fromMe','lastTs','count','archived','unreadCount','mentioned','membership'];
  const clean=chats.map(chat=>{if(!validId(String(chat?.jid||'')))throw Error('معرّف المحادثة غير صالح');let out={};for(const k of whitelist)if(chat[k]!==undefined)out[k]=chat[k];out=JSON.parse(JSON.stringify(out,stripSecrets));if(byteSize(out)>30000)throw Error('بيانات محادثة كبيرة جداً');return out});
  const db=await scopedOpen(scope);return transaction(db,['chats'],'readwrite',(tx,done)=>{const st=tx.objectStore('chats');for(const data of clean){const key=JSON.stringify([scope.key,data.jid]),req=st.get(key);req.onsuccess=()=>{for(const field of ['archived','favorite','unreadTracking','unreadCursor','unreadCount','unreadMention','unreadReply','unreadGap'])if(req.result?.data?.[field]!==undefined)data[field]=req.result.data[field];const prior=req.result?.data;if(prior&&Number(prior.lastTs)>Number(data.lastTs||0)){for(const field of ['lastTs','preview','fromMe'])data[field]=prior[field]}if(!prior||JSON.stringify(prior)!==JSON.stringify(data))st.put({key,scope:scope.key,data,size:byteSize(data),updatedAt:Date.now()})}}done({written:clean.length})});
 }
 async function listChats(input){const scope=scopeOf(input),db=await scopedOpen(scope);return new Promise((resolve,reject)=>{const tx=db.transaction('chats','readonly'),items=[];cursorAll(tx.objectStore('chats').index('scope'),scope.key,r=>items.push(r.data));tx.oncomplete=()=>resolve(items);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('تعذّر قراءة المحادثات'))});}
 // Counts are device-observed after the first baseline; an evicted server window
 // becomes a gap rather than an invented exact count.
 async function observeGroupUnread(input,groups,openJid=''){
  const scope=scopeOf(input);if(!Array.isArray(groups)||groups.length>5000)throw Error('بيانات المجموعات غير صالحة');
  for(const group of groups){if(!validId(String(group?.jid||''))||!Array.isArray(group.observed)||group.observed.length>1000||group.observed.some(m=>!validId(String(m?.id||''))))throw Error('سجل غير المقروء غير صالح')}
  const db=await scopedOpen(scope);return transaction(db,['chats'],'readwrite',(tx,done)=>{const st=tx.objectStore('chats'),result={updated:0};
   for(const group of groups){const key=JSON.stringify([scope.key,group.jid]),req=st.get(key);req.onsuccess=()=>{const record=req.result;if(!record)return;const data=record.data,before=JSON.stringify(record.data),list=group.observed,last=list[list.length-1]?.id||'';
    if(!data.unreadTracking){data.unreadTracking=true;data.unreadCursor=last;data.unreadCount=0;data.unreadMention=false;data.unreadReply=false;data.unreadGap=false;}
    else if(group.jid===openJid){data.unreadCursor=last||data.unreadCursor||'';data.unreadCount=0;data.unreadMention=false;data.unreadReply=false;data.unreadGap=false;}
    else{const index=data.unreadCursor?list.findIndex(m=>m.id===data.unreadCursor):-1;
      if(data.unreadCursor&&index<0){data.unreadGap=true;}
      else{for(const m of list.slice(index+1)){if(!m.fromMe&&!m.silent){data.unreadCount=(Number(data.unreadCount)||0)+1;if(m.mentioned)data.unreadMention=true;if(m.replied)data.unreadReply=true;}}}
      if(last)data.unreadCursor=last;
    }
    if(JSON.stringify(data)!==before){record.size=byteSize(data);record.updatedAt=Date.now();st.put(record);result.updated++}
   }}done(result);
  });
 }
 async function markGroupRead(input,jid,latestId=''){
  const scope=scopeOf(input);jid=String(jid||'');latestId=String(latestId||'');if(!validId(jid)||(latestId&&!validId(latestId)))throw Error('معرّف المجموعة غير صالح');
  const db=await scopedOpen(scope);return transaction(db,['chats'],'readwrite',(tx,done)=>{const st=tx.objectStore('chats'),key=JSON.stringify([scope.key,jid]),req=st.get(key);req.onsuccess=()=>{const record=req.result;if(!record)return;record.data.unreadTracking=true;record.data.unreadCount=0;record.data.unreadMention=false;record.data.unreadReply=false;record.data.unreadGap=false;if(latestId)record.data.unreadCursor=latestId;record.size=byteSize(record.data);record.updatedAt=Date.now();st.put(record)};done({marked:true})});
 }
 // Version is committed only after changed rows and unread cursors are saved.
 const groupVersionKey=scope=>JSON.stringify([scope.key,'group-list-version']);
 async function getGroupVersion(input){const scope=scopeOf(input),db=await scopedOpen(scope);return new Promise((resolve,reject)=>{const tx=db.transaction('config','readonly'),req=tx.objectStore('config').get(groupVersionKey(scope));tx.oncomplete=()=>resolve(req.result?.version||'');tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('تعذّر قراءة إصدار المجموعات'))})}
 async function setGroupVersion(input,version){const scope=scopeOf(input);version=String(version||'');if(version&&!/^[a-f0-9]{64}$/.test(version))throw Error('إصدار المجموعات غير صالح');const db=await scopedOpen(scope);return transaction(db,['config'],'readwrite',(tx,done)=>{tx.objectStore('config').put({key:groupVersionKey(scope),scope:scope.key,version});done()})}
 async function markGroupsAbsent(input,items){const scope=scopeOf(input);if(!Array.isArray(items)||items.length>5000)throw Error('معرّفات المجموعات غير صالحة');const unique=new Map();for(const item of items){const jid=String(typeof item==='string'?item:item?.jid||''),reason=typeof item==='string'?'unknown':String(item?.reason||'unknown');if(!/^[A-Za-z0-9._-]{1,100}@g\.us$/i.test(jid)||!['kicked','left','unknown'].includes(reason))throw Error('معرّفات المجموعات غير صالحة');unique.set(jid,reason)}const db=await scopedOpen(scope);return transaction(db,['chats'],'readwrite',(tx,done)=>{const store=tx.objectStore('chats');for(const [jid,reason] of unique){const req=store.get(JSON.stringify([scope.key,jid]));req.onsuccess=()=>{const row=req.result;if(!row?.data)return;const prior=row.data.membershipReason,chosen=reason==='unknown'&&prior?prior:reason;if(row.data.membership!=='absent'||prior!==chosen){row.data.membership='absent';row.data.membershipReason=chosen;row.updatedAt=Date.now();row.size=byteSize(row.data);store.put(row)}}}done()})}
 async function setFavorite(input,jid,favorite){
  const scope=scopeOf(input);jid=String(jid||'');if(!validId(jid))throw Error('معرّف المحادثة غير صالح');
  const db=await scopedOpen(scope);return transaction(db,['chats'],'readwrite',(tx,done)=>{const st=tx.objectStore('chats'),key=JSON.stringify([scope.key,jid]),req=st.get(key);req.onsuccess=()=>{if(!req.result){tx.abort();return;}const record=req.result;record.data.favorite=!!favorite;record.size=byteSize(record.data);record.updatedAt=Date.now();st.put(record)};done({favorite:!!favorite})});
 }
 async function setArchived(input,jid,archived){
  const scope=scopeOf(input);jid=String(jid||'');if(!validId(jid))throw Error('معرّف المحادثة غير صالح');
  const db=await scopedOpen(scope);return transaction(db,['chats'],'readwrite',(tx,done)=>{const st=tx.objectStore('chats'),key=JSON.stringify([scope.key,jid]),req=st.get(key);req.onsuccess=()=>{if(!req.result){tx.abort();return;}const record=req.result;record.data.archived=!!archived;record.size=byteSize(record.data);record.updatedAt=Date.now();st.put(record)};done({archived:!!archived})});
 }
 async function setMediaLimit(input,bytes){
  const scope=scopeOf(input),n=Number(bytes);if(!Number.isSafeInteger(n)||n<1048576||n>100*1024**3)throw Error('اختر حداً بين 1 ميجابايت و100 جيجابايت');
  const db=await scopedOpen(scope);return transaction(db,['config'],'readwrite',(tx,done)=>{tx.objectStore('config').put({key:scope.key,scope:scope.key,mediaLimit:n});done(n)});
 }
 async function getMediaLimit(input){const scope=scopeOf(input),db=await scopedOpen(scope);return new Promise((resolve,reject)=>{const tx=db.transaction('config','readonly'),req=tx.objectStore('config').get(scope.key);tx.oncomplete=()=>resolve(req.result?.mediaLimit||0);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('تعذّر قراءة الحد'))});}
 async function saveMedia(input,kind,id,blob,association){
  const scope=scopeOf(input);kind=String(kind||'');id=String(id||'');if(!['profile','media'].includes(kind)||!validId(id)||!(blob instanceof Blob)||!blob.size)throw Error('الملف غير صالح للحفظ');
  const jid=String(association?.jid||''),messageId=String(association?.messageId||'');
  if(kind==='media'&&(!validId(jid)||!validId(messageId)))throw Error('يجب ربط الوسائط برسالة محفوظة');
  const db=await scopedOpen(scope);return new Promise((resolve,reject)=>{
   const tx=db.transaction(['config','media','messages'],'readwrite'),st=tx.objectStore('media'),cfg=tx.objectStore('config').get(scope.key),key=JSON.stringify([scope.key,kind,id]);let used=0,old=0,result=null,reason='';
   function start(){const limit=kind==='profile'?32*1024*1024:Number(cfg.result?.mediaLimit||0);if(!Number.isSafeInteger(limit)||limit<1){reason='حدد حد مساحة الوسائط في الإعدادات أولاً';tx.abort();return;}
    if(kind==='profile'&&blob.size>4*1024*1024){reason='صورة البروفايل كبيرة جداً';tx.abort();return;}
    const candidates=[];const req=st.index('scope').openCursor(IDBKeyRange.only(scope.key));req.onsuccess=()=>{const cursor=req.result;if(cursor){if(cursor.value.kind===kind){used+=Number(cursor.value.size)||0;if(cursor.value.key===key)old=Number(cursor.value.size)||0;else if(kind==='profile')candidates.push({key:cursor.value.key,size:Number(cursor.value.size)||0,updatedAt:Number(cursor.value.updatedAt)||0})}cursor.continue();return;}
     if(kind==='profile'){candidates.sort((a,b)=>a.updatedAt-b.updatedAt);while(used-old+blob.size>limit&&candidates.length){const victim=candidates.shift();st.delete(victim.key);used-=victim.size;}}
     if(used-old+blob.size>limit){reason='امتلأ حد الوسائط؛ زِده أو نظّف التخزين من الإعدادات';tx.abort();return;}
     st.put({key,scope:scope.key,kind,id,jid:kind==='media'?jid:'',messageId:kind==='media'?messageId:'',blob,size:blob.size,updatedAt:Date.now()});result={saved:true,bytes:blob.size};
    };
   }
   cfg.onsuccess=()=>{if(kind!=='media'){start();return;}const msg=tx.objectStore('messages').get(JSON.stringify([scope.key,jid,messageId]));msg.onsuccess=()=>{if(!msg.result||msg.result.tombstone||!msg.result.data){reason='الرسالة غير محفوظة أو حُذفت؛ لم تُحفظ الوسائط';tx.abort();return;}start()}};
   tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error||Error(reason||'تعذّر حفظ الملف'));tx.onabort=()=>reject(Error(reason||tx.error?.message||'تعذّر حفظ الملف'));
  });
 }
 async function readMedia(input,kind,id){const scope=scopeOf(input);if(!['profile','media'].includes(kind)||!validId(String(id||'')))throw Error('معرّف الملف غير صالح');const db=await scopedOpen(scope);return new Promise((resolve,reject)=>{const tx=db.transaction('media','readonly'),req=tx.objectStore('media').get(JSON.stringify([scope.key,kind,String(id)]));tx.oncomplete=()=>resolve(req.result?.blob||null);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('تعذّر قراءة الملف'))});}
 async function stats(input){
  const scope=scopeOf(input),db=await scopedOpen(scope),result={messages:0,chats:0,media:0,profile:0,messageBytes:0,chatBytes:0,mediaBytes:0,profileBytes:0,mediaLimit:0};
  return new Promise((resolve,reject)=>{const tx=db.transaction(stores,'readonly');for(const name of ['messages','chats','media'])cursorAll(tx.objectStore(name).index('scope'),scope.key,r=>{if(name==='media'){const k=r.kind==='profile'?'profile':'media';result[k]++;result[k+'Bytes']+=Number(r.size)||0}else if(!r.tombstone){result[name]++;result[name==='messages'?'messageBytes':'chatBytes']+=Number(r.size)||0}});const cfg=tx.objectStore('config').get(scope.key);cfg.onsuccess=()=>{result.mediaLimit=cfg.result?.mediaLimit||0};tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('تعذّر حساب المساحة'))});
 }
 async function clear(input,names){
  const scope=scopeOf(input),set=new Set(Array.isArray(names)?names:[]);if(!set.size||[...set].some(x=>!['messages','chats','media','profile'].includes(x)))throw Error('اختر البيانات المحلية المراد تنظيفها');
  const targets=[...(set.has('messages')?['messages']:[]),...(set.has('chats')?['chats']:[]),...((set.has('media')||set.has('profile')||set.has('messages'))?['media']:[]),...(set.has('chats')?['config']:[])],db=await scopedOpen(scope);
  return transaction(db,targets,'readwrite',(tx,done)=>{const result={deleted:0};for(const name of targets)cursorAll(tx.objectStore(name).index('scope'),scope.key,(r,c)=>{if(name==='config'){if(r.key===groupVersionKey(scope)){c.delete();result.deleted++}return}if(name!=='media'||set.has(r.kind)||(set.has('messages')&&r.kind==='media')){c.delete();result.deleted++}});done(result);});
 }
 root.LocalChatStore=Object.freeze({scopeOf,saveMessages,readMessages,storedMessageIds,saveChatList,listChats,getGroupVersion,setGroupVersion,markGroupsAbsent,setArchived,setFavorite,observeGroupUnread,markGroupRead,setMediaLimit,getMediaLimit,saveMedia,readMedia,stats,clear,requestPersistence:async()=>!!(await root.navigator?.storage?.persist?.())});
})(typeof window!=='undefined'?window:globalThis);
