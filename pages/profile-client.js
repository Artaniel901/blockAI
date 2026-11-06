(function(root){
  'use strict';
  function create(chrome,C){
    const key='profileDraftRecovery';
    async function draft(host){
      const saved=(await chrome.storage.local.get(key))[key];if(!saved)return null;
      if(!Number.isFinite(saved.expires)||saved.expires<Date.now()){await chrome.storage.local.remove(key);return null;}
      if(saved.host!==C.siteScope(host)||saved.type!=='site_profile')return null;
      return C.profileSettings(saved.settings);
    }
    async function send(type,host,settings){
      const name=C.siteScope(host),value=type==='site_profile'?C.profileSettings(settings):undefined;
      const reply=await chrome.runtime.sendMessage({type,host:name,settings:value});
      if(reply?.ok){const saved=(await chrome.storage.local.get(key))[key];if(saved?.host===name)await chrome.storage.local.remove(key);return reply.result;}
      const message=reply?.error||'Tidak ada respons dari mesin ekstensi.';
      if(reply?.code==='UNKNOWN_COMMAND'||/perintah tidak dikenal/i.test(message)){
        if(type==='site_profile')await chrome.storage.local.set({[key]:{host:name,type,settings:value,expires:Date.now()+30*60*1000}});
        const error=Error('Mesin ekstensi belum mengenali perintah profil. '+(type==='site_profile'?'Pilihan Anda diamankan sebagai draft. ':'')+'Buka pengelola ekstensi, klik Reload, buka panel kembali, lalu tekan Simpan. Jika tetap gagal, perbarui seluruh folder ekstensi.');
        error.needsReload=true;throw error;
      }
      throw Error(message);
    }
    return {send,draft,openReloadPage:()=>chrome.tabs.create({url:(root.navigator?.userAgent.includes('Edg/')?'edge':'chrome')+'://extensions/?id='+chrome.runtime.id})};
  }
  const api={create};if(typeof module==='object'&&module.exports)module.exports=api;
  if(root.chrome&&root.BlockAICore)root.BlockAIProfileClient=create(root.chrome,root.BlockAICore);
  if(root.document)for(const [status,id] of [['site-profile-status','site-reload'],['saved-profiles-status','profiles-reload']]){const target=root.document.getElementById(status);if(target){const button=root.document.createElement('button');button.id=id;button.type='button';button.className='secondary';button.textContent='Buka ekstensi untuk Reload';button.hidden=true;target.after(button);}}
})(globalThis);
