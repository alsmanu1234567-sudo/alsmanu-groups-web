const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/opt/playwright/node_modules/playwright');
const fs=require('fs'),http=require('http'),path=require('path'),assert=require('node:assert/strict'),cp=require('node:child_process');
(async()=>{const server=http.createServer((_q,r)=>r.end('<!doctype html>'));await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/opt/playwright/browsers/chromium-1247/chrome-linux64/chrome',args:['--no-sandbox']});try{
 const page=await browser.newPage();await page.goto('http://127.0.0.1:'+server.address().port);
 const old=cp.execFileSync('git',['show','93c067d:local-chat-store.js'],{cwd:path.join(__dirname,'..'),encoding:'utf8'});await page.addScriptTag({content:old});
 await page.evaluate(async()=>{const a={serverId:'a'.repeat(32),phone:'249123456789'},b={serverId:'b'.repeat(32),phone:a.phone},c={serverId:'c'.repeat(32),phone:'249999999999'},j='1@s.whatsapp.net';
  await LocalChatStore.saveMessages(a,j,[{id:'a',text:'first'},{id:'gone',text:'secret'},{id:'image',text:'image'}]);await LocalChatStore.setMediaLimit(a,1048576);
  await LocalChatStore.saveMedia(a,'media','img',new Blob(['media']),{jid:j,messageId:'gone'});await LocalChatStore.saveMedia(a,'profile',j,new Blob(['avatar']));
  await LocalChatStore.saveChatList(a,[{jid:j,name:'first'}]);await LocalChatStore.setFavorite(a,j,true);
  await LocalChatStore.saveMessages(b,j,[{id:'b',text:'second'},{id:'gone',revoked:true}]);await LocalChatStore.saveChatList(b,[{jid:j,name:'second'}]);
  await LocalChatStore.saveMessages(c,j,[{id:'other',text:'private'}]);
 });
 await page.reload();await page.addScriptTag({content:fs.readFileSync(path.join(__dirname,'..','local-chat-store.js'),'utf8')});
 const r=await page.evaluate(async()=>{const a={serverId:'a'.repeat(32),phone:'249123456789'},b={serverId:'b'.repeat(32),phone:a.phone},c={serverId:'c'.repeat(32),phone:'249999999999'},j='1@s.whatsapp.net';
  const messages=await LocalChatStore.readMessages(b,j),chats=await LocalChatStore.listChats(a),other=await LocalChatStore.readMessages(c,j),gone=await LocalChatStore.readMedia(a,'media','img'),avatar=await LocalChatStore.readMedia(a,'profile',j),limit=await LocalChatStore.getMediaLimit(b);
  await LocalChatStore.saveMessages(a,j,[{id:'gone',text:'should not return'}]);const again=await LocalChatStore.readMessages(b,j);await LocalChatStore.clear(a,['messages']);const cleaned=await LocalChatStore.readMessages(b,j);
  return {ids:messages.map(x=>x.id).sort(),favorite:chats[0].favorite,other:other.map(x=>x.id),gone:gone===null,avatar:await avatar.text(),limit,again:again.map(x=>x.id).sort(),cleaned};});
 assert.deepEqual(r,{ids:['a','b','image'],favorite:true,other:['other'],gone:true,avatar:'avatar',limit:1048576,again:['a','b','image'],cleaned:[]});console.log('PASS real old-schema migration, tombstones, associated media, chat flags and account isolation');
 }finally{await browser.close();server.closeAllConnections?.();await new Promise(r=>server.close(r))}})().catch(e=>{console.error(e);process.exitCode=1});
