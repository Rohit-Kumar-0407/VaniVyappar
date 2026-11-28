.PHONY: help dev up down backend-up backend-down test lint typecheck fmt data train eval

help:
	@echo "VaniVyappar MVP"
	@echo ""
	@echo "  make dev        Start backend + Postgres with docker compose"
	@echo "  make up         Alias for make dev"
	@echo "  make down       Stop docker compose services"
	@echo "  make backend-up Start backend only (requires local Postgres)"
	@echo "  make test       Run backend test suite"
	@echo "  make lint       Run ruff + eslint"
	@echo "  make typecheck  Run mypy + tsc"
	@echo "  make fmt        Run ruff format"
	@echo "  make data       Generate ML training data"
	@echo "  make train      Train intent model"
	@echo "  make eval       Evaluate intent model"

# ---------- Docker ----------
dev up:
	docker compose up --build

down:
	docker compose down

backend-up:
	cd backend && pip install -r requirements.txt && alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload

# ---------- Backend ----------
test:
	cd backend && python -m pytest tests/ -v

lint:
	cd backend && ruff check .
	cd app && npx eslint .

typecheck:
	cd backend && mypy .
	cd app && npx tsc --noEmit

fmt:
	cd backend && ruff format .

# ---------- ML ----------
data:
	cd ml && python -m data.generate

train:
	cd ml && python -m src.train

eval:
	cd ml && python -m src.eval
