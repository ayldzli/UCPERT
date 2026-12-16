# UCPERT backend image: Python 3.12 + uv, runtime dependencies only (exact versions from uv.lock).
# Built and started by docker-compose.yml in the repo root – see docs/walkthroughs/DOCKER.md.
FROM ghcr.io/astral-sh/uv:python3.12-bookworm-slim

WORKDIR /app
ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    PYTHONUNBUFFERED=1

# 1. Dependencies first, so this layer is cached until pyproject.toml / uv.lock change
COPY pyproject.toml uv.lock .python-version ./
RUN uv sync --locked --no-dev --no-install-project

# 2. Application code
COPY app ./app
COPY scripts ./scripts
# demo data: `docker compose exec backend uv run --no-sync python performance/seed_perf_data.py 3`
COPY performance/seed_perf_data.py ./performance/seed_perf_data.py
COPY tests/fixtures/sample_curriculum.json ./tests/fixtures/sample_curriculum.json

# Run as a normal user, not root
RUN useradd --create-home ucpert && chown -R ucpert /app
USER ucpert

EXPOSE 8000
HEALTHCHECK --interval=10s --timeout=3s --retries=5 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health/ready')" || exit 1
CMD ["uv", "run", "--no-sync", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
