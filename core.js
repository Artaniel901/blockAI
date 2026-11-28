(function (root) {
  'use strict';
  const SUBREQUESTS=['sub_frame','stylesheet','script','image','font','object','xmlhttprequest','ping','media','websocket','other'];
  const PROFILE_KEYS=['ads','trackers','cosmetic','popups','phishing','hideCookieBanners','mlPhishing'];
  // Registry-controlled government suffixes and essential payment gateways; matched only at a label boundary.
  const GOV_SUFFIXES=['go.id','mil.id','desa.id','gov','mil','gov.uk','gov.au','gov.sg','gov.my','gov.in','gov.br','gov.ph','go.th','go.jp','go.kr','gc.ca','gouv.fr','gob.mx','europa.eu'];
  const PAYMENT_HOSTS=['tosspayments.com','toss.im','midtrans.com','veritrans.co.id','xendit.co','doku.com','finpay.co.id','faspay.co.id','oyindonesia.com','nicepay.co.id','prismalink.co.id','espay.id','stripe.com','paypal.com','adyen.com','checkout.com','braintreegateway.com'];
  // YouTube checks its own ad delivery and tells Free accounts that ad blockers are not allowed when its ads or ad
  // measurement are blocked, rewritten, hidden or skipped. blockAI leaves all of that to YouTube's own player.
  const YOUTUBE_HOSTS=['youtube.com','youtube-nocookie.com','youtubekids.com'];
  const SHORTENER_HOSTS=['bit.ly','bitly.com','s.id','tinyurl.com','t.co','lnkd.in','rb.gy','cutt.ly','is.gd','v.gd','rebrand.ly','shorturl.at','tiny.cc','ow.ly','buff.ly','linktr.ee','forms.gle','g.co','goo.gl','youtu.be','wa.me','t.me'];
  const REDIRECT_WRAPPERS=[
    {hosts:['google.com','youtube.com'],paths:['/url','/redirect'],params:['q','url']},
    {hosts:['facebook.com','instagram.com','messenger.com'],paths:['/l.php','/'],params:['u']},
    {hosts:['linkedin.com'],paths:['/safety/go'],params:['url']},
    {hosts:['outlook.office.com','protection.outlook.com'],paths:null,params:['url']}
  ];
  const DEFAULTS={enabled:true,ads:true,trackers:true,cosmetic:true,popups:true,phishing:true,hideCookieBanners:false,mlPhishing:true,autoGov:true,autoRisk:true,threatFeed:true,activityLog:true,siteProfiles:[],sitePopups:[],mode:'balanced',strictPopupSites:['ovagames.com','idlixku.com'],excludedSites:[],customAds:[],threatDomains:[],threatUrls:[],cosmeticRules:[]};
  function host(value) {
    if(typeof value!=='string')throw new Error('Domain harus berupa teks.');
    const text=value.trim().toLowerCase();
    if(!text||text.length>253||/[\s/\\:@?#*|^]/.test(text))throw new Error('Masukkan domain tanpa protokol, path, port, atau wildcard.');
    const parsed=new URL('https://'+text);
    const name=parsed.hostname.replace(/\.$/,'');
    if(name!==text.replace(/\.$/,'')||!name.split('.').every(p=>/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(p)))throw new Error('Domain tidak valid. Gunakan bentuk ASCII untuk domain internasional.');
    if(!name.includes('.')&&name!=='localhost')throw new Error('Gunakan nama domain lengkap.');
    return name;
  }
  function matchesHost(name,domain){return name===domain||name.endsWith('.'+domain);}
  function webUrl(value){const u=new URL(value);if(!['http:','https:'].includes(u.protocol)||u.username||u.password)throw new Error('Gunakan URL HTTP/HTTPS tanpa kredensial.');u.hash='';return u.href;}
  function unique(values){return [...new Set(values)];}
  function siteScope(value){return host(value).replace(/^www\./,'');}
  function profileSettings(value){
    if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Profil situs harus berupa objek.');
    const result={};for(const [key,v] of Object.entries(value)){
      if(PROFILE_KEYS.includes(key)&&typeof v==='boolean')result[key]=v;
      else if(key==='popupMode'&&['balanced','strict'].includes(v))result[key]=v;
      else throw new Error('Pengaturan profil situs tidak valid: '+key);
    }return result;
  }
  function profileFor(settings,name){return (settings.siteProfiles||[]).filter(p=>matchesHost(name,p.host)).sort((a,b)=>b.host.length-a.host.length)[0]||null;}
  function isGovernment(name){const h=String(name||'').toLowerCase().replace(/\.$/,'');return !!h&&GOV_SUFFIXES.some(s=>matchesHost(h,s));}
  function isPaymentGateway(name){const h=String(name||'').toLowerCase().replace(/\.$/,'');return !!h&&PAYMENT_HOSTS.some(s=>matchesHost(h,s));}
  function isShortener(name){const h=String(name||'').toLowerCase().replace(/\.$/,'');return !!h&&SHORTENER_HOSTS.some(s=>matchesHost(h,s));}
  function isEssentialSite(name){return isGovernment(name)||isPaymentGateway(name);}
  function isYouTube(name){const h=String(name||'').toLowerCase().replace(/\.$/,'');return !!h&&YOUTUBE_HOSTS.some(s=>matchesHost(h,s));}
  // YouTube's ads stay untouched unless the user saved a YouTube site profile that switches Iklan or Tracker on.
  // Global switches and automatic modes never turn them on there.
  function youtubeChoice(settings,name){const s=profileFor(settings,name)?.settings||{};return {ads:s.ads===true,trackers:s.trackers===true};}
  function youtubeAdHosts(settings){return (settings.siteProfiles||[]).filter(p=>isYouTube(p.host)&&p.settings.ads===true).map(p=>p.host);}
  function unwrapUrl(value,base){
    let current;try{current=new URL(value,base);}catch{return null;}
    for(let depth=0;depth<3;depth++){
      const hostName=current.hostname.toLowerCase();
      const rule=REDIRECT_WRAPPERS.find(w=>w.hosts.some(d=>matchesHost(hostName,d))&&(!w.paths||w.paths.includes(current.pathname)));
      if(!rule)break;
      let target=null;for(const k of rule.params){const v=current.searchParams.get(k);if(v&&/^https?:\/\//i.test(v)){target=v;break;}}
      if(!target)break;
      try{current=new URL(target);}catch{break;}
    }
    return current;
  }
  // signals.risk comes from the page's own URL check (rules, threat list or local ML model).
  function effectiveSettings(settings,name,signals={}){
    const profile=profileFor(settings,name),result={...settings,...profile?.settings};
    const legacy=(settings.sitePopups||[]).find(p=>p.host===name);
    if(!profile&&legacy)result.popups=legacy.block;
    result.popupMode=profile?.settings.popupMode||((!profile&&legacy?.block===true)||settings.strictPopupSites.some(d=>matchesHost(name,d))?'strict':settings.mode);
    result.auto=null;
    // A saved site profile is an explicit user choice and always wins over automatic modes.
    if(!profile&&!legacy){
      if(settings.autoGov&&isGovernment(name)){Object.assign(result,{popups:false,cosmetic:false,hideCookieBanners:false,popupMode:'balanced'});result.auto='government';}
      else if(settings.autoGov&&isPaymentGateway(name)){Object.assign(result,{popups:false,cosmetic:false,hideCookieBanners:false,popupMode:'balanced'});result.auto='payment';}
      else if(settings.autoRisk&&signals.risk){Object.assign(result,{ads:true,trackers:true,cosmetic:true,popups:true,phishing:true,popupMode:'strict'});result.auto='risk';}
    }
    if(isYouTube(name))Object.assign(result,youtubeChoice(settings,name));
    return result;
  }
  function normalize(input={}){
    if(!input||typeof input!=='object'||Array.isArray(input))throw new Error('Konfigurasi harus berupa objek JSON.');
    const out={...DEFAULTS};for(const key of ['enabled','ads','trackers','cosmetic','popups','phishing','hideCookieBanners','mlPhishing','autoGov','autoRisk','threatFeed','activityLog'])if(typeof input[key]==='boolean')out[key]=input[key];
    if(input.sitePopups!==undefined&&!Array.isArray(input.sitePopups))throw new Error('Pengaturan popup situs harus berupa daftar.');
    if((input.sitePopups||[]).length>300)throw new Error('Batas pengaturan popup: 300 situs.');
    const siteMap=new Map();for(const item of input.sitePopups||[]){if(!item||typeof item.block!=='boolean')throw new Error('Pengaturan popup situs tidak valid.');siteMap.set(host(item.host),item.block);}
    out.sitePopups=[...siteMap].map(([host,block])=>({host,block}));
    if(input.siteProfiles!==undefined&&!Array.isArray(input.siteProfiles))throw new Error('Daftar profil situs tidak valid.');
    if((input.siteProfiles||[]).length>300)throw new Error('Batas profil: 300 situs.');
    const profiles=new Map();for(const p of input.siteProfiles||[]){if(!p)throw new Error('Profil situs tidak valid.');profiles.set(siteScope(p.host),profileSettings(p.settings));}
    out.siteProfiles=[...profiles].map(([host,settings])=>({host,settings}));
    out.mode=input.mode==='strict'?'strict':'balanced';
    for(const [key,limit] of [['strictPopupSites',300],['excludedSites',300],['customAds',3000],['threatDomains',1000]]){
      if(input[key]!==undefined&&!Array.isArray(input[key]))throw new Error('Format daftar domain tidak valid.');
      out[key]=unique((input[key]??DEFAULTS[key]).map(host));if(out[key].length>limit)throw new Error(`Batas ${key}: ${limit} domain.`);
    }
    if(input.threatUrls!==undefined&&!Array.isArray(input.threatUrls))throw new Error('Format daftar URL tidak valid.');
    out.threatUrls=unique((input.threatUrls||[]).map(webUrl));if(out.threatUrls.length>500)throw new Error('Batas URL ancaman: 500.');
    if(input.cosmeticRules!==undefined&&!Array.isArray(input.cosmeticRules))throw new Error('Format aturan elemen tidak valid.');
    out.cosmeticRules=(input.cosmeticRules||[]).map(r=>{
      if(!r||typeof r.selector!=='string'||!r.selector.trim()||r.selector.length>500||/[{}\r\n]/.test(r.selector))throw new Error('Selector elemen tidak valid.');
      return {host:host(r.host),selector:r.selector.trim()};
    });if(out.cosmeticRules.length>1000)throw new Error('Batas aturan elemen: 1.000.');
    return out;
  }
  // Selectors from the regional lists, looked up by hostname so a page receives only its own site's rules.
  function siteSelectors(seed,name,topName=name,settings=null){
    const table=seed.siteCosmetic,out=[],youtube=[name,topName].find(isYouTube);
    if(!table||(youtube&&!(settings&&youtubeChoice(settings,youtube).ads)))return out;
    const parts=String(name||'').split('.');
    for(let i=0;i<parts.length-1;i++){const key=parts.slice(i).join('.');if(Object.hasOwn(table,key))out.push(...table[key]);}
    return out;
  }
  // ancestors: hostnames of the frame's ancestors, parent first (location.ancestorOrigins order).
  function pagePolicy(settings,name,seed,topName=name,signals={},ancestors=[]){
    const effective=effectiveSettings(settings,topName,signals);
    // A YouTube player embedded in another site counts as YouTube too, and so does every frame nested inside one.
    // Such frames follow the nearest YouTube host's own choice.
    const youtubeHost=[name,...(ancestors||[]),topName].find(isYouTube),youtube=!!youtubeHost;
    if(youtube)Object.assign(effective,youtubeChoice(settings,youtubeHost));
    const filtered=settings.enabled&&!settings.excludedSites.some(d=>matchesHost(name,d)||matchesHost(topName,d));
    const popups=filtered&&effective.popups;
    const mode=settings.strictPopupSites.some(d=>matchesHost(name,d)||matchesHost(topName,d))?'strict':settings.mode;
    return {filtered,youtube,auto:effective.auto,autoRisk:!!(settings.enabled&&settings.autoRisk),ads:filtered&&effective.ads,cosmetic:filtered&&effective.cosmetic,popups,security:settings.enabled&&effective.phishing,mlPhishing:settings.enabled&&effective.phishing&&effective.mlPhishing,mode,popupMode:effective.popupMode,hideCookieBanners:filtered&&effective.hideCookieBanners,
      selectors:filtered?[...(effective.cosmetic&&(!youtube||effective.ads)?seed.cosmetic:[]),...(popups?seed.popups:[]),...(effective.hideCookieBanners?seed.cookies:[]),...(effective.cosmetic?settings.cosmeticRules.filter(r=>matchesHost(name,r.host)).map(r=>r.selector):[])]:[],
      popupDomains:filtered?[...(effective.ads?seed.ads:[]),...(effective.trackers?seed.trackers:[]),...settings.customAds]:[],threatDomains:settings.enabled&&effective.phishing?settings.threatDomains:[],threatUrls:settings.enabled&&effective.phishing?settings.threatUrls:[]};
  }
  function regexEscape(value){return value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');}
  function networkProfileRules(settings,name,seed,scope,signals={}){
    if(!settings.enabled||(!profileFor(settings,name)&&!scope.tabIds))return [];
    const effective=effectiveSettings(settings,name,signals),rules=[];
    const allow=scope.tabIds?850:600,block=scope.tabIds?900:650;
    for(const [key,domains] of [['ads',unique([...(seed.ads||[]),...settings.customAds])],['trackers',seed.trackers||[]]])if(domains.length)rules.push({priority:effective[key]?block:allow,action:{type:effective[key]?'block':'allow'},condition:{...scope,requestDomains:domains,resourceTypes:SUBREQUESTS}});
    if(!effective.ads&&matchesHost(name,'ovagames.com'))rules.push({priority:allow,action:{type:'allow'},condition:{...scope,domainType:'thirdParty',resourceTypes:['script']}});
    if(scope.tabIds&&settings.threatDomains.length)rules.push({priority:effective.phishing?2300:2200,action:{type:effective.phishing?'block':'allow'},condition:{...scope,requestDomains:settings.threatDomains,resourceTypes:SUBREQUESTS}});
    return rules;
  }
  function buildDynamic(settings,blockedPage,seed={ads:[],trackers:[]}){
    if(!settings.enabled)return [];
    const rules=[];let id=100000;
    for(const domain of settings.excludedSites)rules.push({id:id++,priority:1000,action:{type:'allowAllRequests'},condition:{requestDomains:[domain],resourceTypes:['main_frame']}});
    id=200000;
    if(settings.ads)for(const domain of settings.customAds)rules.push({id:id++,priority:10,action:{type:'block'},condition:{requestDomains:[domain],resourceTypes:SUBREQUESTS}});
    // Runtime observation found rotating third-party loaders on this site.
    if(settings.ads)rules.push({id:500000,priority:20,action:{type:'block'},condition:{initiatorDomains:['ovagames.com'],domainType:'thirdParty',excludedRequestDomains:['facebook.net','fbcdn.net','challenges.cloudflare.com'],resourceTypes:['script']}});
    // YouTube pages, embedded players and their workers: above every ad/tracker rule (static 1-3, profiles up to 900),
    // below threat blocking (2000+), so YouTube's ads and ad measurement reach its player unchanged.
    // A saved YouTube profile with Iklan or Tracker on leaves these rules; its own profile rules then apply.
    const youtubeOn=(settings.siteProfiles||[]).filter(p=>isYouTube(p.host)).map(p=>({host:p.host,...youtubeChoice(settings,p.host)}));
    const optedIn=youtubeOn.filter(p=>p.ads||p.trackers).map(p=>p.host);
    rules.push({id:500001,priority:1000,action:{type:'allowAllRequests'},condition:{requestDomains:YOUTUBE_HOSTS,...(optedIn.length?{excludedRequestDomains:optedIn}:{}),resourceTypes:['main_frame','sub_frame']}});
    rules.push({id:500002,priority:1000,action:{type:'allow'},condition:{initiatorDomains:YOUTUBE_HOSTS,...(optedIn.length?{excludedInitiatorDomains:optedIn}:{}),resourceTypes:SUBREQUESTS}});
    // Inside an opted-in host, whatever the profile leaves off keeps passing the static lists (priority 1-3),
    // while the profile's own blocking (650) still wins over this rule.
    id=500003;
    for(const p of youtubeOn){
      if((p.ads&&p.trackers)||!optedIn.some(h=>matchesHost(p.host,h)))continue;
      const children=youtubeOn.filter(c=>c.host!==p.host&&matchesHost(c.host,p.host)).map(c=>c.host);
      rules.push({id:id++,priority:5,action:{type:'allow'},condition:{initiatorDomains:[p.host],...(children.length?{excludedInitiatorDomains:children}:{}),resourceTypes:SUBREQUESTS}});
    }
    id=600000;
    for(const profile of settings.siteProfiles||[]){
      const children=settings.siteProfiles.filter(p=>p.host!==profile.host&&matchesHost(p.host,profile.host)).map(p=>p.host);
      const scope={initiatorDomains:[profile.host],...(children.length?{excludedInitiatorDomains:children}:{})};
      for(const rule of networkProfileRules(settings,profile.host,seed,scope))rules.push({...rule,id:id++});
    }
    id=300000;
    if(settings.phishing){
      for(const domain of settings.threatDomains){
        rules.push({id:id++,priority:2000,action:{type:'redirect',redirect:{url:blockedPage}},condition:{requestDomains:[domain],resourceTypes:['main_frame']}});
        rules.push({id:id++,priority:2000,action:{type:'block'},condition:{requestDomains:[domain],resourceTypes:SUBREQUESTS}});
      }
      id=400000;for(const url of settings.threatUrls)rules.push({id:id++,priority:2000,action:{type:'redirect',redirect:{url:blockedPage}},condition:{regexFilter:'^'+regexEscape(url)+'$',isUrlFilterCaseSensitive:true,resourceTypes:['main_frame']}});
    }
    id=800000;
    for(const profile of settings.siteProfiles||[]){
      const effective=effectiveSettings(settings,profile.host),children=settings.siteProfiles.filter(p=>p.host!==profile.host&&matchesHost(p.host,profile.host)).map(p=>p.host);
      const exclusions=children.length?{excludedRequestDomains:children}:{};
      if(!effective.phishing){rules.push({id:id++,priority:2400,action:{type:'allow'},condition:{requestDomains:[profile.host],...exclusions,resourceTypes:['main_frame']}});continue;}
      if(settings.phishing)continue;
      for(const threat of settings.threatDomains){if(!matchesHost(profile.host,threat)&&!matchesHost(threat,profile.host))continue;const domain=matchesHost(profile.host,threat)?profile.host:threat;rules.push({id:id++,priority:2300,action:{type:'redirect',redirect:{url:blockedPage}},condition:{requestDomains:[domain],...exclusions,resourceTypes:['main_frame']}});}
      for(const url of settings.threatUrls)if(matchesHost(new URL(url).hostname,profile.host))rules.push({id:id++,priority:2300,action:{type:'redirect',redirect:{url:blockedPage}},condition:{regexFilter:'^'+regexEscape(url)+'$',isUrlFilterCaseSensitive:true,...exclusions,resourceTypes:['main_frame']}});
    }
    return rules;
  }
  function compileStatic(domains){return unique(domains).map((domain,i)=>({id:i+1,priority:1,action:{type:'block'},condition:{requestDomains:[host(domain)],resourceTypes:SUBREQUESTS}}));}
  // Cyrillic and Greek letters that render like Latin ones.
  const CONFUSABLES={'а':'a','е':'e','о':'o','р':'p','с':'c','у':'y','х':'x','і':'i','ј':'j','ѕ':'s','һ':'h','ԁ':'d','ԛ':'q','ԝ':'w','ӏ':'l','ɑ':'a','α':'a','ο':'o','ρ':'p','ι':'i','κ':'k','ν':'v','τ':'t'};
  // RFC 3492 Punycode decoder for the part after "xn--". Returns null on malformed input.
  function decodePunycode(input){
    const out=[],split=input.lastIndexOf('-');
    for(const c of input.slice(0,Math.max(0,split)))out.push(c.codePointAt(0));
    let n=128,i=0,bias=72,pos=split>0?split+1:0;
    while(pos<input.length){
      const start=i;let w=1;
      for(let k=36;;k+=36){
        if(pos>=input.length)return null;
        const c=input.charCodeAt(pos++),digit=c>=97&&c<=122?c-97:c>=48&&c<=57?c-22:-1;if(digit<0)return null;
        i+=digit*w;const t=k<=bias?1:k>=bias+26?26:k-bias;if(digit<t)break;w*=36-t;
        if(!Number.isSafeInteger(i)||!Number.isSafeInteger(w))return null;
      }
      const size=out.length+1;let delta=start===0?Math.floor((i-start)/700):Math.floor((i-start)/2);delta+=Math.floor(delta/size);
      let k=0;while(delta>455){delta=Math.floor(delta/35);k+=36;}
      bias=k+Math.floor(36*delta/(delta+38));n+=Math.floor(i/size);i%=size;
      if(n>0x10ffff)return null;
      out.splice(i++,0,n);
    }
    return String.fromCodePoint(...out);
  }
  // Decodes punycode labels. mixed: one label combines Latin with Cyrillic/Greek, which real names almost never do.
  // skeleton: the hostname with lookalike letters mapped to Latin, set only when such a letter was present.
  function homograph(name){
    let mixed=false,lookalike=false;
    const labels=name.split('.').map(label=>{
      if(!label.startsWith('xn--'))return label;
      const text=decodePunycode(label.slice(4));if(!text)return label;
      if(/[a-z]/.test(text)&&/[Ͱ-ϿЀ-ԯ]/.test(text))mixed=true;
      const mapped=[...text].map(c=>CONFUSABLES[c]||c).join('');if(mapped!==text)lookalike=true;
      return mapped;
    });
    return {mixed,skeleton:lookalike?labels.join('.'):''};
  }
  function inspectLink(value,context={},seed={brands:[]}){
    const u=unwrapUrl(value,context.base);if(!u)return {level:'unknown',score:0,reasons:['URL tidak dapat dibaca.']};
    if(!['http:','https:'].includes(u.protocol))return {level:'ignored',score:0,reasons:[]};
    const name=u.hostname.toLowerCase(),normalized=new URL(u.href);normalized.hash='';const reasons=[];let score=0;
    if((context.threatDomains||[]).some(d=>matchesHost(name,d))||(context.threatUrls||[]).includes(normalized.href))return {level:'blocked',score:100,reasons:['Alamat ada dalam daftar ancaman yang Anda impor.'],host:name};
    if(isShortener(name)&&!u.username&&!u.password)return {level:'unlisted',score:0,reasons:[],host:name,shortener:true};
    if(globalThis.BlockAIPhishingML?.isMalwareUrl?.(u.href)){score+=75;reasons.push('Tautan mengarah ke unduhan file eksekusi / potensi malware (.exe, .apk, .scr, .bat, dll.).');}
    const path=u.pathname.toLowerCase(),sensitive=/login|signin|sign-in|verify|verification|password|wallet|payment|account|secure|otp|masuk|verifikasi|sandi|akun|pembayaran/.test(name+' '+path+' '+(context.label||'').toLowerCase());
    if(u.username||u.password){score+=65;reasons.push('URL menyisipkan nama pengguna sebelum domain tujuan.');}
    if(/^\d+\.\d+\.\d+\.\d+$/.test(name)&&sensitive){score+=45;reasons.push('Halaman login/pembayaran memakai alamat IP, bukan nama situs.');}
    if(u.protocol==='http:'&&sensitive){score+=25;reasons.push('Tautan login/pembayaran tidak memakai HTTPS.');}
    if(name.includes('xn--')){score+=15;reasons.push('Domain internasional berbentuk punycode; periksa ejaannya.');}
    const look=homograph(name),hostSensitive=/login|signin|sign-in|verify|verification|password|wallet|payment|account|secure|otp|masuk|verifikasi|sandi|akun|pembayaran|update|konfirmasi|bonus|hadiah|promo|undian|klaim|claim|gratis|mobile/.test(name);
    const mentions=(brand,target,tokens,words)=>(tokens&&(brand.tokens||[]).some(t=>target.includes(t)))||(words&&(brand.words||[]).some(w=>target.split(/[.-]/).includes(w)));
    if(look.mixed){score+=65;reasons.push('Nama domain mencampur huruf Latin dengan huruf Cyrillic/Yunani yang bentuknya mirip.');}
    else if(look.skeleton){
      // The official-host check is skipped on purpose: a lookalike of the official domain is the attack itself.
      const imitated=(seed.brands||[]).find(brand=>mentions(brand,look.skeleton,true,true));
      if(imitated){score+=65;reasons.push(`Nama domain meniru ${imitated.name} memakai huruf yang bentuknya mirip.`);}
    }
    for(const brand of seed.brands||[]){
      const official=brand.hosts.some(d=>matchesHost(name,d));
      if(!official&&mentions(brand,name,sensitive,hostSensitive)){score+=65;reasons.push(`Nama ${brand.name} muncul pada domain lain dalam konteks login.`);break;}
    }
    const label=String(context.label||'').trim();
    if(/^(?:https?:\/\/|www\.)[^\s]+$/i.test(label)){
      try{
        const visible=unwrapUrl(label.startsWith('www.')?'https://'+label:label);
        if(visible&&visible.hostname.toLowerCase()!==name&&siteScope(visible.hostname)!==siteScope(name)&&!isShortener(name)&&!isShortener(visible.hostname)){
          score+=60;reasons.push('Domain yang ditampilkan pada tautan berbeda dari tujuan sebenarnya.');
        }
      }catch{}
    }
    if(name.split('.').length>=6&&sensitive){score+=15;reasons.push('Alamat memakai banyak subdomain dalam konteks login.');}
    if(sensitive&&name.split('-').length>=5){score+=15;reasons.push('Nama domain sangat panjang dan banyak tanda hubung.');}
    score=Math.min(score,99);const threshold=context.mode==='strict'?45:60;
    return {level:score>=threshold?'warning':'unlisted',score,reasons,host:name};
  }
  function parseDomains(text){
    const accepted=[],rejected=[];
    for(const original of String(text).split(/\r?\n/)){let line=original.trim();if(!line||/^[!#[]/.test(line))continue;
      line=line.replace(/\s+#.*$/,'');
      const hosts=line.match(/^(?:0\.0\.0\.0|127\.0\.0\.1|::1)\s+([^\s]+)$/);if(hosts)line=hosts[1];
      if(line.startsWith('||')&&line.endsWith('^')&&!line.includes('$'))line=line.slice(2,-1);
      try{accepted.push(host(line));}catch{rejected.push(original);}
    }
    return {domains:unique(accepted),rejected};
  }
  function parseThreats(text){const domains=[],urls=[],rejected=[];
    for(const original of String(text).split(/\r?\n/)){const line=original.trim();if(!line||line.startsWith('#')||line.startsWith('!'))continue;
      try{if(/^https?:\/\//i.test(line))urls.push(webUrl(line));else domains.push(host(line));}catch{rejected.push(original);}}
    return {domains:unique(domains),urls:unique(urls),rejected};
  }
  const api={siteSelectors,DEFAULTS,PROFILE_KEYS,SUBREQUESTS,GOV_SUFFIXES,PAYMENT_HOSTS,SHORTENER_HOSTS,YOUTUBE_HOSTS,youtubeAdHosts,isGovernment,isPaymentGateway,isShortener,isEssentialSite,isYouTube,unwrapUrl,host,siteScope,profileSettings,profileFor,effectiveSettings,networkProfileRules,matchesHost,webUrl,normalize,pagePolicy,buildDynamic,compileStatic,inspectLink,parseDomains,parseThreats};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.BlockAICore=api;
})(globalThis);
