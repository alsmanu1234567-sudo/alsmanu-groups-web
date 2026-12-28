const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/opt/playwright/node_modules/playwright');
const fs=require('fs'),http=require('http'),path=require('path'),assert=require('assert/strict');
const root=path.join(__dirname,'..'),a='a'.repeat(32),b='b'.repeat(32),tokenA='a'.repeat(64),tokenB='b'.repeat(64);
(async()=>{
 const server=http.createServer((req,res)=>{const pathname=new URL(req.url,'http://x').pathname;if(pathname==='/'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><html><head><meta charset="utf-8"><script src="/server-directory.js"></script><script src="/bridge-multi.js"></script><script src="/bridge.js"></script></head><body><main>app</main></body></html>')};const p=path.join(root,path.basename(pathname));if(fs.existsSync(p)){res.setHeader('Content-Type','text/javascript');return res.end(fs.readFileSync(p))}res.writeHead(404).end()});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/opt/playwright/browsers/chromium-1247/chrome-linux64/chrome',args:['--no-sandbox']});
 try {
  const ctx=await browser.newContext();const page=await ctx.newPage();
  await page.addInitScript(({a,b,tokenA,tokenB})=>{
   if(!localStorage.getItem('test-initialized')){localStorage.setItem('test-initialized','yes');localStorage.setItem('bot_device_token_v1','f'.repeat(64));}
   const origSetTimeout=window.setTimeout;window.setTimeout=(fn,n,...rest)=>origSetTimeout(fn,n===5000?15:n===15000?30:n,...rest);
   const record=x=>{const arr=JSON.parse(localStorage.getItem('test-calls')||'[]');arr.push(x);localStorage.setItem('test-calls',JSON.stringify(arr))};
   window.fetch=async(url,opts={})=>{url=String(url);
    if(url.includes('bot-servers.json')){if(localStorage.getItem('test-offline')==='yes')throw Error('offline');return new Response(JSON.stringify({servers:[{id:a,name:localStorage.getItem('test-published-a')||'الأول',origin:'https://first.trycloudflare.com',expiresAt:new Date(Date.now()+600000).toISOString()},{id:b,name:'الثاني',origin:'https://second.trycloudflare.com',expiresAt:new Date(Date.now()+600000).toISOString()}]}),{status:200})}
    if(url.includes('bot-address.json'))return new Response(JSON.stringify({origin:'https://first.trycloudflare.com',expiresAt:new Date(Date.now()+600000).toISOString()}),{status:200});
    if(url.endsWith('/api/test-write')){record({write:url});if(localStorage.getItem('test-api-down')==='yes')throw Error('network failure');return new Response(JSON.stringify({ok:true}),{status:200})}
    if(url.endsWith('/healthz'))return new Response(JSON.stringify({ok:true}),{status:200});
    if(url.endsWith('/api/webapp/whoami')&&opts.headers?.['x-webapp-token']==='f'.repeat(64))record({legacyTokenLeak:true});
    if(url.endsWith('/api/webapp/whoami'))return new Response(JSON.stringify({tokenValid:true}),{status:200});
    if(url.endsWith('/api/webapp/password-login')){const body=JSON.parse(opts.body);record({url,password:body.password,redirect:opts.redirect});const ok=(url.includes('first.')&&body.password==='password-a')||(url.includes('second.')&&body.password==='password-b');return new Response(JSON.stringify(ok?{ok:true,token:url.includes('first.')?tokenA:tokenB}:{ok:false,error:'wrong'}),{status:ok?200:401})}
    return new Response(JSON.stringify({ok:true}),{status:200});
   };
  },{a,b,tokenA,tokenB});
  const url='http://127.0.0.1:'+server.address().port+'/';await page.goto(url);
  await page.locator('#multi-server-dialog').waitFor();await page.getByRole('button',{name:'الأول',exact:true}).click();await page.locator('[data-password]').fill('password-a');await page.locator('[data-submit]').click();
  await page.waitForFunction(id=>localStorage.getItem('bot_server_selected_v2')===id,a);await page.waitForLoadState('domcontentloaded');
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('fw_token')),tokenA);
  await page.evaluate(id=>window.MultiServers.noteSavedName(id,'اسم محفوظ جديد'),a);
  let row=await page.evaluate(async id=>(await window.MultiServers.list()).find(r=>r.id===id),a);assert.equal(row.name,'اسم محفوظ جديد');assert.equal(row.namePending,true);
  assert.equal((await page.evaluate(async id=>(await window.MultiServers.listPublished()).find(r=>r.id===id),a)).name,'الأول');
  await page.evaluate(()=>localStorage.setItem('test-published-a','اسم محفوظ جديد'));
  row=await page.evaluate(async id=>(await window.MultiServers.list()).find(r=>r.id===id),a);assert.equal(row.name,'اسم محفوظ جديد');assert.equal(row.namePending,undefined);
  assert.equal(await page.evaluate(id=>sessionStorage.getItem('bot_server_pending_name_v1:'+id),a),null);
  let calls=await page.evaluate(()=>JSON.parse(localStorage.getItem('test-calls')));assert.equal(calls.some(x=>x.legacyTokenLeak),false);assert.equal(calls.length,1);assert.ok(calls[0].url.startsWith('https://first.'));assert.equal(calls[0].redirect,'error');
  await page.evaluate(()=>window.MultiServers.open());await page.getByRole('button',{name:'الثاني',exact:true}).click();await page.locator('[data-password]').fill('wrong-password');await page.locator('[data-submit]').click();
  await page.getByText('wrong',{exact:true}).waitFor();assert.equal(await page.evaluate(()=>localStorage.getItem('bot_server_selected_v2')),a);assert.equal(await page.evaluate(()=>sessionStorage.getItem('fw_token')),tokenA);
  await page.locator('[data-password]').fill('password-b');await page.locator('[data-submit]').click();await page.waitForFunction(id=>localStorage.getItem('bot_server_selected_v2')===id,b);await page.waitForLoadState('domcontentloaded');
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('fw_token')),tokenB);
  calls=await page.evaluate(()=>JSON.parse(localStorage.getItem('test-calls')));assert.equal(calls.some(x=>x.legacyTokenLeak),false);assert.equal(calls.length,3);assert.ok(calls.slice(1).every(x=>x.url.startsWith('https://second.')));
  assert.equal(await page.evaluate(id=>localStorage.getItem('bot_server_token_v2:'+id),a),tokenA);
  await page.evaluate(()=>localStorage.setItem('test-offline','yes'));await page.reload();await page.getByText(/خمس محاولات/).waitFor({timeout:10000});
  assert.equal(await page.evaluate(()=>localStorage.getItem('bot_server_selected_v2')),b);assert.equal(await page.evaluate(()=>sessionStorage.getItem('fw_token')),tokenB);
  await page.evaluate(()=>localStorage.removeItem('test-offline'));await page.locator('#multi-server-dialog').waitFor({state:'detached',timeout:10000});assert.equal(await page.evaluate(()=>localStorage.getItem('bot_server_selected_v2')),b);assert.equal(await page.evaluate(()=>sessionStorage.getItem('fw_token')),tokenB);
  await page.evaluate(()=>localStorage.setItem('test-api-down','yes'));await page.evaluate(()=>fetch('/api/test-write',{method:'POST',body:'test'}).catch(()=>{}));
  await page.waitForFunction(()=>window.BOT_API_URL('/api/example').startsWith('https://second.trycloudflare.com/'),null,{timeout:5000});
  await page.waitForTimeout(100);assert.equal((await page.evaluate(()=>JSON.parse(localStorage.getItem('test-calls')))).filter(c=>c.write).length,1);await page.evaluate(()=>localStorage.removeItem('test-api-down'));
  console.log('PASS multi-server selection, isolation, wrong password, retries and automatic recovery');await ctx.close();
 }finally{await browser.close();server.closeAllConnections?.();await new Promise(r=>server.close(r))}
})().catch(error=>{console.error(error);process.exitCode=1});
