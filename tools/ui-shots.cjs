'use strict';
// Renders the real extension pages in headless Chrome (test profile under workspace/blockai-browser-test) and
// saves screenshots plus a layout report. All hostnames resolve to a local test server; no real site is contacted.
// Usage: node tools/ui-shots.cjs <extension-folder> <output-folder>
// Test-only shim: the popup normally reads the active tab of its own window. Opened as a page, it would see
// itself, so chrome.tabs.query is pointed at the test tab before the popup script runs. Nothing else is faked.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{launch}=require('../tests/chrome-session');
const extPath=path.resolve(process.argv[2]||'.'),out=path.resolve(process.argv[3]||'shots');fs.mkdirSync(out,{recursive:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const pages={
  '/':`<!doctype html><title>Berita</title><h1>Berita hari ini</h1><div class="adsbygoogle" style="width:300px;height:250px">iklan</div><div class="ad-banner" style="width:728px;height:90px">iklan</div><p>Isi artikel.</p><a id="bad" href="http://bca-login-verify.example:PORT/masuk">Masuk BCA</a>`,
  '/masuk':`<!doctype html><title>Masuk</title><form><label>User ID <input name=u></label><label>PIN <input type=password name=p></label></form>`
};
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://x');res.setHeader('content-type','text/html; charset=utf-8');res.end((pages[u.pathname]||'<!doctype html><title>ok</title>ok').replace('PORT',server.address().port));});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;
  const browser=await launch({localOnly:true});const report={port,shots:[],overflow:{},console:[]};
  try{
    const ext=await browser.send('Extensions.loadUnpacked',{path:extPath});await sleep(1500);
    const base=`chrome-extension://${ext.id}/pages/`;
    async function open(url,{width=1280,height=900,shimTab,reduced=false}={}){
      const {targetId}=await browser.send('Target.createTarget',{url:'about:blank'});const {sessionId}=await browser.send('Target.attachToTarget',{targetId,flatten:true});
      for(const d of ['Page','Runtime'])await browser.send(d+'.enable',{},sessionId);
      await browser.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false},sessionId);
      if(reduced)await browser.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]},sessionId);
      if(shimTab)await browser.send('Page.addScriptToEvaluateOnNewDocument',{source:`(()=>{const t=${JSON.stringify(shimTab)};const q=chrome.tabs.query.bind(chrome.tabs);chrome.tabs.query=async(o)=>o&&o.active?[t]:q(o);})();`},sessionId);
      await browser.send('Page.navigate',{url},sessionId);await sleep(1400);return {targetId,sessionId};
    }
    const run=async(s,expression)=>(await browser.send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true},s)).result.value;
    async function shot(s,name,{full=false}={}){
      await run(s,`document.getAnimations().forEach(a=>a.finish())`);await sleep(150);
      let clip;if(full){const m=await browser.send('Page.getLayoutMetrics',{},s);clip={x:0,y:0,width:m.cssContentSize.width,height:Math.min(m.cssContentSize.height,12000),scale:1};}
      const {data}=await browser.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:full,...(clip?{clip}:{})},s);
      fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(data,'base64'));report.shots.push(name);
      // Layout check: text clipped without an ellipsis, or content wider than its box.
      report.overflow[name]=await run(s,`(()=>{const bad=[];const vw=document.documentElement.clientWidth;if(document.documentElement.scrollWidth>vw+1)bad.push('page scrolls sideways: '+document.documentElement.scrollWidth+'>'+vw);for(const el of document.querySelectorAll('body *')){const cs=getComputedStyle(el);if(cs.display==='none'||cs.visibility==='hidden'||!el.offsetParent&&cs.position!=='fixed')continue;if(el.scrollWidth>el.clientWidth+1&&cs.overflowX==='visible'&&el.clientWidth>0&&!['TABLE','svg','TBODY','THEAD','TR'].includes(el.tagName)&&el.children.length===0)bad.push((el.id||el.className||el.tagName)+' '+el.scrollWidth+'>'+el.clientWidth+' "'+el.textContent.trim().slice(0,40)+'"');}return bad.slice(0,12);})()`);
    }
    const close=t=>browser.send('Target.closeTarget',{targetId:t.targetId});
    // Real browsing to produce real counters, a risky page, and a link warning.
    const news=await open(`http://news.example:${port}/`,{width:1100,height:800});
    const tabs=JSON.parse(await (async()=>{const p=await open(base+'options.html');const v=await run(p.sessionId,`chrome.tabs.query({}).then(t=>JSON.stringify(t.map(x=>({id:x.id,url:x.url}))))`);await close(p);return v;})());
    const newsTab=tabs.find(t=>t.url.includes('news.example'));
    await run(news.sessionId,`document.getElementById('bad').click()`);await sleep(1200);
    const risky=await open(`http://bca-login-verify.example:${port}/masuk`,{width:1100,height:800});await sleep(800);
    await shot(risky.sessionId,'page-warning-in-site');
    const riskyTab=JSON.parse(await (async()=>{const p=await open(base+'options.html');const v=await run(p.sessionId,`chrome.tabs.query({}).then(t=>JSON.stringify(t.find(x=>x.url.includes('bca-login'))))`);await close(p);return v;})());
    const popup=async(name,tab,opts={})=>{const p=await open(base+'popup.html',{width:380,height:600,shimTab:tab,...opts});if(opts.before)await run(p.sessionId,opts.before);await sleep(300);await shot(p.sessionId,name);return p;};
    let p=await popup('popup-protected',newsTab);await close(p);
    p=await popup('popup-risky-why-open',riskyTab);await close(p);
    p=await popup('popup-keyboard-focus',newsTab,{before:`document.getElementById('site-toggle').focus({focusVisible:true})`});
    // Tab key presses for a real :focus-visible ring.
    for(let i=0;i<3;i++){await browser.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9},p.sessionId);await browser.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9},p.sessionId);}
    await shot(p.sessionId,'popup-keyboard-focus');await close(p);
    p=await popup('popup-internal-page',{id:-1,url:'chrome://newtab/'});await close(p);
    p=await popup('popup-long-domain',{...newsTab,url:`http://berita-terkini-dan-informasi-pemerintahan-daerah.kabupaten-contoh.example:${port}/`},{before:`document.getElementById('site-settings').open=true;document.getElementById('global-settings').open=true`});await close(p);
    p=await popup('popup-zoom-150',newsTab,{width:570,height:800,before:`document.documentElement.style.zoom='1.5'`});await close(p);
    // Site pause, then global pause (two clicks, as a user would).
    p=await open(base+'popup.html',{width:380,height:600,shimTab:newsTab});await run(p.sessionId,`document.getElementById('site-toggle').click()`);await sleep(900);await shot(p.sessionId,'popup-site-paused');
    await run(p.sessionId,`document.getElementById('site-toggle').click()`);await sleep(900);
    await run(p.sessionId,`document.getElementById('power').click()`);await sleep(200);await shot(p.sessionId,'popup-global-pause-confirm');
    await run(p.sessionId,`document.getElementById('power').click()`);await sleep(900);await shot(p.sessionId,'popup-global-paused');
    await run(p.sessionId,`document.getElementById('power').click()`);await sleep(900);await close(p);
    for(const [w,h] of [[1440,900],[1024,768],[390,844]]){const o=await open(base+'options.html',{width:w,height:h});await sleep(600);await shot(o.sessionId,`options-${w}`,{full:true});await close(o);}
    const o=await open(base+'options.html#data',{width:1280,height:900,reduced:true});await sleep(600);await shot(o.sessionId,'options-data-reduced-motion');await close(o);
    // Blocked page from the user's own threat list.
    const cfg=await open(base+'options.html');await run(cfg.sessionId,`new Promise(r=>chrome.runtime.sendMessage({type:'patch',patch:{threatDomains:['evil.example']}},r))`);await close(cfg);
    const blocked=await open(`http://evil.example:${port}/`,{width:1100,height:760});await sleep(600);await shot(blocked.sessionId,'blocked-threat-list');await close(blocked);
    const feedLike=await open(base+'blocked.html?feed=1',{width:1100,height:760});await shot(feedLike.sessionId,'blocked-direct-open-no-bypass');await close(feedLike);
    const after=await open(base+'options.html#ringkasan',{width:1280,height:900});await sleep(700);await shot(after.sessionId,'options-history-after-browsing',{full:true});
    report.stats=await run(after.sessionId,`new Promise(r=>chrome.runtime.sendMessage({type:'stats_summary'},v=>r(v.result&&{today:v.result.today,events:v.result.events.map(e=>({kind:e.kind,source:e.source,host:e.host,count:e.count}))})))`);
    report.storageCheck=await run(after.sessionId,`chrome.storage.local.get('activityStats').then(v=>{const s=JSON.stringify(v);return {hasQuery:/[?&]\\w+=/.test(s),hasPath:/\\/masuk/.test(s),bytes:s.length};})`);
    await close(after);
  }finally{await browser.close();server.close();fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));}
  console.log(JSON.stringify({shots:report.shots.length,overflow:Object.fromEntries(Object.entries(report.overflow).filter(([,v])=>v.length)),stats:report.stats,storage:report.storageCheck},null,1));
})().catch(e=>{console.error(e);process.exit(1);});
