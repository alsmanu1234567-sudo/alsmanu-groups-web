const {test}=require('node:test'),assert=require('node:assert/strict');
const {validOrigin,parse,createStore}=require('../server-directory.js');
const storage=()=>{const map=new Map();return {getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k)}};
test('directory exposes only valid currently published origins',()=>{
 const now=Date.now(),a='a'.repeat(32),b='b'.repeat(32),c='c'.repeat(32);
 const rows=parse({servers:[{id:a,name:'الأول',origin:'https://first.trycloudflare.com',expiresAt:new Date(now+1000).toISOString()},{id:b,name:'الثاني',origin:'https://second.trycloudflare.com',expiresAt:new Date(now-1).toISOString()},{id:c,name:'ثالث',origin:'https://evil.example',expiresAt:new Date(now+1000).toISOString()},{id:a,name:'duplicate',origin:'https://evil.example'}]},now);
 assert.equal(rows.length,3);assert.equal(rows[0].available,true);assert.equal(rows[1].available,false);assert.equal(rows[2].origin,'');
 assert.equal(validOrigin('https://first.trycloudflare.com/?secret=x'),'');
});
test('tokens and selection are isolated by server and no automatic fallback occurs',()=>{
 const store=createStore(storage()),a='a'.repeat(32),b='b'.repeat(32),t='f'.repeat(64);
 store.saveLogin(a,t);assert.equal(store.selected(),a);assert.equal(store.token(a),t);assert.equal(store.token(b),'');
 assert.throws(()=>store.saveLogin(b,'wrong'));assert.equal(store.selected(),a);
 store.saveLogin(b,'e'.repeat(64));assert.equal(store.selected(),b);assert.equal(store.token(a),t);
 store.removeToken(b);assert.equal(store.selected(),b);assert.equal(store.token(b),'');
});
