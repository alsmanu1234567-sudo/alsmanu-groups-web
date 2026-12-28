// Shared, device-local list controls. No account is selected here.
(()=>{'use strict';
 const searchIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M12 8v7m-3-3 3 3 3-3M8 18h8"/></svg>';
 const plus='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
 function filters(active){return `<div class="wa-filters" role="group" aria-label="تصفية المحادثات"><button type="button" data-wa-filter="all" aria-pressed="${active==='all'}">الكل</button><button type="button" data-wa-filter="unread" aria-pressed="${active==='unread'}">غير المقروءة</button><button type="button" data-wa-filter="favorite" aria-pressed="${active==='favorite'}">المفضلة</button><button type="button" data-wa-groups>المجموعات</button><button type="button" class="wa-filter-add" data-wa-add aria-label="إضافة محادثة">${plus}</button></div>`;}
 function archive(count,open){return `<span class="wa-archive-icon">${searchIcon}</span><span class="wa-archive-label">${open?'العودة للمحادثات':'مؤرشفة'}</span>${!open&&count?`<span class="wa-archive-count">${Number(count)}</span>`:''}`;}
 function wire(host,{onFilter,onGroups,onAdd}){host.querySelectorAll('[data-wa-filter]').forEach(button=>button.onclick=()=>onFilter(button.dataset.waFilter));const groups=host.querySelector('[data-wa-groups]'),add=host.querySelector('[data-wa-add]');if(groups)groups.onclick=onGroups;if(add)add.onclick=onAdd;}
 function actions(title,items){
  window.closeChatListActions?.();const old=document.activeElement,overlay=document.createElement('div');overlay.id='wa-list-action-sheet';overlay.className='wa-action-scrim';
  const panel=document.createElement('section');panel.className='wa-action-panel';panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label','خيارات المحادثة');
  const heading=document.createElement('h2');heading.textContent=String(title||'المحادثة');panel.appendChild(heading);
  let closing=false;const close=()=>{if(closing)return;closing=true;document.removeEventListener('keydown',onKey,true);overlay.remove();window.closeChatListActions=null;if(old?.isConnected)old.focus?.({preventScroll:true})};
  window.closeChatListActions=close;
  const onKey=e=>{if(e.key==='Escape'){e.preventDefault();close()}};document.addEventListener('keydown',onKey,true);
  for(const item of items){const b=document.createElement('button');b.type='button';b.textContent=item.label;b.onclick=()=>{close();Promise.resolve().then(item.run).catch(error=>window.toast?.(error.message||'تعذّر تنفيذ الإجراء'))};panel.appendChild(b)}
  const cancel=document.createElement('button');cancel.type='button';cancel.className='wa-action-cancel';cancel.textContent='إلغاء';cancel.onclick=close;panel.appendChild(cancel);
  overlay.appendChild(panel);overlay.onclick=e=>{if(e.target===overlay)close()};document.body.appendChild(overlay);panel.querySelector('button')?.focus({preventScroll:true});
 }
 function wireRow(node,openActions){
  let timer=null,startX=0,startY=0,suppress=false;const cancel=()=>{if(timer){clearTimeout(timer);timer=null}};
  node.addEventListener('contextmenu',e=>{e.preventDefault();cancel();suppress=true;openActions();setTimeout(()=>{suppress=false},700)});
  node.addEventListener('pointerdown',e=>{if(e.button!==0||e.target.closest('button'))return;startX=e.clientX;startY=e.clientY;cancel();timer=setTimeout(()=>{timer=null;suppress=true;openActions();setTimeout(()=>{suppress=false},700)},550)});
  node.addEventListener('pointermove',e=>{if(Math.abs(e.clientX-startX)>12||Math.abs(e.clientY-startY)>12)cancel()});
  for(const name of ['pointerup','pointercancel','pointerleave'])node.addEventListener(name,cancel);
  node.addEventListener('click',e=>{if(suppress){e.preventDefault();e.stopImmediatePropagation();suppress=false}},true);
  node.addEventListener('keydown',e=>{if(e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10')){e.preventDefault();openActions()}});
  node.querySelector('[data-row-actions]')?.addEventListener('click',e=>{e.stopPropagation();openActions()});
 }
 window.addEventListener('single-account-context',e=>{if(e.detail?.status==='blocked'||e.detail?.changed)window.closeChatListActions?.()});
 window.ChatListControls=Object.freeze({filters,archive,wire,actions,wireRow});
})();
