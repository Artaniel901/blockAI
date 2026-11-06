const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),C=require('../core');
function setup(settings){const elements=new Map();const get=id=>{if(!elements.has(id))elements.set(id,{checked:false,disabled:false,hidden:id==='features',textContent:'',classList:{toggle(){}}});return elements.get(id);};
  const chrome={storage:{local:{async get(){return {settings};}},onChanged:{addListener(){}}},tabs:{async query(){return [{id:1,url:'https://www.youtube.com/watch?v=test'}];}},runtime:{sendMessage(){return new Promise(()=>{});}}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../pages/popup.js'),'utf8'),{chrome,BlockAICore:C,document:{getElementById:get,body:{setAttribute(){}}},URL,console});return get;
}
test('stored switches load even if the statistics worker never responds',async()=>{
  const get=setup(C.normalize({}));await new Promise(setImmediate);
  for(const id of ['ads','popups-setting','phishing']){assert.equal(get(id).checked,true);assert.equal(get(id).disabled,false);}assert.equal(get('features').hidden,false);
});
test('saved disabled switches are displayed correctly without statistics',async()=>{
  const get=setup(C.normalize({ads:false,trackers:false,popups:false,phishing:false}));await new Promise(setImmediate);
  for(const id of ['ads','popups-setting','phishing'])assert.equal(get(id).checked,false);assert.equal(get('features').hidden,false);
});
