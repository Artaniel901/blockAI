(function(root){
  'use strict';
  // v2 features describe only the registrable domain name and its suffix. PhiUSIIL's legitimate class is
  // exclusively "https://www.<domain>" homepages, so path, query, scheme and subdomain features learned from it
  // only measure "is this a bare homepage" and flagged ordinary article/product pages as phishing.
  const FORMAT='blockai-url-logistic-v2';
  const FEATURES=['nameLength','nameHyphens','nameDigitRatio','nameDigits','consonantRun','sensitiveName','brandName','tldRisk','ipHost','punycode'];
  const SHORTENERS=['bit.ly','bitly.com','s.id','tinyurl.com','t.co','lnkd.in','rb.gy','cutt.ly','is.gd','v.gd','rebrand.ly','shorturl.at','tiny.cc','ow.ly','buff.ly','linktr.ee','forms.gle','g.co','goo.gl','youtu.be','wa.me','t.me'];
  const TRUSTED_DOWNLOAD_HOSTS=['microsoft.com','windows.com','windowsupdate.com','visualstudio.com','github.com','gitlab.com','sourceforge.net','mozilla.org','mozilla.net','google.com','dl.google.com','android.com','apple.com','adobe.com','nodejs.org','python.org','ubuntu.com','debian.org','videolan.org','7-zip.org','rarlab.com','win-rar.com','notepad-plus-plus.org','libreoffice.org','obsproject.com','gimp.org','steampowered.com','oracle.com','java.com','jetbrains.com','zoom.us','whatsapp.com','telegram.org','discord.com','spotify.com','brave.com','opera.com','nvidia.com','amd.com','intel.com','docker.com','postgresql.org'];
  // "com" and "img" were removed: ".com" matched every domain inside a query string or redirect path.
  // githubusercontent.com is left out above and raw paths are excluded here: anyone can upload a file there, so
  // the host says nothing about the file. Release downloads on github.com itself stay trusted.
  const USER_FILE_RE=/^[/](?:[^/]+[/]){2,}(?:-[/])?raw[/]/;
  const MALWARE_EXT_RE=/\.(?:exe|scr|msi|msp|bat|cmd|ps1|vbs|vbe|jse|wsf|wsh|hta|cpl|reg|pif|jar|apk|xapk|dmg|pkg|iso|vhd|vhdx|lnk|cab)$/i;
  const FILE_PARAMS=new Set(['file','filename','fn','f','download','dl','attachment','name','path','src','url','u','link','target','dest','destination','redirect','to','go','out']);
  // Multi-tenant hosting suffixes (subset of the Public Suffix List private section). Each customer subdomain is
  // its own site, so trusting one Netlify/Vercel/Firebase page never trusts every page on that platform.
  const PLATFORMS=new Set(['github.io','gitlab.io','netlify.app','vercel.app','pages.dev','workers.dev','web.app','firebaseapp.com','herokuapp.com','glitch.me','repl.co','replit.app','onrender.com','fly.dev','surge.sh','blogspot.com','wordpress.com','wixsite.com','weebly.com','000webhostapp.com','webflow.io','framer.website','carrd.co','notion.site','azurewebsites.net','cloudfront.net','amplifyapp.com','appspot.com','ngrok.io','ngrok-free.app','trycloudflare.com','duckdns.org','sharepoint.com','myshopify.com','square.site','godaddysites.com','mystrikingly.com','jimdosite.com','web.id','biz.id','my.id']);
  const SECOND_LEVEL=new Set(['co','com','net','org','ac','go','or','gov','edu','sch','web','my','biz','mil','ne','gr','ltd','plc','nic','id','info','gob','re','pe']);
  // Tokens are matched inside the domain name. Generic words such as "free", "auth" or "service" are left out
  // because they occur in many legitimate names (freecodecamp, author, servicenow).
  const SENSITIVE=['login','logon','signin','verify','verification','secure','account','update','confirm','billing','wallet','unlock','suspend','recovery','webmail','password','bonus','claim','reward','promo','hadiah','gratis','verifikasi','akun','undian','pemenang'];
  // Brand token -> official registrable domains. Short tokens (dana, ovo, dhl, apple) are omitted because they
  // are substrings of unrelated legitimate names (danamon, novotel, pineapple).
  const BRANDS={paypal:['paypal.com','paypal.me','paypalobjects.com'],appleid:['apple.com'],icloud:['icloud.com'],microsoft:['microsoft.com','microsoftonline.com','microsoftstore.com','microsoft365.com'],office365:['office365.com'],google:['google.com','google.co.id','googleusercontent.com','googleapis.com','googlevideo.com','googleblog.com','googletagmanager.com','googlesyndication.com','googleadservices.com'],facebook:['facebook.com','facebook.net'],instagram:['instagram.com'],whatsapp:['whatsapp.com','whatsapp.net'],netflix:['netflix.com','netflix.net'],binance:['binance.com','binance.org'],metamask:['metamask.io'],coinbase:['coinbase.com'],wellsfargo:['wellsfargo.com'],klikbca:['klikbca.com'],bankmandiri:['bankmandiri.co.id'],bankbsi:['bankbsi.co.id'],gopay:['gopay.co.id','gopay.com','gopay.cz'],naver:['naver.com','naver.net','navercorp.com'],kakao:['kakao.com','kakaocorp.com','kakaobank.com','kakaopay.com','kakaocdn.net'],kbstar:['kbstar.com'],shinhan:['shinhan.com','shinhancard.com','shinhansec.com'],wooribank:['wooribank.com'],hanabank:['hanabank.com'],nonghyup:['nonghyup.com'],coupang:['coupang.com','coupangcdn.com','coupangpay.com'],tokopedia:['tokopedia.com','tokopedia.net'],shopee:['shopee.co.id','shopee.com','shopee.sg','shopee.ph','shopee.vn','shopee.tw','shopee.com.my']};
  const cap=(n,max)=>Math.min(n,max)/max;
  function unwrap(value){
    if(typeof value!=='string'||value.length>8192)return null;
    let u;try{u=new URL(value);if(!['http:','https:'].includes(u.protocol))return null;}catch{return null;}
    for(let d=0;d<3;d++){
      const h=u.hostname.toLowerCase();
      const isGoogle=(h==='google.com'||h.endsWith('.google.com')||h==='youtube.com'||h.endsWith('.youtube.com'))&&['/url','/redirect'].includes(u.pathname);
      const isMeta=['facebook.com','instagram.com','messenger.com'].some(d=>h===d||h.endsWith('.'+d))&&['/l.php','/'].includes(u.pathname);
      if(!isGoogle&&!isMeta)break;
      const next=u.searchParams.get('q')||u.searchParams.get('url')||u.searchParams.get('u');
      if(!next||!/^https?:\/\//i.test(next))break;
      try{u=new URL(next);}catch{break;}
    }
    return u;
  }
  const isIp=h=>/^(?:\d{1,3}\.){3}\d{1,3}$/.test(h)||h.startsWith('[');
  // Router pages, dev servers and intranet names are never classified: the dataset has no such legitimate hosts.
  const isLocal=h=>!h.includes('.')||/^(?:10|127)\.|^192\.168\.|^169\.254\.|^172\.(?:1[6-9]|2\d|3[01])\.|^\[(?:::1|f[cd]|fe80)/.test(h)||/\.(?:local|localhost|lan|internal|home\.arpa|test)$/.test(h);
  function matches(name,list){return list.some(s=>name===s||name.endsWith('.'+s));}
  function isShortenerHost(h){return matches(String(h||'').toLowerCase(),SHORTENERS);}
  function isTrustedDownloadHost(h){return matches(String(h||'').toLowerCase(),TRUSTED_DOWNLOAD_HOSTS);}
  // Approximate registrable domain (eTLD+1) without shipping the Public Suffix List.
  function split(hostname){
    const h=String(hostname||'').toLowerCase().replace(/\.$/,'').replace(/^www\d{0,3}\./,'');
    if(!h)return null;if(isIp(h))return {host:h,site:h,name:h,suffix:'',ip:true,local:isLocal(h)};
    const labels=h.split('.');if(labels.length<2)return {host:h,site:h,name:h,suffix:'',ip:false,local:true};
    const last2=labels.slice(-2).join('.'),n=labels.length>=3&&(PLATFORMS.has(last2)||labels[labels.length-1].length===2&&SECOND_LEVEL.has(labels[labels.length-2]))?2:1;
    const suffix=labels.slice(-n).join('.'),name=labels[labels.length-n-1]||'';
    return {host:h,site:name?name+'.'+suffix:suffix,name,suffix,ip:false,local:isLocal(h)};
  }
  function site(value){const u=typeof value==='string'?unwrap(value):null;const parts=split(u?u.hostname:value);return parts?parts.site:null;}
  function fileName(value){try{const clean=decodeURIComponent(String(value).replace(/\+/g,' ')).split(/[?#]/)[0];return clean.split('/').pop().trim();}catch{return String(value).split(/[?#]/)[0].split('/').pop();}}
  // Flags downloads by the requested file name only: last path segment, or a file-like query parameter.
  function isMalwareUrl(value){
    if(typeof value!=='string')return false;
    if(/^\s*data:application\/(?:x-msdownload|x-msdos-program|octet-stream)/i.test(value))return true;
    const u=unwrap(value);if(!u)return false;
    if(isTrustedDownloadHost(u.hostname)&&!USER_FILE_RE.test(u.pathname))return false;
    if(MALWARE_EXT_RE.test(fileName(u.pathname)))return true;
    for(const [key,param] of u.searchParams){if(param.length>2048)continue;if((FILE_PARAMS.has(key.toLowerCase())||/^(?:https?:)?\/\//i.test(param))&&MALWARE_EXT_RE.test(fileName(param)))return true;}
    return false;
  }
  function longestConsonantRun(name){let best=0,run=0;for(const c of name){if(/[bcdfghjklmnpqrstvwxz]/.test(c)){run++;if(run>best)best=run;}else run=0;}return best;}
  function brandMisuse(name,siteName){for(const [token,hosts] of Object.entries(BRANDS))if(name.includes(token)&&name!==token&&!hosts.includes(siteName))return true;return false;}
  function vector(value,model){
    const u=unwrap(value);if(!u)return null;const parts=split(u.hostname);if(!parts||parts.local)return null;
    const name=parts.ip?'':parts.name,count=(s,re)=>(s.match(re)||[]).length,digits=count(name,/\d/g);
    const tld=model&&model.tld&&Object.prototype.hasOwnProperty.call(model.tld,parts.suffix)?model.tld[parts.suffix]:0;
    return [cap(name.length,40),cap(count(name,/-/g),4),digits/Math.max(1,name.length),cap(digits,8),cap(longestConsonantRun(name),8),cap(SENSITIVE.filter(t=>name.includes(t)).length,2),Number(!parts.ip&&brandMisuse(name,parts.site)),(Math.max(-4,Math.min(4,tld))+4)/8,Number(parts.ip),Number(parts.host.split('.').some(s=>s.startsWith('xn--')))];
  }
  const SITE_RE=/^[a-z0-9.:\[\]-]{1,253}$/;
  function validTld(table){if(!table||typeof table!=='object'||Array.isArray(table))return false;const entries=Object.entries(table);return entries.length<=600&&entries.every(([k,v])=>/^[a-z0-9-]{1,40}(?:\.[a-z0-9-]{1,40})?$/.test(k)&&Number.isFinite(v)&&Math.abs(v)<=10);}
  function validate(input){
    if(!input||input.format!==FORMAT||!Array.isArray(input.features)||input.features.length!==FEATURES.length||input.features.some((f,i)=>f!==FEATURES[i]))throw Error('Model ML tidak kompatibel (butuh format '+FORMAT+'; latih ulang dengan ml/train.cjs).');
    if(!Array.isArray(input.weights)||input.weights.length!==FEATURES.length||input.weights.some(n=>!Number.isFinite(n)||Math.abs(n)>100)||!Number.isFinite(input.bias)||Math.abs(input.bias)>100)throw Error('Bobot model tidak valid.');
    if(!Number.isFinite(input.threshold)||input.threshold<0.5||input.threshold>0.999)throw Error('Ambang model tidak valid.');
    if(!validTld(input.tld))throw Error('Tabel TLD model tidak valid.');
    if(typeof input.source!=='string'||input.source.length>2048||typeof input.license!=='string'||input.license.length>512)throw Error('Sumber dan lisensi model diperlukan.');
    // allow/deny hold sites a user confirmed through feedback exported to ml/user-feedback.json and trained in.
    for(const key of ['allow','deny'])if(input[key]!==undefined&&(!Array.isArray(input[key])||input[key].length>5000||input[key].some(v=>typeof v!=='string'||!SITE_RE.test(v))))throw Error('Daftar situs model tidak valid.');
    return {format:input.format,features:[...FEATURES],weights:[...input.weights],bias:input.bias,threshold:input.threshold,tld:{...input.tld},allow:[...(input.allow||[])],deny:[...(input.deny||[])],source:input.source,license:input.license};
  }
  const sigmoid=z=>1/(1+Math.exp(-Math.max(-40,Math.min(40,z))));
  function raw(model,x){let z=model.bias;for(let i=0;i<x.length;i++)z+=x[i]*model.weights[i];return sigmoid(z);}
  // A warning needs evidence in the name itself: some name signal, and a name-only score (suffix risk set to
  // neutral) of at least NAME_GATE. Suffix reputation alone (e.g. every .dev or web.app site) never warns.
  const NAME_GATE=0.5,TLD_INDEX=FEATURES.indexOf('tldRisk');
  function nameSignal(x){return !!x&&(x[1]>0||x[3]>0||x[4]>=5/8||x[5]>0||x[6]>0||x[8]>0||x[9]>0);}
  function gate(model,x){return nameSignal(x)&&raw(model,x.map((v,i)=>i===TLD_INDEX?0.5:v))>=NAME_GATE;}
  // Name patterns that outrank the suffix-driven score: a brand next to a sensitive word, or two sensitive words in a
  // hyphenated name. On the 323,586 legitimate hosts of the training set this rule matched none.
  const impersonation=x=>!!x&&((x[6]>0&&x[5]>0)||(x[5]>=1&&x[1]>0));
  function score(model,value){
    if(isMalwareUrl(value))return 0.99;const u=unwrap(value);if(!u)return null;
    const s=site(u.href);if(model.trusted?.has(s))return 0;if(model.reported?.has(s))return 0.99;
    if(isShortenerHost(u.hostname)&&!u.username&&!u.password)return 0.05;
    const x=vector(u.href,model);return x?raw(model,x):null;
  }
  function inspect(model,value){
    const u=unwrap(value),s=u&&site(u.href);
    if(s&&model.trusted?.has(s))return null;
    if(isMalwareUrl(value))return {level:'warning',source:'ml',malware:true,reasons:['Tautan langsung mengunduh file eksekusi (.exe, .apk, .scr, .bat, dll.) dari situs yang belum Anda percayai.']};
    if(s&&model.reported?.has(s))return {level:'warning',source:'ml',reported:true,reasons:['Anda pernah melaporkan situs ini sebagai phishing/berbahaya.']};
    const result=score(model,value);
    if(impersonation(vector(value,model)))return {level:'warning',source:'ml',score:Math.max(result??0,model.threshold),reasons:['Nama domain meniru merek atau memakai kata-kata khas phishing. Prediksi dapat keliru; tandai "Situs ini aman" agar blockAI belajar.']};
    return result!==null&&result>=model.threshold&&(model.reported?.has(s)||gate(model.gateModel||model,vector(value,model)))?{level:'warning',source:'ml',score:result,reasons:['Model ML lokal menemukan pola nama domain yang mirip phishing. Prediksi dapat keliru; tandai "Situs ini aman" agar blockAI belajar.']}:null;
  }
  // ---- On-device learning -------------------------------------------------------------------------------
  // Feedback nudges the logistic weights with SGD. Each step also replays bundled training samples and is
  // pulled back toward the shipped weights, so a stream of "safe" clicks cannot silence the model entirely.
  const MAX_SITES=1000;
  function modelId(model){let h=2166136261;for(const c of JSON.stringify([model.weights,model.bias,model.threshold,Object.keys(model.tld||{}).length])){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return (h>>>0).toString(16);}
  function freshState(){return {version:1,base:null,weights:null,bias:null,updates:0,trusted:[],reported:[],continues:{},visits:{},learned:[]};}
  function cleanState(input){
    const s=freshState();if(!input||typeof input!=='object')return s;
    const sites=list=>Array.isArray(list)?[...new Set(list.filter(v=>typeof v==='string'&&v.length<=253))].slice(-MAX_SITES):[];
    s.trusted=sites(input.trusted);s.reported=sites(input.reported);s.learned=sites(input.learned).slice(-2000);
    if(typeof input.base==='string'&&Array.isArray(input.weights)&&input.weights.length===FEATURES.length&&input.weights.every(Number.isFinite)&&Number.isFinite(input.bias)){s.base=input.base;s.weights=[...input.weights];s.bias=input.bias;}
    s.updates=Number.isInteger(input.updates)&&input.updates>=0?input.updates:0;
    for(const key of ['continues','visits'])if(input[key]&&typeof input[key]==='object')s[key]=Object.fromEntries(Object.entries(input[key]).slice(-500));
    return s;
  }
  function personalize(base,state){
    // The name gate stays on the shipped weights: learning moves the score, never the safeguard itself.
    const s=cleanState(state),reported=new Set([...(base.deny||[]),...s.reported].filter(v=>!s.trusted.includes(v))),model={...base,gateModel:{weights:base.weights,bias:base.bias},trusted:new Set([...(base.allow||[]).filter(v=>!s.reported.includes(v)),...s.trusted]),reported};
    if(s.base===modelId(base)&&s.weights){model.weights=s.weights.map((w,i)=>Math.max(-100,Math.min(100,w)));model.bias=Math.max(-100,Math.min(100,s.bias));}
    return model;
  }
  // Strips the per-user site lists before a model is handed to page-world scripts.
  function portable(model){return model?{format:model.format,features:model.features,weights:model.weights,bias:model.bias,threshold:model.threshold,tld:model.tld,allow:[],deny:[],source:model.source,license:model.license}:null;}
  // Feedback file written by the options page and read by ml/train.cjs (ml/user-feedback.json).
  function exportFeedback(state){const s=cleanState(state);return {format:'blockai-feedback-v1',exportedAt:new Date().toISOString(),trusted:s.trusted,reported:s.reported};}
  function importFeedback(state,input){
    if(!input||input.format!=='blockai-feedback-v1')throw Error('File bukan data pembelajaran blockAI.');
    const sites=list=>(Array.isArray(list)?list:[]).filter(v=>typeof v==='string'&&SITE_RE.test(v)).slice(0,MAX_SITES);
    const s=cleanState(state),trusted=sites(input.trusted),reported=sites(input.reported);
    for(const v of trusted){s.trusted=remember(s.trusted,v);s.reported=s.reported.filter(x=>x!==v);}
    for(const v of reported){s.reported=remember(s.reported,v);s.trusted=s.trusted.filter(x=>x!==v);}
    return s;
  }
  // Trust region: every learned weight stays within MAX_DELTA of the shipped weight (bias within half of it).
  // Per event, the L1 norm of the weight+bias change is scaled down to MAX_EVENT_SHIFT. Features lie in [0,1], so
  // one feedback moves the logit of any domain by at most MAX_EVENT_SHIFT: the trusted list silences the confirmed
  // site, while look-alikes sharing its pattern keep warning until many independent events agree.
  const MAX_DELTA=0.75,MAX_EVENT_SHIFT=0.1,clampTo=(v,center,d)=>Math.max(center-d,Math.min(center+d,v));
  function learn(base,state,url,label,{strength=1,replay=[],rate=0.1,prior=0.05,steps=4}={}){
    const s=cleanState(state),x=vector(url,base);if(!x||![0,1].includes(label))return s;
    const id=modelId(base);let w=s.base===id&&s.weights?[...s.weights]:[...base.weights],b=s.base===id&&s.weights?s.bias:base.bias;
    const w0=[...w],b0=b;
    // Replay draws equally from both classes: the bundled rows are grouped by label, so consecutive windows were
    // single-class and pushed the model toward the feedback label instead of anchoring it.
    const rows=replay.filter(r=>Array.isArray(r)&&r.length===FEATURES.length+1),pools=[0,1].map(y=>rows.filter(r=>r[FEATURES.length]===y)).filter(p=>p.length);
    for(let step=0;step<steps;step++){
      const grad=w.map(()=>0);let gb=0;const add=(row,y,weight)=>{let z=b;for(let i=0;i<w.length;i++)z+=w[i]*row[i];const e=(sigmoid(z)-y)*weight;gb+=e;for(let i=0;i<w.length;i++)grad[i]+=e*row[i];};
      add(x,label,strength);
      for(let k=0;k<8&&pools.length;k++){const pool=pools[k%pools.length],r=pool[(s.updates*97+step*4+(k>>1))%pool.length];add(r,r[FEATURES.length],0.25);}
      for(let i=0;i<w.length;i++)w[i]=clampTo(w[i]-rate*(grad[i]+prior*(w[i]-base.weights[i])),base.weights[i],MAX_DELTA);b=clampTo(b-rate*(gb+prior*(b-base.bias)),base.bias,MAX_DELTA/2);
    }
    // Scaling toward the starting point keeps the result inside the (convex) trust region.
    const shift=w.reduce((sum,v,i)=>sum+Math.abs(v-w0[i]),Math.abs(b-b0)),k=shift>MAX_EVENT_SHIFT?MAX_EVENT_SHIFT/shift:1;
    w=w.map((v,i)=>w0[i]+(v-w0[i])*k);b=b0+(b-b0)*k;
    s.base=id;s.weights=w;s.bias=b;s.updates++;return s;
  }
  const remember=(list,value)=>[...list.filter(v=>v!==value),value].slice(-MAX_SITES);
  // Applies one feedback event. Returns {state, changed, trusted?} without touching storage.
  function feedback(base,state,url,verdict,{replay=[],day=0,visitKey=''}={}){
    let s=cleanState(state);const name=site(url);if(!name)return {state:s,changed:false};
    if(verdict==='safe'){s.trusted=remember(s.trusted,name);s.reported=s.reported.filter(v=>v!==name);delete s.continues[name];return {state:learn(base,s,url,0,{replay}),changed:true,trusted:true};}
    if(verdict==='phishing'){s.reported=remember(s.reported,name);s.trusted=s.trusted.filter(v=>v!==name);return {state:learn(base,s,url,1,{replay}),changed:true};}
    if(s.trusted.includes(name))return {state:s,changed:false};
    if(verdict==='continue'){
      s.continues[name]=(Number(s.continues[name])||0)+1;
      if(s.continues[name]>=2&&!s.reported.includes(name)){delete s.continues[name];s.trusted=remember(s.trusted,name);return {state:learn(base,s,url,0,{replay,strength:0.5}),changed:true,trusted:true};}
      return {state:s,changed:true};
    }
    if(verdict==='leave'||verdict==='threat'){
      const key=verdict+':'+name;if(s.learned.includes(key))return {state:s,changed:false};
      s.learned=[...s.learned,key].slice(-2000);return {state:learn(base,s,url,1,{replay,strength:verdict==='threat'?0.5:0.3}),changed:true};
    }
    if(verdict==='visit'){
      // Counts distinct days per site under an opaque key; three separate days of normal use teach "legitimate".
      const key=visitKey||name,days=Array.isArray(s.visits[key])?s.visits[key]:[];if(days.includes(day))return {state:s,changed:false};
      s.visits[key]=[...days,day].slice(-3);if(s.visits[key].length<3||s.learned.includes('visit:'+key)||s.reported.includes(name))return {state:s,changed:true};
      s.learned=[...s.learned,'visit:'+key].slice(-2000);return {state:learn(base,s,url,0,{replay,strength:0.3}),changed:true};
    }
    return {state:s,changed:false};
  }
  const DEFAULT_MODEL=Object.freeze(/*MODEL*/{"format":"blockai-url-logistic-v2","features":["nameLength","nameHyphens","nameDigitRatio","nameDigits","consonantRun","sensitiveName","brandName","tldRisk","ipHost","punycode"],"weights":[0.3528890811162475,1.2798484662814114,0.6810105349790881,1.0721714397215814,0.22195231944581306,0.7607382017106592,0.7468376541737578,6.969828825560764,3.8999359459801926,-0.09671001648002304],"bias":-4.714821874338736,"threshold":0.75,"tld":{"com":-0.4779,"org":-1.5029,"net":-0.6007,"ru":-0.3888,"de":-1.4594,"web.app":5.3884,"firebaseapp.com":5.3702,"io":0.1789,"co.uk":-1.7793,"repl.co":4.8343,"com.br":-0.7042,"dev":2.7197,"fr":-1.3468,"it":-1.3721,"nl":-1.3706,"top":2.3371,"jp":-2.0506,"edu":-3.3804,"co.kr":-2.3103,"com.au":-1.0745,"ca":-1.6432,"info":0.5889,"pl":-0.4006,"cn":0.0109,"co":0.4517,"xyz":1.4517,"link":2.994,"weebly.com":4.2228,"in":-0.4168,"app":0.7899,"eu":-0.6651,"id":-2.0867,"gov":-3.1397,"es":-1.4522,"co.jp":-2.725,"us":-0.0439,"org.uk":-2.4177,"cc":0.307,"workers.dev":3.8035,"cz":-1.5824,"ch":-1.5439,"ai":-2.29,"me":-0.1614,"se":-1.943,"co.id":-2.1185,"be":-1.5818,"square.site":3.5597,"ga":3.4145,"shop":1.7633,"tv":-1.7806,"site":0.2728,"cf":3.3775,"ro":-1.1708,"ac.id":-2.435,"kr":-1.7828,"ml":3.3048,"at":-1.0387,"gr":-1.0471,"online":0.2321,"pro":0.7947,"biz":0.3006,"pages.dev":3.3436,"co.za":-0.265,"godaddysites.com":3.2982,"cloud":-0.6235,"no":-1.6959,"com.cn":-1.3268,"page":2.7375,"fi":-1.8578,"ir":-0.677,"gov.au":-2.2678,"ie":-1.939,"dk":-1.5676,"cl":-0.0469,"hu":-1.2466,"click":1.4704,"ac.uk":-2.154,"club":1.7376,"live":0.5731,"duckdns.org":2.9984,"pt":-0.6619,"vercel.app":2.9712,"fun":1.3861,"go.id":-1.5943,"github.io":2.8846,"sk":-1.5184,"com.tr":-0.5052,"sbs":2.1831,"gov.uk":-1.9595,"com.ar":0.0037,"glitch.me":2.7788,"vn":-0.6166,"wixsite.com":2.7447,"co.nz":-1.2931,"webflow.io":2.7331,"ua":-1.3698,"mil":-1.8349,"ws":1.456,"gov.in":-1.8011,"com.mx":-0.4905,"mx":-0.5625,"edu.cn":-1.6009,"org.au":-1.2988,"tech":-1.0513,"gq":2.582,"co.in":-0.5562,"vip":-0.204,"to":-0.5274,"cfd":1.7142,"hr":-1.5014,"or.kr":-0.9578,"com.tw":-1.3195,"co.il":-0.9437,"lt":-1.2919,"go.kr":-1.6266,"com.ua":0.2928,"rs":-1.1248,"space":0.0914,"appspot.com":2.3875,"gov.br":-1.3908,"bg":-1.5706,"ac.kr":-1.5561,"br":-1.2042,"store":0.2954,"gov.cn":-1.5265,"ac.jp":-1.5113,"win":0.6737,"kz":-1.0169,"si":-1.1411,"netlify.app":2.2266,"ne.jp":-1.2498,"by":-0.8216,"mobi":-0.7855,"arpa":-1.3982,"ac.in":-1.2156,"my.id":0.3702,"is":-0.7288,"lol":0.694,"icu":1.2887,"uz":-1.162,"gg":-0.6097,"cyou":1.2887,"fm":-1.0016,"tk":1.9051,"su":0.429,"digital":0.9924,"lv":-0.9238,"blogspot.com":2.0348,"nz":-0.7792,"com.my":-0.5271,"am":-0.6266,"uk":-0.6048,"network":-0.5825,"ee":-0.8612,"blog":-0.4603,"com.co":-0.2398,"pk":-0.437,"media":-0.1903,"help":1.6378,"go.jp":-1.1683,"world":0.2217,"lat":1.5224,"org.br":-0.4882,"tw":-0.2476,"or.jp":-1.1243,"net.id":-1.1015,"com.sg":-0.2212,"gov.tw":-1.0782,"one":-0.1942,"ae":-0.1942,"my":-0.7228,"com.vn":0.1224,"news":-0.4375,"sch.id":-0.6978,"host":-0.1663,"edu.tw":-1.0544,"life":0.1528,"sh":0.3451,"hk":-0.3562,"im":-0.4945,"edu.au":-1.0049,"ph":-0.4945,"pe":-0.2281,"asia":-0.1987,"org.nz":-0.9529,"co.ke":0.3866,"art":0.2844,"pw":0.5246,"az":-0.9258,"net.au":-0.7327,"com.ph":-0.5622,"jimdosite.com":1.5633,"goog":1.3553,"gov.co":-0.898,"ge":-0.2365,"gd":1.3553,"cat":-0.704,"tr":-0.5328,"so":0.3959,"wiki":-0.5024,"org.cn":-0.5024,"gob.mx":-0.8693,"ba":-0.2041,"com.hk":-0.6746,"website":0.9099,"bz":0.8097,"games":-0.8693,"lu":-0.8693},"allow":[],"deny":[],"source":"Prasad and Chandra (2024), UCI PhiUSIIL, https://doi.org/10.1016/j.cose.2023.103545; Tranco top sites, https://tranco-list.eu; malware-filter phishing and URLhaus domain lists, https://gitlab.com/malware-filter","license":"CC BY 4.0 (PhiUSIIL); see THIRD-PARTY-NOTICES.md"}/*END*/);
  const api={FORMAT,FEATURES,nameSignal,gate,DEFAULT_MODEL,isMalwareUrl,isShortenerHost,site,split,vector,validate,score,inspect,modelId,freshState,cleanState,personalize,portable,learn,feedback,exportFeedback,importFeedback};root.BlockAIPhishingML=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);
