const $=s=>document.querySelector(s);
const escapeHtml=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const normalize=s=>String(s??'').toLocaleUpperCase().replace(/[^A-Z0-9\u4E00-\u9FFF]/g,'');
const input=$('#model-query');
const panel=$('#model-results');
const button=$('.model-search-button');
let records=[];
let hasLoaded=false;
function initialState(){
  $('#model-result-title').textContent='输入产品名称或 纸箱编号 开始查询';
  $('#model-result-sub').textContent='产品名称与 纸箱编号 相互关联，输入任意一方即可查找。';
  panel.innerHTML='<div class="empty-state"><div class="empty-icon">⌕</div><div class="empty-title">产品与纸箱编号查询</div><div class="empty-desc">输入产品名称可找 纸箱编号；输入 纸箱编号 可反查产品名称。</div></div>';
}
function search({feedback=false}={}){
  const raw=input.value.trim(), q=normalize(raw);
  if(!hasLoaded)return;
  if(!q){initialState();return;}
  const matches=records.filter(p=>normalize(p.product).includes(q)||normalize(p.sku).includes(q))
    .sort((a,b)=>{
      const rank=p=>[p.product,p.sku].some(v=>normalize(v)===q)?0:[p.product,p.sku].some(v=>normalize(v).startsWith(q))?1:2;
      return rank(a)-rank(b)||a.product.localeCompare(b.product,'zh-CN')||a.sku.localeCompare(b.sku,'zh-CN');
    });
  $('#model-result-title').textContent=matches.length?`找到 ${matches.length} 组对应关系`:'没有找到匹配项';
  $('#model-result-sub').textContent=matches.length?`产品名称或 纸箱编号 包含“${raw}”的记录。`:'试试输入更短的产品名称片段或 SKU 片段。';
  if(!matches.length){panel.innerHTML='<div class="no-results">没有找到匹配项，请检查输入内容或尝试更短的关键词。</div>';return;}
  panel.innerHTML=`<div class="model-result-grid">${matches.slice(0,80).map(p=>`<article class="model-result-card"><div class="model-card-label">产品名称</div><h3>${escapeHtml(p.product)}</h3><div class="model-code-row"><span class="model-card-label">纸箱编号</span><span class="model-code">${escapeHtml(p.sku)}</span></div></article>`).join('')}</div>${matches.length>80?'<p class="model-limit-note">当前显示前 80 条，请继续输入关键词缩小范围。</p>':''}`;
  window.LongjingCount?.attach(panel,matches.slice(0,80));
  if(feedback&&button)window.LongjingFeedback?.success(button);
}
$('#model-search-form').addEventListener('submit',e=>{e.preventDefault();search({feedback:true});});
input.addEventListener('input',()=>search());
$('#clear-search').addEventListener('click',()=>{input.value='';search();input.focus();});
fetch('carton-codes.json').then(r=>{if(!r.ok)throw Error();return r.json();}).then(data=>{records=Array.isArray(data)?data:[];hasLoaded=true;$('#record-count').textContent=records.length;search();}).catch(()=>{hasLoaded=true;$('#record-count').textContent='0';$('#model-result-title').textContent='数据加载失败';$('#model-result-sub').textContent='请刷新页面后重试。';panel.innerHTML='<div class="no-results">纸箱编号资料暂时无法加载，请稍后刷新页面。</div>';});
