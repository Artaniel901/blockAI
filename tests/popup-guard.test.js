'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
// The page-world guard holds no lists: domain and threat lookups are answered by the isolated world over a secret event
// name. The harness plays that isolated side with `oracle`, which policy() fills from the old-style detail fields.
function setup(){const listeners={},forwarded=[],events=[],sent=[],oracle={domains:[],threats:[]};let base=null;
  class Anchor{constructor(href,target='_self'){this.tagName='A';this.href=href;this.attrs={target};}getAttribute(k){return this.attrs[k]||null;}click(){forwarded.push(['anchor',this.href]);}}
  class Form{constructor(action,target='_self'){this.tagName='FORM';this.action=action;this.attrs={target};}getAttribute(k){return this.attrs[k]||null;}submit(){forwarded.push(['form',this.action]);}requestSubmit(button){forwarded.push(['requestSubmit',button]);}}
  const window={open(...args){forwarded.push(args);return {opened:true};}},document={addEventListener(n,fn){listeners[n]=fn;},dispatchEvent(e){
    if(e.type.startsWith('blockAI:q:')){sent.push(e);const d=e.detail;let host='';try{host=new URL(d.url,'https://news.example/').hostname;}catch{}
      const list=d.kind==='domain'?oracle.domains:oracle.threats;if(list.some(x=>host===x||host.endsWith('.'+x))){e.defaultPrevented=true;return false;}return true;}
    events.push(e.type);return true;},querySelector:()=>base};const navigator={userActivation:{isActive:false}};
  vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'../popup-guard.js'),'utf8'),{window,document,navigator,HTMLAnchorElement:Anchor,HTMLFormElement:Form,URL,location:{href:'https://news.example/'},CustomEvent:class{constructor(type,init={}){this.type=type;this.detail=init.detail;this.cancelable=!!init.cancelable;this.defaultPrevented=false;}},Reflect,crypto:require('node:crypto').webcrypto,Uint8Array});
  function dispatch(type,target,extra={}){const e={target,button:0,isTrusted:false,composedPath:()=>[target],preventDefault(){this.prevented=true;},stopImmediatePropagation(){this.stopped=true;},...extra};listeners[type](e);return e;}
  return {window,navigator,forwarded,events,Anchor,Form,dispatch,setBase:target=>base={getAttribute:()=>target},sent,oracle,policy:value=>{const {domains,threatDomains,...detail}=value;oracle.domains=domains||[];oracle.threats=threatDomains||[];listeners['blockAI:policy']({detail});}};
}
test('balanced popup blocking retains user-initiated login and same-tab navigation',()=>{
  const x=setup();x.policy({enabled:true,mode:'balanced',domains:['ads.example']});assert.equal(x.window.open('https://other.example/','_blank'),null);assert.equal(x.events.filter(t=>t==='blockAI:popup-blocked').length,1);
  x.navigator.userActivation.isActive=true;assert(x.window.open('https://accounts.example/login','_blank'));assert.equal(x.window.open('https://ads.example/','_blank'),null);assert(x.window.open('https://news.example/next','_self'));assert.equal(x.forwarded.length,2);
});
test('programmatic links are stopped only for popup destinations and pause restores behavior',()=>{
  const x=setup();x.policy({enabled:true,mode:'balanced',domains:['ads.example']});const a=new x.Anchor('https://other.example/','_blank');a.click();assert.equal(x.forwarded.length,0);
  new x.Anchor('https://other.example/','_self').click();assert.equal(x.forwarded.length,1);
  x.navigator.userActivation.isActive=true;a.click();assert.equal(x.forwarded.length,2);new x.Anchor('https://sub.ads.example/','_blank').click();assert.equal(x.forwarded.length,2);
  x.policy({enabled:false,mode:'strict',domains:[]});a.click();assert.equal(x.forwarded.length,3);
});
test('capture intercepts synthetic, middle, modified and base-target link navigation',()=>{
  const x=setup();x.policy({enabled:true,mode:'balanced',domains:['ads.example']});
  assert(x.dispatch('click',new x.Anchor('https://other.example/','_blank')).prevented);
  assert(!x.dispatch('click',new x.Anchor('https://accounts.example/','_blank'),{isTrusted:true}).prevented);
  assert(x.dispatch('auxclick',new x.Anchor('https://ads.example/'),{isTrusted:true,button:1}).prevented);
  assert(x.dispatch('click',new x.Anchor('https://ads.example/'),{isTrusted:true,ctrlKey:true}).prevented);
  x.setBase('_blank');assert(x.dispatch('click',new x.Anchor('https://ads.example/',''),{isTrusted:true}).prevented);
  x.policy({enabled:true,mode:'strict',domains:[]});assert(x.dispatch('click',new x.Anchor('https://accounts.example/'),{isTrusted:true,shiftKey:true}).prevented);
});
test('forms cover native submit, requestSubmit, submitter overrides and same-frame login',()=>{
  const x=setup();x.policy({enabled:true,mode:'balanced',domains:['ads.example']});const f=new x.Form('https://other.example/','_blank');f.submit();f.requestSubmit();assert.equal(x.forwarded.length,0);
  new x.Form('https://accounts.example/login','_self').submit();assert.equal(x.forwarded.length,1);x.navigator.userActivation.isActive=true;f.submit();assert.equal(x.forwarded.length,2);
  const submitter={getAttribute:k=>({formaction:'https://ads.example/',formtarget:'_blank'})[k]||null,formAction:'https://ads.example/'};
  assert(x.dispatch('submit',new x.Form('https://accounts.example/'),{isTrusted:true,submitter}).prevented);
  f.requestSubmit(submitter);assert.equal(x.forwarded.length,2);x.policy({enabled:false,mode:'strict',domains:[]});f.submit();assert.equal(x.forwarded.length,3);
});
test('strict mode stops new windows while pause restores original window.open',()=>{
  const x=setup();x.navigator.userActivation.isActive=true;x.policy({enabled:true,mode:'strict',domains:[]});assert.equal(x.window.open('https://accounts.example/','login'),null);x.policy({enabled:false,mode:'strict',domains:[]});assert(x.window.open('https://accounts.example/','login'));
});
