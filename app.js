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
const manageModal=$('#manage-modal');
let editingId=null;

function refreshCounts(){
  $('#record-count').textContent=products.length;
  $('#footer-count').textContent=products.length;
}
function openAddModal(record=null){
  editingId=record?.id||null;
  addForm.reset();
  $('#modal-title').textContent=record?'编辑包装尺寸':'添加包装尺寸';
  $('#modal-error').classList.add('hidden');
  addModal.classList.remove('hidden');
  document.body.classList.add('modal-open');
  if(record){addForm.elements.product.value=record.product||'';addForm.elements.sku.value=record.sku||'';addForm.elements.kind.value=record.kind||'内盒';addForm.elements.length.value=record.dims[0];addForm.elements.width.value=record.dims[1];addForm.elements.height.value=record.dims[2];addForm.elements.pack.value=record.pack||'';}
  addForm.elements.product.focus();
}
function closeAddModal(){
  addModal.classList.add('hidden');
  document.body.classList.remove('modal-open');
  editingId=null;
}


function openManageModal(){renderManageList();manageModal.classList.remove('hidden');document.body.classList.add('modal-open');}
function closeManageModal(){manageModal.classList.add('hidden');document.body.classList.remove('modal-open');}
function saveCustom(next){try{localStorage.setItem(STORAGE_KEY,JSON.stringify(next));}catch{throw Error('保存失败：请检查浏览器存储空间或隐私设置。');}customProducts=next;products=[...baseProducts,...customProducts];refreshCounts();if(hasSearched)matchProducts();}
function renderManageList(){
  const list=$('#manage-list');
  $('#manage-error').classList.add('hidden');
  if(!customProducts.length){list.innerHTML='<div class="manage-empty">还没有本机新增的尺寸记录。你可以添加记录，或导入 CSV 文件。</div>';return;}
  list.innerHTML=customProducts.map(p=>`<article class="manage-row"><div class="manage-info"><strong>${escapeHtml(p.product)}</strong><span>${escapeHtml(p.sku||'无纸箱编号')} · ${escapeHtml(p.kind)} · ${p.dims.map(escapeHtml).join(' × ')} cm</span></div><div class="manage-row-actions"><button type="button" data-edit="${escapeHtml(p.id)}">编辑</button><button type="button" data-delete="${escapeHtml(p.id)}">删除</button></div></article>`).join('');
  list.querySelectorAll('[data-edit]').forEach(b=>b.addEventListener('click',()=>{const record=customProducts.find(p=>p.id===b.dataset.edit);closeManageModal();openAddModal(record);}));
  list.querySelectorAll('[data-delete]').forEach(b=>b.addEventListener('click',()=>{const record=customProducts.find(p=>p.id===b.dataset.delete);if(!record||!confirm(`确定删除“${record.product}”这条尺寸吗？`))return;try{saveCustom(customProducts.filter(p=>p.id!==record.id));renderManageList();}catch(e){showManageError(e.message);}}));
}
function showManageError(message){const e=$('#manage-error');e.textContent=message;e.classList.remove('hidden');}
function csvCell(value){return `"${String(value??'').replace(/"/g,'""')}"`;}
function exportCsv(){const rows=[['产品名称','纸箱编号','包装类型','长(cm)','宽(cm)','高(cm)','每箱装数','数据来源'],...products.map(p=>[p.product,p.sku,p.kind,...p.dims,p.pack||'',p.custom?'本机自定义':'原始尺寸库'])];const csv='\ufeff'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='龙京科技包装尺寸备份.csv';a.click();URL.revokeObjectURL(url);}
function parseCsv(text){const rows=[];let row=[],cell='',quoted=false;for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'&&text[i+1]==='"'){cell+='"';i++;}else if(c==='"')quoted=false;else cell+=c;}else if(c==='"')quoted=true;else if(c===','){row.push(cell);cell='';}else if(c==='\n'){row.push(cell.replace(/\r$/,''));rows.push(row);row=[];cell='';}else cell+=c;}if(cell||row.length){row.push(cell.replace(/\r$/,''));rows.push(row);}return rows.filter(r=>r.some(x=>x.trim()));}
function normalizeHeader(value){return String(value||'').toLowerCase().replace(/[\s_（）()]/g,'');}
async function importCsv(file){try{const rows=parseCsv((await file.text()).replace(/^\ufeff/,''));if(rows.length<2)throw Error('CSV 文件没有可导入的数据行。');const headers=rows[0].map(normalizeHeader);const find=names=>headers.findIndex(h=>names.includes(h));const ix={product:find(['产品名称','产品','品名','product']),sku:find(['sku','sku/产品编号','产品编号']),kind:find(['包装类型','类型','kind']),l:find(['长(cm)','长','length','length(cm)']),w:find(['宽(cm)','宽','width','width(cm)']),h:find(['高(cm)','高','height','height(cm)']),pack:find(['每箱装数','装数','pack'])};if([ix.product,ix.l,ix.w,ix.h].some(i=>i<0))throw Error('表头至少需要：产品名称、长、宽、高。可先导出 CSV 查看格式。');let added=0;const items=[];for(const r of rows.slice(1)){const product=(r[ix.product]||'').trim(),dims=[ix.l,ix.w,ix.h].map(i=>Number(String(r[i]||'').trim()));if(!product||dims.some(n=>!Number.isFinite(n)||n<=0))continue;const packVal=ix.pack>=0?Number(r[ix.pack]):NaN;items.push({id:`import-${Date.now()}-${added}-${Math.random().toString(36).slice(2,6)}`,sku:ix.sku>=0?(r[ix.sku]||'').trim():'',product,dims,kind:ix.kind>=0&&r[ix.kind]?r[ix.kind].trim():'内盒',period:'CSV导入',pack:Number.isInteger(packVal)&&packVal>0?packVal:null,custom:true});added++;}if(!items.length)throw Error('没有有效记录。请检查产品名称和长宽高均为正数。');saveCustom([...customProducts,...items]);renderManageList();$('#manage-list').scrollTop=$('#manage-list').scrollHeight;}catch(e){showManageError(e.message||'导入失败，请检查 CSV 文件格式。');}finally{$('#import-csv').value='';}}
$('#export-csv').addEventListener('click',exportCsv);
$('#import-csv').addEventListener('change',e=>{const file=e.target.files?.[0];if(file)importCsv(file);});
manageModal.addEventListener('click',e=>{if(e.target===manageModal)closeManageModal();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!manageModal.classList.contains('hidden'))closeManageModal();});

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
      return {...p,score,pct,axisDiff:d.map((x,i)=>x-target[i])};
    }).sort((a,b)=>a.score-b.score);
  latest=ranked;
  $('#result-title').innerHTML='匹配结果 <span>TOP 5</span>';
  $('#result-sub').textContent=`针对 ${[$('#length').value,$('#width').value,$('#height').value].join(' × ')} cm 找到的相近包装`;
  $('#result-tools').classList.remove('hidden');
  $('#footnote').classList.remove('hidden');
  renderResults();
  if(latest.length)window.LongjingFeedback?.success(form.querySelector('button[type="submit"]'));
}

function renderResults(){
  const q=filterInput.value.trim().toLowerCase();
  const seen=new Set();
  const items=latest.filter(p=>!q||`${p.product} ${p.sku}`.toLowerCase().includes(q)).filter(p=>{const key=[...p.dims].map(Number).sort((a,b)=>b-a).join('x');if(seen.has(key))return false;seen.add(key);return true;}).slice(0,5);
  if(!items.length){panel.innerHTML='<div class="no-results">没有找到匹配项，试试清除产品筛选或更换尺寸。</div>';return;}
  panel.innerHTML=`<div class="cards">${items.map((p,i)=>{
    const label=p.pct<8?'高度接近':p.pct<18?'较为接近':'可供参考';
    return `<article class="result-card rank-${i+1}"><div class="card-top"><div class="rank">${String(i+1).padStart(2,'0')}</div><span class="type-pill">${escapeHtml(p.kind)}</span><span class="match-pill">✓ ${label}</span></div><h3>${escapeHtml(p.product)}</h3><div class="sku-line">${p.sku?`<span>纸箱编号 ${escapeHtml(p.sku)}</span>`:''}<span>${escapeHtml(p.period)}</span></div><div class="dimension-box"><div class="dimension-label">${escapeHtml(p.boxSpec||'包装尺寸')} <small>CM</small></div><div class="dimension-value">${p.dims.map(escapeHtml).join(' <span>×</span> ')}</div><div class="bar"><i style="width:${Math.max(8,100-p.pct*2)}%"></i></div></div><div class="axis-differences"><small>旋转对齐后比较（包装 − 输入）</small>${p.axisDiff.map((delta,j)=>'<span class="'+(delta<0?'axis-smaller':'')+'">'+['长边','中边','短边'][j]+'：'+(Math.abs(delta)<0.00001?'相同':(delta<0?'偏小 ':'偏大 ')+Number(Math.abs(delta).toFixed(2))+' cm')+'</span>').join('')}</div><div class="card-bottom"><span>尺寸差异</span><strong>${p.score.toFixed(1)} <small>cm</small></strong><span class="percent">约 ${p.pct.toFixed(1)}%</span></div>${p.pack?`<div class="pack-note">每箱约 <b>${escapeHtml(p.pack)}</b> 套 / 个</div>`:''}${p.price!=null?`<div class="pack-note">纸箱单价 <b>¥${escapeHtml(Number(p.price).toFixed(2))}</b> / 个</div>`:''}</article>`;
  }).join('')}</div>`;
  window.LongjingCount?.attach(panel,items);
}

form.addEventListener('submit',e=>{e.preventDefault();filterInput.value='';matchProducts();if(latest.length)document.querySelector('.results-section')?.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});});
filterInput.addEventListener('input',renderResults);
kindInput.addEventListener('change',()=>{if(hasSearched)matchProducts();});
$('#reset').addEventListener('click',()=>{form.reset();filterInput.value='';latest=[];hasSearched=false;$('#result-tools').classList.add('hidden');$('#footnote').classList.add('hidden');$('#result-title').innerHTML='快速开始 <span>HOW IT WORKS</span>';$('#result-sub').textContent='填写一个近似尺寸，系统会自动筛选最相似的包装记录';panel.innerHTML='<div class="empty-state"><div class="empty-icon">▣</div><div class="empty-title">包装数据已准备就绪</div><div class="empty-desc">数据库包含内盒与外箱尺寸。输入目标尺寸后，这里会展示最接近的五项记录。</div><div class="steps"><span>①　输入尺寸</span><i></i><span>②　自动比对</span><i></i><span>③　查看前五名</span></div></div>';});
$('#open-add').addEventListener('click',()=>openAddModal());
$('#open-manage').addEventListener('click',openManageModal);
$('#close-manage').addEventListener('click',closeManageModal);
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
  const record={id:editingId||`custom-${Date.now()}-${Math.random().toString(36).slice(2,8)}`,sku,product,dims,kind:String(f.get('kind')),period:editingId?'自定义编辑':'自定义添加',pack,custom:true};
  const next=editingId?customProducts.map(p=>p.id===editingId?record:p):[...customProducts,record];
  try{localStorage.setItem(STORAGE_KEY,JSON.stringify(next));}
  catch{error.textContent='浏览器暂时无法保存记录，请检查存储空间或隐私设置后再试。';error.classList.remove('hidden');return;}
  customProducts=next;
  products=[...baseProducts,...customProducts];
  refreshCounts();
  addForm.reset();closeAddModal();renderManageList();
  if(hasSearched)matchProducts();
});
fetch('products.json?rev=2').then(r=>{if(!r.ok)throw Error('数据文件加载失败');return r.json();}).then(data=>{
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
