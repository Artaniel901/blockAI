(function(root){
  'use strict';
  function reason(node,viewport){
    if(!node||node.nodeType!==1)return 'Pilih elemen pada halaman.';
    if(node.closest('[data-blockai-ui]'))return 'Panel blockAI tidak dapat dipilih.';
    if(['HTML','BODY','MAIN','ARTICLE','HEAD'].includes(node.tagName)||node.getAttribute('role')==='main')return 'Konten utama halaman dilindungi. Pilih elemen yang lebih kecil.';
    if(node.querySelector('main,article,[role="main"]'))return 'Elemen ini membungkus konten utama halaman.';
    const r=node.getBoundingClientRect();
    if(node.children.length&&r.width>=viewport.width*.75&&r.height>=viewport.height*.65)return 'Elemen ini terlalu besar dan bisa menghilangkan halaman.';
    if(node.querySelectorAll('a[href]').length>20)return 'Elemen ini memuat terlalu banyak tautan; pilih bagian iklannya saja.';
    return '';
  }
  function validate(document,selector,viewport){
    let nodes;try{nodes=[...document.querySelectorAll(selector)];}catch{return {ok:false,reason:'Selector tidak valid.',nodes:[]};}
    if(nodes.length>10)return {ok:false,reason:'Aturan ini memilih terlalu banyak elemen.',nodes};
    for(const node of nodes){const error=reason(node,viewport);if(error)return {ok:false,reason:error,nodes};}
    return {ok:true,reason:'',nodes};
  }
  const api={reason,validate};if(typeof module==='object'&&module.exports)module.exports=api;else root.BlockAIElementSafety=api;
})(globalThis);
