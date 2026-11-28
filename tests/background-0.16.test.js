'use strict';
// Background behaviour added in 0.16.0: uiLang defaults, download classification, Companion-backed requests.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const C=require('../core'),S=require('../data/seed');
const BS=String.fromCharCode(92),win=n=>'C:'+BS+'Users'+BS+'a'+BS+'Downloads'+BS+n;
function area(){const data={};return {data,async get(keys){if(keys==null)return {...data};if(typeof keys==='string')return {[keys]:data[keys]};if(Array.isArray(keys))return Object.fromEntries(keys.map(k=>[k,data[k]]));return {...data};},async set(v){Object.assign(data,structuredClone(v));},async remove(keys){for(const k of Array.isArray(keys)?keys:[keys])delete data[k];}};}
function setup({link,items={}}={}){
  const local=area(),session=area();let listener,installed,created,changed,dynamic=[];const calls=[];
  const downloads={onCreated:{addListener:f=>created=f},onChanged:{addListener:f=>changed=f},async search({id}){return items[id]?[items[id]]:[];}};
  for(const name of ['open','show','showDefaultFolder','acceptDanger','removeFile','cancel','pause','resume','drag','erase'])downloads[name]=(...a)=>{calls.push(name);};
  const chrome={storage:{local,session},downloads,runtime:{id:'blockai-test',getManifest:()=>({version:'0.16.0',action:{default_popup:'pages/popup.html'}}),getURL:p=>'chrome-extension://blockai-test/'+p,onMessage:{addListener:fn=>listener=fn},onInstalled:{addListener:fn=>installed=fn},onStartup:{addListener(){}}},tabs:{onRemoved:{addListener(){}},async query(){return [];}},action:{async setBadgeBackgroundColor(){}},declarativeNetRequest:{async isRegexSupported(){return {isSupported:true};},async getDynamicRules(){return dynamic;},async updateDynamicRules({addRules}){dynamic=structuredClone(addRules);},async updateEnabledRulesets(){},async setExtensionActionOptions(){},async getMatchedRules(){return {rulesMatchedInfo:[]};}}};
  const source=fs.readFileSync(path.join(__dirname,'../background.js'),'utf8').replace(/^import .*;\r?\n/gm,'');
  const ctx={chrome,BlockAICore:C,BlockAISeed:S,BlockAIFilters:require('../data/filters'),BlockAIThreatFeed:require('../threat-feed'),BlockAIStats:require('../stats'),BlockAIBackup:require('../backup'),BlockAIPhishingML:require('../phishing-ml'),BlockAIDownloadGuard:require('../download-guard'),BlockAICompanionLink:link,URL,crypto:require('node:crypto').webcrypto,console,setTimeout,clearTimeout};
  vm.runInNewContext(source,ctx);
  const ui={id:'blockai-test',url:'chrome-extension://blockai-test/pages/popup.html'},page={id:'blockai-test',url:'https://news.example/a',tab:{id:7},frameId:0,documentId:'d'};
  const settle=()=>new Promise(r=>setTimeout(r,20));
  return {local,session,ui,page,calls,installed:d=>installed(d),create:id=>created({id}),change:(id,delta={state:{current:'complete'}})=>changed({id,...delta}),settle,send:(m,sender=ui)=>new Promise(r=>listener(m,sender,r))};
}
globalThis.BlockAIPhishingML=require('../phishing-ml');
const item=(over={})=>({id:1,filename:win('setup.exe'),url:'https://dl.vendor.example/setup.exe',finalUrl:'https://dl.vendor.example/setup.exe',referrer:'https://vendor.example/',danger:'safe',state:'complete',exists:true,...over});
const plain=v=>JSON.parse(JSON.stringify(v));

test('interface language: a fresh install starts in English, an upgrade or restart stays Indonesian',async()=>{
  const fresh=setup();await fresh.installed({reason:'install'});assert.equal(fresh.local.data.uiLang,'en');
  const old=setup();await old.local.set({settings:C.normalize({})});await old.installed({reason:'update',previousVersion:'0.15.0'});assert.equal(old.local.data.uiLang,'in');
  const chosen=setup();await chosen.local.set({uiLang:'ja'});await chosen.installed({reason:'update',previousVersion:'0.15.0'});assert.equal(chosen.local.data.uiLang,'ja','an explicit choice is never overwritten');
});
test('existing storage survives the 0.16.0 start: settings and learning are untouched',async()=>{
  const x=setup();const settings=C.normalize({ads:false,threatDomains:['evil.example']}),mlLearning={base:'x',trusted:['a.example'],reported:[],updates:3};
  await x.local.set({settings,mlLearning,activityStats:{days:{}},uiLang:'in'});await x.installed({reason:'update',previousVersion:'0.15.0'});
  assert.deepEqual(x.local.data.mlLearning,mlLearning);assert.deepEqual(x.local.data.activityStats,{days:{}});assert.equal(x.local.data.settings.ads,false);assert.deepEqual(x.local.data.settings.threatDomains,['evil.example']);
});
test('a finished download is classified and listed; the file is never touched',async()=>{
  const x=setup({items:{1:item(),2:item({id:2,filename:win('invoice.pdf.exe'),url:'https://f.example/invoice.pdf.exe',finalUrl:'https://f.example/invoice.pdf.exe'}),3:item({id:3,filename:win('notes.txt'),url:'https://f.example/n.txt',finalUrl:'https://f.example/n.txt'})}});
  await x.installed({reason:'install'});for(const id of [1,2,3]){x.create(id);x.change(id);}await x.settle();
  const list=(await x.send({type:'downloads_list'})).result;
  assert.deepEqual(list.map(e=>[e.name,e.verdict]).sort(),[['invoice.pdf.exe','danger'],['notes.txt','safe'],['setup.exe','check']]);
  assert.ok(!JSON.stringify(list).includes('Users'),'no folder path is stored');assert.deepEqual(x.calls,[],'no download API that opens, shows or changes a file was called');
  assert.ok(x.session.data.downloadChecks,'kept in session storage, not on disk');assert.equal(x.local.data.downloadChecks,undefined);
});
test('the list is capped at 20 and can be read or cleared by the panel only',async()=>{
  const items={};for(let i=1;i<=25;i++)items[i]=item({id:i,filename:win('f'+i+'.zip'),url:'https://f.example/'+i,finalUrl:'https://f.example/'+i});
  const x=setup({items});await x.installed({reason:'install'});for(let i=1;i<=25;i++)x.change(i);await x.settle();
  assert.equal((await x.send({type:'downloads_list'})).result.length,20);
  assert.equal((await x.send({type:'downloads_list'},x.page)).ok,false,'a web page cannot read the list');
  assert.equal((await x.send({type:'downloads_clear'},x.page)).ok,false);
  assert.equal((await x.send({type:'downloads_clear'})).ok,true);assert.equal((await x.send({type:'downloads_list'})).result.length,0);
});
test('nothing is recorded while protection or Link Guard is off',async()=>{
  const x=setup({items:{1:item()}});await x.installed({reason:'install'});await x.send({type:'patch',patch:{phishing:false}});x.change(1);await x.settle();
  assert.equal((await x.send({type:'downloads_list'})).result.length,0);
});
test('with the Companion connected a finished file is inspected and a dangerous verdict is kept beside the local one',async()=>{
  const asked=[];const link={start(){},connect(){},async status(){return {status:'connected',linked:true};},async securityState(){return {ok:true,data:{score:88,level:'ok',findings:0,guard:{dangerous:0,suspicious:1}}};},async inspectFile(p){asked.push(p);return {ok:true,data:{verdict:'dangerous',reasons:['eicar']}};}};
  const x=setup({link,items:{4:item({id:4,filename:win('report.pdf'),url:'https://f.example/r.pdf',finalUrl:'https://f.example/r.pdf'})}});
  await x.installed({reason:'install'});x.change(4);await x.settle();await x.settle();
  assert.deepEqual(asked,[win('report.pdf')]);const e=(await x.send({type:'downloads_list'})).result[0];assert.equal(e.verdict,'safe','the local verdict is kept as is');assert.deepEqual(plain(e.companion),{state:'done',verdict:'dangerous',reasons:['eicar']});
  const sec=(await x.send({type:'security_state'})).result;assert.equal(sec.status,'connected');assert.equal(sec.result.data.score,88);assert.equal(sec.cached.data.score,88);
  assert.equal((await x.send({type:'security_state'},x.page)).ok,false,'a web page cannot ask');assert.equal((await x.send({type:'download_inspect',id:4},x.page)).ok,false);
});
test('without a Companion, or with an old one, the panel gets a plain answer',async()=>{
  const none=setup({link:{start(){},connect(){},async status(){return {status:'absent',linked:false};},async securityState(){throw new Error('must not be called');}},items:{1:item()}});
  await none.installed({reason:'install'});none.change(1);await none.settle();
  const r=(await none.send({type:'security_state'})).result;assert.equal(r.status,'absent');assert.deepEqual(plain(r.result),{ok:false,reason:'unavailable'});
  assert.equal(plain((await none.send({type:'downloads_list'})).result[0].companion).state,'unavailable');
  const old=setup({link:{start(){},connect(){},async status(){return {status:'connected'};},async securityState(){return {ok:false,reason:'unsupported'};},async inspectFile(){return {ok:false,reason:'unsupported'};}},items:{1:item()}});
  await old.installed({reason:'install'});old.change(1);await old.settle();await old.settle();
  assert.equal((await old.send({type:'security_state'})).result.result.reason,'unsupported');assert.equal(plain((await old.send({type:'downloads_list'})).result[0].companion).state,'unsupported');
});
test('no source file calls a download API that opens, shows or accepts a file',()=>{
  const bad=/downloads\s*\.\s*(open|show|showDefaultFolder|acceptDanger|removeFile|drag)\b/;
  for(const dir of ['.','pages'])for(const f of fs.readdirSync(path.join(__dirname,'..',dir))){if(!f.endsWith('.js'))continue;assert.ok(!bad.test(fs.readFileSync(path.join(__dirname,'..',dir,f),'utf8')),dir+'/'+f);}
});
