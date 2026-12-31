// Group conversations are listed only from the unique verified socket, not the shared legacy overview.
(()=>{'use strict';
 let root=null,rows=[],account=null,query='',showArchive=false,category='all',seq=0,timer=null,blocked=false,busy=false,forceQueued=false,notice='',avatarObserver=null;
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const same=a=>{const b=window.SingleAccountContext?.snapshot();return a&&b&&a.serverId===b.serverId&&a.phone===b.phone&&a.sourceNumberId===b.sourceNumberId};
 const activeTab=()=>typeof TAB==='undefined'||TAB==='groups';
 const token=()=>sessionStorage.getItem('fw_token')||new URLSearchParams(location.search).get('token')||window.TOKEN||'';
 function time(ts){if(!ts)return '';const d=new Date(Number(ts));return d.toDateString()===new Date().toDateString()?d.toLocaleTimeString('ar',{hour:'2-digit',minute:'2-digit'}):d.toLocaleDateString('ar',{day:'numeric',month:'short'})}
 function draw(){
  if(!root?.isConnected||!activeTab()||!same(account))return;
  const visible=rows.filter(c=>Boolean(c.archived)===showArchive).filter(c=>category==='favorite'?c.favorite:category==='unread'?c.unreadCount>0||c.unreadGap:true).filter(c=>!query||String(c.name||'').toLowerCase().includes(query)||String(c.preview||'').toLowerCase().includes(query));
  avatarObserver?.disconnect();avatarObserver=null;
  root.innerHTML=`<section class="gl-wrap wa-chat-list">${window.ChatListControls.filters(category)}${notice?`<p class="gl-note" role="status">${esc(notice)}</p>`:''}<button class="gl-archive wa-archive" type="button" data-toggle>${window.ChatListControls.archive(rows.filter(c=>c.archived).length,showArchive)}</button><div class="gl-list">${visible.length?visible.map(c=>`<article class="gl-row" data-jid="${esc(c.jid)}" tabindex="0" role="button" aria-label="فتح ${esc(c.name)}"><div class="gl-avatar"><img data-group-avatar="${esc(c.jid)}" alt=""><span aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.3"/><path d="M2.5 19c0-3.3 2.8-5.8 6.5-5.8s6.5 2.5 6.5 5.8v.5h-13zm14-5.1c3.1.1 5 2.2 5 4.7v.9H17c.1-2.2-.6-4-1.6-5.6z"/></svg></span></div><div class="gl-main"><div><b>${esc(c.name)}</b><time>${esc(time(c.lastTs))}</time></div><small>${esc(c.membership==='absent'?(c.membershipReason==='kicked'?'تمت إزالتك من المجموعة':c.membershipReason==='left'?'غادرت المجموعة':'لم تعد المجموعة ضمن قائمتك؛ ربما غادرت أو أُزلت'):(c.preview?(c.fromMe?'أنت: ':'')+c.preview:'لا توجد رسالة محفوظة'))}</small></div><div class="gl-status">${c.unreadMention?'<span title="ذكر منذ آخر فتح">@</span>':''}${c.unreadReply?'<span title="رد عليك منذ آخر فتح" aria-label="رد عليك منذ آخر فتح">↩</span>':''}${c.unreadGap?'<span title="العدد غير مكتمل">!</span>':c.unreadCount>0?'<span title="رسائل رُصدت منذ آخر فتح">'+esc(c.unreadCount)+'</span>':''}</div><button type="button" class="wa-row-actions" data-row-actions aria-label="خيارات ${esc(c.name)}" title="خيارات المجموعة">⋮</button></article>`).join(''):'<div class="gl-empty">'+(showArchive?'لا توجد مجموعات مؤرشفة على الجهاز.':category==='favorite'?'لا توجد مجموعات مفضلة بعد. اضغط مطولاً على مجموعة لإضافتها.':category==='unread'?'لا توجد مجموعات غير مقروءة مرصودة.':query?'لا توجد نتائج.':'لا توجد مجموعات متاحة لهذا الرقم.')+'</div>'}</div>${category==='unread'?'<p class="gl-note">العداد والذكر والردود لما رصده البوت منذ بدء المتابعة على هذا الجهاز؛ ! تعني أن السجل غير مكتمل.</p>':''}<button type="button" class="wa-fab gl-fab" data-add-group aria-label="إضافة مجموعة"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4zM12 8v6M9 11h6"/></svg></button></section>`;
  const addGroup=()=>{window.selectTab('groupAdmin');setTimeout(()=>window.openGroupInviteBox?.(),0)};
  window.ChatListControls.wire(root,{onFilter:value=>{category=value;showArchive=false;draw()},onGroups:()=>{category='all';showArchive=false;draw()},onAdd:addGroup});
  root.querySelector('[data-add-group]').onclick=addGroup;
  root.querySelector('[data-toggle]').onclick=()=>{showArchive=!showArchive;category='all';draw()};
  root.querySelectorAll('[data-jid]').forEach(el=>{
    const open=()=>{const row=rows.find(r=>r.jid===el.dataset.jid);if(row?.membership==='absent'){window.toast?.(row.membershipReason==='kicked'?'تمت إزالتك من المجموعة':'لم تعد المجموعة ضمن قائمتك');return}if(row&&same(account))window.ChatUI?.open({jid:row.jid,name:row.name,sourceNumberId:account.sourceNumberId})};
    window.ChatListControls.wireRow(el,()=>openRowActions(el.dataset.jid));
    el.onclick=e=>{if(!e.target.closest('[data-row-actions]'))open()};el.onkeydown=e=>{if(e.target!==el)return;if(e.key==='Enter'||e.key===' '){e.preventDefault();open()}};
  });
  const loadAvatar=img=>{const a=account,jid=img.dataset.groupAvatar;if(!a||!img.isConnected||!same(a)||img.dataset.loading)return;img.dataset.loading='1';const url='/api/wa/chat/group/pic?'+new URLSearchParams({jid,sourceNumberId:a.sourceNumberId,token:token()});img.onerror=()=>{img.hidden=true};img.onload=()=>{img.hidden=false;img.nextElementSibling.hidden=true};window.LocalFileCache?.resolve(a,'profile',jid,window.BOT_API_URL?window.BOT_API_URL(url):url,{onUpdate:src=>{if(img.isConnected&&same(a))img.src=src}}).then(src=>{if(src&&img.isConnected&&same(a))img.src=src}).catch(()=>{if(img.isConnected)img.hidden=true})};
  const avatars=root.querySelectorAll('[data-group-avatar]');if('IntersectionObserver' in window){avatarObserver=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){avatarObserver?.unobserve(entry.target);loadAvatar(entry.target)}}),{rootMargin:'250px'});avatars.forEach(img=>avatarObserver.observe(img))}else avatars.forEach(loadAvatar);
 }
 function openRowActions(jid){
  const row=rows.find(r=>r.jid===jid),a=account;if(!row||!same(a))return;
  window.ChatListControls.actions(row.name||'مجموعة',[
   {label:row.archived?'إلغاء الأرشفة':'أرشفة المجموعة',run:async()=>{await window.LocalChatStore.setArchived(a,jid,!row.archived);if(same(a)){row.archived=!row.archived;draw()}}},
   {label:row.favorite?'إزالة من المفضلة':'إضافة إلى المفضلة',run:async()=>{await window.LocalChatStore.setFavorite(a,jid,!row.favorite);if(same(a)){row.favorite=!row.favorite;draw()}}},
   {label:'إدارة المجموعات',run:()=>window.selectTab('groupAdmin')}
  ]);
 }
 function sortedGroups(items){return items.filter(c=>String(c?.jid||'').endsWith('@g.us')).sort((a,b)=>(a.membership==='absent')-(b.membership==='absent')||(Number(b.lastTs)||0)-(Number(a.lastTs)||0)||String(a.name||'').localeCompare(String(b.name||''),'ar'))}
 async function saveNewGroupMessages(a,incoming,previous,request){
  const old=new Map(previous.map(row=>[row.jid,row])),pending=[];
  for(const group of incoming){
   const prior=old.get(group.jid),list=group.observed;if(!prior?.unreadTracking||!Array.isArray(list))continue;
   const cursor=String(prior.unreadCursor||''),index=cursor?list.findIndex(m=>String(m.id)===cursor):-1;if(cursor&&index<0)continue;
   const candidates=list.slice(index+1).map(m=>String(m.id||'')).filter(Boolean);if(!candidates.length)continue;
   const existing=new Set(await window.LocalChatStore.storedMessageIds(a,group.jid,candidates));
   const ids=[...new Set(candidates.filter(id=>!existing.has(id)))];if(ids.length)pending.push({jid:group.jid,ids});
  }
  let missing=0,chunk=[],size=0;
  async function send(){if(!chunk.length)return;if(request!==seq||!same(a))throw Error('تغيّر الرقم أثناء حفظ الرسائل');
   const r=await fetch('/api/wa/chat/group-new-messages',{method:'POST',headers:{'x-webapp-token':token(),'content-type':'application/json'},body:JSON.stringify({sourceNumberId:a.sourceNumberId,batches:chunk})}),data=await r.json();
   if(!r.ok||data.error||!Array.isArray(data.batches)||data.sourceNumberId!==a.sourceNumberId)throw Error(data.error||'تعذّر حفظ الرسائل الجديدة');
   if(request!==seq||!same(a))throw Error('تغيّر الرقم أثناء حفظ الرسائل');
   if(!Array.isArray(data.missing)||data.batches.length!==chunk.length)throw Error('استجابة الرسائل الجديدة غير مكتملة');
   const expected=new Set(chunk.flatMap(b=>b.ids.map(id=>JSON.stringify([b.jid,id])))),seen=new Set(),seenJids=new Set();
   for(const batch of data.batches){if(!Array.isArray(batch.messages)||seenJids.has(batch.jid)||!chunk.some(x=>x.jid===batch.jid))throw Error('استجابة الرسائل الجديدة غير صالحة');seenJids.add(batch.jid);for(const msg of batch.messages){const key=JSON.stringify([batch.jid,String(msg?.id||'')]);if(!expected.has(key)||seen.has(key))throw Error('استجابة الرسائل الجديدة غير صالحة');seen.add(key)}}
   for(const item of data.missing){const key=JSON.stringify([item?.jid,String(item?.id||'')]);if(!expected.has(key)||seen.has(key))throw Error('استجابة الرسائل الجديدة غير صالحة');seen.add(key)}
   if(seen.size!==expected.size)throw Error('استجابة الرسائل الجديدة غير مكتملة');
   for(const batch of data.batches){if(request!==seq||!same(a))throw Error('تغيّر الرقم أثناء حفظ الرسائل');await window.LocalChatStore.saveMessages(a,batch.jid,batch.messages)}
   missing+=data.missing.length;chunk=[];size=0;
  }
  for(const batch of pending){if(size+batch.ids.length>200||chunk.length>=100)await send();chunk.push(batch);size+=batch.ids.length}await send();return missing;
 }
 function startTimer(){if(!timer)timer=setInterval(()=>{if(!document.hidden&&root?.isConnected&&window.SingleAccountContext?.snapshot())void render(root,true)},15000)}
 function wirePull(view){
  if(view._groupPullWired)return;view._groupPullWired=true;let start=null;
  view.addEventListener('touchstart',e=>{if(e.touches.length===1&&window.scrollY<=0&&!document.querySelector('#hck-bg'))start={x:e.touches[0].clientX,y:e.touches[0].clientY};else start=null},{passive:true});
  view.addEventListener('touchend',e=>{if(!start)return;const p=e.changedTouches[0],dy=p.clientY-start.y,dx=Math.abs(p.clientX-start.x);start=null;if(dy>80&&dy>dx*1.5&&root===view&&activeTab()&&same(account))void render(view,true,true)},{passive:true});
 }
 async function render(view,quiet=false,force=false){
  root=view;wirePull(view);if(busy){if(force||!same(account)||(activeTab()&&!view.querySelector('.gl-wrap')))forceQueued=true;return}busy=true;const request=++seq;
  try{
   const a=window.SingleAccountContext.snapshot()||await window.SingleAccountContext.refresh();if(request!==seq||!view.isConnected||!a)return;
   const first=!same(account)||(activeTab()&&!view.querySelector('.gl-wrap'));
   if(first){account=a;rows=sortedGroups(await window.LocalChatStore.listChats(a));if(request!==seq||!same(a))return;blocked=false;notice=rows.length?'':'جارٍ تحميل المجموعات…';draw()}startTimer();
   const version=await window.LocalChatStore.getGroupVersion(a);if(request!==seq||!same(a))return;
   const params=new URLSearchParams({sourceNumberId:a.sourceNumberId,delta:'1',...(version?{version}:{}),...(force?{refresh:'1'}:{})});
   const r=await fetch('/api/wa/chat/groups-list?'+params,{headers:{'x-webapp-token':token()},cache:'no-store'}),data=await r.json();
   if(!r.ok||data.error)throw Error(data.error||'تعذر تحميل المجموعات');
   if(request!==seq||!view.isConnected||!same(a)||data.sourceNumberId!==a.sourceNumberId)return;
   const isDelta=data.mode==='delta',raw=isDelta?data.changes:data.groups;
   if(!Array.isArray(raw)||(isDelta&&!Array.isArray(data.removed)))throw Error('استجابة المجموعات غير مكتملة');
   if(raw.some(c=>!/^[A-Za-z0-9._-]{1,100}@g\.us$/i.test(String(c?.jid||'')))||new Set(raw.map(c=>c.jid)).size!==raw.length)throw Error('استجابة المجموعات غير مكتملة');
   const incoming=raw.map(c=>({...c,membership:'active'})),incomingIds=new Set(incoming.map(c=>c.jid));
   const events=data.membershipChanges&&typeof data.membershipChanges==='object'?data.membershipChanges:{};
   if(isDelta&&!incoming.length&&!data.removed.length&&!notice){const updates=Object.entries(events);if(!updates.length||updates.every(([jid,event])=>{const row=rows.find(r=>r.jid===jid);return !row||row.membership!=='absent'||!['kicked','left'].includes(event?.reason)||row.membershipReason===event.reason})){if(data.version&&data.version!==version)await window.LocalChatStore.setGroupVersion(a,data.version);return}}
   const previous=await window.LocalChatStore.listChats(a);
   const removed=isDelta?data.removed:previous.filter(c=>String(c.jid||'').endsWith('@g.us')&&c.membership!=='absent'&&!incomingIds.has(c.jid)).map(c=>c.jid);
   // Commit group metadata first even if fetching a new message subsequently fails.
   if(incoming.length)await window.LocalChatStore.saveChatList(a,incoming);
   const activeIds=incomingIds;
   const prior=new Map(previous.map(c=>[c.jid,c])),toMark=new Map(removed.map(jid=>[jid,{jid,reason:['kicked','left'].includes(events[jid]?.reason)?events[jid].reason:'unknown'}]));
   for(const row of previous){const event=events[row.jid];if(row.membership==='absent'&&!activeIds.has(row.jid)&&['kicked','left'].includes(event?.reason))toMark.set(row.jid,{jid:row.jid,reason:event.reason})}
   if(toMark.size)await window.LocalChatStore.markGroupsAbsent(a,[...toMark.values()]);
   if(request!==seq||!same(a))return;
   for(const item of toMark.values()){const old=prior.get(item.jid);if(item.reason==='kicked'&&old?.membershipReason!=='kicked')window.toast?.('تمت إزالتك من مجموعة '+(old?.name||''))}
   const missing=await saveNewGroupMessages(a,incoming,previous,request);
   if(incoming.length&&incoming.every(c=>Array.isArray(c.observed)))await window.LocalChatStore.observeGroupUnread(a,incoming,window.ChatUI?.getActive?.()?.jid||'');
   if(data.version&&data.version!==version)await window.LocalChatStore.setGroupVersion(a,data.version);
   if(request!==seq||!same(a))return;
   const next=sortedGroups(await window.LocalChatStore.listChats(a));if(request!==seq||!same(a))return;
   const nextNotice=missing?'بعض الرسائل الجديدة لم تعد متاحة في سجل السيرفر المؤقت.':'';const changed=JSON.stringify(rows)!==JSON.stringify(next)||notice!==nextNotice;rows=next;account=a;blocked=false;notice=nextNotice;if(changed||!view.querySelector('.gl-wrap'))draw();
  }catch(error){
   if(request!==seq||!view.isConnected)return;
   let storedChanged=false;if(account&&same(account)){try{const stored=sortedGroups(await window.LocalChatStore.listChats(account));if(request===seq&&same(account)){storedChanged=JSON.stringify(rows)!==JSON.stringify(stored);rows=stored}}catch{}}
   if(!activeTab()){notice='تعذّر تحديث المجموعات: '+error.message;return}
   if(account&&same(account)&&rows.length){const nextNotice='عرض المجموعات المحفوظة؛ تعذّر التحديث: '+error.message,changed=storedChanged||notice!==nextNotice||!view.querySelector('.gl-wrap');notice=nextNotice;if(changed)draw()}
   else {blocked=true;account=null;rows=[];view.innerHTML=`<div class="gl-empty"><b>⚠ لم تُعرض المجموعات</b><br>${esc(error.message)}<br><button type="button" data-retry>إعادة المحاولة</button></div>`;view.querySelector('[data-retry]').onclick=()=>render(view)}
  }finally{busy=false;if(forceQueued&&root?.isConnected){forceQueued=false;setTimeout(()=>void render(root,true,true),0)}}
 }
 window.addEventListener('chat-opened',e=>{const jid=e.detail?.jid,a=account;if(!jid||!same(a)||!jid.endsWith('@g.us'))return;void window.LocalChatStore.markGroupRead(a,jid).then(()=>{const row=rows.find(c=>c.jid===jid);if(row&&same(a)){row.unreadCount=0;row.unreadMention=false;row.unreadReply=false;row.unreadGap=false;draw()}}).catch(()=>{})});
 window.addEventListener('single-account-context',e=>{
  const d=e.detail||{},active=root?.isConnected&&(typeof TAB==='undefined'||TAB==='groups');
  if(d.status==='ready'&&blocked){blocked=false;if(active)setTimeout(()=>{if(root?.isConnected&&(typeof TAB==='undefined'||TAB==='groups'))void render(root)},0);return;}
  if(d.status==='blocked'||(d.status==='ready'&&account&&d.changed)){
   blocked=true;seq++;account=null;rows=[];
   if(active){root.innerHTML=`<div class="gl-empty">⚠ توقف عرض المجموعات<br>${esc(d.message||'تغير الرقم المتصل')}<br><button data-retry>إعادة المحاولة</button></div>`;root.querySelector('[data-retry]').onclick=()=>render(root)}
  }
 });
 window.GroupChatList=Object.freeze({render,syncBackground(){const view=document.getElementById('view');if(view&&window.SingleAccountContext?.snapshot())return render(view,true)},setFilter(value){query=String(value||'').trim().toLowerCase();draw()},stop(){seq++;avatarObserver?.disconnect();avatarObserver=null}});
})();
