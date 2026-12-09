const $=s=>document.querySelector(s);
const escapeHtml=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const normalize=s=>String(s??'').toUpperCase().replace(/[^A-Z0-9\u4E00-\u9FFF]/g,'');
const input=$('#model-query');
const kind=$('#model-kind');
const panel=$('#model-results');
let records=[];
let hasLoaded=false;
function initialState(){
  $('#model-result-title').textContent='输入纸箱编号开始查询';
  $('#model-result-sub').textContent='输入完整编号可精确定位，输入片段可模糊筛选。';
  panel.innerHTML='<div class="empty-state"><div class="empty-icon">▦</div><div class="empty-title">纸箱型号查询</div><div class="empty-desc">查询结果会显示纸箱编号、产品名称、包装类型和对应尺寸。</div></div>';
}
function search(){
  const q=normalize(input.value);
  if(!hasLoaded){return;}
  if(!q){initialState();return;}
  const selected=kind.value;
  const matches=records.filter(p=>p.sku&&normalize(p.sku).includes(q)&&(selected==='全部包装'||p.kind===selected))
    .sort((a,b)=>{
      const aa=normalize(a.sku),bb=normalize(b.sku);
      const rank=x=>x===q?0:x.startsWith(q)?1:2;
      return rank(aa)-rank(bb)||aa.localeCompare(bb)||String(a.product).localeCompare(String(b.product),'zh-CN');
    });
  $('#model-result-title').textContent=matches.length?`找到 ${matches.length} 条相关尺寸`:'没有找到匹配的纸箱编号';
  $('#model-result-sub').textContent=matches.length?`编号包含“${input.value.trim()}”的包装记录，已按完全匹配和开头匹配优先排序。`:'试试减少输入字符，或切换包装类型。';
  if(!matches.length){panel.innerHTML='<div class="no-results">没有找到匹配项，请核对编号或尝试输入其中一段。</div>';return;}
  panel.innerHTML=`<div class="model-result-grid">${matches.slice(0,60).map(p=>`<article class="model-result-card"><div class="model-card-top"><span class="type-pill">${escapeHtml(p.kind)}</span><span class="model-code">${escapeHtml(p.sku)}</span></div><h3>${escapeHtml(p.product)}</h3><div class="dimension-box"><div class="dimension-label">包装尺寸 <small>CM</small></div><div class="dimension-value">${p.dims.map(escapeHtml).join(' <span>×</span> ')}</div></div>${p.pack?`<div class="model-pack">每箱装数　<b>${escapeHtml(p.pack)}</b></div>`:''}<div class="model-period">${escapeHtml(p.period||'')}</div></article>`).join('')}</div>${matches.length>60?'<p class="model-limit-note">当前显示前 60 条，请继续输入编号缩小范围。</p>':''}`;
}
$('#model-search-form').addEventListener('submit',e=>{e.preventDefault();search();});
input.addEventListener('input',search);
kind.addEventListener('change',search);
$('#clear-search').addEventListener('click',()=>{input.value='';kind.value='全部包装';search();input.focus();});
fetch('products.json').then(r=>{if(!r.ok)throw Error();return r.json();}).then(data=>{records=Array.isArray(data)?data:[];hasLoaded=true;$('#record-count').textContent=records.length;search();}).catch(()=>{hasLoaded=true;$('#record-count').textContent='0';$('#model-result-title').textContent='数据加载失败';$('#model-result-sub').textContent='请刷新页面后重试。';panel.innerHTML='<div class="no-results">纸箱资料暂时无法加载，请稍后刷新页面。</div>';});
