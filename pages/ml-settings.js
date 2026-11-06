'use strict';
const mlStatus=document.getElementById('ml-status'),mlFile=document.getElementById('ml-file'),mlEnabled=document.getElementById('ml-enabled');
const mlLearning=document.getElementById('ml-learning'),mlTrusted=document.getElementById('ml-trusted'),mlReported=document.getElementById('ml-reported'),feedbackFile=document.getElementById('ml-feedback-file');
async function mlSend(value){const reply=await chrome.runtime.sendMessage(value);if(!reply?.ok)throw Error(reply?.error||'Tidak dapat menyimpan.');return reply.result;}
function fill(select,sites){select.replaceChildren(...sites.slice().reverse().map(site=>{const o=document.createElement('option');o.value=o.textContent=site;return o;}));if(!sites.length){const o=document.createElement('option');o.disabled=true;o.textContent='(kosong)';select.appendChild(o);}}
async function mlRefresh(){
  const saved=await chrome.storage.local.get(['settings','phishingModel']);let custom=null;
  if(saved.phishingModel)try{custom=BlockAIPhishingML.validate(saved.phishingModel);}catch{}
  mlEnabled.checked=saved.settings?.mlPhishing!==false;
  mlStatus.textContent=custom?'Model kustom dimuat. Prediksi memberi peringatan; tidak menjamin deteksi phishing.':saved.phishingModel?'Model kustom lama tidak kompatibel dengan format v2; model bawaan dipakai. Latih ulang dengan ml/train.cjs.':'Model bawaan (PhiUSIIL CC BY 4.0, fitur nama domain) aktif secara lokal.';
  const s=await mlSend({type:'ml_status'});fill(mlTrusted,s.trusted);fill(mlReported,s.reported);
  mlLearning.textContent=`Belajar di perangkat: ${s.updates} pembaruan bobot · ${s.trusted.length} situs aman · ${s.reported.length} dilaporkan`+(s.bundledAllow||s.bundledDeny?` · tertanam di model: ${s.bundledAllow} aman, ${s.bundledDeny} dilaporkan`:'');
}
const report=error=>{mlStatus.textContent=error.message;};
document.getElementById('ml-import').addEventListener('click',()=>mlFile.click());
mlFile.addEventListener('change',async()=>{try{const file=mlFile.files[0];if(!file)return;if(file.size>131072)throw Error('Batas model 128 KiB.');const model=BlockAIPhishingML.validate(JSON.parse(await file.text()));await chrome.storage.local.set({phishingModel:model});await mlRefresh();}catch(error){report(error);}finally{mlFile.value='';}});
mlEnabled.addEventListener('change',async()=>{try{await mlSend({type:'patch',patch:{mlPhishing:mlEnabled.checked}});await mlRefresh();}catch(error){report(error);}});
document.getElementById('ml-remove').addEventListener('click',async()=>{try{await mlSend({type:'patch',patch:{mlPhishing:true}});await chrome.storage.local.remove('phishingModel');await mlRefresh();}catch(error){report(error);}});
document.getElementById('ml-forget').addEventListener('click',async()=>{try{const site=mlTrusted.value||mlReported.value;if(!site)throw Error('Pilih situs dari daftar terlebih dahulu.');await mlSend({type:'ml_forget',site});await mlRefresh();}catch(error){report(error);}});
mlTrusted.addEventListener('change',()=>{mlReported.selectedIndex=-1;});mlReported.addEventListener('change',()=>{mlTrusted.selectedIndex=-1;});
document.getElementById('ml-export').addEventListener('click',async()=>{try{const data=await mlSend({type:'ml_export'});const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='user-feedback.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);mlStatus.textContent='Simpan file ini ke blockAI/ml/user-feedback.json, lalu latih ulang model.';}catch(error){report(error);}});
document.getElementById('ml-import-feedback').addEventListener('click',()=>feedbackFile.click());
feedbackFile.addEventListener('change',async()=>{try{const file=feedbackFile.files[0];if(!file)return;if(file.size>262144)throw Error('Batas file 256 KiB.');await mlSend({type:'ml_import',data:JSON.parse(await file.text())});await mlRefresh();mlStatus.textContent='Data pembelajaran digabungkan.';}catch(error){report(error);}finally{feedbackFile.value='';}});
document.getElementById('ml-reset-learning').addEventListener('click',async()=>{try{if(!confirm('Hapus semua situs aman/laporan dan bobot yang dipelajari?'))return;await mlSend({type:'ml_reset'});await mlRefresh();}catch(error){report(error);}});
chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&changes.mlLearning)mlRefresh().catch(report);});
mlRefresh().catch(report);
