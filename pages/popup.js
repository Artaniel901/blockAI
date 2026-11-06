'use strict';
const C=globalThis.BlockAICore;
let tab,config,pending=0,revision=0,ready=false,saveError='';
const $=id=>document.getElementById(id);
const controls=['ads','popups-setting','phishing','power','site-toggle','picker','restore-elements','diagnostics'];
for(const id of controls)$(id).disabled=true;
async function send(value){const reply=await chrome.runtime.sendMessage(value);if(!reply?.ok)throw new Error(reply?.error||'Tidak ada respons');return reply.result;}
async function refresh(){
  const current=revision;
  const [tabs,stored]=await Promise.all([chrome.tabs.query({active:true,currentWindow:true}).catch(()=>[]),chrome.storage.local.get(['settings','licenseAccess','phishingModel','mlLearning'])]);
  if(current!==revision||pending)return;tab=tabs[0];config=C.normalize(stored.settings||{});ready=true;
  for(const id of controls)$(id).disabled=false;
  let host='';try{const u=new URL(tab.url);if(['http:','https:'].includes(u.protocol))host=u.hostname;}catch{}
  $('hostname').textContent=host||'Halaman internal browser';$('site-toggle').disabled=!host;$('picker').disabled=!host||!config.enabled;
  $('diagnostics').disabled=!host;
  const paused=host&&config.excludedSites.some(d=>C.matchesHost(host,d));$('site-toggle').textContent=paused?'Dijeda':'Aktif';$('site-toggle').classList.toggle('off',!!paused);
  if(typeof ProfileUI!=='undefined')ProfileUI.render(config,host);
  const ML=globalThis.BlockAIPhishingML;
  let activeModel=ML?.DEFAULT_MODEL||null;try{if(stored.phishingModel&&ML)activeModel=ML.validate(stored.phishingModel);}catch{}
  if(activeModel&&ML)activeModel=ML.personalize(activeModel,stored.mlLearning);
  const mlSite=host&&ML?ML.site(tab.url):null,mlTrusted=!!(mlSite&&activeModel?.trusted?.has(mlSite)),mlReported=!!(mlSite&&activeModel?.reported?.has(mlSite));
  const mlScore=host&&activeModel&&ML?ML.score(activeModel,tab.url):null;
  const mlFlagged=!!(host&&activeModel&&ML&&ML.inspect(activeModel,tab.url));
  const riskKey='risk-'+tab?.id,riskStored=host&&Number.isInteger(tab?.id)?(await Promise.resolve(chrome.storage.session?.get(riskKey)).catch(()=>null))?.[riskKey]:null;
  if(current!==revision)return;
  const siteValue=C.effectiveSettings(config,host,{risk:riskStored?.host===host||mlFlagged});
  const mlPct=mlScore!==null?`${(mlScore*100).toFixed(1)}%`:'—';
  if($('ml-verdict')){
    if(!host){$('ml-verdict').textContent='Tidak berlaku di halaman internal';$('ml-score-detail').textContent='Buka situs HTTP/HTTPS untuk melihat skor ML.';$('ml-badge').textContent='IDLE';$('ml-badge').classList.toggle('off',true);}
    else if(!config.enabled||!siteValue.phishing||!siteValue.mlPhishing){$('ml-verdict').textContent='ML Phishing dinonaktifkan';$('ml-score-detail').textContent='Aktifkan ML phishing pada profil situs atau pengaturan.';$('ml-badge').textContent='NONAKTIF';$('ml-badge').classList.toggle('off',true);}
    else if(siteValue.auto==='government'){$('ml-verdict').textContent='Situs Pemerintah Resmi';$('ml-score-detail').textContent=`Skor risiko URL: ${mlPct} · Popup & elemen penting diizinkan otomatis`;$('ml-badge').textContent='PEMERINTAH';$('ml-badge').classList.toggle('off',false);}
    else if(siteValue.auto==='payment'){$('ml-verdict').textContent='Gateway Pembayaran Resmi';$('ml-score-detail').textContent=`Skor risiko URL: ${mlPct} · Transaksi & form pembayaran diizinkan otomatis`;$('ml-badge').textContent='PEMBAYARAN';$('ml-badge').classList.toggle('off',false);}
    else if(mlFlagged||siteValue.auto==='risk'){$('ml-verdict').textContent='Terdeteksi Berisiko / Phishing!';$('ml-score-detail').textContent=`Skor ML: ${mlPct} · Blokir iklan & popup ketat aktif`;$('ml-badge').textContent='BERISIKO';$('ml-badge').classList.toggle('off',true);}
    else if(mlTrusted){$('ml-verdict').textContent='Ditandai aman oleh Anda';$('ml-score-detail').textContent=`Tersimpan di memori ML blockAI (${mlSite}) · tidak diperingatkan lagi`;$('ml-badge').textContent='DIPERCAYA';$('ml-badge').classList.toggle('off',false);}
    else{$('ml-verdict').textContent='URL Aman menurut Model ML';$('ml-score-detail').textContent=`Skor risiko ML: ${mlPct} (ambang peringatan ${Math.round((activeModel?.threshold||0.5)*100)}%)`;$('ml-badge').textContent='AMAN';$('ml-badge').classList.toggle('off',false);}
  }
  if($('ml-feedback')){
    $('ml-feedback').hidden=!host||!mlSite||!config.enabled;$('ml-safe').disabled=mlTrusted;$('ml-report').disabled=mlReported;
    $('ml-safe').textContent=mlTrusted?'✓ Sudah ditandai aman':'✓ Situs ini aman';$('ml-report').textContent=mlReported?'⚑ Sudah dilaporkan':'⚑ Laporkan phishing';
    $('ml-safe').onclick=()=>run(async()=>{await send({type:'ml_feedback',url:tab.url,verdict:'safe'});await refresh();$('feedback').textContent=mlSite+' disimpan sebagai aman; model ML ikut belajar.';});
    $('ml-report').onclick=()=>run(async()=>{await send({type:'ml_feedback',url:tab.url,verdict:'phishing'});await refresh();$('feedback').textContent=mlSite+' dilaporkan; blockAI akan memperingatkan situs ini.';});
  }
  $('power').textContent=config.enabled?'Jeda perlindungan':'Aktifkan perlindungan';$('orb').textContent=config.enabled?'✓':'Ⅱ';$('orb').classList.toggle('paused',!config.enabled);
  $('status-title').textContent=config.enabled?'Perlindungan aktif':'Perlindungan dijeda';$('status-description').textContent=config.enabled?'Lebih tenang di setiap halaman.':'Aktifkan kembali saat Anda siap.';
  if(globalThis.BlockAICommerceConfig?.enabled&&(!stored.licenseAccess?.allowed||stored.licenseAccess.expiresAt<=Date.now())){$('status-title').textContent='Lisensi diperlukan';$('status-description').textContent='Lihat trial dan aktivasi lisensi pada panel ini.';$('orb').classList.toggle('paused',true);}
  if(config.enabled&&siteValue.popups&&!paused&&siteValue.popupMode==='strict')$('status-description').textContent='Popup ketat aktif pada situs ini.';
  if(config.enabled&&!paused&&siteValue.auto==='risk')$('status-description').textContent='Situs terdeteksi berisiko: iklan, tracker, dan popup diblokir ketat.';
  if(config.enabled&&!paused&&siteValue.auto==='government')$('status-description').textContent='Situs pemerintah: pemblokir popup dan elemen dimatikan otomatis agar layanan tetap berfungsi.';
  if(config.enabled&&!paused&&siteValue.auto==='payment')$('status-description').textContent='Gateway pembayaran: pemblokir popup dan elemen dimatikan otomatis agar transaksi tidak terganggu.';
  $('ads').checked=config.ads&&config.trackers;$('popups-setting').checked=config.popups;$('phishing').checked=config.phishing;
  $('features').hidden=false;document.body.setAttribute('aria-busy','false');
  // Statistics must never delay or replace the stored protection settings.
  updateStats(current,tab?.id);
  $('site-toggle').onclick=()=>run(async()=>{await send({type:'exclude',host,excluded:!paused});await refresh();$('feedback').textContent='Muat ulang halaman agar semua perubahan jaringan diterapkan.';});
  $('picker').disabled||=!!paused;
  $('restore-elements').disabled=!host||!config.cosmeticRules.some(r=>C.matchesHost(host,r.host));
  $('restore-elements').onclick=()=>run(async()=>{await send({type:'restore_elements',host});await refresh();$('feedback').textContent='Aturan elemen situs ini dihapus. Muat ulang halaman jika masih kosong.';});
}
async function updateStats(current,tabId){try{const state=await send({type:'state',tabId});if(current!==revision||pending)return;$('network').textContent=state.stats.network??'—';$('hidden').textContent=state.stats.hidden;$('popups').textContent=state.stats.popups;if(state.lastError)$('feedback').textContent=state.lastError;}catch{}}
async function run(job){if(!ready)return;if(!pending)saveError='';pending++;revision++;try{$('feedback').textContent='Menyimpan…';await job();if(!saveError)$('feedback').textContent='Tersimpan.';}catch(error){saveError=error.message;$('feedback').textContent=saveError;}finally{pending--;if(!pending)try{await refresh();if(saveError)$('feedback').textContent=saveError;}catch(error){$('feedback').textContent=error.message;}}}
$('power').onclick=()=>run(async()=>{await send({type:'patch',patch:{enabled:!config.enabled}});await refresh();});
for(const [id,key] of [['popups-setting','popups'],['phishing','phishing']])$(id).onchange=event=>{const enabled=event.target.checked;run(async()=>{await send({type:'patch',patch:{[key]:enabled}});});};
$('ads').onchange=event=>{const enabled=event.target.checked;run(async()=>{await send({type:'patch',patch:{ads:enabled,trackers:enabled}});});};
$('settings').onclick=()=>chrome.runtime.openOptionsPage();
$('picker').onclick=()=>run(async()=>{await send({type:'start_picker',tabId:tab.id});window.close();});
$('diagnostics').onclick=async()=>{try{const report=await send({type:'page_diagnostics',tabId:tab.id});const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'})),link=document.createElement('a');link.href=url;link.download='blockAI-page-report.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);$('feedback').textContent='Laporan halaman diunduh.';}catch(error){$('feedback').textContent=error.message;}};
refresh().catch(error=>$('feedback').textContent=error.message);
chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&(changes.settings||changes.licenseAccess||changes.mlLearning)&&!pending)refresh().catch(error=>$('feedback').textContent=error.message);});
