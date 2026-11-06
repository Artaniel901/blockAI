// Original implementation: strip explicit client-side ad metadata, never media URLs.
(() => {
  'use strict';
  if(!/(^|\.)youtube\.com$/.test(location.hostname))return;
  let enabled=true,removed=0;
  const parse=JSON.parse,stringify=JSON.stringify,backups=new Map(),keys=['adPlacements','playerAds','adSlots','no_ads'];
  function playerUrl(value){try{const u=new URL(value);return /(^|\.)youtube\.com$/.test(u.hostname)&&/^\/youtubei\/v1\/(?:player|next)\/?$/.test(u.pathname);}catch{return false;}}
  function clean(value,force=false,seen=new WeakSet()){
    if(!enabled||!value||typeof value!=='object')return value;
    if(seen.has(value))return value;seen.add(value);
    if(force||value.videoDetails||value.playabilityStatus||value.streamingData){
      for(const key of keys)if(Object.prototype.hasOwnProperty.call(value,key)){
        if(Object.getOwnPropertyDescriptor(value,key)?.configurable===false)continue;
        if(backups.size<32){let original=backups.get(value);if(!original){original={};backups.set(value,original);}original[key]=value[key];}
        delete value[key];removed++;
      }
    }
    if(value.playerResponse)clean(value.playerResponse,true,seen);
    if(value.raw_player_response)clean(value.raw_player_response,true,seen);
    if(typeof value.player_response==='string')try{value.player_response=cleanText(value.player_response);}catch{}
    if(value.config)clean(value.config,false,seen);
    if(value.args)clean(value.args,false,seen);
    if(Array.isArray(value))for(const item of value.slice(0,64))if(item?.playerResponse)clean(item.playerResponse,true,seen);
    if(document.documentElement)document.documentElement.setAttribute('data-blockai-youtube-pruned',String(removed));
    return value;
  }
  function cleanText(text){if(!enabled)return text;try{return stringify(clean(Reflect.apply(parse,JSON,[text]),true));}catch{return text;}}
  JSON.parse=function(text,reviver){return clean(Reflect.apply(parse,this,arguments));};
  document.addEventListener('blockAI:policy',event=>{
    if(typeof event.detail?.ads!=='boolean')return;enabled=event.detail.ads;
    if(!enabled){for(const [value,original] of backups)for(const key of keys)if(key in original&&!(key in value))value[key]=original[key];backups.clear();}
    else {clean(globalThis.ytInitialPlayerResponse,true);clean(globalThis.playerResponse,true);}
  });
  for(const name of ['ytInitialPlayerResponse','playerResponse','ytplayer']){
    const descriptor=Object.getOwnPropertyDescriptor(globalThis,name);
    if(!descriptor||descriptor.configurable){let initial=globalThis[name];
      if(!descriptor?.get&&!descriptor?.set)Object.defineProperty(globalThis,name,{configurable:true,enumerable:true,get:()=>clean(initial,name!=='ytplayer'),set:value=>{initial=clean(value,name!=='ytplayer');}});
    }
  }
  // SPA playback can pass objects directly to player methods without fetching JSON.
  const wrapped=new WeakMap();
  function watchPlayer(){
    const player=document.querySelector?.('#movie_player');if(!player)return;
    for(const key of ['loadVideoByPlayerVars','cueVideoByPlayerVars']){
      const native=player[key];if(typeof native!=='function'||wrapped.get(player)?.[key]===native)continue;
      const wrapper=function(){if(enabled)for(const value of arguments)clean(value,true);return Reflect.apply(native,this,arguments);};
      try{player[key]=wrapper;const record=wrapped.get(player)||{};record[key]=wrapper;wrapped.set(player,record);}catch{}
    }
  }
  if(typeof MutationObserver!=='undefined'){
    let queued=false;const observe=new MutationObserver(()=>{if(queued)return;queued=true;queueMicrotask(()=>{queued=false;watchPlayer();});});
    observe.observe(document,{childList:true,subtree:true});watchPlayer();
    for(const event of ['yt-navigate-start','yt-navigate-finish','yt-player-updated'])globalThis.addEventListener(event,watchPlayer);
    setInterval(()=>{if(!document.hidden)watchPlayer();},1000);
  }
  if(typeof Response!=='undefined'){
    const json=Response.prototype.json,text=Response.prototype.text;
    Response.prototype.json=async function(){const value=await Reflect.apply(json,this,arguments);return playerUrl(this.url)?clean(value,true):value;
    };
    Response.prototype.text=async function(){const value=await Reflect.apply(text,this,arguments);return playerUrl(this.url)?cleanText(value):value;};
    if(typeof globalThis.fetch==='function'){
      const fetch=globalThis.fetch;
      globalThis.fetch=async function(){const response=await Reflect.apply(fetch,this,arguments);if(!enabled||!playerUrl(response.url))return response;
        try{const body=await Reflect.apply(text,response.clone(),[]);const cleaned=cleanText(body);if(!enabled||body===cleaned)return response;
          const headers=new Headers(response.headers);headers.delete('content-length');
          const replacement=new Response(cleaned,{status:response.status,statusText:response.statusText,headers});
          for(const key of ['url','redirected','type'])Object.defineProperty(replacement,key,{value:response[key]});return replacement;
        }catch{return response;}
      };
    }
  }
  if(typeof XMLHttpRequest!=='undefined'){
    const descriptor=Object.getOwnPropertyDescriptor(XMLHttpRequest.prototype,'response');
    if(descriptor?.get&&descriptor.configurable)Object.defineProperty(XMLHttpRequest.prototype,'response',{...descriptor,get(){const value=Reflect.apply(descriptor.get,this,[]);if(!playerUrl(this.responseURL))return value;return this.responseType==='json'?clean(value,true):typeof value==='string'?cleanText(value):value;}});
    const text=Object.getOwnPropertyDescriptor(XMLHttpRequest.prototype,'responseText');
    if(text?.get&&text.configurable)Object.defineProperty(XMLHttpRequest.prototype,'responseText',{...text,get(){const value=Reflect.apply(text.get,this,[]);return playerUrl(this.responseURL)?cleanText(value):value;}});
  }
})();
