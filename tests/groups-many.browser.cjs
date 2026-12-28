const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/opt/playwright/node_modules/playwright');
const fs=require('fs'),http=require('http'),path=require('path'),assert=require('assert/strict');
(async()=>{
 const basePath=path.join(__dirname,'..');const server=http.createServer((req,res)=>{const file=path.join(basePath,decodeURIComponent(new URL(req.url,'http://x').pathname==='/ ' ? '/index.html' : new URL(req.url,'http://x').pathname));if(!file.startsWith(basePath))return res.writeHead(403).end();fs.readFile(file,(err,data)=>{if(err)return res.writeHead(404).end();res.setHeader('Content-Type',file.endsWith('.html')?'text/html; charset=utf-8':file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':'application/octet-stream');res.end(data)})});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/opt/playwright/browsers/chromium-1247/chrome-linux64/chrome',args:['--no-sandbox']});
 try{const page=await browser.newPage({viewport:{width:Number(process.env.TEST_WIDTH||390),height:844},deviceScaleFactor:1});const errors=[];page.on('pageerror',e=>errors.push(e.message));let multiple=false,observed=[{id:'old',fromMe:false,mentioned:false}],apiRequests=[];
 await page.addInitScript((lightChat)=>{window.BOT_API_URL=x=>x;window.MULTI_SERVER_ACTIVE=true;if(lightChat){localStorage.setItem('bot_ui_theme_v1','forest');localStorage.setItem('bot_chat_design_v1','modern')}},!!process.env.TEST_LIGHT_CHAT);
 await page.route('**/bridge-multi.js*',route=>route.fulfill({contentType:'application/javascript',body:''}));await page.route('**/bridge.js*',route=>route.fulfill({contentType:'application/javascript',body:''}));
 await page.route('**/api/**',async route=>{const u=new URL(route.request().url()),p=u.pathname;apiRequests.push(u);let data={ok:true};
  if(p==='/api/fw/overview')data={numbers:['249123456789'],groups:[],channels:[],rules:[],waConnected:true};
  if(p==='/api/webapp/account')data={ok:true,id:'a'.repeat(32),name:'سيرفر'};
  if(p==='/api/wa/chat/numbers')data={autoSelectionSafe:true,singleAccountVerified:true,numbers:[{id:'numA',number:'+249123456789',connected:true},...(multiple?[{id:'numB',number:'+249100000000',connected:true}]:[])]};
  if(p==='/api/wa/chat/groups-list'){const version='a'.repeat(64);data=u.searchParams.get('version')===version?{ok:true,sourceNumberId:'numA',mode:'delta',version,changes:[],removed:[],membershipChanges:{}}:{ok:true,sourceNumberId:'numA',mode:'full',version,groups:Array.from({length:700},(_,i)=>({jid:String(120363000001+i)+'@g.us',name:'مجموعة '+i,preview:'',lastTs:0,observed:[]}))}};
  if(p==='/api/wa/chats')data={ok:true,chats:[{jid:'123456789@s.whatsapp.net',name:'أحمد',number:'123456789',preview:process.env.TEST_OVERFLOW?'نص_متصل_طويل_جداً_لاختبار_العرض_'.repeat(50):'رسالة خاصة',lastTs:Date.now()},{jid:'234567890@s.whatsapp.net',name:'🎀 اختبار',preview:'صباح الخير',lastTs:Date.now()},{jid:'120363000001@g.us',name:'ليست خاصة'}]};
  if(p==='/api/wa/chat/local-sync')data={ok:true,sourceNumberId:'numA',batches:[],nextOffset:null};
  if(p==='/api/wa/chat/group-new-messages')data={ok:true,sourceNumberId:'numA',batches:route.request().postDataJSON().batches.map(b=>({jid:b.jid,messages:b.ids.map(id=>({id,text:'رسالة محفوظة'}))})),missing:[]};
  if(p==='/api/wa/chat/messages')data={ok:true,messages:[{id:'hello',text:'مرحباً',ts:Date.now(),jid:u.searchParams.get('jid')}],group:{name:'اختبار',connected:true},cursor:0};
  if(p==='/api/wa/chat/account')data={ok:true,name:'حساب تجريبي',number:'+249123456789',connected:true};
  if(p.includes('/pic')||p.endsWith('/stream')||p.endsWith('/wait'))return route.fulfill({status:404,contentType:'application/json',body:'{}'});
  return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
 });
 await page.goto('http://127.0.0.1:'+server.address().port+'/index.html?token=test&section=groups');

 await page.locator('.gl-row').first().waitFor({timeout:15000});await page.waitForFunction(()=>document.querySelectorAll('.gl-row').length===700,null,{timeout:20000});await page.waitForTimeout(700);
 const pics=apiRequests.filter(x=>x.pathname==='/api/wa/chat/group/pic').length;assert.ok(pics<50,'only visible avatar pictures should load: '+pics);
 await page.evaluate(()=>{window.__firstGroup=document.querySelector('.gl-row');window.__chatPuts=0;const original=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...args){if(this.name==='chats')window.__chatPuts++;return original.apply(this,args)}});
 await page.evaluate(()=>GroupChatList.render(document.getElementById('view'),true));assert.equal(await page.evaluate(()=>document.querySelector('.gl-row')===window.__firstGroup),true,'unchanged list should not be redrawn');assert.equal(await page.evaluate(()=>window.__chatPuts),0,'unchanged records should not be rewritten');
 assert.deepEqual(errors,[]);console.log('PASS 700 groups, lazy avatars, unchanged delta without redraw or local rewrites');
 }finally{await browser.close();server.closeAllConnections?.();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1});
