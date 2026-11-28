(function(root){
  'use strict';
  // Builds plain-Indonesian explanations from what the detection engines actually returned.
  // It never adds facts the engines did not produce: no domain age, no online reputation, no certainty claims.
  const SOURCE={
    rules:'Aturan Link Guard',threat_list:'Daftar ancaman Anda',threat_feed:'Daftar ancaman publik',ml:'Model ML lokal',
    reported:'Laporan Anda',trusted:'Pilihan Anda',malware:'Aturan unduhan',shortlink:'Pengalih tautan',auto:'Mode aman otomatis',profile:'Profil situs'
  };
  const KIND={blocked_nav:'Navigasi dihentikan',page_risk:'Halaman berisiko',link_warning:'Peringatan tautan',download_warning:'Peringatan unduhan'};
  const LIMITS='Semua pemeriksaan berjalan di perangkat ini. blockAI tidak memeriksa umur domain atau reputasi online, dan hasil “aman” bukan jaminan.';
  function pct(value){return Number.isFinite(value)?(Math.round(value*1000)/10).toLocaleString('id-ID')+'%':null;}
  function scoreText(score,threshold){
    const s=pct(score),t=pct(threshold);if(!s)return null;
    return `Skor model ${s}${t?` (peringatan mulai ${t})`:''}. Angka ini hasil pola nama domain, bukan peluang pasti bahwa situs berbahaya.`;
  }
  // input: {host, enabled, paused, auto, link, ml, mlScore, threshold, trusted, reported, risk, mlEnabled}
  function page(input={}){
    const evidence=[],add=(source,text)=>{if(text&&!evidence.some(e=>e.text===text))evidence.push({source,label:SOURCE[source]||source,text});};
    if(!input.host)return {tone:'neutral',title:'Halaman internal browser',summary:'blockAI hanya memeriksa halaman HTTP dan HTTPS.',evidence,limits:LIMITS};
    if(!input.enabled)return {tone:'off',title:'Perlindungan global dijeda',summary:'Tidak ada pemeriksaan atau penyaringan di semua situs sampai Anda mengaktifkannya lagi.',evidence,limits:LIMITS};
    if(input.paused)return {tone:'off',title:'Dijeda di situs ini',summary:'Iklan, tracker, dan popup tidak disaring di domain ini. Link Guard tetap memeriksa tautan.',evidence,limits:LIMITS};
    const link=input.link||{},ml=input.ml||null;
    if(link.level==='blocked'){for(const r of link.reasons||[])add('threat_list',r);return {tone:'danger',title:'Ada di daftar ancaman',summary:'Alamat ini cocok dengan daftar ancaman, jadi navigasinya dihentikan.',evidence,limits:LIMITS};}
    if(input.trusted){add('trusted','Anda menandai situs ini aman. Peringatan ML tidak ditampilkan lagi untuk situs ini.');}
    if(input.auto==='government')add('auto','Domain pemerintah resmi: pemblokir popup dan penyembunyi elemen dimatikan agar layanan tetap berfungsi. Link Guard tetap aktif.');
    if(input.auto==='payment')add('auto','Gateway pembayaran resmi: pemblokir popup dan penyembunyi elemen dimatikan agar transaksi tidak terganggu. Link Guard tetap aktif.');
    // inspectLink levels: 'warning' crosses the rule threshold; 'unlisted' may still carry weak indicators.
    const ruleReasons=(link.reasons||[]).filter(Boolean),warnRules=link.level==='warning';
    for(const r of ruleReasons)add('rules',r);
    if(ml){const src=ml.reported?'reported':ml.malware?'malware':'ml';for(const r of ml.reasons||[])add(src,r);}
    if(input.mlEnabled!==false&&!input.trusted){const t=scoreText(input.mlScore,input.threshold);if(t)add('ml',t);}
    // page_risk sources: 'threat' = the user's imported list, 'rules' = Link Guard rules, 'ml' = local model.
    if(input.risk==='threat')add('threat_list','Alamat halaman ini ada di daftar ancaman yang Anda impor.');
    if(ml||warnRules||input.risk)return {tone:'danger',title:'Situs berisiko',summary:'Iklan, tracker, dan popup diblokir ketat di tab ini. Periksa alamatnya sebelum memasukkan data apa pun.',evidence,limits:LIMITS};
    if(ruleReasons.length&&!input.trusted&&!input.auto)return {tone:'caution',title:'Ada indikator lemah',summary:'Aturan menemukan pola yang perlu dicek, tetapi belum cukup kuat untuk peringatan. Periksa ejaan alamatnya.',evidence,limits:LIMITS};
    if(input.trusted)return {tone:'safe',title:'Ditandai aman oleh Anda',summary:'Perlindungan halaman tetap aktif. Anda bisa mencabut tanda ini di pengaturan.',evidence,limits:LIMITS};
    if(input.auto)return {tone:'safe',title:input.auto==='government'?'Situs pemerintah resmi':'Gateway pembayaran resmi',summary:'Sebagian filter dilonggarkan otomatis agar layanan berjalan.',evidence,limits:LIMITS};
    if(input.mlEnabled===false)return {tone:'caution',title:'Pemeriksaan ML mati',summary:'Penyaringan iklan tetap aktif, tetapi model ML tidak menilai situs ini.',evidence,limits:LIMITS};
    return {tone:'safe',title:'Tidak ada tanda bahaya',summary:'Aturan Link Guard dan model ML lokal tidak menemukan indikator kuat pada alamat ini.',evidence,limits:LIMITS};
  }
  function event(e){return {kind:KIND[e?.kind]||'Peristiwa',source:SOURCE[e?.source]||'blockAI',reasons:Array.isArray(e?.reasons)?e.reasons:[]};}
  const api={SOURCE,KIND,LIMITS,page,event,scoreText};
  root.BlockAIExplain=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);
