(() => {
  'use strict';
  const C=globalThis.BlockAICore,S=globalThis.BlockAISeed;
  const countedWarnings=new Set();
  let policy={selectors:[],security:false},style,observer,scanTimer,reportTimer,popupCount=0,hiddenCount=0,picker=null,warning=null,warningML=false,mlModel=null,checkedPage='',signals={},reportedRisk='';
  const counted=new WeakSet(),marked=new Map();let inspectedLinks=new WeakMap();
  const safety=globalThis.BlockAIElementSafety,hiddenNodes=new Set();
  const viewport=()=>({width:innerWidth,height:innerHeight});
  function isTinyBaitNode(node){
    if(!node||node.nodeType!==1)return false;
    if(node.id==='ad-banner'||node.classList?.contains('banner-captcha')||node.classList?.contains('banner-inner')||node.classList?.contains('adsbox'))return true;
    if(node.tagName==='DIV'&&node.classList?.contains('ad-banner')&&!node.querySelector('iframe,img,video')&&(node.textContent||'').trim().length===0)return true;
    return false;
  }
  // The regional lists stay in the worker; each frame asks once for its own site's rules instead of loading them all.
  let regionalSelectors=[],regionalRequested=false;
  // YouTube frames, including frames nested in a YouTube player on another site, get no regional ad rules.
  function requestRegional(){if(regionalRequested||(policy.youtube&&!policy.ads))return;regionalRequested=true;message({type:'site_selectors'}).then(list=>{if(Array.isArray(list)&&list.length){regionalSelectors=list;scan();}}).catch(()=>{regionalRequested=false;});}
  function filterElements(){
    // Measure with our previous hiding removed, so an old wrapper rule can be rejected.
    for(const node of hiddenNodes)node.removeAttribute('data-blockai-hidden');hiddenNodes.clear();
    const selectors=[...(policy.selectors||[]),...(policy.filtered&&policy.cosmetic&&(!policy.youtube||policy.ads)?regionalSelectors:[])];
    for(const selector of selectors){const check=safety.validate(document,selector,viewport());if(!check.ok)continue;for(const node of check.nodes){if(isTinyBaitNode(node))continue;node.setAttribute('data-blockai-hidden','');hiddenNodes.add(node);if(!counted.has(node)){counted.add(node);hiddenCount++;}}}
    if(policy.filtered&&policy.ads&&policy.cosmetic)for(const node of globalThis.BlockAISiteAds.candidates(document,location.hostname)){
      if(safety.reason(node,viewport())||isTinyBaitNode(node))continue;node.setAttribute('data-blockai-hidden','');hiddenNodes.add(node);if(!counted.has(node)){counted.add(node);hiddenCount++;}
    }
    // YouTube's own ad-blocker warning stays visible, so the user sees the real playback state.
    if(policy.filtered&&policy.ads&&!policy.youtube)sweepAntiAdblockAndShortlinks();
  }
  const ANTI_ADBLOCK_TEXT=/(?:ads?\s*blocker\s*detected|we\s+have\s+detected\s+that\s+you\s+are\s+using\s+extensions\s+to\s+block\s+ads|please\s+support\s+us\s+by\s+disabling\s+(?:these|your)\s+ads?\s*blocker|disable\s+(?:your\s+)?ad\s*blocker\s+to\s+continue|matikan\s+adblock\s+untuk\s+melanjutkan)/i;
  const CONTINUE_BTN_TEXT=/^(?:continue|get\s*link|go\s*to\s*link|lanjut(?:kan)?|menuju\s*link|visit\s*link|buka\s*link|skip\s*ad)$/i;
  function extractEncodedTarget(){
    try{
      const u=new URL(location.href);
      for(const key of ['url','go','r','link','site','dest','to','out','target']){
        const raw=u.searchParams.get(key);if(!raw)continue;
        for(const candidate of [raw,(()=>{try{return atob(raw.replace(/-/g,'+').replace(/_/g,'/'));}catch{return '';}})()]){
          if(/^https?:\/\/[^\s"'<>]+$/i.test(candidate)){
            const parsed=new URL(candidate);
            if(parsed.hostname&&parsed.hostname!==location.hostname)return parsed.href;
          }
        }
      }
    }catch{}
    return null;
  }
  function sweepAntiAdblockAndShortlinks(){
    if(!document.body)return;
    let modalRemoved=false;
    for(const node of document.body.querySelectorAll('div,section,aside,dialog')){
      if(node.hasAttribute('data-blockai-adblock-modal')||node.closest('[data-blockai-ui]'))continue;
      const text=(node.textContent||'').trim();
      if(text.length<18||text.length>800||!ANTI_ADBLOCK_TEXT.test(text))continue;
      if(node.querySelector('main,article,video,#btn-main,#get-link'))continue;
      let target=node;
      while(target.parentElement&&target.parentElement!==document.body){
        const p=target.parentElement;
        if(p.querySelector('main,article,video,#btn-main,#get-link')||(p.textContent||'').trim().length>900)break;
        target=p;
      }
      target.setAttribute('data-blockai-adblock-modal','');modalRemoved=true;
      if(!counted.has(target)){counted.add(target);hiddenCount++;}
      // Also hide full-screen dark backdrop sibling if present
      if(target.parentElement){
        for(const sib of target.parentElement.children){
          if(sib===target||sib.tagName==='SCRIPT'||sib.tagName==='STYLE'||sib.querySelector('main,article,#btn-main,#get-link'))continue;
          const st=typeof getComputedStyle==='function'?getComputedStyle(sib):null;
          if(st&&st.position==='fixed'&&(sib.textContent||'').trim().length===0&&sib.children.length===0){
            sib.setAttribute('data-blockai-adblock-modal','');
          }
        }
      }
    }
    if(modalRemoved){
      for(const root of [document.documentElement,document.body]){
        if(!root?.style)continue;
        root.style.setProperty('overflow','auto','important');
        root.style.setProperty('pointer-events','auto','important');
        root.style.setProperty('filter','none','important');
      }
    }
    const hasTimer=!!document.querySelector('#go-link,#countdown,.countdown,#timer,.timer,[id*="countdown" i],[class*="countdown" i]');
    const directUrl=extractEncodedTarget();
    for(const btn of document.body.querySelectorAll('#continue,.btn-captcha,#btn-main,#get-link,a.get-link,.get-link,#wpsafe-link,#wpsafe-btn,.skip-ad a,button,a.btn,a[class*="btn"]')){
      const label=(btn.textContent||'').trim();
      const isGateBtn=btn.matches('#continue,.btn-captcha,#btn-main,#get-link,a.get-link,.get-link,#wpsafe-link,#wpsafe-btn,.skip-ad a')||CONTINUE_BTN_TEXT.test(label);
      if(!isGateBtn)continue;
      const inlineClick=btn.getAttribute('onclick')||'';
      if(/window\.open\s*\(/i.test(inlineClick))btn.removeAttribute('onclick');
      // With a countdown on the page the site itself enables the button: its server rejects early requests
      // ("Bad Request"). Without a countdown a disabled button is only an adblock lock and is released.
      if(!hasTimer){
        if(btn.hasAttribute('disabled')&&!btn.matches('#continue,.btn-captcha'))btn.removeAttribute('disabled');
        if(btn.classList.contains('disabled')){
          btn.classList.remove('disabled');
          btn.style.setProperty('pointer-events','auto','important');
          btn.style.setProperty('opacity','1','important');
        }
      }
      const rawHref=btn.getAttribute('href')||'';
      if(directUrl&&btn.tagName==='A'&&(!rawHref||rawHref==='#'||rawHref.startsWith('javascript:'))){
        const check=C.inspectLink(directUrl,{mode:policy.mode,threatDomains:policy.threatDomains,threatUrls:policy.threatUrls},S);
        const mlRisk=policy.mlPhishing&&mlModel?globalThis.BlockAIPhishingML?.inspect?.(mlModel,directUrl):null;
        if(!['warning','blocked'].includes(check.level)&&!mlRisk){
          // The target comes from this page's own address bar, not from the site: label it and confirm it on click (see onLink).
          btn.href=directUrl;btn.setAttribute('data-blockai-direct','');btn.title='blockAI: tujuan diambil dari alamat halaman, bukan dari situs ('+new URL(directUrl).hostname+')';
        }
      }
      // Auto-follow resolved AdLinkFly / shortlink destination once AJAX populates a.get-link href
      if(hasTimer&&btn.matches('a.get-link,#get-link,.skip-ad a')&&/^https?:\/\//i.test(rawHref)&&!btn.hasAttribute('data-blockai-followed')){
        try{
          const dest=new URL(rawHref,location.href);
          if(dest.hostname&&dest.hostname!==location.hostname||dest.pathname!==location.pathname){
            const check=C.inspectLink(dest.href,{mode:policy.mode,threatDomains:policy.threatDomains,threatUrls:policy.threatUrls},S);
            const mlRisk=policy.mlPhishing&&mlModel?globalThis.BlockAIPhishingML?.inspect?.(mlModel,dest.href):null;
            if(!['warning','blocked'].includes(check.level)&&!mlRisk){
              btn.setAttribute('data-blockai-followed','1');
              location.assign(dest.href);
            }
          }
        }catch{}
      }
    }
  }
  const ML=()=>globalThis.BlockAIPhishingML;
  // Sites the user marked safe skip rule and ML warnings; an imported threat-list match still blocks.
  function trusted(url){try{const name=ML()?.site(url);return !!(name&&mlModel?.trusted?.has(name));}catch{return false;}}
  function mlFeedback(url,verdict){chrome.runtime.sendMessage({type:'ml_feedback',url,verdict}).catch(()=>{});}
  async function message(value){const reply=await chrome.runtime.sendMessage(value);if(!reply?.ok)throw new Error(reply?.error||'blockAI tidak merespons');return reply.result;}
  function report(){clearTimeout(reportTimer);reportTimer=setTimeout(()=>message({type:'counters',hidden:hiddenCount,popups:popupCount,playerAds:Number(document.documentElement?.getAttribute('data-blockai-player-ads'))||0,playerFilter:document.documentElement?.getAttribute('data-blockai-player-filter')==='ready',jwplayer:document.documentElement?.getAttribute('data-blockai-jwplayer')==='true'}).catch(()=>{}),250);}
  function createUI(){
    const host=document.createElement('div');host.setAttribute('data-blockai-ui','');host.style.cssText='all:initial!important;position:fixed!important;inset:0!important;z-index:2147483647!important;pointer-events:none!important;display:block!important';
    const shadow=host.attachShadow({mode:'closed'});(document.documentElement||document).appendChild(host);
    const css=document.createElement('style');css.textContent='*{box-sizing:border-box} .panel{font:400 14px/1.5 "Segoe UI Variable Text","Segoe UI",system-ui,sans-serif;color:#e6edf5;background:#10161f;border:1px solid #33445c;border-top:1px solid rgba(255,114,114,.6);border-radius:10px;padding:24px;box-shadow:0 1px 0 rgba(255,255,255,.04) inset,0 24px 60px -20px rgba(0,0,0,.85);pointer-events:auto;width:min(540px,calc(100vw - 40px));position:fixed;top:50%;left:50%;transform:translate(-50%,-50%)} h2{margin:0 0 10px;font:600 22px/1.2 Bahnschrift,"Segoe UI",system-ui,sans-serif;letter-spacing:-.01em}p{margin:10px 0;color:#a9b6c6}.address{overflow-wrap:anywhere;font:13px/1.4 "Cascadia Mono",Consolas,monospace;color:#e6edf5;background:#0d121a;border:1px solid #243142;padding:10px 12px;border-radius:6px}button{border:1px solid #38d6f5;border-radius:6px;min-height:36px;padding:0 14px;margin:10px 8px 0 0;font:600 13px "Segoe UI",system-ui,sans-serif;cursor:pointer;background:#38d6f5;color:#03171d}button:hover{background:#7ee6fa}button:focus-visible{outline:none;box-shadow:0 0 0 2px #10161f,0 0 0 4px #38d6f5}.secondary{background:#161e2a;border-color:#33445c;color:#e6edf5}.secondary:hover{background:#1d2735}.tag{display:inline-flex;align-items:center;gap:6px;height:24px;padding:0 9px;border-radius:999px;border:1px solid rgba(255,114,114,.42);background:rgba(255,114,114,.12);color:#ff7272;font:600 12px "Segoe UI",system-ui,sans-serif;margin-bottom:12px}.tag svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round}ul{padding-left:18px;color:#a9b6c6}li{margin:4px 0}.tip{position:fixed;bottom:22px;left:50%;transform:translateX(-50%);pointer-events:auto;background:#10161f;color:#e6edf5;border:1px solid #38d6f5;border-radius:10px;padding:12px 18px;font:14px "Segoe UI",system-ui,sans-serif;box-shadow:0 12px 30px -12px rgba(0,0,0,.8)}.highlight{position:fixed;border:2px solid #38d6f5;background:rgba(56,214,245,.14);pointer-events:none}@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}';shadow.appendChild(css);
    return {host,shadow,close(){host.remove();}};
  }
  function shieldIcon(){if(typeof document.createElementNS!=='function')return document.createElement('span');const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');for(const d of ['M12 3l7 3v5.5c0 4.6-3 8.4-7 9.5-4-1.1-7-4.9-7-9.5V6z','M12 8v4.5M12 16h.01']){const path=document.createElementNS(ns,'path');path.setAttribute('d',d);svg.appendChild(path);}return svg;}
  function element(name,text,className){const e=document.createElement(name);if(text)e.textContent=text;if(className)e.className=className;return e;}
  function warn(url,result,newTab,loaded=false){
    warning?.close();const ui=createUI();warning=ui;warningML=result.source==='ml';const plain=result.source==='shortlink';
    // Activity history: the worker keeps only the hostname of the target, never the path or query.
    // A warning that reappears after a settings change is the same warning: count it once per document.
    if(!countedWarnings.has(url)){countedWarnings.add(url);message({type:'warning_shown',url,level:result.level,source:result.source,malware:!!result.malware,reported:!!result.reported,reasons:result.reasons}).catch(()=>{});}const panel=element('section',null,'panel');panel.setAttribute('role','alertdialog');panel.setAttribute('aria-modal','true');
    const tag=element('div','','tag');tag.append(shieldIcon(),'blockAI · Link Guard');panel.append(tag,element('h2',result.level==='blocked'?'Tautan diblokir':'Periksa tautan sebelum melanjutkan'),element('p',result.level==='blocked'?'Alamat ini cocok dengan daftar ancaman Anda.':'Ada tanda mencurigakan. Ini adalah peringatan berbasis aturan, bukan kepastian phishing.'),element('div',url,'address'));
    if(plain)panel.querySelector('p').textContent='Tujuan tombol ini diambil dari alamat halaman ini, bukan dari situs aslinya. Pastikan Anda mengenali alamat di bawah sebelum melanjutkan.';
    if(result.source==='ml')panel.querySelector('p').textContent='Prediksi model machine learning lokal menemukan pola URL berisiko. Model dapat salah; jangan masukkan data sensitif sebelum memeriksa alamatnya.';
    const list=element('ul');for(const reason of result.reasons)list.appendChild(element('li',reason));panel.appendChild(list);
    const go=()=>{ui.close();warning=null;warningML=false;if(loaded)return;if(newTab)window.open(url,'_blank','noopener,noreferrer');else location.assign(url);};
    const back=element('button',loaded?'Keluar dari halaman':'Tetap di halaman ini');back.addEventListener('click',event=>{if(event.isTrusted){if(!plain&&result.level!=='blocked')mlFeedback(url,'leave');ui.close();warning=null;if(loaded)location.replace('about:blank');}});panel.appendChild(back);
    if(result.level!=='blocked'){
      const proceed=element('button','Lanjut sekali','secondary');proceed.addEventListener('click',event=>{if(!event.isTrusted)return;if(!plain)mlFeedback(url,'continue');go();});panel.appendChild(proceed);
      // Saved permanently in the learning store: this site is not warned about again and the model weights adapt.
      if(!plain){const safe=element('button','Situs ini aman','secondary');safe.title='Simpan situs ini sebagai aman. blockAI tidak akan memperingatkannya lagi dan model ML ikut belajar.';
      safe.addEventListener('click',async event=>{if(!event.isTrusted)return;safe.disabled=true;try{const reply=await chrome.runtime.sendMessage({type:'ml_feedback',url,verdict:'safe'});if(reply?.ok&&reply.result?.trusted){const name=ML()?.site(url);if(name)mlModel?.trusted?.add(name);}}catch{}go();});panel.appendChild(safe);
      panel.appendChild(element('p','Pilih "Situs ini aman" untuk menyimpannya permanen; setelah 2× "Lanjut sekali" blockAI juga belajar sendiri bahwa situs ini aman.'));}
    }
    ui.shadow.appendChild(panel);back.focus();
  }
  function inspect(anchor){const rule=C.inspectLink(anchor.href,{label:anchor.textContent.slice(0,300),mode:policy.mode,threatDomains:policy.threatDomains,threatUrls:policy.threatUrls},S);if(rule.level!=='blocked'&&trusted(anchor.href))return {...rule,level:'unlisted'};return rule.level==='unlisted'&&policy.mlPhishing&&mlModel?(globalThis.BlockAIPhishingML.inspect(mlModel,anchor.href)||rule):rule;}
  // Classifies the current page URL; any positive source switches this tab to strict protection.
  function pageRisk(){const rule=C.inspectLink(location.href,{mode:policy.mode,threatDomains:policy.threatDomains,threatUrls:policy.threatUrls},S);if(rule.level==='blocked'){mlFeedback(location.href,'threat');return 'threat';}if(trusted(location.href))return null;if(rule.level==='warning')return 'rules';return mlModel&&globalThis.BlockAIPhishingML.inspect(mlModel,location.href)?'ml':null;}
  function onLink(event){
    if(!event.isTrusted||picker)return;
    const anchor=event.composedPath().find(e=>e instanceof HTMLAnchorElement&&e.href);if(!anchor)return;
    if(event.type==='auxclick'&&event.button!==1)return;
    if(anchor.hasAttribute('data-blockai-direct')){
      let host='';try{host=new URL(anchor.href).hostname;}catch{}
      event.preventDefault();event.stopImmediatePropagation();
      warn(anchor.href,{level:'warning',source:'shortlink',reasons:['Tujuan: '+host]},event.button===1||event.ctrlKey||event.metaKey||anchor.target==='_blank');return;
    }
    if(!policy.security)return;
    const result=inspect(anchor);if(!['warning','blocked'].includes(result.level))return;
    event.preventDefault();event.stopImmediatePropagation();warn(anchor.href,result,event.button===1||event.ctrlKey||event.metaKey||anchor.target==='_blank');
  }
  document.addEventListener('click',onLink,true);document.addEventListener('auxclick',onLink,true);
  // The page-world popup guard asks per URL over a secret event name it generated at document_start; this world keeps the
  // domain list, threat lists and model weights so page scripts cannot read them from the policy event.
  const popupOrigin=location.hostname||(()=>{try{return new URL(location.ancestorOrigins?.[0]||document.referrer).hostname;}catch{return '';}})();
  let popupChannel=null;
  function answerPopup(event){
    const d=event.detail;if(!d||typeof d.url!=='string'||!event.cancelable)return;
    let u;try{u=new URL(d.url,location.href);}catch{return;}
    const domain=u.hostname.toLowerCase();let hit=false;
    if(d.kind==='domain')hit=(policy.popupDomains||[]).some(x=>domain===x||domain.endsWith('.'+x));
    else if(d.kind==='danger'&&['http:','https:'].includes(u.protocol)){
      const clean=new URL(u.href);clean.hash='';
      hit=(policy.threatDomains||[]).some(x=>domain===x||domain.endsWith('.'+x))||(policy.threatUrls||[]).includes(clean.href)||
        !!(policy.mlPhishing&&mlModel&&domain!==popupOrigin&&globalThis.BlockAIPhishingML?.inspect?.(mlModel,u.href));
    }
    if(hit)event.preventDefault();
  }
  document.addEventListener('blockAI:hello',event=>{
    const key=event.detail;if(popupChannel||typeof key!=='string'||!/^[0-9a-f]{32}$/.test(key))return;
    popupChannel='blockAI:q:'+key;document.addEventListener(popupChannel,answerPopup);document.dispatchEvent(new CustomEvent('blockAI:ack'));
  });
  document.dispatchEvent(new CustomEvent('blockAI:ping'));
  document.addEventListener('blockAI:popup-blocked',()=>{if(policy.popups){popupCount++;report();}});
  function scan(){
    scanTimer=null;if(!document.documentElement)return;
    filterElements();
    for(const a of [...marked.keys()])if(!a.isConnected)marked.delete(a);
    if(policy.security){let n=0;for(const a of document.querySelectorAll('a[href]')){if(++n>1000)break;const href=a.href;let result=inspectedLinks.get(a);if(!result||result.href!==href){result={href,value:inspect(a)};inspectedLinks.set(a,result);}const res=result.value;if(['warning','blocked'].includes(res.level)){if(!marked.has(a))marked.set(a,{title:a.getAttribute('title')});a.setAttribute('data-blockai-risk',res.level);a.title='blockAI: '+res.reasons.join(' ');}else if(marked.has(a)){restoreLink(a);}}}
    report();
  }
  function restoreLink(a){const old=marked.get(a);a.removeAttribute('data-blockai-risk');if(old?.title===null)a.removeAttribute('title');else if(old)a.title=old.title;marked.delete(a);}
  function schedule(){if(scanTimer===null||!scanTimer)scanTimer=setTimeout(()=>requestAnimationFrame(scan),150);}
  function apply(p){
    policy=p;
    if(!document.documentElement){setTimeout(()=>apply(p),10);return;}
    if(!style){style=document.createElement('style');style.setAttribute('data-blockai-style','');document.documentElement.appendChild(style);}
    style.textContent='[data-blockai-hidden],[data-blockai-adblock-modal]{display:none!important;}'+(p.security?'a[data-blockai-risk="warning"],a[data-blockai-risk="blocked"]{text-decoration:underline wavy #ff7272!important;}':'');
    if(!p.security)for(const a of [...marked.keys()])restoreLink(a);
    if(!p.mlPhishing||!mlModel){checkedPage='';if(warningML){warning?.close();warning=null;warningML=false;}}
    if(p.mlPhishing&&mlModel&&window===window.top&&checkedPage!==location.href){checkedPage=location.href;const result=globalThis.BlockAIPhishingML.inspect(mlModel,location.href);if(result)warn(location.href,result,false,true);else if(/^https?:$/.test(location.protocol))chrome.runtime.sendMessage({type:'ml_visit'}).catch(()=>{});}
    if(p.autoRisk&&!p.auto&&window===window.top&&reportedRisk!==location.href){const source=pageRisk();if(source){reportedRisk=location.href;message({type:'page_risk',source}).then(r=>{if(r?.applied){signals={risk:true,source};refresh();}}).catch(()=>{reportedRisk='';});}}
    document.dispatchEvent(new CustomEvent('blockAI:policy',{detail:{enabled:!!p.popups,ads:!!p.ads,security:!!p.security,mlPhishing:!!p.mlPhishing,mode:p.popupMode||p.mode}}));
    observer?.disconnect();observer=new MutationObserver(schedule);observer.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['class','id','disabled','aria-disabled','src','data-src','href']});scan();
  }
  let policyRevision=0,retryTimer;
  async function refresh(attempt=0){
    const revision=++policyRevision;clearTimeout(retryTimer);
    try{
      const {settings,phishingModel,mlLearning}=await chrome.storage.local.get(['settings','phishingModel','mlLearning']);
      if(revision!==policyRevision)return;
      // An outdated or broken custom model falls back to the bundled one instead of disabling ML entirely.
      mlModel=null;const M=ML();if(M){let base=M.DEFAULT_MODEL;try{if(phishingModel)base=M.validate(phishingModel);}catch{}try{mlModel=M.personalize(base,mlLearning);}catch{}}
      let host=location.hostname;
      if(!host)try{host=new URL(location.origin!=='null'?location.origin:location.ancestorOrigins?.[0]||document.referrer).hostname;}catch{}
      let ancestors=[];try{ancestors=[...(location.ancestorOrigins||[])].map(origin=>{try{return new URL(origin).hostname;}catch{return '';}});}catch{}
      const topHost=ancestors.at(-1)||host;
      const value=C.normalize(settings||{});apply(host?C.pagePolicy(value,host,S,topHost,signals,ancestors):await message({type:'page_policy'}));
      requestRegional();
      // Apply locally first for document_start timing, then pick up a risk flag stored for this tab.
      if(host&&value.autoRisk)message({type:'page_signals'}).then(next=>{if(revision===policyRevision&&!!next?.risk!==!!signals.risk){signals=next||{};refresh();}}).catch(()=>{});
    }catch(error){
      if(revision===policyRevision&&attempt<4)retryTimer=setTimeout(()=>refresh(attempt+1),Math.min(2000,200*2**attempt));
    }
  }
  chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&(changes.settings||changes.phishingModel||changes.mlLearning)){if(changes.phishingModel||changes.settings||changes.mlLearning){checkedPage='';inspectedLinks=new WeakMap();}refresh();}});
  function selectorFor(node){
    if(node.id&&document.querySelectorAll('#'+CSS.escape(node.id)).length===1)return '#'+CSS.escape(node.id);
    const parts=[];let current=node;
    for(let i=0;current&&current.nodeType===1&&i<6;i++,current=current.parentElement){
      let part=current.tagName.toLowerCase();if(current.id){parts.unshift('#'+CSS.escape(current.id));break;}
      const classes=[...current.classList].filter(c=>/^[a-zA-Z_-][a-zA-Z0-9_-]{1,40}$/.test(c)).slice(0,2);if(classes.length)part+='.'+classes.map(CSS.escape).join('.');
      if(current.parentElement){const peers=[...current.parentElement.children].filter(e=>e.tagName===current.tagName);if(peers.length>1)part+=':nth-of-type('+(peers.indexOf(current)+1)+')';}parts.unshift(part);
    }
    return parts.join(' > ');
  }
  function startPicker(token){
    picker?.close();warning?.close();warning=null;
    const ui=createUI(),highlight=element('div',null,'highlight'),tip=element('div','Klik elemen yang ingin disembunyikan · Esc untuk batal','tip');ui.shadow.append(highlight,tip);let confirming=false;
    function move(event){if(confirming)return;const node=document.elementFromPoint(event.clientX,event.clientY);if(!node||node.closest('[data-blockai-ui]'))return;const error=safety.reason(node,viewport());tip.textContent=error||'Klik elemen ini, lalu konfirmasi · Esc untuk batal';const r=node.getBoundingClientRect();highlight.style.cssText=`left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;border-color:${error?'#ff7272':'#38d6f5'}`;}
    function choose(event){if(!event.isTrusted||confirming)return;const selected=document.elementFromPoint(event.clientX,event.clientY);if(selected?.closest('[data-blockai-ui]'))return;event.preventDefault();event.stopImmediatePropagation();const error=safety.reason(selected,viewport());if(error){tip.textContent=error;return;}
      move(event);const selector=selectorFor(selected),check=safety.validate(document,selector,viewport());if(!check.ok){tip.textContent=check.reason;return;}confirming=true;
      const panel=element('section',null,'panel');panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.append(element('h2','Sembunyikan elemen ini?'),element('p',`Aturan ini memilih ${check.nodes.length} elemen. Periksa kotak yang disorot sebelum menyimpan.`),element('div',selector,'address'));
      const save=element('button','Sembunyikan'),back=element('button','Pilih ulang','secondary');back.onclick=()=>{panel.remove();confirming=false;};save.onclick=async event=>{if(!event.isTrusted)return;const latest=safety.validate(document,selector,viewport());if(!latest.ok){tip.textContent=latest.reason;panel.remove();confirming=false;return;}save.disabled=true;try{await message({type:'save_element',token,selector});close();refresh();}catch(error){tip.textContent=error.message;save.disabled=false;}};panel.append(save,back);ui.shadow.append(panel);save.focus();
    }
    function escape(event){if(event.key==='Escape'){event.preventDefault();close();}}
    function close(){document.removeEventListener('mousemove',move,true);document.removeEventListener('click',choose,true);document.removeEventListener('keydown',escape,true);ui.close();picker=null;}
    picker={close};document.addEventListener('mousemove',move,true);document.addEventListener('click',choose,true);document.addEventListener('keydown',escape,true);
  }
  chrome.runtime.onMessage.addListener((m,sender,reply)=>{
    if(sender.id!==chrome.runtime.id)return;
    if(m.type==='page_diagnostics'){
      const origin=value=>{try{const u=new URL(value,location.href);return ['http:','https:'].includes(u.protocol)?u.origin:u.protocol;}catch{return 'unknown';}};
      reply({ok:true,result:{host:location.hostname,protection:{filtered:policy.filtered,ads:policy.ads,popups:policy.popups,linkGuard:policy.security},playerFilter:document.documentElement?.getAttribute('data-blockai-player-filter')==='ready',playerAds:Number(document.documentElement?.getAttribute('data-blockai-player-ads'))||0,jwplayer:document.documentElement?.getAttribute('data-blockai-jwplayer')==='true',videoPresent:!!document.querySelector('video'),iframeOrigins:[...document.querySelectorAll('iframe')].slice(0,20).map(f=>origin(f.src)),resourceOrigins:[...new Set(performance.getEntriesByType('resource').map(r=>origin(r.name)))].slice(0,50)}});return;
    }
    if(m.type==='picker'){if(!policy.filtered){reply({ok:false,error:'Aktifkan filter situs terlebih dahulu.'});return;}startPicker(m.token);reply({ok:true});}
  });
  refresh();
  window.addEventListener('resize',schedule);
  document.addEventListener('load',schedule,true);
  // YouTube's own player handles its ads, Skip button and switch to the video; only link checks rescan after navigation.
  if(/(^|\.)youtube\.com$/.test(location.hostname))for(const event of ['yt-navigate-finish','yt-page-data-updated'])window.addEventListener(event,schedule);
})();
