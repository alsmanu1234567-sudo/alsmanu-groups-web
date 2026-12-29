(() => {
  'use strict';
  const tabs=document.querySelector('.tabs'),brand=document.querySelector('.brandline');
  if(!tabs||!brand)return;
  // The existing buttons and selectTab handlers remain the source of truth.
  const order=['chats','status','groups','replies','you','groupAdmin','channels','dashboard','rules','members','schedule','ai','messages','mymsgs','autoJoin','sessions','settings'];
  const byId=new Map([...tabs.querySelectorAll('.tab')].map(b=>[b.dataset.tab,b]));
  for(const id of order){const button=byId.get(id);if(button)tabs.appendChild(button)}
  requestAnimationFrame(()=>{tabs.scrollLeft=0});
  const menu=document.createElement('button');menu.type='button';menu.className='bot-menu-button';menu.setAttribute('aria-label','فتح قائمة الأقسام');menu.setAttribute('aria-expanded','false');menu.setAttribute('aria-controls','bot-drawer');menu.innerHTML='<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg>';brand.prepend(menu);
  const shade=document.createElement('div');shade.className='bot-drawer-shade';shade.setAttribute('aria-hidden','true');
  const drawer=document.createElement('aside');drawer.id='bot-drawer';drawer.className='bot-drawer';drawer.setAttribute('aria-label','قائمة البوت');drawer.setAttribute('aria-hidden','true');
  drawer.innerHTML='<div class="bot-drawer-top"><div class="bot-drawer-topline"><span>حساب واتساب</span><button type="button" class="bot-drawer-close" aria-label="إغلاق القائمة">×</button></div><div class="bot-account-avatar" aria-hidden="true">◉</div><div class="bot-account-name">جارٍ التحقق من الرقم…</div><div class="bot-account-phone"></div><small class="bot-account-hint">الرقم الوحيد المتصل بالسيرفر المحدد</small></div><nav class="bot-drawer-list" aria-label="الأقسام"></nav>';
  const list=drawer.querySelector('.bot-drawer-list'),avatar=drawer.querySelector('.bot-account-avatar'),accountName=drawer.querySelector('.bot-account-name'),accountPhone=drawer.querySelector('.bot-account-phone');
  for(const id of order){const original=byId.get(id);if(!original)continue;const b=document.createElement('button');b.type='button';b.dataset.destination=id;b.innerHTML=original.innerHTML;list.appendChild(b);b.onclick=()=>{original.click();close()}}
  const refresh=document.createElement('button');refresh.type='button';refresh.className='bot-drawer-refresh';refresh.innerHTML='<span class="tab-icon" aria-hidden="true">↻</span><span>تحديث البيانات</span>';refresh.onclick=()=>{close();document.querySelector('.header-refresh')?.click()};list.appendChild(refresh);
  const install=document.createElement('button');install.type='button';install.className='bot-install-entry';install.innerHTML='<span class="tab-icon" aria-hidden="true">⇩</span><span>تثبيت التطبيق</span>';install.onclick=()=>{close();document.querySelector('[data-install-app]')?.click()};list.appendChild(install);
  document.body.append(shade,drawer);
  let selected='',numbers=[],generation=0,avatarUrl='';
  function token(){return new URLSearchParams(location.search).get('token')||sessionStorage.getItem('fw_token')||''}
  async function request(path){const r=await fetch(path,{headers:{'x-webapp-token':token()}});if(!r.ok)throw Error('HTTP '+r.status);return r}
  function cleanAvatar(){if(avatarUrl){URL.revokeObjectURL(avatarUrl);avatarUrl=''}avatar.textContent='◉'}
  function syncNav(ensureVisible=false){for(const b of list.querySelectorAll('button')){const original=byId.get(b.dataset.destination);if(original?.classList.contains('act'))b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')}
    if(ensureVisible){const active=tabs.querySelector('.tab.act');if(active){const r=active.getBoundingClientRect(),bar=tabs.getBoundingClientRect();const delta=r.left<bar.left?r.left-bar.left-6:r.right>bar.right?r.right-bar.right+6:0;if(delta)tabs.scrollBy({left:delta,behavior:'smooth'})}}
  }
  new MutationObserver(()=>syncNav(true)).observe(tabs,{subtree:true,attributes:true,attributeFilter:['class','aria-current']});syncNav();
  function open(){if(document.body.classList.contains('bot-drawer-open'))return;document.body.classList.add('bot-drawer-open');drawer.setAttribute('aria-hidden','false');menu.setAttribute('aria-expanded','true');list.scrollTop=0;syncNav();requestAnimationFrame(()=>{if(document.body.classList.contains('bot-drawer-open'))drawer.querySelector('.bot-drawer-close').focus({preventScroll:true})});void loadNumbers()}
  function close(){if(!document.body.classList.contains('bot-drawer-open'))return;document.body.classList.remove('bot-drawer-open');drawer.setAttribute('aria-hidden','true');menu.setAttribute('aria-expanded','false');menu.focus({preventScroll:true})}
  menu.onclick=open;shade.onclick=close;drawer.querySelector('.bot-drawer-close').onclick=close;
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('bot-drawer-open')){e.preventDefault();e.stopPropagation();close()}},true);
  drawer.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();return}if(e.key!=='Tab')return;const a=[...drawer.querySelectorAll('button,select')].filter(x=>!x.disabled);if(!a.length)return;if(e.shiftKey&&document.activeElement===a[0]){e.preventDefault();a[a.length-1].focus()}else if(!e.shiftKey&&document.activeElement===a[a.length-1]){e.preventDefault();a[0].focus()}});
  async function loadNumbers(){
    const seq=++generation;cleanAvatar();accountName.textContent='جارٍ التحقق من الرقم…';accountPhone.textContent='';
    try{const account=await window.SingleAccountContext.refresh();if(seq!==generation||!account)return;
      selected=account.sourceNumberId;numbers=[{id:selected,number:'+'+account.phone}];await paintAccount();
    }catch(error){if(seq===generation){selected='';numbers=[];accountName.textContent='تعذّر عرض حساب واتساب';accountPhone.textContent=error.message;cleanAvatar()}}
  }
  async function paintAccount(){const seq=++generation,id=selected,n=numbers.find(n=>n.id===id);cleanAvatar();accountName.textContent=n?'جارٍ تحميل الاسم…':'لا يوجد رقم مؤكد';accountPhone.textContent=n?.number||'';if(!n)return;
    try{const data=await (await request('/api/wa/chat/account?sourceNumberId='+encodeURIComponent(id))).json();if(seq!==generation)return;accountName.textContent=data.name||'الاسم غير متاح';accountPhone.textContent=data.number||n.number||'';
      if(!data.connected)return;const digits=String(data.number||'').replace(/[^0-9]/g,''),ctx=window.SingleAccountContext?.snapshot();if(!digits||!ctx||ctx.sourceNumberId!==id||ctx.phone!==digits)return;
      const jid=digits+'@s.whatsapp.net',q=new URLSearchParams({jid,sourceNumberId:id}),url=typeof window.BOT_API_URL==='function'?window.BOT_API_URL('/api/wa/chats/pic?'+q):'/api/wa/chats/pic?'+q;
      const cached=await window.LocalFileCache.resolve(ctx,'profile',jid,url);if(seq!==generation||!cached)return;const img=document.createElement('img');img.alt='';img.src=cached;img.onerror=()=>{if(seq===generation&&avatar.contains(img))cleanAvatar()};avatar.replaceChildren(img);
    }catch{if(seq===generation&&accountName.textContent==='جارٍ تحميل الاسم…')accountName.textContent='الاسم غير متاح'}
  }
  let reconnectChat=null;
  window.addEventListener('single-account-context',e=>{
    const d=e.detail||{};
    if(d.status==='blocked'){
      generation++;selected='';numbers=[];cleanAvatar();accountName.textContent='تعذّر عرض حساب واتساب';accountPhone.textContent=d.message||'';
      if(d.code==='NETWORK_UNAVAILABLE'){
        if(document.getElementById('hck-bg'))reconnectChat=window.ChatUI?.captureForReconnect?.()||null;
      }else reconnectChat=null;
      if(document.getElementById('hck-bg'))window.ChatUI?.close?.();
      return;
    }
    if(d.status!=='ready')return;
    if(reconnectChat){const saved=reconnectChat;reconnectChat=null;window.ChatUI?.restoreAfterReconnect?.(saved,d.account);return;}
    if(d.changed){generation++;selected='';numbers=[];cleanAvatar();accountName.textContent='جارٍ التحقق من الرقم…';accountPhone.textContent='';if(document.getElementById('hck-bg'))window.ChatUI?.close?.();}
  });
  window.SingleAccountContext?.start?.();
  let gesture=null;document.addEventListener('touchstart',e=>{if(e.touches.length!==1||document.getElementById('hck-bg')||document.body.classList.contains('bot-drawer-open')||e.target.closest?.('.tabs,.sheet.open,input,textarea,select'))return;const t=e.touches[0];if(t.clientX>=innerWidth-24)gesture={x:t.clientX,y:t.clientY};},{passive:true});
  document.addEventListener('touchend',e=>{if(!gesture)return;const t=e.changedTouches[0],dx=t.clientX-gesture.x,dy=t.clientY-gesture.y;gesture=null;if(dx < -75 && Math.abs(dx)>Math.abs(dy)*1.5)open()},{passive:true});
})();
