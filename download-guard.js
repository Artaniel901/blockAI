(function(root){
  'use strict';
  // Downloads are only classified here, never opened, run or revealed. The caller reads a chrome.downloads item and gets
  // {verdict:'safe'|'check'|'danger', codes:[{code,args?}], name, host}. Codes have translated sentences (d_* in data/i18n.js).
  const PROGRAM=new Set(['exe','msi','msp','mst','scr','com','pif','lnk','dll','sys','cpl','msix','msixbundle','appx','appxbundle','jar','apk','gadget','application','dmg','pkg']);
  const SCRIPT=new Set(['bat','cmd','ps1','psm1','vbs','vbe','js','jse','wsf','wsh','hta','reg','sh']);
  const ARCHIVE=new Set(['zip','rar','7z','gz','tgz','tar','bz2','xz','cab','iso','img','vhd','vhdx','z','lz']);
  const MACRO=new Set(['docm','xlsm','pptm','dotm','xlam','xltm','ppam','ppsm','sldm']);
  // Names a person would trust at a glance. "invoice.pdf.exe" shows the first and runs the last.
  const DECOY=new Set(['pdf','doc','docx','xls','xlsx','ppt','pptx','txt','rtf','csv','jpg','jpeg','png','gif','bmp','mp3','mp4','mov','avi','odt','ods']);
  // Chrome's own verdict (DownloadItem.danger). "file" and "uncommon" are cautions; the rest say the download is known bad.
  const CHROME_DANGER=new Set(['url','content','host','unwanted']),CHROME_CAUTION=new Set(['file','uncommon']);
  const RANK={safe:0,check:1,danger:2};
  const baseName=path=>String(path||'').split(/[\\/]/).pop().slice(0,200);
  const hostOf=url=>{try{const u=new URL(url);return ['http:','https:'].includes(u.protocol)?u.hostname.toLowerCase():'';}catch{return '';}};
  function extensions(name){
    // Trailing dots and spaces are dropped by Windows, and "‮" reverses the visible order: both are disguises.
    const trick=/[‪-‮⁦-⁩]/.test(name);
    const parts=name.replace(/[\s.]+$/,'').toLowerCase().split('.');
    return {trick,exts:parts.slice(1).map(p=>p.trim())};
  }
  function addOnce(list,item){if(!list.some(c=>c.code===item.code))list.push(item);}
  // item: {filename,url,finalUrl,referrer,danger}. ctx: {C,ML,seed,config,feed,Feed} (all optional except what is used).
  function assess(item,ctx={}){
    const codes=[];let verdict='safe';
    const raise=to=>{if(RANK[to]>RANK[verdict])verdict=to;};
    const name=baseName(item.filename)||baseName(item.finalUrl||item.url),{trick,exts}=extensions(name),last=exts.at(-1)||'';
    const program=PROGRAM.has(last),script=SCRIPT.has(last);
    if(program){addOnce(codes,{code:'exe'});raise('check');}
    else if(script){addOnce(codes,{code:'script'});raise('check');}
    else if(ARCHIVE.has(last)){addOnce(codes,{code:'archive'});raise('check');}
    else if(MACRO.has(last)){addOnce(codes,{code:'macro'});raise('check');}
    if((program||script)&&exts.length>=2&&DECOY.has(exts.at(-2))||trick&&(program||script)){addOnce(codes,{code:'double'});raise('danger');}
    if(CHROME_DANGER.has(item.danger)){addOnce(codes,{code:'chrome_danger'});raise('danger');}
    else if(CHROME_CAUTION.has(item.danger)){addOnce(codes,{code:item.danger==='file'?'chrome_danger':'chrome_uncommon'});raise('check');}
    const source=hostOf(item.finalUrl)||hostOf(item.url),page=hostOf(item.referrer);
    if(ctx.C&&ctx.config){
      const official=h=>ctx.C.isEssentialSite(h)||(ctx.seed?.brands||[]).some(b=>b.hosts.some(d=>ctx.C.matchesHost(h,d)||ctx.C.matchesHost(d,h)));
      const listed=[item.finalUrl,item.url,item.referrer].filter(Boolean).some(u=>{
        const h=hostOf(u);if(!h)return false;
        if(ctx.C.inspectLink(u,{threatDomains:ctx.config.threatDomains,threatUrls:ctx.config.threatUrls},ctx.seed||{brands:[]}).level==='blocked')return true;
        return !!(ctx.feed&&ctx.Feed&&!official(h)&&ctx.Feed.matches(ctx.feed,h));
      });
      if(listed){addOnce(codes,{code:'source_listed'});raise('danger');}
    }
    // The same rule Link Guard uses for "this link downloads a program from a site you have not marked trusted".
    if(ctx.ML?.isMalwareUrl&&(program||script)&&[item.finalUrl,item.url].some(u=>u&&ctx.ML.isMalwareUrl(u))){addOnce(codes,{code:'untrusted'});raise('check');}
    return {verdict,codes,name,host:source||page};
  }
  // Companion verdicts use safe|check|dangerous|unknown. Unknown or missing never lowers the local result.
  function combine(local,companion){
    const mapped=companion==='dangerous'?'danger':companion==='check'?'check':'safe';
    return RANK[mapped]>RANK[local]?mapped:local;
  }
  const KEY={exe:'d_exe',script:'d_script',archive:'d_archive',macro:'d_macro',double:'d_double',chrome_danger:'d_chrome_danger',chrome_uncommon:'d_chrome_uncommon',source_listed:'d_source_listed',untrusted:'d_untrusted'};
  const sentence=(t,c)=>t(KEY[c.code]||'r_other',...(c.args||[]));
  // What the Companion said about the finished file, as one plain sentence. Its reason codes are not shown raw.
  function companionSentence(t,c){return !c||c.state!=='done'?null:c.verdict==='safe'?t('c_clear'):c.verdict==='unknown'?t('c_unknown'):t('c_other');}
  const api={assess,combine,sentence,companionSentence,KEY,baseName,PROGRAM,SCRIPT,ARCHIVE,MACRO,DECOY,RANK};
  root.BlockAIDownloadGuard=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);
