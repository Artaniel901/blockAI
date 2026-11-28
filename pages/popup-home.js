'use strict';
// Home view of the panel: status in words, three big buttons, the Security and Guard cards, language, and a door to the
// detailed panel (popup.js). Everything here is read-only except the language choice.
(function(){
  const I=globalThis.BlockAII18n,G=globalThis.BlockAIDownloadGuard,C=globalThis.BlockAICore;
  const $=id=>document.getElementById(id);
  const T=(key,...args)=>I.tr(key,...args);
  const TONES=['is-ok','is-warn','is-bad','is-off','is-info'];
  let enabled=true,security=null,downloads=[];
  function tone(el,name){for(const t of TONES)el.classList.remove(t);el.classList.add(name);}
  function icon(id,name){$(id).setAttribute('href','icons.svg#'+name);}
  async function ask(message){try{const reply=await chrome.runtime.sendMessage(message);return reply?.ok?reply.result:null;}catch{return null;}}

  function renderStatus(){
    tone($('home-status'),enabled?'is-ok':'is-warn');icon('home-status-icon',enabled?'shield-check':'shield-off');
    $('home-status-title').textContent=T(enabled?'status_on_title':'status_off_title');
    $('home-status-about').textContent=T(enabled?'status_on_about':'status_off_about');
  }
  // One card = one sentence in words + an icon + a colour. text/tone/icon are decided here, never from colour alone.
  function setCard(prefix,card,{text,note,toneName,iconName,muted}){
    tone($('card-'+card),toneName);icon(prefix+'-icon',iconName);
    const main=$(prefix+'-main');main.textContent=text;main.classList.toggle('muted',!!muted);
    const n=$(prefix+'-note');n.hidden=!note;n.textContent=note||'';
  }
  function renderCards(){
    const loading=security===null;
    const data=security?.result?.ok?security.result.data:security?.cached?.data||null;
    const unsupported=security?.result?.reason==='unsupported';
    const connected=security?.status==='connected';
    if(loading){setCard('sec','security',{text:T('checking'),toneName:'is-off',iconName:'monitor',muted:true});setCard('guard','guard',{text:T('checking'),toneName:'is-off',iconName:'layers',muted:true});return;}
    // Security card
    if(unsupported)setCard('sec','security',{text:T('companion_old'),toneName:'is-warn',iconName:'alert',muted:true});
    else if(!data&&!connected)setCard('sec','security',{text:T('sec_hint'),toneName:'is-off',iconName:'monitor',muted:true});
    else if(!data||data.level==='unknown')setCard('sec','security',{text:data&&data.score!=null?T('sec_score',data.score):T('sec_unknown'),toneName:'is-off',iconName:'info',muted:!data||data.score==null});
    else if(data.level==='ok')setCard('sec','security',{text:T('sec_score',data.score??'—'),note:null,toneName:'is-ok',iconName:'check'});
    else setCard('sec','security',{text:T('sec_score',data.score??'—'),note:T('sec_issues',data.findings),toneName:data.level==='danger'?'is-bad':'is-warn',iconName:'alert'});
    // Guard card
    if(unsupported)setCard('guard','guard',{text:T('companion_old'),toneName:'is-warn',iconName:'alert',muted:true});
    else if(!data)setCard('guard','guard',{text:connected?T('sec_unknown'):T('guard_hint'),toneName:'is-off',iconName:'layers',muted:true});
    else{
      const {dangerous,suspicious}=data.guard;
      setCard('guard','guard',{text:dangerous>0?(dangerous===1?T('guard_threats_one'):T('guard_threats',dangerous)):T('guard_clean'),note:suspicious>0?T('guard_suspicious',suspicious):null,toneName:dangerous>0?'is-bad':'is-ok',iconName:dangerous>0?'alert':'check'});
    }
  }
  function renderAttention(){
    const worst=downloads.map(e=>G.combine(e.verdict,e.companion?.state==='done'?e.companion.verdict:'unknown'));
    const count=worst.filter(v=>v!=='safe').length,bad=worst.includes('danger');
    const el=$('check-attn');el.hidden=count===0;$('tile-check').classList.toggle('has-attn',count>0);
    if(count){tone(el,bad?'is-bad':'is-warn');$('check-attn-text').textContent=T('dl_attention',count);}
  }
  function renderLanguageList(){
    const select=$('lang');select.replaceChildren();
    for(const l of I.LANGS){const o=document.createElement('option');o.value=l.code;o.textContent=l.name;o.setAttribute('lang',l.html);select.append(o);}
    select.value=I.lang();
  }
  function renderAll(){
    I.apply();renderStatus();renderCards();renderAttention();
    document.querySelector('#home-details span').textContent=T($('detail').hidden?'details_show':'details_hide');
    $('lang').value=I.lang();
  }
  function showDetail(on){
    $('detail').hidden=!on;$('detail-foot').hidden=!on;$('home').hidden=on;$('home-foot').hidden=on;
    $('home-details').setAttribute('aria-expanded',String(on));
    (on?$('detail-back'):$('home-details')).focus();
  }
  async function refreshStatus(){
    try{const {settings}=await chrome.storage.local.get('settings');enabled=C.normalize(settings||{}).enabled;}catch{}
    renderStatus();
  }
  async function refreshSecurity(){security=await ask({type:'security_state'})||{status:'unknown',result:{ok:false,reason:'unavailable'},cached:null};renderCards();}
  async function refreshDownloads(){downloads=(await ask({type:'downloads_list'}))||[];renderAttention();}
  async function init(){
    await I.load();renderLanguageList();renderAll();
    $('lang').addEventListener('change',()=>{I.set($('lang').value).then(renderAll).catch(()=>{});});
    $('home-details').addEventListener('click',()=>showDetail(true));
    $('detail-back').addEventListener('click',()=>showDetail(false));
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('detail').hidden){showDetail(false);}});
    chrome.storage.onChanged.addListener((changes,area)=>{
      if(area!=='local')return;
      if(changes.settings)refreshStatus();
      if(changes.uiLang)I.load().then(renderAll);
    });
    await Promise.all([refreshStatus(),refreshDownloads()]);
    refreshSecurity();
  }
  init().catch(()=>{});
})();
