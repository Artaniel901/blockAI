(function(root){
  'use strict';
  // "Cek link": one pasted link -> safe | check | danger | invalid, with reasons the page can translate.
  // It reuses what the extension already has (Link Guard rules, the local ML model, the user's threat list and the public
  // threat feed) and adds no new detection. The link is never opened or sent anywhere.
  const MAX_LENGTH=2048;
  // The detection engines write their reasons in Indonesian. This table turns each of them into a stable code with the
  // values the translated sentence needs. tests/link-check.test.js fails if an engine reason is not covered.
  const MAP=[
    [/^Alamat ada dalam daftar ancaman yang Anda impor/,()=>({code:'listed'})],
    [/unduhan file eksekusi|mengunduh file eksekusi/,()=>({code:'exe'})],
    [/menyisipkan nama pengguna/,()=>({code:'userinfo'})],
    [/memakai alamat IP/,()=>({code:'ip'})],
    [/tidak memakai HTTPS/,()=>({code:'nohttps'})],
    [/punycode/,()=>({code:'punycode'})],
    [/mencampur huruf Latin/,()=>({code:'mixed'})],
    [/^Nama domain meniru (.+) memakai huruf/,m=>({code:'imitates',args:[m[1]]})],
    [/^Nama (.+) muncul pada domain lain/,(m,ctx)=>({code:'brand',args:[m[1],ctx.host]})],
    [/banyak subdomain|banyak tanda hubung/,()=>({code:'long_name'})],
    [/^Anda pernah melaporkan/,()=>({code:'reported'})],
    [/meniru merek atau memakai kata-kata khas phishing|pola nama domain yang mirip phishing/,()=>({code:'ml'})],
  ];
  function reason(text,ctx){for(const [re,make] of MAP){const m=re.exec(text);if(m)return make(m,ctx);}return {code:'other'};}
  function push(list,item){if(!list.some(r=>r.code===item.code&&String(r.args)===String(item.args)))list.push(item);}
  // Accepts what people really paste: "https://x.example/a", "x.example/a", "www.x.example". Anything else is invalid.
  function parse(raw){
    const text=String(raw??'').trim();
    if(!text||text.length>MAX_LENGTH||/\s/.test(text))return null;
    let value=text;
    if(!/^[a-z][a-z0-9+.-]*:/i.test(value)){if(!/^[^\s/:?#]+\.[^\s/:?#]+/.test(value))return null;value='https://'+value;}
    let u;try{u=new URL(value);}catch{return null;}
    if(u.protocol!=='http:'&&u.protocol!=='https:')return null;
    if(!u.hostname.includes('.')&&!/^\[/.test(u.hostname))return null;
    return u;
  }
  // ctx: {C: core, ML: phishing-ml, seed, config: normalized settings, model: personalised ML model|null, feed: Set|null, Feed: threat-feed}
  function check(raw,ctx){
    const u=parse(raw);if(!u)return {verdict:'invalid',host:'',reasons:[]};
    const {C,ML,seed,config,model,feed,Feed}=ctx,host=u.hostname.toLowerCase().replace(/[.]+$/,'');
    const reasons=[],add=(r)=>push(reasons,r);
    let danger=false,flagged=false;
    const link=C.inspectLink(u.href,{mode:'strict',threatDomains:config.threatDomains,threatUrls:config.threatUrls},seed);
    if(link.level==='blocked'){danger=true;add({code:'listed',args:[host]});}
    // Same exemption as the live check in background.js: essential sites and official brand hosts are never feed hits.
    const official=C.isEssentialSite(host)||(seed.brands||[]).some(b=>b.hosts.some(h=>C.matchesHost(host,h)||C.matchesHost(h,host)));
    if(feed&&Feed&&!official&&Feed.matches(feed,host)){danger=true;add({code:'listed',args:[host]});}
    for(const text of link.level==='blocked'?[]:link.reasons||[]){const r=reason(text,{host});if(r.code!=='listed')add(r);}
    const ruleWarning=link.level==='warning';
    let mlWarning=false;
    if(model&&ML){
      const hit=ML.inspect(model,u.href);
      if(hit){
        for(const text of hit.reasons||[])add(reason(text,{host}));
        if(hit.reported)danger=true;else if(!hit.malware)mlWarning=true;
        flagged=true;
      }
    }
    if(link.shortener)add({code:'short'});
    // Two independent engines agreeing is the only non-list route to "danger".
    if(ruleWarning&&mlWarning)danger=true;
    const any=reasons.length>0||ruleWarning||flagged;
    return {verdict:danger?'danger':any?'check':'safe',host,reasons,score:link.score??0};
  }
  // Translation keys (data/i18n.js). t(key,...args) is I18n.tr or any function with that shape.
  const KEY={listed:'r_listed',exe:'r_exe',userinfo:'r_userinfo',ip:'r_ip',nohttps:'r_nohttps',punycode:'r_punycode',mixed:'r_mixed',imitates:'r_imitates',brand:'r_brand',long_name:'r_long_name',reported:'r_reported',ml:'r_ml',short:'r_short',other:'r_other'};
  const sentence=(t,r)=>t(KEY[r.code]||'r_other',...(r.args||[]));
  const api={parse,reason,check,sentence,KEY,MAP,MAX_LENGTH};
  root.BlockAILinkCheck=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);
