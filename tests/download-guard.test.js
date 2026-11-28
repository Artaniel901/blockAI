'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const ML=require('../phishing-ml');globalThis.BlockAIPhishingML=ML;
const C=require('../core'),S=require('../data/seed'),Feed=require('../threat-feed'),G=require('../download-guard');
const config=C.normalize({}),BS=String.fromCharCode(92);
const win=name=>'C:'+BS+'Users'+BS+'a'+BS+'Downloads'+BS+name;
const run=(filename,extra={})=>G.assess({filename:win(filename),url:'https://files.example.net/get',referrer:'https://files.example.net/',danger:'safe',...extra},{C,ML,seed:S,config:{...config,...(extra.config||{})},feed:extra.feed||null,Feed});
const codes=r=>r.codes.map(c=>c.code);

test('ordinary documents and pictures are safe',()=>{
  for(const n of ['holiday.jpg','report.pdf','notes.txt','song.mp3','budget.xlsx'])assert.deepEqual([run(n).verdict,codes(run(n))],['safe',[]],n);
});
test('programs, scripts, archives and macro documents need a check',()=>{
  assert.deepEqual([run('setup.exe').verdict,codes(run('setup.exe'))],['check',['exe']]);
  assert.deepEqual(codes(run('install.msi')),['exe']);assert.deepEqual(codes(run('run.ps1')),['script']);assert.deepEqual(codes(run('fix.bat')),['script']);
  assert.deepEqual([run('photos.zip').verdict,codes(run('photos.zip'))],['check',['archive']]);assert.deepEqual(codes(run('invoice.docm')),['macro']);
  assert.equal(run('SETUP.EXE').verdict,'check','case does not matter');
});
test('a double extension that hides a program is danger',()=>{
  for(const n of ['invoice.pdf.exe','photo.jpg.scr','Resume.docx.js','scan.PDF.Exe','invoice.pdf   .exe','a.txt.bat'])assert.equal(run(n).verdict,'danger',n);
  assert.ok(codes(run('invoice.pdf.exe')).includes('double'));
  assert.equal(run('my.backup.exe').verdict,'check','two dots alone are not a disguise');assert.equal(run('v1.2.3.zip').verdict,'check');
  assert.equal(run('invoice'+String.fromCharCode(0x202e)+'fdp.exe').verdict,'danger','a right-to-left override in a program name is a disguise');
});
test("Chrome's own danger field raises the result and is never ignored",()=>{
  for(const d of ['url','content','host','unwanted']){const r=run('notes.txt',{danger:d});assert.equal(r.verdict,'danger',d);assert.ok(codes(r).includes('chrome_danger'));}
  assert.equal(run('notes.txt',{danger:'uncommon'}).verdict,'check');assert.deepEqual(codes(run('notes.txt',{danger:'uncommon'})),['chrome_uncommon']);
  assert.equal(run('notes.txt',{danger:'file'}).verdict,'check');
  for(const d of ['safe','accepted',undefined])assert.equal(run('notes.txt',{danger:d}).verdict,'safe');
});
test('a source or page on a threat list is danger, even for a harmless file name',()=>{
  const listed=run('report.pdf',{config:{threatDomains:['bad.example'],threatUrls:[]},url:'https://cdn.bad.example/x',referrer:'https://news.example.org/'});
  assert.equal(listed.verdict,'danger');assert.ok(codes(listed).includes('source_listed'));
  assert.equal(run('report.pdf',{referrer:'https://phish.example/page',feed:new Set(['phish.example'])}).verdict,'danger');
  assert.equal(run('report.pdf',{url:'https://www.bca.co.id/doc.pdf',referrer:'',feed:new Set(['bca.co.id'])}).verdict,'safe','official hosts are never feed hits');
});
test('a program from a little-known host is flagged with the same rule as Link Guard',()=>{
  const r=run('setup.exe',{url:'http://raw.githubusercontent.com/evil/x/main/payload.exe',referrer:''});assert.equal(r.verdict,'check');assert.ok(codes(r).includes('untrusted'));
});
test('the result names the file and its source host, nothing more',()=>{
  const r=run('setup.exe',{url:'https://dl.vendor.example/a/b/setup.exe?token=SECRET',referrer:'https://vendor.example/downloads'});
  assert.equal(r.name,'setup.exe');assert.equal(r.host,'dl.vendor.example');assert.ok(!JSON.stringify(r).includes('SECRET'),'no query strings are kept');assert.ok(!JSON.stringify(r).includes('Users'),'no folder path is kept');
});
test('Companion verdicts can raise a result but never lower it',()=>{
  assert.equal(G.combine('safe','dangerous'),'danger');assert.equal(G.combine('safe','check'),'check');assert.equal(G.combine('check','safe'),'check');
  assert.equal(G.combine('danger','safe'),'danger');assert.equal(G.combine('check','unknown'),'check');assert.equal(G.combine('safe','unknown'),'safe');
});
test('every code has a translated sentence',()=>{
  const en=require('../data/i18n.js').en,need=G.KEY;
  assert.equal(G.companionSentence(k=>k,{state:'done',verdict:'safe'}),'c_clear');assert.equal(G.companionSentence(k=>k,{state:'done',verdict:'dangerous',reasons:['x']}),'c_other');assert.equal(G.companionSentence(k=>k,{state:'checking'}),null);assert.equal(G.companionSentence(k=>k,null),null);
  for(const k of Object.values(need))assert.ok(en[k],k);
  const src=fs.readFileSync(path.join(__dirname,'..','download-guard.js'),'utf8');
  for(const m of src.matchAll(/code:'([a-z_]+)'/g))assert.ok(need[m[1]],'unmapped '+m[1]);
});
test('the extension never opens, shows or accepts a download',()=>{
  const dir=path.join(__dirname,'..'),files=['background.js','download-guard.js','companion-link.js','content.js','core.js','pages/popup.js','pages/check.js','pages/popup-home.js'].filter(f=>fs.existsSync(path.join(dir,f)));
  for(const f of files){const text=fs.readFileSync(path.join(dir,f),'utf8');assert.ok(!/downloads\s*\.\s*(open|show|showDefaultFolder|acceptDanger|removeFile|drag)\b/.test(text),f+' touches a download file');}
});
