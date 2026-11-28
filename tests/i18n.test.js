const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const data=require('../data/i18n.js');globalThis.BlockAIStrings=data;const I=require('../i18n.js');
const ANDROID_LANGS=['en','in','ms','fil','vi','th','zh-Hans','yue','nan','ja','ko','ru','de','es','pt-BR','pt-PT'];

test('the chooser offers exactly the 16 languages of the Android app',()=>{
  assert.deepEqual(I.CODES,ANDROID_LANGS);assert.deepEqual(Object.keys(data),ANDROID_LANGS);
  for(const l of I.LANGS){assert.ok(l.name&&l.html);}
});
test('every language has every key, with no empty text',()=>{
  const keys=Object.keys(data.en);assert.ok(keys.length>=70);
  for(const code of ANDROID_LANGS){
    const t=data[code];
    assert.deepEqual(keys.filter(k=>!(k in t)),[],code+' misses keys');assert.deepEqual(Object.keys(t).filter(k=>!keys.includes(k)),[],code+' has extra keys');
    for(const k of keys)assert.ok(typeof t[k]==='string'&&t[k].trim().length>0,`${code}.${k} is empty`);
  }
});
test('placeholders match the English text in every language',()=>{
  const slots=s=>[...s.matchAll(/%(\d+)\$[sd]/g)].map(m=>m[1]).sort().join(',');
  for(const code of ANDROID_LANGS)for(const k of Object.keys(data.en))assert.equal(slots(data[code][k]),slots(data.en[k]),`${code}.${k}`);
});
test('translations are not copies of English where the script differs',()=>{
  // Latin-script languages may share names (product names); check scripts that cannot be an English copy.
  for(const code of ['th','zh-Hans','yue','nan','ja','ko','ru'])for(const k of ['status_on_about','sec_title','link_intro','dl_empty','d_exe'])assert.notEqual(data[code][k],data.en[k],`${code}.${k}`);
});
test('Indonesian wording for the three home buttons stays plain',()=>{
  assert.equal(data.in.home_browse_title,'Buka internet');assert.match(data.in.home_check_title,/file|berkas/i);
});
test('lookup falls back to English, then to the key, and fills placeholders',()=>{
  assert.equal(I.t('in','guard_threats','3'),'3 aplikasi berbahaya ditemukan');
  assert.equal(I.t('unknown-code','status_on_title'),I.t('in','status_on_title'),'a bad stored code behaves like the legacy default');
  assert.equal(I.t('en','no_such_key_xyz'),'no_such_key_xyz');
  assert.equal(I.format('%2$s then %1$s',['a','b']),'b then a');
});
test('defaults: existing installs Indonesian, fresh installs English',()=>{
  assert.equal(I.LEGACY,'in');assert.equal(I.FRESH,'en');assert.equal(I.resolve(undefined),'in');assert.equal(I.resolve('de'),'de');assert.equal(I.resolve('xx'),'in');
});
test('every data-i18n key used by the pages exists',()=>{
  const used=new Set();
  for(const file of ['pages/popup.html','pages/check.html','pages/popup-home.js','pages/check.js']){
    const p=path.join(__dirname,'..',file);if(!fs.existsSync(p))continue;const text=fs.readFileSync(p,'utf8');
    for(const m of text.matchAll(/data-i18n="([a-z0-9_]+)"/g))used.add(m[1]);
    for(const m of text.matchAll(/data-i18n-attr="([^"]+)"/g))for(const pair of m[1].split(';'))used.add(pair.split(':')[1].trim());
    for(const m of text.matchAll(/\bT\('([a-z0-9_]+)'/g))used.add(m[1]);
    // Keys chosen at run time (T(WORD[v]), T(cond?'a':'b')): any quoted word with a known key prefix counts as a key.
    for(const m of text.matchAll(/'((?:status|verdict|link|sec|guard|dl|d|c|r|home|details|lang|no|found|local|try)_[a-z0-9_]+)'/g))used.add(m[1]);
  }
  assert.deepEqual([...used].filter(k=>!(k in data.en)),[]);
});
test('the language chooser persists the choice',async()=>{
  const store={};globalThis.chrome={storage:{local:{get:async k=>({[k]:store[k]}),set:async o=>Object.assign(store,o)}}};
  assert.equal(await I.load(),'in');await I.set('ja');assert.equal(store.uiLang,'ja');assert.equal(I.lang(),'ja');
  I.set('xx').then(()=>assert.fail('accepted a bad code'),()=>{});
  assert.equal(await I.load(),'ja');delete globalThis.chrome;
});
