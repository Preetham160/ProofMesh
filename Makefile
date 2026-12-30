.PHONY: setup migrate dev test lint build smoke check

setup:
	cd backend && uv sync
	cd web && npm install

migrate:
	cd backend && .venv/bin/alembic upgrade head

dev:
	./scripts/dev.sh

test:
	cd backend && .venv/bin/pytest -q

lint:
	cd web && npm run lint && npm run typecheck

build:
	cd web && npm run build

smoke:
	./scripts/smoke.sh

check: test lint build smoke
