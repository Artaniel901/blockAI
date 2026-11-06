'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),C=require('../core'),S=require('../data/seed');
test('saved popup choice only changes the exact top hostname and preserves other protections',()=>{
  const settings=C.normalize({sitePopups:[{host:'www.ovagames.com',block:false}]});
  const saved=C.pagePolicy(settings,'www.ovagames.com',S);assert.equal(saved.popups,false);assert.equal(saved.ads,true);assert.equal(saved.security,true);
  assert.equal(C.pagePolicy(settings,'other.example',S).popups,true);assert.equal(C.pagePolicy(settings,'ovagames.com',S).popups,true);
  assert.equal(C.pagePolicy(settings,'player.example',S,'www.ovagames.com').popups,false);
  for(const selector of S.popups)if(!S.cosmetic.includes(selector))assert(!saved.selectors.includes(selector));
});
test('per-site block overrides popup global off, while master pause and exclusion still win',()=>{
  const value={popups:false,sitePopups:[{host:'news.example',block:true}]};assert.equal(C.pagePolicy(C.normalize(value),'news.example',S).popups,true);assert.equal(C.pagePolicy(C.normalize(value),'other.example',S).popups,false);
  assert.equal(C.pagePolicy(C.normalize(value),'player.example',S,'news.example').popupMode,'strict');assert.equal(C.pagePolicy(C.normalize(value),'news.example',S).mode,'balanced');
  assert.equal(C.pagePolicy(C.normalize({...value,enabled:false}),'news.example',S).popups,false);
  assert.equal(C.pagePolicy(C.normalize({...value,excludedSites:['news.example']}),'player.example',S,'news.example').popups,false);
});
test('saved popup settings survive serialization and reject malformed or oversized imports',()=>{
  const value=C.normalize({sitePopups:[{host:'NEWS.example',block:false},{host:'news.example',block:true}]});assert.deepEqual(value.sitePopups,[{host:'news.example',block:true}]);assert.deepEqual(C.normalize(JSON.parse(JSON.stringify(value))).sitePopups,value.sitePopups);
  for(const sitePopups of [{},[{host:'https://news.example',block:true}],[{host:'news.example',block:'false'}],Array(301).fill({host:'news.example',block:true})])assert.throws(()=>C.normalize({sitePopups}));
});
