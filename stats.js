(function(root){
  'use strict';
  // Local activity history. Everything here stays in chrome.storage.local on this browser profile.
  // Stored: per-day counters and a short list of protection events with the hostname only.
  // Never stored: paths, query strings, fragments, form contents, passwords, PINs, cookies or tokens.
  const VERSION=1,RETENTION_DAYS=30,EVENT_LIMIT=100,MERGE_MS=30*60*1000,MAX_DELTA=10000;
  const COUNTERS=['hidden','popups','warnings','blockedNav','riskyPages'];
  const KINDS=['blocked_nav','page_risk','link_warning','download_warning'];
  const SOURCES=['threat_feed','threat_list','rules','ml','reported','malware','shortlink'];
  // What each number means. The UI shows these sentences next to the numbers.
  const DEFINITIONS={
    hidden:'Elemen iklan yang disembunyikan pada halaman. Setiap elemen dihitung sekali per halaman yang dimuat.',
    popups:'Jendela atau tab baru yang dicegah dibuka otomatis.',
    warnings:'Peringatan tautan atau unduhan yang ditampilkan sebelum Anda membukanya.',
    blockedNav:'Navigasi yang dihentikan karena alamatnya ada di daftar ancaman.',
    riskyPages:'Halaman yang dibuka dengan mode ketat karena aturan, daftar ancaman, atau model ML menilainya berisiko.'
  };
  const NETWORK_NOTE='Permintaan jaringan yang disaring hanya bisa dibaca per tab saat panel dibuka. Chrome tidak memberi ekstensi angka harian tanpa izin tambahan untuk membaca riwayat, jadi angka itu tidak dicatat di sini.';
  function fresh(){return {v:VERSION,days:{},events:[]};}
  function pad(n){return String(n).padStart(2,'0');}
  function dayKey(ts){const d=new Date(ts);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());}
  function shiftDay(key,offset){const [y,m,d]=key.split('-').map(Number);const t=new Date(y,m-1,d+offset);return dayKey(t.getTime());}
  function emptyDay(){return Object.fromEntries(COUNTERS.map(k=>[k,0]));}
  const HOST=/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
  // Hostname only. Anything that is not a plain hostname is dropped rather than stored.
  function cleanHost(value){
    if(typeof value!=='string')return null;let name=value.trim().toLowerCase();
    if(/^[a-z][a-z0-9+.-]*:\/\//.test(name)){try{name=new URL(name).hostname;}catch{return null;}}
    name=name.replace(/\.+$/,'');if(name.startsWith('[')||name.includes('/')||name.includes('@')||name.includes(':'))return null;
    return HOST.test(name)?name:null;
  }
  function cleanReasons(list){
    if(!Array.isArray(list))return [];
    // Reasons come from blockAI's own rule text. Drop anything that looks like it carries a URL or credentials.
    return [...new Set(list.filter(r=>typeof r==='string').map(r=>r.replace(/\s+/g,' ').trim()).filter(r=>r&&r.length<=240&&!/(https?:\/\/|[?&][\w.-]+=|password|token=)/i.test(r)))].slice(0,4);
  }
  function load(input){
    const s=fresh();if(!input||typeof input!=='object'||input.v!==VERSION)return s;
    if(input.days&&typeof input.days==='object')for(const [key,day] of Object.entries(input.days)){
      if(!/^\d{4}-\d{2}-\d{2}$/.test(key)||!day||typeof day!=='object')continue;
      s.days[key]=Object.fromEntries(COUNTERS.map(k=>[k,Number.isInteger(day[k])&&day[k]>=0?day[k]:0]));
    }
    if(Array.isArray(input.events))for(const e of input.events){
      if(!e||!KINDS.includes(e.kind)||!SOURCES.includes(e.source)||!Number.isFinite(e.at))continue;
      s.events.push({at:e.at,lastAt:Number.isFinite(e.lastAt)?e.lastAt:e.at,kind:e.kind,source:e.source,host:cleanHost(e.host),count:Number.isInteger(e.count)&&e.count>0?e.count:1,reasons:cleanReasons(e.reasons)});
    }
    s.events=s.events.slice(-EVENT_LIMIT);return s;
  }
  function prune(state,now){
    const s=load(state),oldest=shiftDay(dayKey(now),-(RETENTION_DAYS-1));
    for(const key of Object.keys(s.days))if(key<oldest)delete s.days[key];
    const cutoff=now-RETENTION_DAYS*86400000;s.events=s.events.filter(e=>e.lastAt>=cutoff).slice(-EVENT_LIMIT);
    return s;
  }
  // delta: {hidden:2, popups:1, ...}. Negative, fractional or absurd values are ignored.
  function addCounts(state,now,delta){
    const s=prune(state,now),key=dayKey(now),day=s.days[key]||emptyDay();let changed=false;
    for(const k of COUNTERS){const n=delta?.[k];if(typeof n==='number'&&Number.isInteger(n)&&n>0&&n<=MAX_DELTA){day[k]+=n;changed=true;}}
    if(changed)s.days[key]=day;return {state:s,changed};
  }
  // Repeats of the same host, kind and source within 30 minutes update one row instead of adding rows.
  function addEvent(state,now,input){
    const kind=input?.kind,source=input?.source;if(!KINDS.includes(kind)||!SOURCES.includes(source))return {state:load(state),changed:false};
    const s=prune(state,now),host=cleanHost(input.host),reasons=cleanReasons(input.reasons);
    const last=s.events.findLast?s.events.findLast(e=>e.kind===kind&&e.source===source&&e.host===host):[...s.events].reverse().find(e=>e.kind===kind&&e.source===source&&e.host===host);
    if(last&&now-last.lastAt<MERGE_MS){last.count++;last.lastAt=now;if(reasons.length)last.reasons=reasons;}
    else s.events.push({at:now,lastAt:now,kind,source,host,count:1,reasons});
    s.events=s.events.slice(-EVENT_LIMIT);return {state:s,changed:true};
  }
  function total(days){const t=emptyDay();for(const d of days)for(const k of COUNTERS)t[k]+=d[k];return t;}
  function summary(state,now){
    const s=prune(state,now),today=dayKey(now),week=[];
    for(let i=6;i>=0;i--){const key=shiftDay(today,-i);week.push({day:key,...(s.days[key]||emptyDay())});}
    const recorded=Object.keys(s.days).sort();
    return {today:{day:today,...(s.days[today]||emptyDay())},week:total(week),days:week,events:s.events.slice().reverse(),firstDay:recorded[0]||null,retentionDays:RETENTION_DAYS,eventLimit:EVENT_LIMIT,definitions:DEFINITIONS,networkNote:NETWORK_NOTE};
  }
  const api={VERSION,RETENTION_DAYS,EVENT_LIMIT,MERGE_MS,COUNTERS,KINDS,SOURCES,DEFINITIONS,NETWORK_NOTE,fresh,load,prune,addCounts,addEvent,summary,dayKey,cleanHost,cleanReasons};
  root.BlockAIStats=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);
