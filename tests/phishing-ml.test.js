'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),ML=require('../phishing-ml'),{train,csv,prepare,readUrlList}=require('../ml/train.cjs');
require('../data/ml-replay.js');
const REPLAY=globalThis.BlockAIMLReplay,M=ML.DEFAULT_MODEL;
function sample(){return {format:ML.FORMAT,features:ML.FEATURES,weights:Array(ML.FEATURES.length).fill(0),bias:0,threshold:0.9,tld:{},source:'Synthetic test fixture; not production',license:'Test only'};}
test('domain features are bounded and unsupported or local hosts are never classified',()=>{
  const x=ML.vector('http://user:pass@paypal-secure-login2024.xyz:8080/verify/account?next=https%3A%2F%2Fexample.com',M);assert.equal(x.length,ML.FEATURES.length);assert(x.every(n=>n>=0&&n<=1));
  assert.equal(x[ML.FEATURES.indexOf('brandName')],1);assert(x[ML.FEATURES.indexOf('sensitiveName')]>0);
  for(const value of ['javascript:alert(1)','x'.repeat(9000),'http://192.168.1.1/','http://localhost:3000/','http://printer.local/'])assert.equal(ML.vector(value,M),null,value);
  // Path, query and scheme no longer change the score: only the domain name is modelled.
  assert.equal(ML.score(M,'http://www.detik.com/a/b/c/123?x=1'),ML.score(M,'https://detik.com/'));
});
test('hosting platforms and second-level country domains get their own site identity',()=>{
  assert.equal(ML.site('https://a.b.my-site.netlify.app/x'),'my-site.netlify.app');assert.equal(ML.site('https://www.bca.co.id/'),'bca.co.id');assert.equal(ML.site('https://mail.google.com/'),'google.com');assert.equal(ML.site('https://x.github.io/'),'x.github.io');
});
test('model schema rejects old v1, executable, malformed and non-finite models',()=>{
  const valid=ML.validate(sample());assert.equal(ML.score(valid,'https://safe.example'),0.5);assert.equal(ML.inspect(valid,'https://safe.example'),null);
  for(const changes of [{format:'blockai-url-logistic-v1'},{format:'remote-script'},{weights:[1]},{bias:Infinity},{threshold:0.1},{source:undefined},{tld:{'bad key':1}},{allow:['<script>']},{features:[...ML.FEATURES].reverse()}])assert.throws(()=>ML.validate({...sample(),...changes}));
  assert.doesNotThrow(()=>ML.validate(M));assert(M.threshold>=0.75);
});
test('bundled model does not warn on real-world legitimate pages (regression for false positives)',()=>{
  const urls=readUrlList(path.join(__dirname,'../ml/real-world-safe-urls.txt'));assert(urls.length>=100);
  const flagged=urls.filter(u=>ML.inspect(M,u));assert.deepEqual(flagged,[]);
});
test('bundled model still warns on phishing-shaped domains',()=>{
  for(const u of ['http://paypal-secure-login-verify.xyz/','https://appleid-unlock-account.top/x','https://klikbca-login.site/','https://bca-verifikasi-akun2024.com/','https://n8fe4d36c0caf40f1c5eadf275710a2558.ws/'])assert.equal(ML.inspect(M,u)?.level,'warning',u);
});
test('malware detection uses the requested file name, not domains inside query strings',()=>{
  for(const u of ['https://site.com/redirect?to=https://example.com&a=1','https://www.bing.com/search?q=chrome+setup.exe','https://example.org/go/example.com','https://cdn.example.org/photos/disk.img'])assert.equal(ML.isMalwareUrl(u),false,u);
  for(const u of ['https://cdn.example.org/files/setup.exe','https://x.example/dl?file=bonus.apk','https://x.example/out?url=https%3A%2F%2Fevil.example%2Fpayload.scr'])assert.equal(ML.isMalwareUrl(u),true,u);
});
test('"safe" feedback is remembered permanently and suppresses warnings for that site only',()=>{
  const url='https://klikbca-login.site/masuk';assert(ML.inspect(M,url));
  const {state,trusted}=ML.feedback(M,ML.freshState(),url,'safe',{replay:REPLAY});assert.equal(trusted,true);assert.deepEqual(state.trusted,['klikbca-login.site']);
  // Survives a storage round-trip (JSON) exactly like chrome.storage.local.
  const model=ML.personalize(M,JSON.parse(JSON.stringify(state)));assert.equal(ML.inspect(model,url),null);assert.equal(ML.inspect(model,'https://klikbca-login.site/other'),null);
  assert(ML.inspect(model,'http://paypal-secure-login-verify.xyz/'),'other sites keep being checked');
  assert.equal(state.updates,1);assert.notDeepEqual(state.weights,M.weights);
});
test('two "continue" choices teach the site is safe; reports always warn and override trust',()=>{
  const url='https://bca-verifikasi-akun2024.com/';let r=ML.feedback(M,ML.freshState(),url,'continue',{replay:REPLAY});assert.equal(r.trusted,undefined);
  r=ML.feedback(M,r.state,url,'continue',{replay:REPLAY});assert.equal(r.trusted,true);assert.equal(ML.inspect(ML.personalize(M,r.state),url),null);
  r=ML.feedback(M,r.state,url,'phishing',{replay:REPLAY});const model=ML.personalize(M,r.state);assert.equal(ML.inspect(model,url).reported,true);assert(!r.state.trusted.includes('bca-verifikasi-akun2024.com'));
  assert(ML.inspect(ML.personalize(M,ML.feedback(M,ML.freshState(),'https://example.com/','phishing',{replay:REPLAY}).state),'https://example.com/'));
});
test('visits on three separate days are learned once; a weight-only update cannot silence the model',()=>{
  let s=ML.freshState();for(const day of [1,1,2,3,4])s=ML.feedback(M,s,'https://kedaikopi-nusantara.id/',"visit",{replay:REPLAY,day,visitKey:'k1'}).state;assert.equal(s.updates,1);assert(!JSON.stringify(s.visits).includes('kedaikopi'));
  // 200 "safe" updates on different phishing-shaped names: replay + prior keep other phishing names detected.
  for(let i=0;i<200;i++)s=ML.learn(M,s,`https://promo-hadiah-${i}.xyz/`,0,{replay:REPLAY});
  const model=ML.personalize(M,s);assert(ML.inspect(model,'http://paypal-secure-login-verify.xyz/'));assert.deepEqual(readUrlList(path.join(__dirname,'../ml/real-world-safe-urls.txt')).filter(u=>ML.inspect(model,u)),[]);
  // Learned weights are discarded when the base model changes; the site lists are kept.
  assert.deepEqual(ML.personalize({...M,bias:M.bias+1},s).weights,M.weights);
});
test('one "safe" click trusts that site but does not disable detection of look-alike domains',()=>{
  const logit=(model,u)=>{const p=ML.score(model,u);return Math.log(p/(1-p));},LOOK=['http://bca-verifikasi-akun2025.com/','http://paypal-login-verify.com/','http://klikbca-verifikasi.com/'];
  const safe=['http://bca-verifikasi-akun2024.com/','http://mandiri-verifikasi-akun99.com/','http://login-update-akun.com/'];
  let s=ML.freshState(),before=ML.personalize(M,s);
  for(const u of safe){
    s=ML.feedback(M,s,u,'safe',{replay:REPLAY}).state;const after=ML.personalize(M,s);
    // Features lie in [0,1], so the per-event L1 cap bounds the logit change of every domain.
    for(const v of [...LOOK,'https://www.detik.com/','https://kedaikopi-nusantara.id/'])assert(Math.abs(logit(after,v)-logit(before,v))<=0.1+1e-9,v);
    before=after;
  }
  for(const u of LOOK.slice(0,2))assert.equal(ML.inspect(before,u)?.level,'warning',u);
  assert(ML.score(before,LOOK[2])>ML.score(M,LOOK[2])-0.08);assert.equal(ML.inspect(before,safe[0]),null);
  // Legitimate visits keep adapting: twenty learned sites lower the score of a similar legitimate name.
  let v=ML.freshState();for(let i=0;i<20;i++)for(const day of [1,2,3])v=ML.feedback(M,v,`https://toko-kue-bunda${i}.com/`,'visit',{replay:REPLAY,day,visitKey:'k'+i}).state;
  assert(ML.score(ML.personalize(M,v),'https://toko-kue-bunda88.com/')<ML.score(M,'https://toko-kue-bunda88.com/')-0.04);
});
test('feedback export/import round-trips and the trainer embeds it as allow/deny plus training rows',()=>{
  let s=ML.feedback(M,ML.freshState(),'https://klikbca-login.site/','safe').state;s=ML.feedback(M,s,'https://example.com/','phishing').state;
  const exported=ML.exportFeedback(s);assert.equal(exported.format,'blockai-feedback-v1');
  const merged=ML.importFeedback(ML.freshState(),JSON.parse(JSON.stringify(exported)));assert.deepEqual(merged.trusted,['klikbca-login.site']);assert.deepEqual(merged.reported,['example.com']);assert.throws(()=>ML.importFeedback(ML.freshState(),{format:'x'}));
  let text='URL,label\n';for(let i=0;i<800;i++)text+=(i%2?`http://verify-account-${i}.example/login/secure?password=123,0`:`https://www.news${i}.com,1`)+'\n';
  const result=train(text,{legitLabel:'1',source:'Synthetic regression fixture',license:'Test only',epochs:60,feedback:exported});
  assert.deepEqual(result.model.allow,['klikbca-login.site']);assert.deepEqual(result.model.deny,['example.com']);assert.equal(result.report.userFeedback.trusted,1);
  assert.equal(ML.inspect(ML.personalize(result.model,null),'https://klikbca-login.site/'),null);assert(ML.inspect(ML.personalize(result.model,null),'https://example.com/'));
});
test('ML is enabled by default with bundled PhiUSIIL model and is gated by Link Guard and master switch',()=>{
  const C=require('../core'),S=require('../data/seed');assert.equal(C.normalize({}).mlPhishing,true);assert.equal(C.pagePolicy(C.normalize({mlPhishing:true,phishing:false}),'x.example',S).mlPhishing,false);assert.equal(C.pagePolicy(C.normalize({mlPhishing:true,enabled:false}),'x.example',S).mlPhishing,false);
});
test('training deduplicates hosts, splits domain groups, evaluates held-out rows and learns weights',()=>{
  let text='URL,label\n';for(let i=0;i<800;i++)text+=(i%2?`http://verify-account-${i}.example/login/secure?password=123,0`:`https://www.news${i}.com,1`)+'\n';
  const prepared=prepare(text,'1'),groups={};for(const [name,rows] of Object.entries(prepared.splits)){for(const row of rows){if(groups[row.group])assert.equal(groups[row.group],name);groups[row.group]=name;}}
  const result=train(text,{legitLabel:'1',source:'Synthetic regression fixture',license:'Test only',epochs:60});assert(result.model.weights.some(w=>Math.abs(w)>0.1));assert(result.report.samples.test>0);assert(result.report.heldOutTest.recall>0.5);assert.equal(result.report.labelMapping.phishing,'0');assert.equal(result.replay.length>0,true);assert.throws(()=>train(text,{legitLabel:'unknown'}));
});
test('CSV parser supports quoted commas and rejects truncated quoted input',()=>{assert.deepEqual([...csv('URL,label\n"https://safe.example/a,b",1\n')][1],['https://safe.example/a,b','1']);assert.throws(()=>[...csv('URL,label\n"unfinished')]);});
test('MAIN-world copy of the engine is identical and both worlds load it from distinct paths',()=>{
  const fs=require('node:fs'),read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');assert.equal(read('phishing-ml-page.js'),read('phishing-ml.js'));
  const manifest=JSON.parse(read('manifest.json')),page=manifest.content_scripts[0],isolated=manifest.content_scripts.find(s=>!s.world);assert.equal(page.world,'MAIN');
  assert(page.js.includes('phishing-ml-page.js')&&!page.js.includes('phishing-ml.js'));assert(isolated.js.includes('phishing-ml.js'));
});
