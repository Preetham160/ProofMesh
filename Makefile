.PHONY: setup migrate seed dev test bench bench-external bench-holdout measure lint build smoke check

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

# Third-party payloads. Do not tune the screen against the results.
bench-external:
	./scripts/fetch-external.sh
	cd backend && .venv/bin/python -m app.bench --split external

# Only after the defences are frozen.
bench-holdout:
	cd backend && .venv/bin/python -m app.bench --split holdout

# Size of what an agent is handed, on six public RFC pages. Needs the network.
measure:
	cd backend && .venv/bin/python -m app.measure

lint:
	cd web && npm run lint && npm run typecheck

build:
	cd web && npm run build

smoke:
	./scripts/smoke.sh

check: test lint build smoke
