let products=[];
let baseProducts=[];
let customProducts=[];
let latest=[];
let hasSearched=false;
const STORAGE_KEY='longjing.packaging-custom.v1';
const $=s=>document.querySelector(s);
const escapeHtml=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const form=$('#search-form');
const panel=$('#results');
const kindInput=$('#kind');
const filterInput=$('#filter');
const addModal=$('#add-modal');
const addForm=$('#add-form');

function refreshCounts(){
  $('#record-count').textContent=products.length;
  $('#footer-count').textContent=products.length;
}
function openAddModal(){
  $('#modal-error').classList.add('hidden');
  addModal.classList.remove('hidden');
  document.body.classList.add('modal-open');
  addForm.elements.product.focus();
}
function closeAddModal(){
  addModal.classList.add('hidden');
  document.body.classList.remove('modal-open');
}

function matchProducts(){
  const target=[$('#length').value,$('#width').value,$('#height').value].map(Number).sort((a,b)=>b-a);
  if(target.some(x=>!Number.isFinite(x)||x<=0)) return;
  hasSearched=true;
  const selectedKind=kindInput.value;
  const ranked=products.filter(p=>selectedKind==='全部包装'||p.kind===selectedKind)
    .map(p=>{
      const d=[...p.dims].sort((a,b)=>b-a);
      const diff=d.map((x,i)=>Math.abs(x-target[i]));
      const score=Math.hypot(...diff);
      const pct=score/Math.hypot(...target)*100;
      return {...p,score,pct};
    }).sort((a,b)=>a.score-b.score);
  const seen=new Set();
  latest=ranked.filter(p=>{const key=p.sku||p.product;if(seen.has(key))return false;seen.add(key);return true;});
  $('#result-title').innerHTML='匹配结果 <span>TOP 5</span>';
  $('#result-sub').textContent=`针对 ${[$('#length').value,$('#width').value,$('#height').value].join(' × ')} cm 找到的相近包装`;
  $('#result-tools').classList.remove('hidden');
  $('#footnote').classList.remove('hidden');
  renderResults();
}

function renderResults(){
  const q=filterInput.value.trim().toLowerCase();
  const items=latest.filter(p=>!q||`${p.product} ${p.sku}`.toLowerCase().includes(q)).slice(0,5);
  if(!items.length){panel.innerHTML='<div class="no-results">没有找到匹配项，试试清除产品筛选或更换尺寸。</div>';return;}
  panel.innerHTML=`<div class="cards">${items.map((p,i)=>{
    const label=p.pct<8?'高度接近':p.pct<18?'较为接近':'可供参考';
    return `<article class="result-card rank-${i+1}"><div class="card-top"><div class="rank">${String(i+1).padStart(2,'0')}</div><span class="type-pill">${escapeHtml(p.kind)}</span><span class="match-pill">✓ ${label}</span></div><h3>${escapeHtml(p.product)}</h3><div class="sku-line">${p.sku?`<span>SKU ${escapeHtml(p.sku)}</span>`:''}<span>${escapeHtml(p.period)}</span></div><div class="dimension-box"><div class="dimension-label">包装尺寸 <small>CM</small></div><div class="dimension-value">${p.dims.map(escapeHtml).join(' <span>×</span> ')}</div><div class="bar"><i style="width:${Math.max(8,100-p.pct*2)}%"></i></div></div><div class="card-bottom"><span>尺寸差异</span><strong>${p.score.toFixed(1)} <small>cm</small></strong><span class="percent">约 ${p.pct.toFixed(1)}%</span></div>${p.pack?`<div class="pack-note">每箱约 <b>${escapeHtml(p.pack)}</b> 套 / 个</div>`:''}</article>`;
  }).join('')}</div>`;
}

form.addEventListener('submit',e=>{e.preventDefault();matchProducts();});
filterInput.addEventListener('input',renderResults);
kindInput.addEventListener('change',()=>{if(hasSearched)matchProducts();});
$('#reset').addEventListener('click',()=>{form.reset();filterInput.value='';latest=[];hasSearched=false;$('#result-tools').classList.add('hidden');$('#footnote').classList.add('hidden');$('#result-title').innerHTML='快速开始 <span>HOW IT WORKS</span>';$('#result-sub').textContent='填写一个近似尺寸，系统会自动筛选最相似的包装记录';panel.innerHTML='<div class="empty-state"><div class="empty-icon">▣</div><div class="empty-title">包装数据已准备就绪</div><div class="empty-desc">数据库包含内盒与外箱尺寸。输入目标尺寸后，这里会展示最接近的五项记录。</div><div class="steps"><span>①　输入尺寸</span><i></i><span>②　自动比对</span><i></i><span>③　查看前五名</span></div></div>';});
$('#open-add').addEventListener('click',openAddModal);
$('#close-add').addEventListener('click',closeAddModal);
$('#cancel-add').addEventListener('click',closeAddModal);
addModal.addEventListener('click',e=>{if(e.target===addModal)closeAddModal();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!addModal.classList.contains('hidden'))closeAddModal();});
addForm.addEventListener('submit',e=>{
  e.preventDefault();
  const f=new FormData(addForm);
  const product=String(f.get('product')||'').trim();
  const sku=String(f.get('sku')||'').trim();
  const dims=['length','width','height'].map(k=>Number(f.get(k)));
  const pack=f.get('pack')?Number(f.get('pack')):null;
  const error=$('#modal-error');
  if(!product||dims.some(x=>!Number.isFinite(x)||x<=0)||(pack!==null&&(!Number.isInteger(pack)||pack<1))){error.textContent='请填写产品名称和有效尺寸；每箱装数须为正整数。';error.classList.remove('hidden');return;}
  const record={id:`custom-${Date.now()}-${Math.random().toString(36).slice(2,8)}`,sku,product,dims,kind:String(f.get('kind')),period:'自定义添加',pack,custom:true};
  const next=[...customProducts,record];
  try{localStorage.setItem(STORAGE_KEY,JSON.stringify(next));}
  catch{error.textContent='浏览器暂时无法保存记录，请检查存储空间或隐私设置后再试。';error.classList.remove('hidden');return;}
  customProducts=next;
  products=[...baseProducts,...customProducts];
  refreshCounts();
  addForm.reset();closeAddModal();
  if(hasSearched)matchProducts();
});
fetch('products.json').then(r=>{if(!r.ok)throw Error('数据文件加载失败');return r.json();}).then(data=>{
  baseProducts=data;
  try{const saved=JSON.parse(localStorage.getItem(STORAGE_KEY)||'[]');if(Array.isArray(saved))customProducts=saved.filter(p=>p&&typeof p.product==='string'&&Array.isArray(p.dims)&&p.dims.length===3&&p.dims.every(x=>Number.isFinite(Number(x))&&Number(x)>0));}catch{customProducts=[];}
  products=[...baseProducts,...customProducts];refreshCounts();
}).catch(()=>{$('#record-count').textContent='0';$('#results').innerHTML='<div class="no-results">数据暂时无法加载，请刷新页面后再试。</div>';});

let installPrompt=null;
const installButton=$('#install-app');
const installModal=$('#install-modal');
if(window.matchMedia('(display-mode: standalone)').matches||navigator.standalone)installButton.classList.add('hidden');
function openInstallHelp(){installModal.classList.remove('hidden');document.body.classList.add('modal-open');}
function closeInstallHelp(){installModal.classList.add('hidden');document.body.classList.remove('modal-open');}
const ua=navigator.userAgent||'';
if(/iPhone|iPad|iPod/i.test(ua)){$('#install-instructions').textContent='在 Safari 中添加到主屏幕，即可像 App 一样启动。';$('#install-steps').innerHTML='<li>点 Safari 底部的“分享”按钮</li><li>向下找到“添加到主屏幕”</li><li>点“添加”，从桌面图标启动</li>';}
else if(/Android/i.test(ua)){$('#install-instructions').textContent='在手机浏览器菜单中安装应用。';$('#install-steps').innerHTML='<li>点浏览器右上角的菜单</li><li>选择“安装应用”或“添加到主屏幕”</li><li>确认后从手机桌面启动</li>';}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!installModal.classList.contains('hidden'))closeInstallHelp();});
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;installButton.classList.remove('hidden');});
window.addEventListener('appinstalled',()=>{installPrompt=null;installButton.classList.add('hidden');});
installButton.addEventListener('click',async()=>{
  if(!installPrompt){openInstallHelp();return;}
  installPrompt.prompt();
  await installPrompt.userChoice;
  installPrompt=null;
  installButton.classList.add('hidden');
});
$('#close-install').addEventListener('click',closeInstallHelp);
installModal.addEventListener('click',e=>{if(e.target===installModal)closeInstallHelp();});
if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('service-worker.js').catch(()=>{}));
