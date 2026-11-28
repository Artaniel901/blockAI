'use strict';
// Real-browser check for 0.16.0 in an isolated headless Chrome profile (workspace/blockai-browser-test). Never touches the
// user's own profile and never takes focus (headless). All hostnames resolve to a local server; no real site is contacted.
// Usage: node tools/home-shots.cjs <extension-folder> <output-folder> <download-scratch-folder>
// Test-only: the Companion is not installed here, so its answers are injected inside the service worker to show each state.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{launch}=require('../tests/chrome-session');
const extPath=path.resolve(process.argv[2]||'.'),out=path.resolve(process.argv[3]||'shots'),dl=path.resolve(process.argv[4]||path.join(out,'dl'));
fs.mkdirSync(out,{recursive:true});fs.mkdirSync(dl,{recursive:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const FILES={'/dl/setup.exe':['setup.exe','MZ-test'],'/dl/invoice.pdf.exe':['invoice.pdf.exe','MZ-test'],'/dl/photos.zip':['photos.zip','PK-test'],'/dl/notes.txt':['notes.txt','hello']};
const server=http.createServer((req,res)=>{
  const u=new URL(req.url,'http://x'),f=FILES[u.pathname];
  if(f){res.writeHead(200,{'content-type':'application/octet-stream','content-disposition':`attachment; filename="${f[0]}"`});res.end(f[1]);return;}
  res.setHeader('content-type','text/html; charset=utf-8');res.end('<!doctype html><title>start</title><h1>start</h1>');
});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;
  const browser=await launch({localOnly:true});const report={shots:[],errors:[],checks:{}};
  try{
    const ext=await browser.send('Extensions.loadUnpacked',{path:extPath});await sleep(2000);
    const base=`chrome-extension://${ext.id}/pages/`;
    const targets=(await browser.send('Target.getTargets')).targetInfos;
    const sw=targets.find(t=>t.type==='service_worker'&&t.url.includes(ext.id));
    report.checks.serviceWorkerStarted=!!sw;
    async function attach(targetId){const {sessionId}=await browser.send('Target.attachToTarget',{targetId,flatten:true});for(const d of ['Runtime','Log'])await browser.send(d+'.enable',{},sessionId).catch(()=>{});return sessionId;}
    const run=async(s,expression)=>{const r=await browser.send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true},s);if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails.exception?.description||r.exceptionDetails.text));return r.result.value;};
    async function open(url,{width=380,height=620}={}){
      const {targetId}=await browser.send('Target.createTarget',{url:'about:blank'});const sessionId=await attach(targetId);
      await browser.send('Page.enable',{},sessionId);
      await browser.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false},sessionId);
      await browser.send('Page.navigate',{url},sessionId);await sleep(1200);return {targetId,sessionId};
    }
    const close=t=>browser.send('Target.closeTarget',{targetId:t.targetId}).catch(()=>{});
    async function shot(s,name,full=false){
      await run(s,`document.getAnimations().forEach(a=>a.finish())`);await sleep(150);
      let clip;if(full){const m=await browser.send('Page.getLayoutMetrics',{},s);clip={x:0,y:0,width:m.cssContentSize.width,height:Math.min(m.cssContentSize.height,6000),scale:1};}
      const {data}=await browser.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:full,...(clip?{clip}:{})},s);
      fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(data,'base64'));report.shots.push(name);
    }
    const layout=(s)=>run(s,`(()=>{const bad=[];const vw=document.documentElement.clientWidth;if(document.documentElement.scrollWidth>vw+1)bad.push('sideways '+document.documentElement.scrollWidth+'>'+vw);
      for(const e of document.querySelectorAll('body *')){if(e.closest('[hidden]'))continue;const r=e.getBoundingClientRect();if(r.width&&r.right>vw+1)bad.push('wide '+(e.id||e.className||e.tagName));}return bad.slice(0,8);})()`);
    const swSession=sw?await attach(sw.targetId):null;
    const fakeCompanion=state=>run(swSession,`(()=>{const L=globalThis.BlockAICompanionLink;if(!globalThis.__real)globalThis.__real={status:L.status,securityState:L.securityState,inspectFile:L.inspectFile};
      const real=globalThis.__real,s=${JSON.stringify(state)};
      L.status=async()=>s.mode==='real'?real.status():{status:s.status||'connected',linked:true};
      L.securityState=async()=>s.mode==='real'?real.securityState():s.reply;
      L.inspectFile=async()=>s.inspect||{ok:false,reason:'unavailable'};return 'ok';})()`);

    // 1. Fresh install defaults: English, no downloads yet.
    let p=await open(base+'popup.html');
    report.checks.freshLanguage=await run(p.sessionId,`chrome.storage.local.get('uiLang').then(v=>v.uiLang)`);
    report.checks.manifest=await run(p.sessionId,`JSON.stringify({v:chrome.runtime.getManifest().version,perms:chrome.runtime.getManifest().permissions,key:'key' in chrome.runtime.getManifest()})`);
    await shot(p.sessionId,'01-popup-home-en-no-companion');report.checks.popupLayout=await layout(p.sessionId);
    // Language switch through the real control.
    await run(p.sessionId,`(()=>{const s=document.getElementById('lang');s.value='in';s.dispatchEvent(new Event('change',{bubbles:true}));})()`);await sleep(500);
    await shot(p.sessionId,'02-popup-home-indonesian');
    report.checks.langOptions=await run(p.sessionId,`document.querySelectorAll('#lang option').length`);
    await run(p.sessionId,`(()=>{const s=document.getElementById('lang');s.value='ja';s.dispatchEvent(new Event('change',{bubbles:true}));})()`);await sleep(500);
    await shot(p.sessionId,'03-popup-home-japanese');
    report.checks.storedLang=await run(p.sessionId,`chrome.storage.local.get('uiLang').then(v=>v.uiLang)`);
    await run(p.sessionId,`(()=>{const s=document.getElementById('lang');s.value='in';s.dispatchEvent(new Event('change',{bubbles:true}));})()`);await sleep(400);
    // Detail view still reachable.
    await run(p.sessionId,`document.getElementById('home-details').click()`);await sleep(900);await shot(p.sessionId,'04-popup-detail-view');
    report.checks.detailControls=await run(p.sessionId,`['site-toggle','picker','ads','popups-setting','phishing','power','history-link','settings'].filter(id=>!document.getElementById(id)).join(',')||'all present'`);
    await close(p);

    // 2. Companion states (answers injected in the service worker; the real native round trip is not exercised here).
    const states=[
      ['05-popup-home-companion-ok',{reply:{ok:true,data:{score:92,level:'ok',findings:0,guard:{dangerous:0,suspicious:0}}}}],
      ['06-popup-home-companion-attention',{reply:{ok:true,data:{score:61,level:'attention',findings:3,guard:{dangerous:1,suspicious:2}}}}],
      ['07-popup-home-companion-old',{reply:{ok:false,reason:'unsupported'}}],
    ];
    for(const [name,state] of states){await fakeCompanion(state);p=await open(base+'popup.html');await sleep(500);await shot(p.sessionId,name);await close(p);}
    await fakeCompanion({mode:'real'});

    // 3. Check page: link verdicts.
    const c=await open(base+'check.html',{width:1100,height:800});
    await shot(c.sessionId,'08-check-empty-english',true);
    await run(c.sessionId,`chrome.runtime.sendMessage({type:'patch',patch:{threatDomains:['evil.example']}})`);await sleep(600);
    const ask=async url=>{await run(c.sessionId,`(()=>{const i=document.getElementById('link-input');i.value=${JSON.stringify(url)};document.getElementById('link-form').requestSubmit();})()`);await sleep(500);return run(c.sessionId,`document.getElementById('link-result').innerText`);};
    report.checks.linkSafe=await ask('https://www.wikipedia.org/wiki/Cat');await shot(c.sessionId,'09-check-link-safe',true);
    report.checks.linkCheck=await ask('http://secure-login-bca-verifikasi.example-bank.xyz/akun/update?id=1');await shot(c.sessionId,'10-check-link-needs-check',true);
    report.checks.linkDanger=await ask('https://evil.example/login');await shot(c.sessionId,'11-check-link-danger',true);
    report.checks.linkInvalid=await ask('hello world');
    await run(c.sessionId,`chrome.runtime.sendMessage({type:'patch',patch:{threatDomains:[]}})`);
    await close(c);

    // 4. Downloads: real Chrome downloads from the local server, classified and never opened.
    await browser.send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:dl,eventsEnabled:true});
    for(const f of ['/dl/setup.exe','/dl/invoice.pdf.exe','/dl/photos.zip','/dl/notes.txt']){
      const {targetId}=await browser.send('Target.createTarget',{url:`http://files.example.net:${port}${f}`});await sleep(1500);await browser.send('Target.closeTarget',{targetId}).catch(()=>{});
    }
    await sleep(1500);
    const probe=await open(base+'check.html',{width:1100,height:900});
    report.checks.downloads=await run(probe.sessionId,`new Promise(r=>chrome.runtime.sendMessage({type:'downloads_list'},v=>r(JSON.stringify((v.result||[]).map(e=>({name:e.name,verdict:e.verdict,codes:e.codes.map(c=>c.code),state:e.state,danger:e.danger,companion:e.companion&&e.companion.state}))))))`);
    report.checks.filesOnDisk=fs.readdirSync(dl);
    await shot(probe.sessionId,'12-check-downloads-no-companion',true);await close(probe);
    // Companion connected: finished files are inspected; one comes back dangerous.
    await fakeCompanion({status:'connected',reply:{ok:false,reason:'unavailable'},inspect:{ok:true,data:{verdict:'dangerous',reasons:['eicar']}}});
    const again=await open(base+'check.html',{width:1100,height:900});
    await run(again.sessionId,`new Promise(r=>chrome.runtime.sendMessage({type:'downloads_list'},async v=>{const e=(v.result||[]).find(x=>x.name==='photos.zip');if(e)await new Promise(q=>chrome.runtime.sendMessage({type:'download_inspect',id:e.id},q));r(1);}))`);await sleep(900);
    await shot(again.sessionId,'13-check-downloads-companion-verdict',true);
    p=await open(base+'popup.html');await sleep(500);await shot(p.sessionId,'14-popup-home-download-attention');await close(p);
    await close(again);
    // 5. Narrow phone-like width and high zoom stay usable.
    const narrow=await open(base+'check.html',{width:390,height:844});await shot(narrow.sessionId,'15-check-narrow-390',true);report.checks.narrowLayout=await layout(narrow.sessionId);await close(narrow);
    // 5b. Keyboard: Tab walks the home controls in reading order, each with a visible focus ring.
    const kb=await open(base+'popup.html');const order=[];
    for(let i=0;i<9;i++){await browser.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9},kb.sessionId);await browser.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9},kb.sessionId);order.push(await run(kb.sessionId,`(()=>{const e=document.activeElement;if(!e)return null;const r=getComputedStyle(e);return (e.id||e.tagName)+(r.boxShadow&&r.boxShadow!=='none'?' [ring]':'');})()`));}
    report.checks.tabOrder=order;await shot(kb.sessionId,'16-popup-home-keyboard-focus');await close(kb);
    // 6. Reduced motion.
    const rm=await open(base+'popup.html');await browser.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]},rm.sessionId);report.checks.reducedMotion=await run(rm.sessionId,`matchMedia('(prefers-reduced-motion: reduce)').matches`);await close(rm);
    // Errors raised by any page or the worker while the above ran.
    for(const ev of browser.events){if(ev.method==='Runtime.exceptionThrown')report.errors.push(ev.params.exceptionDetails.exception?.description||ev.params.exceptionDetails.text);
      if(ev.method==='Log.entryAdded'&&ev.params.entry.level==='error'&&!/net::ERR|favicon|Failed to load resource/.test(ev.params.entry.text))report.errors.push(ev.params.entry.text);}
  }catch(e){report.fatal=String(e.stack||e);}
  finally{await browser.close();server.close();fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));}
  console.log(JSON.stringify(report,null,1));
})();
