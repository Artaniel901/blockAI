'use strict';
// 0.16.1: YouTube checks its own ad delivery. Blocking, stripping, hiding or skipping its ads makes YouTube tell Free
// accounts that ad blockers are not allowed, so by default blockAI leaves YouTube's ads, player and ad measurement alone.
// 0.16.2: a saved YouTube site profile with Iklan or Tracker switched on is the user's own choice and is applied.
// Link Guard, threat blocking and the user's own element rules stay on either way.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const C=require('../core'),S=require('../data/seed');
const root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
// The youtube.com profile stored in the user's Chrome on 2026-11-28: ads and trackers switched on.
const USER_PROFILE={ads:true,cosmetic:false,hideCookieBanners:false,mlPhishing:true,phishing:true,popupMode:'balanced',popups:true,trackers:true};
const YT_PAGES=['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com','www.youtube-nocookie.com','www.youtubekids.com'];

test('YouTube hosts are recognised at a label boundary only',()=>{
  for(const h of YT_PAGES)assert.equal(C.isYouTube(h),true,h);
  for(const h of ['youtube.com.attacker.example','notyoutube.com','youtube.co','example.com','','youtu.be'])assert.equal(C.isYouTube(h),false,h);
});

test('following global, YouTube ads and trackers are not filtered, even with a risk signal; other choices stay',()=>{
  const settings=C.normalize({siteProfiles:[{host:'youtube.com',settings:{...USER_PROFILE,ads:false,trackers:false}}]});
  for(const value of [C.normalize({}),settings])for(const h of YT_PAGES){
    const e=C.effectiveSettings(value,h,{risk:true});
    assert.equal(e.ads,false,h);assert.equal(e.trackers,false,h);
    const p=C.pagePolicy(value,h,S,h,{risk:true});
    assert.equal(p.ads,false,h);assert.equal(p.security,true,h);assert.equal(p.mlPhishing,true,h);
    for(const d of [...S.ads,...S.trackers])assert(!p.popupDomains.includes(d),h+' '+d);
  }
  // A profile that leaves the keys out does not inherit the global ad switch on YouTube.
  assert.equal(C.effectiveSettings(C.normalize({siteProfiles:[{host:'youtube.com',settings:{popups:true}}]}),'www.youtube.com').ads,false);
  const kept=C.effectiveSettings(settings,'www.youtube.com');
  assert.equal(kept.popups,true);assert.equal(kept.phishing,true);assert.equal(kept.popupMode,'balanced');
  const other=C.pagePolicy(settings,'news.example',S);assert.equal(other.ads,true);assert(other.popupDomains.includes(S.ads[0]));
  assert.equal(C.pagePolicy(settings,'youtube.com.attacker.example',S).ads,true);
});

test('a saved YouTube profile with Iklan or Tracker on filters YouTube, its embeds and frames inside it',()=>{
  const settings=C.normalize({siteProfiles:[{host:'youtube.com',settings:{...USER_PROFILE,cosmetic:true}}]});
  for(const h of ['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com']){
    const e=C.effectiveSettings(settings,h);assert.equal(e.ads,true,h);assert.equal(e.trackers,true,h);
    const p=C.pagePolicy(settings,h,S);assert.equal(p.ads,true,h);assert.equal(p.youtube,true,h);
    assert(p.popupDomains.includes(S.ads[0])&&p.popupDomains.includes(S.trackers[0]),h);assert(p.selectors.includes(S.cosmetic[0]),h);
  }
  assert.equal(C.pagePolicy(settings,'googleads.g.doubleclick.net',S,'www.youtube.com',{},['www.youtube.com']).ads,true);
  assert.equal(C.pagePolicy(settings,'www.youtube.com',S,'news.example',{},['news.example']).ads,true,'youtube.com player on another site');
  assert.equal(C.pagePolicy(settings,'googleads.g.doubleclick.net',S,'news.example',{},['www.youtube.com','news.example']).ads,true);
  // The profile only covers its own domain: youtube-nocookie.com and youtubekids.com keep following global.
  assert.equal(C.pagePolicy(settings,'www.youtube-nocookie.com',S).ads,false);assert.equal(C.pagePolicy(settings,'www.youtubekids.com',S).ads,false);
  // Each switch is separate.
  const adsOnly=C.normalize({siteProfiles:[{host:'youtube.com',settings:{...USER_PROFILE,trackers:false}}]});
  const a=C.pagePolicy(adsOnly,'www.youtube.com',S);assert.equal(a.ads,true);
  assert(a.popupDomains.includes(S.ads[0]));assert(!S.trackers.filter(d=>!S.ads.includes(d)).some(d=>a.popupDomains.includes(d)));
  assert.equal(C.effectiveSettings(adsOnly,'www.youtube.com').trackers,false);
  // A paused YouTube stays paused.
  const paused=C.normalize({excludedSites:['youtube.com'],siteProfiles:[{host:'youtube.com',settings:USER_PROFILE}]});
  assert.equal(C.pagePolicy(paused,'www.youtube.com',S).ads,false);
  assert.equal(C.pagePolicy(C.normalize({enabled:false,siteProfiles:[{host:'youtube.com',settings:USER_PROFILE}]}),'www.youtube.com',S).ads,false);
});

test('embedded YouTube players and frames inside YouTube get no ad filtering; the host page keeps it',()=>{
  const settings=C.normalize({});
  assert.equal(C.pagePolicy(settings,'www.youtube.com',S,'news.example').ads,false);
  assert.equal(C.pagePolicy(settings,'www.youtube-nocookie.com',S,'news.example').ads,false);
  assert.equal(C.pagePolicy(settings,'googleads.g.doubleclick.net',S,'www.youtube.com').ads,false);
  assert.equal(C.pagePolicy(settings,'news.example',S,'news.example').ads,true);
});

test('frames nested inside a YouTube player count as YouTube, also when the player is embedded on another site',()=>{
  const settings=C.normalize({});
  // Same order as location.ancestorOrigins: parent first, top page last.
  const nested=C.pagePolicy(settings,'googleads.g.doubleclick.net',S,'news.example',{},['www.youtube.com','news.example']);
  assert.equal(nested.ads,false);assert.equal(nested.youtube,true);assert.equal(nested.security,true);
  for(const s of S.cosmetic)assert(!nested.selectors.includes(s),s);
  const plain=C.pagePolicy(settings,'googleads.g.doubleclick.net',S,'news.example',{},['news.example']);
  assert.equal(plain.ads,true);assert.equal(plain.youtube,false);
  assert.equal(C.pagePolicy(settings,'www.youtube.com',S).youtube,true);
  assert.equal(C.pagePolicy(settings,'googleads.g.doubleclick.net',S,'www.youtube.com').youtube,true);
  assert.equal(C.pagePolicy(settings,'news.example',S).youtube,false);
  // A paused host page stays paused for everything inside it, YouTube embeds included.
  const paused=C.pagePolicy(C.normalize({excludedSites:['news.example']}),'googleads.g.doubleclick.net',S,'news.example',{},['www.youtube.com','news.example']);
  assert.equal(paused.filtered,false);
  assert.equal(C.pagePolicy(settings,'googleads.g.doubleclick.net',S,'news.example',{},['youtube.com.attacker.example','news.example']).ads,true);
});

test("ad-hiding selectors do not apply on YouTube; the user's own element rules and cookie banners still do",()=>{
  const settings=C.normalize({hideCookieBanners:true,cosmeticRules:[{host:'youtube.com',selector:'#shorts-shelf'}]});
  const p=C.pagePolicy(settings,'www.youtube.com',S);
  for(const s of S.cosmetic)assert(!p.selectors.includes(s),s);
  assert(p.selectors.includes('#shorts-shelf'));assert(p.selectors.includes(S.cookies[0]));
  assert(C.pagePolicy(settings,'news.example',S).selectors.includes(S.cosmetic[0]));
  const seed={...S,siteCosmetic:{'youtube.com':['ytd-ad-slot-renderer'],'googleads.g.doubleclick.net':['div.ad']}};
  assert.deepEqual(C.siteSelectors(seed,'www.youtube.com'),[]);
  assert.deepEqual(C.siteSelectors(seed,'googleads.g.doubleclick.net','www.youtube.com'),[]);
  assert.deepEqual(C.siteSelectors(seed,'googleads.g.doubleclick.net','news.example'),['div.ad']);
  assert.deepEqual(C.siteSelectors(seed,'googleads.g.doubleclick.net'),['div.ad']);
  const optIn=C.normalize({siteProfiles:[{host:'youtube.com',settings:USER_PROFILE}]});
  assert.deepEqual(C.siteSelectors(seed,'www.youtube.com','www.youtube.com',optIn),['ytd-ad-slot-renderer']);
  assert.deepEqual(C.siteSelectors(seed,'googleads.g.doubleclick.net','www.youtube.com',optIn),['div.ad']);
  assert.deepEqual(C.siteSelectors(seed,'www.youtube.com','www.youtube.com',C.normalize({})),[]);
});

test('network: YouTube frames and workers are allowed above every ad/tracker rule and below threat blocking',()=>{
  const settings=C.normalize({customAds:['custom.example'],threatDomains:['evil.example'],siteProfiles:[{host:'youtube.com',settings:{...USER_PROFILE,ads:false,trackers:false}}]});
  const rules=C.buildDynamic(settings,'chrome-extension://test/blocked.html',S);
  const frame=rules.find(r=>r.action.type==='allowAllRequests'&&r.condition.requestDomains?.includes('youtube.com'));
  assert(frame,'frame rule');assert.deepEqual([...frame.condition.resourceTypes].sort(),['main_frame','sub_frame']);
  assert.deepEqual([...frame.condition.requestDomains].sort(),['youtube-nocookie.com','youtube.com','youtubekids.com']);
  assert.equal(frame.condition.excludedRequestDomains,undefined);
  const worker=rules.find(r=>r.action.type==='allow'&&!r.condition.requestDomains&&r.condition.initiatorDomains?.includes('youtube.com'));
  assert(worker,'initiator rule');assert.deepEqual([...worker.condition.initiatorDomains].sort(),['youtube-nocookie.com','youtube.com','youtubekids.com']);
  assert.equal(worker.condition.excludedInitiatorDomains,undefined);
  const session=C.networkProfileRules(settings,'www.youtube.com',S,{tabIds:[5]});
  const isThreat=r=>r.condition.requestDomains?.includes('evil.example');
  // Static rulesets use priority 1-3, dynamic ad rules 10-20, saved profiles 600-650 and per-tab profiles 850-900.
  for(const r of [...rules.filter(r=>r.action.type==='block'&&!isThreat(r)),...session.filter(r=>!isThreat(r))])
    assert(frame.priority>r.priority&&worker.priority>r.priority,JSON.stringify(r));
  assert(rules.filter(isThreat).length>0&&rules.filter(isThreat).every(r=>r.priority>frame.priority&&r.priority>worker.priority));
  assert(session.filter(isThreat).every(r=>r.priority>frame.priority));
  assert.equal(rules.filter(r=>r.action.type==='block'&&r.condition.initiatorDomains?.includes('youtube.com')).length,0,'YouTube profile with both switches off must not block');
  assert(session.filter(r=>!isThreat(r)).every(r=>r.action.type==='allow'));
  const ids=rules.map(r=>r.id);assert.equal(new Set(ids).size,ids.length,'rule ids stay unique');
  assert.deepEqual(C.buildDynamic(C.normalize({enabled:false}),'x',S),[]);
  assert.equal(C.buildDynamic(C.normalize({}),'x',S).filter(r=>r.condition.initiatorDomains?.includes('youtube.com')||r.condition.requestDomains?.includes('youtube.com')).length,2);
  // Ordinary sites keep their profile blocking.
  const plain=C.buildDynamic(C.normalize({siteProfiles:[{host:'video.example',settings:{ads:true}}]}),'x',S);
  assert(plain.some(r=>r.action.type==='block'&&r.condition.initiatorDomains?.includes('video.example')));
});

test('network: a YouTube profile with Iklan or Tracker on leaves the YouTube allow rules and gets its own blocking',()=>{
  const allowsYouTube=(rules,name)=>rules.filter(r=>r.priority>=1000&&['allow','allowAllRequests'].includes(r.action.type)&&
    (r.condition.initiatorDomains||r.condition.requestDomains||[]).some(d=>C.matchesHost(name,d))&&
    !(r.condition.excludedInitiatorDomains||r.condition.excludedRequestDomains||[]).some(d=>C.matchesHost(name,d)));
  const both=C.buildDynamic(C.normalize({threatDomains:['evil.example'],siteProfiles:[{host:'youtube.com',settings:USER_PROFILE}]}),'x',S);
  assert.deepEqual(allowsYouTube(both,'www.youtube.com'),[]);
  assert.equal(allowsYouTube(both,'www.youtube-nocookie.com').length,2,'other YouTube domains keep following global');
  const block=key=>both.find(r=>r.action.type==='block'&&r.condition.initiatorDomains?.includes('youtube.com')&&r.condition.requestDomains?.includes(S[key][0]));
  assert(block('ads')&&block('trackers'));assert(block('ads').priority>3,'above the static lists');
  // Both on: nothing lets YouTube's requests past the static lists either.
  assert.equal(both.filter(r=>r.action.type==='allow'&&r.condition.initiatorDomains?.includes('youtube.com')&&!r.condition.excludedInitiatorDomains?.includes('youtube.com')&&!r.condition.requestDomains).length,0);
  // One switch on: the other kind keeps passing, including the static lists, below the profile's own blocking.
  const adsOnly=C.buildDynamic(C.normalize({siteProfiles:[{host:'youtube.com',settings:{...USER_PROFILE,trackers:false}}]}),'x',S);
  assert.deepEqual(allowsYouTube(adsOnly,'www.youtube.com'),[]);
  const pass=adsOnly.filter(r=>r.action.type==='allow'&&r.condition.initiatorDomains?.includes('youtube.com')&&!r.condition.excludedInitiatorDomains?.includes('youtube.com')&&!r.condition.requestDomains);
  assert.equal(pass.length,1);assert(pass[0].priority>3&&pass[0].priority<600,JSON.stringify(pass[0]));
  const adBlock=adsOnly.find(r=>r.action.type==='block'&&r.condition.initiatorDomains?.includes('youtube.com')&&r.condition.requestDomains?.includes(S.ads[0]));
  assert(adBlock&&adBlock.priority>pass[0].priority);
  assert(!adsOnly.some(r=>r.action.type==='block'&&r.condition.initiatorDomains?.includes('youtube.com')&&r.condition.requestDomains?.includes(S.trackers.find(d=>!S.ads.includes(d)))));
  // A child profile that keeps both off still gets everything allowed.
  const child=C.buildDynamic(C.normalize({siteProfiles:[{host:'youtube.com',settings:USER_PROFILE},{host:'music.youtube.com',settings:{...USER_PROFILE,ads:false,trackers:false}}]}),'x',S);
  assert(child.some(r=>r.action.type==='allow'&&r.condition.initiatorDomains?.includes('music.youtube.com')&&!r.condition.requestDomains&&r.priority>3));
  assert(!child.some(r=>r.action.type==='block'&&r.condition.initiatorDomains?.includes('music.youtube.com')));
  for(const rules of [both,adsOnly,child]){const ids=rules.map(r=>r.id);assert.equal(new Set(ids).size,ids.length);}
  assert.deepEqual(C.youtubeAdHosts(C.normalize({siteProfiles:[{host:'youtube.com',settings:USER_PROFILE},{host:'video.example',settings:{ads:true}},{host:'youtubekids.com',settings:{ads:false,trackers:true}}]})),['youtube.com']);
});

// Runs anti-adblock.js in a sandbox and reports, for each API surface it can patch, whether it changed it.
function antiAdblock(hostname,ancestors=[]){
  const layout=['offsetHeight','clientHeight','offsetWidth','clientWidth','offsetParent'];
  class FakeElement{getBoundingClientRect(){return {height:0};}getClientRects(){return [];}}
  for(const p of layout)Object.defineProperty(FakeElement.prototype,p,{configurable:true,get(){return 0;}});
  class XMLHttpRequest{open(){}send(){}}class EventTarget{addEventListener(){}}class Response{}
  const fetch=async()=>{},getComputedStyle=()=>({}),setTimeout=()=>1,setInterval=()=>1;
  // getOwnPropertyDescriptor returns a new object on every call, so keep the getter functions themselves.
  const getters=()=>layout.map(p=>Object.getOwnPropertyDescriptor(FakeElement.prototype,p).get);
  const before={getters:getters(),rect:FakeElement.prototype.getBoundingClientRect,rects:FakeElement.prototype.getClientRects,
    open:XMLHttpRequest.prototype.open,send:XMLHttpRequest.prototype.send,listen:EventTarget.prototype.addEventListener};
  const sandbox={location:{hostname,ancestorOrigins:ancestors,href:'https://'+(hostname||'about-blank')+'/'},document:{addEventListener(){},referrer:''},
    fetch,getComputedStyle,setTimeout,setInterval,HTMLElement:FakeElement,Element:FakeElement,XMLHttpRequest,EventTarget,Response,URL,Reflect,Proxy,Object,Array,String,Number,Math};
  sandbox.globalThis=sandbox;sandbox.window=sandbox;
  vm.runInNewContext(read('anti-adblock.js'),sandbox,{filename:'anti-adblock.js'});
  const after=getters();
  return {sandbox,changed:{
    fetch:sandbox.fetch!==fetch,
    xhr:XMLHttpRequest.prototype.open!==before.open||XMLHttpRequest.prototype.send!==before.send,
    addEventListener:EventTarget.prototype.addEventListener!==before.listen,
    getComputedStyle:sandbox.getComputedStyle!==getComputedStyle,
    timers:sandbox.setTimeout!==setTimeout||sandbox.setInterval!==setInterval,
    canRunAds:'canRunAds' in sandbox,adsbygoogle:'adsbygoogle' in sandbox,google_ad_status:'google_ad_status' in sandbox,
    layoutGetters:after.some((get,i)=>get!==before.getters[i]),
    rects:FakeElement.prototype.getBoundingClientRect!==before.rect||FakeElement.prototype.getClientRects!==before.rects,
  }};
}
const NOTHING_CHANGED={fetch:false,xhr:false,addEventListener:false,getComputedStyle:false,timers:false,canRunAds:false,adsbygoogle:false,google_ad_status:false,layoutGetters:false,rects:false};
const ALL_CHANGED=Object.fromEntries(Object.keys(NOTHING_CHANGED).map(key=>[key,true]));
test('the anti-adblock defuser stays out of YouTube pages, YouTube embeds and frames inside YouTube',()=>{
  for(const h of ['www.youtube.com','m.youtube.com','music.youtube.com','www.youtube-nocookie.com'])assert.deepEqual(antiAdblock(h).changed,NOTHING_CHANGED,h);
  assert.deepEqual(antiAdblock('',['https://www.youtube.com']).changed,NOTHING_CHANGED,'about:blank frame');
  assert.deepEqual(antiAdblock('googleads.g.doubleclick.net',['https://www.youtube.com']).changed,NOTHING_CHANGED,'ad frame inside YouTube');
  assert.deepEqual(antiAdblock('www.youtube.com',['https://news.example']).changed,NOTHING_CHANGED,'embed on another site');
  // Other sites keep the defuser: every surface it covers really changes there.
  for(const h of ['safelink.example','youtube.com.attacker.example']){
    const control=antiAdblock(h);assert.deepEqual(control.changed,ALL_CHANGED,h);assert.equal(control.sandbox.canRunAds,true,h);
  }
});

test('the site profile editor lets the user switch Iklan and Tracker on YouTube and warns about the YouTube warning',async()=>{
  const elements=new Map(),get=id=>{if(!elements.has(id))elements.set(id,{id,textContent:'',checked:false,disabled:false,hidden:false,value:'',addEventListener(){}});return elements.get(id);};
  const context={document:{getElementById:get},BlockAICore:C,BlockAIProfileClient:{openReloadPage:async()=>{},send:async()=>({}),draft:async()=>null},console};
  context.globalThis=context;vm.createContext(context);
  const UI=vm.runInContext(read('pages/site-profile.js')+'\nProfileUI',context,{filename:'site-profile.js'});
  UI.render(C.normalize({}),'www.youtube.com');
  assert.equal(get('site-ads').disabled,false);assert.equal(get('site-trackers').disabled,false);
  assert.equal(get('site-ads').checked,false,'following global shows the real state on YouTube');assert.equal(get('site-trackers').checked,false);
  assert.match(get('site-profile-note').textContent,/YouTube/);
  UI.render(C.normalize({siteProfiles:[{host:'youtube.com',settings:USER_PROFILE}]}),'m.youtube.com');
  assert.equal(get('site-ads').checked,true);assert.equal(get('site-trackers').checked,true);assert.equal(get('site-phishing').checked,true);
  UI.render(C.normalize({}),'news.example');
  assert.equal(get('site-ads').disabled,false);assert.equal(get('site-ads').checked,true);assert.doesNotMatch(get('site-profile-note').textContent,/YouTube/);
});

test('the YouTube player-data script is not loaded for everyone; the background registers it only on request',()=>{
  const m=JSON.parse(read('manifest.json')),files=m.content_scripts.flatMap(c=>c.js);
  assert(!files.includes('youtube-network.js'));assert(!files.includes('youtube.js'));
  assert(m.permissions.includes('scripting'));assert(/youtube-network\.js/.test(read('background.js')));
  assert(!('key' in m));
  for(const f of ['anti-adblock.js','popup-guard.js','phishing-ml-page.js','content.js'])assert(files.includes(f),f);
  for(const f of files)assert(fs.existsSync(path.join(root,f)),f);
  assert(!/BlockAIYouTube/.test(read('content.js')));
});
