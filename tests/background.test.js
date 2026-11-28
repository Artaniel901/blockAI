'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const C=require('../core'),S=require('../data/seed');
function area(){const data={};return {data,async get(keys){if(typeof keys==='string')return {[keys]:data[keys]};if(Array.isArray(keys))return Object.fromEntries(keys.map(k=>[k,data[k]]));return {...data};},async set(value){Object.assign(data,structuredClone(value));},async remove(keys){for(const k of Array.isArray(keys)?keys:[keys])delete data[k];}};}
function setup(prefix=''){const local=area(),session=area();let listener,installed,startup,dynamic=[],enabled=[],picker,scripts=[];
  const chrome={storage:{local,session},runtime:{id:'blockai-test',getManifest:()=>({action:{default_popup:prefix+'pages/popup.html'}}),getURL:p=>'chrome-extension://blockai-test/'+p,onMessage:{addListener:fn=>listener=fn},onInstalled:{addListener:fn=>installed=fn},onStartup:{addListener:fn=>startup=fn}},tabs:{onRemoved:{addListener(){}},async sendMessage(id,m){picker=m;return {ok:true};}},action:{async setBadgeBackgroundColor(){}},scripting:{async getRegisteredContentScripts({ids}={}){return structuredClone(scripts.filter(s=>!ids||ids.includes(s.id)));},async registerContentScripts(list){if(list.some(s=>scripts.some(o=>o.id===s.id)))throw new Error('Duplicate script ID');scripts.push(...structuredClone(list));},async unregisterContentScripts({ids}={}){scripts=scripts.filter(s=>ids&&!ids.includes(s.id));}},declarativeNetRequest:{async isRegexSupported({regex}){return {isSupported:!regex.includes('too-long')};},async getDynamicRules(){return dynamic;},async updateDynamicRules({addRules}){dynamic=structuredClone(addRules);},async updateEnabledRulesets({enableRulesetIds}){enabled=[...enableRulesetIds];},async setExtensionActionOptions(){},async getMatchedRules(){return {rulesMatchedInfo:[]};}}};
  const source=fs.readFileSync(path.join(__dirname,'../background.js'),'utf8').replace(/^import .*;\r?\n/gm,'');
  vm.runInNewContext(source,{chrome,BlockAICore:C,BlockAISeed:S,BlockAIFilters:require('../data/filters'),BlockAIThreatFeed:require('../threat-feed'),BlockAIStats:require('../stats'),BlockAIBackup:require('../backup'),BlockAIPhishingML:require('../phishing-ml'),URL,crypto:require('node:crypto').webcrypto,console,setTimeout,clearTimeout});
  const ui={id:'blockai-test',url:'chrome-extension://blockai-test/'+prefix+'pages/popup.html'},page={id:'blockai-test',url:'https://news.example/article',tab:{id:7},frameId:0,documentId:'document-1'};
  return {local,session,ui,page,installed:details=>installed(details),startup:()=>startup(),rules:()=>dynamic,enabled:()=>enabled,picker:()=>picker,scripts:()=>scripts,send:(m,sender=ui)=>new Promise(resolve=>listener(m,sender,resolve))};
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
test('YouTube gets ad filtering only from a saved YouTube profile; ordinary pages keep it until the site or everything is paused',async()=>{
  const x=setup(),youtube={...x.page,url:'https://www.youtube.com/watch?v=test'};
  await x.send({type:'patch',patch:{ads:true}});
  assert.equal((await x.send({type:'page_policy'},youtube)).result.ads,false,'following global');assert.deepEqual(x.scripts(),[]);
  await x.send({type:'site_profile',host:'youtube.com',settings:{ads:true,trackers:true,popups:true,phishing:true}});
  const yt=(await x.send({type:'page_policy'},youtube)).result;assert.equal(yt.ads,true);assert.equal(yt.security,true);
  // The player-data script runs only where the user switched Iklan on, in the page world, before YouTube's own scripts.
  assert.equal(x.scripts().length,1);const [script]=x.scripts();
  assert.deepEqual(script.js,['youtube-network.js']);assert.equal(script.world,'MAIN');assert.equal(script.runAt,'document_start');assert.equal(script.allFrames,true);
  assert.deepEqual([...script.matches].sort(),['*://*.youtube.com/*','*://youtube.com/*']);
  await x.send({type:'site_profile',host:'youtube.com',settings:{ads:true,trackers:false}});assert.equal(x.scripts().length,1,'saving again keeps one registration');
  await x.send({type:'site_profile',host:'youtube.com',settings:{ads:false,trackers:true}});assert.deepEqual(x.scripts(),[]);
  assert.equal((await x.send({type:'page_policy'},youtube)).result.ads,false);
  await x.send({type:'site_profile',host:'youtube.com',settings:{ads:true}});assert.equal(x.scripts().length,1);
  await x.send({type:'patch',patch:{enabled:false}});assert.deepEqual(x.scripts(),[],'pausing everything removes it');
  await x.send({type:'patch',patch:{enabled:true}});assert.equal(x.scripts().length,1);
  await x.send({type:'site_profile_delete',host:'youtube.com'});assert.deepEqual(x.scripts(),[]);
  assert.equal((await x.send({type:'page_policy'},youtube)).result.ads,false);
  assert.equal((await x.send({type:'page_policy'},x.page)).result.ads,true);
  await x.send({type:'patch',patch:{ads:false}});assert.equal((await x.send({type:'page_policy'},x.page)).result.ads,false);
  await x.send({type:'patch',patch:{ads:true}});await x.send({type:'exclude',host:'news.example',excluded:true});assert.equal((await x.send({type:'page_policy'},x.page)).result.ads,false);
  await x.send({type:'patch',patch:{enabled:false}});assert.equal((await x.send({type:'page_policy'},x.page)).result.ads,false);
});
test('regional element rules are not sent to YouTube or to frames inside a YouTube tab',async()=>{
  const x=setup(),frame=url=>({...x.page,url,frameId:3,tab:{id:7,url:'https://www.youtube.com/watch?v=test'}});
  const inYouTube=await x.send({type:'site_selectors'},frame('https://googleads.g.doubleclick.net/pagead/x'));
  assert.equal(inYouTube.ok,true);assert.deepEqual(inYouTube.result,[]);
  const elsewhere=await x.send({type:'site_selectors'},{...x.page,url:'https://googleads.g.doubleclick.net/pagead/x',frameId:3,tab:{id:8,url:'https://news.example/article'}});
  assert(elsewhere.result.length>0,'the same frame on another site still gets its rules');
  await x.send({type:'site_profile',host:'youtube.com',settings:{ads:true}});
  const optedIn=await x.send({type:'site_selectors'},frame('https://googleads.g.doubleclick.net/pagead/x'));
  assert.deepEqual(optedIn.result,elsewhere.result,'a YouTube profile with Iklan on gets the same rules');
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
test('activity history counts only increases per document and respects the off switch',async()=>{
  const x=setup();await x.installed({reason:'install'});
  await x.send({type:'counters',hidden:3,popups:1},x.page);await x.send({type:'counters',hidden:3,popups:1},x.page);await x.send({type:'counters',hidden:5,popups:1},x.page);
  let sum=(await x.send({type:'stats_summary'})).result;assert.equal(sum.today.hidden,5);assert.equal(sum.today.popups,1);assert.equal(sum.enabled,true);
  await x.send({type:'warning_shown',url:'https://evil.example/login?pin=1234',level:'warning',source:'rules',reasons:['Nama BCA muncul pada domain lain dalam konteks login.']},x.page);
  sum=(await x.send({type:'stats_summary'})).result;assert.equal(sum.today.warnings,1);assert.equal(sum.events[0].host,'evil.example');
  assert.doesNotMatch(JSON.stringify(x.local.data.activityStats),/pin|1234|login\?/);
  await x.send({type:'patch',patch:{activityLog:false}});await x.send({type:'counters',hidden:9,popups:1},x.page);
  assert.equal((await x.send({type:'stats_summary'})).result.today.hidden,5,'nothing is recorded while logging is off');
  assert.equal((await x.send({type:'stats_summary'},x.page)).ok,false,'web pages cannot read the history');
  await x.send({type:'stats_clear'});assert.equal(x.local.data.activityStats,undefined);
});
test('backup restore is verified, repeatable and undoable; a bad file leaves data untouched',async()=>{
  const x=setup();await x.installed({reason:'install'});
  await x.send({type:'patch',patch:{excludedSites:['bank.example']}});x.local.data.mlLearning={trusted:['news.example'],reported:[],updates:2};
  const file=(await x.send({type:'backup_export'})).result;assert.equal(file.format,'blockai-backup');
  await x.send({type:'patch',patch:{excludedSites:['other.example']}});x.local.data.mlLearning={trusted:[],reported:['x.example'],updates:0};
  const preview=(await x.send({type:'backup_preview',data:file})).result;assert.equal(preview.incoming.trusted,1);assert.equal(preview.current.reported,1);
  let r=(await x.send({type:'backup_restore',data:file})).result;assert.equal(r.verified,true);
  assert.deepEqual(x.local.data.settings.excludedSites,['bank.example']);assert.deepEqual(x.local.data.mlLearning.trusted,['news.example']);
  const once=JSON.stringify(x.local.data.mlLearning);r=(await x.send({type:'backup_restore',data:file})).result;assert.equal(JSON.stringify(x.local.data.mlLearning),once);
  assert.equal(x.local.data.backupUndo.length,2);
  await x.send({type:'backup_undo'});await x.send({type:'backup_undo'});
  assert.deepEqual(x.local.data.settings.excludedSites,['other.example'],'undo returns the state before the first restore');assert.deepEqual(x.local.data.mlLearning.reported,['x.example']);
  const bad=(await x.send({type:'backup_restore',data:{format:'blockai-backup',version:1,data:{settings:{excludedSites:'nope'}}}}));assert.equal(bad.ok,false);
  assert.deepEqual(x.local.data.settings.excludedSites,['other.example']);
  assert.equal((await x.send({type:'backup_export'},x.page)).ok,false,'web pages cannot export user data');
});
