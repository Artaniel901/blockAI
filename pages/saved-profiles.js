'use strict';
(()=>{
  const C=globalThis.BlockAICore,list=document.getElementById('saved-profiles'),status=document.getElementById('saved-profiles-status');
  document.getElementById('profiles-reload').addEventListener('click',()=>globalThis.BlockAIProfileClient.openReloadPage().catch(error=>status.textContent=error.message));
  const labels={ads:'Iklan',trackers:'Tracker',popups:'Popup',phishing:'Link Guard',cosmetic:'Elemen iklan',hideCookieBanners:'Banner cookie',mlPhishing:'ML phishing (memerlukan model)'};let renderRevision=0;
  const node=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e;};
  async function render(){
    const revision=++renderRevision,{settings}=await chrome.storage.local.get('settings');if(revision!==renderRevision)return;const config=C.normalize(settings||{});list.replaceChildren();
    if(!config.siteProfiles.length){list.append(node('p','Belum ada profil. Buka situs, atur Profil situs ini pada panel ekstensi, lalu tekan Simpan.'));return;}
    for(const profile of config.siteProfiles){
      const detail=node('details');detail.className='saved-profile';detail.append(node('summary',profile.host+' · profil tersimpan'));list.append(detail);
      detail.addEventListener('toggle',()=>{
        if(!detail.open||detail.dataset.ready)return;detail.dataset.ready='true';
        const value=C.effectiveSettings(config,profile.host),form=node('form'),fields=node('fieldset'),controls={};form.method='post';form.action='options.html';fields.append(node('legend','Pengaturan '+profile.host));
        for(const key of C.PROFILE_KEYS){const label=node('label',labels[key]),input=node('input');input.type='checkbox';input.name=key;input.checked=value[key];label.className='toggle';label.append(input);fields.append(label);controls[key]=input;}
        const modeLabel=node('label','Mode popup'),select=node('select');select.name='popupMode';for(const [v,text] of [['balanced','Seimbang'],['strict','Ketat']]){const option=node('option',text);option.value=v;select.append(option);}select.value=value.popupMode;modeLabel.append(select);fields.append(modeLabel);controls.popupMode=select;
        const actions=node('div');actions.className='actions';const save=node('button','Simpan profil'),remove=node('button','Hapus profil khusus');save.type='submit';save.className='power-button';remove.type='button';remove.className='secondary';actions.append(save,remove);fields.append(actions);form.append(fields);detail.append(form);
        form.addEventListener('change',()=>{form.dataset.dirty='true';status.textContent='Perubahan '+profile.host+' belum disimpan.';});
        async function submit(type){fields.disabled=true;status.textContent='Menyimpan '+profile.host+'…';try{const settings=Object.fromEntries(Object.entries(controls).map(([key,input])=>[key,key==='popupMode'?input.value:input.checked]));await globalThis.BlockAIProfileClient.send(type,profile.host,settings);await render();status.textContent=type==='site_profile'?'Profil '+profile.host+' tersimpan. Muat ulang tab situs.':'Profil '+profile.host+' dihapus.';}catch(error){fields.disabled=false;status.textContent=error.message;document.getElementById('profiles-reload').hidden=!error.needsReload;}}
        form.addEventListener('submit',e=>{e.preventDefault();submit('site_profile');});remove.addEventListener('click',()=>submit('site_profile_delete'));
      });
    }
  }
  render().catch(error=>status.textContent=error.message);
  chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&changes.settings){if(list.querySelector('form[data-dirty]')){status.textContent='Ada perubahan pengaturan lain. Draft profil Anda tetap tersimpan di formulir; tekan Simpan untuk menerapkannya.';return;}render().catch(error=>status.textContent=error.message);}});
})();
