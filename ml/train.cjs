'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),ML=require('../phishing-ml');
function* csv(text){let row=[],cell='',quoted=false;
  for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}else if(c===','&&!quoted){row.push(cell);cell='';}else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);cell='';if(row.some(Boolean))yield row;row=[];}else cell+=c;}
  if(quoted)throw Error('Unclosed CSV quote.');if(cell||row.length){row.push(cell);yield row;}
}
const hash=s=>crypto.createHash('sha256').update(s).digest().readUInt32LE(0);
// v2 learns from hostnames only. PhiUSIIL legitimate rows are all "https://www.<domain>" homepages, so URL
// paths, queries, scheme and subdomain depth separate the classes for reasons unrelated to phishing.
function prepare(text,legitLabel){
  const rows=csv(text),header=rows.next().value;if(!header)throw Error('Empty dataset.');
  const urlIndex=header.findIndex(s=>s.replace(/^﻿/,'').trim().toLowerCase()==='url'),labelIndex=header.findIndex(s=>s.trim().toLowerCase()==='label');
  if(urlIndex<0||labelIndex<0)throw Error('CSV requires URL and label columns.');
  const unique=new Map(),conflicts=new Set();let rejected=0,duplicates=0;
  for(const row of rows){const raw=row[urlIndex]?.trim(),label=row[labelIndex]?.trim();let u;try{u=new URL(raw);}catch{}
    const parts=u&&['http:','https:'].includes(u.protocol)?ML.split(u.hostname):null;
    if(!['0','1'].includes(label)||!parts||parts.local){rejected++;continue;}
    const key=parts.host,y=label===legitLabel?0:1;
    if(conflicts.has(key))continue;
    if(unique.has(key)){duplicates++;if(unique.get(key).y!==y){unique.delete(key);conflicts.add(key);}continue;}
    // The whole registrable domain lands in one split so related hosts never leak between train and test.
    const bucket=hash('split:'+parts.site)%10;
    unique.set(key,{url:'https://'+parts.host+'/',suffix:parts.suffix,y,group:parts.site,rank:hash('sample:'+key),split:bucket<7?'train':bucket<9?'validation':'test'});
  }
  const data=[...unique.values()].sort((a,b)=>a.rank-b.rank),splits={train:[],validation:[],test:[]};
  for(const item of data)if(splits[item.split].length<(item.split==='train'?80000:25000))splits[item.split].push(item);
  for(const [name,samples] of Object.entries(splits))if(samples.filter(s=>s.y===0).length<10||samples.filter(s=>s.y===1).length<10)throw Error('Need at least 10 examples of each class in every domain-grouped split: '+name);
  return {splits,rejected,duplicates,conflicts:conflicts.size,usable:unique.size};
}
// Smoothed log-odds of phishing per suffix relative to the overall base rate, estimated on train rows only.
function tldTable(rows,{minCount=20,limit=400,alpha=20}={}){
  const base=rows.filter(r=>r.y).length/Math.max(1,rows.length),counts=new Map();
  for(const r of rows){const c=counts.get(r.suffix)||[0,0];c[r.y]++;counts.set(r.suffix,c);}
  const prior=Math.log(base/(1-base)),table={};
  for(const [suffix,[legit,phish]] of [...counts].filter(([s,c])=>s&&c[0]+c[1]>=minCount).sort((a,b)=>b[1][0]+b[1][1]-a[1][0]-a[1][1]).slice(0,limit))
    table[suffix]=Number((Math.log((phish+alpha*base)/(legit+alpha*(1-base)))-prior).toFixed(4));
  return table;
}
function metrics(model,rows,threshold){let tp=0,fp=0,tn=0,fn=0;for(const row of rows){let z=model.bias;for(let i=0;i<row.x.length;i++)z+=row.x[i]*model.weights[i];const yes=1/(1+Math.exp(-Math.max(-40,Math.min(40,z))))>=threshold&&ML.gate(model,row.x);if(row.y){if(yes)tp++;else fn++;}else if(yes)fp++;else tn++;}return {tp,fp,tn,fn,precision:tp/Math.max(1,tp+fp),recall:tp/Math.max(1,tp+fn),falsePositiveRate:fp/Math.max(1,fp+tn)};}
function realWorld(model,urls){const flagged=urls.filter(u=>ML.inspect(model,u));return {checked:urls.length,flagged:flagged.length,flaggedUrls:flagged};}
function readUrlList(file){return fs.readFileSync(file,'utf8').split(/\r?\n/).map(s=>s.trim()).filter(s=>s&&!s.startsWith('#'));}
// User feedback (exported from the extension) becomes extra training rows and the model's allow/deny lists.
function feedbackRows(feedback){
  const rows=[],allow=[],deny=[];if(!feedback)return {rows,allow,deny};
  if(feedback.format!=='blockai-feedback-v1')throw Error('user-feedback.json is not a blockAI feedback export.');
  for(const [list,y,out] of [[feedback.trusted,0,allow],[feedback.reported,1,deny]])for(const value of Array.isArray(list)?list:[]){
    const parts=typeof value==='string'?ML.split(value):null;if(!parts||parts.local)continue;out.push(parts.site);
    // Repeated so one confirmed site carries weight against ~80k dataset rows.
    for(let k=0;k<20;k++)rows.push({url:'https://'+parts.host+'/',suffix:parts.suffix,y,group:parts.site,split:'train',feedback:true});
  }
  return {rows,allow:[...new Set(allow)],deny:[...new Set(deny)].filter(v=>!allow.includes(v))};
}
function train(text,{legitLabel,source,license,epochs=600,maxFalsePositiveRate=0.003,minThreshold=0.75,safeUrls=[],feedback=null}){
  if(!['0','1'].includes(legitLabel))throw Error('Specify --legit-label 0 or 1; PhiUSIIL uses 1=legitimate.');
  const input=prepare(text,legitLabel),tld=tldTable(input.splits.train),user=feedbackRows(feedback);
  const userSites=new Set([...user.allow,...user.deny]);for(const name of ['validation','test'])input.splits[name]=input.splits[name].filter(r=>!userSites.has(r.group));
  input.splits.train=[...input.splits.train.filter(r=>!userSites.has(r.group)),...user.rows];
  for(const rows of Object.values(input.splits))for(const row of rows)row.x=ML.vector(row.url,{tld});
  const n=ML.FEATURES.length,weights=Array(n).fill(0),{train:rows}=input.splits;let bias=0;
  for(let epoch=0;epoch<epochs;epoch++){const gradient=Array(n).fill(0);let biasGradient=0;
    for(const row of rows){let z=bias;for(let i=0;i<n;i++)z+=weights[i]*row.x[i];const error=1/(1+Math.exp(-Math.max(-40,Math.min(40,z))))-row.y;biasGradient+=error;for(let i=0;i<n;i++)gradient[i]+=error*row.x[i];}
    const rate=2;bias-=rate*biasGradient/rows.length;for(let i=0;i<n;i++)weights[i]-=rate*(gradient[i]/rows.length+0.0005*weights[i]);
  }
  // Pick the lowest threshold whose validation false-positive rate stays under target; never below minThreshold.
  let threshold=0.999,selected=false;
  for(let t=Math.round(minThreshold*1000);t<=999;t++){const value=t/1000,m=metrics({weights,bias},input.splits.validation,value);if(m.falsePositiveRate<=maxFalsePositiveRate&&m.tp>0){threshold=value;selected=true;break;}}
  const model=ML.validate({format:ML.FORMAT,features:ML.FEATURES,weights,bias,threshold,tld,allow:user.allow,deny:user.deny,source,license});
  // Replay anchors the model, so it uses only rows the model already gets right. Misclassified rows would carry a
  // large gradient on every step and push on-device learning away from the user's feedback.
  const predicted=r=>{let z=bias;for(let i=0;i<r.x.length;i++)z+=r.x[i]*weights[i];return z>=0?1:0;};
  const pick=(y,count)=>rows.filter(r=>r.y===y&&!r.feedback&&predicted(r)===y).slice(0,count).map(r=>[...r.x.map(v=>Number(v.toFixed(4))),y]);
  const replay=[...pick(0,150),...pick(1,150)];
  const report={algorithm:'Logistic regression; '+n+' registrable-domain lexical features + learned suffix risk table',features:ML.FEATURES,source,license,labelMapping:{legitimate:legitLabel,phishing:legitLabel==='1'?'0':'1'},
    split:'Unique hostnames (www stripped); SHA256 of registrable domain, 70/20/10; no webpage fetches',samples:Object.fromEntries(Object.entries(input.splits).map(([k,v])=>[k,v.length])),rejected:input.rejected,duplicates:input.duplicates,conflicts:input.conflicts,usable:input.usable,
    tldEntries:Object.keys(tld).length,userFeedback:{trusted:user.allow.length,reported:user.deny.length},threshold,maxValidationFalsePositiveRate:maxFalsePositiveRate,validationTargetMet:selected,validation:metrics(model,input.splits.validation,threshold),heldOutTest:metrics(model,input.splits.test,threshold),realWorldSafe:realWorld(model,safeUrls),replaySamples:replay.length,
    limitations:'Static lexical model of the domain name only; paths, query strings and HTTP are left to Link Guard rules. Domain-grouped split is not a temporal/live-site evaluation. Score is not a calibrated probability. False positives/negatives remain possible; on-device feedback adjusts weights per user.'};
  return {model,report,replay};
}
// Rewrites the DEFAULT_MODEL literal between the /*MODEL*/ and /*END*/ markers.
function embed(file,model){const text=fs.readFileSync(file,'utf8'),next=text.replace(/\/\*MODEL\*\/[\s\S]*?\/\*END\*\//,'/*MODEL*/'+JSON.stringify(model)+'/*END*/');if(next===text&&!text.includes('/*MODEL*/'+JSON.stringify(model)))throw Error('DEFAULT_MODEL marker not found in '+file);fs.writeFileSync(file,next);}
if(require.main===module){try{
  const args=process.argv.slice(2),arg=name=>{const i=args.indexOf(name);return i<0?undefined:args[i+1];},input=arg('--input'),output=arg('--output');
  if(!input||!output)throw Error('Use --input dataset.csv --output model.json --legit-label 1 --source URL --license "CC BY 4.0" [--embed]');
  if(fs.statSync(input).size>96*1024*1024)throw Error('Dataset limit: 96 MiB.');
  const safeFile=path.join(__dirname,'real-world-safe-urls.txt'),safeUrls=fs.existsSync(safeFile)?readUrlList(safeFile):[];
  const feedbackFile=arg('--feedback')||path.join(__dirname,'user-feedback.json'),feedback=fs.existsSync(feedbackFile)?JSON.parse(fs.readFileSync(feedbackFile,'utf8')):null;
  const result=train(fs.readFileSync(input,'utf8'),{legitLabel:arg('--legit-label'),source:arg('--source'),license:arg('--license'),safeUrls,feedback});
  fs.mkdirSync(path.dirname(path.resolve(output)),{recursive:true});fs.writeFileSync(output,JSON.stringify(result.model,null,2));fs.writeFileSync(output+'.report.json',JSON.stringify(result.report,null,2));
  if(args.includes('--embed')){const ext=path.join(__dirname,'..');embed(path.join(ext,'phishing-ml.js'),result.model);
    // Chrome injects a file only once per frame, so the MAIN-world content script needs its own identical copy.
    fs.copyFileSync(path.join(ext,'phishing-ml.js'),path.join(ext,'phishing-ml-page.js'));
    fs.writeFileSync(path.join(ext,'data','ml-replay.js'),'// Generated by ml/train.cjs: domain-feature rows [features..., label] replayed during on-device learning.\nglobalThis.BlockAIMLReplay=Object.freeze('+JSON.stringify(result.replay)+');\n');}
  const {flaggedUrls,...safe}=result.report.realWorldSafe;console.log(JSON.stringify({...result.report,realWorldSafe:safe},null,2));if(flaggedUrls.length)console.log('Flagged safe URLs:\n'+flaggedUrls.join('\n'));
}catch(error){console.error(error.message);process.exitCode=1;}}
module.exports={csv,prepare,tldTable,feedbackRows,train,metrics,realWorld,readUrlList,embed};
