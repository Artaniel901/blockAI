const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../player-ads.js'),'utf8');
function setup(host='z2.idlixku.com',ancestors=[]){const listeners={},attrs={},context=vm.createContext({location:{hostname:host,ancestorOrigins:ancestors},document:{documentElement:{setAttribute:(k,v)=>attrs[k]=v},addEventListener:(n,fn)=>listeners[n]=fn},URL});vm.runInContext(source,context);return {run:code=>vm.runInContext(code,context),policy:ads=>listeners['blockAI:policy']({detail:{ads}}),attrs};}
test('JW setup strips ad configuration while preserving media, factory properties and chaining',()=>{
  const x=setup();x.policy(true);x.run('api={setup(options){this.options=options;return this;},load(options){this.loaded=options;return this;}};jwplayer=function(){return api;};jwplayer.key="key";original={file:"film.mp4",tracks:[{file:"captions.vtt"}],advertising:{client:"vast",tag:"ad.xml"},playlist:[{file:"film2.mp4",adschedule:[{tag:"ad.xml"}]}]};result=jwplayer().setup(original)');
  assert.equal(x.run('api.options.advertising'),undefined);assert.equal(x.run('api.options.playlist[0].adschedule'),undefined);assert.equal(x.run('api.options.file'),'film.mp4');assert.equal(x.run('api.options.tracks[0].file'),'captions.vtt');assert.equal(x.run('result===api'),true);assert.equal(x.run('jwplayer.key'),'key');assert.equal(x.run('original.advertising.client'),'vast');
});
test('site pause and ads-off keep native JW settings intact',()=>{
  const x=setup();x.policy(false);x.run('api={setup(v){this.options=v;return this;}};jwplayer=()=>api;original={file:"film.mp4",advertising:{tag:"ad.xml"}};jwplayer().setup(original)');assert.equal(x.run('api.options===original'),true);
});
test('only Idlix and its embedded frame origins are affected',()=>{
  const ordinary=setup('ordinary.example');assert.equal(ordinary.run('typeof jwplayer'),'undefined');assert.deepEqual(ordinary.attrs,{});
  const frame=setup('embedded.example',['https://z2.idlixku.com']);assert.equal(frame.attrs['data-blockai-player-filter'],'ready');
});
