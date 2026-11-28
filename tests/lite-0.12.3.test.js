'use strict';
// Run from this folder's parent: node --test tests/
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const S=require('../data/seed.js'),ML=require('../phishing-ml.js');
globalThis.BlockAIPhishingML=ML;
const C=require('../core.js');
const rule=(url,extra={})=>C.inspectLink(url,{mode:'balanced',threatDomains:[],threatUrls:[],...extra},S);
const warned=url=>rule(url).level==='warning';

test('Indonesian brand phishing is warned, including in subdomains',()=>{
  for(const url of ['https://secure-login-bca-verifikasi.example-bank.xyz/akun/update?id=1','https://klikbca-secure-update.top/login','https://bri-login.example.xyz/','https://dana-bonus.example.top/','https://ovo-hadiah.example.icu/klaim','https://mandiri-verifikasi.example.xyz/','https://tokopedia-login.example.xyz/','https://shopee.example.xyz/akun/masuk'])assert.equal(warned(url),true,url);
});
test('official bank and wallet domains stay clean',()=>{
  for(const url of ['https://ibank.klikbca.com/login','https://www.bca.co.id/id/login','https://mybca.bca.co.id/login','https://ib.bri.co.id/login','https://bankmandiri.co.id/akun','https://www.dana.id/login','https://www.ovo.id/account','https://accounts.tokopedia.com/login','https://shopee.co.id/buyer/login','https://ibank.bni.co.id/login','https://bankbsi.co.id/login'])assert.equal(warned(url),false,url);
});
test('names that merely contain a short brand stay clean',()=>{
  for(const url of ['https://www.cambridge.org/login','https://fabric.example.com/login','https://brimob.polri.go.id/login','https://www.dana-farber.org/account','https://www.danamon.co.id/login','https://www.novotel.com/account','https://www.ovoenergy.com/login','https://abcabc.example.com/signin'])assert.equal(warned(url),false,url);
});
test('a generic use of a short brand word needs a sensitive hostname',()=>{
  assert.equal(warned('https://koperasi-mandiri.id/login'),false);
  assert.equal(warned('https://bca-travel.example.com/login'),false);
});
test('lookalike domains are warned, real internationalized names are not',()=>{
  const mixed=new URL('https://pаypal.com/').hostname,whole=new URL('https://аррӏе.com/').hostname;
  assert.ok(mixed.startsWith('xn--'));assert.ok(whole.startsWith('xn--'));
  assert.equal(warned('https://'+mixed+'/signin'),true);
  assert.equal(warned('https://'+mixed+'/'),true);
  assert.equal(warned('https://'+whole+'/'),true);
  assert.equal(rule('https://xn--bcher-kva.example/').level,'unlisted');
  for(const name of ['münchen.de','сбербанк.ru','日本語.jp','café.fr'])assert.equal(warned('https://'+new URL('https://'+name+'/').hostname+'/'),false,name);
  // Malformed punycode must neither throw nor warn. The URL parser usually rejects it first (level 'unknown').
  for(const url of ['https://xn--a.example/','https://xn--zzzzzzzzzzzzz.example/'])assert.notEqual(rule(url).level,'warning',url);
});
test('user-uploaded executables are no longer trusted, real releases are',()=>{
  for(const url of ['https://raw.githubusercontent.com/evil/x/main/payload.exe','https://github.com/evil/x/raw/main/payload.exe','https://gitlab.com/evil/x/-/raw/main/payload.exe','https://gist.githubusercontent.com/evil/1/raw/run.ps1'])assert.equal(ML.isMalwareUrl(url),true,url);
  for(const url of ['https://github.com/nodejs/node/releases/download/v22.0.0/node-v22.0.0-x64.msi','https://gitlab.com/x/y/-/releases/v1/downloads/setup.exe','https://www.python.org/ftp/python/3.13.0/python-3.13.0-amd64.exe','https://raw.githubusercontent.com/nodejs/node/main/README.md'])assert.equal(ML.isMalwareUrl(url),false,url);
});
test('a lookalike of a redirect host is not unwrapped',()=>{
  assert.notEqual(ML.score(ML.DEFAULT_MODEL,'https://evilfacebook.com/?u=https://www.tokopedia.com/'),ML.score(ML.DEFAULT_MODEL,'https://www.tokopedia.com/'));
});
test('a site marked safe still overrides brand warnings through the existing content.js gate',()=>{
  const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
  assert.match(read('content.js'),/rule\.level!=='blocked'&&trusted\(anchor\.href\)/);
});
test('page and isolated engine copies are identical and version strings agree',()=>{
  const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
  assert.equal(read('phishing-ml-page.js'),read('phishing-ml.js'));
  // manifest.json is the only version source: the worker and the panel read it at runtime.
  assert.match(read('background.js'),/WORKER_BUILD=chrome\.runtime\.getManifest\(\)\.version\+'-lite'/);
  for(const page of ['pages/popup.html','pages/options.html'])assert.doesNotMatch(read(page),/v\d+\.\d+\.\d+/,page+' must not hard-code a version');
});
