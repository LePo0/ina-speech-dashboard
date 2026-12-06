# Image de l'API. Contexte de build = racine du repo (besoin de api/ et data/) :
#   docker build -f api/Dockerfile -t ina-speech-api .

FROM python:3.12-slim

# uv depuis son image officielle (binaire statique), sans pip ni installateur.
COPY --from=ghcr.io/astral-sh/uv:0.13 /uv /usr/local/bin/uv

ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=never \
    PYTHONUNBUFFERED=1 \
    DATA_DIR=/app/data \
    PORT=8000

WORKDIR /app/api

# 1. Dépendances seules : couche mise en cache tant que pyproject.toml / uv.lock ne changent pas.
COPY api/pyproject.toml api/uv.lock ./
RUN uv sync --locked --no-dev --no-install-project

# 2. Code et données (1,3 Mo de Parquet, en lecture seule : pas de volume nécessaire).
COPY api/app ./app
COPY data/speech_agg.parquet data/channels.parquet /app/data/

ENV PATH="/app/api/.venv/bin:$PATH"

# Utilisateur sans privilège ; db.py écrit seulement un .duckdb temporaire dans /tmp.
RUN useradd --create-home --uid 10001 api
USER api

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
    CMD python -c "import os, urllib.request; urllib.request.urlopen(f'http://127.0.0.1:{os.environ[\"PORT\"]}/api/health', timeout=2)"

# PORT est imposé par certains hébergeurs (Render) ; 8000 par défaut.
# FRONT_ORIGIN (CORS) se règle au lancement : -e FRONT_ORIGIN=https://...
CMD ["sh", "-c", "exec fastapi run app/main.py --host 0.0.0.0 --port ${PORT}"]
