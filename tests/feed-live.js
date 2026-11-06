'use strict';
// Downloads the real threat lists in a real extension, using a throwaway profile. Opens no website.
// Usage: node tests/feed-live.js <extension-folder>
const path=require('node:path'),{launch}=require('./chrome-session');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const browser=await launch();
  try{
    const ext=await browser.send('Extensions.loadUnpacked',{path:path.resolve(process.argv[2])});
    const {targetId}=await browser.send('Target.createTarget',{url:`chrome-extension://${ext.id}/pages/popup.html`});
    const {sessionId}=await browser.send('Target.attachToTarget',{targetId,flatten:true});
    await browser.send('Runtime.enable',{},sessionId);
    const read=async()=>(await browser.send('Runtime.evaluate',{expression:`chrome.storage.local.get('threatFeedMeta').then(v=>JSON.stringify(v.threatFeedMeta||null))`,awaitPromise:true,returnByValue:true},sessionId)).result.value;
    let meta='null';for(let i=0;i<30&&meta==='null';i++){await sleep(2000);meta=await read();}
    console.log('threatFeedMeta',meta);
    const stored=await browser.send('Runtime.evaluate',{expression:`chrome.storage.local.getBytesInUse('threatFeedData')`,awaitPromise:true,returnByValue:true},sessionId);
    console.log('bytes',stored.result.value);
  }finally{await browser.close();}
  process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
