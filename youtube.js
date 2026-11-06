(function(root){
  'use strict';
  const selectors=['ytd-ad-slot-renderer','ytd-display-ad-renderer','ytd-promoted-sparkles-web-renderer','ytd-companion-slot-renderer','.ytp-ad-overlay-container'];
  function create(document){
    const clicked=new WeakMap();
    function clickVisible(scope,selector,now){
      for(const button of scope.querySelectorAll(selector)){
        if(button.disabled||button.getAttribute('aria-disabled')==='true'||!button.getClientRects().length)continue;
        const css=document.defaultView?.getComputedStyle(button);if(css&&(css.visibility==='hidden'||css.visibility==='collapse'||css.display==='none'))continue;
        if(clicked.has(button)&&now-clicked.get(button)<2000)continue;
        clicked.set(button,now);button.click();return true;
      }
      return false;
    }
    return {tick(enabled,now=Date.now()){
      if(!enabled)return false;
      const player=document.querySelector('#movie_player.ad-showing, #movie_player.ad-interrupting');
      if(player&&clickVisible(player,'.ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-skip-ad-button-modern, .ytp-ad-skip-button-modern',now))return true;
      const overlay=document.querySelector('#movie_player .ytp-ad-overlay-container');
      return overlay?clickVisible(overlay,'.ytp-ad-overlay-close-button',now):false;
    }};
  }
  const api={selectors,create};if(typeof module==='object'&&module.exports)module.exports=api;else root.BlockAIYouTube=api;
})(globalThis);
