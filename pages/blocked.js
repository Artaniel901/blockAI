'use strict';
// Controls for the automatic threat list. Without ?feed=1 this page keeps its plain "blocked by your list" message.
const params=new URLSearchParams(location.search);
let target=null;
try{const u=new URL(params.get('url')||'');if(['http:','https:'].includes(u.protocol))target=u;}catch{}
if(params.get('feed')==='1'&&target){
  document.getElementById('default-reason').hidden=true;
  document.getElementById('feed-reason').hidden=false;
  document.getElementById('feed-host').textContent=target.hostname;
  const send=value=>chrome.runtime.sendMessage(value);
  document.getElementById('feed-leave').addEventListener('click',()=>location.replace('about:blank'));
  document.getElementById('feed-once').addEventListener('click',async()=>{await send({type:'threat_bypass',url:target.href});location.replace(target.href);});
  document.getElementById('feed-safe').addEventListener('click',async()=>{await send({type:'ml_feedback',url:target.href,verdict:'safe'});await send({type:'threat_bypass',url:target.href});location.replace(target.href);});
}
