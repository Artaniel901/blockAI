'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const C=require('../core'),S=require('../data/seed');
function area(){const data={};return {data,async get(keys){if(typeof keys==='string')return {[keys]:data[keys]};if(Array.isArray(keys))return Object.fromEntries(keys.map(k=>[k,data[k]]));return {...data};},async set(value){Object.assign(data,structuredClone(value));},async remove(keys){for(const k of Array.isArray(keys)?keys:[keys])delete data[k];}};}
function setup(prefix=''){const local=area(),session=area();let listener,installed,startup,dynamic=[],enabled=[],picker;
  const chrome={storage:{local,session},runtime:{id:'blockai-test',getManifest:()=>({action:{default_popup:prefix+'pages/popup.html'}}),getURL:p=>'chrome-extension://blockai-test/'+p,onMessage:{addListener:fn=>listener=fn},onInstalled:{addListener:fn=>installed=fn},onStartup:{addListener:fn=>startup=fn}},tabs:{onRemoved:{addListener(){}},async sendMessage(id,m){picker=m;return {ok:true};}},action:{async setBadgeBackgroundColor(){}},declarativeNetRequest:{async isRegexSupported({regex}){return {isSupported:!regex.includes('too-long')};},async getDynamicRules(){return dynamic;},async updateDynamicRules({addRules}){dynamic=structuredClone(addRules);},async updateEnabledRulesets({enableRulesetIds}){enabled=[...enableRulesetIds];},async setExtensionActionOptions(){},async getMatchedRules(){return {rulesMatchedInfo:[]};}}};
  const source=fs.readFileSync(path.join(__dirname,'../background.js'),'utf8').replace(/^import .*;\r?\n/gm,'');
  vm.runInNewContext(source,{chrome,BlockAICore:C,BlockAISeed:S,BlockAIFilters:require('../data/filters'),BlockAIThreatFeed:require('../threat-feed'),URL,crypto:require('node:crypto').webcrypto,console,setTimeout,clearTimeout});
  const ui={id:'blockai-test',url:'chrome-extension://blockai-test/'+prefix+'pages/popup.html'},page={id:'blockai-test',url:'https://news.example/article',tab:{id:7},frameId:0,documentId:'document-1'};
  return {local,session,ui,page,installed:details=>installed(details),startup:()=>startup(),rules:()=>dynamic,enabled:()=>enabled,picker:()=>picker,send:(m,sender=ui)=>new Promise(resolve=>listener(m,sender,resolve))};
}
test('root-folder install accepts its panel and redirects to the actual packaged warning page',async()=>{
  const x=setup('extension/');const saved=await x.send({type:'patch',patch:{threatDomains:['evil.example']}});assert.equal(saved.ok,true);
  const rule=x.rules().find(r=>r.action.type==='redirect');assert.equal(rule.action.redirect.url,'chrome-extension://blockai-test/extension/pages/blocked.html');
  assert.equal((await x.send({type:'patch',patch:{enabled:false}},x.page)).ok,false);
});
test('saving and deleting a website profile leaves global settings and other profiles intact',async()=>{
  const x=setup();let reply=await x.send({type:'site_profile',host:'www.youtube.com',settings:{ads:false,popups:false,phishing:false,popupMode:'balanced'}});assert(reply.ok);assert.equal(x.local.data.settings.ads,true);assert.equal(x.local.data.settings.popups,true);
  reply=await x.send({type:'site_profile',host:'other.example',settings:{ads:true,popups:true,popupMode:'strict'}});assert(reply.ok);
  await x.send({type:'patch',patch:{ads:false}});assert.equal(C.pagePolicy(x.local.data.settings,'other.example',S).ads,true);assert.equal(C.pagePolicy(x.local.data.settings,'www.youtube.com',S).ads,false);
  reply=await x.send({type:'site_profile_delete',host:'youtube.com'});assert(reply.ok);assert.equal(x.local.data.settings.siteProfiles.length,1);assert.equal(x.local.data.settings.siteProfiles[0].host,'other.example');
});
test('website content cannot change protection, exceptions, or import configuration',async()=>{
  const x=setup();for(const type of ['patch','exclude','reset','start_picker','desktop_status','desktop_pair','desktop_sync','desktop_unpair','site_popup','site_profile','site_profile_delete']){const reply=await x.send({type,patch:{enabled:false},host:'news.example'},x.page);assert.equal(reply.ok,false);assert.match(reply.error,/panel blockAI/);}assert.equal(x.local.data.settings,undefined);
});
test('configuration changes are serialized and failed regex validation restores original rules',async()=>{
  const x=setup();const replies=await Promise.all([x.send({type:'patch',patch:{ads:false}}),x.send({type:'patch',patch:{popups:false}})]);assert(replies.every(r=>r.ok));assert.equal(x.local.data.settings.ads,false);assert.equal(x.local.data.settings.popups,false);assert.deepEqual(x.enabled(),['trackers']);
  await x.send({type:'patch',patch:{threatDomains:['evil.example']}});const before=JSON.stringify(x.rules());const failed=await x.send({type:'patch',patch:{threatUrls:['https://too-long.example/login']}});assert.equal(failed.ok,false);assert.equal(JSON.stringify(x.rules()),before);assert.equal(x.local.data.settings.threatUrls.length,0);
});
test('element picker requires a user-issued token and top-frame sender',async()=>{
  const x=setup();assert.equal((await x.send({type:'save_element',token:'forged',selector:'.advertisement'},x.page)).ok,false);
  assert.equal((await x.send({type:'start_picker',tabId:7})).ok,true);const token=x.picker().token;
  assert.equal((await x.send({type:'save_element',token,selector:'.advertisement'},{...x.page,frameId:1})).ok,false);
  assert.equal((await x.send({type:'save_element',token,selector:'.advertisement'},x.page)).ok,true);
  assert.deepEqual(x.local.data.settings.cosmeticRules,[{host:'news.example',selector:'.advertisement'}]);assert.equal((await x.send({type:'save_element',token,selector:'.other'},x.page)).ok,false);
});
test('page pause leaves threat protection enabled and counters reset on a new top document',async()=>{
  const x=setup();await x.send({type:'exclude',host:'news.example',excluded:true});const policy=await x.send({type:'page_policy'},x.page);assert.equal(policy.result.filtered,false);assert.equal(policy.result.security,true);
  await x.send({type:'counters',hidden:4,popups:2},x.page);let state=await x.send({type:'state',tabId:7});assert.equal(state.result.stats.hidden,4);assert.equal(state.result.stats.popups,2);
  await x.send({type:'counters',hidden:1,popups:0},{...x.page,documentId:'document-2'});state=await x.send({type:'state',tabId:7});assert.equal(state.result.stats.hidden,1);assert.equal(state.result.stats.popups,0);
});
test('restoring elements is panel-only, scoped to the current host and preserves other protection',async()=>{
  const x=setup();await x.send({type:'patch',patch:{cosmeticRules:[{host:'news.example',selector:'#wrapper'},{host:'other.example',selector:'.ad'}],threatDomains:['evil.example']}});
  assert.equal((await x.send({type:'restore_elements',host:'news.example'},x.page)).ok,false);
  assert.equal((await x.send({type:'restore_elements',host:'news.example'})).ok,true);
  assert.deepEqual(x.local.data.settings.cosmeticRules,[{host:'other.example',selector:'.ad'}]);assert.deepEqual(x.local.data.settings.threatDomains,['evil.example']);assert.equal(x.local.data.settings.ads,true);
});
test('YouTube assistance stops when ads, site filtering, or global protection are disabled',async()=>{
  const x=setup(),page={...x.page,url:'https://www.youtube.com/watch?v=test'};
  assert.equal((await x.send({type:'page_policy'},page)).result.ads,true);
  await x.send({type:'patch',patch:{ads:false}});assert.equal((await x.send({type:'page_policy'},page)).result.ads,false);
  await x.send({type:'patch',patch:{ads:true}});await x.send({type:'exclude',host:'youtube.com',excluded:true});assert.equal((await x.send({type:'page_policy'},page)).result.ads,false);
  await x.send({type:'patch',patch:{enabled:false}});assert.equal((await x.send({type:'page_policy'},page)).result.ads,false);
});
test('upgrade repairs legacy activation once and preserves lists and future deliberate pauses',async()=>{
  const x=setup();await x.send({type:'patch',patch:{enabled:false,ads:false,trackers:false,popups:false,phishing:false,customAds:['extra.example'],excludedSites:['paused.example']}});
  await x.installed({reason:'update',previousVersion:'0.5.0'});
  for(const key of ['enabled','ads','trackers','popups','phishing'])assert.equal(x.local.data.settings[key],true);
  assert.deepEqual(x.local.data.settings.customAds,['extra.example']);assert.deepEqual(x.local.data.settings.excludedSites,['paused.example']);
  await x.send({type:'patch',patch:{enabled:false,ads:false}});await x.startup();await x.installed({reason:'update',previousVersion:'0.5.0'});
  assert.equal(x.local.data.settings.enabled,false);assert.equal(x.local.data.settings.ads,false);
});
test('0.7 adds Idlix protection to older saved lists once, without forcing future custom choices',async()=>{
  const x=setup();await x.send({type:'patch',patch:{strictPopupSites:['ovagames.com'],customAds:['keep.example']}});await x.installed({reason:'update',previousVersion:'0.6.0'});
  assert(x.local.data.settings.strictPopupSites.includes('idlixku.com'));assert.deepEqual(x.local.data.settings.customAds,['keep.example']);
  await x.send({type:'patch',patch:{strictPopupSites:['ovagames.com']}});await x.installed({reason:'update',previousVersion:'0.7.0'});assert.deepEqual(x.local.data.settings.strictPopupSites,['ovagames.com']);
});
test('embedded Idlix players inherit top-site popup mode and exclusions',()=>{
  const settings=C.normalize({}),policy=C.pagePolicy(settings,'embedded.example',S,'z2.idlixku.com');assert.equal(policy.mode,'strict');assert.equal(policy.popups,true);
  const paused=C.pagePolicy(C.normalize({excludedSites:['idlixku.com']}),'embedded.example',S,'z2.idlixku.com');assert.equal(paused.popups,false);assert.equal(paused.ads,false);assert.equal(paused.security,true);
});
test('page diagnostics can only be requested from the extension panel',async()=>{
  const x=setup();const reply=await x.send({type:'page_diagnostics',tabId:7},x.page);assert.equal(reply.ok,false);assert.match(reply.error,/panel blockAI/);
});
