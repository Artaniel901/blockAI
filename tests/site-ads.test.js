const test=require('node:test'),assert=require('node:assert/strict'),A=require('../site-ads');
function image(href,width,height){const link={href,children:[{}],querySelector:()=>null};return {closest:()=>link,getBoundingClientRect:()=>({width,height})};}
test('Idlix external horizontal banners are selected while movie posters and internal artwork survive',()=>{
  const banner=image('https://slot-gacor.example/',700,70),poster=image('https://imdb.com/title/example',180,270),internal=image('https://z2.idlixku.com/movie/casino',700,70);
  const doc={querySelectorAll:()=>[banner,poster,internal]};assert.deepEqual(A.candidates(doc,'z2.idlixku.com'),[banner.closest()]);assert.deepEqual(A.candidates(doc,'ordinary.example'),[]);
});
test('banner candidates do not include containers housing the actual video player',()=>{
  const img=image('https://promo.example',800,100);img.closest().querySelector=()=>({tagName:'VIDEO'});assert.deepEqual(A.candidates({querySelectorAll:()=>[img]},'z2.idlixku.com'),[]);
});
test('square and vertical banners leading to gambling domains are covered',()=>{
  const square=image('https://slot88.example/',250,250),vertical=image('https://casino.example/',160,600);assert.equal(A.candidates({querySelectorAll:()=>[square,vertical]},'z2.idlixku.com').length,2);
});
