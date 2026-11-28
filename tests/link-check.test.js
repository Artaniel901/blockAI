'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const ML=require('../phishing-ml');globalThis.BlockAIPhishingML=ML;
const C=require('../core'),S=require('../data/seed'),Feed=require('../threat-feed'),LC=require('../link-check');
const config=C.normalize({}),model=ML.DEFAULT_MODEL;
const run=(url,extra={})=>LC.check(url,{C,ML,seed:S,config:{...config,...(extra.config||{})},model:extra.model===undefined?model:extra.model,feed:extra.feed||null,Feed});
const codes=r=>r.reasons.map(x=>x.code);

test('pasted text is parsed the way people paste it; anything else is invalid',()=>{
  for(const ok of ['https://example.org/a?b=1','example.org/a','www.example.org','  http://example.org  '])assert.ok(LC.parse(ok),ok);
  for(const bad of ['','   ','hello world','javascript:alert(1)','ftp://example.org/file','file:///C:/x.exe','data:text/html,hi','localhost','not a link','https://','http://' + 'a'.repeat(3000)+'.com'])assert.equal(LC.parse(bad),null,bad);
  assert.equal(run('hello world').verdict,'invalid');assert.deepEqual(run('javascript:alert(1)').reasons,[]);
});
test('a normal address is safe',()=>{
  for(const url of ['https://www.wikipedia.org/wiki/Cat','https://www.bca.co.id/id','https://www.tokopedia.com/search?q=sepatu','example.org'])assert.equal(run(url).verdict,'safe',url);
});
test('a domain on the user threat list or the public feed is danger and names the host',()=>{
  const listed=run('https://evil-site.example/login',{config:{threatDomains:['evil-site.example'],threatUrls:[]}});
  assert.equal(listed.verdict,'danger');assert.deepEqual(listed.reasons[0],{code:'listed',args:['evil-site.example']});
  const url=run('https://shop.example/pay?id=1',{config:{threatDomains:[],threatUrls:['https://shop.example/pay?id=1']}});assert.equal(url.verdict,'danger');
  const feed=run('https://bad.scam.example/x',{feed:new Set(['scam.example'])});assert.equal(feed.verdict,'danger');assert.equal(codes(feed).filter(c=>c==='listed').length,1,'one listed reason, not two');
});
test('the public feed never flags an essential site',()=>{
  assert.equal(run('https://www.bca.co.id/login',{feed:new Set(['bca.co.id'])}).verdict,'safe');
});
test('direct program downloads need a check; user-reported sites are danger',()=>{
  const exe=run('http://files.example.xyz/setup.exe');assert.equal(exe.verdict,'check');assert.ok(codes(exe).includes('exe'));
  const bad=ML.personalize(model,ML.feedback(model,ML.freshState(),'https://sketchy.example/','phishing',{replay:[]}).state);
  assert.equal(run('https://sketchy.example/x',{model:bad}).verdict,'danger');assert.ok(codes(run('https://sketchy.example/x',{model:bad})).includes('reported'));
});
test('lookalike and impersonation signals are reported with plain codes',()=>{
  const bank=run('http://secure-login-bca-verifikasi.example-bank.xyz/akun/update?id=1');assert.notEqual(bank.verdict,'safe');assert.ok(codes(bank).includes('brand')||codes(bank).includes('ml'),codes(bank).join());
  const brand=bank.reasons.find(r=>r.code==='brand');if(brand)assert.equal(brand.args[1],'secure-login-bca-verifikasi.example-bank.xyz');
  const mixed=run('http://xn--pypal-4ve.com/');assert.notEqual(mixed.verdict,'safe');
  assert.ok(codes(run('http://user:pw@example.org/')).includes('userinfo'));
  assert.ok(codes(run('http://192.168.5.4/login')).includes('ip'));assert.ok(codes(run('http://example.org/login')).includes('nohttps'));
});
test('a short link needs a check because its destination is unknown',()=>{const r=run('https://bit.ly/abc');assert.equal(r.verdict,'check');assert.deepEqual(codes(r),['short']);});
test('two independent engines agreeing escalates to danger; one alone stays at check',()=>{
  const r=run('http://secure-login-bca-verifikasi.example-bank.xyz/akun/update?id=1');
  const rules=C.inspectLink('http://secure-login-bca-verifikasi.example-bank.xyz/akun/update?id=1',{mode:'strict',threatDomains:[],threatUrls:[]},S).level==='warning',ml=!!ML.inspect(model,'http://secure-login-bca-verifikasi.example-bank.xyz/akun/update?id=1');
  assert.equal(r.verdict,rules&&ml?'danger':'check');
});
test('every Indonesian reason the engines can write maps to a code (none falls back to "other")',()=>{
  const reasons=[];
  for(const file of ['core.js','phishing-ml.js']){
    const text=fs.readFileSync(path.join(__dirname,'..',file),'utf8');
    for(const m of text.matchAll(/reasons(?:\.push\(|:\[)\s*(['`])((?:\.|(?!\1).)*)\1/g))reasons.push(m[2].replace(/\$\{[^}]*\}/g,'X'));
  }
  assert.ok(reasons.length>=15,'found '+reasons.length);
  // Two reasons cannot reach this page: unreadable text is rejected by parse(), and the link-text mismatch needs a visible label.
  const unreachable=['URL tidak dapat dibaca.','Domain yang ditampilkan pada tautan berbeda dari tujuan sebenarnya.'];
  for(const text of reasons.filter(t=>!unreachable.includes(t))){const r=LC.reason(text,{host:'h'});assert.notEqual(r.code,'other',text);}
  assert.equal(LC.reason('Tidak dikenal','x').code,'other');
});
test('codes the page can show all have a translated sentence',()=>{
  const data=require('../data/i18n.js').en;
  const need=LC.KEY;
  assert.equal(LC.sentence((k,...a)=>k+':'+a.join('|'),{code:'brand',args:['BCA','x.example']}),'r_brand:BCA|x.example');assert.equal(LC.sentence(k=>k,{code:'nope'}),'r_other');
  for(const key of Object.values(need))assert.ok(data[key],key);
  for(const [re,make] of LC.MAP)assert.ok(need[make(re.exec('')||[], {host:'h'}).code],String(re));
});
