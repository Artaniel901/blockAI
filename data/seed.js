(function (root) {
  'use strict';
  const seed = Object.freeze({
    ads: ['doubleclick.net','googlesyndication.com','googleadservices.com','adservice.google.com','amazon-adsystem.com','adnxs.com','adsrvr.org','criteo.com','criteo.net','rubiconproject.com','pubmatic.com','openx.net','casalemedia.com','moatads.com','smartadserver.com','advertising.com','taboola.com','outbrain.com','popads.net','popcash.net','propellerads.com','adsterra.com','exoclick.com','trafficjunky.net','mgid.com','revcontent.com','bidvertiser.com','adroll.com','bidswitch.net','yieldmo.com'],
    trackers: ['google-analytics.com','googletagmanager.com','bat.bing.com','clarity.ms','hotjar.com','hotjar.io','segment.io','mixpanel.com','amplitude.com','mouseflow.com','fullstory.com','scorecardresearch.com','quantserve.com','statcounter.com','analytics.tiktok.com'],
    cosmetic: ['.adsbygoogle','[data-ad-slot]','[data-ad-client]','.ad-banner','.advertisement','.ad-container','[aria-label="Advertisement"]','[id^="google_ads_iframe"]','iframe[src*="doubleclick.net"]','iframe[src*="googlesyndication.com"]'],
    popups: ['[data-ad-popup]','.ad-popup','.popunder-overlay','[data-popunder]'],
    cookies: ['#onetrust-banner-sdk','#CybotCookiebotDialog','.cookie-banner','#cookie-banner'],
    brands: [{name:'PayPal',hosts:['paypal.com'],tokens:['paypal']},{name:'Google',hosts:['google.com','youtube.com'],tokens:['google']},{name:'Microsoft',hosts:['microsoft.com','microsoftonline.com','live.com','office.com','office365.com'],tokens:['microsoft','office365']},{name:'Apple',hosts:['apple.com','icloud.com'],tokens:['apple','icloud']},{name:'Facebook',hosts:['facebook.com','fb.com'],tokens:['facebook']},
      // tokens match anywhere in the hostname. words are short or ambiguous names (bri, dana) that match only as a
      // whole dot/hyphen-separated word next to a sensitive word in the hostname, so cambridge.org, dana-farber.org
      // and brimob sites stay clean.
      {name:'BCA',hosts:['bca.co.id','klikbca.com','bcasyariah.co.id'],tokens:['klikbca'],words:['bca']},{name:'BRI',hosts:['bri.co.id','bri.id'],tokens:[],words:['bri','brimo']},{name:'Bank Mandiri',hosts:['bankmandiri.co.id','mandiri.co.id'],tokens:['bankmandiri'],words:['mandiri']},{name:'BNI',hosts:['bni.co.id'],tokens:[],words:['bni']},{name:'BSI',hosts:['bankbsi.co.id','bsi.co.id'],tokens:['bankbsi'],words:[]},{name:'DANA',hosts:['dana.id'],tokens:[],words:['dana']},{name:'OVO',hosts:['ovo.id'],tokens:[],words:['ovo']},{name:'GoPay',hosts:['gopay.co.id','gojek.com','gopay.com','gopay.cz'],tokens:['gopay'],words:[]},{name:'Tokopedia',hosts:['tokopedia.com','tokopedia.net'],tokens:['tokopedia'],words:[]},{name:'Shopee',hosts:['shopee.co.id','shopee.com','shopee.sg','shopee.ph','shopee.vn','shopee.tw','shopee.com.my','shopee.co.th','shopee.com.br','shopee.com.mx','shopeepay.co.id','shopeemobile.com'],tokens:['shopee'],words:[]}]
  });
  if(typeof module==='object'&&module.exports)module.exports=seed;else root.BlockAISeed=seed;
})(globalThis);
