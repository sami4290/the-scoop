// Banner shown at the top of every back issue of The Scoop.
(function(){
  var b=window.SCOOP_BACK_ISSUE||{}; if(!b.n) return;
  var s=document.createElement('style');
  s.textContent='.scoop-back{position:sticky;top:0;z-index:9999;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px 14px;'+
   'background:#14123A;color:#fff;padding:10px 14px;padding-top:max(10px,env(safe-area-inset-top));font:700 15px/1.3 "Atkinson Hyperlegible",Verdana,sans-serif;text-align:center}'+
   '.scoop-back a{color:#14123A;background:#FFD426;border-radius:999px;padding:7px 14px;min-height:36px;display:inline-flex;align-items:center;text-decoration:none;font-weight:700}'+
   '.scoop-back a.alt{background:#fff}';
  document.head.appendChild(s);
  var d=document.createElement('div'); d.className='scoop-back'; d.setAttribute('role','note');
  d.innerHTML='<span>📚 You\'re reading Issue '+b.n+(b.week?' ('+String(b.week).replace(/^[A-Za-z]+day /,'')+')':'')+'</span>'+
    '<a href="../../">This week\'s Scoop →</a><a class="alt" href="../">All back issues</a>';
  document.body.insertBefore(d,document.body.firstChild);
})();
