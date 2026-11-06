'use strict';
// Real Chrome with the installed extension. DNS maps to loopback, so no real site is contacted.
// Usage: node tests/features-browser.js <extension-folder>
const http=require('node:http'),path=require('node:path'),fs=require('node:fs'),{launch}=require('./chrome-session');
const extPath=path.resolve(process.argv[2]);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const hits=[];let page='';
const server=http.createServer((req,res)=>{hits.push(req.headers.host.split(':')[0]+new URL(req.url,'http://x').pathname);res.setHeader('content-type',req.url.endsWith('.js')?'text/javascript':'text/html; charset=utf-8');res.end(req.url.endsWith('.js')?'':page);});
const results=[];const check=(name,ok,detail='')=>{results.push(ok);console.log((ok?'PASS':'FAIL').padEnd(5),name,ok?'':detail);};
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;
  const browser=await launch({localOnly:true});
  try{
    const ext=await browser.send('Extensions.loadUnpacked',{path:extPath});await sleep(3500);
    const open=async url=>{const {targetId}=await browser.send('Target.createTarget',{url:'about:blank'});const {sessionId}=await browser.send('Target.attachToTarget',{targetId,flatten:true});await browser.send('Page.enable',{},sessionId);await browser.send('Runtime.enable',{},sessionId);await browser.send('Page.navigate',{url},sessionId);return {targetId,sessionId};};
    const run=async(s,expression)=>(await browser.send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true},s)).result.value;
    const panel=await open(`chrome-extension://${ext.id}/pages/popup.html`);await sleep(1200);const p=panel.sessionId;
    const info=JSON.parse(await run(p,`(async()=>{const d=chrome.declarativeNetRequest;return JSON.stringify({version:chrome.runtime.getManifest().version,enabled:await d.getEnabledRulesets(),left:await d.getAvailableStaticRuleCount(),guaranteed:d.GUARANTEED_MINIMUM_STATIC_RULES,state:await new Promise(r=>chrome.runtime.sendMessage({type:'state'},v=>r(v?.result))),alarm:await chrome.alarms.get('threat-feed')});})()`));
    console.log('version',info.version,'| static left',info.left,'of guaranteed',info.guaranteed,'| ruleCount',info.state.ruleCount,'| feed',JSON.stringify(info.state.threatFeed));
    check('both rulesets are enabled',info.enabled.includes('ads')&&info.enabled.includes('trackers'),JSON.stringify(info.enabled));
    check('rules fit the guaranteed budget',info.left>=info.guaranteed-29000-1&&info.guaranteed>=29000,String(info.left));
    check('no background error after load',!info.state.lastError,info.state.lastError);
    check('threat list alarm is scheduled',!!info.alarm&&info.alarm.periodInMinutes===720,JSON.stringify(info.alarm));
    const network=async(host,scripts)=>{hits.length=0;page='<!doctype html><title>p</title>'+scripts.map(s=>`<script src="http://${s}:${port}/x.js"></script>`).join('');const t=await open(`http://${host}:${port}/`);await sleep(1800);await browser.send('Target.closeTarget',{targetId:t.targetId});return scripts.map(s=>hits.some(h=>h.startsWith(s+'/')));};
    const ads=await network('news.example.org',['doubleclick.net','ad.daum.net','adcr.naver.com','cdn.example.net']);
    check('EasyList and Korean ad domains are blocked',!ads[0]&&!ads[1]&&!ads[2],JSON.stringify(ads));
    check('an ordinary third-party script still loads',ads[3]===true,JSON.stringify(ads));
    const bank=await network('www.bca.co.id',['doubleclick.net']);check('a bank page is never filtered',bank[0]===true,JSON.stringify(bank));
    const gov=await network('layanan.kemenkeu.go.id',['doubleclick.net']);check('a government page is never filtered',gov[0]===true,JSON.stringify(gov));
    const filters=require(path.join(extPath,'data/filters.js')).siteCosmetic;
    const entry=Object.entries(filters).find(([h,l])=>/[.](id|kr|com)$/.test(h)&&l.some(s=>/^[.][a-zA-Z0-9_-]+$/.test(s)));
    if(entry){const host=entry[0],sel=entry[1].find(s=>/^[.][a-zA-Z0-9_-]+$/.test(s));page=`<!doctype html><title>c</title><p>main text for layout</p><div class="${sel.slice(1)}" style="width:300px;height:60px">ad</div><div id="seedad" class="advertisement" style="width:300px;height:60px">ad</div>`;const t=await open(`http://www.${host}:${port}/`);await sleep(2200);const hidden=await run(t.sessionId,`document.querySelector('${sel}')?.hasAttribute('data-blockai-hidden')`);check('regional cosmetic rule hides its element on '+host,hidden===true,String(hidden));await browser.send('Target.closeTarget',{targetId:t.targetId});}
    await run(p,`chrome.storage.local.set({threatFeedData:'evil-feed.example bad.example.net bca.co.id',threatFeedMeta:{count:2,updatedAt:Date.now(),error:null}})`);
    page='<!doctype html><title>landed</title>';
    const feed=await open(`http://www.evil-feed.example:${port}/login?a=1`);await sleep(1800);
    const at=await run(feed.sessionId,'location.href');
    check('a listed domain lands on the blocked page',at.includes('/pages/blocked.html')&&at.includes('feed=1'),at);
    const shown=await run(feed.sessionId,`JSON.stringify({host:document.getElementById('feed-host')?.textContent,hidden:document.getElementById('feed-reason')?.hidden})`);
    check('the blocked page names the domain',shown.includes('www.evil-feed.example')&&shown.includes('"hidden":false'),shown);
    await run(feed.sessionId,`document.getElementById('feed-once').click()`);await sleep(1800);
    const after=await run(feed.sessionId,'location.href');check('"Buka sekali" opens the site',after.startsWith('http://www.evil-feed.example'),after);
    const dotted=await open(`http://bad.example.net.:${port}/`);await sleep(1800);const dottedAt=await run(dotted.sessionId,'location.href');check('a trailing dot does not evade the list',dottedAt.includes('/pages/blocked.html'),dottedAt);
    await run(dotted.sessionId,`document.getElementById('feed-safe').click()`);await sleep(1800);
    const again=await open(`http://bad.example.net:${port}/`);await sleep(1800);const againAt=await run(again.sessionId,'location.href');check('"Situs ini aman" on the blocked page is remembered',againAt.startsWith('http://bad.example.net'),againAt);
    const listedBank=await open(`http://www.bca.co.id:${port}/`);await sleep(1500);const bankAt=await run(listedBank.sessionId,'location.href');check('a bank stays reachable even if the list names it',bankAt.startsWith('http://www.bca.co.id'),bankAt);
    await run(p,`chrome.storage.local.get('mlLearning').then(v=>chrome.storage.local.set({mlLearning:{...(v.mlLearning||{}),trusted:['evil-trusted.example']},threatFeedData:'evil-trusted.example filler.example'}))`);await sleep(500);
    const pageTrust=await open(`http://www.evil-trusted.example:${port}/`);await sleep(1800);const pageTrustAt=await run(pageTrust.sessionId,'location.href');check('trust from the in-page warning cannot skip the list',pageTrustAt.includes('/pages/blocked.html'),pageTrustAt);
    const clean=await open(`http://www.ok-site.example:${port}/`);await sleep(1500);const cleanAt=await run(clean.sessionId,'location.href');check('an unlisted domain is untouched',cleanAt.startsWith('http://www.ok-site.example'),cleanAt);
    await run(p,`new Promise(r=>chrome.runtime.sendMessage({type:'patch',patch:{threatDomains:['import-list.example']}},r))`);await sleep(600);
    const dnr=await open(`http://import-list.example:${port}/`);await sleep(1800);const dnrAt=await run(dnr.sessionId,'location.href');
    check('an imported list still redirects to the blocked page',String(dnrAt).includes('/pages/blocked.html'),String(dnrAt));
    const forged=await open(`chrome-extension://${ext.id}/pages/blocked.html?feed=1&url=http%3A%2F%2Fattacker.example%2F`);await sleep(1200);
    const forgedState=await run(forged.sessionId,`document.getElementById('feed-reason').hidden`);
    check('a forged blocked-page address offers no bypass',forgedState===true,String(forgedState));
  }catch(e){results.push(false);console.log('ERROR',e.stack||e);}
  await browser.close();server.close();
  console.log('summary',results.filter(Boolean).length+'/'+results.length);process.exit(0);
})();
