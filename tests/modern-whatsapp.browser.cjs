const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/opt/playwright/node_modules/playwright');
const fs=require('fs'),http=require('http'),path=require('path'),assert=require('assert/strict');
(async()=>{
 const basePath=path.join(__dirname,'..');const server=http.createServer((req,res)=>{const file=path.join(basePath,decodeURIComponent(new URL(req.url,'http://x').pathname==='/ ' ? '/index.html' : new URL(req.url,'http://x').pathname));if(!file.startsWith(basePath))return res.writeHead(403).end();fs.readFile(file,(err,data)=>{if(err)return res.writeHead(404).end();res.setHeader('Content-Type',file.endsWith('.html')?'text/html; charset=utf-8':file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':'application/octet-stream');res.end(data)})});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/opt/playwright/browsers/chromium-1247/chrome-linux64/chrome',args:['--no-sandbox']});
 try{const page=await browser.newPage({viewport:{width:Number(process.env.TEST_WIDTH||390),height:844},deviceScaleFactor:1});const errors=[];page.on('pageerror',e=>errors.push(e.message));let multiple=false,observed=[{id:'old',fromMe:false,mentioned:false}],apiRequests=[];
 await page.addInitScript((design)=>{window.__design=design},process.env.TEST_DESIGN||'modern');
 await page.addInitScript((lightChat)=>{localStorage.setItem('bot_chat_design_v1',window.__design||'modern');window.BOT_API_URL=x=>x;window.MULTI_SERVER_ACTIVE=true;if(lightChat){localStorage.setItem('bot_ui_theme_v1','forest');localStorage.setItem('bot_chat_design_v1','modern')}},!!process.env.TEST_LIGHT_CHAT);
 await page.route('**/bridge-multi.js*',route=>route.fulfill({contentType:'application/javascript',body:''}));await page.route('**/bridge.js*',route=>route.fulfill({contentType:'application/javascript',body:''}));
 await page.route('**/api/**',async route=>{const u=new URL(route.request().url()),p=u.pathname;apiRequests.push(u);let data={ok:true};
  if(p==='/api/fw/overview')data={numbers:['249123456789'],groups:[],channels:[],rules:[],waConnected:true};
  if(p==='/api/webapp/account')data={ok:true,id:'a'.repeat(32),name:'سيرفر'};
  if(p==='/api/wa/chat/numbers')data={autoSelectionSafe:true,singleAccountVerified:true,numbers:[{id:'numA',number:'+249123456789',connected:true},...(multiple?[{id:'numB',number:'+249100000000',connected:true}]:[])]};
  if(p==='/api/wa/chat/groups-list')data={ok:true,sourceNumberId:'numA',groups:[{jid:'120363000001@g.us',name:'مجموعة اختبار',preview:process.env.TEST_OVERFLOW?'هذه رسالة تجريبية طويلة جدا لمعاينة المحادثات '.repeat(25):'رسالة مجموعة',lastTs:Date.now(),observed}]};
  if(p==='/api/wa/chats')data={ok:true,chats:[{jid:'123456789@s.whatsapp.net',name:'أحمد',number:'123456789',preview:process.env.TEST_OVERFLOW?'نص_متصل_طويل_جداً_لاختبار_العرض_'.repeat(50):'رسالة خاصة',lastTs:Date.now()},{jid:'234567890@s.whatsapp.net',name:'🎀 اختبار',preview:'صباح الخير',lastTs:Date.now()},{jid:'120363000001@g.us',name:'ليست خاصة'}]};
  if(p==='/api/wa/chat/local-sync')data={ok:true,sourceNumberId:'numA',batches:[],nextOffset:null};
  if(p==='/api/wa/chat/group-new-messages')data={ok:true,sourceNumberId:'numA',batches:route.request().postDataJSON().batches.map(b=>({jid:b.jid,messages:b.ids.map(id=>({id,text:'رسالة محفوظة'}))})),missing:[]};
  if(p==='/api/wa/chat/messages'){const jid=u.searchParams.get('jid'),ts=Date.now();data={ok:true,messages:[{id:'sys',jid,fromMe:true,type:'system',text:'💚💙',ack:1,ackVersion:2,ts},{id:'literal',jid,fromMe:true,type:'text',text:'system ملصق',ts:ts+1},{id:'sticker',jid,fromMe:true,type:'sticker',hasMedia:true,ts:ts+2},{id:'photo',jid,fromMe:true,type:'image',hasMedia:true,text:'تعليق الصورة',ts:ts+3},{id:'video',jid,fromMe:true,type:'video',hasMedia:true,ts:ts+4},{id:'poll',jid,fromMe:true,type:'poll',text:'سؤال',rich:{kind:'poll',title:'عنوان الاستطلاع'},ts:ts+5},{id:'voice',jid,fromMe:true,type:'ptt',hasMedia:true,seconds:4,ts:ts+6},{id:'reply',jid,fromMe:true,type:'text',text:'رد',replyTo:'old',replyPreview:'النص المقتبس',ts:ts+7},{id:'incoming-photo',jid,fromMe:false,type:'image',hasMedia:true,participant:'123456789@s.whatsapp.net',ts:ts+8},{id:'incoming',jid,fromMe:false,type:'text',text:'مرحباً',name:'سارة',participant:'123456789@s.whatsapp.net',ts:ts+8}],group:{name:'اختبار',connected:true},cursor:0}};
  if(p==='/api/wa/chat/account')data={ok:true,name:'حساب تجريبي',number:'+249123456789',connected:true};
  if(p.includes('/media'))return route.fulfill({status:200,contentType:'image/webp',body:Buffer.from('test-media')});
  if(p==='/api/wa/chat/ai')data={ok:true,reply:'رد محاكى'};
  if(p.includes('/pic')||p.endsWith('/stream')||p.endsWith('/wait'))return route.fulfill({status:404,contentType:'application/json',body:'{}'});
  return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
 });
 await page.goto('http://127.0.0.1:'+server.address().port+'/index.html?token=test&section=groups');

 await page.getByText('مجموعة اختبار').waitFor({timeout:10000});await page.locator('.gl-row').click();await page.locator('[data-id="sys"]').waitFor();
 const incoming=page.locator('[data-id="incoming"]'),own=page.locator('[data-id="literal"]'),photo=page.locator('[data-id="incoming-photo"]');
 const scroll=async locator=>{for(let i=0;;i++){try{return await locator.scrollIntoViewIfNeeded()}catch(e){if(i>=2||!String(e).includes('not attached'))throw e}}};
 const design=process.env.TEST_DESIGN||'modern';
 assert.equal(await page.locator('html').getAttribute('data-chat-design'),design);
 assert.equal(await page.locator('#hck-bg').evaluate(e=>getComputedStyle(e).backgroundColor),design==='modern-dark'?'rgb(11, 20, 26)':'rgb(239, 234, 226)');
 await page.locator('#hck-wa-tools').click();assert.equal(await page.locator('#hck-wa-tools').getAttribute('aria-expanded'),'true');assert.equal(await page.locator('#hck-curtain-clip').getAttribute('aria-hidden'),'false');
 await page.locator('#hck-wa-tools').click();assert.equal(await page.locator('#hck-wa-tools').getAttribute('aria-expanded'),'false');
 await scroll(incoming);await incoming.locator('[data-wa-actions-toggle]').click();assert.equal(await incoming.locator('[data-aibtn]').isVisible(),true);await incoming.locator('[data-samar-reply]').click();assert.equal(await page.locator('#hck-reply').evaluate(e=>e.classList.contains('on')),true);assert.match(await page.locator('#hck-reply').innerText(),/مرحباً/);await page.locator('#hck-replycancel').click();
 await incoming.locator('[data-wa-actions-toggle]').click();await incoming.locator('[data-aibtn]').click();await page.locator('#hck-ai-overlay').waitFor();await page.waitForFunction(()=>document.querySelector('[data-ai-answer]')?.value==='رد محاكى');assert.ok(apiRequests.some(u=>u.pathname==='/api/wa/chat/ai'));await page.locator('[data-ai-close]').click();
 await incoming.locator('[data-wa-actions-toggle]').click();await incoming.locator('[data-reactbtn]').click();assert.equal(await page.locator('#hck-emojis.open [data-emoji]').count()>1,true);await page.locator('#hck-emojis').click({position:{x:4,y:4}});
 await scroll(own);await own.locator('[data-wa-actions-toggle]').click();await own.locator('[data-editbtn]').click();assert.equal(await page.locator('#hck-edit-text').inputValue(),'system ملصق');await page.locator('[data-edit-cancel]').click();
 await scroll(photo);await photo.locator('[data-wa-actions-toggle]').click();await photo.locator('[data-dl]').click();await page.waitForFunction(()=>document.querySelector('#hck-note')?.textContent.includes('تيليجرام'));assert.ok(apiRequests.some(u=>u.pathname==='/api/wa/chat/to-telegram'));
 await page.locator('#hck-pic').click();assert.equal(await page.locator('#hck-attach').isVisible(),true);await page.locator('#hck-pic').click();assert.equal(await page.locator('#hck-attach').isVisible(),false);
 await scroll(incoming);await incoming.focus();await page.keyboard.press('Enter');assert.equal(await incoming.locator('[data-samar-reply]').isVisible(),true);await page.keyboard.press('Escape');assert.equal(await incoming.locator('[data-samar-reply]').isVisible(),false);
 const bounds=await page.evaluate(()=>{const h=document.querySelector('#hck-bg').getBoundingClientRect(),c=document.querySelector('.hck-compose-box').getBoundingClientRect();return {scroll:document.documentElement.scrollWidth,width:innerWidth,left:c.left,right:c.right,top:h.top}});assert.ok(bounds.scroll<=bounds.width+1,JSON.stringify(bounds));assert.ok(bounds.left>=0&&bounds.right<=bounds.width+1,JSON.stringify(bounds));
 if(process.env.CHAT_SCREENSHOT_PATH)await page.screenshot({path:process.env.CHAT_SCREENSHOT_PATH});
 await page.evaluate(()=>{ChatUI.close();ChatUI.open({jid:'123456789@s.whatsapp.net',name:'أحمد',sourceNumberId:'numA'})});await page.locator('[data-id="incoming"]').waitFor();assert.equal(await page.locator('[data-id="incoming"] .hck-who').count(),0,'private chat does not repeat sender name');assert.deepEqual(errors,[]);
 console.log('PASS modern chat layout and message/header actions: '+design+' '+process.env.TEST_WIDTH);

 }finally{await browser.close();server.closeAllConnections?.();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1});
