.PHONY: setup migrate seed dev test bench bench-holdout lint build smoke check

setup:
	cd backend && uv sync
	cd web && npm install

migrate:
	cd backend && .venv/bin/alembic upgrade head

seed:
	cd backend && .venv/bin/python -m app.seed

dev:
	./scripts/dev.sh

test:
	cd backend && .venv/bin/pytest -q

bench:
	cd backend && .venv/bin/python -m app.bench

# Only after the defences are frozen.
bench-holdout:
	cd backend && .venv/bin/python -m app.bench --split holdout

lint:
	cd web && npm run lint && npm run typecheck

build:
	cd web && npm run build

smoke:
	./scripts/smoke.sh

check: test lint build smoke
