const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/opt/playwright/node_modules/playwright');
const fs=require('fs'),http=require('http'),path=require('path'),assert=require('assert/strict');
const root=path.join(__dirname,'..'),id='a'.repeat(32),token='b'.repeat(64);
(async()=>{
 const server=http.createServer((req,res)=>{const pathname=new URL(req.url,'http://x').pathname;let file=path.join(root,pathname==='/'?'index.html':pathname.slice(1));if(!file.startsWith(root))return res.writeHead(403).end();fs.readFile(file,(err,data)=>{if(err)return res.writeHead(404).end();res.setHeader('Content-Type',file.endsWith('.html')?'text/html; charset=utf-8':file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':'application/octet-stream');res.end(data)})});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/opt/playwright/browsers/chromium-1247/chrome-linux64/chrome',args:['--no-sandbox']});
 let current='old',offline=false,hasEvent=false,denied=false,numberId='numA',phone='+249123456789',waits=[],streams=[],newMessages=0,emptyPollSent=false;const pending=[];
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(({id,token})=>{localStorage.setItem('bot_server_selected_v2',id);localStorage.setItem('bot_server_token_v2:'+id,token);window.__loads=(window.__loads||0)+1;window.__reconnects=[];window.addEventListener('bot-server-reconnected',e=>window.__reconnects.push(e.detail));},{id,token});
  await page.route('**/bot-servers.json?*',r=>offline?r.abort('internetdisconnected'):r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({servers:[{id,name:'السيرفر',origin:`https://${current}.trycloudflare.com`,expiresAt:new Date(Date.now()+600000).toISOString()}]})}));
  await page.route('https://*.trycloudflare.com/**',async r=>{
   const u=new URL(r.request().url()),host=u.hostname.split('.')[0],p=u.pathname;
   if(offline||host!==current)return r.abort('internetdisconnected');
   let data={ok:true};
   if(p==='/healthz')data={ok:true};
   else if(p==='/api/webapp/whoami'){if(denied)return r.fulfill({status:401,contentType:'application/json',body:'{}'});data={tokenValid:true}}
   else if(p==='/api/fw/overview')data={numbers:['249123456789'],groups:[],channels:[],rules:[],waConnected:true};
   else if(p==='/api/webapp/account')data={ok:true,id,name:'سيرفر'};
   else if(p==='/api/wa/chat/numbers')data={autoSelectionSafe:true,singleAccountVerified:true,numbers:[{id:numberId,number:phone,connected:true}]};
   else if(p==='/api/wa/chat/groups-list')data={ok:true,sourceNumberId:'numA',groups:[{jid:'120363000001@g.us',name:'مجموعة اختبار',preview:'رسالة',lastTs:Date.now(),observed:[]}]};
   else if(p==='/api/wa/chats')data={ok:true,chats:[]};
   else if(p==='/api/wa/chat/local-sync')data={ok:true,sourceNumberId:'numA',batches:[],nextOffset:null};
   else if(p==='/api/wa/chat/messages')data={ok:true,messages:[{id:'hello',text:'مرحباً',ts:Date.now()-1000,jid:u.searchParams.get('jid')}],group:{name:'اختبار',connected:true},cursor:0};
   else if(p==='/api/wa/chat/stream'){streams.push(host);return r.fulfill({status:404,body:''})}
   else if(p==='/api/wa/chat/wait'){
    waits.push({host,since:u.searchParams.get('since'),single:u.searchParams.get('singleAccount')});
    if(host==='old'&&!emptyPollSent){emptyPollSent=true;data={ok:true,cursor:0,events:[]};}
    else if(host==='new'&&hasEvent&&newMessages++===0)data={ok:true,cursor:1,events:[{seq:1,type:'message',message:{id:'after',text:'وصلت بعد تغيير الرابط',ts:Date.now(),jid:'120363000001@g.us',fromMe:false}}]};
    else {pending.push(r);return;}
   }
   return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)}).catch(()=>{});
  });
  await page.goto(`http://127.0.0.1:${server.address().port}/index.html?section=groups`);
  await page.getByText('مجموعة اختبار').waitFor({timeout:15000});await page.locator('.gl-row').click();await page.getByText('مرحباً').first().waitFor();
  await page.waitForFunction(()=>window.BOT_API_URL('/api/example').startsWith('https://old.trycloudflare.com'),null,{timeout:10000});
  await page.waitForFunction(()=>document.querySelector('#hck-state span')?.textContent==='متصل بالبوت',null,{timeout:10000});assert.ok(waits.some(w=>w.host==='old'),JSON.stringify(waits));assert.equal(streams.length,0,'Quick Tunnel should use long-poll, not unsupported SSE');
  assert.ok(waits.filter(w=>w.host==='old').every(w=>w.single==='1'));
  // Keep the old long-poll unresolved while the directory changes. A network
  // failure triggers recovery; no document reload or duplicate write is used.
  offline=true;await page.evaluate(()=>fetch('/api/wa/chat/numbers').catch(()=>{}));await page.waitForTimeout(300);current='new';hasEvent=true;offline=false;
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await page.getByText('وصلت بعد تغيير الرابط').first().waitFor({timeout:15000});
  assert.ok(waits.some(w=>w.host==='new'),JSON.stringify(waits));assert.equal(await page.evaluate(()=>window.__loads),1);
  assert.equal(await page.evaluate(id=>localStorage.getItem('bot_server_selected_v2')===id,id),true);
  assert.equal(await page.evaluate(id=>localStorage.getItem('bot_server_token_v2:'+id),id),token);
  assert.ok((await page.evaluate(()=>window.__reconnects)).some(e=>e.changed));
  assert.equal(streams.length,0);assert.deepEqual(errors,[]);
  // A longer outage fails identity closed and hides the chat; the same verified
  // server and phone restore the conversation and text draft without reload.
  await page.locator('#hck-in').fill('مسودة لم ترسل');offline=true;
  await page.evaluate(()=>SingleAccountContext.refresh().catch(()=>{}));
  await page.locator('#hck-bg').waitFor({state:'detached',timeout:5000});
  current='third';offline=false;await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await page.locator('#hck-bg').waitFor({state:'visible',timeout:15000});
  assert.equal(await page.locator('#hck-in').inputValue(),'مسودة لم ترسل');
  assert.equal(await page.evaluate(()=>ChatUI.getActive()?.jid),'120363000001@g.us');
  assert.equal(await page.evaluate(()=>window.__loads),1);
  // A different verified number must not restore the previous account's chat.
  offline=true;await page.evaluate(()=>SingleAccountContext.refresh().catch(()=>{}));
  await page.locator('#hck-bg').waitFor({state:'detached',timeout:5000});
  numberId='numB';phone='+249100000000';offline=false;
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await page.waitForFunction(()=>SingleAccountContext.snapshot()?.sourceNumberId==='numB',null,{timeout:10000});
  await page.waitForTimeout(250);assert.equal(await page.locator('#hck-bg').count(),0);
  // A 401 is not allowed to erase an existing saved session.
  denied=true;await page.evaluate(()=>window.dispatchEvent(new Event('online')));await page.locator('#multi-server-dialog [data-password]').waitFor({state:'visible',timeout:10000});
  assert.equal(await page.evaluate(id=>localStorage.getItem('bot_server_token_v2:'+id),id),token);
  console.log('PASS new tunnel recovery without reload, old in-flight poll, message delivery, identity fence and session retention');
 }finally{for(const r of pending)await r.abort().catch(()=>{});await browser.close();server.closeAllConnections?.();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1});
