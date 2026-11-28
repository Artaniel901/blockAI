'use strict';
// Data & cadangan: extension identity, full backup, verified restore with preview, and undo.
(()=>{
  const $=id=>document.getElementById(id);let pendingFile=null;
  async function send(value){const reply=await chrome.runtime.sendMessage(value);if(!reply?.ok)throw new Error(reply?.error||'Tidak ada respons');return reply.result;}
  const say=(id,text,tone)=>{const el=$(id);el.textContent=text;el.classList.toggle('error',tone==='error');el.classList.toggle('ok',tone==='ok');};
  const INSTALL={development:'Dimuat dari folder (Load unpacked)',normal:'Dari Chrome Web Store',sideload:'Dipasang aplikasi lain',admin:'Dipasang kebijakan admin',other:'Lainnya'};
  const when=ts=>new Date(ts).toLocaleString('id-ID',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
  async function identity(){
    const me=await send({type:'identity'});
    $('ext-id').textContent=me.id;$('ext-version').textContent='v'+me.version;$('ext-install').textContent=INSTALL[me.installType]||me.installType||'Tidak diketahui';
    $('ext-note').textContent=me.installType==='development'?'ID ini dihitung dari lokasi folder yang dimuat Chrome. Muat selalu dari folder yang sama (saat ini lewat junction di jalur lama C:). Folder lain berarti ID baru dan data kosong; pulihkan dari cadangan bila itu terjadi.':'ID ini tetap selama ekstensi tidak dihapus. Data hilang jika ekstensi dicopot, jadi simpan cadangan.';
    $('restore-undo').hidden=!me.undo.length;
    if(me.undo.length)$('restore-undo-label').textContent=`Batalkan pemulihan terakhir (${when(me.undo[0].at)})`;
  }
  $('backup-export').addEventListener('click',async()=>{
    try{say('backup-status','Menyiapkan cadangan…');const file=await send({type:'backup_export',includeActivity:$('backup-activity').checked});
      const stamp=new Date().toISOString().slice(0,10),url=URL.createObjectURL(new Blob([JSON.stringify(file,null,2)],{type:'application/json'})),a=document.createElement('a');
      a.href=url;a.download=`blockai-backup-${stamp}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      say('backup-status',`Cadangan diunduh (${file.includes.length} bagian). Simpan di luar folder ekstensi.`,'ok');
    }catch(e){say('backup-status',e.message,'error');}
  });
  const LABELS=[['profiles','Profil situs'],['excluded','Situs dijeda'],['customAds','Domain iklan tambahan'],['threats','Daftar ancaman Anda'],['elementRules','Aturan elemen'],['trusted','Situs ditandai aman (ML)'],['reported','Situs dilaporkan (ML)'],['mlUpdates','Pembaruan bobot ML'],['feedTrusted','Pengecualian daftar ancaman'],['customModel','Model ML kustom'],['activityDays','Hari riwayat aktivitas']];
  const show=v=>v===null||v===undefined?'tidak ikut':typeof v==='boolean'?(v?'ada':'tidak ada'):v.toLocaleString('id-ID');
  $('restore-pick').addEventListener('click',()=>$('restore-file').click());
  $('restore-file').addEventListener('change',async()=>{
    const file=$('restore-file').files[0];$('restore-file').value='';if(!file)return;$('restore-preview').hidden=true;pendingFile=null;
    try{
      if(file.size>8*1024*1024)throw new Error('File lebih dari 8 MiB, bukan cadangan blockAI.');
      let data;try{data=JSON.parse(await file.text());}catch{throw new Error('File tidak bisa dibaca sebagai JSON.');}
      const p=await send({type:'backup_preview',data});pendingFile=data;$('restore-file-name').textContent=file.name;
      const rows=$('restore-rows');rows.replaceChildren();
      for(const [key,label] of LABELS){if(p.kind==='settings'&&!['profiles','excluded','customAds','threats','elementRules'].includes(key))continue;const tr=document.createElement('tr');for(const t of [label,show(p.current[key]),show(p.incoming[key])]){const td=document.createElement('td');td.textContent=t;tr.append(td);}rows.append(tr);}
      const meta=[p.kind==='settings'?'File pengaturan saja (format lama): hanya pengaturan yang diganti.':'Cadangan lengkap.'];
      if(p.createdAt)meta.push('Dibuat '+when(Date.parse(p.createdAt))+'.');
      if(p.source?.extensionId)meta.push('Dari ID '+p.source.extensionId+(p.source.version?' (v'+p.source.version+')':'')+'.');
      if(p.digestOk===false)meta.push('Peringatan: isi file tidak cocok dengan sidik cadangannya, kemungkinan sudah diubah. Periksa sebelum memulihkan.');
      $('restore-meta').textContent=meta.join(' ');$('restore-preview').hidden=false;say('restore-status','Periksa perbandingan di atas, lalu pulihkan.');
    }catch(e){say('restore-status',e.message,'error');}
  });
  $('restore-cancel').addEventListener('click',()=>{pendingFile=null;$('restore-preview').hidden=true;$('restore-file-name').textContent='';say('restore-status','Dibatalkan. Tidak ada yang diubah.');});
  $('restore-apply').addEventListener('click',async()=>{
    if(!pendingFile)return;$('restore-apply').disabled=true;say('restore-status','Memulihkan dan memeriksa hasil…');
    try{const r=await send({type:'backup_restore',data:pendingFile});pendingFile=null;$('restore-preview').hidden=true;
      say('restore-status',`Berhasil. ${r.parts.length} bagian dibaca ulang dan cocok dengan cadangan. Muat ulang tab yang terbuka agar aturan baru berlaku.`,'ok');await identity();
    }catch(e){say('restore-status',e.message,'error');}finally{$('restore-apply').disabled=false;}
  });
  $('restore-undo').addEventListener('click',async()=>{
    if(!confirm('Kembalikan data ke kondisi sebelum pemulihan terakhir?'))return;
    try{const r=await send({type:'backup_undo'});say('restore-status',`Dikembalikan ke kondisi ${when(r.at)}.`+(r.left?` Masih ada ${r.left} titik pembatalan.`:''),'ok');await identity();}catch(e){say('restore-status',e.message,'error');}
  });
  // Companion status comes from the Native Messaging handshake only; nothing is assumed.
  const LINK={connected:'Terhubung',absent:'Tidak terpasang',host_error:'Host bermasalah (ID ekstensi ini belum diizinkan atau host rusak)',incompatible:'Versi tidak kompatibel',disconnected:'Terputus',unknown:'Belum diperiksa',unsupported:'Tidak didukung'};
  async function companion(retry){const c=await send({type:'companion_status',retry:!!retry});let t=LINK[c.status]||c.status;if(c.status==='connected'&&c.appVersion)t+=' · aplikasi v'+c.appVersion;if(c.status==='incompatible'&&c.minExtVersion)t+=' · perlu ekstensi v'+c.minExtVersion+' atau lebih baru';$('companion-status').textContent=t;}
  $('companion-retry').onclick=()=>{$('companion-status').textContent='Memeriksa…';setTimeout(()=>companion(false).catch(()=>{}),1500);companion(true).catch(()=>{});};
  companion(false).catch(()=>{});
  identity().catch(e=>say('restore-status',e.message,'error'));
})();
