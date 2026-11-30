import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DEBUG = os.getenv("DJANGO_DEBUG", "0") == "1"
SECRET_KEY = os.getenv("DJANGO_SECRET_KEY") or ("local-demo-key" if DEBUG else "")
if not SECRET_KEY:
    raise RuntimeError("Set DJANGO_SECRET_KEY or enable DJANGO_DEBUG for local development.")

ALLOWED_HOSTS = os.getenv("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1").split(",")
ROOT_URLCONF = "config.urls"
INSTALLED_APPS = ["django.contrib.contenttypes", "rest_framework", "triage"]
MIDDLEWARE = ["django.middleware.security.SecurityMiddleware", "django.middleware.common.CommonMiddleware"]
USE_TZ = True
TIME_ZONE = "UTC"
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
DATA_UPLOAD_MAX_MEMORY_SIZE = 64 * 1024

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": os.getenv("POSTGRES_DB", "triage"),
        "USER": os.getenv("POSTGRES_USER", "triage"),
        "PASSWORD": os.getenv("POSTGRES_PASSWORD", ""),
        "HOST": os.getenv("POSTGRES_HOST", "127.0.0.1"),
        "PORT": os.getenv("POSTGRES_PORT", "5432"),
    }
}
if os.getenv("DJANGO_TEST_SQLITE") == "1":
    DATABASES["default"] = {"ENGINE": "django.db.backends.sqlite3", "NAME": BASE_DIR / "db.sqlite3"}

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [],
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_PARSER_CLASSES": ["rest_framework.parsers.JSONParser"],
    "UNAUTHENTICATED_USER": None,
}

CI_AGENT_URL = os.getenv("CI_AGENT_URL", "").strip().rstrip("/")
CI_AGENT_API_TOKEN = os.getenv("CI_AGENT_API_TOKEN", "").strip()
CI_AGENT_REPOSITORY = os.getenv("CI_AGENT_REPOSITORY", "").strip()
CI_AGENT_GITHUB_TOKEN = os.getenv("CI_AGENT_GITHUB_TOKEN", "").strip()

TRIAGE_MONGO_URL = os.getenv("TRIAGE_MONGO_URL", "").strip()
TRIAGE_MONGO_DATABASE = os.getenv("TRIAGE_MONGO_DATABASE", "triage_history")
