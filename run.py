import os
from pathlib import Path


def load_local_env():
    env_file = Path(__file__).with_name('.env')
    if not env_file.exists():
        return
    for line in env_file.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith('#') or '=' not in line:
            continue
        key, value = line.split('=', 1)
        os.environ.setdefault(key.strip(), value.strip())


load_local_env()

from app import app
from waitress import serve

if __name__ == '__main__':
    print('Starting SKU lookup service', flush=True)
    serve(app, host='0.0.0.0', port=int(os.environ.get('PORT', '3000')))
