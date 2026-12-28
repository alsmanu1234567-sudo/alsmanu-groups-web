// Pure discovery and storage helpers for the forthcoming multi-server bridge.
// Selection changes only when a login has succeeded; no automatic failover.
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.ServerDirectory=factory();})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const idPattern=/^[a-f0-9]{32}$/,tokenPattern=/^[a-f0-9]{64}$/;
 function validOrigin(value){try{const u=new URL(value);return u.protocol==='https:'&&/^[a-z0-9-]+\.trycloudflare\.com$/i.test(u.hostname)&&!u.username&&!u.password&&!u.port&&u.pathname==='/'&&!u.search&&!u.hash?u.origin:''}catch{return ''}}
 function parse(data,now=Date.now()){
  if(!data||!Array.isArray(data.servers))return [];
  const out=[],seen=new Set();
  for(const row of data.servers){
   if(!row||!idPattern.test(row.id)||seen.has(row.id)||typeof row.name!=='string'||!row.name.trim()||row.name.length>80||/[\u0000-\u001f\u007f]/.test(row.name))continue;
   seen.add(row.id);const url=validOrigin(row.origin),expiry=Date.parse(row.expiresAt);
   const available=!!url&&Number.isFinite(expiry)&&expiry>now;
   out.push({id:row.id,name:row.name.trim(),origin:available?url:'',available});
  }
  return out;
 }
 function createStore(storage){
  const selectionKey='bot_server_selected_v2',prefix='bot_server_token_v2:';
  return {
   selected(){const id=storage.getItem(selectionKey)||'';return idPattern.test(id)?id:''},
   token(id){if(!idPattern.test(id))return '';const token=storage.getItem(prefix+id)||'';return tokenPattern.test(token)?token:''},
   saveLogin(id,token){if(!idPattern.test(id)||!tokenPattern.test(token))throw Error('invalid server login');storage.setItem(prefix+id,token);storage.setItem(selectionKey,id)},
   removeToken(id){if(idPattern.test(id))storage.removeItem(prefix+id)}
  };
 }
 return {validOrigin,parse,createStore};
});
