(()=>{
const form=document.querySelector('#search-form,#model-search-form,#accessory-search-form');
const panel=document.querySelector('#results,#model-results,#accessory-results');
if(!form||!panel)return;
const size=form.id==='search-form',key='longjing.history.'+form.id;
const fields=size?['length','width','height','kind']:[form.querySelector('input').id];
const history=document.createElement('div');history.className='recent-queries';form.after(history);
let entries=[];try{entries=JSON.parse(localStorage.getItem(key)||'[]');if(!Array.isArray(entries))entries=[];}catch{}
function save(){try{localStorage.setItem(key,JSON.stringify(entries));}catch{}}
function draw(){history.replaceChildren();if(!entries.length)return;const label=document.createElement('span');label.textContent='最近查询';history.append(label);
entries.forEach(values=>{if(!Array.isArray(values))return;const b=document.createElement('button');b.type='button';b.textContent=size?values.slice(0,3).join(' × ')+' cm · '+values[3]:values[0];b.onclick=()=>{fields.forEach((id,i)=>document.getElementById(id).value=values[i]||'');form.requestSubmit();};history.append(b);});
const clear=document.createElement('button');clear.type='button';clear.textContent='清空记录';clear.onclick=()=>{entries=[];save();draw();};history.append(clear);}
draw();form.addEventListener('submit',()=>{const v=fields.map(id=>document.getElementById(id).value.trim());if(!v[0]||(size&&v.slice(0,3).some(x=>!Number.isFinite(Number(x))||Number(x)<=0)))return;entries=[v,...entries.filter(x=>JSON.stringify(x)!==JSON.stringify(v))].slice(0,5);save();draw();});
const status=document.createElement('div');status.className='query-status';status.setAttribute('role','status');status.textContent='正在加载查询数据…';form.before(status);
const submit=form.querySelector('[type=submit]');submit.disabled=true;
const originalFetch=window.fetch.bind(window);
window.fetch=async(...args)=>{const url=String(args[0]);if(!/products.json|carton-codes.json|accessory-skus.json/.test(url))return originalFetch(...args);
try{const r=await originalFetch(...args);if(!r.ok)throw Error('load');await r.clone().json();status.textContent='';submit.disabled=false;return r;}
catch(e){status.textContent='数据加载失败，请检查网络后重试。';const retry=document.createElement('button');retry.type='button';retry.textContent='重试';retry.onclick=()=>location.reload();status.append(retry);throw e;}};
const toast=document.createElement('div');toast.className='copy-toast';toast.setAttribute('role','status');document.body.append(toast);let timer;
async function copy(text){try{if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(text);else{const t=document.createElement('textarea');t.value=text;document.body.append(t);t.select();const ok=document.execCommand('copy');t.remove();if(!ok)throw Error();}toast.textContent='已复制';}catch{toast.textContent='复制失败，请长按内容复制';}clearTimeout(timer);timer=setTimeout(()=>toast.textContent='',1800);}
function enhance(){panel.querySelectorAll('.model-code,.dimension-value,.sku-line span:first-child').forEach(el=>{if(el.dataset.copyReady||(!el.matches('.model-code,.dimension-value')&&!el.textContent.startsWith('纸箱编号')))return;el.dataset.copyReady='1';el.tabIndex=0;el.setAttribute('role','button');el.title='点击复制';const value=el.textContent.trim().replace(/^纸箱编号\s*/,'')+(el.matches('.dimension-value')?' cm':'');el.setAttribute('aria-label','复制 '+value);el.onclick=()=>copy(value);el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();copy(value);}};});
panel.querySelectorAll('.result-card,.model-result-card').forEach(card=>{if(card.querySelector('.copy-result'))return;const b=document.createElement('button');b.type='button';b.className='copy-result';b.textContent='复制结果';b.onclick=()=>copy(Array.from(card.children).filter(x=>x!==b&&!x.hasAttribute('data-count-action')).map(x=>x.innerText).join('\n'));card.append(b);});}
new MutationObserver(enhance).observe(panel,{childList:true,subtree:true});enhance();
})();