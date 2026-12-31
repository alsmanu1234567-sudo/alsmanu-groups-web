const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/opt/playwright/node_modules/playwright');
const fs=require('fs'),http=require('http'),path=require('path'),assert=require('assert/strict');
(async()=>{
 const server=http.createServer((_req,res)=>{res.setHeader('content-type','text/html; charset=utf-8');res.end('<!doctype html><meta charset="utf-8"><body>test</body>')});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/opt/playwright/browsers/chromium-1247/chrome-linux64/chrome',args:['--no-sandbox']});
 try{const ctx=await browser.newContext(),page=await ctx.newPage(),base='http://127.0.0.1:'+server.address().port;await page.goto(base);
 const source=fs.readFileSync(path.join(__dirname,'../local-chat-store.js'),'utf8');await page.addScriptTag({content:source});
 const result=await page.evaluate(async()=>{
  const s=window.LocalChatStore,a={serverId:'a'.repeat(32),phone:'+249123456789'},b={serverId:'b'.repeat(32),phone:'+249999999999'},c={serverId:'a'.repeat(32),phone:'+249888888888'},same={serverId:'b'.repeat(32),phone:'+249123456789'},jid='123@s.whatsapp.net';
  let invalid=false;try{s.scopeOf({serverId:'untrusted',phone:'249123456789'})}catch{invalid=true}
  await s.saveMessages(a,jid,[{id:'m1',jid,text:'مرحبا',ts:10,raw:{secret:'hidden'},rich:{text:'ok',url:'https://example.invalid/?token=secret',authorization:'hidden'},token:'secret'},{id:'once',viewOnce:true,text:'secret'}]);
  await s.saveMessages(b,jid,[{id:'m1',text:'حساب آخر',ts:20}]);
  await s.saveMessages(a,jid,[{id:'ack',text:'حالة',ack:3,ackVersion:2}]);await s.saveMessages(a,jid,[{id:'ack',text:'حالة',ack:1,ackVersion:2}]);await s.saveMessages(a,jid,[{id:'ack',text:'حالة',ack:4}]);const preservedAck=(await s.readMessages(a,jid)).find(m=>m.id==='ack');const unchanged=await s.saveMessages(a,jid,[{id:'ack',text:'حالة',ack:3,ackVersion:2}]);await s.saveMessages(a,jid,[{id:'ack',revoked:true}]);

  await s.saveChatList(a,[{jid,name:'شخص',preview:'مرحبا',password:'do-not-store'}]);
  const group='12036300@g.us';await s.saveChatList(a,[{jid:group,name:'مجموعة'}]);
  const obs=items=>s.observeGroupUnread(a,[{jid:group,observed:items}]);
  await obs([{id:'old',fromMe:false}]);await obs([{id:'old',fromMe:false},{id:'new',fromMe:false,mentioned:true,replied:true},{id:'me',fromMe:true}]);await obs([{id:'old',fromMe:false},{id:'new',fromMe:false,mentioned:true,replied:true},{id:'me',fromMe:true}]);
  await s.saveChatList(a,[{jid:group,name:'مجموعة'}]);const unread=(await s.listChats(a)).find(x=>x.jid===group);await obs([{id:'lost',fromMe:false}]);const gap=(await s.listChats(a)).find(x=>x.jid===group);await s.markGroupRead(a,group);const marked=(await s.listChats(a)).find(x=>x.jid===group);
  const messages=await s.readMessages(a,jid),other=await s.readMessages(b,jid),third=await s.readMessages(c,jid),sameMessages=await s.readMessages(same,jid),chats=await s.listChats(a);
  let needsLimit=false;try{await s.saveMedia(a,'media','m1',new Blob(['small']),{jid,messageId:'m1'})}catch(e){needsLimit=/حدد/.test(e.message)}
  await s.setMediaLimit(a,1048576);const limit=await s.getMediaLimit(a),otherLimit=await s.getMediaLimit(b);
  const concurrent=await Promise.allSettled([s.saveMedia(a,'media','first',new Blob([new Uint8Array(700000)]),{jid,messageId:'m1'}),s.saveMedia(a,'media','second',new Blob([new Uint8Array(700000)]),{jid,messageId:'m1'})]);
  const snapshot=await s.stats(a),fail=concurrent.filter(x=>x.status==='rejected').length,success=concurrent.filter(x=>x.status==='fulfilled').length;
  await s.saveMedia(a,'profile','photo',new Blob([new Uint8Array(1000)],{type:'image/png'}));
  const profile=await s.readMedia(a,'profile','photo'),cross=await s.readMedia(b,'profile','photo');
  const cleaned=await s.clear(a,['profile']),after=await s.stats(a);await s.saveMessages(a,jid,[{id:'m1',revoked:true}]);await s.saveMessages(a,jid,[{id:'m1',text:'stale resurrection'}]);const removed=await s.readMessages(a,jid),statsRemoved=await s.stats(a);let rejectedAfter=false;try{await s.saveMedia(a,'media','late',new Blob(['late']),{jid,messageId:'m1'})}catch{rejectedAfter=true}
  return {invalid,messages,other,third,sameMessages,chats,unread,gap,marked,preservedAck,unchanged,needsLimit,limit,otherLimit,fail,success,snapshot,profileSize:profile?.size,cross:cross===null,cleaned,after,removed,statsRemoved,rejectedAfter,otherAfter:await s.readMessages(b,jid)};
 });
 assert.equal(result.invalid,true);assert.equal(result.preservedAck.ack,3);assert.equal(result.preservedAck.ackVersion,2);assert.equal(result.unchanged.written,0);assert.equal(result.messages.length,1);assert.equal(result.messages[0].text,'مرحبا');assert.doesNotMatch(JSON.stringify(result.messages),/secret|invalid|authorization|raw/);
 assert.equal(result.other[0].text,'حساب آخر');assert.deepEqual(result.third,[]);assert.equal(result.sameMessages[0].text,'مرحبا');assert.ok(result.chats.some(c=>c.name==='شخص'));assert.equal(result.unread.unreadCount,1);assert.equal(result.unread.unreadMention,true);assert.equal(result.unread.unreadReply,true);assert.equal(result.marked.unreadReply,false);assert.equal(result.gap.unreadGap,true);assert.equal(result.marked.unreadCount,0);assert.equal(result.marked.unreadGap,false);assert.doesNotMatch(JSON.stringify(result.chats),/do-not-store/);
 assert.equal(result.needsLimit,true);assert.equal(result.limit,1048576);assert.equal(result.otherLimit,0);assert.equal(result.fail,1);assert.equal(result.success,1);assert.equal(result.snapshot.mediaBytes,700000);assert.equal(result.profileSize,1000);assert.equal(result.cross,true);assert.equal(result.cleaned.deleted,1);assert.equal(result.after.profile,0);assert.equal(result.after.media,1);assert.equal(result.removed.length,0);assert.equal(result.statsRemoved.media,0);assert.equal(result.rejectedAfter,true);assert.equal(result.otherAfter.length,1);
 await page.reload();await page.addScriptTag({content:source});assert.equal(await page.evaluate(async()=>LocalChatStore.getMediaLimit({serverId:'a'.repeat(32),phone:'+249123456789'})),1048576);assert.equal(await page.evaluate(async()=>(await LocalChatStore.readMessages({serverId:'b'.repeat(32),phone:'+249999999999'},'123@s.whatsapp.net'))[0].text),'حساب آخر');
 console.log('PASS same-number sharing across servers, other-number isolation, tombstones and device quota');await ctx.close();
 }finally{await browser.close();server.closeAllConnections?.();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1});
