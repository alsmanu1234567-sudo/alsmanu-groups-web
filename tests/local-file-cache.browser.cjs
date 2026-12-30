const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/opt/playwright/node_modules/playwright');
const fs=require('fs'),http=require('http'),path=require('path'),assert=require('node:assert/strict');
(async()=>{const server=http.createServer((_q,r)=>r.end('<!doctype html><body></body>'));await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/opt/playwright/browsers/chromium-1247/chrome-linux64/chrome',args:['--no-sandbox']});
 try{const page=await browser.newPage();await page.goto('http://127.0.0.1:'+server.address().port);await page.evaluate(()=>{window.account={serverId:'a'.repeat(32),phone:'249123456789',sourceNumberId:'n1'};window.SingleAccountContext={snapshot:()=>window.account};window.count=0;window.toast=()=>{};window.fetch=async()=>{count++;return new Response(new Blob(['picture bytes'],{type:'image/jpeg'}),{headers:{'content-type':'image/jpeg'}})}});
 for(const f of ['local-chat-store.js','local-file-cache.js'])await page.addScriptTag({content:fs.readFileSync(path.join(__dirname,'..',f),'utf8')});
 const res=await page.evaluate(async()=>{const a=account,jid='123@s.whatsapp.net',message={id:'img1',jid,type:'image',hasMedia:true};await LocalChatStore.setMediaLimit(a,1048576);await LocalChatStore.saveMessages(a,jid,[message]);
 const id=JSON.stringify([jid,message.id]);await LocalFileCache.resolve(a,'media',id,'/image',{jid,message});let first=count;LocalFileCache.clear();await LocalFileCache.resolve(a,'media',id,'/image',{jid,message});let second=count;
 await LocalFileCache.resolve(a,'profile',jid,'/profile');LocalFileCache.clear();await LocalFileCache.resolve(a,'profile',jid,'/profile');let profiles=count;
 const once=await LocalFileCache.resolve(a,'media','once','/once',{jid,message:{id:'once',viewOnce:true}});let afterOnce=count;
 LocalFileCache.forget('media',id);await LocalChatStore.saveMessages(a,jid,[{id:'img1',revoked:true}]);const removed=await LocalChatStore.readMedia(a,'media',id);
 account={serverId:'b'.repeat(32),phone:a.phone,sourceNumberId:'n1'};const cross=await LocalChatStore.readMedia(account,'profile',jid);
 return {first,second,profiles,once,afterOnce,removed:removed===null,cross:cross!==null};});
 assert.deepEqual(res,{first:1,second:1,profiles:3,once:'/once',afterOnce:3,removed:true,cross:true});console.log('PASS cached media and profiles, view-once exclusion, revocation and same-number sharing');
 }finally{await browser.close();server.closeAllConnections?.();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1});
