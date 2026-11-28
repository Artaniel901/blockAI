'use strict';
const C=globalThis.BlockAICore,X=globalThis.BlockAIExplain;
let tab,config,pending=0,revision=0,ready=false,saveError='',armedGlobal=0,lastTitle='';
const $=id=>document.getElementById(id);
const controls=['ads','popups-setting','phishing','power','site-toggle','picker','restore-elements','diagnostics'];
for(const id of controls)$(id).disabled=true;
const fmt=n=>Number.isFinite(n)?n.toLocaleString('id-ID'):'—';
const TONE={safe:'is-ok',caution:'is-warn',danger:'is-bad',off:'is-off',neutral:'is-off'};
const ICON={safe:'shield-check',caution:'shield-alert',danger:'shield-alert',off:'shield-off',neutral:'shield'};
const STATE_WORD={on:'aktif',off:'mati',warn:'sebagian',bad:'risiko'};
async function send(value){const reply=await chrome.runtime.sendMessage(value);if(!reply?.ok)throw new Error(reply?.error||'Tidak ada respons');return reply.result;}
function setTone(el,tone){if(!el?.classList)return;for(const c of Object.values(TONE))el.classList.remove(c);el.classList.add(TONE[tone]||'is-off');}
function node(tag,text,cls){const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;}
function setLayer(name,state,detail){
  const li=document.querySelector(`#rail [data-layer="${name}"]`);if(!li)return;li.dataset.state=state;
  const lab=li.querySelector('.lab');const word=detail||STATE_WORD[state];li.title=lab.firstChild.textContent+': '+word;
  // Visible state word under the label (state must not depend on colour alone).
  let st=li.querySelector('.st');if(!st){st=node('span','','st');li.append(st);}st.textContent=word;
}
function renderExplanation(x,globalOff){
  // A global pause affects every site, so it reads as attention, not as a quiet neutral state.
  const tone=globalOff?'caution':x.tone;
  setTone($('status-plate'),tone);setTone(document.querySelector('.state-icon'),tone);
  $('state-icon').setAttribute('href','icons.svg#'+(globalOff?'shield-off':ICON[x.tone]||'shield'));
  if(lastTitle&&lastTitle!==x.title)$('status-plate').classList.add('just-changed');lastTitle=x.title;
  $('status-title').textContent=x.title;$('status-description').textContent=x.summary;
  const list=$('evidence');list.replaceChildren();
  for(const e of x.evidence){const li=node('li');li.append(node('span',e.label,'chip'),node('span',e.text));list.append(li);}
  if(!x.evidence.length)list.append(node('li','Tidak ada temuan dari mesin deteksi untuk alamat ini.'));
  $('limits').textContent=x.limits;
  $('why-hint').textContent=!x.evidence.length?'':x.tone==='danger'||x.tone==='caution'?x.evidence.length+' temuan':x.evidence.length+' catatan';
  if(x.tone==='danger'||x.tone==='caution')$('why').open=true;
}
async function refresh(){
  const current=revision;
  const [tabs,stored]=await Promise.all([chrome.tabs.query({active:true,currentWindow:true}).catch(()=>[]),chrome.storage.local.get(['settings','phishingModel','mlLearning'])]);
  if(current!==revision||pending)return;tab=tabs[0];config=C.normalize(stored.settings||{});ready=true;
  for(const id of controls)$(id).disabled=false;
  let host='';try{const u=new URL(tab.url);if(['http:','https:'].includes(u.protocol))host=u.hostname;}catch{}
  const paused=!!host&&config.excludedSites.some(d=>C.matchesHost(host,d));
  // Settings switches first: they must show stored values even if anything below fails.
  $('ads').checked=config.ads&&config.trackers;$('popups-setting').checked=config.popups;$('phishing').checked=config.phishing;
  $('features').hidden=false;document.body.setAttribute('aria-busy','false');
  $('hostname').textContent=host?shortHost(host):'Halaman internal browser';$('hostname').classList.toggle('prose',!host);$('hostname').title=host||'';
  if(host)$('hostname').setAttribute('aria-label',host);
  $('picker').hidden=paused;document.querySelector('.site-actions')?.classList.toggle('single',paused);
  $('site-toggle').disabled=!host||!config.enabled;$('picker').disabled=!host||!config.enabled||paused;$('diagnostics').disabled=!host;
  $('site-toggle').setAttribute('aria-pressed',String(paused));$('site-toggle-label').textContent=paused?'Lanjutkan di situs ini':'Jeda di situs ini';
  $('site-toggle-icon').setAttribute('href','icons.svg#'+(paused?'play':'pause'));
  $('power-label').textContent=config.enabled?'Jeda semua situs':'Aktifkan semua situs';$('power').className=config.enabled?'btn btn-sm':'btn btn-primary btn-sm';armedGlobal=0;
  $('global-state').textContent=config.enabled?'Semua situs: terlindungi':'Semua situs: dijeda';document.querySelector('.scope-bar')?.classList.toggle('is-warn',!config.enabled);$('power').classList.remove('armed');
  if(typeof ProfileUI!=='undefined')ProfileUI.render(config,host);
  $('restore-elements').disabled=!host||!config.cosmeticRules.some(r=>C.matchesHost(host,r.host));
  updateStats(current,tab?.id);
  const ML=globalThis.BlockAIPhishingML;
  let model=ML?.DEFAULT_MODEL||null;try{if(stored.phishingModel&&ML)model=ML.validate(stored.phishingModel);}catch{}
  if(model&&ML)model=ML.personalize(model,stored.mlLearning);
  const mlSite=host&&ML?ML.site(tab.url):null,mlTrusted=!!(mlSite&&model?.trusted?.has(mlSite)),mlReported=!!(mlSite&&model?.reported?.has(mlSite));
  const riskKey='risk-'+tab?.id,riskStored=host&&Number.isInteger(tab?.id)?(await Promise.resolve(chrome.storage.session?.get(riskKey)).catch(()=>null))?.[riskKey]:null;
  if(current!==revision)return;
  const risk=riskStored?.host===host?riskStored.source:null,mlHit=host&&model&&ML?ML.inspect(model,tab.url):null;
  const site=C.effectiveSettings(config,host,{risk:!!(risk||mlHit)}),mlOn=site.phishing&&site.mlPhishing;
  const link=host?C.inspectLink(tab.url,{mode:site.popupMode||config.mode,threatDomains:config.threatDomains,threatUrls:config.threatUrls},globalThis.BlockAISeed):null;
  const x=X.page({host,enabled:config.enabled,paused,auto:site.auto,link,ml:mlOn?mlHit:null,mlScore:mlOn&&host&&ML?ML.score(model,tab.url):null,threshold:model?.threshold,trusted:mlTrusted,risk,mlEnabled:mlOn});
  renderExplanation(x,!config.enabled);
  // Layer rail: what is actually running on this tab.
  const live=config.enabled&&!!host,filters=live&&!paused;
  setLayer('network',filters&&site.ads&&site.trackers?'on':filters&&(site.ads||site.trackers)?'warn':'off',filters&&(site.ads!==site.trackers)?(site.ads?'iklan saja':'tracker saja'):null);
  setLayer('cosmetic',filters&&site.cosmetic?'on':'off');
  setLayer('popups',filters&&site.popups?'on':'off',filters&&site.popups&&site.popupMode==='strict'?'ketat':null);
  setLayer('links',live&&site.phishing?(x.tone==='danger'&&!mlHit?'bad':'on'):'off');
  setLayer('ml',live&&mlOn?(mlHit?'bad':'on'):'off');
  // "mati" would read as a fault; say why the layers are not running here.
  const why=!host?'tidak ada':!config.enabled||paused?'dijeda':null;
  if(why)for(const li of document.querySelectorAll('#rail li'))if(li.dataset.state==='off')setLayer(li.dataset.layer,'off',why);
  const badge=$('site-badge');badge.hidden=true;
  const tag=(text,tone)=>{badge.hidden=false;badge.textContent=text;badge.className='badge '+tone;};
  if(paused)tag('Dijeda','is-warn');else if(site.auto==='government')tag('Pemerintah','is-info');else if(site.auto==='payment')tag('Pembayaran','is-info');else if(host&&C.profileFor(config,host))tag('Profil khusus','is-info');
  $('ml-feedback').hidden=!host||!mlSite||!config.enabled;$('ml-safe').disabled=mlTrusted;$('ml-report').disabled=mlReported;
  $('ml-safe').querySelector('span').textContent=mlTrusted?'Sudah ditandai aman':'Situs ini aman';$('ml-report').querySelector('span').textContent=mlReported?'Sudah dilaporkan':'Laporkan phishing';
  $('ml-safe').onclick=()=>run(async()=>{await send({type:'ml_feedback',url:tab.url,verdict:'safe'});await refresh();say(mlSite+' disimpan sebagai aman. Model ML ikut belajar.');});
  $('ml-report').onclick=()=>run(async()=>{await send({type:'ml_feedback',url:tab.url,verdict:'phishing'});await refresh();say(mlSite+' dilaporkan. blockAI akan memperingatkan situs ini.');});
  $('site-toggle').onclick=()=>run(async()=>{await send({type:'exclude',host,excluded:!paused});await refresh();say('Muat ulang halaman agar perubahan jaringan diterapkan.');});
  $('restore-elements').onclick=()=>run(async()=>{await send({type:'restore_elements',host});await refresh();say('Aturan elemen situs ini dihapus. Muat ulang halaman jika masih kosong.');});
}
// Long hostnames are cut in the middle, never at the end: the registrable domain is what tells a lookalike apart.
function shortHost(host){
  if(host.length<=34)return host;const labels=host.split('.');let tail=labels.pop();
  while(labels.length&&(tail.length+labels[labels.length-1].length+1)<=22)tail=labels.pop()+'.'+tail;
  if(labels.length&&tail.split('.').length<2)tail=labels.pop()+'.'+tail;
  if(tail.length>24)return host.slice(0,8)+'…'+host.slice(-23);
  const head=host.slice(0,Math.max(6,31-tail.length));return head+'…'+tail;
}
function say(text,error=false){$('feedback').textContent=text;$('feedback').classList.toggle('error',error);}
async function updateStats(current,tabId){
  try{const state=await send({type:'state',tabId});if(current!==revision||pending)return;
    for(const [id,v] of [['network',state.stats.network],['hidden',state.stats.hidden],['popups',state.stats.popups]]){$(id).textContent=fmt(v);$(id).title=Number.isFinite(v)?String(v):'Belum terbaca';}
    if(state.lastError)say(state.lastError,true);
  }catch{}
  try{const s=await send({type:'stats_summary'});const t=s.today;
    $('today').textContent=!s.enabled?'Pencatatan riwayat dimatikan':t.hidden+t.popups+t.warnings+t.blockedNav===0?'Hari ini belum ada yang dicatat':`Hari ini: ${fmt(t.hidden)} elemen · ${fmt(t.popups)} popup · ${fmt(t.warnings+t.blockedNav)} peringatan`;
  }catch{$('today').textContent='Riwayat belum tersedia';}
}
async function run(job){if(!ready)return;if(!pending)saveError='';pending++;revision++;try{say('Menyimpan…');await job();if(!saveError&&$('feedback').textContent==='Menyimpan…')say('Tersimpan.');}catch(error){saveError=error.message;say(saveError,true);}finally{pending--;if(!pending)try{await refresh();if(saveError)say(saveError,true);}catch(error){say(error.message,true);}}}
// Pausing every site takes a second click within 4 s; resuming is immediate.
$('power').onclick=()=>{
  if(config?.enabled&&Date.now()-armedGlobal>4000){armedGlobal=Date.now();$('power-label').textContent='Klik lagi: jeda semua';$('power').classList.add('armed');$('power').title='Ini menjeda perlindungan di semua situs, bukan hanya situs ini.';say('Klik sekali lagi untuk menjeda perlindungan di semua situs, bukan hanya situs ini.');setTimeout(()=>{if(Date.now()-armedGlobal>=4000&&config?.enabled){$('power-label').textContent='Jeda semua situs';$('power').classList.remove('armed');}},4100);return;}
  run(async()=>{await send({type:'patch',patch:{enabled:!config.enabled}});await refresh();});
};
for(const [id,key] of [['popups-setting','popups'],['phishing','phishing']])$(id).onchange=event=>{const enabled=event.target.checked;run(async()=>{await send({type:'patch',patch:{[key]:enabled}});});};
$('ads').onchange=event=>{const enabled=event.target.checked;run(async()=>{await send({type:'patch',patch:{ads:enabled,trackers:enabled}});});};
$('settings').onclick=()=>chrome.runtime.openOptionsPage();
$('history-link').onclick=event=>{event.preventDefault();chrome.tabs.create({url:chrome.runtime.getURL('pages/options.html#ringkasan')});};
$('picker').onclick=()=>run(async()=>{await send({type:'start_picker',tabId:tab.id});window.close();});
$('diagnostics').onclick=async()=>{try{const report=await send({type:'page_diagnostics',tabId:tab.id});const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'})),link=document.createElement('a');link.href=url;link.download='blockAI-page-report.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);say('Laporan halaman diunduh.');}catch(error){say(error.message,true);}};
$('version').textContent='v'+chrome.runtime.getManifest().version;
refresh().catch(error=>say(error.message,true));
chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&(changes.settings||changes.mlLearning)&&!pending)refresh().catch(error=>say(error.message,true));});
