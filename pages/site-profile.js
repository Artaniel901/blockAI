'use strict';
const ProfileUI=(()=>{
  const C=globalThis.BlockAICore,get=id=>document.getElementById(id),keys=[...C.PROFILE_KEYS,'popupMode'];
  let scope='',draftScope='',dirty=false,busy=false;
  const status=get('site-profile-status'),fields=get('site-profile-fields');
  const client=globalThis.BlockAIProfileClient,recovered=new Set();
  get('site-reload').addEventListener('click',()=>client.openReloadPage().catch(error=>status.textContent=error.message));
  async function send(type,settings){return client.send(type,scope,settings);}
  function render(config,name){
    try{scope=name?C.siteScope(name):'';}catch{scope='';}fields.disabled=!scope||busy;
    const profile=name?C.profileFor(config,name):null;
    const legacy=config.sitePopups.some(p=>p.host===name);
    get('site-profile-source').textContent=profile?(profile.host===scope?'Tersimpan: ':'Mengikuti profil: ')+profile.host:legacy?'Popup lama tersimpan; profil lengkap belum dibuat':'Mengikuti global';
    get('site-save').textContent=scope?'Simpan untuk '+scope:'Simpan profil';
    get('site-default').disabled=!(profile?.host===scope||legacy);
    const youtube=!!scope&&C.isYouTube(scope);
    get('site-profile-note').textContent=!scope?'Buka situs HTTP/HTTPS untuk membuat profil.':!config.enabled?'Profil tersimpan; perlindungan utama sedang dijeda.':config.excludedSites.some(p=>C.matchesHost(name,p))?'Situs sedang dijeda. Aktifkan situs untuk menerapkan profil.':youtube?'Menyalakan Iklan atau Tracker di YouTube bisa memunculkan peringatan pemblokir iklan dari YouTube. Berlaku untuk '+scope+' dan subdomainnya.':'Berlaku untuk '+scope+' dan subdomainnya. Mode Ketat membatasi jendela baru, termasuk login.';
    if(dirty&&draftScope===scope)return;
    dirty=false;draftScope=scope;const value=C.effectiveSettings(config,name||'');
    for(const key of keys){const input=get('site-'+key);if(key==='popupMode')input.value=value[key];else input.checked=value[key];}
    if(!busy)status.textContent=profile?'Profil tersimpan. Perubahan global tidak mengganti profil ini.':'Atur pilihan, lalu tekan Simpan untuk membuat profil khusus.';
    if(scope&&!recovered.has(scope)){const target=scope;recovered.add(scope);client.draft(target).then(value=>{if(!value||scope!==target||dirty||busy)return;for(const [key,v] of Object.entries(value)){const input=get('site-'+key);if(key==='popupMode')input.value=v;else input.checked=v;}dirty=true;draftScope=scope;status.textContent='Draft sebelum pemuatan ulang dipulihkan. Tekan Simpan untuk '+scope+'.';}).catch(error=>status.textContent=error.message);}
  }
  for(const key of keys)get('site-'+key).addEventListener('change',()=>{dirty=true;draftScope=scope;status.textContent='Belum disimpan — tekan Simpan untuk situs ini.';});
  async function save(type){
    if(!scope||busy)return;const value=Object.fromEntries(keys.map(key=>[key,key==='popupMode'?get('site-'+key).value:get('site-'+key).checked]));
    const target=scope;busy=true;fields.disabled=true;status.textContent='Menyimpan profil…';
    try{const result=await send(type,value);dirty=false;busy=false;render(result.settings,target);status.textContent=type==='site_profile'?'Tersimpan untuk '+target+'. Muat ulang situs untuk menerapkan seluruh filter.':'Profil khusus dihapus. Situs mengikuti profil induk atau global.';}
    catch(error){status.textContent=error.message;get('site-reload').hidden=!error.needsReload;busy=false;fields.disabled=!scope;}
  }
  get('site-profile-form').addEventListener('submit',event=>{event.preventDefault();save('site_profile');});
  get('site-default').addEventListener('click',()=>save('site_profile_delete'));
  return {render};
})();
