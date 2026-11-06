'use strict';
// Real Chrome, real installed extension, trusted clicks. DNS maps to loopback, so no real site is contacted.
// Usage: node tests/lite-browser.js <extension-folder>
const http=require('node:http'),path=require('node:path'),{launch}=require('./chrome-session');
const extPath=path.resolve(process.argv[2]);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const hits=[];let currentTarget='';
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://x');hits.push(req.headers.host+url.pathname);
  res.setHeader('content-type','text/html; charset=utf-8');
  const target=currentTarget;
  res.end(url.pathname==='/start'?`<!doctype html><title>start</title><a id=l href="${target}" style="display:block;width:400px;height:80px;background:#ccc">go</a>`:'<!doctype html><title>landed</title><h1>landed</h1>');
});
const ALL_CASES=[
 ['warn','http://files.example.xyz/setup.exe'],
 ['warn','http://gitlab.com/evil/x/-/raw/main/payload.exe'],
 ['warn','http://gist.githubusercontent.com/evil/1/raw/run.ps1'],
 ['warn','http://secure-login-bca-verifikasi.example-bank.xyz/akun/update?id=1'],
 ['warn','http://bri-login.example.xyz/'],
 ['warn','http://xn--pypal-4ve.com/'],
 ['warn','http://raw.githubusercontent.com/evil/x/main/payload.exe'],
 ['clean','http://www.bca.co.id/login'],
 ['clean','http://www.cambridge.org/login'],
 ['clean','http://www.dana-farber.org/account'],
 ['clean','http://xn--bcher-kva.example/'],
 ['clean','http://www.tokopedia.com/search?q=sepatu'],
 ['clean','http://example.org/diskon-100%25'],
];
const CASES=process.env.ONLY?ALL_CASES.filter(c=>c[1].includes(process.env.ONLY)):ALL_CASES;
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;
  const browser=await launch({localOnly:true});
  const out={version:null,workerBuild:null,cases:[]};
  try{
    const ext=await browser.send('Extensions.loadUnpacked',{path:extPath});
    await sleep(2500);
    async function open(url){
      const {targetId}=await browser.send('Target.createTarget',{url:'about:blank'});
      const {sessionId}=await browser.send('Target.attachToTarget',{targetId,flatten:true});
      await browser.send('Page.enable',{},sessionId);await browser.send('Runtime.enable',{},sessionId);
      await browser.send('Page.navigate',{url},sessionId);
      return {targetId,sessionId};
    }
    const evalIn=async(sessionId,expression)=>(await browser.send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true},sessionId)).result.value;
    const panel=await open(`chrome-extension://${ext.id}/pages/popup.html`);await sleep(1200);
    out.workerBuild=await evalIn(panel.sessionId,`new Promise(r=>chrome.runtime.sendMessage({type:'state'},v=>r(JSON.stringify({ok:v?.ok,build:v?.result?.workerVersion,lastError:v?.result?.lastError,ml:v?.result?.settings?.mlPhishing}))))`);
    out.version=await evalIn(panel.sessionId,'chrome.runtime.getManifest().version');
    await browser.send('Target.closeTarget',{targetId:panel.targetId});
    for(const [expected,raw] of CASES){
      const u=new URL(raw);u.port=String(port);
      hits.length=0;
      const {targetId,sessionId}=(currentTarget=u.href,await open(`http://start.example.net:${port}/start`));await sleep(1500);
      const before=await evalIn(sessionId,`document.querySelectorAll('*').length`);
      const linkState=await evalIn(sessionId,`(()=>{const a=document.getElementById('l');if(!a)return 'NO LINK';const c=getComputedStyle(a),b=a.getBoundingClientRect(),e=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);window.__ev=[];for(const t of ['click','mousedown','mouseup'])window.addEventListener(t,v=>window.__ev.push(t+':'+v.defaultPrevented),true);return JSON.stringify({href:a.href.slice(0,70),w:b.width,h:b.height,disp:c.display,pe:c.pointerEvents,top:e&&e.tagName+'#'+e.id,attrs:[...a.attributes].map(x=>x.name).join(',')});})()`);
      const box=JSON.parse(await evalIn(sessionId,`(()=>{const b=document.getElementById('l').getBoundingClientRect();return JSON.stringify({x:b.x+b.width/2,y:b.y+b.height/2});})()`));
      await browser.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:box.x,y:box.y},sessionId);
      await browser.send('Input.dispatchMouseEvent',{type:'mousePressed',x:box.x,y:box.y,button:'left',clickCount:1},sessionId);
      await browser.send('Input.dispatchMouseEvent',{type:'mouseReleased',x:box.x,y:box.y,button:'left',clickCount:1},sessionId);
      await sleep(1300);
      let debug=linkState+' ';try{debug+=await evalIn(sessionId,`JSON.stringify(window.__ev||[])`)+' ';debug+=await evalIn(sessionId,`JSON.stringify({title:document.title,href:location.href.slice(0,60),n:document.querySelectorAll('*').length})`);}catch(e){debug='eval failed '+e.message;}
      let after=null;try{after=await evalIn(sessionId,`document.title==='start'?document.querySelectorAll('*').length:-1`);}catch{}
      const overlay=typeof after==='number'&&after>before;
      const overlayEarly=before>6;
      const actual=hits.some(h=>h.startsWith(u.hostname+':')&&h.endsWith(u.pathname))?'clean':'warn';
      out.cases.push({debug,before,expected,actual,overlay,overlayEarly,pass:expected===actual&&overlay===(expected==='warn')&&!overlayEarly,url:raw});
      await browser.send('Target.closeTarget',{targetId}).catch(()=>{});
    }
  }catch(e){out.error=String(e.stack||e);}
  await browser.close();server.close();
  console.log('version',out.version,'| state',out.workerBuild,out.error?'| ERROR '+out.error:'');
  for(const c of out.cases)console.log((c.pass?'PASS':'FAIL').padEnd(5),'expected='+c.expected.padEnd(6),'actual='+c.actual.padEnd(6),'overlay='+String(c.overlay).padEnd(6),c.url,process.env.ONLY?'before='+c.before+' '+c.debug:'');
  console.log('summary',out.cases.filter(c=>c.pass).length+'/'+out.cases.length);
  process.exit(0);
})();
