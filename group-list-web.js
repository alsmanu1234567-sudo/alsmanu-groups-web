// Group conversations are listed only from the unique verified socket, not the shared legacy overview.
(()=>{'use strict';
 let root=null,rows=[],account=null,query='',showArchive=false,seq=0,timer=null,blocked=false;
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const same=a=>{const b=window.SingleAccountContext?.snapshot();return a&&b&&a.serverId===b.serverId&&a.phone===b.phone&&a.sourceNumberId===b.sourceNumberId};
 const token=()=>sessionStorage.getItem('fw_token')||new URLSearchParams(location.search).get('token')||window.TOKEN||'';
 function time(ts){if(!ts)return '';const d=new Date(Number(ts));return d.toDateString()===new Date().toDateString()?d.toLocaleTimeString('ar',{hour:'2-digit',minute:'2-digit'}):d.toLocaleDateString('ar',{day:'numeric',month:'short'})}
 function draw(){
  if(!root?.isConnected||!same(account))return;
  const visible=rows.filter(c=>Boolean(c.archived)===showArchive).filter(c=>!query||String(c.name||'').toLowerCase().includes(query)||String(c.preview||'').toLowerCase().includes(query));
  root.innerHTML=`<section class="gl-wrap"><div class="gl-head"><h2>المجموعات</h2><button type="button" data-refresh>↻ تحديث</button></div><button class="gl-archive" type="button" data-toggle>${showArchive?'← العودة للمجموعات':'▣ المؤرشفة على هذا الجهاز · '+rows.filter(c=>c.archived).length}</button><div class="gl-list">${visible.length?visible.map(c=>`<article class="gl-row" data-jid="${esc(c.jid)}" tabindex="0" role="button" aria-label="فتح ${esc(c.name)}"><div class="gl-avatar"><img data-group-avatar="${esc(c.jid)}" alt=""><span>👥</span></div><div class="gl-main"><div><b>${esc(c.name)}</b><time>${esc(time(c.lastTs))}</time></div><small>${esc(c.preview?(c.fromMe?'أنت: ':'')+c.preview:'لا توجد رسالة محفوظة')}</small></div><div class="gl-status">${c.unreadMention?'<span title="ذكر منذ آخر فتح">@</span>':''}${c.unreadGap?'<span title="العدد غير مكتمل">!</span>':c.unreadCount>0?'<span title="رسائل رُصدت منذ آخر فتح">'+esc(c.unreadCount)+'</span>':''}</div><button type="button" data-archive="${esc(c.jid)}" aria-label="${c.archived?'إلغاء الأرشفة':'أرشفة المجموعة'}">${c.archived?'↥':'⌄'}</button></article>`).join(''):'<div class="gl-empty">'+(showArchive?'لا توجد مجموعات مؤرشفة على الجهاز.':query?'لا توجد نتائج.':'لا توجد مجموعات متاحة لهذا الرقم.')+'</div>'}</div><p class="gl-note">العداد والذكر لما رصده البوت منذ بدء المتابعة على هذا الجهاز، لا ما سبقها؛ ! تعني أن السجل غير مكتمل.</p><button type="button" class="gl-manage" data-manage>إدارة المجموعات وإجراءات البوت</button></section>`;
  root.querySelector('[data-refresh]').onclick=()=>render(root);
  root.querySelector('[data-toggle]').onclick=()=>{showArchive=!showArchive;draw()};
  root.querySelector('[data-manage]').onclick=()=>window.selectTab('groupAdmin');
  root.querySelectorAll('[data-jid]').forEach(el=>{const open=()=>{const row=rows.find(r=>r.jid===el.dataset.jid);if(row&&same(account))window.ChatUI?.open({jid:row.jid,name:row.name,sourceNumberId:account.sourceNumberId})};el.onclick=e=>{if(!e.target.closest('[data-archive]'))open()};el.onkeydown=e=>{if(e.target!==el)return;if(e.key==='Enter'||e.key===' '){e.preventDefault();open()}}});
  root.querySelectorAll('[data-archive]').forEach(button=>button.onclick=async e=>{e.stopPropagation();const row=rows.find(r=>r.jid===button.dataset.archive);if(!row||!same(account))return;try{await window.LocalChatStore.setArchived(account,row.jid,!row.archived);if(same(account)){row.archived=!row.archived;draw()}}catch(error){window.toast?.('تعذرت الأرشفة على الجهاز: '+error.message)}});
  root.querySelectorAll('[data-group-avatar]').forEach(img=>{const a=account,jid=img.dataset.groupAvatar,url='/api/wa/chat/group/pic?'+new URLSearchParams({jid,sourceNumberId:a.sourceNumberId,token:token()});img.onerror=()=>{img.hidden=true};img.onload=()=>{img.nextElementSibling.hidden=true};window.LocalFileCache?.resolve(a,'profile',jid,window.BOT_API_URL?window.BOT_API_URL(url):url).then(src=>{if(src&&img.isConnected&&same(a))img.src=src}).catch(()=>{if(img.isConnected)img.hidden=true})});
 }
 async function render(view,quiet=false){
  root=view;const request=++seq;if(!quiet)view.innerHTML='<div class="gl-empty">جارٍ التحقق من الرقم وتحميل المجموعات…</div>';
  try{
   const a=await window.SingleAccountContext.refresh();if(request!==seq||!view.isConnected||!a)return;
   const r=await fetch('/api/wa/chat/groups-list?'+new URLSearchParams({sourceNumberId:a.sourceNumberId,...(!quiet?{refresh:'1'}:{})}),{headers:{'x-webapp-token':token()},cache:'no-store'}),data=await r.json();
   if(!r.ok||data.error)throw Error(data.error||'تعذر تحميل المجموعات');
   if(request!==seq||!view.isConnected||!same(a)||data.sourceNumberId!==a.sourceNumberId)return;
   const incoming=Array.isArray(data.groups)?data.groups.filter(c=>String(c.jid||'').endsWith('@g.us')):[];
   let stored=[];try{await window.LocalChatStore.saveChatList(a,incoming);if(incoming.every(c=>Array.isArray(c.observed)))await window.LocalChatStore.observeGroupUnread(a,incoming,window.ChatUI?.getActive?.()?.jid||'');stored=await window.LocalChatStore.listChats(a)}catch(error){window.toast?.('تعذر حفظ قائمة المجموعات على الجهاز: '+error.message)}
   if(request!==seq||!same(a))return;const saved=new Map(stored.map(c=>[c.jid,c]));
   blocked=false;rows=incoming.map(c=>{const local=saved.get(c.jid)||{};return {...c,archived:!!local.archived,unreadCount:local.unreadCount||0,unreadMention:!!local.unreadMention,unreadGap:!!local.unreadGap}});account=a;draw();if(!timer)timer=setInterval(()=>{if(!document.hidden&&root?.isConnected&&document.querySelector('.tabs [data-tab=groups].act'))void render(root,true)},15000);
  }catch(error){if(request!==seq||!view.isConnected)return;blocked=true;account=null;rows=[];view.innerHTML=`<div class="gl-empty"><b>⚠ لم تُعرض المجموعات</b><br>${esc(error.message)}<br><button type="button" data-retry>إعادة المحاولة</button></div>`;view.querySelector('[data-retry]').onclick=()=>render(view)}
 }
 window.addEventListener('chat-opened',e=>{const jid=e.detail?.jid,a=account;if(!jid||!same(a)||!jid.endsWith('@g.us'))return;void window.LocalChatStore.markGroupRead(a,jid).then(()=>{const row=rows.find(c=>c.jid===jid);if(row&&same(a)){row.unreadCount=0;row.unreadMention=false;row.unreadGap=false;draw()}}).catch(()=>{})});
 window.addEventListener('single-account-context',e=>{
  const d=e.detail||{},active=root?.isConnected&&(typeof TAB==='undefined'||TAB==='groups');
  if(d.status==='ready'&&blocked){blocked=false;if(active)setTimeout(()=>{if(root?.isConnected&&(typeof TAB==='undefined'||TAB==='groups'))void render(root)},0);return;}
  if(d.status==='blocked'||(d.status==='ready'&&account&&d.changed)){
   blocked=true;seq++;account=null;rows=[];
   if(active){root.innerHTML=`<div class="gl-empty">⚠ توقف عرض المجموعات<br>${esc(d.message||'تغير الرقم المتصل')}<br><button data-retry>إعادة المحاولة</button></div>`;root.querySelector('[data-retry]').onclick=()=>render(root)}
  }
 });
 window.GroupChatList=Object.freeze({render,setFilter(value){query=String(value||'').trim().toLowerCase();draw()},stop(){seq++;clearInterval(timer);timer=null}});
})();
