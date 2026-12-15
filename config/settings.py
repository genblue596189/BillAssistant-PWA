import os, secrets
from pathlib import Path
BASE_DIR = Path(__file__).resolve().parent.parent
SECRET_KEY = os.environ.get('DJANGO_SECRET_KEY') or secrets.token_urlsafe(48)
DEBUG = False
ALLOWED_HOSTS = ['localhost', '127.0.0.1', '[::1]']
ROOT_URLCONF = 'config.urls'
INSTALLED_APPS = ['clinic']
MIDDLEWARE = ['django.middleware.security.SecurityMiddleware', 'django.middleware.gzip.GZipMiddleware', 'django.middleware.common.CommonMiddleware', 'django.middleware.csrf.CsrfViewMiddleware', 'django.middleware.clickjacking.XFrameOptionsMiddleware']
DATABASES = {}
USE_TZ = True
TIME_ZONE = 'Asia/Taipei'
GENBLUE_EDITION = 'genblue-ah-v48-29-20261215'
ICU_PUSH_VAPID_PUBLIC_KEY = os.environ.get('ICU_PUSH_VAPID_PUBLIC_KEY', '')
SUPABASE_URL = os.environ.get('SUPABASE_URL', '').rstrip('/')
SUPABASE_PUBLISHABLE_KEY = os.environ.get('SUPABASE_PUBLISHABLE_KEY', '')

# Existing clinic uploads allow up to 50 MiB; leave room for multipart/restore JSON.
DATA_UPLOAD_MAX_MEMORY_SIZE = int(os.environ.get('GENBLUE_MAX_UPLOAD_BYTES', str(128*1024*1024)))
GENBLUE_UPSTREAM_TIMEOUT = int(os.environ.get('GENBLUE_UPSTREAM_TIMEOUT', '120'))

# Deployment profile. Only the exact value 'commercial' marks a sold customer
# site; empty/'inhouse'/'clinic'/'legacy' keep the existing in-house behaviour
# (no license warnings, no startup refusal). A commercial site that has not
# finished license activation only warns (health/status/header); it must not
# refuse to start the main site. See clinic.egobay_license.license_activation_status
# and docs/LAUNCH_PROVISIONING_CHECKLIST.md.
EGOBAY_DEPLOYMENT_PROFILE = os.environ.get('EGOBAY_DEPLOYMENT_PROFILE','').strip().lower()

# Explicit opt-in. Store signed document and public key in protected deployment settings.
EGOBAY_LICENSE_ENFORCE = os.environ.get('EGOBAY_LICENSE_ENFORCE','0') == '1'
EGOBAY_LICENSE_TENANT = os.environ.get('EGOBAY_LICENSE_TENANT','')
EGOBAY_INSTALLATION_ID = os.environ.get('EGOBAY_INSTALLATION_ID','')
EGOBAY_LICENSE_MODE = os.environ.get('EGOBAY_LICENSE_MODE','cloud')
EGOBAY_LICENSE_PUBLIC_KEY = os.environ.get('EGOBAY_LICENSE_PUBLIC_KEY','')
EGOBAY_LICENSE_DOCUMENT = os.environ.get('EGOBAY_LICENSE_DOCUMENT','')
EGOBAY_LICENSE_MIN_REVISION = int(os.environ.get('EGOBAY_LICENSE_MIN_REVISION','1'))
# Optional keyrings for key rotation (old + new public keys coexist during a
# transition; remove the old key only after every site/document is re-issued).
# EGOBAY_LICENSE_PUBLIC_KEYS: JSON object {"<key_id>": "<urlsafe-b64 raw key>"}.
# EGOBAY_RELEASE_PUBLIC_KEYS: JSON object {"<key_id>": "<PEM or b64 raw key>"}.
# Parsing/verification lives in clinic.egobay_license / release_authorization;
# malformed keyring text never crashes startup, it fails verification closed.
EGOBAY_LICENSE_PUBLIC_KEYS = os.environ.get('EGOBAY_LICENSE_PUBLIC_KEYS','')
EGOBAY_RELEASE_PUBLIC_KEYS = os.environ.get('EGOBAY_RELEASE_PUBLIC_KEYS','')
