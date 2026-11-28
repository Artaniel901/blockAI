import './data/seed.js';
import './data/filters.js';
import './threat-feed.js';
import './core.js';
import './phishing-ml.js';
import './data/ml-replay.js';
import './stats.js';
import './backup.js';
import './companion-link.js';
import './download-guard.js';
const C=globalThis.BlockAICore,F=globalThis.BlockAIFilters,S={...globalThis.BlockAISeed,siteCosmetic:F.siteCosmetic},Feed=globalThis.BlockAIThreatFeed;
// One version source: manifest.json. Pages read it the same way.
const WORKER_BUILD=chrome.runtime.getManifest().version+'-lite';
const pagesRoot=new URL('./',chrome.runtime.getURL(chrome.runtime.getManifest().action.default_popup)).href;
let queue=Promise.resolve();
function serial(job){const next=queue.then(job,job);queue=next.catch(()=>{});return next;}
async function settings(){const stored=await chrome.storage.local.get('settings');return C.normalize(stored.settings||{});}
async function apply(value){
  const effective=value;
  const rules=C.buildDynamic(effective,new URL('blocked.html',pagesRoot).href,S);
  for(const rule of rules.filter(r=>r.condition.regexFilter)){
    const check=await chrome.declarativeNetRequest.isRegexSupported({regex:rule.condition.regexFilter,isCaseSensitive:true});
    if(!check.isSupported)throw new Error('Salah satu URL terlalu kompleks untuk aturan browser. Tidak ada pengaturan yang disimpan.');
  }
  const previous=await chrome.declarativeNetRequest.getDynamicRules();
  await chrome.declarativeNetRequest.updateDynamicRules({removeRuleIds:previous.map(r=>r.id),addRules:rules});
  const enabled=[...(effective.enabled&&effective.ads?['ads']:[]),...(effective.enabled&&effective.trackers?['trackers']:[])];
  await chrome.declarativeNetRequest.updateEnabledRulesets({enableRulesetIds:enabled,disableRulesetIds:['ads','trackers'].filter(id=>!enabled.includes(id))});
  await chrome.storage.local.set({settings:value});
  await syncProfileTabs(effective);
  await syncYouTubeScript(effective);
  await chrome.action.setBadgeBackgroundColor({color:effective.enabled?'#20C7A6':'#768394'});
  await chrome.declarativeNetRequest.setExtensionActionOptions({displayActionCountAsBadgeText:effective.enabled});
}
// youtube-network.js removes the ad entries from YouTube's player data. It runs only on YouTube domains whose saved
// profile switches Iklan on; YouTube may then show its ad-blocker warning to Free accounts.
const YOUTUBE_SCRIPT='blockai-youtube-network';
async function syncYouTubeScript(value){
  if(!chrome.scripting)return;
  const hosts=value.enabled?C.youtubeAdHosts(value):[];
  if((await chrome.scripting.getRegisteredContentScripts({ids:[YOUTUBE_SCRIPT]})).length)await chrome.scripting.unregisterContentScripts({ids:[YOUTUBE_SCRIPT]});
  if(!hosts.length)return;
  const prefix=chrome.runtime.getManifest().action.default_popup.replace(/pages\/popup\.html$/,'');
  await chrome.scripting.registerContentScripts([{id:YOUTUBE_SCRIPT,js:[prefix+'youtube-network.js'],matches:hosts.flatMap(h=>['*://'+h+'/*','*://*.'+h+'/*']),runAt:'document_start',allFrames:true,world:'MAIN',persistAcrossSessions:true}]);
}
async function syncProfileTabs(value){
  if(!chrome.tabs.query||!chrome.declarativeNetRequest.updateSessionRules)return;
  const [tabs,old,session]=await Promise.all([chrome.tabs.query({}),chrome.declarativeNetRequest.getSessionRules(),chrome.storage.session.get(null)]);
  const risky=value.autoRisk&&Object.keys(session).some(k=>k.startsWith('risk-'));
  const rules=[];let id=700000;
  for(const tab of value.siteProfiles.length||risky?tabs:[]){let name;try{const url=new URL(tab.url);if(!['http:','https:'].includes(url.protocol))continue;name=url.hostname;}catch{continue;}
    const signals={risk:session['risk-'+tab.id]?.host===name};
    if(!value.siteProfiles.length&&!signals.risk)continue;
    for(const rule of C.networkProfileRules(value,name,S,{tabIds:[tab.id]},signals))rules.push({...rule,id:id++});
  }
  if(rules.length>4500)throw new Error('Terlalu banyak tab untuk menerapkan profil jaringan.');
  await chrome.declarativeNetRequest.updateSessionRules({removeRuleIds:old.filter(r=>r.id>=700000&&r.id<800000).map(r=>r.id),addRules:rules});
}
function trustedUI(sender){return sender.id===chrome.runtime.id&&typeof sender.url==='string'&&sender.url.startsWith(pagesRoot);}
const ML=globalThis.BlockAIPhishingML,REPLAY=globalThis.BlockAIMLReplay||[];
const Stats=globalThis.BlockAIStats,Backup=globalThis.BlockAIBackup,B=Backup.create({C,ML,Stats});
// ---- Local activity history ----------------------------------------------------------------------------
// Runs on the serial queue. Callers already inside serial() must not await it (that would wait on itself).
function activity(job){return serial(async()=>{
  const value=await settings();if(!value.activityLog)return;
  const {activityStats}=await chrome.storage.local.get('activityStats'),result=job(activityStats,Date.now());
  if(result.changed)await chrome.storage.local.set({activityStats:result.state});
});}
const countAndLog=(counts,event)=>(state,now)=>{const a=Stats.addCounts(state,now,counts);if(!event)return a;const b=Stats.addEvent(a.state,now,event);return {state:b.state,changed:a.changed||b.changed};};
const hostOf=url=>{try{return new URL(url).hostname;}catch{return null;}};
// ---- Backup, restore and undo ------------------------------------------------------------------------
async function storedKeys(){return chrome.storage.local.get(Backup.KEYS);}
async function writeRaw(snapshot){
  // Settings go through apply() so network rules always match what is stored.
  await apply(C.normalize(snapshot.settings||{}));
  const rest=Object.fromEntries(Object.entries(snapshot).filter(([k,v])=>k!=='settings'&&v!==undefined));
  const gone=Backup.KEYS.filter(k=>k!=='settings'&&snapshot[k]===undefined);
  if(Object.keys(rest).length)await chrome.storage.local.set(rest);if(gone.length)await chrome.storage.local.remove(gone);
}
async function restoreBackup(input){
  const parsed=await B.parse(input),before=await storedKeys();
  // Keep the state before this restore first, so a failure or a wrong file can be undone.
  const {backupUndo=[]}=await chrome.storage.local.get('backupUndo');
  await chrome.storage.local.set({backupUndo:[...backupUndo,{at:Date.now(),stored:before}].slice(-Backup.UNDO_LIMIT)});
  const plan=B.writes(parsed);
  try{
    await apply(plan.set.settings);
    const rest=Object.fromEntries(Object.entries(plan.set).filter(([k])=>k!=='settings'));
    if(Object.keys(rest).length)await chrome.storage.local.set(rest);if(plan.remove.length)await chrome.storage.local.remove(plan.remove);
    const check=B.verify(await storedKeys(),plan);if(!check.ok)throw new Error('Data yang tersimpan tidak sama dengan isi cadangan.');
    return {verified:true,kind:parsed.kind,parts:check.parts,digestOk:parsed.digestOk,undo:backupUndo.length+1>Backup.UNDO_LIMIT?Backup.UNDO_LIMIT:backupUndo.length+1};
  }catch(error){
    try{await writeRaw(before);}catch{}
    throw new Error('Pemulihan dibatalkan dan data sebelumnya dikembalikan. '+error.message);
  }
}
async function baseModel(){const {phishingModel}=await chrome.storage.local.get('phishingModel');try{if(phishingModel)return ML.validate(phishingModel);}catch{}return ML.DEFAULT_MODEL;}
async function learning(){return ML.cleanState((await chrome.storage.local.get('mlLearning')).mlLearning);}
function webUrl(value){try{const u=new URL(String(value));return ['http:','https:'].includes(u.protocol)&&u.href.length<=8192?u.href:null;}catch{return null;}}
async function siteKey(name){const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('blockai-visit:'+name)));return [...bytes.slice(0,8)].map(b=>b.toString(16).padStart(2,'0')).join('');}
// All learning writes go through serial(); the state lives in chrome.storage.local and survives restarts/updates.
function mlEvent(url,verdict,extra={}){return serial(async()=>{
  const base=await baseModel(),state=await learning(),result=ML.feedback(base,state,url,verdict,{replay:REPLAY,...extra});
  if(result.changed)await chrome.storage.local.set({mlLearning:result.state});
  return {trusted:!!result.trusted,site:ML.site(url),updates:result.state.updates};
});}
async function mlStatus(){const s=await learning(),base=await baseModel();return {updates:s.updates,trusted:s.trusted,reported:s.reported,personalized:s.base===ML.modelId(base),bundledAllow:(base.allow||[]).length,bundledDeny:(base.deny||[]).length};}
function senderHost(sender){try{let u=new URL(sender.url);if(!['http:','https:'].includes(u.protocol)&&sender.origin)u=new URL(sender.origin);return ['http:','https:'].includes(u.protocol)?u.hostname:null;}catch{return null;}}
async function counters(tabId){const key='tab-'+tabId;return (await chrome.storage.session.get(key))[key]||{documents:{}};}
async function tabHost(tabId){try{const tab=await chrome.tabs.get(tabId);const u=new URL(tab.url);return ['http:','https:'].includes(u.protocol)?u.hostname:null;}catch{return null;}}
// Risk is bound to the tab and the hostname it was detected on; navigating elsewhere drops it.
async function riskSignals(tabId){if(!Number.isInteger(tabId))return {};const key='risk-'+tabId,stored=(await chrome.storage.session.get(key))[key];if(!stored)return {};return {risk:stored.host===await tabHost(tabId),source:stored.source};}
async function record(sender,message){
  if(!sender.tab||!senderHost(sender))throw new Error('Pengirim halaman tidak valid.');
  const id=sender.documentId||'frame-'+sender.frameId;const key='tab-'+sender.tab.id;
  const value=await counters(sender.tab.id);
  if(sender.frameId===0&&value.root!==id){value.documents={};value.root=id;}
  // Content scripts report running totals per document. Only the increase since the last report is added to
  // the daily history, so repeated reports from the same document are never counted twice.
  const before=value.documents[id]||{hidden:0,popups:0};
  value.documents[id]={hidden:Math.max(0,Math.min(10000,Number(message.hidden)||0)),popups:Math.max(0,Math.min(10000,Number(message.popups)||0)),playerAds:Math.max(0,Math.min(10000,Number(message.playerAds)||0)),playerFilter:message.playerFilter===true,jwplayer:message.jwplayer===true,host:senderHost(sender)};
  const entries=Object.entries(value.documents);if(entries.length>64)value.documents=Object.fromEntries(entries.slice(-64));
  await chrome.storage.session.set({[key]:value});
  const now=value.documents[id]||{hidden:0,popups:0},delta={hidden:now.hidden-before.hidden,popups:now.popups-before.popups};
  if(delta.hidden>0||delta.popups>0)activity(countAndLog(delta)).catch(()=>{});
  return {};
}
// ---- Automatic threat list ----------------------------------------------------------------------------
let feedCache=null;
// A protected host can be neither listed nor covered by a listed parent domain.
const feedProtected=name=>C.isEssentialSite(name)||S.brands.some(b=>b.hosts.some(h=>C.matchesHost(name,h)||C.matchesHost(h,name)));
if(chrome.storage.onChanged)chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&changes.threatFeedData)feedCache=null;});
async function feedSet(){if(!feedCache){const {threatFeedData}=await chrome.storage.local.get('threatFeedData');feedCache=new Set(threatFeedData?threatFeedData.split(' '):[]);}return feedCache;}
async function refreshFeed(){
  const value=await settings();if(!value.threatFeed)return;
  try{
    const domains=new Set();
    for(const url of Feed.SOURCES){
      const reply=await fetch(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(60000)});
      if(!reply.ok)throw new Error('HTTP '+reply.status);
      for(const name of Feed.parse(await reply.text(),feedProtected))domains.add(name);
    }
    if(!Feed.plausible([...domains]))throw new Error('Daftar yang diunduh tidak wajar; daftar lama dipertahankan.');
    await chrome.storage.local.set({threatFeedData:[...domains].join(' '),threatFeedMeta:{count:domains.size,updatedAt:Date.now(),error:null}});
    feedCache=domains;
  }catch(error){
    const {threatFeedMeta}=await chrome.storage.local.get('threatFeedMeta');
    await chrome.storage.local.set({threatFeedMeta:{count:threatFeedMeta?.count||0,updatedAt:threatFeedMeta?.updatedAt||null,error:error.message}});
  }
}
async function checkFeed(tabId,value){
  const url=webUrl(value);if(!url)return;
  const current=await settings();if(!current.enabled||!current.phishing||!current.threatFeed)return;
  const name=new URL(url).hostname.toLowerCase().replace(/[.]+$/,'');
  if(feedProtected(name)||current.excludedSites.some(d=>C.matchesHost(name,d)))return;
  if(!Feed.matches(await feedSet(),name))return;
  // Only the extension's own blocked page can exempt a site. A click in the in-page warning cannot: it sits in page DOM.
  const {feedTrusted=[]}=await chrome.storage.local.get('feedTrusted');if(feedTrusted.includes(ML.site(url)))return;
  const {feedBypass=[]}=await chrome.storage.session.get('feedBypass');if(feedBypass.includes(name))return;
  await chrome.storage.session.set({['feed-'+tabId]:{url}});
  await chrome.tabs.update(tabId,{url:new URL('blocked.html?feed=1',pagesRoot).href});
  activity(countAndLog({blockedNav:1},{kind:'blocked_nav',source:'threat_feed',host:name,reasons:['Domain ada di daftar ancaman publik yang diperbarui otomatis.']})).catch(()=>{});
}
async function handle(message,sender){
  if(!message||typeof message.type!=='string')throw new Error('Pesan tidak valid.');
  if(message.type==='page_policy'){
    const name=senderHost(sender);if(!name)throw new Error('Halaman tidak didukung.');const value=await settings();return C.pagePolicy(value,name,S,name,await riskSignals(sender.tab?.id));
  }
  if(message.type==='site_selectors'){const name=senderHost(sender);if(!name)throw new Error('Halaman tidak didukung.');return C.siteSelectors(S,name,senderHost({url:sender.tab?.url})||name,await settings());}
  if(message.type==='page_signals'){if(!sender.tab||!senderHost(sender))throw new Error('Pengirim halaman tidak valid.');return riskSignals(sender.tab.id);}
  // A page can only make its own tab stricter; it cannot relax any protection.
  if(message.type==='page_risk')return serial(async()=>{
    const name=senderHost(sender);if(!sender.tab||sender.frameId!==0||!name)throw new Error('Pengirim halaman tidak valid.');
    if(!['rules','threat','ml'].includes(message.source))throw new Error('Sumber risiko tidak valid.');
    const value=await settings();if(!value.enabled||!value.autoRisk||C.isEssentialSite(name))return {applied:false};
    await chrome.storage.session.set({['risk-'+sender.tab.id]:{host:name,source:message.source,at:Date.now()}});
    await syncProfileTabs(value);
    const why={threat:'Alamat halaman ada di daftar ancaman yang Anda impor.',rules:'Aturan Link Guard menemukan indikator kuat pada alamat halaman.',ml:'Model ML lokal menilai pola nama domain mirip phishing.'};
    activity(countAndLog({riskyPages:1},{kind:'page_risk',source:message.source==='threat'?'threat_list':message.source,host:name,reasons:[why[message.source]]})).catch(()=>{});
    return {applied:true};
  });
  if(message.type==='warning_shown'){
    if(!sender.tab||!senderHost(sender))throw new Error('Pengirim halaman tidak valid.');
    const url=webUrl(message.url),target=url&&hostOf(url);if(!target)return {};
    const source=message.source==='shortlink'?'shortlink':message.level==='blocked'?'threat_list':message.malware?'malware':message.reported?'reported':message.source==='ml'?'ml':'rules';
    await activity(countAndLog({warnings:1},{kind:message.malware?'download_warning':'link_warning',source,host:target,reasons:Array.isArray(message.reasons)?message.reasons:[]}));
    return {};
  }
  if(message.type==='counters')return serial(()=>record(sender,message));
  if(message.type==='ml_visit'){
    // Uses the browser-reported frame URL, never a page-supplied one; only top frames count as a visit.
    const url=webUrl(sender.url),name=url&&ML.site(url);if(!sender.tab||sender.frameId!==0||!name)return {};
    const value=await settings();if(!value.enabled||!value.mlPhishing)return {};
    return mlEvent(url,'visit',{day:Math.floor(Date.now()/86400000),visitKey:await siteKey(name)});
  }
  if(message.type==='ml_feedback'&&(sender.tab||trustedUI(sender))){
    const url=webUrl(message.url);if(!url)throw new Error('URL tidak valid.');
    const verdict=String(message.verdict);if(!['safe','phishing','continue','leave','threat'].includes(verdict))throw new Error('Jenis umpan balik tidak valid.');
    // Only the extension UI or a trusted click inside the warning dialog can send these; threat hits are re-verified here.
    if(verdict==='threat'){const value=await settings();if(C.inspectLink(url,{threatDomains:value.threatDomains,threatUrls:value.threatUrls},S).level!=='blocked')return {};}
    return mlEvent(url,verdict);
  }
  if(message.type==='save_element')return serial(async()=>{
    if(!sender.tab||sender.frameId!==0||!senderHost(sender))throw new Error('Pengirim tidak valid.');
    const key='picker-'+sender.tab.id,token=(await chrome.storage.session.get(key))[key];
    if(!token||token.value!==message.token||token.expires<Date.now())throw new Error('Pemilih elemen tidak lagi aktif.');
    const value=await settings();value.cosmeticRules.push({host:senderHost(sender),selector:message.selector});
    const normalized=C.normalize(value);await apply(normalized);await chrome.storage.session.remove(key);return {};
  });
  if(!trustedUI(sender))throw new Error('Perintah ini hanya tersedia dari panel blockAI.');
  if(message.type==='ml_status')return mlStatus();
  if(message.type==='stats_summary')return serial(async()=>{const value=await settings(),{activityStats}=await chrome.storage.local.get('activityStats');return {enabled:value.activityLog,...Stats.summary(activityStats,Date.now())};});
  if(message.type==='stats_clear')return serial(async()=>{await chrome.storage.local.remove('activityStats');return {};});
  // The browser redirected a listed address to blocked.html. The page never learns the original URL.
  if(message.type==='blocked_view'){if(sender.frameId!==0||!sender.tab)return {};await activity(countAndLog({blockedNav:1},{kind:'blocked_nav',source:'threat_list',host:null,reasons:['Alamat cocok dengan daftar ancaman yang Anda impor.']}));return {};}
  if(message.type==='companion_status'){if(message.retry)globalThis.BlockAICompanionLink?.connect(true);return globalThis.BlockAICompanionLink?globalThis.BlockAICompanionLink.status():{status:'unsupported'};}
  if(message.type==='identity'){
    let installType=null;try{installType=(await chrome.management?.getSelf?.())?.installType||null;}catch{}
    const {backupUndo=[]}=await chrome.storage.local.get('backupUndo');
    return {id:chrome.runtime.id,version:chrome.runtime.getManifest().version,installType,undo:backupUndo.map(u=>({at:u.at})).reverse()};
  }
  if(message.type==='backup_export')return B.build(await storedKeys(),{extensionId:chrome.runtime.id,version:chrome.runtime.getManifest().version,includeActivity:message.includeActivity!==false});
  if(message.type==='backup_preview'){const parsed=await B.parse(message.data);return {kind:parsed.kind,digestOk:parsed.digestOk,source:parsed.source,createdAt:parsed.createdAt,incoming:B.counts(parsed.data),current:B.counts(B.collect(await storedKeys()))};}
  if(message.type==='backup_restore')return serial(()=>restoreBackup(message.data));
  if(message.type==='backup_undo')return serial(async()=>{
    const {backupUndo=[]}=await chrome.storage.local.get('backupUndo'),last=backupUndo.at(-1);if(!last)throw new Error('Tidak ada pemulihan yang bisa dibatalkan.');
    await writeRaw(last.stored);await chrome.storage.local.set({backupUndo:backupUndo.slice(0,-1)});return {at:last.at,left:backupUndo.length-1};
  });
  if(message.type==='ml_export')return ML.exportFeedback(await learning());
  if(message.type==='ml_import')return serial(async()=>{const next=ML.importFeedback(await learning(),message.data);await chrome.storage.local.set({mlLearning:next});return mlStatus();});
  if(message.type==='ml_forget')return serial(async()=>{const s=await learning(),name=String(message.site||'');s.trusted=s.trusted.filter(v=>v!==name);s.reported=s.reported.filter(v=>v!==name);await chrome.storage.local.set({mlLearning:s});return mlStatus();});
  if(message.type==='ml_reset')return serial(async()=>{await chrome.storage.local.set({mlLearning:ML.freshState()});return mlStatus();});
  if(message.type==='site_profile'||message.type==='site_profile_delete')return serial(async()=>{
    const name=C.siteScope(message.host),current=await settings();const next={...current,siteProfiles:current.siteProfiles.filter(p=>p.host!==name),sitePopups:current.sitePopups.filter(p=>C.siteScope(p.host)!==name)};
    if(message.type==='site_profile')next.siteProfiles.push({host:name,settings:C.profileSettings(message.settings)});
    try{await apply(C.normalize(next));}catch(error){try{await apply(current);}catch{}throw error;}
    return {settings:await settings()};
  });
  if(message.type==='site_popup')return serial(async()=>{
    const name=C.host(message.host);if(!['default','block','allow'].includes(message.choice))throw new Error('Pilihan popup tidak valid.');
    const current=await settings();current.sitePopups=current.sitePopups.filter(r=>r.host!==name);
    if(message.choice!=='default')current.sitePopups.push({host:name,block:message.choice==='block'});
    await apply(C.normalize(current));return {};
  });
  if((message.type==='threat_pending'||message.type==='threat_bypass'||message.type==='threat_trust')&&sender.frameId!==0)throw new Error('Halaman blokir tidak boleh dibingkai.');
  if(message.type==='threat_pending'){const key='feed-'+sender.tab?.id;return (await chrome.storage.session.get(key))[key]||{};}
  if(message.type==='threat_trust')return serial(async()=>{const key='feed-'+sender.tab?.id,url=(await chrome.storage.session.get(key))[key]?.url;if(!url)throw new Error('Tidak ada situs yang sedang diblokir pada tab ini.');const {feedTrusted=[]}=await chrome.storage.local.get('feedTrusted');await chrome.storage.local.set({feedTrusted:[...new Set([...feedTrusted,ML.site(url)])].slice(-1000)});return {};});
  if(message.type==='threat_bypass')return serial(async()=>{const key='feed-'+sender.tab?.id,url=(await chrome.storage.session.get(key))[key]?.url;if(!url)throw new Error('Tidak ada situs yang sedang diblokir pada tab ini.');const name=new URL(url).hostname.toLowerCase().replace(/[.]+$/,''),{feedBypass=[]}=await chrome.storage.session.get('feedBypass');await chrome.storage.session.set({feedBypass:[...new Set([...feedBypass,name])].slice(-200)});await chrome.storage.session.remove(key);return {};});
  if(message.type==='page_diagnostics'){
    if(!Number.isInteger(message.tabId))throw new Error('Tab tidak valid.');
    const page=await chrome.tabs.sendMessage(message.tabId,{type:'page_diagnostics'},{frameId:0});if(!page?.ok)throw new Error('Muat ulang halaman situs terlebih dahulu.');
    const count=await counters(message.tabId);return {version:chrome.runtime.getManifest().version,page:page.result,frames:Object.values(count.documents).map(d=>({host:d.host,playerFilter:!!d.playerFilter,jwplayer:!!d.jwplayer,playerAds:d.playerAds||0})),scope:'Observasi lokal; angka filter bukan bukti semua iklan terblokir. Tidak menyertakan cookie atau query URL.'};
  }
  if(message.type==='restore_elements')return serial(async()=>{const current=await settings(),name=C.host(message.host);current.cosmeticRules=current.cosmeticRules.filter(r=>!C.matchesHost(name,r.host));await apply(current);return {};});
  if(message.type==='state'){
    const value=await settings();const tabId=message.tabId;let stats={hidden:0,popups:0,network:null};
    if(Number.isInteger(tabId)&&tabId>=0){const count=await counters(tabId);for(const d of Object.values(count.documents)){stats.hidden+=d.hidden;stats.popups+=d.popups;}
      try{const matched=await chrome.declarativeNetRequest.getMatchedRules({tabId});stats.network=matched.rulesMatchedInfo.filter(x=>['ads','trackers'].includes(x.rule.rulesetId)||x.rule.ruleId>=200000).length;}catch{}
    }
    return {settings:value,stats,workerVersion:WORKER_BUILD,profileProtocol:1,threatFeed:(await chrome.storage.local.get('threatFeedMeta')).threatFeedMeta||null,ruleCount:F.meta.networkRules+value.customAds.length+value.threatDomains.length+value.threatUrls.length,lastError:(await chrome.storage.local.get('lastError')).lastError||null};
  }
  if(message.type==='patch')return serial(async()=>{const current=await settings();const next=C.normalize({...current,...message.patch});try{await apply(next);}catch(error){try{await apply(current);}catch{}throw error;}if(next.threatFeed&&!current.threatFeed)refreshFeed().catch(()=>{});return {settings:next};});
  if(message.type==='exclude')return serial(async()=>{const current=await settings(),name=C.host(message.host);current.excludedSites=message.excluded?[...current.excludedSites,name]:current.excludedSites.filter(d=>!C.matchesHost(name,d));await apply(C.normalize(current));return {};});
  if(message.type==='start_picker'){
    if(!Number.isInteger(message.tabId))throw new Error('Tab tidak valid.');
    const token=crypto.randomUUID();await chrome.storage.session.set({['picker-'+message.tabId]:{value:token,expires:Date.now()+120000}});
    try{const reply=await chrome.tabs.sendMessage(message.tabId,{type:'picker',token},{frameId:0});if(!reply?.ok)throw new Error(reply?.error||'Pemilih elemen tidak merespons.');}catch(error){await chrome.storage.session.remove('picker-'+message.tabId);throw error;}return {};
  }
  // ---- 0.16.0: home and check pages (panel only) ----
  if(message.type==='security_state'){
    const link=globalThis.BlockAICompanionLink;if(!link)return {status:'unsupported',result:{ok:false,reason:'unavailable'}};
    const status=await link.status(),result=status.status==='connected'?await link.securityState():{ok:false,reason:'unavailable'};
    if(result.ok)await chrome.storage.session.set({securityCache:{at:Date.now(),data:result.data}});
    const {securityCache=null}=await chrome.storage.session.get('securityCache');
    return {status:status.status,linked:!!status.linked,result,cached:securityCache};
  }
  if(message.type==='downloads_list')return downloadList();
  if(message.type==='downloads_clear'){await dlSerial(()=>chrome.storage.session.remove(DL_KEY));return [];}
  if(message.type==='download_inspect')return inspectDownload(message.id);
  if(message.type==='reset')return serial(async()=>{await apply(C.normalize({}));return {};});
  throw Object.assign(new Error('Perintah tidak dikenal.'),{code:'UNKNOWN_COMMAND'});
}
chrome.runtime.onMessage.addListener((message,sender,respond)=>{handle(message,sender).then(result=>respond({ok:true,result})).catch(error=>respond({ok:false,error:error.message,code:error.code||'REQUEST_FAILED',workerVersion:WORKER_BUILD}));return true;});
const bootstrap=details=>serial(async()=>{try{
  // Interface language (0.16.0): a fresh install starts in English like the Android app; any existing install stays Indonesian.
  if(!(await chrome.storage.local.get('uiLang')).uiLang)await chrome.storage.local.set({uiLang:details?.reason==='install'?'en':'in'});
  let value=await settings();const stored=await chrome.storage.local.get(['activationRepairV6','strictIdlixV7','bundledMlV12']);
  const addIdlix=details?.reason==='update'&&/^0\.[1-6]\./.test(details.previousVersion||'')&&!stored.strictIdlixV7;
  if(addIdlix&&!value.strictPopupSites.includes('idlixku.com'))value=C.normalize({...value,strictPopupSites:[...value.strictPopupSites,'idlixku.com']});
  if(!stored.bundledMlV12){value=C.normalize({...value,mlPhishing:true,autoGov:true,autoRisk:true});await chrome.storage.local.set({bundledMlV12:true});}
  // Recover disabled values left by pre-0.6 activation bugs exactly once on upgrade.
  if(details?.reason==='update'&&/^0\.[1-5]\./.test(details.previousVersion||'')&&!stored.activationRepairV6){
    value=C.normalize({...value,enabled:true,ads:true,trackers:true,popups:true,phishing:true});
    await apply(value);await chrome.storage.local.set({activationRepairV6:true});
  }else await apply(value);
  if(addIdlix)await chrome.storage.local.set({strictIdlixV7:true});
  await chrome.storage.local.remove('lastError');
}catch(error){await chrome.storage.local.set({lastError:error.message});}});
const startFeed=async()=>{if(!chrome.alarms)return;await chrome.alarms.create('threat-feed',{delayInMinutes:Feed.PERIOD_MINUTES,periodInMinutes:Feed.PERIOD_MINUTES});const {threatFeedMeta}=await chrome.storage.local.get('threatFeedMeta');if(!threatFeedMeta?.updatedAt||Date.now()-threatFeedMeta.updatedAt>Feed.PERIOD_MINUTES*60000)await refreshFeed();};
// Optional Windows Companion link: status only, never page data.
const companionState=async()=>{const value=await settings(),{threatFeedMeta}=await chrome.storage.local.get('threatFeedMeta');return {enabled:value.enabled,ads:value.ads,trackers:value.trackers,feedCount:threatFeedMeta?.count||0,feedError:!!threatFeedMeta?.error};};
globalThis.BlockAICompanionLink?.start(companionState);
// ---- Downloads (0.16.0): classified and remembered for this browser session only; a file is never opened, shown or accepted ----
const Guard=globalThis.BlockAIDownloadGuard,DL_KEY='downloadChecks',DL_MAX=20;
let dlQueue=Promise.resolve();
function dlSerial(job){const next=dlQueue.then(job,job);dlQueue=next.catch(()=>{});return next;}
async function downloadList(){const v=await chrome.storage.session.get(DL_KEY);return Array.isArray(v[DL_KEY])?v[DL_KEY]:[];}
async function searchDownload(id){if(!chrome.downloads?.search||!Number.isInteger(id))return null;const [item]=await chrome.downloads.search({id});return item||null;}
async function recordDownload(id){
  const value=await settings();if(!Guard||!value.enabled||!value.phishing)return;
  const item=await searchDownload(id);if(!item)return;
  const result=Guard.assess(item,{C,ML,seed:S,config:value,feed:await feedSet(),Feed});
  const list=await downloadList(),old=list.find(e=>e.id===id);
  const entry={id,name:result.name,host:result.host,at:old?.at||Date.now(),verdict:result.verdict,codes:result.codes,state:item.state,companion:old?.companion||null};
  await chrome.storage.session.set({[DL_KEY]:[entry,...list.filter(e=>e.id!==id)].slice(0,DL_MAX)});
  if(item.state==='complete'&&!entry.companion)askCompanion(id).catch(()=>{});
}
// Asks the Companion (when connected) to inspect the finished file. The path stays on this computer.
async function askCompanion(id){
  const link=globalThis.BlockAICompanionLink;if(!link)return;
  const set=companion=>dlSerial(async()=>{const list=await downloadList(),e=list.find(x=>x.id===id);if(!e)return;e.companion=companion;await chrome.storage.session.set({[DL_KEY]:list});});
  const status=await link.status();
  if(status.status!=='connected'){await set({state:'unavailable'});return;}
  const item=await searchDownload(id);if(!item||item.state!=='complete'||!item.filename||item.exists===false){await set({state:'unavailable'});return;}
  await set({state:'checking'});
  const r=await link.inspectFile(item.filename);
  await set(r.ok?{state:'done',verdict:r.data.verdict,reasons:r.data.reasons}:{state:r.reason==='unsupported'?'unsupported':'unavailable'});
}
async function inspectDownload(id){
  await dlSerial(async()=>{const list=await downloadList();await chrome.storage.session.set({[DL_KEY]:list.map(e=>e.id===id?{...e,companion:null}:e)});});
  await askCompanion(id);return downloadList();
}
if(chrome.downloads?.onCreated)chrome.downloads.onCreated.addListener(item=>{dlSerial(()=>recordDownload(item.id)).catch(()=>{});});
if(chrome.downloads?.onChanged)chrome.downloads.onChanged.addListener(delta=>{if(delta.filename||delta.danger||delta.state||delta.url)dlSerial(()=>recordDownload(delta.id)).catch(()=>{});});
const start=details=>{startFeed().catch(()=>{});return bootstrap(details);};
chrome.runtime.onInstalled.addListener(start);chrome.runtime.onStartup.addListener(start);
if(chrome.alarms)chrome.alarms.onAlarm.addListener(alarm=>{if(alarm.name==='threat-feed')refreshFeed().catch(()=>{});});
chrome.tabs.onRemoved.addListener(id=>{chrome.storage.session.remove(['tab-'+id,'picker-'+id,'risk-'+id,'feed-'+id]).catch(()=>{});});
if(chrome.tabs.onUpdated)chrome.tabs.onUpdated.addListener((id,change)=>{if(change.url)checkFeed(id,change.url).catch(error=>chrome.storage.local.set({lastError:error.message}));if(change.url)serial(async()=>syncProfileTabs(await settings())).catch(error=>chrome.storage.local.set({lastError:error.message}));});
