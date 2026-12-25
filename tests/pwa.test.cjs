const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');

test('manifest is scoped to the Pages site, starts without credentials and has install icons', () => {
  const manifest = JSON.parse(read('manifest.webmanifest'));
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.equal(manifest.display, 'standalone');
  for (const size of [192, 512]) {
    const icon = manifest.icons.find(item => item.sizes === `${size}x${size}`);
    assert.ok(icon);
    const bytes = fs.readFileSync(path.join(root, icon.src));
    assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(bytes.readUInt32BE(16), size);
    assert.equal(bytes.readUInt32BE(20), size);
  }
  assert.doesNotMatch(JSON.stringify(manifest), /token=|password|باسوورد/);
  assert.match(read('index.html'), /rel="manifest" href="\.\/manifest\.webmanifest"/);
  assert.match(read('index.html'), /data-install-app/);
  assert.match(read('bridge.js'), /data-install-app/);
});

test('service worker is network-only and never intercepts APIs or caches private data', async () => {
  const listeners = {};
  const self = {addEventListener:(name,fn)=>{listeners[name]=fn},location:{origin:'https://site.test'},registration:{scope:'https://site.test/app/'}};
  const calls=[];
  const context={self,URL,Response,fetch:async req=>{calls.push(req);return new Response('network',{status:200})}};
  const source=read('service-worker.js');
  vm.runInNewContext(source,context);
  assert.doesNotMatch(source, /caches\.|localStorage|sessionStorage/);
  let intercepted=false;
  listeners.fetch({request:{mode:'cors',url:'https://bot.test/api/replies/list'},respondWith(){intercepted=true}});
  listeners.fetch({request:{mode:'navigate',url:'https://site.test/other/'},respondWith(){intercepted=true}});
  assert.equal(intercepted,false);
  let result;
  listeners.fetch({request:{mode:'navigate',url:'https://site.test/app/'},respondWith(promise){result=promise}});
  assert.equal(await (await result).text(),'network');
  assert.equal(calls.length,1);
  context.fetch=async()=>{throw Error('offline')};
  listeners.fetch({request:{mode:'navigate',url:'https://site.test/app/'},respondWith(promise){result=promise}});
  const offline=await result;
  assert.equal(offline.status,503);
  assert.match(await offline.text(),/مافي اتصال/);
});
