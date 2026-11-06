'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../core'),S=require('../data/seed');
test('strict domain parsing rejects URL, wildcard and malformed domain input',()=>{
  assert.equal(C.host('EXAMPLE.COM'),'example.com');assert.equal(C.host('127.0.0.1'),'127.0.0.1');
  for(const bad of ['https://example.com','example.com/path','*.example.com','a|b.com','example.com:8080','example..com','-bad.example','bad.example\nother.example','evil.com@trusted.com'])assert.throws(()=>C.host(bad));
  assert(C.matchesHost('a.example.com','example.com'));assert(!C.matchesHost('example.com.attacker.test','example.com'));assert(!C.matchesHost('notexample.com','example.com'));
});
test('static ad filtering is host anchored and does not block top-level browsing',()=>{
  const rules=C.compileStatic(['ads.example','ads.example']);assert.equal(rules.length,1);assert.deepEqual(rules[0].condition.requestDomains,['ads.example']);assert(!rules[0].condition.resourceTypes.includes('main_frame'));assert.equal(rules[0].action.type,'block');
});
test('pausing a site allows ads below threat priority, while global off removes all dynamic rules',()=>{
  const settings=C.normalize({excludedSites:['news.example'],customAds:['ads.example'],threatDomains:['evil.example'],threatUrls:['https://shared.example/login?a=1+2&b=x.y']});
  const rules=C.buildDynamic(settings,'chrome-extension://test/pages/blocked.html');
  const allow=rules.find(r=>r.action.type==='allowAllRequests'),threat=rules.find(r=>r.condition.requestDomains?.includes('evil.example'));
  assert(threat.priority>allow.priority);assert.equal(new Set(rules.map(r=>r.id)).size,rules.length);
  const exact=rules.find(r=>r.condition.regexFilter);const re=new RegExp(exact.condition.regexFilter);assert(re.test(settings.threatUrls[0]));assert(!re.test('https://shared.example/'));assert(!re.test(settings.threatUrls[0]+'&extra=1'));assert(!re.test('https://shared.example/login?a=1112&b=xay'));
  assert.deepEqual(C.buildDynamic(C.normalize({enabled:false,threatDomains:['evil.example']}),'x'),[]);
  assert.equal(C.pagePolicy(settings,'news.example',S).filtered,false);assert.equal(C.pagePolicy(settings,'news.example',S).security,true);
});
test('threat URL imports keep exact paths on shared hosting',()=>{
  const parsed=C.parseThreats('# trusted export\nhttps://hosting.example/account/login#fragment\nevil.example\njavascript:alert(1)\nhttps://user:pass@bad.example/');
  assert.deepEqual(parsed.domains,['evil.example']);assert.deepEqual(parsed.urls,['https://hosting.example/account/login']);assert.equal(parsed.rejected.length,2);
  const context={threatUrls:parsed.urls,threatDomains:parsed.domains};assert.equal(C.inspectLink('https://hosting.example/account/login#again',context,S).level,'blocked');assert.equal(C.inspectLink('https://hosting.example/other',context,S).level,'unlisted');assert.equal(C.inspectLink('https://evil.example.attacker.test/',context,S).level,'unlisted');
});
test('heuristics warn on credential disguise, misleading link text, and brand login spoofing',()=>{
  assert.equal(C.inspectLink('https://paypal.com@evil.test/login',{},S).level,'warning');
  assert.equal(C.inspectLink('https://paypal-login.attacker.test/',{},S).level,'warning');
  assert.equal(C.inspectLink('http://192.0.2.20/login',{},S).level,'warning');
  assert.equal(C.inspectLink('https://attacker.test/',{label:'https://www.paypal.com'},S).level,'warning');
  assert.equal(C.inspectLink('https://www.paypal.com/signin',{},S).level,'unlisted');
  assert.equal(C.inspectLink('https://example.test/about',{},S).level,'unlisted');
  assert.equal(C.inspectLink('mailto:hello@example.test',{},S).level,'ignored');
  assert.equal(C.inspectLink('https://xn--bcher-kva.example/',{},S).level,'unlisted');
});
test('domain import accepts a documented subset and reports unsupported filters',()=>{
  const parsed=C.parseDomains('! header\n[Adblock Plus 2.0]\n||ads.example^\n0.0.0.0 tracker.example # tracking\nads.example\n@@||allowed.example^\n||third.example^$third-party\nexample.com##.banner');
  assert.deepEqual(parsed.domains,['ads.example','tracker.example']);assert.equal(parsed.rejected.length,3);
});
test('malformed settings, CSS injection and excessive lists are rejected',()=>{
  assert.throws(()=>C.normalize({cosmeticRules:[{host:'example.test',selector:'body{background:url(https://evil.test)}'}]}));
  assert.throws(()=>C.normalize({excludedSites:'example.test'}));assert.throws(()=>C.normalize({threatUrls:Array.from({length:501},(_,i)=>'https://example.test/'+i)}));
  assert.equal(C.normalize({cosmeticRules:[{host:'example.test',selector:'.advertisement'}]}).cosmeticRules[0].selector,'.advertisement');
});
