'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),C=require('../core'),S=require('../data/seed');
test('YouTube profile persists each choice and overrides globals only within its domain',()=>{
  const settings=C.normalize({siteProfiles:[{host:'www.youtube.com',settings:{ads:false,trackers:true,popups:false,phishing:false,cosmetic:false,hideCookieBanners:true,mlPhishing:false,popupMode:'balanced'}}]});
  assert.equal(settings.siteProfiles[0].host,'youtube.com');const stored=C.normalize(JSON.parse(JSON.stringify(settings)));
  for(const name of ['youtube.com','www.youtube.com','m.youtube.com']){const policy=C.pagePolicy(stored,name,S);assert.equal(policy.ads,false);assert.equal(policy.popups,false);assert.equal(policy.security,false);assert.equal(policy.cosmetic,false);assert.equal(policy.hideCookieBanners,true);}
  assert.equal(C.pagePolicy(stored,'other.example',S).ads,true);assert.equal(C.pagePolicy(stored,'youtube.com.attacker.example',S).ads,true);assert.equal(C.pagePolicy(stored,'player.example',S,'www.youtube.com').popups,false);
  assert.equal(C.pagePolicy(C.normalize({...settings,enabled:false}),'youtube.com',S).ads,false);
  assert(C.pagePolicy(stored,'youtube.com',S).selectors.includes(S.cookies[0]));assert(!C.pagePolicy(stored,'youtube.com',S).selectors.includes(S.cosmetic[0]));
});
// YouTube itself never gets ad filtering (tests/youtube-compat.test.js), so profile precedence uses a neutral site.
test('specific subdomain takes precedence; frozen saved values survive global changes',()=>{
  const config=C.normalize({ads:false,siteProfiles:[{host:'video.example',settings:{ads:true,popups:false}},{host:'studio.video.example',settings:{ads:false,popups:true,popupMode:'strict'}}]});
  assert.equal(C.pagePolicy(config,'www.video.example',S).ads,true);assert.equal(C.pagePolicy(config,'studio.video.example',S).ads,false);assert.equal(C.pagePolicy(config,'studio.video.example',S).popupMode,'strict');
  assert.equal(C.pagePolicy(C.normalize({...config,ads:true,popups:true}),'www.video.example',S).popups,false);
});
test('invalid profiles and master-control injection are rejected',()=>{
  for(const siteProfiles of [{},[{host:'https://youtube.com',settings:{ads:true}}],[{host:'youtube.com',settings:{ads:'false'}}],[{host:'youtube.com',settings:{enabled:true}}],[{host:'youtube.com',settings:{popupMode:'unsafe'}}],Array(301).fill({host:'youtube.com',settings:{}})])assert.throws(()=>C.normalize({siteProfiles}));
});
test('network profiles override static rules and work with global filtering off',()=>{
  const config=C.normalize({ads:false,trackers:false,siteProfiles:[{host:'video.example',settings:{ads:true,trackers:false}}]});const rules=C.buildDynamic(config,'chrome-extension://test/blocked.html',S);
  assert(rules.some(r=>r.action.type==='block'&&r.condition.initiatorDomains?.includes('video.example')&&r.condition.requestDomains.includes(S.ads[0])));
  const session=C.networkProfileRules(config,'www.video.example',S,{tabIds:[5]});assert(session.some(r=>r.action.type==='block'&&r.priority===900));assert(session.some(r=>r.action.type==='allow'&&r.priority===850));assert(session.every(r=>r.condition.tabIds[0]===5));
  const ordinary=C.networkProfileRules(config,'other.example',S,{tabIds:[6]});assert(ordinary.every(r=>r.action.type==='allow'));assert.deepEqual(C.networkProfileRules(C.normalize({...config,enabled:false}),'video.example',S,{tabIds:[5]}),[]);
});
test('per-site Link Guard controls known-threat navigation for its destination and frame resources',()=>{
  let config=C.normalize({threatDomains:['bad.example'],siteProfiles:[{host:'bad.example',settings:{phishing:false}}]});let rules=C.buildDynamic(config,'chrome-extension://test/blocked.html',S);assert(rules.some(r=>r.action.type==='allow'&&r.priority===2400&&r.condition.requestDomains.includes('bad.example')));
  const session=C.networkProfileRules(config,'bad.example',S,{tabIds:[1]});assert(session.some(r=>r.action.type==='allow'&&r.priority===2200));
  config=C.normalize({...config,phishing:false,siteProfiles:[{host:'bad.example',settings:{phishing:true}}]});rules=C.buildDynamic(config,'chrome-extension://test/blocked.html',S);assert(rules.some(r=>r.action.type==='redirect'&&r.priority===2300));
});
