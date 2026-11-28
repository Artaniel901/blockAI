'use strict';
// Controls for the automatic threat list. The address comes from the background worker, never from this page's URL:
// any website can navigate to this page, so query parameters must not be able to offer a bypass.
(async()=>{
  const send=value=>chrome.runtime.sendMessage(value);
  // A redirect from the user's own threat list: count it in the local history (no address is known or stored).
  if(new URLSearchParams(location.search).get('feed')!=='1'){send({type:'blocked_view'}).catch(()=>{});return;}
  const reply=await send({type:'threat_pending'});if(!reply?.ok||!reply.result?.url)return;
  const url=reply.result.url;
  document.getElementById('default-reason').hidden=true;
  document.getElementById('feed-reason').hidden=false;
  document.getElementById('feed-host').textContent=new URL(url).hostname;
  document.getElementById('feed-leave').addEventListener('click',()=>location.replace('about:blank'));
  document.getElementById('feed-once').addEventListener('click',async()=>{await send({type:'threat_bypass'});location.replace(url);});
  document.getElementById('feed-safe').addEventListener('click',async()=>{await send({type:'threat_trust'});await send({type:'ml_feedback',url,verdict:'safe'});await send({type:'threat_bypass'});location.replace(url);});
})();
