const test=require('node:test'),assert=require('node:assert/strict'),S=require('../element-safety');
function node(overrides={}){return {nodeType:1,tagName:'DIV',children:[],closest:()=>null,getAttribute:()=>null,querySelector:()=>null,querySelectorAll:()=>[],getBoundingClientRect:()=>({width:300,height:100}),...overrides};}
const viewport={width:1200,height:800};
test('protects main content and layout wrappers including stored legacy rules',()=>{
  for(const n of [node({tagName:'BODY'}),node({tagName:'MAIN'}),node({querySelector:()=>node({tagName:'MAIN'})}),node({children:[node()],getBoundingClientRect:()=>({width:1200,height:1800})})]){
    assert(S.reason(n,viewport));assert.equal(S.validate({querySelectorAll:()=>[n]},'#wrapper',viewport).ok,false);
  }
});
test('allows a small advert and rejects broad, invalid, or mixed-safe selectors',()=>{
  assert.equal(S.validate({querySelectorAll:()=>[node()]},'#ad',viewport).ok,true);
  assert.equal(S.validate({querySelectorAll:()=>Array.from({length:11},()=>node())},'div',viewport).ok,false);
  assert.equal(S.validate({querySelectorAll:()=>[node(),node({tagName:'MAIN'})]},'.shared',viewport).ok,false);
  assert.equal(S.validate({querySelectorAll:()=>{throw Error();}},'[',viewport).ok,false);
});
test('rechecks a previously small node when it becomes a page container',()=>{
  let height=100;const n=node({children:[node()],getBoundingClientRect:()=>({width:1200,height})}),doc={querySelectorAll:()=>[n]};
  assert.equal(S.validate(doc,'#wrapper',viewport).ok,true);height=1600;assert.equal(S.validate(doc,'#wrapper',viewport).ok,false);
});
