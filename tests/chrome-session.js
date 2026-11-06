'use strict';
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
async function launch({localOnly=false,profilePath}={}){
  const executable='C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const testRoot=path.resolve(__dirname,'../../workspace/blockai-browser-test/.browser-test');
  const profile=profilePath?path.resolve(profilePath):path.join(testRoot,'chrome-'+Date.now());
  if(!profile.startsWith(testRoot+path.sep))throw Error('Browser profile must stay within .browser-test');fs.mkdirSync(profile,{recursive:true});
  const child=spawn(executable,['--headless=new','--disable-gpu','--in-process-gpu',...(localOnly?['--no-sandbox','--ignore-certificate-errors','--host-resolver-rules=MAP * 127.0.0.1','--no-proxy-server']:[]),'--no-first-run','--no-default-browser-check','--disable-background-networking','--remote-debugging-pipe','--enable-unsafe-extension-debugging','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:['ignore','ignore','pipe','pipe','pipe']});
  let next=0,buffer='',diagnostic='';const pending=new Map(),events=[];
  child.stderr.on('data',b=>diagnostic=(diagnostic+b).slice(-3000));
  child.stdio[4].on('data',chunk=>{buffer+=chunk;let index;while((index=buffer.indexOf('\0'))>=0){const raw=buffer.slice(0,index);buffer=buffer.slice(index+1);if(!raw)continue;const value=JSON.parse(raw),p=pending.get(value.id);if(p){pending.delete(value.id);clearTimeout(p.timer);value.error?p.reject(Error(JSON.stringify(value.error))):p.resolve(value.result);}else events.push(value);}});
  function send(method,params={},sessionId){return new Promise((resolve,reject)=>{const id=++next,timer=setTimeout(()=>{pending.delete(id);reject(Error(method+' timeout; exit='+child.exitCode+' '+diagnostic));},12000);pending.set(id,{resolve,reject,timer});child.stdio[3].write(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})})+'\0');});}
  async function close(){try{await send('Browser.close');}catch{}if(child.exitCode===null)await new Promise(resolve=>{const timer=setTimeout(resolve,3000);child.once('exit',()=>{clearTimeout(timer);resolve();});});if(child.exitCode===null)child.kill();}
  try{const version=await send('Browser.getVersion');return {send,close,events,version,profile};}catch(e){await close();throw e;}
}
module.exports={launch};
if(require.main===module)(async()=>{const browser=await launch();try{console.log(JSON.stringify(browser.version));console.log(JSON.stringify(await browser.send('Extensions.loadUnpacked',{path:path.resolve(__dirname,'..')})));}finally{await browser.close();}})().catch(error=>{console.error(error.message);process.exitCode=1;});
