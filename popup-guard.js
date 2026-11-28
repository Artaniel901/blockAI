// Original blockAI implementation informed by Pusu's multi-layer approach.
// See THIRD-PARTY-NOTICES.md for reference URLs and reviewed revisions.
(() => {
  'use strict';
  const original=window.open;
  const origin=location.hostname||(()=>{try{return new URL(location.ancestorOrigins?.[0]||document.referrer).hostname;}catch{return '';}})();
  const ancestors=[...(location.ancestorOrigins||[])].map(value=>{try{return new URL(value).hostname;}catch{return '';}});
  const protectedSite=[origin,...ancestors].some(name=>/(^|\.)(?:ovagames|idlixku)\.com$/.test(name));
  const essentialSite=[origin,...ancestors].some(name=>/(^|\.)(?:go\.id|mil\.id|desa\.id|gov|mil|gov\.(?:uk|au|sg|my|in|br|ph)|go\.(?:th|jp|kr)|gc\.ca|gouv\.fr|gob\.mx|europa\.eu|tosspayments\.com|toss\.im|midtrans\.com|veritrans\.co\.id|xendit\.co|doku\.com|finpay\.co\.id|faspay\.co\.id|oyindonesia\.com|nicepay\.co\.id|prismalink\.co\.id|espay\.id|stripe\.com|paypal\.com|adyen\.com|checkout\.com|braintreegateway\.com)$/.test(name));
  const ML=globalThis.BlockAIPhishingML;
  // Page scripts can read anything this MAIN-world script holds, so it gets only on/off flags. The domain, threat-list
  // and model lookups run in the extension's isolated world and are asked per URL over a per-page secret event name
  // that only these two scripts learn during the document_start handshake below.
  let policy={enabled:protectedSite&&!essentialSite,security:true,mlPhishing:true,mode:protectedSite?'strict':'balanced',known:false};
  let installed=false;
  const nativeDispatch=document.dispatchEvent,Custom=CustomEvent;
  const send=event=>Reflect.apply(nativeDispatch,document,[event]);
  let channel=null,answered=false;
  const secret=(()=>{try{const b=new Uint8Array(16);crypto.getRandomValues(b);return Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');}catch{return '';}})();
  const hello=()=>{try{send(new Custom('blockAI:hello',{detail:secret}));}catch{}};
  if(secret){
    channel='blockAI:q:'+secret;
    document.addEventListener('blockAI:ack',()=>{answered=true;});
    document.addEventListener('blockAI:ping',()=>{if(!answered)hello();});
    hello();
  }
  function ask(kind,url){
    if(!channel)return false;
    try{return !send(new Custom(channel,{cancelable:true,detail:{kind,url:String(url)}}));}catch{return false;}
  }
  document.addEventListener('blockAI:policy',event=>{
    const p=event.detail;if(!p||typeof p.enabled!=='boolean')return;
    policy={
      enabled:p.enabled,
      security:p.security!==false,
      mlPhishing:p.mlPhishing!==false,
      mode:p.mode==='strict'?'strict':'balanced',
      known:true
    };
    if(policy.enabled)installHooks();
  });
  const activated=()=>!!navigator.userActivation?.isActive;
  function newWindow(target){return !['','_self','_parent','_top'].includes(String(target||'').toLowerCase());}
  function isDangerousPopupUrl(rawUrl){
    if(!rawUrl||!policy.security)return false;
    const str=String(rawUrl);
    if(ML?.isMalwareUrl?.(str))return true;
    let u;try{u=new URL(str,location.href);}catch{return false;}
    if(!['http:','https:'].includes(u.protocol))return false;
    const domain=u.hostname.toLowerCase();
    // Until the first policy arrives only the bundled model is used, as before; afterwards the isolated world decides.
    if(policy.known)return ask('danger',u.href);
    if(policy.mlPhishing&&ML&&ML.DEFAULT_MODEL&&domain!==origin&&ML.inspect(ML.DEFAULT_MODEL,u.href))return true;
    return false;
  }
  function blocked(url,target,userInitiated){
    if(!newWindow(target))return false;
    if(isDangerousPopupUrl(url))return true;
    if(!policy.enabled)return false;
    return policy.mode==='strict'||!userInitiated||(policy.known&&ask('domain',url||'about:blank'));
  }
  function notify(){document.dispatchEvent(new CustomEvent('blockAI:popup-blocked'));}
  function deny(event){event.preventDefault();event.stopImmediatePropagation();notify();}
  function targetOf(node){return node.getAttribute('target')||document.querySelector('base[target]')?.getAttribute('target')||'_self';}
  function formDestination(form,submitter){return {url:submitter?.getAttribute('formaction')?submitter.formAction:form.action,target:submitter?.getAttribute('formtarget')||targetOf(form)};}
  function installHooks(){
    if(installed)return;installed=true;
    const guardedOpen=function(url,target,features){
      if(blocked(url,target||'_blank',activated())){notify();return null;}
      return Reflect.apply(original,window,arguments);
    };
    // Keep the guard active even if a popunder loader replaces window.open later.
    if(protectedSite)Object.defineProperty(window,'open',{value:guardedOpen,writable:false,configurable:false});else window.open=guardedOpen;
    if(typeof HTMLAnchorElement!=='undefined'){
      const click=HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click=function(){
        if(blocked(this.href,targetOf(this),activated())){notify();return;}
        return Reflect.apply(click,this,arguments);
      };
    }
    for(const type of ['click','auxclick'])document.addEventListener(type,event=>{
      if(type==='auxclick'&&event.button!==1)return;
      const link=event.composedPath().find(node=>node?.tagName==='A'&&node.href);if(!link)return;
      const target=event.ctrlKey||event.metaKey||event.shiftKey||event.button===1?'_blank':targetOf(link);
      if(blocked(link.href,target,event.isTrusted||activated()))deny(event);
    },true);
    document.addEventListener('submit',event=>{
      const form=event.target;if(form?.tagName!=='FORM')return;
      const destination=formDestination(form,event.submitter);
      if(blocked(destination.url,destination.target,event.isTrusted||activated()))deny(event);
    },true);
    if(typeof HTMLFormElement!=='undefined')for(const method of ['submit','requestSubmit']){
      const native=HTMLFormElement.prototype[method];if(typeof native!=='function')continue;
      HTMLFormElement.prototype[method]=function(submitter){
        const destination=formDestination(this,method==='requestSubmit'?submitter:null);
        if(blocked(destination.url,destination.target,activated())){notify();return;}
        return Reflect.apply(native,this,arguments);
      };
    }
  }
  if(!essentialSite)installHooks();
})();
