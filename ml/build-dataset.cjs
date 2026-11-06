'use strict';
// Builds a wider training CSV (URL,label; 1=legitimate, 0=phishing/malware) from three sources:
// PhiUSIIL, the Tranco popularity list (real non-homepage-biased domains, including .id and .kr) and public threat lists.
// Usage: node ml/build-dataset.cjs <phiusiil.csv> <tranco.csv> <output.csv> <threat-list.txt>...
const fs=require('node:fs');
const {csv}=require('./train.cjs');
const TOP=200000;
const [phiusiil,tranco,output,...threats]=process.argv.slice(2);
if(!threats.length)throw Error('Usage: build-dataset.cjs phiusiil.csv tranco.csv output.csv threat.txt...');
const out=fs.createWriteStream(output);out.write('URL,label\n');
const counts={phiusiil:0,tranco:0,regional:0,threat:0};
const rows=csv(fs.readFileSync(phiusiil,'utf8')),header=rows.next().value;
const urlAt=header.findIndex(s=>s.replace(/^﻿/,'').trim().toLowerCase()==='url'),labelAt=header.findIndex(s=>s.trim().toLowerCase()==='label');
for(const row of rows){const url=row[urlAt]?.trim(),label=row[labelAt]?.trim();if(url&&!url.includes(',')&&(label==='0'||label==='1')){out.write(url+','+label+'\n');counts.phiusiil++;}}
for(const line of fs.readFileSync(tranco,'utf8').split(/\r?\n/)){
  const [rank,domain]=line.split(',');if(!domain)continue;
  const regional=/[.](id|kr)$/.test(domain);if(Number(rank)>TOP&&!regional)continue;
  out.write('https://'+domain+'/,1\n');counts[regional?'regional':'tranco']++;
}
for(const file of threats)for(const line of fs.readFileSync(file,'utf8').split(/\r?\n/)){
  const domain=line.trim();if(!domain||domain.startsWith('#'))continue;out.write('https://'+domain+'/,0\n');counts.threat++;
}
out.end(()=>console.log(JSON.stringify(counts)));
