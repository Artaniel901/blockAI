(function(root){
  'use strict';
  function candidates(document,hostname){
    if(!/(^|\.)idlixku\.com$/.test(hostname))return [];
    const result=new Set();
    for(const image of document.querySelectorAll('a[href] img')){
      const link=image.closest('a[href]');let target;try{target=new URL(link.href);}catch{continue;}
      if(!['https:','http:'].includes(target.protocol)||target.hostname===hostname||target.hostname.endsWith('.idlixku.com')||target.hostname==='idlixku.com')continue;
      const rect=image.getBoundingClientRect(),width=rect.width||image.naturalWidth,height=rect.height||image.naturalHeight;
      // Known gambling destinations can use square/vertical creatives as well.
      const gambling=/(?:slot(?:gacor|\d+)|togel|judi|gacor|casino|jackpot|sportsbook|bet\d+)/i.test(target.hostname);
      if(height<24||width<(gambling?80:180)||(!gambling&&width/height<2.7))continue;
      const banner=link.children.length<=2?link:image;
      if(banner.querySelector('main,article,[role="main"],video,iframe'))continue;
      result.add(banner);
    }
    return [...result];
  }
  const api={candidates};if(typeof module==='object'&&module.exports)module.exports=api;else root.BlockAISiteAds=api;
})(globalThis);
