const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../bridge.js'),'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function harness({saved='',up=true,status=200,valid=true}={}){
 const state={up,status,valid,interval:null,timers:[]};
 const store=value=>{const m=new Map(Object.entries(value||{}));return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
 const localStorage=store(saved?{bot_device_token_v1:saved}:{}),sessionStorage=store();
 class Element{constructor(){this.style={};this.hidden=false;this.textContent='';this.children={};this.value='';this.attrs={}}setAttribute(k,v){this.attrs[k]=v}appendChild(child){if(child.id)nodes[child.id]=child;return child}querySelector(s){return this.children[s]||=(new Element())}}
 const nodes={},head=new Element(),body=new Element();
 const document={head,body,readyState:'complete',createElement:()=>new Element(),addEventListener(){}};
 const fetch=async url=>{
  if(String(url).startsWith('https://raw.githubusercontent.com/'))return {ok:state.up,json:async()=>({origin:'https://mock.trycloudflare.com',expiresAt:new Date(Date.now()+60000).toISOString()})};
  if(String(url).endsWith('/healthz'))return {ok:state.up,json:async()=>({ok:state.up})};
  return {ok:state.status===200,status:state.status,json:async()=>({tokenValid:state.valid})};
 };
 const window={fetch,EventSource:null,location:{reload(){}},setInterval:(f)=>{state.interval=f;return 1}};
 const context={window,document,localStorage,sessionStorage,URL,Date,AbortSignal,location:window.location,setInterval:window.setInterval,setTimeout:fn=>{state.timers.push(fn);return state.timers.length},clearTimeout(){},console};
 vm.runInNewContext(source,context);
 return {nodes,state,localStorage,window};
}
test('discovery and transient failures show a temporary non-blocking notice',async()=>{
 const h=harness({saved:'a'.repeat(64),up:false});await tick();await tick();
 assert.notEqual(h.nodes['bot-connect-dialog'].style.display,'grid');assert.equal(h.nodes['bot-connect-toast'].hidden,false);
 assert.match(h.nodes['bot-connect-toast'].textContent,/مافي رابط/);
 h.state.timers.at(-1)();assert.equal(h.nodes['bot-connect-toast'].hidden,true);
 assert.equal(h.localStorage.getItem('bot_device_token_v1'),'a'.repeat(64));
 h.state.up=true;h.state.status=503;await h.state.interval();
 assert.notEqual(h.nodes['bot-connect-dialog'].style.display,'grid');assert.equal(h.localStorage.getItem('bot_device_token_v1'),'a'.repeat(64));
 h.state.status=200;await h.state.interval();assert.equal(h.nodes['bot-connect-toast'].hidden,true);
 h.state.status=401;await h.state.interval();assert.equal(h.nodes['bot-connect-dialog'].style.display,'grid');assert.equal(h.localStorage.getItem('bot_device_token_v1'),null);
});
test('password dialog appears when an available bot has no device token',async()=>{
 const h=harness();await tick();await tick();assert.equal(h.nodes['bot-connect-dialog'].style.display,'grid');assert.equal(h.nodes['bot-connect-toast'].hidden,true);
});

test('XHR media upload waits for discovery and never sends to Pages when no bot is known',async()=>{
 const h=harness({up:false});await tick();await tick();
 await assert.rejects(()=>h.window.BOT_RESOLVE_API_URL('/api/replies/upload'),/رابط البوت/);
 h.state.up=true;assert.equal(await h.window.BOT_RESOLVE_API_URL('/api/replies/upload'),'https://mock.trycloudflare.com/api/replies/upload');
});
