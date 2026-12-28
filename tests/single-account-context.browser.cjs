const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/opt/playwright/node_modules/playwright');
const fs=require('fs'),http=require('http'),path=require('path'),assert=require('node:assert/strict');
(async()=>{
 const server=http.createServer((_req,res)=>res.end('<!doctype html><body></body>'));await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/opt/playwright/browsers/chromium-1247/chrome-linux64/chrome',args:['--no-sandbox']});
 try {const page=await browser.newPage();await page.goto('http://127.0.0.1:'+server.address().port);await page.evaluate(()=>{sessionStorage.setItem('fw_token','test');window.MultiServers={selected:'a'.repeat(32)};window.testData={account:{ok:true,id:'a'.repeat(32)},numbers:{autoSelectionSafe:true,singleAccountVerified:true,numbers:[{id:'one',number:'+249123456789',connected:true},{id:'old',number:'+249123456780',connected:false}]}};window.fetch=async(path)=>new Response(JSON.stringify(path.endsWith('/account')?window.testData.account:window.testData.numbers),{status:200})});
 await page.addScriptTag({content:fs.readFileSync(path.join(__dirname,'../single-account-context.js'),'utf8')});
 const result=await page.evaluate(async()=>{
   const ctx=SingleAccountContext,one=await ctx.refresh();
   testData.numbers.numbers[1].connected=true;let multiple='';try{await ctx.refresh()}catch(e){multiple=e.code}
   const blocked=ctx.snapshot();
   testData.numbers.numbers[1].connected=false;testData.numbers.autoSelectionSafe=false;let unsafe='';try{await ctx.refresh()}catch(e){unsafe=e.message}
   testData.numbers.autoSelectionSafe=true;testData.account.id='b'.repeat(32);let mismatch='';try{await ctx.refresh()}catch(e){mismatch=e.message}
   testData.account.id='a'.repeat(32);testData.numbers.numbers=[];let none='';try{await ctx.refresh()}catch(e){none=e.code}
   testData.numbers.numbers=[{id:'one',number:'+249123456789',connected:true}];
   const releases=[];const old=window.fetch;window.fetch=async(p)=>{await new Promise(r=>releases.push(r));return old(p)};
   const stale=ctx.refresh();await new Promise(r=>setTimeout(r,0));ctx.invalidate();window.fetch=old;const fresh=await ctx.refresh();releases.forEach(r=>r());const staleResult=await stale;const afterStale=ctx.snapshot();
   return {one,multiple,blocked,unsafe,mismatch,none,fresh,staleResult,afterStale};
 });
 assert.equal(result.one.phone,'249123456789');assert.equal(result.one.sourceNumberId,'one');assert.equal(result.multiple,'MULTIPLE_CONNECTED');assert.equal(result.blocked,null);assert.ok(result.unsafe);assert.ok(result.mismatch);assert.equal(result.none,'NO_CONNECTED_NUMBER');assert.equal(result.fresh.phone,'249123456789');assert.equal(result.staleResult,null);assert.equal(result.afterStale.phone,'249123456789');
 console.log('PASS single account verification, multiple and missing number fail closed, server mismatch');
 } finally {await browser.close();server.closeAllConnections?.();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1});
