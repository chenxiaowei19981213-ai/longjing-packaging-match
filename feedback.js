(()=>{
  let audioContext;
  const reduced=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  function chime(){
    try{
      const Audio=window.AudioContext||window.webkitAudioContext;
      if(!Audio)return;
      audioContext??=new Audio();
      if(audioContext.state==='suspended')audioContext.resume().catch(()=>{});
      const osc=audioContext.createOscillator(),gain=audioContext.createGain(),now=audioContext.currentTime;
      osc.type='sine';osc.frequency.setValueAtTime(740,now);osc.frequency.exponentialRampToValueAtTime(990,now+.075);
      gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(.07,now+.012);gain.gain.exponentialRampToValueAtTime(.0001,now+.105);
      osc.connect(gain);gain.connect(audioContext.destination);osc.start(now);osc.stop(now+.11);
    }catch{}
  }
  function success(button){
    if(!button)return;
    button.classList.remove('is-success');void button.offsetWidth;button.classList.add('is-success');
    const original=button.dataset.originalLabel??button.textContent.trim();button.dataset.originalLabel=original;
    button.textContent='✓　完成';clearTimeout(button._successTimer);
    button._successTimer=setTimeout(()=>{button.textContent=original;button.classList.remove('is-success');},850);
    chime();
    if(!reduced()&&typeof navigator.vibrate==='function')navigator.vibrate(16);
  }
  window.LongjingFeedback={success};
})();
