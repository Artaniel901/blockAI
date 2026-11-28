'use strict';
// WCAG contrast of the text tokens against the surfaces they sit on. Usage: node tools/contrast.cjs
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(c=>c<=.03928?c/12.92:((c+.055)/1.055)**2.4);
const L=h=>{const [r,g,b]=hex(h);return .2126*r+.7152*g+.0722*b;};
const ratio=(a,b)=>{const x=L(a),y=L(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
const bgs={'bg-0':'#0a0e14','bg-1':'#10161f','bg-2':'#161e2a','bg-3':'#1d2735'};
const inks={ink:'#e6edf5','ink-2':'#a9b6c6','ink-3':'#8292a6',cyan:'#38d6f5',ok:'#3ddc97',warn:'#f5b544',bad:'#ff7272'};
const rows=[];for(const [n,c] of Object.entries(inks))rows.push([n,...Object.values(bgs).map(b=>ratio(c,b).toFixed(2))]);
rows.push(['cyan-ink on cyan',ratio('#03171d','#38d6f5').toFixed(2)]);
console.log(['token',...Object.keys(bgs)].join('\t'));for(const r of rows)console.log(r.join('\t'));
const fail=rows.slice(0,-1).filter(r=>r.slice(1).some(v=>Number(v)<4.5));process.exitCode=fail.length?1:0;
if(fail.length)console.log('below 4.5:1 on some surface:',fail.map(r=>r[0]).join(', '));
