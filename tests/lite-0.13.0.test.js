'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('../data/seed.js'),ML=require('../phishing-ml.js');
globalThis.BlockAIPhishingML=ML;
const C=require('../core.js'),Feed=require('../threat-feed.js');
const warned=url=>C.inspectLink(url,{mode:'balanced',threatDomains:[],threatUrls:[]},S).level==='warning';

test('threat feed keeps valid hostnames only and never lists protected sites',()=>{
  const text=['# comment','evil.example','EVIL.example','<script>','no-dot','bad domain.com','bca.co.id','javascript:alert(1)','a.b.example'].join('\n');
  assert.deepEqual(Feed.parse(text,n=>n==='bca.co.id'),['evil.example','a.b.example']);
  assert.deepEqual(Feed.parse(null),[]);
});
test('a public suffix cannot enter the list, and a trailing dot cannot evade it',()=>{
  assert.deepEqual(Feed.parse('co.id\nco.kr\nor.id\nreal-evil.id'),['real-evil.id']);
  assert.equal(Feed.matches(new Set(['listed.example']),new URL('https://listed.example./').hostname),true);
});
test('a broad exception cannot enter the generated rules',()=>{
  const T=require('../tools/build-filters.cjs');
  for(const line of ['@@|https://$document','@@|http://$document','@@*$document','|https://$script','@@|https://','@@/ads/$document'])assert.equal(T.parseNetwork(line),null,line);
  assert.ok(T.parseNetwork('@@||example.com^$document'));assert.ok(T.parseNetwork('||tracker.example^$third-party'));
  for(const name of ['ads','trackers'])for(const rule of require('../rules/'+name+'.json').slice(1))if(rule.action.type==='allowAllRequests')assert.ok(/^[|][|]/.test(rule.condition.urlFilter||'')||rule.condition.requestDomains,JSON.stringify(rule));
});
test('threat feed matches subdomains, not suffixes or lookalikes',()=>{
  const set=new Set(['evil.example']);
  for(const [host,want] of [['evil.example',true],['a.b.evil.example',true],['notevil.example',false],['example',false],['evil.example.com',false]])assert.equal(Feed.matches(set,host),want,host);
});
test('a broken download cannot empty or flood the threat list',()=>{
  assert.equal(Feed.plausible([]),false);assert.equal(Feed.plausible(new Array(499).fill('a')),false);assert.equal(Feed.plausible(new Array(500).fill('a')),true);assert.equal(Feed.plausible(new Array(150001).fill('a')),false);
});
test('regional cosmetic rules reach only the matching site',()=>{
  const policy=name=>C.siteSelectors({siteCosmetic:{'example.co.kr':['.ad-a'],'sub.example.co.kr':['.ad-b']}},name);
  assert.ok(policy('www.example.co.kr').includes('.ad-a'));assert.ok(!policy('www.example.co.kr').includes('.ad-b'));
  assert.ok(policy('sub.example.co.kr').includes('.ad-b'));assert.ok(!policy('example.com').includes('.ad-a'));assert.ok(!policy('__proto__.constructor').includes('.ad-a'));
});
test('Korean brand phishing is warned and official Korean sites stay clean',()=>{
  for(const url of ['https://naver-login.example.xyz/','https://kakao-verify.example.top/','https://kbstar-secure.example.xyz/','https://toss-login.example.xyz/','https://coupang-bonus.example.xyz/login'])assert.equal(warned(url),true,url);
  for(const url of ['https://nid.naver.com/login','https://accounts.kakao.com/login','https://obank.kbstar.com/login','https://login.coupang.com/login','https://www.toss.im/login','https://www.tossbank.com/login'])assert.equal(warned(url),false,url);
});
test('generated rulesets stay within the budget and protect essential sites',()=>{
  const ads=require('../rules/ads.json'),trackers=require('../rules/trackers.json');
  assert.ok(ads.length+trackers.length<=29000);assert.ok(ads.length>1000&&trackers.length>1000);
  for(const rules of [ads,trackers]){
    assert.equal(rules[0].action.type,'allowAllRequests');
    for(const d of ['go.id','go.kr','bca.co.id','kbstar.com','midtrans.com'])assert.ok(rules[0].condition.requestDomains.includes(d),d);
    assert.ok(!rules.some(r=>r.action.type==='block'&&r.condition.resourceTypes?.includes('main_frame')));
    const blocked=new Set(rules.filter(r=>r.action.type==='block').flatMap(r=>r.condition.requestDomains||[]));
    for(const d of ['google.com','naver.com','kakao.com','challenges.cloudflare.com','tokopedia.com'])assert.ok(!blocked.has(d),d);
  }
});
