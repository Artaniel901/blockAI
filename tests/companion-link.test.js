const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),vm=require('vm');
const ctx={chrome:{runtime:{getManifest:()=>({version:'0.15.0'})},storage:{session:{get:async()=>({}),set:async()=>{}},local:{get:async()=>({}),set:async()=>{}}}}};
ctx.globalThis=ctx;vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(__dirname,'..','companion-link.js'),'utf8'),ctx);
const {validate}=ctx.BlockAICompanionLink;

test('companion link accepts only known, well-formed host messages',()=>{
  assert.equal(validate({v:1,type:'hello_ack',schema:1,appVersion:'0.1.0'}).appVersion,'0.1.0');
  assert.equal(validate({v:1,type:'hello_ack',schema:2}),null,'schema mismatch is not a handshake');
  assert.equal(validate({v:2,type:'pong'}),null);
  assert.equal(validate({v:1,type:'apply_rules',rules:[]}),null,'the app cannot command the extension');
  assert.equal(validate([1,2]),null);
  assert.equal(validate({v:1,type:'app_state',protection:'maybe'}),null);
});
test('companion link drops unknown fields and bounds values',()=>{
  const s=validate({v:1,type:'app_state',protection:'partial',dns:{applied:1,resolverOk:true,extra:'x'},lists:{state:'fresh',ageH:-4},url:'https://x.example/'});
  assert.deepEqual(JSON.parse(JSON.stringify(s)),{type:'app_state',protection:'partial',dns:{applied:false,resolverOk:true},lists:{state:'fresh',ageH:null}});
  assert.equal(validate({v:1,type:'hello_ack',schema:1,appVersion:'x'.repeat(200)}).appVersion,null);
  assert.equal(validate({v:1,type:'error',code:'something_else'}).code,'unknown');
});

// ---- 0.16.0: security_state and inspect_result (schema v1, additive) ----
const WIN=name=>'C:'+String.fromCharCode(92)+'Users'+String.fromCharCode(92)+'a'+String.fromCharCode(92)+'Downloads'+String.fromCharCode(92)+name;
const clean=v=>JSON.parse(JSON.stringify(v));
test('security_state is accepted only in its exact shape',()=>{
  const ok={v:1,re:7,type:'security_state',score:82,level:'attention',findings:3,guard:{dangerous:1,suspicious:2}};
  assert.deepEqual(clean(validate(ok)),{type:'security_state',re:7,score:82,level:'attention',findings:3,guard:{dangerous:1,suspicious:2}});
  assert.equal(validate({...ok,score:null}).score,null,'score may be null when unknown');
  for(const bad of [{score:101},{score:-1},{score:50.5},{score:'80'},{level:'great'},{findings:-1},{findings:'2'},{guard:null},{guard:{dangerous:1}},{guard:{dangerous:-1,suspicious:0}},{re:0},{re:'7'},{re:undefined}])
    assert.equal(validate({...ok,...bad}),null,JSON.stringify(bad));
  assert.equal(clean(validate({...ok,extra:'x',url:'https://x.example/'})).url,undefined,'unknown fields are dropped');
});
test('inspect_result is accepted only in its exact shape',()=>{
  const ok={v:1,re:9,type:'inspect_result',verdict:'check',reasons:['packed_exe','macro']};
  assert.deepEqual(clean(validate(ok)),{type:'inspect_result',re:9,verdict:'check',reasons:['packed_exe','macro']});
  assert.deepEqual(clean(validate({...ok,reasons:[]}).reasons),[]);
  for(const bad of [{verdict:'maybe'},{verdict:undefined},{reasons:'macro'},{reasons:null},{reasons:Array(21).fill('a')},{reasons:['x'.repeat(65)]},{reasons:[7]},{reasons:['has space']},{reasons:['<script>']},{re:-3}])
    assert.equal(validate({...ok,...bad}),null,JSON.stringify(bad));
  assert.ok(validate({...ok,reasons:Array(20).fill('a')}),'20 codes are allowed');assert.ok(validate({...ok,reasons:['x'.repeat(64)]}),'64 characters are allowed');
});
test('error may carry the id of the request it answers',()=>{
  assert.equal(validate({v:1,type:'error',code:'unknown_type',re:4}).re,4);assert.equal(validate({v:1,type:'error',code:'unknown_type'}).re,null);assert.equal(validate({v:1,type:'error',code:'unknown_type',re:'x'}).re,null);
});

function fakeHost(){
  const sent=[],listeners=[],disc=[];let ctxL;
  const port={postMessage:m=>sent.push(m),onMessage:{addListener:f=>listeners.push(f)},onDisconnect:{addListener:f=>disc.push(f)}};
  const timers=[];
  const c={chrome:{runtime:{connectNative:()=>port,getManifest:()=>({version:'0.16.0'}),lastError:null},storage:{session:{get:async()=>({}),set:async()=>{}},local:{get:async()=>({}),set:async()=>{}}}},setTimeout:(f,ms)=>{timers.push({f,ms});return timers.length;},clearTimeout:()=>{},setInterval:()=>1,clearInterval:()=>{},Date,JSON,Promise};
  c.globalThis=c;vm.createContext(c);vm.runInContext(fs.readFileSync(path.join(__dirname,'..','companion-link.js'),'utf8'),c);ctxL=c.BlockAICompanionLink;
  return {link:ctxL,sent,reply:m=>listeners.forEach(f=>f(m)),disconnect:()=>disc.forEach(f=>f()),timers};
}
test('security request: sends security_req and resolves on the matching security_state',async()=>{
  const h=fakeHost();h.link.connect(true);
  const p=h.link.securityState();await new Promise(setImmediate);
  const req=h.sent.find(m=>m.type==='security_req');assert.ok(req&&req.v===1&&Number.isInteger(req.id),'request carries schema and id');
  h.reply({v:1,re:req.id+99,type:'security_state',score:10,level:'danger',findings:9,guard:{dangerous:9,suspicious:9}});
  h.reply({v:1,re:req.id,type:'security_state',score:null,level:'unknown',findings:0,guard:{dangerous:0,suspicious:0}});
  const r=await p;assert.equal(r.ok,true);assert.equal(r.data.level,'unknown');assert.equal(r.data.score,null);
});
test('inspect_file: validates the path before sending, and returns the verdict',async()=>{
  const h=fakeHost();h.link.connect(true);
  for(const bad of ['',null,'x'.repeat(1025),42])assert.deepEqual(clean(await h.link.inspectFile(bad)),{ok:false,reason:'bad_args'});
  assert.deepEqual(clean(await h.link.inspectFile(WIN('a.exe'),'zz')),{ok:false,reason:'bad_args'},'a malformed hash is refused, not sent');
  assert.equal(h.sent.filter(m=>m.type==='inspect_file').length,0);
  const hash='a'.repeat(64),p=h.link.inspectFile(WIN('setup.exe'),hash);await new Promise(setImmediate);
  const req=h.sent.find(m=>m.type==='inspect_file');assert.equal(req.path,WIN('setup.exe'));assert.equal(req.sha256,hash);
  h.reply({v:1,re:req.id,type:'inspect_result',verdict:'dangerous',reasons:['eicar']});
  const r=await p;assert.equal(r.ok,true);assert.equal(r.data.verdict,'dangerous');assert.deepEqual(clean(r.data.reasons),['eicar']);
});
test('old Companion: an unknown_type error means the feature is unavailable, not a crash',async()=>{
  const h=fakeHost();h.link.connect(true);
  const a=h.link.securityState();await new Promise(setImmediate);
  const req=h.sent.find(m=>m.type==='security_req');
  h.reply({v:1,type:'error',code:'unknown_type',re:req.id});
  assert.deepEqual(clean(await a),{ok:false,reason:'unsupported'});
  const b=h.link.inspectFile(WIN('x.exe'));await new Promise(setImmediate);
  h.reply({v:1,type:'error',code:'unknown_type'});
  assert.deepEqual(clean(await b),{ok:false,reason:'unsupported'},'an error without an id answers the oldest waiting request');
});
test('requests end cleanly on timeout, on disconnect and when the host is absent',async()=>{
  const h=fakeHost();h.link.connect(true);
  const a=h.link.securityState();await new Promise(setImmediate);h.timers.at(-1).f();
  assert.deepEqual(clean(await a),{ok:false,reason:'timeout'});
  const b=h.link.securityState();await new Promise(setImmediate);h.disconnect();
  assert.deepEqual(clean(await b),{ok:false,reason:'disconnected'});
  const none=fakeHost();none.link.connect(true);none.disconnect();
  assert.deepEqual(clean(await none.link.securityState()),{ok:false,reason:'unavailable'});
});
test('late or unknown replies are ignored',async()=>{
  const h=fakeHost();h.link.connect(true);h.reply({v:1,re:123,type:'security_state',score:1,level:'ok',findings:0,guard:{dangerous:0,suspicious:0}});h.reply({v:1,type:'error',code:'unknown_type'});
});
