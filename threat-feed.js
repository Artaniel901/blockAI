(function(root){
  'use strict';
  // Public domain blocklists built from URLhaus, OpenPhish and PhishTank data, with popular domains already removed.
  // Only these lists are downloaded. Browsing history and visited URLs are never sent anywhere.
  const SOURCES=['https://malware-filter.gitlab.io/malware-filter/phishing-filter-domains.txt','https://malware-filter.gitlab.io/malware-filter/urlhaus-filter-domains.txt'];
  const MIN_DOMAINS=500,MAX_DOMAINS=300000,PERIOD_MINUTES=720;
  const DOMAIN_RE=/^[a-z0-9-]{1,63}(?:[.][a-z0-9-]{1,63})+$/;
  // Downloaded text is untrusted: every line must look like a hostname, and a protected site can never be listed.
  function parse(text,isProtected=()=>false){
    if(typeof text!=='string'||text.length>16*1024*1024)return [];
    const out=new Set();
    for(const raw of text.split(/[\r\n]+/)){
      const line=raw.trim().toLowerCase();
      if(!line||line.startsWith('#')||line.length>253||!DOMAIN_RE.test(line)||isProtected(line))continue;
      out.add(line);
    }
    return [...out];
  }
  // A listed domain also covers its subdomains; the bare suffix is never tested.
  function matches(set,host){
    const parts=String(host||'').toLowerCase().split('.');
    for(let i=0;i<parts.length-1;i++)if(set.has(parts.slice(i).join('.')))return true;
    return false;
  }
  // Keeps the previous list unless the new one is plausible, so a broken download cannot empty or flood protection.
  function plausible(domains){return Array.isArray(domains)&&domains.length>=MIN_DOMAINS&&domains.length<=MAX_DOMAINS;}
  const api={SOURCES,PERIOD_MINUTES,parse,matches,plausible};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.BlockAIThreatFeed=api;
})(globalThis);
