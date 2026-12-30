// Install prompt and automatic updates for The Scoop.
(function(){
  if(!('serviceWorker' in navigator)) return;
  var had=!!navigator.serviceWorker.controller, done=false, shownAt=Date.now(), touched=false;
  function reload(){ if(done) return; done=true; location.reload(); }
  ['pointerdown','keydown'].forEach(function(n){addEventListener(n,function(){touched=true},{passive:true})});
  navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(function(reg){
    function check(){ reg.update().catch(function(){}); fresh(reg); }
    // Coming back to the app counts as opening it again, so a stale page may be swapped straight away.
    document.addEventListener('visibilitychange',function(){ if(document.hidden){ touched=false; } else { shownAt=Date.now(); check(); } });
    addEventListener('online',check); setInterval(check,3600000); fresh(reg);
  }).catch(function(){});

  // Safety net: if this device is still showing an older issue or page than the live site, and the normal
  // update has not arrived after a minute, throw away the saved copy and load the live one.
  // The page counts as well as the issue, so a change to the app itself (a new tab, say) also reaches everyone.
  var busy=false, mine=null;
  function txt(u,o){ return fetch(u,o).then(function(r){ if(!r.ok) throw 0; return r.text(); }); }
  function snap(live){ var q=live?'?live='+Date.now():'', o=live?{cache:'no-store'}:undefined;
    return Promise.all([txt('issue.json'+q,o),txt('./'+q,o)]).then(function(a){ return a.join('\n'); }); }
  snap(false).then(function(t){ mine=t; }).catch(function(){});  // the issue and page this window is showing
  function reset(reg){
    Promise.all([reg.unregister(),caches.keys().then(function(ks){return Promise.all(ks.filter(function(k){return k.indexOf('scoop-')===0&&k!=='scoop-fonts'}).map(function(k){return caches.delete(k)}))})]).then(reload,reload);
  }
  function fresh(reg){
    if(busy||!navigator.onLine) return; busy=true;
    Promise.all([snap(false),snap(true)]).then(function(x){
      if(x[0]===x[1]){
        busy=false;
        // The saved copy is already up to date. If this open page is older (an update arrived while it stayed open), refresh it.
        if(mine!==null&&mine!==x[1]){ if(document.hidden||!touched) reload(); else bar('A fresh Scoop is ready!','Open it',reload); }
        return;
      }
      reg.update().catch(function(){});
      setTimeout(function(){
        snap(false).then(function(now){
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
  function save(s){
    var on=get(REMIND)==='on', h=on?half():0;
    return fetch(PUSH_FN,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'subscribe',sub:s.toJSON(),remind:on,half:h})}).then(function(r){if(!r.ok) throw new Error('save'); told=h; return r});
  }
  function subscribe(){
    return navigator.serviceWorker.ready.then(function(r){return r.pushManager.getSubscription().then(function(s){return s||r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64(PUSH_KEY)})})}).then(save);
  }
  // Asked once only; the reader can switch alerts on or off later from the bottom of any page.
  var ASKED='scoop-notify-asked', PREF='scoop-notify';

  // Halfway reminders: at 4pm on the three days before the next issue, for readers who haven't read half of this one.
  // Off until the reader says yes. What they read stays on the device: the server is only told the number of the
  // latest issue this device got halfway through, so it knows when to stop reminding.
  var REMIND='scoop-remind', RASKED='scoop-remind-asked', week=null, told=null, telling=false;
  function half(){
    if(!week) return +get('scoop-half')||0;
    var read={}, n=0; try{read=JSON.parse(get('youngtimes.read.v1'))||{}}catch(e){}
    week.keys.forEach(function(k){if(read[k]) n++});
    if(n*2>=week.keys.length&&week.n>(+get('scoop-half')||0)) put('scoop-half',week.n);
    return +get('scoop-half')||0;
  }
  function tell(){  // passes on "halfway" the moment it happens, or as soon as the device is back online
    if(telling||!week||!canPush||!isOn()||get(REMIND)!=='on'||!navigator.onLine||half()===told) return;
    telling=true; subscribe().catch(function(){}).then(function(){setTimeout(function(){telling=false},5000)});
  }
  function setRemind(on){put(REMIND,on?'on':'off'); put(RASKED,'1'); paint(); return subscribe()}
  function get(k){try{return localStorage.getItem(k)}catch(e){return null}}
  function put(k,v){try{localStorage.setItem(k,v)}catch(e){}}
  if(get(NKEY)) put(ASKED,'1');
  function unsubscribe(){
    return navigator.serviceWorker.ready.then(function(r){return r.pushManager.getSubscription()}).then(function(s){
      if(!s) return;
      var ep=s.endpoint;
      return s.unsubscribe().then(function(){return fetch(PUSH_FN,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'unsubscribe',endpoint:ep})}).catch(function(){})});
    });
  }
  function turnOn(){
    return Notification.requestPermission().then(function(p){
      if(p!=='granted') throw new Error(p);
      return subscribe().then(function(){put(PREF,'on')});
    });
  }
  var canPush='PushManager' in window&&'Notification' in window&&(!ios||standalone);
  // The first report waits for the issue, so a reader who is already past halfway is never saved as "not yet".
  fetch('issue.json').then(function(r){return r.json()}).then(function(d){
    var ks=[]; d.topics.forEach(function(t){t.articles.forEach(function(a,i){ks.push(d.issue+':'+t.id+':'+i)})});
    week={n:d.issue,keys:ks};
  }).catch(function(){}).then(function(){if(isOn()) subscribe().catch(function(){})});
  addEventListener('online',tell); document.addEventListener('visibilitychange',tell);
  // Readers who already have new-issue alerts are asked once about reminders; they were never signed up for them.
  if(isOn()&&!get(RASKED)) setTimeout(function(){
    if(el||get(RASKED)||!isOn()) return;
    put(RASKED,'1');
    bar('\ud83d\udcda New! Want a reminder on Friday, Saturday and Sunday if you haven\'t read half the issue?','Yes please',function(){
      close(); setRemind(true).then(function(){bar('\u2705 Done! You can turn reminders off at the bottom of any page.',null,null)}).catch(function(){put(REMIND,'off');paint();bar('Sorry, that didn\'t work. Please try again later.',null,null)});
    },function(){put(REMIND,'off');paint()});
  },standalone?2500:6000);
  if(canPush&&Notification.permission==='default'&&!get(ASKED)) setTimeout(function(){
    if(el||get(ASKED)) return;
    put(ASKED,'1');
    bar('\ud83d\udd14 Want a ping when a new Scoop is out, and a nudge if you\'re not halfway by Friday?','Yes please',function(){
      close(); put(REMIND,'on'); put(RASKED,'1');
      turnOn().then(function(){bar('\u2705 Done! You can turn these off any time at the bottom of a page.',null,null);paint()}).catch(function(e){put(REMIND,'off');if(e&&e.message!=='denied'&&e.message!=='default') bar('Sorry, that didn\'t work. Please try again later.',null,null);paint()});
    },function(){put(PREF,'off');paint()});
  },standalone?2500:6000);

  // On/off switch added under each page's footer.
  function isOn(){return canPush&&Notification.permission==='granted'&&get(PREF)!=='off'}
  function paint(){
    if(!canPush) return;
    var fs=document.querySelectorAll('footer');
    for(var i=0;i<fs.length;i++){
      var b=fs[i].querySelector('.scoop-bell');
      if(!b){
        b=document.createElement('button'); b.className='scoop-bell'; b.type='button';
        b.style.cssText='margin-top:10px;background:#fff;color:#14123A;border:3px solid #14123A;border-radius:999px;padding:8px 16px;min-height:44px;font:700 15px/1.2 "Atkinson Hyperlegible",Verdana,sans-serif;cursor:pointer';
        b.onclick=toggle; fs[i].appendChild(b);
      }
      var t=isOn()?'\ud83d\udd14 New-issue alerts: ON \u00b7 tap to turn off':'\ud83d\udd15 New-issue alerts: OFF \u00b7 tap to turn on';
      if(b.textContent!==t){b.textContent=t; b.setAttribute('aria-pressed',isOn()?'true':'false')}
      // Reminder switch: only shown while alerts are on, because it needs them.
      var m=fs[i].querySelector('.scoop-remind'), on=get(REMIND)==='on';
      if(!isOn()){ if(m) m.remove(); }
      else {
        if(!m){
          m=document.createElement('button'); m.className='scoop-remind'; m.type='button';
          m.style.cssText=b.style.cssText; m.style.marginLeft='0'; m.style.display='block';
          m.onclick=flipRemind; b.insertAdjacentElement('afterend',m);
        }
        t=on?'\ud83d\udcda Reading reminders: ON \u00b7 tap to turn off':'\ud83d\udcda Reading reminders: OFF \u00b7 tap to turn on';
        if(m.textContent!==t){m.textContent=t; m.setAttribute('aria-pressed',on?'true':'false')}
      }
      // Keep the privacy note true while reminders are on.
      var ps=fs[i].querySelectorAll('p'), note=ps[1];
      if(note){
        if(!note.dataset.plain) note.dataset.plain=note.textContent;
        t=note.dataset.plain+(isOn()&&on?' The one exception: because reading reminders are on, The Scoop is told when this device gets halfway through an issue, but not which stories were read or who read them.':'');
        if(note.textContent!==t) note.textContent=t;
      }
    }
    tell();
  }
  function flipRemind(){
    var on=get(REMIND)!=='on';
    setRemind(on).then(function(){bar(on?'\u2705 Reminders are on! We\'ll nudge you on Friday, Saturday and Sunday if you haven\'t read half the issue.':'\ud83d\udcda Reminders are off.',null,null)})
      .catch(function(){put(REMIND,on?'off':'on');paint();bar('Sorry, that didn\'t work. Please try again later.',null,null)});
  }
  function toggle(){
    if(isOn()){
      put(PREF,'off'); paint();
      unsubscribe().then(function(){bar('\ud83d\udd15 Alerts are off. Turn them back on any time here.',null,null)}).catch(function(){});
    } else if(Notification.permission==='denied'){
      bar('Alerts are blocked on this device. A grown-up can allow them for The Scoop in the phone\'s Settings.',null,null);
    } else {
      put(ASKED,'1');
      turnOn().then(function(){paint();bar('\u2705 Alerts are on! We\'ll tell you when the next issue is out.',null,null)}).catch(function(){paint()});
    }
  }
  // "Back issues" button under each page's footer.
  function shelfLinks(){
    var fs=document.querySelectorAll('footer');
    for(var i=0;i<fs.length;i++){
      if(fs[i].querySelector('.scoop-shelf')) continue;
      var l=document.createElement('a'); l.className='scoop-shelf'; l.href='issues/';
      l.textContent='\ud83d\udcda Back issues: read old Scoops';
      l.style.cssText='display:inline-flex;align-items:center;margin:10px 10px 0 0;background:#FFD426;color:#14123A;border:3px solid #14123A;border-radius:999px;padding:8px 16px;min-height:44px;font:700 15px/1.2 "Atkinson Hyperlegible",Verdana,sans-serif;text-decoration:none';
      fs[i].appendChild(l);
    }
  }
  shelfLinks();
  new MutationObserver(shelfLinks).observe(document.body,{childList:true,subtree:true});

  if(canPush){
    paint();
    new MutationObserver(function(){paint()}).observe(document.body,{childList:true,subtree:true});
  }

  if(standalone||hidden()) return;
  addEventListener('beforeinstallprompt',function(e){
    e.preventDefault();
    bar('Get The Scoop as an app','Add',function(){close(); e.prompt(); e.userChoice.then(function(c){if(c.outcome!=='accepted') hide()})},hide);
  });
  addEventListener('appinstalled',function(){close()});
  if(ios) setTimeout(function(){bar('Get The Scoop as an app: tap Share, then Add to Home Screen.',null,null,hide)},2500);
})();
