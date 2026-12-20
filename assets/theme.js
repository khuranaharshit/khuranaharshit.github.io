/* theme.js: shared by every page. Follows the system light/dark setting until the
   visitor picks one with the toggle; the choice is remembered across pages. */
(function(){
  var root=document.documentElement, KEY='theme';
  function stored(){try{return localStorage.getItem(KEY)}catch(e){return null}}
  function system(){return window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}
  function apply(t){root.setAttribute('data-theme',t);document.dispatchEvent(new CustomEvent('themechange',{detail:t}))}
  root.setAttribute('data-theme',stored()||system());
  if(window.matchMedia){matchMedia('(prefers-color-scheme: dark)').addEventListener('change',function(e){if(!stored())apply(e.matches?'dark':'light')})}
  var css='.theme-toggle{position:fixed;top:calc(14px + env(safe-area-inset-top,0px));right:14px;z-index:50;display:inline-flex;align-items:center;gap:8px;'+
    'font:500 11.5px/1 "IBM Plex Sans",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;letter-spacing:.12em;text-transform:uppercase;'+
    'color:var(--muted);background:var(--bg,var(--paper));border:1px solid var(--rule);border-radius:999px;padding:8px 12px;cursor:pointer;transition:color .15s,border-color .15s}'+
    '.theme-toggle:hover{color:var(--ink);border-color:var(--muted)}'+
    '.theme-toggle:focus-visible{outline:2px solid var(--accent,var(--blue));outline-offset:3px}'+
    '.theme-toggle svg{width:14px;height:14px}.theme-toggle .moon{display:none}'+
    ':root[data-theme="dark"] .theme-toggle .sun{display:none}:root[data-theme="dark"] .theme-toggle .moon{display:inline}';
  document.addEventListener('DOMContentLoaded',function(){
    var s=document.createElement('style');s.textContent=css;document.head.appendChild(s);
    var b=document.createElement('button');
    b.className='theme-toggle';b.type='button';
    b.innerHTML='<svg class="sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg><svg class="moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg><span></span>';
    function label(){var d=root.getAttribute('data-theme')==='dark';b.querySelector('span').textContent=d?'Dark':'Light';b.setAttribute('aria-label','Switch to '+(d?'light':'dark')+' mode')}
    b.addEventListener('click',function(){var n=root.getAttribute('data-theme')==='dark'?'light':'dark';try{localStorage.setItem(KEY,n)}catch(e){}apply(n);label()});
    label();document.body.appendChild(b);
  });
})();
