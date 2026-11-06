// Scoped Idlix preroll filtering. Content media and playback position are untouched.
(() => {
  'use strict';
  const hosts=[location.hostname,...(location.ancestorOrigins||[])].map(value=>{try{return value.includes('://')?new URL(value).hostname:value;}catch{return '';}});
  if(!hosts.some(host=>/(^|\.)idlixku\.com$/.test(host)))return;
  let enabled=false,policyKnown=false,removed=0,jw=false,resolvePolicy;
  const policyReady=new Promise(resolve=>{resolvePolicy=resolve;});
  function report(){if(document.documentElement){document.documentElement.setAttribute('data-blockai-player-filter','ready');document.documentElement.setAttribute('data-blockai-player-ads',String(removed));document.documentElement.setAttribute('data-blockai-jwplayer',String(jw));}}
  document.addEventListener('DOMContentLoaded',report,{once:true});
  document.addEventListener('blockAI:policy',event=>{if(typeof event.detail?.ads==='boolean'){enabled=event.detail.ads;policyKnown=true;resolvePolicy();}});
  function emptyDocument(value){
    if(!enabled||!value?.documentElement||value.querySelector('parsererror'))return null;
    const root=value.documentElement,name=root.localName.toUpperCase();
    if(!['VAST','VMAP'].includes(name)||!root.children.length)return null;
    const xml=new XMLSerializer().serializeToString(root.cloneNode(false));removed++;report();return xml;
  }
  function cleanXML(text){if(!enabled||typeof text!=='string'||text.length>262144)return text;
    if(!/<(?:[\w-]+:)?(?:VAST|VMAP)(?:\s|>)/i.test(text))return text;
    try{return emptyDocument(new DOMParser().parseFromString(text,'application/xml'))||text;}catch{return text;}
  }
  function inspect(url,type=''){
    if(/^(?:video|audio)\//i.test(type)||/\.(?:mp4|webm|m3u8|ts|m4s|wav|mp3)(?:\?|$)/i.test(url))return false;
    return /xml/i.test(type)||/(?:^|[/?&_.=-])(?:vast|vmap|adtag|ad-tag)(?:[/?&_.=-]|$)/i.test(url);
  }
  if(typeof fetch==='function'&&typeof Response!=='undefined'){
    const nativeFetch=globalThis.fetch,nativeText=Response.prototype.text;
    globalThis.fetch=async function(){const response=await Reflect.apply(nativeFetch,this,arguments);
      if(!inspect(response.url,response.headers.get('content-type')||'')||Number(response.headers.get('content-length'))>262144)return response;
      if(!policyKnown)await Promise.race([policyReady,new Promise(resolve=>setTimeout(resolve,300))]);if(!enabled)return response;
      try{const original=await Reflect.apply(nativeText,response.clone(),[]),body=cleanXML(original);if(body===original||!enabled)return response;
        const headers=new Headers(response.headers);headers.delete('content-length');
        const replacement=new Response(body,{status:response.status,statusText:response.statusText,headers});
        for(const key of ['url','type','redirected'])Object.defineProperty(replacement,key,{value:response[key]});return replacement;
      }catch{return response;}
    };
  }
  if(typeof XMLHttpRequest!=='undefined'){
    for(const key of ['responseText','response','responseXML']){
      const descriptor=Object.getOwnPropertyDescriptor(XMLHttpRequest.prototype,key);if(!descriptor?.get||!descriptor.configurable)continue;
      Object.defineProperty(XMLHttpRequest.prototype,key,{...descriptor,get(){const value=Reflect.apply(descriptor.get,this,[]);
        if(!enabled||this.readyState!==4||!inspect(this.responseURL,this.getResponseHeader('content-type')||''))return value;
        if(typeof value==='string')return cleanXML(value);
        if(value?.documentElement){const xml=emptyDocument(value);return xml?new DOMParser().parseFromString(xml,'application/xml'):value;}
        return value;
      }});
    }
  }
  const factories=new WeakMap(),methods=new WeakMap();
  function strip(value){
    if(Array.isArray(value))return value.map(strip);if(!value||typeof value!=='object')return value;
    const next={...value};let changed=false;
    for(const key of ['advertising','adschedule','adSchedule'])if(Object.prototype.hasOwnProperty.call(next,key)){delete next[key];changed=true;}
    if(Array.isArray(next.playlist))next.playlist=next.playlist.map(strip);
    if(changed){removed++;report();}return next;
  }
  function protectPlayer(player){if(!player||typeof player!=='object')return player;
    for(const key of ['setup','load']){
      const native=player[key];if(typeof native!=='function'||methods.get(player)?.[key]===native)continue;
      const wrapper=function(){const args=[...arguments];if(enabled&&args.length)args[0]=strip(args[0]);return Reflect.apply(native,this,args);};
      try{player[key]=wrapper;const record=methods.get(player)||{};record[key]=wrapper;methods.set(player,record);}catch{}
    }return player;
  }
  function factory(value){if(typeof value!=='function')return value;if(factories.has(value))return factories.get(value);
    jw=true;report();const proxy=new Proxy(value,{apply(target,thisArg,args){return protectPlayer(Reflect.apply(target,thisArg,args));}});factories.set(value,proxy);factories.set(proxy,proxy);return proxy;
  }
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'jwplayer');
  if(!descriptor||descriptor.configurable){let value=globalThis.jwplayer;if(!descriptor?.get&&!descriptor?.set)Object.defineProperty(globalThis,'jwplayer',{configurable:true,enumerable:true,get:()=>factory(value),set:next=>{value=factory(next);}});}
  report();
})();
