'use strict';
const C=globalThis.BlockAICore,S=globalThis.BlockAISeed,$=id=>document.getElementById(id);let config;
async function send(value){const reply=await chrome.runtime.sendMessage(value);if(!reply?.ok)throw new Error(reply?.error||'Tidak ada respons');return reply.result;}
function notice(id,text,error=false){$(id).textContent=text;$(id).classList.toggle('error',error);}
const fmt=n=>Number.isFinite(n)?n.toLocaleString('id-ID'):'—';
function ago(ts){if(!ts)return 'belum pernah';const m=Math.round((Date.now()-ts)/60000);return m<1?'baru saja':m<60?m+' menit lalu':m<1440?Math.round(m/60)+' jam lalu':Math.round(m/1440)+' hari lalu';}
// Overview plate: global layers and list freshness, from the stored settings and the worker's state.
// Browser network errors arrive in English; say what they mean for the user.
const why=e=>/failed to fetch|networkerror|timeout|aborted/i.test(String(e))?'tidak bisa terhubung ke server daftar (offline atau diblokir jaringan)':/^HTTP d+/.test(String(e))?'server daftar menjawab '+e:String(e);
function overview(state){
  const c=state.settings,feed=state.threatFeed,set=(name,on,warn,word)=>{const li=document.querySelector(`#global-rail [data-layer="${name}"]`);if(!li)return;li.dataset.state=!c.enabled?'off':warn?'warn':on?'on':'off';const w=li.dataset.state==='on'?'aktif':li.dataset.state==='warn'?(word||'sebagian'):'mati';li.title=li.querySelector('.lab').textContent+': '+w;let st=li.querySelector('.st');if(!st){st=document.createElement('span');st.className='st';li.append(st);}st.textContent=w;};
  const feedProblem=c.threatFeed&&(feed?.error||!feed?.updatedAt||Date.now()-feed.updatedAt>36*3600000);
  set('network',c.ads||c.trackers,c.ads!==c.trackers,c.ads?'iklan saja':'tracker saja');set('cosmetic',c.cosmetic);set('popups',c.popups);set('links',c.phishing);set('ml',c.phishing&&c.mlPhishing);set('feed',c.threatFeed,feedProblem,'tertunda');
  const off=['ads','trackers','cosmetic','popups','phishing','mlPhishing'].filter(k=>!c[k]).length;
  const tone=!c.enabled?'is-off':state.lastError||feedProblem||off?'is-warn':'is-ok',plate=$('overview-plate'),icon=document.querySelector('#overview-plate .state-icon');
  for(const el of [plate,icon]){el.classList.remove('is-ok','is-warn','is-off','is-bad');el.classList.add(tone);}
  $('overview-icon').setAttribute('href','icons.svg#'+(tone==='is-ok'?'shield-check':tone==='is-off'?'shield-off':'shield-alert'));
  $('overview-title').textContent=!c.enabled?'Perlindungan dijeda':state.lastError?'Ada masalah di mesin ekstensi':off?'Terlindungi sebagian':feedProblem?'Terlindungi, daftar ancaman tertunda':'Semua lapisan aktif';
  $('overview-summary').textContent=!c.enabled?'Aktifkan Perlindungan utama di bagian Lapisan perlindungan.':state.lastError?state.lastError:off?off+' lapisan dimatikan untuk situs tanpa profil.':feedProblem?(feed?.error?'Pembaruan terakhir gagal: '+why(feed.error)+'. Daftar lama tetap dipakai.':'Daftar ancaman belum diperbarui dalam 36 jam. Pastikan perangkat online.'):'Berlaku untuk situs tanpa profil khusus.';
  $('threat-status').textContent=!c.threatFeed?'Daftar otomatis dimatikan'+(c.threatDomains.length+c.threatUrls.length?' · daftar Anda aktif':''):feed?.updatedAt?fmt(feed.count)+' domain · diperbarui '+ago(feed.updatedAt)+(feed.error?' · gagal terakhir: '+why(feed.error):''):feed?.error?'Belum berhasil diunduh: '+why(feed.error):'Menunggu unduhan pertama';
}
async function refresh(){const state=await send({type:'state'});config=state.settings;for(const input of document.querySelectorAll('[data-setting]'))input.checked=config[input.dataset.setting];$('mode').value=config.mode;$('excluded').value=config.excludedSites.join('\n');$('custom-ads').value=config.customAds.join('\n');$('threats').value=[...config.threatDomains,...config.threatUrls].join('\n');$('cosmetics').value=config.cosmeticRules.map(r=>r.host+'##'+r.selector).join('\n');$('rule-count').textContent=fmt(state.ruleCount);overview(state);}
async function run(id,job){try{notice(id,'Menyimpan…');const text=await job();notice(id,text||'Tersimpan. Muat ulang situs untuk menerapkan aturan jaringan.');}catch(error){notice(id,error.message,true);}}
async function patch(value){await send({type:'patch',patch:value});await refresh();}
for(const input of document.querySelectorAll('[data-setting]'))input.onchange=()=>run('settings-status',()=>patch({[input.dataset.setting]:input.checked}));
$('mode').onchange=()=>run('settings-status',()=>patch({mode:$('mode').value}));
$('save-excluded').onclick=()=>run('excluded-status',async()=>{const parsed=C.parseDomains($('excluded').value);if(parsed.rejected.length)throw new Error(`${parsed.rejected.length} baris tidak valid. Perbaiki daftar sebelum menyimpan.`);await patch({excludedSites:parsed.domains});});
$('save-ads').onclick=()=>run('ads-status',async()=>{const parsed=C.parseDomains($('custom-ads').value);if(parsed.rejected.length)throw new Error(`${parsed.rejected.length} baris belum didukung. Hanya domain, hosts, dan ||domain^ yang diterima.`);await patch({customAds:parsed.domains});return `${parsed.domains.length} domain tersimpan.`;});
$('save-threats').onclick=()=>run('threats-status',async()=>{const parsed=C.parseThreats($('threats').value);if(parsed.rejected.length)throw new Error(`${parsed.rejected.length} baris ancaman tidak valid. Tidak ada perubahan disimpan.`);await patch({threatDomains:parsed.domains,threatUrls:parsed.urls});return `${parsed.domains.length} domain dan ${parsed.urls.length} URL tersimpan.`;});
$('save-cosmetics').onclick=()=>run('cosmetics-status',async()=>{const rules=[];for(const line of $('cosmetics').value.split(/\r?\n/)){if(!line.trim())continue;const split=line.indexOf('##');if(split<1)throw new Error('Gunakan domain##selector.');const selector=line.slice(split+2).trim();document.querySelector(selector);rules.push({host:line.slice(0,split).trim(),selector});}await patch({cosmeticRules:rules});});
async function read(file){if(!file)throw new Error('Pilih file.');if(file.size>2*1024*1024)throw new Error('Batas impor file 2 MiB.');return file.text();}
for(const [button,file,text,status] of [['import-ads','ads-file','custom-ads','ads-status'],['import-threats','threat-file','threats','threats-status']]){
  $(button).onclick=()=>$(file).click();$(file).onchange=()=>run(status,async()=>{$(text).value=await read($(file).files[0]);$(file).value='';return 'File dimuat. Periksa isinya, kemudian klik Simpan.';});
}
$('check-form').onsubmit=event=>{event.preventDefault();const urlValue=$('check-url').value,ML=globalThis.BlockAIPhishingML,X=globalThis.BlockAIExplain;
  const link=C.inspectLink(urlValue,{mode:config.mode,threatDomains:config.threatDomains,threatUrls:config.threatUrls},S);let host='';try{host=new URL(urlValue).hostname;}catch{}
  const x=X.page({host,enabled:true,link,ml:ML?ML.inspect(ML.DEFAULT_MODEL,urlValue):null,mlScore:ML?ML.score(ML.DEFAULT_MODEL,urlValue):null,threshold:ML?.DEFAULT_MODEL.threshold,mlEnabled:true});
  const tone={safe:'is-ok',caution:'is-warn',danger:'is-bad'}[x.tone]||'is-off',box=$('check-result');box.replaceChildren();
  const head=document.createElement('div');head.className='verdict';const badge=document.createElement('span');badge.className='badge '+tone;badge.textContent=x.tone==='danger'?'Berisiko':x.tone==='caution'?'Perlu dicek':'Tidak ada tanda kuat';const t=document.createElement('span');t.textContent=link.level==='blocked'?'Cocok dengan daftar ancaman Anda':x.title;head.append(badge,t);box.append(head);
  const list=document.createElement('ul');list.className='evidence';for(const e of x.evidence){const li=document.createElement('li'),chip=document.createElement('span'),txt=document.createElement('span');chip.className='chip';chip.textContent=e.label;txt.textContent=e.text;li.append(chip,txt);list.append(li);}box.append(list);
  const note=document.createElement('p');note.className='limits';note.textContent=x.limits+' Tautan tidak dibuka.';box.append(note);};
$('version').textContent='v'+chrome.runtime.getManifest().version;
$('export').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(config,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='blockAI-settings.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
$('import-config').onclick=()=>$('config-file').click();$('config-file').onchange=()=>run('global-status',async()=>{const next=C.normalize(JSON.parse(await read($('config-file').files[0])));await patch(next);$('config-file').value='';});
$('reset').onclick=()=>{if(confirm('Hapus pengecualian dan aturan tambahan, lalu kembalikan pengaturan awal?'))run('global-status',async()=>{await send({type:'reset'});await refresh();});};
refresh().catch(error=>notice('global-status',error.message,true));
