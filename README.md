# 龙京科技仓库产品识别

Flask 网页应用，用于仓库按亚马逊 MSKU 或 FNSKU 查询产品资料，支持扫码、照片识别、管理员维护和 XLSX/CSV 批量导入。

## 本地运行

1. Python 3.10+
2. 安装依赖：`pip install flask waitress openpyxl pillow`
3. 设置环境变量 `ACCESS_PASSWORD`（查询密码）和 `ADMIN_PASSWORD`（管理员密码）。`SESSION_SECRET` 可选；未设置时应用会本地生成 `.session_secret`。
4. 启动：`python run.py`
5. 打开 `http://localhost:3000`

本地运行时也可以把这些配置写入 `.env`。产品数据保存在本地 SQLite 文件 `products.sqlite3`，通过管理员页面导入表格。数据库和密码文件不会提交到仓库。

## 查询与数据列

批量导入支持店铺、售卖地区、ERP 系统 SKU、品名、MSKU/SKU 和 FNSKU。输入完整 SKU/FNSKU 可精确匹配；输入部分编号（包括 SKU 尾号）可模糊匹配，结果会标记“疑似匹配”。匹配记录按美国、加拿大、其他地区排序。

## 部署说明

应用需要运行 Python/Flask 后端和持久化 SQLite 数据库，GitHub Pages 不能直接运行后端。可将源代码存放在 GitHub，再部署到支持 Python Web 服务及持久化磁盘的平台，并通过平台环境变量设置密码。
