'use strict';
// Activity history on the options page. Every number comes from the worker's stats_summary; nothing is sampled.
(()=>{
  const $=id=>document.getElementById(id),X=globalThis.BlockAIExplain;
  const fmt=n=>Number.isFinite(n)?n.toLocaleString('id-ID'):'—';
  const ROWS=[['hidden','Elemen iklan disembunyikan'],['popups','Popup dicegah'],['warnings','Peringatan tautan dan unduhan'],['blockedNav','Navigasi dihentikan'],['riskyPages','Halaman berisiko (mode ketat)']];
  const cell=(text,cls)=>{const td=document.createElement('td');td.textContent=text;if(cls)td.className=cls;return td;};
  const time=ts=>{const d=new Date(ts),today=new Date();const hm=d.toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'});return d.toDateString()===today.toDateString()?hm:d.toLocaleDateString('id-ID',{day:'numeric',month:'short'})+' '+hm;};
  const dayLabel=key=>{const [y,m,d]=key.split('-').map(Number);return new Date(y,m-1,d).toLocaleDateString('id-ID',{weekday:'short',day:'numeric',month:'short'});};
  async function send(value){const reply=await chrome.runtime.sendMessage(value);if(!reply?.ok)throw new Error(reply?.error||'Tidak ada respons');return reply.result;}
  function empty(body,cols,text){const tr=document.createElement('tr'),td=cell(text,'empty');td.colSpan=cols;tr.append(td);body.replaceChildren(tr);}
  async function render(){
    const s=await send({type:'stats_summary'});
    $('log-off').hidden=s.enabled;
    $('network-note').textContent=s.networkNote+(s.firstDay?` Riwayat dimulai ${dayLabel(s.firstDay)} dan disimpan ${s.retentionDays} hari.`:` Riwayat disimpan ${s.retentionDays} hari.`);
    $('retention-note').textContent=`Disimpan di profil browser ini saja selama ${s.retentionDays} hari, maksimal ${s.eventLimit} peristiwa. Hanya nama domain yang dicatat, tanpa alamat lengkap, isi formulir, password, atau PIN.`;
    const totals=$('totals-body');totals.replaceChildren();
    for(const [key,label] of ROWS){const tr=document.createElement('tr'),name=cell(label);name.title=s.definitions[key];const sub=document.createElement('small');sub.textContent=s.definitions[key];sub.style.cssText='display:block;color:var(--ink-3);font-size:var(--t-11);margin-top:2px';name.append(sub);tr.append(name,cell(fmt(s.today[key]),'n'),cell(fmt(s.week[key]),'n'));totals.append(tr);}
    const days=$('days-body');days.replaceChildren();
    for(const d of s.days.slice().reverse()){const tr=document.createElement('tr');tr.append(cell(dayLabel(d.day)),...['hidden','popups','warnings','blockedNav','riskyPages'].map(k=>cell(fmt(d[k]),'n')));days.append(tr);}
    const events=$('events-body');
    if(!s.events.length){empty(events,4,s.enabled?'Belum ada peringatan atau blokir. Peristiwa baru akan muncul di sini.':'Belum ada peristiwa, dan pencatatan sedang dimatikan.');return;}
    events.replaceChildren();
    for(const e of s.events){
      const x=X.event(e),tr=document.createElement('tr');
      const when=cell(time(e.lastAt),'mono');if(e.count>1)when.title=`Pertama ${time(e.at)}, terakhir ${time(e.lastAt)}`;
      const what=cell(x.kind);const src=document.createElement('small');src.textContent=x.source+(e.count>1?` · ${e.count}×`:'');src.style.cssText='display:block;color:var(--ink-2);font-size:var(--t-11)';what.append(src);
      tr.append(when,cell(e.host||'(alamat tidak disimpan)','domain'),what,cell(x.reasons.join(' ')||'—','muted'));events.append(tr);
    }
  }
  const status=(t,error)=>{$('stats-status').textContent=t;$('stats-status').classList.toggle('error',!!error);};
  $('refresh-stats').addEventListener('click',()=>render().catch(e=>status(e.message,true)));
  $('clear-stats').addEventListener('click',async()=>{if(!confirm('Hapus semua riwayat aktivitas di perangkat ini? Pengaturan dan pembelajaran ML tidak ikut terhapus.'))return;try{await send({type:'stats_clear'});await render();status('Riwayat dihapus.');}catch(e){status(e.message,true);}});
  $('log-on').addEventListener('click',async()=>{try{await send({type:'patch',patch:{activityLog:true}});status('Pencatatan aktif lagi.');}catch(e){status(e.message,true);}});
  chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&(changes.activityStats||changes.settings))render().catch(()=>{});});
  // Section highlight in the side navigation follows the scroll position.
  const links=[...document.querySelectorAll('.side nav a')],sections=links.map(a=>document.querySelector(a.getAttribute('href')));
  const mark=id=>links.forEach(a=>a.setAttribute('aria-current',String(a.getAttribute('href')==='#'+id)));
  if('IntersectionObserver' in globalThis){const io=new IntersectionObserver(entries=>{const top=entries.filter(e=>e.isIntersecting).sort((a,b)=>a.boundingClientRect.top-b.boundingClientRect.top)[0];if(top)mark(top.target.id);},{rootMargin:'-10% 0px -70% 0px'});sections.forEach(s=>s&&io.observe(s));}
  // A short last section never reaches the observer band; at the page bottom it is the one being read.
  addEventListener('scroll',()=>{const last=sections.filter(Boolean).at(-1);if(last&&innerHeight+scrollY>=document.documentElement.scrollHeight-2)mark(last.id);},{passive:true});
  mark((location.hash||'#ringkasan').slice(1));
  render().catch(e=>status(e.message,true));
})();
