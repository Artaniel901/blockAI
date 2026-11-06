'use strict';
// Converts public filter lists into Chrome declarativeNetRequest rulesets (rules/*.json) and site cosmetic data
// (data/filters.js). Usage: node tools/build-filters.cjs <cache-dir> [--download]
// Plain "||domain^" filters share one rule through requestDomains, so a list of thousands of domains costs a few
// rules against Chrome's static budget. Filter lists are data only: nothing from them is ever executed.
const fs=require('node:fs'),path=require('node:path');
const C=require('../core.js'),S=require('../data/seed.js');
const SOURCES=[
  {id:'abpindo',group:'ads',region:true,url:'https://raw.githubusercontent.com/ABPindo/indonesianadblockrules/master/subscriptions/abpindo.txt'},
  {id:'list-kr',group:'ads',region:true,url:'https://cdn.jsdelivr.net/gh/List-KR/List-KR@latest/filter-uBlockOrigin.txt'},
  {id:'youslist',group:'ads',region:true,url:'https://raw.githubusercontent.com/yous/YousList/master/youslist.txt'},
  {id:'easylist',group:'ads',url:'https://easylist.to/easylist/easylist.txt'},
  {id:'easyprivacy',group:'trackers',url:'https://easylist.to/easylist/easyprivacy.txt'},
];
// Chrome guarantees 30,000 enabled static rules per extension. Staying under it means no reliance on the shared pool.
const TOTAL_BUDGET=29000,ADS_BUDGET=21000,CHUNK=5000,MAX_SELECTORS_PER_HOST=40;
const TYPES={script:'script',image:'image',stylesheet:'stylesheet',css:'stylesheet',xmlhttprequest:'xmlhttprequest',xhr:'xmlhttprequest',subdocument:'sub_frame',frame:'sub_frame',media:'media',font:'font',object:'object',ping:'ping',websocket:'websocket',other:'other'};
const BAD_SELECTOR=/[{}]|:-abp|:has-text|:contains|:style|:matches-|:upward|:remove|:xpath|:watch|:min-text|:others|:nth-ancestor|:if|^[+^]/;
const DOMAIN_RE=/^[a-z0-9-]+(?:[.][a-z0-9-]+)+$/;
const ASCII=/^[ -~]*$/;

function domainList(value,cond){
  for(const raw of value.split('|')){
    const negative=raw.startsWith('~'),name=(negative?raw.slice(1):raw).toLowerCase();
    if(!DOMAIN_RE.test(name))return false;
    (cond[negative?'excludedInitiatorDomains':'initiatorDomains']??=[]).push(name);
  }
  return true;
}
// Returns {cond,exception-only document flag} or null when an option has no DNR equivalent.
function parseOptions(text,exception){
  const cond={},types=[],excluded=[];let documentOption=false,popupOnly=false,caseSensitive=false;
  for(const option of text?text.split(','):[]){
    const negative=option.startsWith('~'),[rawName,...rest]=(negative?option.slice(1):option).split('='),name=rawName.toLowerCase(),value=rest.join('=');
    if(name==='third-party'||name==='3p')cond.domainType=negative?'firstParty':'thirdParty';
    else if(name==='first-party'||name==='1p')cond.domainType=negative?'thirdParty':'firstParty';
    else if(name==='domain'||name==='from'){if(!value||!domainList(value,cond))return null;}
    else if(name==='match-case')caseSensitive=true;
    else if(name==='important'||name==='all')continue;
    else if(name==='popup'||name==='popunder')popupOnly=true;
    else if(name==='document'||name==='doc'){if(!exception||negative)return null;documentOption=true;}
    else if(TYPES[name])(negative?excluded:types).push(TYPES[name]);
    else return null;
  }
  if(popupOnly&&!types.length)return null;
  if(types.length)cond.resourceTypes=[...new Set(types)];
  if(excluded.length)cond.excludedResourceTypes=[...new Set(excluded)];
  if(caseSensitive)cond.isUrlFilterCaseSensitive=true;
  return {cond,documentOption};
}
function parseNetwork(line){
  let text=line,exception=false;if(text.startsWith('@@')){exception=true;text=text.slice(2);}
  const dollar=text.lastIndexOf('$');let filter=text,options='';
  if(dollar>=0&&/^[~a-z0-9_-]+(?:=|,|$)/i.test(text.slice(dollar+1))){filter=text.slice(0,dollar);options=text.slice(dollar+1);}
  if(filter.length>1&&filter.startsWith('/')&&filter.endsWith('/'))return null;
  if(!ASCII.test(filter))return null;
  const parsed=parseOptions(options,exception);if(!parsed)return null;
  const {cond,documentOption}=parsed;
  filter=filter.replace(/^[*]+/,'').replace(/[*]+$/,'');
  if(filter==='||'||filter==='|')filter='';
  if(filter.startsWith('||*'))filter=filter.slice(3);
  if(filter.slice(2).includes('|')&&filter.indexOf('|',2)!==filter.length-1)return null;
  if(!filter&&!cond.initiatorDomains)return null;
  // A scheme-only pattern such as |https:// would match every request, so it is rejected for block and allow alike.
  const core=filter.replace(/^[|]+/,'').replace(/^(?:https?|wss?):[/][/]/,'').replace(/[|^*]/g,'');
  if(filter&&core.length<4&&!cond.initiatorDomains)return null;
  // An exception that switches off a whole page must name the site it applies to.
  if(documentOption&&!/^[|][|][a-z0-9-]+[.]/i.test(filter))return null;
  const match=filter.match(/^[|][|]([a-z0-9.-]+)[\^]?$/i);
  return {exception,documentOption,cond,domain:match&&DOMAIN_RE.test(match[1].toLowerCase())?match[1].toLowerCase():null,filter};
}
function parseCosmetic(line){
  const at=line.indexOf('##');if(at<=0)return null;
  if(/#[@?$%]#/.test(line))return null;
  const selector=line.slice(at+2).trim();if(!selector||selector.length>300||BAD_SELECTOR.test(selector))return null;
  const hosts=line.slice(0,at).toLowerCase().split(',').filter(h=>DOMAIN_RE.test(h));
  return hosts.length?{hosts,selector}:null;
}
const essentialBrandHosts=S.brands.filter(b=>b.essential).flatMap(b=>b.hosts);
const neverBlocked=d=>C.isEssentialSite(d)||essentialBrandHosts.some(h=>C.matchesHost(d,h));

function build(texts){
  const stats={},cosmetic={};
  const buckets={ads:{groups:new Map(),rules:new Map()},trackers:{groups:new Map(),rules:new Map()}};
  for(const domain of S.ads)addGroup(buckets.ads,domain,{exception:false,cond:{}});
  for(const domain of S.trackers)addGroup(buckets.trackers,domain,{exception:false,cond:{}});
  function addGroup(bucket,domain,item){const key=JSON.stringify([item.exception,item.cond]);if(!bucket.groups.has(key))bucket.groups.set(key,{exception:item.exception,cond:item.cond,domains:new Set()});bucket.groups.get(key).domains.add(domain);}
  for(const source of SOURCES){
    const bucket=buckets[source.group],count=stats[source.id]={domains:0,filters:0,exceptions:0,skipped:0,cosmetic:0};
    for(const raw of texts[source.id].split(/\r?\n/)){
      const line=raw.trim();if(!line||line.startsWith('!')||line.startsWith('[')||line.startsWith('#'))continue;
      if(line.includes('#')&&/#[@?$%]?#/.test(line)){
        const parsed=source.region&&parseCosmetic(line);
        if(parsed){count.cosmetic++;for(const host of parsed.hosts)(cosmetic[host]??=new Set()).add(parsed.selector);}else count.skipped++;
        continue;
      }
      const item=parseNetwork(line);if(!item){count.skipped++;continue;}
      if(item.exception)count.exceptions++;
      if(item.documentOption&&!item.exception){count.skipped++;continue;}
      if(item.domain&&!item.documentOption){
        if(!item.exception&&neverBlocked(item.domain)){count.skipped++;continue;}
        addGroup(bucket,item.domain,item);count.domains++;continue;
      }
      const key=JSON.stringify([item.exception,item.documentOption,item.filter,item.cond]);
      if(!bucket.rules.has(key)){bucket.rules.set(key,{...item,region:!!source.region});count.filters++;}
    }
  }
  const output={};
  for(const group of ['ads','trackers']){
    const bucket=buckets[group],rules=[];let id=1;
    // Banks, wallets, payment gateways and government sites are never filtered, by any list.
    rules.push({id:id++,priority:3,action:{type:'allowAllRequests'},condition:{requestDomains:[...C.GOV_SUFFIXES,...C.PAYMENT_HOSTS,...essentialBrandHosts],resourceTypes:['main_frame','sub_frame']}});
    for(const entry of bucket.groups.values()){
      const domains=[...entry.domains].sort();
      for(let i=0;i<domains.length;i+=CHUNK)rules.push({id:id++,priority:entry.exception?2:1,action:{type:entry.exception?'allow':'block'},condition:{requestDomains:domains.slice(i,i+CHUNK),...entry.cond}});
    }
    const list=[...bucket.rules.values()].sort((a,b)=>(b.exception-a.exception)||(b.region-a.region)||(b.filter.startsWith('||')-a.filter.startsWith('||')));
    let dropped=0;
    for(const item of list){
      if(rules.length>=(group==='ads'?ADS_BUDGET:TOTAL_BUDGET-output.ads.length)){dropped++;continue;}
      const condition={...(item.filter?{urlFilter:item.filter}:{}),...item.cond};
      if(item.documentOption)rules.push({id:id++,priority:2,action:{type:'allowAllRequests'},condition:{...condition,resourceTypes:['main_frame','sub_frame']}});
      else rules.push({id:id++,priority:item.exception?2:1,action:{type:item.exception?'allow':'block'},condition});
    }
    output[group]=rules;stats[group]={rules:rules.length,dropped,domains:[...bucket.groups.values()].reduce((n,g)=>n+g.domains.size,0)};
  }
  const siteCosmetic={};for(const host of Object.keys(cosmetic).sort())siteCosmetic[host]=[...cosmetic[host]].slice(0,MAX_SELECTORS_PER_HOST);
  return {output,siteCosmetic,stats};
}
// Follows one level of "!#include file" so index lists such as List-KR are complete.
async function download(url){
  const get=async u=>{const r=await fetch(u);if(!r.ok)throw Error(u+' HTTP '+r.status);return r.text();};
  const lines=[];
  for(const line of (await get(url)).split(/\r?\n/)){
    const include=line.match(/^!#include +(.+)$/);
    if(include)lines.push(await get(new URL(include[1].trim(),url).href));else lines.push(line);
  }
  return lines.join('\n');
}
async function main(){
  const cache=path.resolve(process.argv[2]||'.');fs.mkdirSync(cache,{recursive:true});
  const texts={};
  for(const source of SOURCES){
    const file=path.join(cache,source.id+'.txt');
    if(process.argv.includes('--download'))fs.writeFileSync(file,await download(source.url));
    texts[source.id]=fs.readFileSync(file,'utf8');
    if(texts[source.id].length<1000)throw Error(source.id+' looks empty; keeping the previous rules.');
  }
  const {output,siteCosmetic,stats}=build(texts),root=path.join(__dirname,'..');
  for(const group of ['ads','trackers'])fs.writeFileSync(path.join(root,'rules',group+'.json'),JSON.stringify(output[group]));
  const meta={generatedAt:new Date().toISOString().slice(0,10),networkRules:output.ads.length+output.trackers.length,blockedDomains:stats.ads.domains+stats.trackers.domains,cosmeticSites:Object.keys(siteCosmetic).length};
  fs.writeFileSync(path.join(root,'data','filters.js'),`// Generated by tools/build-filters.cjs. Do not edit.\n(function(root){const data={meta:${JSON.stringify(meta)},siteCosmetic:${JSON.stringify(siteCosmetic)}};if(typeof module==='object'&&module.exports)module.exports=data;else root.BlockAIFilters=data;})(globalThis);\n`);
  console.log(JSON.stringify({meta,stats},null,0));
}
module.exports={parseNetwork,parseCosmetic,build,SOURCES};
if(require.main===module)main().catch(e=>{console.error(e.message);process.exit(1);});
