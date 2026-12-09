(()=>{
  const reduce=window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const activated=new WeakMap();
  function attach(grid){
    if(activated.has(grid)||!grid.children.length)return;
    const state={timer:0,active:null,userMoved:false};activated.set(grid,state);
    const cards=[...grid.children];
    const update=()=>{
      const box=grid.getBoundingClientRect(),center=box.left+box.width/2;
      let closest=null,min=Infinity;
      cards.forEach(card=>{
        const r=card.getBoundingClientRect(),dist=Math.abs(r.left+r.width/2-center),ratio=Math.min(1,dist/Math.max(1,box.width*.72));
        card.style.setProperty('--card-scale',(1-ratio*.085).toFixed(3));
        card.style.setProperty('--card-opacity',(1-ratio*.30).toFixed(3));
        card.style.setProperty('--card-blur',(ratio*1.2).toFixed(2)+'px');
        if(dist<min){min=dist;closest=card;}
      });
      return closest;
    };
    grid.addEventListener('scroll',()=>{
      state.userMoved=true;
      cards.forEach(c=>c.classList.remove('is-settled'));
      update();clearTimeout(state.timer);
      state.timer=setTimeout(()=>{
        const card=update();
        if(card){card.classList.add('is-settled');if(state.active!==card&&state.userMoved&&!reduce?.matches&&typeof navigator.vibrate==='function')navigator.vibrate(10);state.active=card;}
        state.userMoved=false;
      },170);
    },{passive:true});
    grid.addEventListener('pointerdown',()=>{state.userMoved=true;},{passive:true});
    update();
  }
  function scan(root=document){root.querySelectorAll('.cards,.model-result-grid').forEach(attach);}
  scan();new MutationObserver(()=>scan()).observe(document.body,{childList:true,subtree:true});
  if(reduce)reduce.addEventListener?.('change',()=>document.querySelectorAll('.is-settled').forEach(c=>c.classList.remove('is-settled')));
})();
