.PHONY: help up down ml-data ml-train ml-eval ml-test backend-test backend-lint frontend-test frontend-build test lint typecheck

help:
	@echo "VaniVyappar — three independent projects"
	@echo "  make up              Start Mongo + ML + backend + frontend"
	@echo "  make down            Stop all containers"
	@echo "  make ml-data         Regenerate ML train/dev/test/golden data"
	@echo "  make ml-train        Train the ONNX int8 artifact"
	@echo "  make ml-eval         Evaluate the artifact (report-only golden)"
	@echo "  make ml-test         Run ML pytest suite"
	@echo "  make backend-test    Run Node/Jest backend suite"
	@echo "  make backend-lint    Run backend lint"
	@echo "  make frontend-test   Run Vitest frontend suite"
	@echo "  make frontend-build  Type-check and build the web app"
	@echo "  make test            Run all three test suites"
	@echo "  make lint            Lint backend + frontend"
	@echo "  make typecheck       Type-check frontend"

up:
	docker compose up --build

down:
	docker compose down

# ---------- ML ----------
ml-data:
	cd ml && python -m data.generator

ml-train:
	cd ml && python -m src.train

ml-eval:
	cd ml && python -m src.eval

ml-test:
	cd ml && python -m pytest -q

# ---------- Backend ----------
backend-test:
	cd backend && npm test

backend-lint:
	cd backend && npm run lint

# ---------- Frontend ----------
frontend-test:
	cd frontend && npm test -- --run

frontend-build:
	cd frontend && npm run typecheck && npm run build

# ---------- Aggregate ----------
test: ml-test backend-test frontend-test

lint: backend-lint
	cd frontend && npm run lint

typecheck:
	cd frontend && npm run typecheck
