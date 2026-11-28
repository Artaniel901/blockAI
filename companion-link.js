// Link to the optional blockAI Companion Windows app over Chrome Native Messaging (host com.blockai.companion).
// The extension works fully without it. Status flags travel on this channel: never URLs, hosts, or history.
// 0.16.0 adds two requests, both started by the extension and both answered with the id they carry in "re":
//   security_req  -> security_state  (device score and install-guard counts)
//   inspect_file  -> inspect_result  (the path of a file the user downloaded; the app inspects it, the extension never opens it)
// The app cannot command the extension; the only messages it may send are hello_ack, app_state, pong, error and those two answers.
(function(root){
  const HOST='com.blockai.companion',SCHEMA=1,MAX_TEXT=128,BACKOFF=[1,5,15];
  const APP_TYPES=new Set(['hello_ack','app_state','pong','error','security_state','inspect_result']);
  const ERRORS=new Set(['unsupported_schema','ext_too_old','rate_limited','bad_message','unknown_type','not_allowed']);
  const LEVELS=new Set(['ok','attention','danger','unknown']),VERDICTS=new Set(['safe','check','dangerous','unknown']),CODE_RE=/^[A-Za-z0-9_.:-]+$/;
  const MAX_PATH=1024,MAX_REASONS=20,MAX_CODE=64,REQUEST_MS=8000;
  let port=null,seq=0,fails=0,nextTry=0,pingTimer=null,stateTimer=null,getExtState=async()=>({});
  const waiting=new Map();// request id -> {resolve,timer}, in the order they were sent

  // Strict validation of what the host sends: plain object, known type, bounded strings and numbers.
  function text(v){return typeof v==='string'&&v.length<=MAX_TEXT?v:null;}
  function count(v){return Number.isInteger(v)&&v>=0&&v<=1e9?v:null;}
  function ref(v){return Number.isInteger(v)&&v>0&&v<=Number.MAX_SAFE_INTEGER?v:null;}
  function validate(m){
    if(!m||typeof m!=='object'||Array.isArray(m)||m.v!==SCHEMA||!APP_TYPES.has(m.type))return null;
    if(m.type==='hello_ack')return m.schema===SCHEMA?{type:m.type,appVersion:text(m.appVersion)}:null;
    if(m.type==='error')return {type:m.type,code:ERRORS.has(m.code)?m.code:'unknown',minExtVersion:text(m.minExtVersion),re:ref(m.re)};
    if(m.type==='security_state'){
      const re=ref(m.re),g=m.guard&&typeof m.guard==='object'&&!Array.isArray(m.guard)?m.guard:null;
      const score=m.score===null?null:Number.isInteger(m.score)&&m.score>=0&&m.score<=100?m.score:undefined;
      if(!re||score===undefined||!LEVELS.has(m.level)||count(m.findings)===null||!g||count(g.dangerous)===null||count(g.suspicious)===null)return null;
      return {type:m.type,re,score,level:m.level,findings:m.findings,guard:{dangerous:g.dangerous,suspicious:g.suspicious}};
    }
    if(m.type==='inspect_result'){
      const re=ref(m.re);
      if(!re||!VERDICTS.has(m.verdict)||!Array.isArray(m.reasons)||m.reasons.length>MAX_REASONS||!m.reasons.every(r=>typeof r==='string'&&r.length>0&&r.length<=MAX_CODE&&CODE_RE.test(r)))return null;
      return {type:m.type,re,verdict:m.verdict,reasons:[...m.reasons]};
    }
    if(m.type==='pong')return {type:m.type};
    const protection=['off','partial','on'].includes(m.protection)?m.protection:null,dns=m.dns&&typeof m.dns==='object'?m.dns:{},lists=m.lists&&typeof m.lists==='object'?m.lists:{};
    if(!protection)return null;
    return {type:m.type,protection,dns:{applied:dns.applied===true,resolverOk:dns.resolverOk===true},lists:{state:['fresh','stale','failed'].includes(lists.state)?lists.state:null,ageH:count(lists.ageH)}};
  }
  async function save(patch){
    const {companion={}}=await chrome.storage.session.get('companion');
    const next={...companion,...patch,at:Date.now()};
    if(patch.status==='connected')await chrome.storage.local.set({companionLinked:true});
    await chrome.storage.session.set({companion:next});return next;
  }
  function send(type,body={}){if(!port)return 0;const id=++seq;try{port.postMessage({v:SCHEMA,id,type,...body});return id;}catch{return 0;}}
  function settle(id,result){const w=waiting.get(id);if(!w)return;waiting.delete(id);clearTimeout(w.timer);w.resolve(result);}
  function stop(){clearInterval(pingTimer);clearInterval(stateTimer);pingTimer=stateTimer=null;port=null;for(const id of [...waiting.keys()])settle(id,{ok:false,reason:'disconnected'});}
  // One question to the app. Always resolves (never rejects): {ok:true,data} or {ok:false,reason}.
  // reason: unavailable (no app), unsupported (old app), timeout, disconnected, bad_args.
  function request(type,body){
    connect();if(!port)return Promise.resolve({ok:false,reason:'unavailable'});
    return new Promise(resolve=>{
      const id=send(type,body);if(!id){resolve({ok:false,reason:'unavailable'});return;}
      waiting.set(id,{resolve,timer:setTimeout(()=>settle(id,{ok:false,reason:'timeout'}),REQUEST_MS)});
    });
  }
  const securityState=()=>request('security_req');
  function inspectFile(path,sha256){
    if(typeof path!=='string'||!path||path.length>MAX_PATH||(sha256!==undefined&&!(typeof sha256==='string'&&/^[0-9a-fA-F]{64}$/.test(sha256))))return Promise.resolve({ok:false,reason:'bad_args'});
    return request('inspect_file',sha256?{path,sha256:sha256.toLowerCase()}:{path});
  }
  function answer(m){
    if(m.type==='security_state'||m.type==='inspect_result'){const w=waiting.get(m.re);if(w){const {type,re,...data}=m;settle(m.re,{ok:true,data});}return;}
    if(m.type==='error'&&m.code==='unknown_type'){const id=m.re&&waiting.has(m.re)?m.re:m.re?0:waiting.keys().next().value;if(id)settle(id,{ok:false,reason:'unsupported'});}
  }
  async function pushState(){try{const s=await getExtState();send('ext_state',{enabled:!!s.enabled,rulesets:{ads:!!s.ads,trackers:!!s.trackers},feed:{count:count(s.feedCount)??0,error:!!s.feedError}});}catch{}}

  function connect(force=false){
    if(port||!chrome.runtime.connectNative)return;
    if(!force&&Date.now()<nextTry)return;
    try{port=chrome.runtime.connectNative(HOST);}catch(e){fail('host_error',String(e?.message||e));return;}
    const mine=port;
    mine.onMessage.addListener(raw=>{
      const m=validate(raw);if(!m)return;
      answer(m);
      if(m.type==='hello_ack'){fails=0;save({status:'connected',reason:null,appVersion:m.appVersion});pushState();
        pingTimer=setInterval(()=>send('ping',{t:Date.now()}),25000);stateTimer=setInterval(pushState,60000);}
      else if(m.type==='error'&&(m.code==='unsupported_schema'||m.code==='ext_too_old'))save({status:'incompatible',reason:m.code,minExtVersion:m.minExtVersion});
      else if(m.type==='app_state')save({app:{protection:m.protection,dns:m.dns,lists:m.lists}});
    });
    mine.onDisconnect.addListener(()=>{
      const message=chrome.runtime.lastError?.message||'';
      if(port!==mine)return;stop();
      // Chrome's wording separates "not installed" from "installed but refused" from "the host exited".
      const status=/not found/i.test(message)?'absent':/forbidden/i.test(message)?'host_error':'disconnected';
      fail(status,message.slice(0,MAX_TEXT));
    });
    send('hello',{extVersion:chrome.runtime.getManifest().version,schemas:[SCHEMA]});
  }
  function fail(status,reason){
    stop();const wait=BACKOFF[Math.min(fails,BACKOFF.length-1)];fails++;nextTry=Date.now()+wait*60000;
    chrome.storage.session.get('companion').then(({companion})=>{if(companion?.status==='incompatible'&&status==='disconnected')return;save({status,reason,app:null});}).catch(()=>{});
  }
  async function status(){const {companion=null}=await chrome.storage.session.get('companion');const {companionLinked=false}=await chrome.storage.local.get('companionLinked');return {...(companion||{status:'unknown'}),linked:companionLinked};}
  function start(stateFn){
    if(typeof stateFn==='function')getExtState=stateFn;
    if(!chrome.runtime.connectNative)return;
    if(chrome.alarms){chrome.alarms.create('companion-link',{periodInMinutes:1});chrome.alarms.onAlarm.addListener(a=>{if(a.name==='companion-link')connect();});}
    connect(true);
  }
  root.BlockAICompanionLink={start,connect,status,validate,securityState,inspectFile,HOST};
})(globalThis);
