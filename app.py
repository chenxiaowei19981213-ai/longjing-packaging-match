import csv
from collections import defaultdict
import hmac
import io
import os
import secrets
import sqlite3
import time
from pathlib import Path

from flask import Flask, abort, jsonify, request, send_file, session
from openpyxl import load_workbook
from PIL import Image

app = Flask(__name__, static_folder='static')
def session_secret():
    configured = os.environ.get('SESSION_SECRET')
    if configured:
        return configured
    secret_path = Path(__file__).with_name('.session_secret')
    try:
        return secret_path.read_text().strip()
    except FileNotFoundError:
        value = secrets.token_hex(32)
        try:
            secret_path.write_text(value)
            secret_path.chmod(0o600)
            return value
        except FileExistsError:
            return secret_path.read_text().strip()

app.secret_key = session_secret()
app.config.update(MAX_CONTENT_LENGTH=12*1024*1024, SESSION_COOKIE_SAMESITE='None', SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SECURE=True)
db_path = Path(os.environ.get('SKU_DB', 'products.sqlite3')).resolve()
admin_password = os.environ.get('ADMIN_PASSWORD', '')
attempts = {}

def db():
    con = sqlite3.connect(db_path)
    con.row_factory = sqlite3.Row
    con.execute('PRAGMA foreign_keys=ON')
    return con

with db() as con:
    con.execute('CREATE TABLE IF NOT EXISTS products (sku TEXT PRIMARY KEY, name TEXT NOT NULL, barcode TEXT NOT NULL UNIQUE, photo BLOB)')
    con.execute('CREATE TABLE IF NOT EXISTS listing_codes (code TEXT NOT NULL COLLATE NOCASE, sku TEXT NOT NULL REFERENCES products(sku) ON UPDATE CASCADE ON DELETE CASCADE, PRIMARY KEY(code,sku))')
    con.execute('''CREATE TABLE IF NOT EXISTS amazon_listings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        store TEXT NOT NULL,
        region TEXT NOT NULL,
        erp_sku TEXT NOT NULL,
        name TEXT NOT NULL,
        seller_sku TEXT NOT NULL COLLATE NOCASE,
        fnsku TEXT NOT NULL COLLATE NOCASE,
        photo BLOB,
        UNIQUE(store, region, seller_sku)
    )''')
    con.execute('CREATE INDEX IF NOT EXISTS idx_amazon_listings_seller_sku ON amazon_listings(seller_sku)')
    con.execute('CREATE INDEX IF NOT EXISTS idx_amazon_listings_fnsku ON amazon_listings(fnsku)')

@app.before_request
def authorize():
    if not request.path.startswith('/api/'):
        return
    if request.method != 'GET' and request.headers.get('X-SKU-App') != '1':
        abort(403)
    if request.path not in ('/api/login', '/api/session') and not session.get('role'):
        abort(401)
    if request.endpoint in ('save', 'bulk', 'catalog') and session.get('role') != 'admin':
        abort(403)

@app.errorhandler(400)
@app.errorhandler(401)
@app.errorhandler(403)
@app.errorhandler(413)
def error(exc):
    return jsonify(error={401:'请先登录', 403:'需要管理员权限', 413:'文件过大'}.get(exc.code, exc.description)), exc.code

@app.get('/')
def index():
    return app.send_static_file('index.html')

@app.get('/api/session')
def status():
    return jsonify(role=session.get('role'))

@app.post('/api/login')
def login():
    password = str(request.json.get('password', '')).encode()
    admin = bool(request.json.get('admin'))
    key = (request.remote_addr, admin)
    now = time.monotonic()
    count, until = attempts.get(key, (0, 0))
    if until <= now:
        count, until = 0, now+60
    if count >= 10:
        return jsonify(error='尝试次数过多，请一分钟后重试'), 429
    expected = admin_password if admin else os.environ.get('ACCESS_PASSWORD', '')
    if not hmac.compare_digest(password, expected.encode()):
        attempts[key] = (count+1, until)
        return jsonify(error='密码错误'), 401
    attempts.pop(key, None)
    session.clear()
    session['role'] = 'admin' if admin else 'viewer'
    return jsonify(role=session['role'])

@app.post('/api/logout')
def logout():
    session.clear()
    return jsonify(ok=True)

FIELDS = 'sku,name,barcode,photo IS NOT NULL AS has_photo'

def product_dict(row):
    result = dict(row)
    if result['barcode'].startswith('listing:'):
        result['barcode'] = ''
    return result

@app.get('/api/search')
def search():
    query = request.args.get('q', '').strip()
    if not query:
        return jsonify([])
    with db() as con:
        listings = con.execute(
            '''SELECT id, store, region, erp_sku, name, seller_sku AS sku,
                      fnsku, photo IS NOT NULL AS has_photo
               FROM amazon_listings
               WHERE seller_sku = ? COLLATE NOCASE OR fnsku = ? COLLATE NOCASE
                  OR instr(lower(seller_sku), lower(?)) > 0
                  OR instr(lower(fnsku), lower(?)) > 0''',
            (query, query, query, query),
        ).fetchall()
        results = [dict(row) for row in listings]
        for product in results:
            exact = product['sku'].casefold() == query.casefold() or product['fnsku'].casefold() == query.casefold()
            suffix = product['sku'].casefold().endswith(query.casefold()) or product['fnsku'].casefold().endswith(query.casefold())
            product['suspected'] = not exact
            product['_match_rank'] = 0 if exact else (1 if suffix else 2)
        results.sort(key=lambda product: (
            product['_match_rank'],
            0 if product['region'] == '美国' else (1 if product['region'] == '加拿大' else 2),
            product['store'], product['region'], product['sku'],
        ))
        for product in results:
            product.pop('_match_rank', None)
        if not results:
            rows = con.execute(
                f'''SELECT {FIELDS} FROM products
                    WHERE barcode NOT LIKE 'listing:%'
                      AND (sku = ? COLLATE NOCASE OR barcode = ?)
                    ORDER BY sku''',
                (query, query),
            ).fetchall()
            for row in rows:
                product = product_dict(row)
                product['fnskus'] = [code for (code,) in con.execute(
                    'SELECT code FROM listing_codes WHERE sku=? ORDER BY code', (row['sku'],)
                )]
                results.append(product)
    return jsonify(results)

@app.get('/api/products')
def catalog():
    with db() as con:
        rows = con.execute(
            '''SELECT id, store, region, erp_sku, name, seller_sku AS sku,
                      fnsku, photo IS NOT NULL AS has_photo
               FROM amazon_listings
               ORDER BY CASE region WHEN '美国' THEN 0 WHEN '加拿大' THEN 1 ELSE 2 END,
                        store, region, seller_sku'''
        ).fetchall()
    return jsonify([dict(row) for row in rows])

@app.get('/api/photo/<path:sku>')
def photo(sku):
    with db() as con:
        try:
            listing_id = int(sku)
        except ValueError:
            listing_id = None
        row = (con.execute('SELECT photo FROM amazon_listings WHERE id=?', (listing_id,)).fetchone()
               if listing_id is not None else None)
        if not row:
            row = con.execute('SELECT photo FROM products WHERE sku=?', (sku,)).fetchone()
    if not row or not row['photo']:
        abort(404)
    return send_file(io.BytesIO(row['photo']), mimetype='image/jpeg', max_age=0)

def fields(sku, name, barcode, allow_empty=False):
    values = tuple(str(v if v is not None else '').strip() for v in (sku,name,barcode))
    if not all(values[:2]) or (not values[2] and not allow_empty) or values[2].startswith('listing:') or any(len(v)>200 for v in values):
        raise ValueError('产品名称、编号和条形码均为必填，每项最多 200 字')
    return values

@app.post('/api/products')
def save():
    try:
        listing_id = request.form.get('listing_id', '').strip()
        sku = str(request.form.get('sku', '')).strip()
        name = str(request.form.get('name', '')).strip()
        fnsku = str(request.form.get('fnsku', '')).strip()
        erp_sku = str(request.form.get('erp_sku', '')).strip()
        store = str(request.form.get('store', '')).strip()
        region = str(request.form.get('region', '')).strip()
        if not all((sku, name, store, region)):
            raise ValueError('SKU、品名、店铺和售卖地区为必填项')
        if any(len(value) > 200 for value in (sku, name, fnsku, erp_sku, store, region)):
            raise ValueError('字段长度不能超过 200 个字符')
        image = request.files.get('photo')
        data = None
        if image and image.filename:
            with Image.open(image) as opened:
                if opened.width * opened.height > 24000000:
                    raise ValueError('照片尺寸过大')
                opened.thumbnail((1600,1600))
                out = io.BytesIO()
                opened.convert('RGB').save(out, 'JPEG', quality=87)
                data = out.getvalue()
        with db() as con:
            if listing_id:
                change = con.execute(
                    '''UPDATE amazon_listings
                       SET store=?, region=?, erp_sku=?, name=?, seller_sku=?, fnsku=?,
                           photo=COALESCE(?, photo)
                       WHERE id=?''',
                    (store, region, erp_sku, name, sku, fnsku, data, int(listing_id)),
                )
                if not change.rowcount:
                    raise ValueError('该 SKU 已不存在，请刷新后重试')
            else:
                con.execute(
                    '''INSERT INTO amazon_listings
                       (store, region, erp_sku, name, seller_sku, fnsku, photo)
                       VALUES (?,?,?,?,?,?,?)''',
                    (store, region, erp_sku, name, sku, fnsku, data),
                )
    except sqlite3.IntegrityError:
        abort(400, '同一店铺、地区与 SKU 的记录已存在')
    except ValueError as exc:
        abort(400, str(exc))
    except (OSError, Image.DecompressionBombError):
        abort(400, '无法读取照片，请使用 JPG、PNG 或 WebP')
    return jsonify(ok=True)

def spreadsheet(upload):
    if upload.filename.lower().endswith('.csv'):
        raw = upload.read()
        try:
            source = raw.decode('utf-8-sig')
        except UnicodeDecodeError:
            source = raw.decode('gb18030')
        return list(csv.reader(io.StringIO(source)))
    if upload.filename.lower().endswith('.xlsx'):
        book = load_workbook(upload, read_only=True, data_only=True)
        try:
            return [tuple((str(c.value).zfill(len(c.number_format)) if isinstance(c.value,int) and c.number_format.strip('0')=='' else c.value) for c in row) for row in book.active.iter_rows(max_row=min(book.active.max_row or 5002,5002),max_col=min(book.active.max_column or 100,100))]
        finally:
            book.close()
    raise ValueError('请上传 CSV 或 XLSX 文件')

@app.post('/api/import')
def bulk():
    file = request.files.get('file')
    if not file:
        abort(400, '请选择文件')
    try:
        rows = spreadsheet(file)
        header = [str(value or '').strip().lower() for value in rows.pop(0)]
        def find(*labels):
            return next((i for i, value in enumerate(header) if value in labels), None)
        seller_column = find('msku', 'seller sku', 'sku编号', '产品编号', '编号')
        if seller_column is None:
            seller_column = find('sku')
        name_column = find('品名', '产品名称', 'name', '名称')
        fnsku_column = find('fnsku', 'fns ku', '条形码', 'barcode', '条码')
        store_column = find('店铺', 'store', '店铺名称')
        region_column = find('国家', '售卖地区', '地区', 'country', 'marketplace')
        erp_column = find('erp sku', 'erp系统sku', 'erp sku编号')
        if erp_column is None and 'msku' in header:
            erp_column = find('sku')
        if None in (seller_column, name_column, fnsku_column):
            raise ValueError('缺少 SKU、品名或 FNSKU 列')
    except Exception:
        abort(400, '无法读取表格。请确保包含 SKU（或 MSKU）、品名和 FNSKU 列')
    if len(rows)>5000:
        abort(400, '每次最多导入 5000 行')
    errors, parsed, seen = [], {}, set()
    names_by_sku = defaultdict(set)
    for row in rows:
        seller = str(row[seller_column] if seller_column < len(row) and row[seller_column] is not None else '').strip()
        name = str(row[name_column] if name_column < len(row) and row[name_column] is not None else '').strip()
        if seller and name:
            names_by_sku[seller.casefold()].add(name)
    with db() as con:
        con.execute('BEGIN IMMEDIATE')
        for n,row in enumerate(rows,2):
            if not any(v is not None and str(v).strip() for v in row):
                continue
            try:
                def cell(index, fallback=''):
                    return str(row[index] if index is not None and index < len(row) and row[index] is not None else fallback).strip()
                listing = (
                    cell(store_column, '未指定店铺'),
                    cell(region_column, '未指定地区'),
                    cell(erp_column),
                    cell(name_column),
                    cell(seller_column),
                    cell(fnsku_column),
                )
                if not listing[3]:
                    options = names_by_sku.get(listing[4].casefold(), set())
                    fallback_name = next(iter(options)) if len(options) == 1 else (
                        '品名待核对（同 SKU 有多个名称）' if options else
                        '品名未提供（原表 D 列为空）'
                    )
                    listing = (*listing[:3], fallback_name, *listing[4:])
                if not listing[0] or not listing[1] or not listing[4]:
                    raise ValueError('SKU、店铺和售卖地区不能为空')
                key = (listing[0].casefold(), listing[1].casefold(), listing[4].casefold())
                if key in seen:
                    previous = parsed[key]
                    if previous == listing:
                        continue
                    if previous[3].startswith('品名') and not listing[3].startswith('品名'):
                        parsed[key] = listing
                        continue
                    if listing[3].startswith('品名') and not previous[3].startswith('品名'):
                        continue
                    raise ValueError('同一店铺、地区及 SKU 存在不同产品资料')
                seen.add(key)
                parsed[key] = listing
            except ValueError as exc:
                errors.append(f'第 {n} 行 · {exc}')
        if not parsed and not errors:
            errors.append('表格没有可导入的产品')
        existing = set(con.execute('SELECT lower(store), lower(region), lower(seller_sku) FROM amazon_listings'))
        added = sum(key not in existing for key in parsed)
        summary = dict(added=added, updated=len(parsed)-added, errors=errors[:50])
        if request.form.get('confirm')=='yes' and not errors:
            con.executemany(
                '''INSERT INTO amazon_listings(store,region,erp_sku,name,seller_sku,fnsku)
                   VALUES (?,?,?,?,?,?)
                   ON CONFLICT(store,region,seller_sku) DO UPDATE SET
                   erp_sku=excluded.erp_sku, name=excluded.name, fnsku=excluded.fnsku''',
                parsed.values(),
            )
        return jsonify(summary)
