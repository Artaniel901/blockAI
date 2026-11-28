const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),C=require('../core');
// Minimal DOM stand-in: every element accepts the calls the panel makes.
function el(id){const attrs={},classes=new Set();const e={id,checked:false,disabled:false,hidden:id==='features',textContent:'',title:'',className:'',open:false,dataset:{},style:{},children:[],
  classList:{toggle(c,on){if(on??!classes.has(c))classes.add(c);else classes.delete(c);},add(c){classes.add(c);},remove(c){classes.delete(c);},contains:c=>classes.has(c)},
  setAttribute(k,v){attrs[k]=String(v);},getAttribute:k=>attrs[k],replaceChildren(...c){e.children=c;},append(...c){e.children.push(...c);},
  querySelector:()=>el('child'),firstChild:{textContent:'label'}};return e;}
function setup(settings){const elements=new Map();const get=id=>{if(!elements.has(id))elements.set(id,el(id));return elements.get(id);};
  const chrome={storage:{local:{async get(){return {settings};}},onChanged:{addListener(){}}},tabs:{async query(){return [{id:1,url:'https://www.youtube.com/watch?v=test'}];}},runtime:{getManifest:()=>({version:'0.14.0'}),sendMessage(){return new Promise(()=>{});}}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../pages/popup.js'),'utf8'),{chrome,BlockAICore:C,BlockAIExplain:require('../explain'),document:{getElementById:get,querySelector:()=>el('q'),createElement:t=>el(t),body:{setAttribute(){}}},URL,console});return get;
}
test('stored switches load even if the statistics worker never responds',async()=>{
  const get=setup(C.normalize({}));await new Promise(setImmediate);
  for(const id of ['ads','popups-setting','phishing']){assert.equal(get(id).checked,true);assert.equal(get(id).disabled,false);}assert.equal(get('features').hidden,false);
  assert.equal(get('version').textContent,'v0.14.0','the version comes from the manifest');
});
test('saved disabled switches are displayed correctly without statistics',async()=>{
  const get=setup(C.normalize({ads:false,trackers:false,popups:false,phishing:false}));await new Promise(setImmediate);
  for(const id of ['ads','popups-setting','phishing'])assert.equal(get(id).checked,false);assert.equal(get('features').hidden,false);
});
test('site pause and global pause are separate controls with different words',async()=>{
  const get=setup(C.normalize({excludedSites:['youtube.com']}));await new Promise(setImmediate);
  assert.equal(get('site-toggle-label').textContent,'Lanjutkan di situs ini');assert.equal(get('power-label').textContent,'Jeda semua situs');
  assert.equal(get('status-title').textContent,'Dijeda di situs ini');
});
