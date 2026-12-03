import { setupPortfolioReturn } from './portfolio-return';

setupPortfolioReturn();
const toggle=document.querySelector<HTMLButtonElement>('.menu-toggle');
const menu=document.querySelector<HTMLElement>('#mobile-menu');
function setMenu(open:boolean){
  if(!toggle||!menu)return;
  toggle.setAttribute('aria-expanded',String(open));
  toggle.setAttribute('aria-label',open?'关闭导航菜单':'打开导航菜单');
  menu.classList.toggle('is-open',open);
  menu.inert=!open;
  document.body.classList.toggle('menu-open',open);
  document.dispatchEvent(new CustomEvent('site:menu-change',{detail:{open}}));
}
toggle?.addEventListener('click',()=>setMenu(toggle.getAttribute('aria-expanded')!=='true'));
menu?.querySelectorAll('a').forEach(link=>link.addEventListener('click',()=>setMenu(false)));
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'){
    if(toggle?.getAttribute('aria-expanded')==='true'){setMenu(false);toggle.focus()}
    document.querySelector<HTMLDetailsElement>('.language-menu')?.removeAttribute('open');
  }
  if(event.key!=='Tab'||toggle?.getAttribute('aria-expanded')!=='true'||!menu)return;
  const items=[toggle,...menu.querySelectorAll<HTMLElement>('a,button')];
  const first=items[0],last=items.at(-1);
  if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus()}
  else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus()}
});
window.matchMedia('(min-width:768px)').addEventListener('change',event=>{if(event.matches)setMenu(false)});
document.addEventListener('click',event=>{
  const language=document.querySelector<HTMLDetailsElement>('.language-menu');
  if(event.target instanceof Node&&!language?.contains(event.target))language?.removeAttribute('open');
});
const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
const reveals=document.querySelectorAll<HTMLElement>('[data-reveal]');
if(!motion.matches&&'IntersectionObserver' in window){
  const entrance=new IntersectionObserver(entries=>entries.forEach(entry=>{
    if(!entry.isIntersecting)return;
    const element=entry.target as HTMLElement;
    element.classList.add('is-visible');
    entrance.unobserve(element);
  }),{threshold:0,rootMargin:'-6% 0px -6% 0px'});
  reveals.forEach(element => {
    element.classList.add(element.dataset.reveal === 'card' ? 'js-card-reveal' : 'js-reveal');
    entrance.observe(element);
  });
  motion.addEventListener('change',event=>{
    if(!event.matches)return;
    entrance.disconnect();
    reveals.forEach(element=>element.classList.remove('js-reveal', 'js-card-reveal'));
  });
}
