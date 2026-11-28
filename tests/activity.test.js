'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const Stats=require('../stats'),X=require('../explain'),C=require('../core'),ML=require('../phishing-ml'),Backup=require('../backup');
const B=Backup.create({C,ML,Stats});
const DAY=86400000,t0=new Date(2026,10,11,10,0,0).getTime();

test('daily counters add only positive integer deltas and keep a 30-day window',()=>{
  let s=Stats.fresh();
  s=Stats.addCounts(s,t0,{hidden:3,popups:1}).state;
  s=Stats.addCounts(s,t0,{hidden:-5,popups:1.5,warnings:'2'}).state;
  const today=Stats.summary(s,t0).today;assert.equal(today.hidden,3);assert.equal(today.popups,1);assert.equal(today.warnings,0);
  s=Stats.addCounts(s,t0+31*DAY,{hidden:1}).state;
  assert.deepEqual(Object.keys(s.days),[Stats.dayKey(t0+31*DAY)],'days older than the retention window are dropped');
});
test('weekly totals cover today and the six days before it',()=>{
  let s=Stats.fresh();
  for(let i=0;i<9;i++)s=Stats.addCounts(s,t0-i*DAY,{popups:1}).state;
  const sum=Stats.summary(s,t0);assert.equal(sum.week.popups,7);assert.equal(sum.days.length,7);assert.equal(sum.days.at(-1).day,Stats.dayKey(t0));
});
test('repeated events for one host merge within 30 minutes and split after',()=>{
  let s=Stats.fresh();const e={kind:'link_warning',source:'rules',host:'login-bca.example',reasons:['Nama BCA muncul pada domain lain dalam konteks login.']};
  s=Stats.addEvent(s,t0,e).state;s=Stats.addEvent(s,t0+10*60000,e).state;
  assert.equal(s.events.length,1);assert.equal(s.events[0].count,2);
  s=Stats.addEvent(s,t0+50*60000,e).state;assert.equal(s.events.length,2);
});
test('events keep the hostname only and drop reasons that carry URLs or secrets',()=>{
  let s=Stats.fresh();
  s=Stats.addEvent(s,t0,{kind:'link_warning',source:'ml',host:'https://evil.example/login?user=a&token=xyz#pw',reasons:['Lihat https://evil.example/a?b=1','pin=1234&token=abc','Pola nama domain mirip phishing.']}).state;
  const e=s.events[0];assert.equal(e.host,'evil.example');assert.deepEqual(e.reasons,['Pola nama domain mirip phishing.']);
  assert.doesNotMatch(JSON.stringify(s),/token|user=|login\?|#pw|1234/);
  assert.equal(Stats.cleanHost('user:pass@evil.example'),null);assert.equal(Stats.cleanHost('evil.example/path'),null);
  assert.equal(Stats.addEvent(Stats.fresh(),t0,{kind:'other',source:'rules',host:'a.example'}).changed,false);
});
test('event list is capped and loading rejects malformed state',()=>{
  let s=Stats.fresh();for(let i=0;i<Stats.EVENT_LIMIT+20;i++)s=Stats.addEvent(s,t0+i,{kind:'page_risk',source:'ml',host:`h${i}.example`}).state;
  assert.equal(s.events.length,Stats.EVENT_LIMIT);
  assert.deepEqual(Stats.load({v:1,days:{'bad':{hidden:1},'2026-11-11':{hidden:-1,popups:2}},events:[{kind:'x'}]}),{v:1,days:{'2026-11-11':{hidden:0,popups:2,warnings:0,blockedNav:0,riskyPages:0}},events:[]});
});

test('page explanation reports only evidence from the engines',()=>{
  const lookalike=C.inspectLink('https://bca-login-verify.example/masuk',{},require('../data/seed'));
  const x=X.page({host:'bca-login-verify.example',enabled:true,link:lookalike,ml:null,mlScore:0.31,threshold:0.6});
  assert.equal(x.tone,'danger');assert.ok(x.evidence.some(e=>e.label==='Aturan Link Guard'&&/BCA/.test(e.text)));
  assert.ok(x.evidence.some(e=>e.label==='Model ML lokal'&&/31%/.test(e.text)&&/bukan peluang pasti/.test(e.text)));
  assert.doesNotMatch(JSON.stringify(x),/umur domain (adalah|baru)|reputasi (buruk|baik)|pasti berbahaya|\d+ hari/i);
  assert.match(x.limits,/tidak memeriksa umur domain atau reputasi online/);
});
test('page explanation distinguishes global pause, site pause, trusted and clean sites',()=>{
  assert.equal(X.page({host:'a.example',enabled:false}).title,'Perlindungan global dijeda');
  assert.equal(X.page({host:'a.example',enabled:true,paused:true}).title,'Dijeda di situs ini');
  assert.equal(X.page({host:'a.example',enabled:true,trusted:true,link:{level:'unlisted',reasons:[]}}).tone,'safe');
  const clean=X.page({host:'news.example',enabled:true,link:{level:'unlisted',reasons:[]},mlScore:0.02,threshold:0.6});
  assert.equal(clean.tone,'safe');assert.equal(clean.title,'Tidak ada tanda bahaya');
  const weak=X.page({host:'xn--80ak6aa92e.com',enabled:true,link:{level:'unlisted',reasons:['Domain internasional berbentuk punycode; periksa ejaannya.']}});
  assert.equal(weak.tone,'caution');
  assert.equal(X.page({host:'',enabled:true}).tone,'neutral');
});

function storage(){return {settings:C.normalize({excludedSites:['bank.example'],siteProfiles:[{host:'youtube.com',settings:{ads:true,popups:false}}]}),mlLearning:{...ML.freshState(),trusted:['news.example'],reported:['evil.example'],updates:4},feedTrusted:['ok.example'],bundledMlV12:true,activityStats:Stats.addCounts(Stats.fresh(),t0,{hidden:5}).state,threatFeedData:'a.example b.example',lastError:'x'};}
test('a full backup carries user data, skips downloaded lists and verifies its digest',async()=>{
  const file=await B.build(storage(),{extensionId:'kihgpjkpgipcadlihnlpidjcphbmbmbl',version:'0.14.0',now:t0});
  assert.equal(file.format,'blockai-backup');assert.equal(file.source.extensionId,'kihgpjkpgipcadlihnlpidjcphbmbmbl');
  assert.doesNotMatch(JSON.stringify(file),/threatFeedData|a\.example b\.example|lastError/);
  const parsed=await B.parse(JSON.parse(JSON.stringify(file)));assert.equal(parsed.kind,'full');assert.equal(parsed.digestOk,true);
  assert.deepEqual(B.counts(parsed.data),{profiles:1,excluded:1,customAds:0,threats:0,elementRules:0,trusted:1,reported:1,mlUpdates:4,feedTrusted:1,customModel:false,activityDays:1});
  const edited=JSON.parse(JSON.stringify(file));edited.data.mlLearning.trusted.push('other.example');
  assert.equal((await B.parse(edited)).digestOk,false,'an edited file is detected');
  const lean=await B.build(storage(),{includeActivity:false});assert.equal(lean.data.activityStats,undefined);
});
test('restoring the same backup twice gives the same storage, and verify catches a mismatch',async()=>{
  const file=await B.build(storage(),{});const parsed=await B.parse(file);
  const apply=(store,plan)=>{const next={...store,...structuredClone(plan.set)};for(const k of plan.remove)delete next[k];return next;};
  const once=apply({phishingModel:{stale:true}},B.writes(parsed)),twice=apply(once,B.writes(await B.parse(file)));
  assert.equal(Backup.canonical(once),Backup.canonical(twice));assert.equal(once.phishingModel,undefined);
  assert.equal(B.verify(once,B.writes(parsed)).ok,true);
  assert.equal(B.verify({...once,feedTrusted:[]},B.writes(parsed)).ok,false);
});
test('older settings-only exports still import; ML feedback files and junk are refused with guidance',async()=>{
  const legacy=await B.parse({...C.normalize({}),excludedSites:['a.example']});assert.equal(legacy.kind,'settings');assert.deepEqual(Object.keys(B.writes(legacy).set),['settings']);
  await assert.rejects(B.parse({format:'blockai-feedback-v1',trusted:[]}),/Impor data pembelajaran/);
  await assert.rejects(B.parse({format:'blockai-backup',version:9,data:{}}),/Versi cadangan 9/);
  await assert.rejects(B.parse([1,2]),/bukan cadangan/);
  await assert.rejects(B.parse({format:'blockai-backup',version:1,data:{settings:{excludedSites:'nope'}}}),/tidak valid/);
});
