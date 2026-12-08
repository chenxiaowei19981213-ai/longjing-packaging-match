const $ = id => document.getElementById(id);
let role, adminLogin = false, managing = false, products = [];
let scanTarget, scanControls, scanGeneration = 0;
const reader = new ZXingBrowser.BrowserMultiFormatReader();

async function api(path, body) {
  const options = {headers: {'X-SKU-App': '1'}, credentials: 'same-origin'};
  if (body !== undefined) {
    options.method = 'POST';
    options.body = body;
    if (!(body instanceof FormData)) {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }
  }
  const response = await fetch('/api/' + path, options);
  if (response.status === 401 && path !== 'login') {
    role = null;
    render();
  }
  if (!response.ok) throw new Error((await response.json()).error || '请求失败');
  return response.json();
}

function render() {
  $('gate').hidden = !!role;
  $('nav').hidden = !role;
  $('searchView').hidden = !role || managing;
  $('adminView').hidden = role !== 'admin' || !managing;
  $('mode').textContent = managing ? '产品查询' : 'SKU 管理';
  $('gateTitle').textContent = adminLogin ? '管理员登录' : '产品识别';
  $('gateHint').textContent = adminLogin ? '请输入管理员密码，进入 SKU 管理。' : '请输入访问密码，进入产品库。';
  $('adminMode').textContent = adminLogin ? '返回产品登录' : '管理员入口';
  if (role === 'admin' && managing) loadCatalog();
}

$('adminMode').onclick = () => {
  adminLogin = !adminLogin;
  $('login').reset();
  $('loginStatus').textContent = '';
  render();
  $('password').focus();
};
$('showPassword').onclick = () => {
  const reveal = $('password').type === 'password';
  $('password').type = reveal ? 'text' : 'password';
  $('showPassword').textContent = reveal ? '隐藏' : '显示';
};
$('login').onsubmit = async event => {
  event.preventDefault();
  try {
    ({role} = await api('login', {password: $('password').value, admin: adminLogin}));
    managing = adminLogin;
    $('login').reset();
    $('password').type = 'password';
    $('showPassword').textContent = '显示';
    $('loginStatus').textContent = '';
    render();
  } catch (error) { $('loginStatus').textContent = error.message; }
};
$('mode').onclick = async () => {
  if (role === 'admin') {
    managing = !managing;
    render();
  } else {
    await logout(true);
    $('password').focus();
  }
};
async function logout(admin) {
  await api('logout', {});
  role = null;
  managing = false;
  adminLogin = admin;
  $('results').replaceChildren();
  $('catalog').replaceChildren();
  $('search').reset();
  $('searchStatus').textContent = '';
  resetEditor();
  $('import').reset();
  $('importStatus').textContent = '';
  $('confirm').hidden = true;
  render();
}
$('logout').onclick = () => logout(false);

function element(tag, text, className) {
  const item = document.createElement(tag);
  if (text) item.textContent = text;
  if (className) item.className = className;
  return item;
}
function productInfo(product, heading) {
  const info = element('div');
  info.append(element(heading, product.name));
  if (product.sku) info.append(element('p', 'SKU  ' + product.sku));
  if (product.fnsku) info.append(element('p', 'FNSKU  ' + product.fnsku));
  if (!product.fnsku && product.fnskus?.length) info.append(element('p', 'FNSKU  ' + product.fnskus.join('、')));
  if (product.store) info.append(element('p', '店铺  ' + product.store));
  if (product.region) info.append(element('p', '售卖地区  ' + product.region));
  if (product.erp_sku) info.append(element('p', 'ERP SKU  ' + product.erp_sku));
  if (product.barcode) info.append(element('p', '条形码  ' + product.barcode));
  return info;
}

let queryVersion = 0;
async function search() {
  const version = ++queryVersion;
  const query = $('query').value.trim();
  $('results').replaceChildren();
  $('searchStatus').textContent = query ? '正在查询…' : '请输入产品编号或条形码';
  if (!query) return;
  try {
    const rows = await api('search?q=' + encodeURIComponent(query));
    if (version !== queryVersion || !role) return;
    const suspectedCount = rows.filter(product => product.suspected).length;
    $('searchStatus').textContent = rows.length
      ? `找到 ${rows.length} 条匹配记录${suspectedCount ? `，其中 ${suspectedCount} 条为疑似匹配` : ''}，请核对店铺和售卖地区。`
      : '产品库中未找到该 SKU 或 FNSKU。';
    for (const product of rows) {
      const card = element('article', '', 'glass panel result');
      if (product.suspected) card.append(element('span', '疑似匹配', 'match-badge'));
      if (product.has_photo) {
        const img = element('img');
        img.src = '/api/photo/' + encodeURIComponent(product.id ?? product.sku);
        img.alt = product.name;
        card.append(img);
      }
      card.append(productInfo(product, 'h2'));
      $('results').append(card);
    }
  } catch (error) { $('searchStatus').textContent = error.message; }
}
$('search').onsubmit = event => { event.preventDefault(); search(); };

function closeScan() {
  scanGeneration++;
  scanControls?.stop();
  scanControls = null;
  $('scanner').close();
}
function useCode(code, target) {
  if (target === 'editor') $('editor').elements.fnsku.value = code;
  else {
    $('query').value = code;
    search();
  }
}
async function camera(target) {
  scanTarget = target;
  const generation = ++scanGeneration;
  $('scanner').showModal();
  $('scanStatus').textContent = '请允许使用相机，然后将条形码对准镜头。';
  try {
    const controls = await reader.decodeFromConstraints({video: {facingMode: {ideal:'environment'}}, audio:false}, $('video'), result => {
      if (!result || scanGeneration !== generation) return;
      closeScan();
      useCode(result.getText(), target);
    });
    if (generation === scanGeneration) scanControls = controls;
    else controls.stop();
  } catch {
    if (generation === scanGeneration) $('scanStatus').textContent = '无法打开相机，可以拍照或选择照片识别。';
  }
}
$('camera').onclick = () => camera('search');
$('scanEditor').onclick = () => camera('editor');
$('closeScan').onclick = closeScan;
$('scanner').oncancel = event => { event.preventDefault(); closeScan(); };
$('scanFile').onclick = () => { closeScan(); $('captureFile').click(); };
function selectPhoto(target) { scanTarget = target; $('barcodeFile').click(); }
$('upload').onclick = () => selectPhoto('search');
$('photoEditor').onclick = () => selectPhoto('editor');
async function decodePhoto(event) {
  const file = event.target.files[0];
  if (!file) return;
  event.target.value = '';
  const target = scanTarget;
  const feedback = $(target === 'editor' ? 'editStatus' : 'searchStatus');
  const imageUrl = URL.createObjectURL(file);
  feedback.textContent = '正在识别条形码…';
  try {
    const result = await reader.decodeFromImageUrl(imageUrl);
    feedback.textContent = '';
    useCode(result.getText(), target);
  } catch {
    feedback.textContent = '没有识别到条形码。请用光线充足、条形码清晰完整的照片，或手动输入。';
  } finally { URL.revokeObjectURL(imageUrl); }
}
$('barcodeFile').onchange = decodePhoto;
$('captureFile').onchange = decodePhoto;

function resetEditor() {
  $('editor').reset();
  $('editor').elements.listing_id.value = '';
  $('editorTitle').textContent = '新增 SKU';
  $('cancelEdit').hidden = true;
  $('editStatus').textContent = '';
}
$('cancelEdit').onclick = resetEditor;
$('editor').onsubmit = async event => {
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  try {
    await api('products', new FormData(event.target));
    resetEditor();
    $('editStatus').textContent = '产品已保存。';
    loadCatalog();
  } catch (error) { $('editStatus').textContent = error.message; }
  finally { button.disabled = false; }
};
async function loadCatalog() {
  try { products = await api('products'); drawCatalog(); }
  catch (error) { $('catalog').textContent = error.message; }
}
function drawCatalog() {
  const q = $('filter').value.trim().toLowerCase();
  const list = $('catalog');
  list.replaceChildren();
  const rows = products.filter(row => [row.sku,row.name,row.fnsku,row.erp_sku,row.store,row.region].some(value => (value || '').toLowerCase().includes(q)));
  if (!rows.length) list.append(element('p', q ? '没有符合条件的产品。' : '产品库为空。'));
  for (const product of rows) {
    const row = element('div', '', 'item');
    const edit = element('button', '编辑', 'secondary');
    edit.onclick = () => {
      resetEditor();
      const fields = $('editor').elements;
      fields.listing_id.value = product.id;
      fields.sku.value = product.sku;
      fields.name.value = product.name;
      fields.fnsku.value = product.fnsku || '';
      fields.erp_sku.value = product.erp_sku || '';
      fields.store.value = product.store || '';
      fields.region.value = product.region || '';
      $('editorTitle').textContent = '编辑 SKU';
      $('cancelEdit').hidden = false;
      fields.name.focus();
    };
    row.append(productInfo(product,'strong'),edit);
    list.append(row);
  }
}
$('filter').oninput = drawCatalog;
$('import').onchange = () => { $('confirm').hidden = true; $('importStatus').textContent = ''; };
async function importSheet(confirm, button) {
  button.disabled = true;
  const data = new FormData($('import'));
  $('confirm').hidden = true;
  if (confirm) data.set('confirm','yes');
  try {
    const {added,updated,errors} = await api('import', data);
    if (errors.length) $('importStatus').textContent = errors.join('\n');
    else {
      $('importStatus').textContent = (confirm ? '已导入' : '检查通过，即将导入') + ' · 新增 ' + added + ' 条，更新 ' + updated + ' 条。';
      $('confirm').hidden = confirm;
      if (confirm) { $('import').reset(); loadCatalog(); }
    }
  } catch (error) { $('importStatus').textContent = error.message; }
  finally { button.disabled = false; }
}
$('import').onsubmit = event => { event.preventDefault(); importSheet(false, event.submitter); };
$('confirm').onclick = event => importSheet(true, event.currentTarget);

api('session').then(result => {
  role = result.role;
  render();
}).catch(() => {
  role = null;
  render();
  $('loginStatus').textContent = '无法恢复登录状态，请重新登录。';
});
