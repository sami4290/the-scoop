// Install prompt and automatic updates for The Scoop.
(function(){
  if(!('serviceWorker' in navigator)) return;
  var had=!!navigator.serviceWorker.controller, done=false, shownAt=Date.now(), touched=false;
  function reload(){ if(done) return; done=true; location.reload(); }
  ['pointerdown','keydown'].forEach(function(n){addEventListener(n,function(){touched=true},{passive:true})});
  navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(function(reg){
    function check(){ reg.update().catch(function(){}); fresh(reg); }
    // Coming back to the app counts as opening it again, so a stale page may be swapped straight away.
    document.addEventListener('visibilitychange',function(){ if(document.hidden){ touched=false; shownAt=Date.now(); } else check(); });
    addEventListener('online',check); setInterval(check,3600000); fresh(reg);
  }).catch(function(){});

  // Safety net: if this device is still showing an older issue than the live site, and the normal
  // update has not arrived after a minute, throw away the saved copy and load the live one.
  var busy=false, mine=null;
  function txt(u,o){ return fetch(u,o).then(function(r){ if(!r.ok) throw 0; return r.text(); }); }
  txt('issue.json').then(function(t){ mine=t; }).catch(function(){});  // the issue this page is showing
  function reset(reg){
    Promise.all([reg.unregister(),caches.keys().then(function(ks){return Promise.all(ks.filter(function(k){return k.indexOf('scoop-')===0&&k!=='scoop-fonts'}).map(function(k){return caches.delete(k)}))})]).then(reload,reload);
  }
  function fresh(reg){
    if(busy||!navigator.onLine) return; busy=true;
    Promise.all([txt('issue.json'),txt('issue.json?live='+Date.now(),{cache:'no-store'})]).then(function(x){
      if(x[0]===x[1]){
        busy=false;
        // The saved copy is already up to date. If this open page is older (an update arrived while it stayed open), refresh it.
        if(mine!==null&&mine!==x[1]){ if(document.hidden||!touched) reload(); else bar('A fresh Scoop is ready!','Open it',reload); }
        return;
      }
      reg.update().catch(function(){});
      setTimeout(function(){
        txt('issue.json').then(function(now){
          if(now===x[1]) return reload();
          if(document.hidden||!touched) reset(reg); else bar('A fresh Scoop is ready!','Open it',function(){reset(reg)});
        }).catch(function(){ busy=false; });
      },60000);
    }).catch(function(){ busy=false; });
  }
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
  var ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);

  // New-issue notifications: off until the reader taps Yes. Nothing personal is sent.
  var PUSH_FN='https://hoxkqtlnladtcjimuqqd.supabase.co/functions/v1/push', PUSH_KEY='BHJ4V03jlM3DWzPanjWi7x07MnzHuhUs9yhhQ2tXvTGlNtbH_OpFHtg7WLcBqzgdd-zufZabpLssZVvtkVXBOA4', NKEY='scoop-notify-hidden';
  function b64(k){var p='='.repeat((4-k.length%4)%4), r=atob((k+p).replace(/-/g,'+').replace(/_/g,'/')), o=new Uint8Array(r.length); for(var i=0;i<r.length;i++) o[i]=r.charCodeAt(i); return o}
  function save(s){return fetch(PUSH_FN,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'subscribe',sub:s.toJSON()})})}
  function subscribe(){
    return navigator.serviceWorker.ready.then(function(r){return r.pushManager.getSubscription().then(function(s){return s||r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64(PUSH_KEY)})})}).then(save);
  }
  var canPush='PushManager' in window&&'Notification' in window&&(!ios||standalone);
  if(canPush&&Notification.permission==='granted') subscribe().catch(function(){});
  if(canPush&&Notification.permission==='default') setTimeout(function(){
    var h=0; try{h=Date.now()-(+localStorage.getItem(NKEY)||0)<7*864e5}catch(e){}
    if(h||el) return;
    bar('\ud83d\udd14 Want a ping when a new Scoop is out?','Yes please',function(){
      close();
      Notification.requestPermission().then(function(p){
        if(p!=='granted') return;
        subscribe().then(function(){bar('\u2705 Done! We\'ll tell you when the next issue is out.',null,null)}).catch(function(){bar('Sorry, that didn\'t work. Please try again later.',null,null)});
      });
    },function(){try{localStorage.setItem(NKEY,Date.now())}catch(e){}});
  },standalone?2500:6000);

  if(standalone||hidden()) return;
  addEventListener('beforeinstallprompt',function(e){
    e.preventDefault();
    bar('Get The Scoop as an app','Add',function(){close(); e.prompt(); e.userChoice.then(function(c){if(c.outcome!=='accepted') hide()})},hide);
  });
  addEventListener('appinstalled',function(){close()});
  if(ios) setTimeout(function(){bar('Get The Scoop as an app: tap Share, then Add to Home Screen.',null,null,hide)},2500);
})();
