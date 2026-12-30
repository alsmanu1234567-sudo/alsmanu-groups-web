const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/opt/playwright/node_modules/playwright');
const fs=require('fs'),http=require('http'),path=require('path'),assert=require('assert/strict');
(async()=>{
 const base=path.join(__dirname,'..');const server=http.createServer((req,res)=>{const name=decodeURIComponent(new URL(req.url,'http://local').pathname);const file=path.join(base,name==='/'?'index.html':name);if(!file.startsWith(base))return res.writeHead(403).end();fs.readFile(file,(err,data)=>{if(err)return res.writeHead(404).end();res.setHeader('Content-Type',file.endsWith('.html')?'text/html; charset=utf-8':file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':'application/octet-stream');res.end(data)})});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/opt/playwright/browsers/chromium-1247/chrome-linux64/chrome',args:['--no-sandbox']});
 let multiple=false,delayed=false,held=[],counts={account:0,numbers:0};
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{window.BOT_API_URL=x=>x;window.MULTI_SERVER_ACTIVE=true});
  await page.route('**/bridge-multi.js*',r=>r.fulfill({contentType:'application/javascript',body:''}));await page.route('**/bridge.js*',r=>r.fulfill({contentType:'application/javascript',body:''}));
  await page.route('**/api/**',async r=>{
   const p=new URL(r.request().url()).pathname;let data={ok:true};
   if(p==='/api/fw/overview')data={numbers:['249123456789'],groups:[],channels:[],rules:[],waConnected:true};
   else if(p==='/api/webapp/account'){counts.account++;data={ok:true,id:'a'.repeat(32),name:'سيرفر'}}
   else if(p==='/api/wa/chat/numbers'){counts.numbers++;data={autoSelectionSafe:true,singleAccountVerified:true,numbers:[{id:'numA',number:'+249123456789',connected:true},...(multiple?[{id:'numB',number:'+249100000000',connected:true}]:[])]}}
   else if(p==='/api/wa/chats'){
    data={ok:true,chats:[{jid:'123456789@s.whatsapp.net',name:'أحمد',number:'123456789',preview:'رسالة'}]};
    if(delayed){held.push({r,data});return}
   } else if(p==='/api/wa/chat/groups-list')data={ok:true,sourceNumberId:'numA',groups:[]};
   else if(p.includes('/pic')||p.endsWith('/stream')||p.endsWith('/wait'))return r.fulfill({status:404,body:'{}'}).catch(()=>{});
   return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)}).catch(()=>{});
  });
  await page.goto('http://127.0.0.1:'+server.address().port+'/index.html?token=test&section=chats');await page.getByText('أحمد',{exact:true}).waitFor({timeout:12000});
  const before={...counts};delayed=true;
  await page.locator('.tabs [data-tab=you]').click();await page.locator('.tabs [data-tab=chats]').click();
  await page.getByText('أحمد',{exact:true}).waitFor({timeout:1500});assert.equal(await page.getByText('جارٍ التحقق من رقم واتساب…').count(),0);
  await page.waitForTimeout(200);assert.deepEqual(counts,before,'tab navigation must not force identity requests');
  await page.locator('.tabs [data-tab=you]').click();await page.locator('#view section[aria-label="أنت"]').waitFor({state:'attached'});
  for(const x of held.splice(0))await x.r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(x.data)}).catch(()=>{});
  await page.waitForTimeout(250);assert.equal(await page.locator('#view section[aria-label="أنت"]').count(),1,'late response must not replace another tab');
  delayed=false;await page.locator('.tabs [data-tab=chats]').click();await page.getByText('أحمد',{exact:true}).waitFor({timeout:3000});
  multiple=true;await page.evaluate(()=>SingleAccountContext.refresh().catch(()=>{}));await page.getByText(/توقف عرض المحادثات/).waitFor();assert.equal(await page.getByText('أحمد',{exact:true}).count(),0);
  multiple=false;await page.evaluate(()=>SingleAccountContext.refresh());await page.getByText('أحمد',{exact:true}).waitFor({timeout:7000});
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('single-account-context',{detail:{status:'ready',changed:true,account:{serverId:'b'.repeat(32),phone:'249999999999',sourceNumberId:'numA'}}})));
  await page.getByText(/توقف عرض المحادثات/).waitFor();assert.equal(await page.getByText('أحمد',{exact:true}).count(),0,'same source id on a changed server must be fenced');
  assert.deepEqual(errors,[]);console.log('PASS immediate return, background refresh, late response fence, multi-account and server identity stop');
 }finally{for(const x of held)await x.r.abort().catch(()=>{});await browser.close();server.closeAllConnections?.();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1});
