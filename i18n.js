(function(root){
  'use strict';
  // Interface language for the new home and check pages. The choice belongs to the app (not the browser locale) and
  // lives in chrome.storage.local as "uiLang". Strings are in data/i18n.js and must exist in every language.
  const LANGS=[
    {code:'en',name:'English',html:'en'},{code:'in',name:'Bahasa Indonesia',html:'id'},{code:'ms',name:'Bahasa Melayu',html:'ms'},
    {code:'fil',name:'Filipino',html:'fil'},{code:'vi',name:'Tiếng Việt',html:'vi'},{code:'th',name:'ไทย',html:'th'},
    {code:'zh-Hans',name:'普通话（简体）',html:'zh-Hans'},{code:'yue',name:'廣東話',html:'yue'},{code:'nan',name:'閩南語（台語）',html:'nan'},
    {code:'ja',name:'日本語',html:'ja'},{code:'ko',name:'한국어',html:'ko'},{code:'ru',name:'Русский',html:'ru'},
    {code:'de',name:'Deutsch',html:'de'},{code:'es',name:'Español',html:'es'},{code:'pt-BR',name:'Português (Brasil)',html:'pt-BR'},
    {code:'pt-PT',name:'Português (Portugal)',html:'pt-PT'}
  ];
  const CODES=LANGS.map(l=>l.code);
  // Existing installs were Indonesian before this setting existed; a fresh install starts in English like the Android app.
  const LEGACY='in',FRESH='en';
  const data=()=>root.BlockAIStrings||{};
  const valid=code=>typeof code==='string'&&CODES.includes(code);
  const resolve=code=>valid(code)?code:LEGACY;
  const htmlLang=code=>(LANGS.find(l=>l.code===code)||LANGS[1]).html;
  function format(text,args){return String(text).replace(/%(\d+)\$[sd]/g,(m,n)=>args[n-1]==null?'':String(args[n-1]));}
  // Missing keys fall back to English, then to the key itself, so a gap is visible instead of blank.
  function t(code,key,...args){const all=data();const text=all[resolve(code)]?.[key]??all.en?.[key]??key;return format(text,args);}
  let current=LEGACY;const listeners=new Set();
  const lang=()=>current;
  async function load(){
    try{const {uiLang}=await chrome.storage.local.get('uiLang');current=resolve(uiLang);}catch{current=LEGACY;}
    return current;
  }
  async function set(code){
    if(!valid(code))throw new Error('Unknown language');
    current=code;await chrome.storage.local.set({uiLang:code});apply();for(const f of listeners)f(code);
  }
  const tr=(key,...args)=>t(current,key,...args);
  // data-i18n="key" sets text; data-i18n-attr="aria-label:key;title:key2" sets attributes. Optional data-i18n-args="a|b".
  function apply(scope){
    const doc=root.document;if(!doc)return;
    const host=scope||doc;
    for(const el of host.querySelectorAll('[data-i18n]'))el.textContent=tr(el.dataset.i18n,...(el.dataset.i18nArgs?el.dataset.i18nArgs.split('|'):[]));
    for(const el of host.querySelectorAll('[data-i18n-attr]'))for(const pair of el.dataset.i18nAttr.split(';')){const [attr,key]=pair.split(':');if(attr&&key)el.setAttribute(attr.trim(),tr(key.trim()));}
    for(const el of host.querySelectorAll('[data-i18n-lang]'))el.setAttribute('lang',htmlLang(current));
    if(!scope&&doc.documentElement&&doc.documentElement.dataset.i18nRoot!==undefined)doc.documentElement.lang=htmlLang(current);
  }
  const api={LANGS,CODES,LEGACY,FRESH,valid,resolve,htmlLang,format,t,tr,lang,load,set,apply,onChange:f=>listeners.add(f)};
  root.BlockAII18n=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);
