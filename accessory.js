const $=s=>document.querySelector(s);
const escapeHtml=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const normalize=s=>String(s??'').normalize('NFKC').toLocaleUpperCase().replace(/[^A-Z0-9\u4E00-\u9FFF]/g,'');
const input=$('#accessory-query'), panel=$('#accessory-results'), button=$('.model-search-button');
let records=[],loaded=false;
function initialState(){
  $('#accessory-result-title').textContent='输入配件名称或 SKU 开始查询';
  $('#accessory-result-sub').textContent='输入关键词后，会列出所有匹配项。';
  panel.innerHTML='<div class="empty-state"><div class="empty-icon">⌕</div><div class="empty-title">配件 SKU 查询</div><div class="empty-desc">支持按配件名称、SKU 或款名片段查找。</div></div>';
}
function search({feedback=false}={}){
  if(!loaded)return;
  const raw=input.value.trim(),q=normalize(raw);
  if(!q){initialState();return;}
  const matches=records.filter(p=>[p.sku,p.name,p.variant].some(v=>normalize(v).includes(q)))
    .sort((a,b)=>{
      const rank=p=>[p.sku,p.name,p.variant].some(v=>normalize(v)===q)?0:[p.sku,p.name,p.variant].some(v=>normalize(v).startsWith(q))?1:2;
      return rank(a)-rank(b)||a.name.localeCompare(b.name,'zh-CN')||a.sku.localeCompare(b.sku,'zh-CN');
    });
  $('#accessory-result-title').textContent=matches.length?`找到 ${matches.length} 条匹配记录`:'没有找到匹配项';
  $('#accessory-result-sub').textContent=matches.length?`SKU、品名或款名包含“${raw}”的记录。`:'试试输入更短的 SKU、品名或款名关键词。';
  if(!matches.length){panel.innerHTML='<div class="no-results">没有找到匹配项，请检查关键词或尝试输入其中一部分。</div>';return;}
  panel.innerHTML=`<div class="accessory-result-grid">${matches.map(p=>`<article class="model-result-card accessory-result-card"><div class="model-card-label">配件名称</div><h3>${escapeHtml(p.name)}</h3><div class="model-code-row"><span class="model-card-label">SKU</span><span class="model-code">${escapeHtml(p.sku)}</span></div>${p.variant?`<div class="accessory-variant"><span class="model-card-label">款名</span><span>${escapeHtml(p.variant)}</span></div>`:''}</article>`).join('')}</div>`;
  window.LongjingAccessoryCount?.attach(panel,matches);
  if(feedback)window.LongjingFeedback?.success(button);
}
$('#accessory-search-form').addEventListener('submit',e=>{e.preventDefault();search({feedback:true});});
input.addEventListener('input',()=>search());
$('#clear-search').addEventListener('click',()=>{input.value='';search();input.focus();});
fetch('accessory-skus.json?rev=15').then(r=>{if(!r.ok)throw Error('data unavailable');return r.json();}).then(data=>{records=Array.isArray(data)?data:[];loaded=true;$('#record-count').textContent=records.length;search();}).catch(()=>{loaded=true;$('#record-count').textContent='0';$('#accessory-result-title').textContent='数据加载失败';$('#accessory-result-sub').textContent='请刷新页面后重试。';panel.innerHTML='<div class="no-results">配件 SKU 资料暂时无法加载，请稍后刷新页面。</div>';});
