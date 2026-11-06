'use strict';
// Controls for the automatic threat list. The address comes from the background worker, never from this page's URL:
// any website can navigate to this page, so query parameters must not be able to offer a bypass.
(async()=>{
  if(new URLSearchParams(location.search).get('feed')!=='1')return;
  const send=value=>chrome.runtime.sendMessage(value);
  const reply=await send({type:'threat_pending'});if(!reply?.ok||!reply.result?.url)return;
  const url=reply.result.url;
  document.getElementById('default-reason').hidden=true;
  document.getElementById('feed-reason').hidden=false;
  document.getElementById('feed-host').textContent=new URL(url).hostname;
  document.getElementById('feed-leave').addEventListener('click',()=>location.replace('about:blank'));
  document.getElementById('feed-once').addEventListener('click',async()=>{await send({type:'threat_bypass'});location.replace(url);});
  document.getElementById('feed-safe').addEventListener('click',async()=>{await send({type:'threat_trust'});await send({type:'ml_feedback',url,verdict:'safe'});await send({type:'threat_bypass'});location.replace(url);});
})();
