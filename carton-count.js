(function(){
'use strict';
const KEY='longjing.carton-count.v1';
const clean=v=>String(v??'').trim();
const code=v=>clean(v).toUpperCase();
function normalize(p){
  const dims=Array.isArray(p.dims)&&p.dims.length===3&&p.dims.every(v=>Number.isFinite(Number(v))&&Number(v)>0)?p.dims.map(Number):[];
  return {sku:clean(p.sku),kind:clean(p.kind),dims,product:clean(p.product)};
}
function identity(p){const d=[...p.dims].sort((a,b)=>b-a).join('×');return JSON.stringify([code(p.sku),p.kind,d]);}
function fmtDims(p){return p.dims.length===3?p.dims.join(' × ')+' cm':'尺寸未提供';}
function addItem(list,p,n,note){
  p=normalize(p);
  if(!p.sku&&!p.dims.length)throw Error('缺少纸箱编号或尺寸，无法统计。');
  if(!Number.isSafeInteger(n)||n<1||n>9999999)throw Error('请输入 1–9999999 的整数数量。');
  const id=identity(p), old=list.find(x=>x.id===id);
  if(old){
    if(old.qty+n>9999999)throw Error('累计数量超过上限。');
    return list.map(x=>x===old?{...x,qty:x.qty+n,products:[...new Set([...x.products,p.product].filter(Boolean))],note:[...new Set([x.note,clean(note)].filter(Boolean))].join('；')}:x);
  }
  return [...list,{...p,id,qty:n,products:[p.product].filter(Boolean),note:clean(note)}];
}
const xml=v=>String(v??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
function zip(files){
  const enc=new TextEncoder(),parts=[],central=[];
  let offset=0,centralSize=0;
  function crc32(bytes){let crc=0xffffffff;for(const b of bytes){crc^=b;for(let k=0;k<8;k++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return (crc^0xffffffff)>>>0;}
  function buf(size){const bytes=new Uint8Array(size),v=new DataView(bytes.buffer);return {bytes,u16:(o,n)=>v.setUint16(o,n,true),u32:(o,n)=>v.setUint32(o,n,true)};}
  for(const [path,content] of Object.entries(files)){
    const name=enc.encode(path),data=enc.encode(content),crc=crc32(data);
    const l=buf(30);l.u32(0,0x04034b50);l.u16(4,20);l.u16(6,0x800);l.u16(12,0x21);l.u32(14,crc);l.u32(18,data.length);l.u32(22,data.length);l.u16(26,name.length);
    parts.push(l.bytes,name,data);
    const c=buf(46);c.u32(0,0x02014b50);c.u16(4,20);c.u16(6,20);c.u16(8,0x800);c.u16(14,0x21);c.u32(16,crc);c.u32(20,data.length);c.u32(24,data.length);c.u16(28,name.length);c.u32(42,offset);central.push(c.bytes,name);centralSize+=46+name.length;offset+=30+name.length+data.length;
  }
  const end=buf(22);end.u32(0,0x06054b50);end.u16(8,Object.keys(files).length);end.u16(10,Object.keys(files).length);end.u32(12,centralSize);end.u32(16,offset);
  return new Blob([...parts,...central,end.bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
function workbook(items){
  const rows=[['纸箱编号','包装类型','长(cm)','宽(cm)','高(cm)','盘点数量（个）','关联产品','备注'],...items.map(p=>[p.sku,p.kind||'未标注',p.dims[0]??'',p.dims[1]??'',p.dims[2]??'',p.qty,p.products.join('；'),p.note]),['合计','','','','',items.reduce((n,p)=>n+p.qty,0),'','']];
  const cell=(v,r,c)=>{const ref=String.fromCharCode(65+c)+r;const style=r===1?' s="1"':'';return typeof v==='number'?'<c r="'+ref+'"'+style+'><v>'+v+'</v></c>':'<c r="'+ref+'" t="inlineStr"'+style+'><is><t xml:space="preserve">'+xml(v)+'</t></is></c>';};
  const sheet='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="2" width="20" customWidth="1"/><col min="3" max="6" width="16" customWidth="1"/><col min="7" max="8" width="46" customWidth="1"/></cols><sheetData>'+rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((v,j)=>cell(v,i+1,j)).join('')+'</row>').join('')+'</sheetData><autoFilter ref="A1:H'+(rows.length-1)+'"/></worksheet>';
  return zip({
    '[Content_Types].xml':'<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
    '_rels/.rels':'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml':'<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="纸箱盘点统计" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels':'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
    'xl/styles.xml':'<?xml version="1.0" encoding="UTF-8"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF333173"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
    'xl/worksheets/sheet1.xml':sheet
  });
}
if(typeof module!=='undefined'&&module.exports){module.exports={normalize,identity,addItem,workbook};return;}
if(!document.querySelector('.page-size,.page-carton'))return;
const $=s=>document.querySelector(s);
function el(tag,cls,text){const x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;return x;}
function button(label,cls,fn){const b=el('button',cls,label);b.type='button';b.addEventListener('click',fn);return b;}
let list=[], storageFailed=false, volatile=false;
function load(){if(volatile)return list;try{const raw=JSON.parse(localStorage.getItem(KEY)||'[]');if(!Array.isArray(raw))throw Error();list=raw.filter(x=>x&&typeof x.id==='string'&&Array.isArray(x.dims)&&Array.isArray(x.products)&&Number.isSafeInteger(x.qty)&&x.qty>0);storageFailed=false;}catch{storageFailed=true;}return list;}
function save(next){try{localStorage.setItem(KEY,JSON.stringify(next));storageFailed=false;volatile=false;}catch{storageFailed=true;volatile=true;}list=next;refresh();}
load();
const style=el('style');style.textContent=`
.lj-count-entry,.lj-count-add,.lj-count-action{font:inherit;cursor:pointer;border:1px solid var(--tone-1,#333173);border-radius:999px;padding:10px 15px;color:var(--tone-1,#333173);background:#fff;font-weight:700;white-space:nowrap}
.lj-count-entry,.lj-count-add{background:var(--tone-1,#333173);color:#fff}
.lj-count-add{display:block;margin:14px 0 0;width:100%;min-height:44px}
.lj-count-entry:focus-visible,.lj-count-add:focus-visible,.lj-count-action:focus-visible{outline:3px solid var(--tone-2,#7094c0);outline-offset:2px}
.lj-count-dialog{position:fixed;inset:0;margin:auto;max-width:none;width:min(720px,calc(100% - 24px));max-height:calc(100dvh - 28px);box-sizing:border-box;padding:24px;border:0;border-radius:22px;color:#263747;background:#fff;box-shadow:0 20px 70px #10182840;overflow:auto;font-size:15px}
.lj-count-dialog::backdrop{background:#17223470;backdrop-filter:blur(4px)}
.lj-count-dialog h2,.lj-count-dialog h3{margin:0;color:var(--tone-1,#333173)}
.lj-count-dialog h2{font-size:23px}.lj-count-dialog h3{font-size:17px}
.lj-count-top,.lj-count-summary,.lj-count-actions,.lj-count-row-top{display:flex;align-items:center;gap:10px;justify-content:space-between;flex-wrap:wrap}
.lj-count-close{font-size:22px;line-height:1;background:#f3f4f7;border:0;border-radius:50%;width:38px;height:38px;cursor:pointer}
.lj-count-info{color:#637080;font-size:13px;line-height:1.6;margin:10px 0}.lj-count-summary{padding:14px;border-radius:14px;background:#f4f6f8;margin:16px 0;color:var(--tone-1,#333173);font-weight:700}
.lj-count-row{padding:14px 0;border-bottom:1px solid #e6e8eb}.lj-count-row .lj-count-info{margin:4px 0}
.lj-count-fields{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:16px 0}.lj-count-field{display:flex;min-width:0;flex-direction:column;gap:6px;font-size:14px;font-weight:600}
.lj-count-field input{box-sizing:border-box;width:100%;min-width:0;min-height:44px;padding:10px;border:1px solid #cfd6dc;border-radius:9px;font:inherit;background:#fff;color:#263747}
.lj-count-actions{justify-content:flex-end;margin-top:16px}.lj-count-danger{color:#a43f4d;border-color:#e3a4ab}.lj-count-action:disabled{opacity:.45;cursor:not-allowed}.lj-count-msg{min-height:18px;font-size:13px;color:#a43f4d;margin-top:10px}
.lj-count-row-controls{margin-top:8px;display:grid;grid-template-columns:104px minmax(0,1fr) auto auto;gap:8px;align-items:end}
.lj-count-toast{position:fixed;z-index:10000;bottom:24px;left:50%;transform:translateX(-50%);background:#263747;color:#fff;border-radius:20px;padding:12px 18px;max-width:90vw;box-shadow:0 8px 20px #0003;text-align:center;font-size:14px;pointer-events:none}.lj-count-toast:empty{display:none}
@media(max-width:560px){.lj-count-dialog{padding:16px;border-radius:16px}.lj-count-row-controls{grid-template-columns:1fr 1fr}.lj-count-row-controls .lj-count-field:nth-child(2){grid-column:span 1}.lj-count-fields{grid-template-columns:1fr}.lj-count-entry{margin:4px 0}.lj-count-dialog input{font-size:16px}}
`;document.head.append(style);
const entry=button('纸箱统计（0）','lj-count-entry',openList);
const mount=$('.manage-actions')||$('.model-results-section .results-head')||$('.results-head');
if(mount)mount.append(entry);
const dlg=el('dialog','lj-count-dialog');dlg.setAttribute('aria-labelledby','lj-count-title');document.body.append(dlg);
const toast=el('div','lj-count-toast');toast.setAttribute('role','status');document.body.append(toast);let timer=0;
function announce(msg){toast.textContent=msg;clearTimeout(timer);timer=setTimeout(()=>toast.textContent='',2300);}
function refresh(){entry.textContent='纸箱统计（'+list.length+'）';}
refresh();window.addEventListener('storage',e=>{if(e.key===KEY){load();refresh();}});
function frame(title){dlg.replaceChildren();const top=el('div','lj-count-top'),h=el('h2','',title);h.id='lj-count-title';top.append(h,button('×','lj-count-close',()=>dlg.close()));dlg.append(top);if(!dlg.open)dlg.showModal();}
function field(label,type,value,placeholder){const wrap=el('label','lj-count-field',label),input=el('input');input.type=type;input.value=value??'';input.placeholder=placeholder||'';if(type==='number'){input.min='1';input.max='9999999';input.step='1';input.inputMode='numeric';}else input.maxLength=300;wrap.append(input);return [wrap,input];}
function status(){return storageFailed?'本机存储异常，当前记录可能仅保留在此页面，请及时导出。':'本机自动保存；不同设备的清单不会自动同步。';}
function openAdd(p){
  load();p=normalize(p);frame('添加纸箱统计');
  dlg.append(el('h3','',p.sku||'无纸箱编号'),el('div','lj-count-info',[p.kind,fmtDims(p),p.product].filter(Boolean).join(' · ')));
  const old=list.find(x=>x.id===identity(p));if(old)dlg.append(el('div','lj-count-summary','已登记 '+old.qty+' 个，本次数量将累加'));
  const f=el('form'),fields=el('div','lj-count-fields');
  const [qtyField,qty]=field('本次盘点数量（个）','number','','输入数量'),[noteField,note]=field('备注（可选）','text','','如库位、拆包');qty.required=true;
  fields.append(qtyField,noteField);f.append(fields);
  const msg=el('div','lj-count-msg');msg.setAttribute('role','alert');f.append(msg);
  const actions=el('div','lj-count-actions'),submit=el('button','lj-count-entry','确认添加');submit.type='submit';actions.append(button('取消','lj-count-action',()=>dlg.close()),submit);f.append(actions);dlg.append(f);
  f.addEventListener('submit',e=>{e.preventDefault();try{load();save(addItem(list,p,Number(qty.value),note.value));dlg.close();announce(storageFailed?'已添加，无法自动保存，请及时导出':'已添加 '+qty.value+' 个 · 共 '+list.length+' 种纸箱');}catch(e){msg.textContent=e.message;}});
  qty.focus();
}
function openList(){
  load();frame('纸箱统计清单');
  const total=list.reduce((n,p)=>n+p.qty,0);
  dlg.append(el('div','lj-count-summary','已统计 '+list.length+' 种规格 / '+total+' 个纸箱'),el('div','lj-count-info',status()));
  const msg=el('div','lj-count-msg');msg.setAttribute('role','alert');
  if(!list.length)dlg.append(el('p','lj-count-info','搜索纸箱后，点击结果上的“＋ 添加统计”开始盘点。'));
  for(const p of list){
    const row=el('div','lj-count-row'),top=el('div','lj-count-row-top');
    top.append(el('h3','',p.sku||'无纸箱编号'),el('strong','',fmtDims(p)));row.append(top,el('div','lj-count-info',[p.kind||'未标注',p.products.join('；')].filter(Boolean).join(' · ')));
    const controls=el('div','lj-count-row-controls');
    const [qtyField,qty]=field('数量','number',p.qty),[noteField,note]=field('备注','text',p.note);
    controls.append(qtyField,noteField,button('保存','lj-count-action',()=>{const n=Number(qty.value);if(!qty.value||!Number.isSafeInteger(n)||n<1||n>9999999){msg.textContent='请输入有效的正整数数量。';return;}load();if(!list.some(x=>x.id===p.id)){openList();return;}save(list.map(x=>x.id===p.id?{...x,qty:n,note:clean(note.value)}:x));openList();}),button('删除','lj-count-action lj-count-danger',()=>{if(confirm('删除这条统计记录？')){load();save(list.filter(x=>x.id!==p.id));openList();}}));
    row.append(controls);dlg.append(row);
  }
  dlg.append(msg);
  const actions=el('div','lj-count-actions'),clear=button('清空清单','lj-count-action lj-count-danger',()=>{if(confirm('确认清空当前全部纸箱统计？')){save([]);openList();}}),download=button('下载 Excel','lj-count-entry',()=>{
    load();if(!list.length){openList();return;}
    const url=URL.createObjectURL(workbook(list)),a=el('a');a.href=url;const d=new Date(),date=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');a.download='龙京科技_纸箱盘点_'+date+'.xlsx';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
  });clear.disabled=download.disabled=!list.length;actions.append(clear,download);dlg.append(actions);
}
window.LongjingCount={attach(panel,items){
  panel.querySelectorAll('.result-card,.model-result-card').forEach((card,i)=>{
    if(!items[i]||card.querySelector('.lj-count-add'))return;
    const b=button('＋ 添加统计','lj-count-add',()=>openAdd(items[i]));b.dataset.countAction='1';card.append(b);
  });
}};
})();
