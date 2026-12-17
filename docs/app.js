// Install prompt and automatic updates for The Scoop.
(function(){
  if(!('serviceWorker' in navigator)) return;
  var had=!!navigator.serviceWorker.controller, done=false, shownAt=Date.now(), touched=false;
  function reload(){ if(done) return; done=true; location.reload(); }
  ['pointerdown','keydown'].forEach(function(n){addEventListener(n,function(){touched=true},{passive:true})});
  navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(function(reg){
    function check(){ reg.update().catch(function(){}); }
    document.addEventListener('visibilitychange',function(){ if(!document.hidden) check(); });
    addEventListener('online',check); setInterval(check,3600000);
  }).catch(function(){});
  navigator.serviceWorker.addEventListener('controllerchange',function(){
    if(!had){ had=true; return; }
    // New issue ready: swap at once if nobody is reading yet, otherwise offer it.
    if(document.hidden||(!touched&&Date.now()-shownAt<15000)) reload();
    else bar('A fresh Scoop is ready!','Open it',reload);
  });

  var el;
  function close(){ if(el){el.remove(); el=null} }
  function bar(text,btn,fn,onclose){
    close(); el=document.createElement('div'); el.setAttribute('role','status');
    el.style.cssText='position:fixed;z-index:999;left:12px;right:12px;top:calc(12px + env(safe-area-inset-top,0px));max-width:560px;margin:auto;background:#fff;color:#14123A;border:3px solid #14123A;border-radius:18px;box-shadow:5px 5px 0 #14123A;padding:12px 14px;display:flex;align-items:center;gap:12px;font:700 17px/1.3 "Atkinson Hyperlegible",Verdana,sans-serif';
    var p=document.createElement('span'); p.style.flex='1'; p.textContent=text; el.appendChild(p);
    if(btn){var b=document.createElement('button'); b.textContent=btn; b.style.cssText='background:#FFD426;border:3px solid #14123A;border-radius:999px;padding:9px 16px;font-weight:800;min-height:44px'; b.onclick=fn; el.appendChild(b)}
    var x=document.createElement('button'); x.textContent='\u00d7'; x.setAttribute('aria-label','Close'); x.style.cssText='background:none;border:0;font-size:28px;line-height:1;min-width:44px;min-height:44px'; x.onclick=function(){close(); if(onclose) onclose()}; el.appendChild(x);
    document.body.appendChild(el);
  }
  var KEY='scoop-install-hidden';
  function hidden(){try{return Date.now()-(+localStorage.getItem(KEY)||0)<14*864e5}catch(e){return false}}
  function hide(){try{localStorage.setItem(KEY,Date.now())}catch(e){}}
  var standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone;
  if(standalone||hidden()) return;
  addEventListener('beforeinstallprompt',function(e){
    e.preventDefault();
    bar('Get The Scoop as an app','Add',function(){close(); e.prompt(); e.userChoice.then(function(c){if(c.outcome!=='accepted') hide()})},hide);
  });
  addEventListener('appinstalled',function(){close()});
  var ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  if(ios) setTimeout(function(){bar('Get The Scoop as an app: tap Share, then Add to Home Screen.',null,null,hide)},2500);
})();
