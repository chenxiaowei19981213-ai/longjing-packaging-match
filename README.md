# Longjing Warehouse Product Lookup

Flask app for warehouse lookup by Amazon MSKU or FNSKU, with barcode scanning, photo recognition, administrator product management, and XLSX/CSV import.

## Run locally

1. Use Python 3.10 or later.
2. Install dependencies: `pip install flask waitress openpyxl pillow`.
3. Set `ACCESS_PASSWORD` and `ADMIN_PASSWORD` environment variables. Optionally set `SESSION_SECRET`; otherwise the app creates a local `.session_secret` file.
4. Run `python run.py` and open `http://localhost:3000`.

Product records are stored in a local SQLite database. Import the workbook through the administrator screen. Do not commit the database or local password file.

## Deployment

This app requires a running Python/Flask backend and persistent SQLite storage. GitHub Pages cannot run the backend. Store the source here, then deploy to a Python hosting service with persistent disk and configure passwords as environment variables.
