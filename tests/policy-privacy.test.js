'use strict';
// Regression tests for the page-visible policy event (no lists or model weights) and the query-string shortlink rewrite.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');

class FakeEl{
  constructor(tag){this.tagName=String(tag).toUpperCase();this.children=[];this.attrs={};this.listeners={};this.style={cssText:'',setProperty(){}};this.classList={contains:()=>false,remove(){}};this.textContent='';this.className='';}
  append(...n){this.children.push(...n);}appendChild(n){this.children.push(n);return n;}
  setAttribute(k,v){this.attrs[k]=String(v);}getAttribute(k){return k in this.attrs?this.attrs[k]:null;}hasAttribute(k){return k in this.attrs;}removeAttribute(k){delete this.attrs[k];}
  addEventListener(t,f){(this.listeners[t]||=[]).push(f);}attachShadow(){return this.shadow=new FakeEl('shadow');}
  querySelector(){return this.children.find(c=>c instanceof FakeEl)||new FakeEl('x');}querySelectorAll(){return [];}remove(){this.removed=true;}focus(){}
  get title(){return this.attrs.title;}set title(v){this.attrs.title=v;}
}
class FakeAnchor extends FakeEl{
  constructor(){super('a');this.attrs.class='get-link btn';this.textContent='Get Link';}
  matches(sel){return /get-link/.test(sel);}
  get href(){const h=this.attrs.href;return h?new URL(h,'https://short.example/').href:'';}set href(v){this.attrs.href=v;}
  get target(){return '';}
}

// Loads the real content-script bundle into a stubbed page. `settings` is what storage.local holds.
async function load({pageUrl,settings={},gate=false,ancestors=[],modal=null}){
  const listeners={},dispatched=[],sent=[],anchor=gate?new FakeAnchor():null;
  class CustomEvent{constructor(type,init={}){this.type=type;this.detail=init.detail;this.cancelable=!!init.cancelable;this.defaultPrevented=false;}preventDefault(){if(this.cancelable)this.defaultPrevented=true;}}
  const body=new FakeEl('body');body.querySelectorAll=sel=>(anchor&&/#continue/.test(sel))?[anchor]:(modal&&/dialog/.test(sel))?[modal]:[];
  const documentElement=new FakeEl('html');
  const document={documentElement,body,referrer:'',
    addEventListener(t,f){(listeners[t]||=[]).push(f);},
    dispatchEvent(e){dispatched.push(e);for(const f of listeners[e.type]||[])f(e);return !e.defaultPrevented;},
    createElement:t=>new FakeEl(t),querySelector:()=>null,querySelectorAll:()=>[],elementFromPoint:()=>null};
  const url=new URL(pageUrl);
  const location={href:url.href,hostname:url.hostname,protocol:url.protocol,origin:url.origin,ancestorOrigins:ancestors,assign(v){this.assigned=v;}};
  const chrome={runtime:{id:'x',sendMessage:async m=>{sent.push(m);return {ok:true,result:[]};},onMessage:{addListener(){}}},storage:{local:{get:async()=>({settings})},onChanged:{addListener(){}}}};
  const context={document,location,chrome,CustomEvent,HTMLAnchorElement:FakeAnchor,URL,atob,innerWidth:1000,innerHeight:800,
    MutationObserver:class{observe(){}disconnect(){}},requestAnimationFrame:f=>f(),setTimeout:()=>1,clearTimeout(){},setInterval:()=>1,
    addEventListener(){},CSS:{escape:x=>x},performance:{getEntriesByType:()=>[]},console};
  context.window=context;context.window.top=context;context.globalThis=context;vm.createContext(context);
  // Same files, same order as the isolated-world entry in manifest.json.
  const files=JSON.parse(read('manifest.json')).content_scripts.find(c=>c.js.includes('content.js')).js;
  for(const f of files)vm.runInContext(read(f),context,{filename:f});
  for(let i=0;i<20;i++)await new Promise(r=>setImmediate(r));
  return {document,context,listeners,dispatched,sent,anchor,location,documentElement};
}
const SETTINGS={threatDomains:['threat-sentinel.example'],threatUrls:['https://threat-sentinel.example/exact'],customAds:['custom-ad-sentinel.example']};

test('F-05: the page-visible policy event carries only flags, no lists or model weights',async()=>{
  const x=await load({pageUrl:'https://news.example/',settings:SETTINGS});
  const events=x.dispatched.filter(e=>e.type==='blockAI:policy');assert(events.length>=1);
  for(const e of events){
    assert.deepEqual(Object.keys(e.detail).sort(),['ads','enabled','mlPhishing','mode','security']);
    const text=JSON.stringify(e.detail);
    for(const secret of ['threat-sentinel','custom-ad-sentinel','doubleclick','weights','bias','tld'])assert(!text.includes(secret),secret);
  }
});
test('F-05: list and model lookups still work in the isolated world over a secret per-page channel',async()=>{
  const x=await load({pageUrl:'https://news.example/',settings:SETTINGS});
  const key='0123456789abcdef0123456789abcdef',channel='blockAI:q:'+key;
  const ask=(name,kind,url)=>{const e=new x.context.CustomEvent(name,{cancelable:true,detail:{kind,url}});return !x.document.dispatchEvent(e);};
  assert.equal(ask(channel,'danger','http://threat-sentinel.example/x'),false,'no channel before the handshake');
  x.document.dispatchEvent(new x.context.CustomEvent('blockAI:hello',{detail:key}));
  assert(x.dispatched.some(e=>e.type==='blockAI:ack'));
  assert.equal(ask(channel,'danger','http://threat-sentinel.example/x'),true);
  assert.equal(ask(channel,'danger','http://sub.threat-sentinel.example/'),true);
  assert.equal(ask(channel,'danger','https://threat-sentinel.example/exact#frag'),true);
  assert.equal(ask(channel,'danger','https://fine.example/'),false);
  assert.equal(ask(channel,'domain','https://x.custom-ad-sentinel.example/p'),true);
  assert.equal(ask(channel,'domain','https://fine.example/'),false);
  assert.equal(ask(channel,'bogus','http://threat-sentinel.example/'),false);
  // A later hello (page forgery) cannot replace the channel; a wrong name is not answered.
  x.document.dispatchEvent(new x.context.CustomEvent('blockAI:hello',{detail:'f'.repeat(32)}));
  assert.equal(ask('blockAI:q:'+'f'.repeat(32),'danger','http://threat-sentinel.example/x'),false);
  assert.equal(ask(channel,'danger','http://threat-sentinel.example/x'),true);
});
test('YouTube pages are told ads:false unless a saved YouTube profile switches Iklan on',async()=>{
  const profile={ads:true,trackers:true,cosmetic:true,popups:true,phishing:true,mlPhishing:true,hideCookieBanners:false,popupMode:'balanced'};
  for(const pageUrl of ['https://www.youtube.com/watch?v=x','https://m.youtube.com/watch?v=x'])for(const [siteProfiles,ads] of [[[],false],[[{host:'youtube.com',settings:{...profile,ads:false}}],false],[[{host:'youtube.com',settings:profile}],true]]){
    const x=await load({pageUrl,settings:{siteProfiles}});
    const events=x.dispatched.filter(e=>e.type==='blockAI:policy');assert(events.length>=1);
    for(const e of events){assert.equal(e.detail.ads,ads,pageUrl);assert.equal(e.detail.security,true,pageUrl);}
  }
  const news=await load({pageUrl:'https://news.example/',settings:{}});
  assert(news.dispatched.filter(e=>e.type==='blockAI:policy').every(e=>e.detail.ads===true));
});
test('a frame nested in a YouTube embed on another site is told ads:false and asks for no regional ad rules',async()=>{
  const frame='https://googleads.g.doubleclick.net/pagead/ads';
  const nested=await load({pageUrl:frame,ancestors:['https://www.youtube.com','https://news.example']});
  const events=nested.dispatched.filter(e=>e.type==='blockAI:policy');assert(events.length>=1);
  for(const e of events){assert.equal(e.detail.ads,false);assert.equal(e.detail.security,true);}
  assert.equal(nested.sent.filter(m=>m.type==='site_selectors').length,0);
  const plain=await load({pageUrl:frame,ancestors:['https://news.example']});
  const plainEvents=plain.dispatched.filter(e=>e.type==='blockAI:policy');assert(plainEvents.length>=1);
  assert(plainEvents.every(e=>e.detail.ads===true));
  assert.equal(plain.sent.filter(m=>m.type==='site_selectors').length,1);
});
test("YouTube's own ad-blocker warning stays visible, also with Iklan switched on there; other sites keep the sweep",async()=>{
  const warning=()=>{const node=new FakeEl('div');node.textContent='Ad blocker detected. Please disable your ad blocker to continue watching.';node.closest=()=>null;node.querySelector=()=>null;return node;};
  const profile={siteProfiles:[{host:'youtube.com',settings:{ads:true,trackers:true,cosmetic:true}}]};
  for(const settings of [{},profile]){
    const modal=warning();await load({pageUrl:'https://www.youtube.com/watch?v=x',settings,modal});
    assert.equal(modal.hasAttribute('data-blockai-adblock-modal'),false,JSON.stringify(settings));
  }
  const modal=warning();await load({pageUrl:'https://safelink.example/go',settings:{},modal});
  assert.equal(modal.hasAttribute('data-blockai-adblock-modal'),true,'control: the sweep still runs on other sites');
});
test('F-05: popup-guard keeps no lists and no model weights in the page world',()=>{
  const source=read('popup-guard.js');
  assert(!/threatDomains|threatUrls|mlModel|policy\.domains|p\.domains/.test(source));
});

const b64=s=>Buffer.from(s).toString('base64');
test('F-06: a ?url=<base64> target is never navigated to silently',async()=>{
  const evil='https://evil.example/login';
  for(const query of ['url='+encodeURIComponent(b64(evil)),'go='+encodeURIComponent(evil)]){
    const x=await load({pageUrl:'https://short.example/gate?'+query,settings:{},gate:true});
    const a=x.anchor;
    assert(/evil\.example/.test(a.getAttribute('href')||''),'sanity: the helper still offers the target ('+query+')');
    // A rewrite is allowed only when it is labelled and a trusted click is held back for confirmation.
    assert(a.hasAttribute('data-blockai-direct'));assert.match(a.title,/evil\.example/);
    const click=x.listeners.click.at(-1);let prevented=false,stopped=false;
    click({type:'click',isTrusted:true,button:0,composedPath:()=>[a],preventDefault(){prevented=true;},stopImmediatePropagation(){stopped=true;}});
    assert(prevented&&stopped,'click must be held back');
    const ui=x.documentElement.children.find(c=>c.shadow);assert(ui,'confirmation dialog shown');
    const dialog=JSON.stringify(ui.shadow,(k,v)=>k==='listeners'||k==='style'||k==='classList'?undefined:v);
    assert(dialog.includes(evil)&&dialog.includes('evil.example'));
    assert.equal(x.location.assigned,undefined,'no navigation without a user decision');
  }
});
test('F-06: a target on the imported threat list is not even offered',async()=>{
  const x=await load({pageUrl:'https://short.example/gate?url='+encodeURIComponent(b64('https://threat-sentinel.example/')),settings:SETTINGS,gate:true});
  assert.equal(x.anchor.getAttribute('href'),null);
});
