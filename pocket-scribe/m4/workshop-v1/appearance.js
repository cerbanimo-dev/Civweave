(()=>{
 const root=document.documentElement,system=matchMedia('(prefers-color-scheme: dark)');
 const choice=document.createElement('select');
 choice.id='appearance';
 choice.setAttribute('aria-label','Appearance');
 for(const option of ['System','Light','Dark'])choice.add(new Option(option,option));
 choice.value=localStorage.getItem('kingdom-theme')||'System';
 function apply(){
  root.classList.toggle('night',choice.value==='Dark'||(choice.value==='System'&&system.matches));
  const meta=document.querySelector('meta[name=theme-color]');
  if(meta){meta.dataset.day ||= meta.content;meta.content=root.classList.contains('night')?'#101916':meta.dataset.day;}
 }
 choice.onchange=()=>{localStorage.setItem('kingdom-theme',choice.value);apply();};
 system.addEventListener('change',apply);
 apply();
 (document.querySelector('.kingdom-bridge-bar,.koh-companion-bar,body>header')||document.body).append(choice);
})();
