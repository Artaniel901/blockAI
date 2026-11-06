const test=require('node:test'),assert=require('node:assert/strict'),Y=require('../youtube');
test('skips only a visible enabled button during confirmed ad state, without altering playback',()=>{
  let ad=false,clicks=0,visible=true;const button={disabled:false,getAttribute:()=>null,getClientRects:()=>visible?[{}]:[],click:()=>clicks++};
  const player={querySelectorAll:()=>[button]},doc={querySelector:s=>s.includes('ad-showing')&&ad?player:null},engine=Y.create(doc);
  assert.equal(engine.tick(true,1000),false);ad=true;visible=false;assert.equal(engine.tick(true,1000),false);
  visible=true;button.disabled=true;assert.equal(engine.tick(true,1000),false);button.disabled=false;
  assert.equal(engine.tick(true,1000),true);assert.equal(engine.tick(true,1500),false);assert.equal(engine.tick(true,3100),true);
  assert.equal(engine.tick(false,6000),false);ad=false;assert.equal(engine.tick(true,9000),false);assert.equal(clicks,2);
});
test('unskippable ads do not seek, mute or accelerate video',()=>{
  const player={querySelectorAll:()=>[]};assert.equal(Y.create({querySelector:s=>s.includes('ad-showing')?player:null}).tick(true),false);
});
test('hidden first skip button does not obscure the visible second button',()=>{
  let clicks=0;const hidden={getAttribute:()=>null,getClientRects:()=>[]},visible={getAttribute:()=>null,getClientRects:()=>[{}],click:()=>clicks++};
  const doc={querySelector:s=>s.includes('ad-showing')?{querySelectorAll:()=>[hidden,visible]}:null};assert.equal(Y.create(doc).tick(true),true);assert.equal(clicks,1);
});
test('closes only recognized ad overlays and never opens account ad settings',()=>{
  let clicks=0;const button={getAttribute:()=>null,getClientRects:()=>[{}],click:()=>clicks++};
  const doc={querySelector:s=>s.includes('overlay-container')?{querySelectorAll:()=>[button]}:null};const engine=Y.create(doc);
  assert.equal(engine.tick(false),false);assert.equal(engine.tick(true),true);assert.equal(clicks,1);
});
test('CSS-hidden buttons are not clicked and replacement buttons remain eligible',()=>{
  let clicks=0,visibility='hidden',button=make();function make(){return {getAttribute:()=>null,getClientRects:()=>[{}],click:()=>clicks++};}
  const doc={defaultView:{getComputedStyle:()=>({visibility,display:'block'})},querySelector:s=>s.includes('ad-showing')?{querySelectorAll:()=>[button]}:null};
  const engine=Y.create(doc);assert.equal(engine.tick(true,1000),false);visibility='visible';assert.equal(engine.tick(true,1000),true);button=make();assert.equal(engine.tick(true,1100),true);assert.equal(clicks,2);
});
