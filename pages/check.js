'use strict';
// "Cek file atau link": paste a link to get Aman / Perlu dicek / Berbahaya with plain reasons, and see how recent downloads
// were classified. Nothing is opened or sent anywhere; the link is judged on this computer with the rules the extension
// already has. Downloads are never opened from here.
(function(){
  const I=globalThis.BlockAII18n,C=globalThis.BlockAICore,ML=globalThis.BlockAIPhishingML,LC=globalThis.BlockAILinkCheck,G=globalThis.BlockAIDownloadGuard,Feed=globalThis.BlockAIThreatFeed,S=globalThis.BlockAISeed;
  const $=id=>document.getElementById(id);
  const T=(key,...args)=>I.tr(key,...args);
  const TONE={safe:'is-ok',check:'is-warn',danger:'is-bad'},ICON={safe:'shield-check',check:'shield-alert',danger:'shield-alert'},WORD={safe:'verdict_safe',check:'verdict_check',danger:'verdict_danger'};
  let lastLink=null,downloads=[],companion={status:'unknown'};
  function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;}
  function svg(name,cls='icon'){const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('class',cls);s.setAttribute('aria-hidden','true');const u=document.createElementNS('http://www.w3.org/2000/svg','use');u.setAttribute('href','icons.svg#'+name);s.append(u);return s;}
  async function ask(message){try{const reply=await chrome.runtime.sendMessage(message);return reply?.ok?reply.result:null;}catch{return null;}}

  // ---- Link check ----
  async function context(){
    const stored=await chrome.storage.local.get(['settings','phishingModel','mlLearning','threatFeedData']);
    const config=C.normalize(stored.settings||{});
    let model=ML.DEFAULT_MODEL;try{if(stored.phishingModel)model=ML.validate(stored.phishingModel);}catch{}
    model=ML.personalize(model,stored.mlLearning);
    return {C,ML,seed:S,config,model:config.mlPhishing===false?null:model,feed:config.threatFeed&&stored.threatFeedData?new Set(stored.threatFeedData.split(' ')):null,Feed};
  }
  function renderLink(result){
    const box=$('link-result');box.replaceChildren();if(!result)return;
    if(result.failed){box.append(plate('check',T('link_failed'),'',T('link_failed_about'),[]));return;}
    if(result.verdict==='invalid'){box.append(plate('check',T('link_failed'),'',T('link_invalid'),[]));return;}
    const about=result.verdict==='safe'?'link_about_clear':result.verdict==='check'?'link_about_review':'link_about_blocked';
    box.append(plate(result.verdict,T(WORD[result.verdict]),result.host,T(about),result.reasons.map(r=>LC.sentence(T,r))));
  }
  // A titled list of plain sentences, each with an icon so the state never rests on colour alone.
  function found(verdict,sentences,withTitle){
    const box=el('div','found '+TONE[verdict]),list=el('ul');
    if(withTitle)box.append(el('h4',null,T('found_title')));
    for(const text of sentences){const li=el('li');li.append(svg(verdict==='safe'?'check':'alert'),el('span',null,text));list.append(li);}
    box.append(list);return box;
  }
  function plate(verdict,title,host,about,reasons){
    const wrap=el('section','plate verdict '+TONE[verdict]),inner=el('div','plate-in');
    const icon=el('span','v-icon');icon.append(svg(ICON[verdict],'icon icon-24'));
    inner.append(icon,el('h3',null,title));
    if(host)inner.append(el('p','v-host',host));
    inner.append(el('p','v-about',about));
    if(reasons.length)inner.append(found(verdict,reasons,true));
    else if(verdict==='safe')inner.append(el('p','v-about',T('no_findings')));
    wrap.append(inner);return wrap;
  }
  async function runLink(){
    const value=$('link-input').value;
    try{lastLink=LC.check(value,await context());}catch{lastLink={failed:true};}
    renderLink(lastLink);
  }

  // ---- Downloads ----
  function effective(e){return G.combine(e.verdict,e.companion?.state==='done'?e.companion.verdict:'unknown');}
  function renderDownloads(){
    const list=$('dl-list');list.replaceChildren();
    $('dl-empty').hidden=downloads.length>0;
    const connected=companion.status==='connected';
    for(const e of downloads){
      const verdict=effective(e),li=el('li','dl '+TONE[verdict]);
      const head=el('div','dl-head'),name=el('span','dl-name',e.name||'?');name.title=e.name||'';
      const badge=el('span','badge '+TONE[verdict]);badge.append(svg(ICON[verdict]),el('span',null,T(WORD[verdict])));
      head.append(name,badge);li.append(head);
      if(e.host)li.append(el('p','dl-from',T('dl_from')+': '+e.host));
      const sentences=e.codes.map(c=>G.sentence(T,c)),extra=G.companionSentence(T,e.companion);
      if(extra)sentences.push(extra);
      if(e.companion?.state==='checking')sentences.push(T('dl_companion_checking'));
      if(e.companion?.state==='unsupported')sentences.push(T('companion_old'));
      if(sentences.length)li.append(found(verdict,sentences,false));
      else li.append(el('p','dl-from',T('no_findings')));
      // The Companion can inspect the finished file; the extension itself never opens it.
      if(connected&&e.state==='complete'&&verdict!=='safe'&&(!e.companion||e.companion.state==='unavailable')){
        const actions=el('div','actions'),btn=el('button','btn btn-sm');btn.type='button';btn.append(svg('shield-check'),el('span',null,T('check_with')));
        btn.addEventListener('click',async()=>{btn.disabled=true;downloads=(await ask({type:'download_inspect',id:e.id}))||downloads;renderDownloads();});
        actions.append(btn);li.append(actions);
      }
      list.append(li);
    }
    const hint=$('dl-hint');hint.hidden=connected||companion.status==='unknown';hint.textContent=connected?'':T('dl_companion_off');
  }
  async function refreshDownloads(){downloads=(await ask({type:'downloads_list'}))||[];renderDownloads();}
  function renderAll(){I.apply();renderLink(lastLink);renderDownloads();document.title='blockAI · '+T('check_title');}
  async function init(){
    await I.load();
    $('link-form').addEventListener('submit',event=>{event.preventDefault();runLink();});
    chrome.storage.onChanged.addListener((changes,area)=>{
      if(area==='local'&&changes.uiLang)I.load().then(renderAll);
      if(area==='session'&&changes.downloadChecks)refreshDownloads();
    });
    renderAll();
    const status=await ask({type:'companion_status'});companion=status||companion;
    await refreshDownloads();
    $('link-input').focus();
  }
  init().catch(()=>{});
})();
