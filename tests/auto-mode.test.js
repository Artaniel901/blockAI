'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../core'),S=require('../data/seed');

test('government suffixes and payment gateways match only at a label boundary',()=>{
  for(const h of ['djponline.pajak.go.id','www.indonesia.go.id','usa.gov','www.gov.uk','kemhan.mil.id','sukamaju.desa.id'])assert(C.isGovernment(h),h);
  for(const h of ['go.id.attacker.example','pajak-go.id','fakegov.com','gov.example.com','example.com',''])assert(!C.isGovernment(h),h);
  for(const h of ['payment-gateway.tosspayments.com','pay.toss.im','app.midtrans.com','checkout.xendit.co','checkout.stripe.com'])assert(C.isPaymentGateway(h),h);
  for(const h of ['tosspayments.com.attacker.example','faketoss.im','example.com'])assert(!C.isPaymentGateway(h),h);
});

test('government and payment sites relax popup, element and cookie hiding but keep Link Guard and network filters',()=>{
  const value=C.normalize({hideCookieBanners:true,mode:'strict'});
  const p=C.pagePolicy(value,'djponline.pajak.go.id',S);
  assert.equal(p.auto,'government');assert.equal(p.popups,false);assert.equal(p.cosmetic,false);assert.equal(p.hideCookieBanners,false);assert.equal(p.popupMode,'balanced');
  assert.equal(p.security,true);assert.equal(p.ads,true);assert.deepEqual(p.selectors,[]);
  const pay=C.pagePolicy(value,'payment-gateway.tosspayments.com',S);
  assert.equal(pay.auto,'payment');assert.equal(pay.popups,false);assert.equal(pay.cosmetic,false);assert.equal(pay.hideCookieBanners,false);assert.equal(pay.popupMode,'balanced');
  assert.equal(pay.security,true);assert.equal(pay.ads,true);assert.deepEqual(pay.selectors,[]);
});

test('risk signal escalates a normal site to strict protection',()=>{
  const value=C.normalize({ads:false,trackers:false,cosmetic:false,popups:false});
  const calm=C.pagePolicy(value,'login-secure.example',S);
  assert.equal(calm.auto,null);assert.equal(calm.popups,false);assert.equal(calm.autoRisk,true);
  const risky=C.pagePolicy(value,'login-secure.example',S,'login-secure.example',{risk:true});
  assert.equal(risky.auto,'risk');assert.equal(risky.popups,true);assert.equal(risky.ads,true);assert.equal(risky.cosmetic,true);assert.equal(risky.popupMode,'strict');
  const rules=C.networkProfileRules(value,'login-secure.example',S,{tabIds:[7]},{risk:true});
  assert(rules.length>0);assert(rules.every(r=>r.action.type==='block'));
});

test('government takes precedence over a risk signal, and saved profiles override both',()=>{
  const value=C.normalize({});
  assert.equal(C.effectiveSettings(value,'pajak.go.id',{risk:true}).auto,'government');
  const custom=C.normalize({siteProfiles:[{host:'pajak.go.id',settings:{popups:true,popupMode:'strict'}},{host:'shop.example',settings:{popups:false}}]});
  const gov=C.effectiveSettings(custom,'djponline.pajak.go.id');assert.equal(gov.auto,null);assert.equal(gov.popups,true);assert.equal(gov.popupMode,'strict');
  const shop=C.effectiveSettings(custom,'shop.example',{risk:true});assert.equal(shop.auto,null);assert.equal(shop.popups,false);
});

test('automatic modes can be switched off and survive normalization',()=>{
  const value=C.normalize({autoGov:false,autoRisk:false});
  assert.equal(value.autoGov,false);assert.equal(value.autoRisk,false);
  assert.equal(C.effectiveSettings(value,'pajak.go.id').auto,null);
  assert.equal(C.effectiveSettings(value,'x.example',{risk:true}).auto,null);
  assert.equal(C.pagePolicy(value,'x.example',S).autoRisk,false);
  const defaults=C.normalize({});assert.equal(defaults.autoGov,true);assert.equal(defaults.autoRisk,true);
});

test('redirect wrappers and URL shorteners are unwrapped and allowed until final destination',()=>{
  const ML=require('../phishing-ml');
  const wrapped='https://www.google.com/url?q=https://bit.ly/Grup-PesertaSC2026&sa=D&source=editors&ust=1792923558459974&usg=AOvVaw2C6sj1VosKWFn8S35cPB7r';
  const rule=C.inspectLink(wrapped,{label:'https://bit.ly/Grup-PesertaSC2026',mode:'balanced'},S);
  assert.equal(rule.level,'unlisted');assert.equal(rule.host,'bit.ly');assert.equal(rule.shortener,true);
  assert.equal(ML.inspect(ML.DEFAULT_MODEL,wrapped),null);
  assert.equal(ML.inspect(ML.DEFAULT_MODEL,'https://bit.ly/Daftar-SC2026'),null);
  // Phishing URL wrapped inside Google redirect is still caught after unwrapping!
  const wrappedPhish='https://www.google.com/url?q=http://paypal-login-verify.attacker.example/signin&sa=D';
  const phishRule=C.inspectLink(wrappedPhish,{label:'https://www.paypal.com/signin',mode:'balanced'},S);
  assert.equal(phishRule.level,'warning');assert.equal(phishRule.host,'paypal-login-verify.attacker.example');
});

test('malware downloads and phishing URLs are flagged by ML and Link Guard across all websites',()=>{
  const ML=require('../phishing-ml');
  assert.equal(ML.isMalwareUrl('https://cdn.unknown-site.example/files/invoice_update.exe'),true);
  assert.equal(ML.isMalwareUrl('https://dropper.example/download?file=bonus_claim.apk'),true);
  assert.equal(ML.isMalwareUrl('https://github.com/nodejs/node/releases/download/v22.0.0/node-v22.0.0-x64.msi'),false);
  assert.equal(ML.isMalwareUrl('https://djponline.pajak.go.id/spt/cetak.pdf'),false);
  const res=ML.inspect(ML.DEFAULT_MODEL,'https://cdn.unknown-site.example/files/invoice_update.exe');
  assert.equal(res.level,'warning');assert.equal(res.malware,true);
});
