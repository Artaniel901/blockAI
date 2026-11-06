const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../youtube-network.js'),'utf8');
function setup(){const listeners={},attrs={};const context=vm.createContext({location:{hostname:'www.youtube.com'},document:{documentElement:{setAttribute:(k,v)=>attrs[k]=v},addEventListener:(n,fn)=>listeners[n]=fn},URL});vm.runInContext(source,context);return {run:code=>vm.runInContext(code,context),policy:ads=>listeners['blockAI:policy']({detail:{ads}}),attrs};}
test('initial player and subsequent SPA player JSON lose ad fields but preserve playable media',()=>{
  const x=setup();for(const assign of ['ytInitialPlayerResponse=','JSON.parse(']){
    const payload={videoDetails:{videoId:'content'},streamingData:{formats:[{url:'https://media.example/content'}]},adPlacements:[{}],playerAds:[{}],adSlots:[{}]};
    const code=assign==='JSON.parse('?`JSON.parse(${JSON.stringify(JSON.stringify(payload))})`:`ytInitialPlayerResponse=${JSON.stringify(payload)}`;
    const result=x.run(code);assert.equal(result.adPlacements,undefined);assert.equal(result.playerAds,undefined);assert.equal(result.adSlots,undefined);assert.equal(result.streamingData.formats[0].url,'https://media.example/content');
  }
});
test('pausing restores early initial data and leaves future responses unchanged',()=>{
  const x=setup();x.run('ytInitialPlayerResponse={videoDetails:{videoId:"1"},adPlacements:[{id:1}]}');x.policy(false);
  assert.equal(x.run('ytInitialPlayerResponse.adPlacements.length'),1);assert.equal(x.run('JSON.parse(\'{"videoDetails":{},"adSlots":[1]}\').adSlots.length'),1);
  x.policy(true);assert.equal(x.run('ytInitialPlayerResponse.adPlacements'),undefined);
});
test('ordinary JSON and reviver behavior remain intact',()=>{
  const x=setup();assert.equal(x.run('JSON.parse(\'{"adSlots":[1],"value":2}\', (key,value)=>key==="value"?value*3:value).value'),6);
  assert.equal(x.run('JSON.parse(\'{"adSlots":[1]}\').adSlots.length'),1);assert.throws(()=>x.run('JSON.parse("invalid")'));
});
test('frozen player objects do not cause page exceptions',()=>{
  const x=setup();assert.equal(x.run('ytInitialPlayerResponse=Object.freeze({videoDetails:{},adSlots:[1]});ytInitialPlayerResponse.adSlots.length'),1);
});
test('partial and array-wrapped player responses are handled without videoDetails',()=>{
  const x=setup();assert.equal(x.run('JSON.parse(\'{"playerResponse":{"adSlots":[1],"no_ads":[1]},"other":"keep"}\').playerResponse.adSlots'),undefined);
  assert.equal(x.run('JSON.parse(\'[{"playerResponse":{"playerAds":[1]}}]\')[0].playerResponse.playerAds'),undefined);
  assert.equal(x.run('playerResponse={adPlacements:[1],context:"keep"};playerResponse.adPlacements'),undefined);assert.equal(x.run('playerResponse.context'),'keep');
});
test('player configuration and direct player-vars objects are sanitized',()=>{
  const x=setup();assert.equal(x.run('ytplayer={config:{args:{raw_player_response:{adSlots:[1],streamingData:{formats:[{url:"content"}]}}}}};ytplayer.config.args.raw_player_response.adSlots'),undefined);
  assert.equal(x.run('ytplayer.config.args.raw_player_response.streamingData.formats[0].url'),'content');
  const payload={args:{player_response:JSON.stringify({adPlacements:[1],videoDetails:{}})}};
  assert.equal(x.run(`JSON.parse(${JSON.stringify(JSON.stringify(payload))}).args.player_response.includes("adPlacements")`),false);
});
