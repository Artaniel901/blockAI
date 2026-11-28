(function(root){
  'use strict';
  // Full backup and restore of blockAI user data.
  // Chrome ties chrome.storage to the extension ID, so a new ID starts empty. This file format is the
  // supported way to carry data across IDs, profiles and computers. Restoring is "replace": the same file
  // restored twice gives the same result, and the state before each restore is kept so it can be undone.
  const FORMAT='blockai-backup',VERSION=1,UNDO_LIMIT=3,MAX_BYTES=8*1024*1024;
  const FLAGS=['bundledMlV12','activationRepairV6','strictIdlixV7'];
  // Keys that are copied. Downloaded threat lists, drafts and errors are left out on purpose: they are rebuilt.
  const KEYS=['settings','mlLearning','feedTrusted','phishingModel','activityStats',...FLAGS];
  function canonical(value){
    if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
    if(value&&typeof value==='object')return '{'+Object.keys(value).sort().filter(k=>value[k]!==undefined).map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';
    return JSON.stringify(value===undefined?null:value);
  }
  async function digest(value){
    const bytes=new Uint8Array(await root.crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical(value))));
    return [...bytes].map(b=>b.toString(16).padStart(2,'0')).join('');
  }
  function create({C,ML,Stats}){
    const HOST=/^(?=.{1,253}$)[a-z0-9.-]+$/;
    function hosts(list,limit){if(list===undefined||list===null)return [];if(!Array.isArray(list))throw new Error('Daftar situs aman pada cadangan tidak valid.');return [...new Set(list.filter(v=>typeof v==='string'&&HOST.test(v)))].slice(-limit);}
    // Turns raw storage into the backup's data block. Missing values become their empty form.
    function collect(stored,{includeActivity=true}={}){
      const data={settings:C.normalize(stored.settings||{}),mlLearning:ML.cleanState(stored.mlLearning),feedTrusted:hosts(stored.feedTrusted,1000),phishingModel:null,flags:{}};
      if(stored.phishingModel){try{data.phishingModel=ML.validate(stored.phishingModel);}catch{data.phishingModel=null;}}
      if(includeActivity)data.activityStats=Stats.load(stored.activityStats);
      for(const f of FLAGS)if(stored[f]===true)data.flags[f]=true;
      return data;
    }
    async function build(stored,meta={}){
      const data=collect(stored,meta);
      return {format:FORMAT,version:VERSION,createdAt:new Date(meta.now||Date.now()).toISOString(),source:{extensionId:String(meta.extensionId||''),version:String(meta.version||'')},includes:Object.keys(data).filter(k=>k!=='flags'),data,digest:await digest(data)};
    }
    // Validates every part before anything is written. Returns {kind, data, digestOk, source}.
    async function parse(input){
      if(!input||typeof input!=='object'||Array.isArray(input))throw new Error('File bukan cadangan blockAI.');
      if(input.format==='blockai-feedback-v1')throw new Error('File ini berisi data pembelajaran ML saja. Gunakan â€œImpor data pembelajaranâ€ di bagian Model ML.');
      if(input.format===FORMAT){
        if(input.version!==VERSION)throw new Error(`Versi cadangan ${input.version} belum didukung oleh blockAI ini.`);
        const raw=input.data;if(!raw||typeof raw!=='object')throw new Error('Isi cadangan kosong atau rusak.');
        const data={settings:C.normalize(raw.settings||{}),mlLearning:ML.cleanState(raw.mlLearning),feedTrusted:hosts(raw.feedTrusted,1000),phishingModel:null,flags:{}};
        if(raw.phishingModel){try{data.phishingModel=ML.validate(raw.phishingModel);}catch(error){throw new Error('Model ML kustom pada cadangan tidak valid: '+error.message);}}
        if(raw.activityStats!==undefined)data.activityStats=Stats.load(raw.activityStats);
        if(raw.flags&&typeof raw.flags==='object')for(const f of FLAGS)if(raw.flags[f]===true)data.flags[f]=true;
        const digestOk=typeof input.digest==='string'?input.digest===await digest(raw):null;
        return {kind:'full',data,digestOk,source:input.source&&typeof input.source==='object'?{extensionId:String(input.source.extensionId||'').slice(0,64),version:String(input.source.version||'').slice(0,32)}:null,createdAt:typeof input.createdAt==='string'?input.createdAt.slice(0,40):null};
      }
      // Older "Ekspor konfigurasi JSON" files contain only the settings object.
      if(typeof input.enabled==='boolean'||Array.isArray(input.excludedSites)||Array.isArray(input.siteProfiles))return {kind:'settings',data:{settings:C.normalize(input)},digestOk:null,source:null,createdAt:null};
      throw new Error('File bukan cadangan blockAI.');
    }
    function counts(data){
      const s=data.settings||C.normalize({}),m=data.mlLearning||ML.freshState();
      return {profiles:s.siteProfiles.length,excluded:s.excludedSites.length,customAds:s.customAds.length,threats:s.threatDomains.length+s.threatUrls.length,elementRules:s.cosmeticRules.length,trusted:m.trusted.length,reported:m.reported.length,mlUpdates:m.updates,feedTrusted:(data.feedTrusted||[]).length,customModel:!!data.phishingModel,activityDays:data.activityStats?Object.keys(data.activityStats.days||{}).length:null};
    }
    // Storage writes for a parsed backup. 'settings' kind only replaces settings.
    function writes(parsed){
      const set={settings:parsed.data.settings},remove=[];
      if(parsed.kind==='full'){
        set.mlLearning=parsed.data.mlLearning;set.feedTrusted=parsed.data.feedTrusted;
        if(parsed.data.phishingModel)set.phishingModel=parsed.data.phishingModel;else remove.push('phishingModel');
        if(parsed.data.activityStats)set.activityStats=parsed.data.activityStats;
        for(const f of FLAGS)if(parsed.data.flags[f])set[f]=true;
      }
      return {set,remove};
    }
    // Compares what storage holds after a restore with what was meant to be written.
    function verify(stored,plan){
      const parts=[];
      for(const [key,value] of Object.entries(plan.set))parts.push({key,ok:canonical(stored[key])===canonical(value)});
      for(const key of plan.remove)parts.push({key,ok:stored[key]===undefined});
      return {ok:parts.every(p=>p.ok),parts};
    }
    return {collect,build,parse,counts,writes,verify};
  }
  const api={FORMAT,VERSION,UNDO_LIMIT,MAX_BYTES,KEYS,FLAGS,canonical,digest,create};
  root.BlockAIBackup=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);
